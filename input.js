// owns: pointer drawing/selection/wheel, stroke spacing
// edit for: mouse maps/spacing/pan-zoom gestures
const EDIT = { drawing: false, adaptive: false, lx: 0, ly: 0, px: 0, py: 0, distSince: 0, lastNode: null, hits: [], wheelAcc: 0, startExisting: false, strokeId: 0, linkId: 0 };
const SEL = { node: null, seg: null };
const HOV = { node: null, seg: null, nx: 0, ny: 0 };
const PAN = { active: false, id: -1, button: 0, sx: 0, sy: 0, lx: 0, ly: 0, moved: false };
const PINCH = { active: false, dist: 0, mx: 0, my: 0 };
const PTRS = new Map();
const PANCLICK = 4;
const _p = { x: 0, y: 0 };
const _pa = { x: 0, y: 0 };
const _pb = { x: 0, y: 0 };
const _snap = { found: false, x: 0, y: 0, cum: 0 };
function noteHit(res) {
	if (res.hit && EDIT.hits.indexOf(res.hit) < 0) EDIT.hits.push(res.hit);
}
function strokeBegin(x, y) {
	EDIT.drawing = true;
	EDIT.distSince = 0;
	EDIT.wheelAcc = 0;
	EDIT.hits.length = 0;
	EDIT.strokeId++;
	EDIT.linkId = 0;
	// picking pads are screen pixels at zoom 1; convert to world units so grab size stays constant on screen
	const existing = hitNodeAt(x, y, CFG.coincident / VIEW.zoom);
	let node = existing;
	if (!node) node = addNodeXY(x, y, CFG.nodeR, EDIT.strokeId);
	EDIT.startExisting = !!existing;
	nearXY(_p, node.x, node.y, x, y);
	EDIT.lx = _p.x;
	EDIT.ly = _p.y;
	EDIT.lastNode = node;
	EDIT.px = x;
	EDIT.py = y;
	SEL.node = node;
	SEL.seg = null;
	return node;
}
function findSnap(cx, cy, x, y, used) {
	_snap.found = false;
	const vx = x - cx, vy = y - cy;
	const len2 = vx * vx + vy * vy;
	if (len2 <= 0) return _snap;
	const segLen = Math.sqrt(len2);
	let bestDev = Infinity;
	for (let i = 0; i < GR.nodes.length; i++) {
		const n = GR.nodes[i];
		if (n === EDIT.lastNode) continue;
		nearXY(_p, n.x, n.y, cx, cy);
		const px = _p.x, py = _p.y;
		const t = clamp(((px - cx) * vx + (py - cy) * vy) / len2, 0, 1);
		const perp = Math.hypot(px - (cx + t * vx), py - (cy + t * vy));
		if (perp > 0.3 * CFG.L) continue;
		const cum = used + t * segLen;
		if (cum < 0.6 * CFG.L || cum > 1.4 * CFG.L) continue;
		const dev = Math.abs(cum - CFG.L);
		if (dev < bestDev) {
			bestDev = dev;
			_snap.found = true;
			_snap.x = px;
			_snap.y = py;
			_snap.cum = cum;
		}
	}
	return _snap;
}
function strokeMove(x, y) {
	if (!EDIT.drawing) return;
	let cx = EDIT.px, cy = EDIT.py, used = EDIT.distSince;
	for (let iter = 0; iter < 1000; iter++) {
		const vx = x - cx, vy = y - cy;
		const segLen = Math.hypot(vx, vy);
		if (segLen < 1e-12) break;
		let target = CFG.L, placeX = 0, placeY = 0, snapped = false;
		if (EDIT.adaptive) {
			findSnap(cx, cy, x, y, used);
			if (_snap.found) {
				target = _snap.cum - used;
				placeX = _snap.x;
				placeY = _snap.y;
				snapped = true;
			}
		}
		if (target <= 0) break;
		if (used + segLen < target) {
			used += segLen;
			break;
		}
		if (!snapped) {
			const adv = (target - used) / segLen;
			placeX = cx + vx * adv;
			placeY = cy + vy * adv;
		}
		const res = addDrawSeg(EDIT.lx, EDIT.ly, placeX, placeY, EDIT.lastNode, null, EDIT.strokeId);
		noteHit(res);
		EDIT.lastNode = res.node;
		EDIT.lx = res.x;
		EDIT.ly = res.y;
		cx = placeX;
		cy = placeY;
		used = 0;
	}
	EDIT.distSince = used;
	EDIT.px = x;
	EDIT.py = y;
}
function strokeEnd(x, y) {
	if (!EDIT.drawing) return;
	const pad = CFG.coincident / VIEW.zoom;
	let endNode = hitNodeAt(x, y, pad, EDIT.strokeId);
	const endExisting = !!endNode;
	if (!endNode) endNode = hitNodeAt(x, y, pad);
	const needsEnd = endNode && endNode !== EDIT.lastNode;
	if (Math.hypot(x - EDIT.lx, y - EDIT.ly) >= CFG.coincident || needsEnd) {
		const res = addDrawSeg(EDIT.lx, EDIT.ly, x, y, EDIT.lastNode, endNode, EDIT.strokeId);
		noteHit(res);
		EDIT.lastNode = res.node;
		EDIT.lx = res.x;
		EDIT.ly = res.y;
		SEL.node = res.node;
		SEL.seg = null;
	} else if (endNode) {
		SEL.node = endNode;
		SEL.seg = null;
	}
	for (let i = 0; i < EDIT.hits.length; i++) relaxChainsAt(EDIT.hits[i]);
	EDIT.hits.length = 0;
	EDIT.linkId = EDIT.startExisting && endExisting ? EDIT.strokeId : 0;
	EDIT.drawing = false;
	EDIT.distSince = 0;
	EDIT.lastNode = null;
}
function wheelResize(unit, step) {
	if (CFG.segMode) resizeSeg(unit, unit.w + step);
	else resizeNode(unit, unit.r + step);
}
function updateHover(x, y) {
	HOV.node = hitNodeAt(x, y, 3 / VIEW.zoom);
	HOV.nx = HITNODE.x;
	HOV.ny = HITNODE.y;
	if (HOV.node) {
		HOV.seg = null;
		return HOV.node;
	}
	const seg = nearestSegAt(x, y);
	HOV.seg = seg && HITSEG.dist <= 6 / VIEW.zoom ? seg : null;
	HOV.nx = HITSEG.x;
	HOV.ny = HITSEG.y;
	return null;
}
function deleteSelection() {
	if (SEL.node && GR.nodeById.has(SEL.node.id)) {
		removeNode(SEL.node);
		SEL.node = null;
		return true;
	}
	if (SEL.seg && GR.segById.has(SEL.seg.id)) {
		removeSeg(SEL.seg);
		SEL.seg = null;
		return true;
	}
	SEL.node = null;
	SEL.seg = null;
	return false;
}
function ptrDown(id, x, y) {
	let p = PTRS.get(id);
	if (!p) {
		p = { x: x, y: y };
		PTRS.set(id, p);
	} else {
		p.x = x;
		p.y = y;
	}
	return p;
}
function ptrUp(id) {
	PTRS.delete(id);
	if (PTRS.size < 2) PINCH.active = false;
}
function panBegin(id, button, sx, sy) {
	PAN.active = true;
	PAN.id = id;
	PAN.button = button;
	PAN.sx = sx;
	PAN.sy = sy;
	PAN.lx = sx;
	PAN.ly = sy;
	PAN.moved = false;
	return PAN;
}
// returns true once the press has travelled past the click threshold and applied a pan step
function panMove(id, sx, sy) {
	if (!PAN.active || PAN.id !== id) return false;
	if (!PAN.moved && Math.hypot(sx - PAN.sx, sy - PAN.sy) <= PANCLICK) return false;
	PAN.moved = true;
	panBy(sx - PAN.lx, sy - PAN.ly);
	PAN.lx = sx;
	PAN.ly = sy;
	return true;
}
// true only for a left press that never became a pan: a click, so the caller selects on release
function panEnd(id) {
	if (!PAN.active || PAN.id !== id) return false;
	const click = !PAN.moved && PAN.button === 0;
	PAN.active = false;
	PAN.id = -1;
	PAN.moved = false;
	return click;
}
function firstTwoPtrs() {
	_pa.x = 0; _pa.y = 0; _pb.x = 0; _pb.y = 0;
	let n = 0;
	const it = PTRS.values();
	let step = it.next();
	while (!step.done) {
		if (n === 0) { _pa.x = step.value.x; _pa.y = step.value.y; }
		else if (n === 1) { _pb.x = step.value.x; _pb.y = step.value.y; }
		n++;
		if (n >= 2) break;
		step = it.next();
	}
	return n;
}
// first call with two pointers only anchors the gesture; later calls zoom about the moving midpoint
function pinchSync() {
	if (firstTwoPtrs() < 2) {
		PINCH.active = false;
		return false;
	}
	const dist = Math.hypot(_pb.x - _pa.x, _pb.y - _pa.y);
	const mx = (_pa.x + _pb.x) * 0.5, my = (_pa.y + _pb.y) * 0.5;
	if (!PINCH.active) {
		PINCH.active = true;
		PINCH.dist = dist;
		PINCH.mx = mx;
		PINCH.my = my;
		return true;
	}
	if (dist > 0 && PINCH.dist > 0) zoomAt(PINCH.mx, PINCH.my, dist / PINCH.dist);
	panBy(mx - PINCH.mx, my - PINCH.my);
	PINCH.dist = dist;
	PINCH.mx = mx;
	PINCH.my = my;
	return true;
}
function initInput() {
	if (typeof document === "undefined") return;
	const cvs = $("c");
	const hideTip = () => { if (typeof uiHideTip === "function") uiHideTip(); };
	const selectAt = (e, x, y) => {
		updateHover(x, y);
		SEL.node = HOV.node;
		SEL.seg = HOV.node ? null : HOV.seg;
		if (typeof uiHoverTip === "function") uiHoverTip(e.clientX, e.clientY);
	};
	cvs.addEventListener("contextmenu", (e) => e.preventDefault());
	cvs.addEventListener("pointerdown", (e) => {
		const r = cvs.getBoundingClientRect();
		const sx = e.clientX - r.left, sy = e.clientY - r.top;
		ptrDown(e.pointerId, sx, sy);
		if (PTRS.size >= 2) {
			if (EDIT.drawing) {
				strokeEnd(EDIT.px, EDIT.py);
				EDIT.drawing = false;
			}
			PAN.active = false;
			PAN.id = -1;
			pinchSync();
			try { cvs.setPointerCapture(e.pointerId); } catch (err) {}
			hideTip();
			return;
		}
		screenToWorld(sx, sy, _p);
		if ((e.ctrlKey || e.metaKey) && e.button === 0) {
			strokeBegin(_p.x, _p.y);
			try { cvs.setPointerCapture(e.pointerId); } catch (err) {}
			hideTip();
		} else {
			panBegin(e.pointerId, e.button, sx, sy);
			try { cvs.setPointerCapture(e.pointerId); } catch (err) {}
		}
	});
	cvs.addEventListener("pointermove", (e) => {
		const r = cvs.getBoundingClientRect();
		const sx = e.clientX - r.left, sy = e.clientY - r.top;
		if (PTRS.has(e.pointerId) || e.buttons) ptrDown(e.pointerId, sx, sy);
		if (PTRS.size >= 2) {
			pinchSync();
			hideTip();
			return;
		}
		if (EDIT.drawing) {
			screenToWorld(sx, sy, _p);
			strokeMove(_p.x, _p.y);
			return;
		}
		if (PAN.active) {
			if (panMove(e.pointerId, sx, sy)) hideTip();
			return;
		}
		screenToWorld(sx, sy, _p);
		updateHover(_p.x, _p.y);
		if (typeof uiHoverTip === "function") uiHoverTip(e.clientX, e.clientY);
	});
	cvs.addEventListener("pointerup", (e) => {
		const wasDrawing = EDIT.drawing;
		const click = !wasDrawing && panEnd(e.pointerId);
		ptrUp(e.pointerId);
		if (wasDrawing) {
			const r = cvs.getBoundingClientRect();
			screenToWorld(e.clientX - r.left, e.clientY - r.top, _p);
			strokeEnd(_p.x, _p.y);
			return;
		}
		if (click && PTRS.size === 0) {
			const r = cvs.getBoundingClientRect();
			screenToWorld(e.clientX - r.left, e.clientY - r.top, _p);
			selectAt(e, _p.x, _p.y);
		}
	});
	cvs.addEventListener("pointercancel", (e) => {
		panEnd(e.pointerId);
		ptrUp(e.pointerId);
		if (EDIT.drawing) strokeEnd(EDIT.px, EDIT.py);
	});
	cvs.addEventListener("pointerleave", () => {
		if (PTRS.size > 0) return;
		HOV.node = null;
		HOV.seg = null;
		hideTip();
	});
	cvs.addEventListener("dblclick", () => resetView());
	cvs.addEventListener("wheel", (e) => {
		const r = cvs.getBoundingClientRect();
		const sx = e.clientX - r.left, sy = e.clientY - r.top;
		if (e.shiftKey) {
			screenToWorld(sx, sy, _p);
			updateHover(_p.x, _p.y);
			const unit = CFG.segMode ? (HOV.seg || SEL.seg) : (HOV.node || SEL.node);
			if (!unit) return;
			e.preventDefault();
			EDIT.wheelAcc += e.deltaY !== 0 ? e.deltaY : e.deltaX; // shift+wheel arrives on the x axis in some browsers
			while (EDIT.wheelAcc <= -40) { wheelResize(unit, 1); EDIT.wheelAcc += 40; }
			while (EDIT.wheelAcc >= 40) { wheelResize(unit, -1); EDIT.wheelAcc -= 40; }
			return;
		}
		if (EDIT.drawing) return;
		e.preventDefault();
		const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
		if (!d) return;
		// trackpad pinch arrives as ctrl+wheel with small deltas, so it gets a steeper rate; the clamp caps notch/trackpad spikes
		zoomAt(sx, sy, clamp(Math.exp(-d * (e.ctrlKey ? 0.008 : 0.0015)), 0.8, 1.25));
	}, { passive: false });
	window.addEventListener("keydown", (e) => {
		const tag = e.target && e.target.tagName;
		if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || tag === "BUTTON" || (e.target && e.target.isContentEditable)) return;
		if (e.code === "Space") {
			e.preventDefault();
			SIM.paused = !SIM.paused;
			if (typeof uiSyncPause === "function") uiSyncPause();
		} else if (e.key === "Delete" || e.key === "Backspace") {
			if (deleteSelection()) e.preventDefault();
		} else if (e.key === "Escape") {
			SEL.node = null;
			SEL.seg = null;
		} else if (e.key === "Home" || e.key === "0") {
			resetView();
		} else if (e.key === "+" || e.key === "=") {
			zoomAt(VIEW.cw * 0.5, VIEW.ch * 0.5, 1.25);
		} else if (e.key === "-" || e.key === "_") {
			zoomAt(VIEW.cw * 0.5, VIEW.ch * 0.5, 0.8);
		} else if (e.key === "ArrowLeft") {
			panBy(60, 0);
			e.preventDefault();
		} else if (e.key === "ArrowRight") {
			panBy(-60, 0);
			e.preventDefault();
		} else if (e.key === "ArrowUp") {
			panBy(0, 60);
			e.preventDefault();
		} else if (e.key === "ArrowDown") {
			panBy(0, -60);
			e.preventDefault();
		}
	});
}
if (typeof module !== "undefined") module.exports = { EDIT, SEL, HOV, strokeBegin, strokeMove, strokeEnd, updateHover, deleteSelection, initInput };
