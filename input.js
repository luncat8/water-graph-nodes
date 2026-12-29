// owns: pointer drawing/selection/wheel, stroke spacing
// edit for: mouse maps/spacing
const EDIT = { drawing: false, adaptive: false, lx: 0, ly: 0, px: 0, py: 0, distSince: 0, lastNode: null, hits: [], wheelAcc: 0, startExisting: false, strokeId: 0, linkId: 0 };
const SEL = { node: null, seg: null };
const HOV = { node: null, seg: null, nx: 0, ny: 0 };
const _p = { x: 0, y: 0 };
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
	const existing = hitNodeAt(x, y, CFG.coincident);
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
	let endNode = hitNodeAt(x, y, CFG.coincident, EDIT.strokeId);
	const endExisting = !!endNode;
	if (!endNode) endNode = hitNodeAt(x, y, CFG.coincident);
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
	HOV.node = hitNodeAt(x, y, 3);
	HOV.nx = HITNODE.x;
	HOV.ny = HITNODE.y;
	if (HOV.node) {
		HOV.seg = null;
		return HOV.node;
	}
	const seg = nearestSegAt(x, y);
	HOV.seg = seg && HITSEG.dist <= 6 ? seg : null;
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
function initInput() {
	if (typeof document === "undefined") return;
	const cvs = $("c");
	cvs.addEventListener("pointerdown", (e) => {
		const r = cvs.getBoundingClientRect();
		screenToWorld(e.clientX - r.left, e.clientY - r.top, _p);
		const x = _p.x, y = _p.y;
		if (e.ctrlKey) {
			strokeBegin(x, y);
			cvs.setPointerCapture(e.pointerId);
			if (typeof uiHideTip === "function") uiHideTip();
		} else if (e.button === 0) {
			updateHover(x, y);
			SEL.node = HOV.node;
			SEL.seg = HOV.node ? null : HOV.seg;
			if (typeof uiHoverTip === "function") uiHoverTip(e.clientX, e.clientY);
		}
	});
	cvs.addEventListener("pointermove", (e) => {
		const r = cvs.getBoundingClientRect();
		screenToWorld(e.clientX - r.left, e.clientY - r.top, _p);
		const x = _p.x, y = _p.y;
		if (EDIT.drawing) strokeMove(x, y);
		else {
			updateHover(x, y);
			if (typeof uiHoverTip === "function") uiHoverTip(e.clientX, e.clientY);
		}
	});
	cvs.addEventListener("pointerup", (e) => {
		if (!EDIT.drawing) return;
		const r = cvs.getBoundingClientRect();
		screenToWorld(e.clientX - r.left, e.clientY - r.top, _p);
		strokeEnd(_p.x, _p.y);
	});
	cvs.addEventListener("pointerleave", () => {
		HOV.node = null;
		HOV.seg = null;
		if (typeof uiHideTip === "function") uiHideTip();
	});
	cvs.addEventListener("wheel", (e) => {
		if (!e.shiftKey) return;
		const r = cvs.getBoundingClientRect();
		screenToWorld(e.clientX - r.left, e.clientY - r.top, _p);
		updateHover(_p.x, _p.y);
		const unit = CFG.segMode ? (HOV.seg || SEL.seg) : (HOV.node || SEL.node);
		if (!unit) return;
		e.preventDefault();
		EDIT.wheelAcc += e.deltaY !== 0 ? e.deltaY : e.deltaX; // shift+wheel arrives on the x axis in some browsers
		while (EDIT.wheelAcc <= -40) { wheelResize(unit, 1); EDIT.wheelAcc += 40; }
		while (EDIT.wheelAcc >= 40) { wheelResize(unit, -1); EDIT.wheelAcc -= 40; }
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
		}
	});
}
if (typeof module !== "undefined") module.exports = { EDIT, SEL, HOV, strokeBegin, strokeMove, strokeEnd, updateHover, deleteSelection, initInput };
