// owns: canvas drawing and screen<->world transform
// edit for: tiles/particles/fill
const VIEW = { rotate: false, cw: 1280, ch: 800, dpr: 1, phi: 0, cos: 1, sin: 0, zoom: 1, panX: 0, panY: 0 };
const FLOW_IDLE = "#41506b";
const FLOW_POS = ["#3f7fbf", "#57c8ff", "#d6f3ff"];
const FLOW_NEG = ["#c98a3f", "#ffb35c", "#ffe3b3"];
// pressure heat: none -> blue -> green -> amber -> red; pressure reaches 2 (full + full upstream)
const PRESSURE_COLORS = ["#16263f", "#2a6cb0", "#3fae5a", "#d6c13a", "#e0563f"];
function pressureBucket(p) {
	if (p <= 0) return 0;
	if (p < 0.5) return 1;
	if (p < 1) return 2;
	if (p < 1.5) return 3;
	return 4;
}
function pressureColor(p) {
	return PRESSURE_COLORS[pressureBucket(p)];
}
let _segP = new Float64Array(0);
let _nodeP = new Float64Array(0);
let _segDownX = new Float64Array(0), _segDownY = new Float64Array(0), _segDownAng = new Float64Array(0);
let _nodeDownAng = new Float64Array(0);
const _gDown = { gx: 0, gy: 0, mag: 0 };
const _ld = { x: 0, y: 0, angle: 0 };
const _nodeIdx = new Map();
function ensureNodeIdx() {
	_nodeIdx.clear();
	for (let i = 0; i < GR.nodes.length; i++) _nodeIdx.set(GR.nodes[i], i);
}
const _w2s = { x: 0, y: 0 };
const _vc = { x: 0, y: 0 };
const _zw = { x: 0, y: 0 };
let cv = null, ctx = null, _lastTs = 0, _frameNo = 0;
function setRotate(on) {
	VIEW.rotate = !!on;
}
function resizeView() {
	if (!cv) return;
	VIEW.dpr = Math.min(window.devicePixelRatio || 1, 2);
	VIEW.cw = window.innerWidth;
	VIEW.ch = window.innerHeight;
	cv.width = Math.round(VIEW.cw * VIEW.dpr);
	cv.height = Math.round(VIEW.ch * VIEW.dpr);
	cv.style.width = VIEW.cw + "px";
	cv.style.height = VIEW.ch + "px";
}
function initRender() {
	if (typeof document === "undefined") return;
	cv = $("c");
	ctx = cv.getContext("2d");
	resizeView();
	window.addEventListener("resize", resizeView);
}
function updatePhi() {
	VIEW.phi = VIEW.rotate && GRAV.s > 0 ? Math.atan2(GRAV.dx, GRAV.dy) : 0;
	VIEW.cos = Math.cos(VIEW.phi);
	VIEW.sin = Math.sin(VIEW.phi);
}
function worldToScreen(x, y, out) {
	const rx = x - CFG.W * 0.5, ry = y - CFG.H * 0.5;
	out.x = VIEW.cw * 0.5 + VIEW.panX + VIEW.zoom * (VIEW.cos * rx - VIEW.sin * ry);
	out.y = VIEW.ch * 0.5 + VIEW.panY + VIEW.zoom * (VIEW.sin * rx + VIEW.cos * ry);
	return out;
}
function screenToWorld(x, y, out) {
	const rx = (x - VIEW.cw * 0.5 - VIEW.panX) / VIEW.zoom, ry = (y - VIEW.ch * 0.5 - VIEW.panY) / VIEW.zoom;
	out.x = VIEW.cos * rx + VIEW.sin * ry + CFG.W * 0.5;
	out.y = -VIEW.sin * rx + VIEW.cos * ry + CFG.H * 0.5;
	return out;
}
// pan is a screen-space offset, so drag deltas apply as-is at any zoom or rotation
function panBy(dx, dy) {
	VIEW.panX += dx;
	VIEW.panY += dy;
	return VIEW;
}
function resetView() {
	VIEW.zoom = 1;
	VIEW.panX = 0;
	VIEW.panY = 0;
	return VIEW;
}
// keeps the world point under (sx, sy) pinned to that screen point across the zoom change
function zoomAt(sx, sy, factor) {
	if (!(factor > 0) || !isFinite(factor)) return VIEW.zoom;
	screenToWorld(sx, sy, _zw);
	VIEW.zoom = clamp(VIEW.zoom * factor, CFG.zoomMin, CFG.zoomMax);
	const rx = _zw.x - CFG.W * 0.5, ry = _zw.y - CFG.H * 0.5;
	VIEW.panX = sx - VIEW.cw * 0.5 - VIEW.zoom * (VIEW.cos * rx - VIEW.sin * ry);
	VIEW.panY = sy - VIEW.ch * 0.5 - VIEW.zoom * (VIEW.sin * rx + VIEW.cos * ry);
	return VIEW.zoom;
}
// flow chrome defaults differ per solver: off in pipe mode unless the user opted in there
function flowArrowsOn() {
	return CFG.segMode ? CFG.pipeShowArrows : CFG.showArrows;
}
function flowParticlesOn() {
	return CFG.segMode ? CFG.pipeShowParticles : CFG.showParticles;
}
function validateSel() {
	if (typeof SEL === "undefined") return;
	if (SEL.node && GR.nodeById.get(SEL.node.id) !== SEL.node) SEL.node = null;
	if (SEL.seg && GR.segById.get(SEL.seg.id) !== SEL.seg) SEL.seg = null;
}
function updateParticles(dt) {
	if (!(dt > 0) || !flowParticlesOn()) return;
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		const rate = s.actRate;
		if (Math.abs(rate) <= 1e-7 || s.len <= 0) continue;
		const speed = clamp(8 + 0.02 * Math.abs(rate), 8, 160);
		s.pPos += (rate > 0 ? 1 : -1) * dt * speed / s.len;
		s.pPos -= Math.floor(s.pPos);
	}
}
function flowBucket(rate) {
	const a = Math.abs(rate);
	if (a <= 1e-7) return 0;
	if (a < 200) return 1;
	if (a < 1500) return 2;
	return 3;
}
function segColor(rate) {
	const b = flowBucket(rate);
	if (b === 0) return FLOW_IDLE;
	return (rate > 0 ? FLOW_POS : FLOW_NEG)[b - 1];
}
function strokeLine(x1, y1, x2, y2, color, width) {
	ctx.strokeStyle = color;
	ctx.lineWidth = width;
	ctx.beginPath();
	ctx.moveTo(x1, y1);
	ctx.lineTo(x2, y2);
	ctx.stroke();
}
// fraction of the pipe band below a gravity-perpendicular surface at distance u from A
function pipeAreaFrac(u, x0, a, b) {
	if (a <= 1e-12) return clamp((x0 + b * 0.5 - u) / b, 0, 1);
	if (b <= 1e-12) return clamp((x0 + a - u) / a, 0, 1);
	const lo = x0, hi = x0 + a, t1 = u - b * 0.5, t2 = u + b * 0.5;
	let integral = 0;
	const linLo = lo > t1 ? lo : t1, linHi = hi < t2 ? hi : t2;
	if (linHi > linLo) integral += ((linHi - t1) * (linHi - t1) - (linLo - t1) * (linLo - t1)) / (2 * b);
	const fullLo = lo > t2 ? lo : t2;
	if (hi > fullLo) integral += hi - fullLo;
	return clamp(integral / a, 0, 1);
}
// surface distance whose clipped area equals the true fill fraction
function pipeSurfaceU(f, x0, a, b) {
	if (f <= 0) return x0 + a + b * 0.5;
	if (f >= 1) return x0 - b * 0.5;
	let lo = x0 - b * 0.5, hi = x0 + a + b * 0.5;
	for (let k = 0; k < 16; k++) {
		const mid = (lo + hi) * 0.5;
		if (pipeAreaFrac(mid, x0, a, b) > f) lo = mid;
		else hi = mid;
	}
	return (lo + hi) * 0.5;
}
// Clip the water half-plane to the pipe band; its boundary is the free surface.
function drawPipe(s, x1, y1, x2, y2, emphasized, downX, downY, downAngle, press) {
	// pipe band and surface offset are world geometry, so they scale with zoom; hairlines stay screen-constant elsewhere
	const width = (s.w + (emphasized ? 4 : 0)) * VIEW.zoom;
	ctx.lineCap = "butt";
	const pHot = CFG.pressureView ? pressureBucket(press === undefined ? pressureOf(s) : press) : -1;
	const bandColor = pHot >= 0 ? pressureColor(pHot) : "#1b2a40";
	strokeLine(x1, y1, x2, y2, bandColor, width);
	if (pHot >= 0) {
		const dx = x2 - x1, dy = y2 - y1;
		const len = Math.hypot(dx, dy);
		if (len > 1e-9) {
			const half = Math.max(0.5, (width - 2) * 0.5);
			const nx = -dy / len * half, ny = dx / len * half;
			ctx.save();
			ctx.beginPath();
			ctx.moveTo(x1 + nx, y1 + ny);
			ctx.lineTo(x2 + nx, y2 + ny);
			ctx.lineTo(x2 - nx, y2 - ny);
			ctx.lineTo(x1 - nx, y1 - ny);
			ctx.closePath();
			ctx.clip();
			ctx.fillStyle = bandColor;
			ctx.fillRect(x1 - half, y1 - half, dx + 2 * half, dy + 2 * half);
			ctx.restore();
		}
		return;
	}
	if (!(s.water > 0)) return;
	const dx = x2 - x1, dy = y2 - y1;
	const len = Math.hypot(dx, dy);
	if (!(len > 1e-9)) return;
	const waterWidth = Math.max(1, width - 2);
	const nx = -dy / len * waterWidth * 0.5;
	const ny = dx / len * waterWidth * 0.5;
	ctx.save();
	ctx.beginPath();
	ctx.moveTo(x1 + nx, y1 + ny);
	ctx.lineTo(x2 + nx, y2 + ny);
	ctx.lineTo(x2 - nx, y2 - ny);
	ctx.lineTo(x1 - nx, y1 - ny);
	ctx.closePath();
	ctx.clip();
	ctx.fillStyle = "#3f8fd8";
	const full = s.water >= s.cap;
	if (full) ctx.fill();
	// surface is placed for true area, not hydrostatic head: head puts ~half the band under water even when nearly empty on transverse pipes
	const f = s.cap > 0 ? clamp(s.water / s.cap, 0, 1) : 0;
	const px = dx / len, py = dy / len;
	const pg = px * downX + py * downY;
	const qg = -py * downX + px * downY;
	const a = Math.abs(pg) * len;
	const b = Math.abs(qg) * waterWidth;
	const x0 = pg >= 0 ? 0 : -a;
	const u = pipeSurfaceU(f, x0, a, b);
	const anchorX = x1 + downX * u;
	const anchorY = y1 + downY * u;
	const reach = len + Math.hypot(VIEW.cw, VIEW.ch) + Math.abs(u) + width + 20;
	ctx.translate(anchorX, anchorY);
	ctx.rotate(downAngle);
	if (!full) ctx.fillRect(-reach, 0, 2 * reach, reach);
	if (CFG.showFreeSurface) {
		ctx.strokeStyle = "#bfe6ff";
		ctx.lineWidth = 1.5;
		ctx.beginPath();
		ctx.moveTo(-reach, 0);
		ctx.lineTo(reach, 0);
		ctx.stroke();
	}
	ctx.restore();
}
function localDownAt(x, y, effDx, effDy, out) {
	elevGrad(x, y, _gDown);
	const dx = _gDown.mag > 1e-9 ? -_gDown.gx / _gDown.mag : effDx;
	const dy = _gDown.mag > 1e-9 ? -_gDown.gy / _gDown.mag : effDy;
	out.x = VIEW.cos * dx - VIEW.sin * dy;
	out.y = VIEW.sin * dx + VIEW.cos * dy;
	out.angle = Math.atan2(-out.x, out.y);
	return out;
}
function draw() {
	if (!ctx) return;
	validateSel();
	refreshDrawRadii();
	const linkId = typeof EDIT !== "undefined" ? EDIT.linkId : 0;
	const selectedNode = typeof SEL !== "undefined" && SEL.node && GR.nodeById.get(SEL.node.id) === SEL.node ? SEL.node : null;
	const selectedStorage = selectedNode ? nodeStorage(selectedNode) : null;
	if (CFG.segMode) for (let i = 0; i < GR.segs.length; i++) segSolveH(GR.segs[i]);
	const pipeP = CFG.pressureView && CFG.segMode;
	if (pipeP) {
		if (_segP.length < GR.segs.length) _segP = new Float64Array(GR.segs.length);
		for (let i = 0; i < GR.segs.length; i++) _segP[i] = pressureOf(GR.segs[i]);
	}
	if (CFG.pressureView) {
		if (_nodeP.length < GR.nodes.length) _nodeP = new Float64Array(GR.nodes.length);
		if (pipeP) {
			ensureNodeIdx();
			for (let i = 0; i < GR.nodes.length; i++) _nodeP[i] = 0;
			for (let j = 0; j < GR.segs.length; j++) {
				const q = GR.segs[j], pv = _segP[j];
				const ai = _nodeIdx.get(q.na), bi = _nodeIdx.get(q.nb);
				if (pv > _nodeP[ai]) _nodeP[ai] = pv;
				if (pv > _nodeP[bi]) _nodeP[bi] = pv;
			}
		} else {
			for (let i = 0; i < GR.nodes.length; i++) _nodeP[i] = pressureOf(GR.nodes[i]);
		}
	}
	updatePhi();
	ctx.setTransform(VIEW.dpr, 0, 0, VIEW.dpr, 0, 0);
	ctx.fillStyle = "#0b1220";
	ctx.fillRect(0, 0, VIEW.cw, VIEW.ch);
	const effDx = GRAV.s > 0 ? GRAV.dx : 0, effDy = GRAV.s > 0 ? GRAV.dy : 1;
	const downX = VIEW.cos * effDx - VIEW.sin * effDy;
	const downY = VIEW.sin * effDx + VIEW.cos * effDy;
	const downAngle = Math.atan2(-downX, downY);
	const localDown = CFG.heightmap;
	if (localDown) {
		const nS = GR.segs.length, nN = GR.nodes.length;
		if (_segDownAng.length < nS) {
			_segDownX = new Float64Array(2 * nS + 2);
			_segDownY = new Float64Array(2 * nS + 2);
			_segDownAng = new Float64Array(2 * nS + 2);
		}
		if (_nodeDownAng.length < nN) _nodeDownAng = new Float64Array(2 * nN + 2);
		for (let i = 0; i < nS; i++) {
			const s = GR.segs[i];
			localDownAt(wrapCoord(s.na.x + s.dx * 0.5, CFG.W), wrapCoord(s.na.y + s.dy * 0.5, CFG.H), effDx, effDy, _ld);
			_segDownX[i] = _ld.x;
			_segDownY[i] = _ld.y;
			_segDownAng[i] = _ld.angle;
		}
		for (let i = 0; i < nN; i++) {
			const n = GR.nodes[i];
			localDownAt(n.x, n.y, effDx, effDy, _ld);
			_nodeDownAng[i] = _ld.angle;
		}
	}
	// visible world is a screen-diagonal disc around the camera centre, in world units
	screenToWorld(VIEW.cw * 0.5, VIEW.ch * 0.5, _vc);
	const reach = Math.hypot(VIEW.cw, VIEW.ch) * 0.5 / VIEW.zoom;
	// pad one tile ring: a segment copy anchored outside the disc can still cross into view from the top/left
	const kx0 = Math.floor((_vc.x - reach) / CFG.W) - 1;
	const kx1 = Math.floor((_vc.x + reach) / CFG.W) + 1;
	const ky0 = Math.floor((_vc.y - reach) / CFG.H) - 1;
	const ky1 = Math.floor((_vc.y + reach) / CFG.H) + 1;
	const arrowsOn = flowArrowsOn(), particlesOn = flowParticlesOn();
	for (let ky = ky0; ky <= ky1; ky++) {
		for (let kx = kx0; kx <= kx1; kx++) {
			const tx = kx * CFG.W, ty = ky * CFG.H;
			if (CFG.heightmap && HM.tile) {
				worldToScreen(tx, ty, _w2s);
				ctx.save();
				ctx.translate(_w2s.x, _w2s.y);
				ctx.rotate(VIEW.phi);
				ctx.scale(VIEW.zoom, VIEW.zoom);
				ctx.drawImage(HM.tile, 0, 0, CFG.W, CFG.H);
				ctx.restore();
			}
			ctx.strokeStyle = "rgba(255,255,255,0.07)";
			ctx.lineWidth = 1;
			ctx.beginPath();
			worldToScreen(tx, ty, _w2s); ctx.moveTo(_w2s.x, _w2s.y);
			worldToScreen(tx + CFG.W, ty, _w2s); ctx.lineTo(_w2s.x, _w2s.y);
			worldToScreen(tx + CFG.W, ty + CFG.H, _w2s); ctx.lineTo(_w2s.x, _w2s.y);
			worldToScreen(tx, ty + CFG.H, _w2s); ctx.lineTo(_w2s.x, _w2s.y);
			ctx.closePath();
			ctx.stroke();
			ctx.lineWidth = 2;
			for (let i = 0; i < GR.segs.length; i++) {
				const s = GR.segs[i];
				const ax = s.na.x + tx, ay = s.na.y + ty;
				worldToScreen(ax, ay, _w2s);
				const sx1 = _w2s.x, sy1 = _w2s.y;
				worldToScreen(ax + s.dx, ay + s.dy, _w2s);
				const sx2 = _w2s.x, sy2 = _w2s.y;
				const cull = 60 + (CFG.segMode ? s.w * VIEW.zoom * 0.5 : 0);
				if ((sx1 < -cull && sx2 < -cull) || (sx1 > VIEW.cw + cull && sx2 > VIEW.cw + cull) || (sy1 < -cull && sy2 < -cull) || (sy1 > VIEW.ch + cull && sy2 > VIEW.ch + cull)) continue;
				const emphasized = linkId !== 0 && s.strokeId === linkId;
				if (emphasized) strokeLine(sx1, sy1, sx2, sy2, "rgba(87,200,255,0.28)", (CFG.segMode ? s.w * VIEW.zoom : 2) + 10);
					if (CFG.segMode) drawPipe(s, sx1, sy1, sx2, sy2, emphasized, localDown ? _segDownX[i] : downX, localDown ? _segDownY[i] : downY, localDown ? _segDownAng[i] : downAngle, pipeP ? _segP[i] : undefined);
				else strokeLine(sx1, sy1, sx2, sy2, segColor(s.actRate), emphasized ? 6 : 2);
				if (typeof SEL !== "undefined" && SEL.seg === s) strokeLine(sx1, sy1, sx2, sy2, "#ffd75c", 5);
				if (typeof HOV !== "undefined" && HOV.seg === s) strokeLine(sx1, sy1, sx2, sy2, "#ffffff", 4);
				if (arrowsOn && Math.abs(s.actRate) > 1e-7) {
					let ang = Math.atan2(sy2 - sy1, sx2 - sx1);
					if (s.actRate < 0) ang += Math.PI;
					ctx.save();
					ctx.translate((sx1 + sx2) * 0.5, (sy1 + sy2) * 0.5);
					ctx.rotate(ang);
					ctx.fillStyle = "#f2f8ff";
					ctx.beginPath();
					ctx.moveTo(6, 0);
					ctx.lineTo(-4, -3.5);
					ctx.lineTo(-4, 3.5);
					ctx.closePath();
					ctx.fill();
					ctx.restore();
				}
				const rate = Math.abs(s.actRate);
				if (particlesOn && rate > 1e-7) {
					const count = 1 + Math.min(3, Math.floor(rate / 800));
					ctx.fillStyle = "#dff4ff";
					for (let j = 0; j < count; j++) {
						let frac = s.pPos + j / count;
						if (frac >= 1) frac -= 1;
						worldToScreen(ax + s.dx * frac, ay + s.dy * frac, _w2s);
						if (_w2s.x < -4 || _w2s.x > VIEW.cw + 4 || _w2s.y < -4 || _w2s.y > VIEW.ch + 4) continue;
						ctx.beginPath();
						ctx.arc(_w2s.x, _w2s.y, 2, 0, 6.2832);
						ctx.fill();
					}
				}
			}
			for (let i = 0; i < GR.nodes.length; i++) {
				const n = GR.nodes[i];
				const R = nodeDrawR(n) * VIEW.zoom;
				worldToScreen(n.x + tx, n.y + ty, _w2s);
				const sx = _w2s.x, sy = _w2s.y;
				if (sx < -R - 40 || sx > VIEW.cw + R + 40 || sy < -R - 40 || sy > VIEW.ch + R + 40) continue;
					ctx.beginPath();
					ctx.arc(sx, sy, R, 0, 6.2832);
					ctx.fillStyle = CFG.pressureView ? pressureColor(_nodeP[i]) : "rgba(10,18,32,0.92)";
					ctx.fill();
					ctx.strokeStyle = "#9fb6d9";
					ctx.lineWidth = 1.5;
					ctx.stroke();
					// surface offset (0.5-fill)*diameter along visual down: empty sits at the bottom edge, full floods the circle
					if (!CFG.segMode && n.water > 0 && !CFG.pressureView) {
					const surface = (0.5 - n.water / n.cap) * 2 * R;
					ctx.save();
					ctx.beginPath();
					ctx.arc(sx, sy, R, 0, 6.2832);
					ctx.clip();
					ctx.translate(sx, sy);
					ctx.rotate(localDown ? _nodeDownAng[i] : downAngle);
					ctx.fillStyle = "rgba(64,160,255,0.85)";
					ctx.fillRect(-R, surface, 2 * R, R - surface);
					ctx.strokeStyle = "#bfe6ff";
					ctx.lineWidth = 1.5;
					ctx.beginPath();
					ctx.moveTo(-R, surface);
					ctx.lineTo(R, surface);
					ctx.stroke();
					ctx.restore();
				}
				if (selectedNode === n) {
					ctx.beginPath();
					ctx.arc(sx, sy, R + 5, 0, 6.2832);
					ctx.strokeStyle = "#ffd75c";
					ctx.lineWidth = 2;
					ctx.stroke();
					ctx.fillStyle = "#ffe9a8";
					ctx.font = "11px system-ui, sans-serif";
					ctx.textAlign = "center";
					ctx.fillText(Math.round(selectedStorage.water) + "/" + Math.round(selectedStorage.cap), sx, sy - R - 10);
				} else if (typeof HOV !== "undefined" && HOV.node === n) {
					ctx.beginPath();
					ctx.arc(sx, sy, R + 3, 0, 6.2832);
					ctx.strokeStyle = "#ffffff";
					ctx.lineWidth = 1.5;
					ctx.stroke();
				}
			}
		}
	}
}
function frameLoop(ts) {
	requestAnimationFrame(frameLoop);
	const dtReal = _lastTs ? clamp((ts - _lastTs) / 1000, 0, 0.1) : 0;
	_lastTs = ts;
	simAdvance(dtReal);
	updateParticles(dtReal);
	draw();
	_frameNo++;
	if (_frameNo % 20 === 0 && typeof refreshDiag === "function") refreshDiag();
}
function startLoop() {
	_lastTs = 0;
	requestAnimationFrame(frameLoop);
}
if (typeof module !== "undefined") module.exports = { VIEW, initRender, resizeView, setRotate, updatePhi, worldToScreen, screenToWorld, panBy, resetView, zoomAt, flowArrowsOn, flowParticlesOn, updateParticles, draw, startLoop, pipeAreaFrac, pipeSurfaceU, pressureBucket, pressureColor };
