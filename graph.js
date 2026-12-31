// owns: nodes/segments topology: add/split/merge/subdivide
// edit for: graph ops
const GR = { nodes: [], segs: [], nodeById: new Map(), segById: new Map(), nextNodeId: 1, nextSegId: 1 };
const HITNODE = { node: null, x: 0, y: 0, dist: 0 };
const HITSEG = { seg: null, x: 0, y: 0, dist: 0 };
const DRAWRES = { node: null, x: 0, y: 0, hit: null };
const _nnP = { x: 0, y: 0 };
const _nsA = { x: 0, y: 0 };
const _spA = { x: 0, y: 0 };
const _ddA = { x: 0, y: 0 };
const _ddM = { x: 0, y: 0 };
const _ddHits = [];
const _rchNodes = [], _rchSegs = [], _rchInc = [], _rchDone = [];
const _rchX = [], _rchY = [], _rchNX = [], _rchNY = [];
let _bT = 0, _bKind = -1, _bNode = null, _bSeg = null, _bX = 0, _bY = 0;
function areaOf(r) {
	return Math.PI * r * r;
}
function deriveNode(node) {
	node.area = areaOf(node.r);
	node.cap = node.area * CFG.maxDepth;
}
function addNodeXY(x, y, r, strokeId) {
	const node = {
		id: GR.nextNodeId++,
		x: wrapCoord(x, CFG.W),
		y: wrapCoord(y, CFG.H),
		r: r === undefined ? CFG.nodeR : r,
		drawR: r === undefined ? CFG.nodeR : r,
		strokeId: strokeId === undefined ? 0 : strokeId,
		area: 0, cap: 0, water: 0,
		outTot: 0, inTot: 0, outScale: 1, inScale: 1, nextWater: 0
	};
	deriveNode(node);
	GR.nodes.push(node);
	GR.nodeById.set(node.id, node);
	return node;
}
function segLenRes(seg) {
	seg.len = Math.hypot(seg.dx, seg.dy);
	seg.res = CFG.baseRes * seg.len;
	seg.cap = seg.w * seg.len * CFG.maxDepth;
}
function refreshRes() {
	for (let i = 0; i < GR.segs.length; i++) segLenRes(GR.segs[i]);
}
function samePlace(s, na, nb, dx, dy) {
	if (s.na === na && s.nb === nb) return Math.abs(s.dx - dx) < 1e-9 && Math.abs(s.dy - dy) < 1e-9;
	if (s.na === nb && s.nb === na) return Math.abs(s.dx + dx) < 1e-9 && Math.abs(s.dy + dy) < 1e-9;
	return false;
}
function dupOf(seg) {
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s !== seg && samePlace(s, seg.na, seg.nb, seg.dx, seg.dy)) return s;
	}
	return null;
}
function addSegDisp(na, nb, dx, dy) {
	if (!na || !nb || na === nb) return null;
	if (!(dx * dx + dy * dy > 1e-18)) return null;
	for (let i = 0; i < GR.segs.length; i++) {
		if (samePlace(GR.segs[i], na, nb, dx, dy)) return GR.segs[i];
	}
	const seg = {
		id: GR.nextSegId++,
		a: na.id, b: nb.id, na: na, nb: nb,
		dx: dx, dy: dy, len: 0, res: 0,
		drop: 0, pot: 0, propRate: 0, propVol: 0, accVol: 0, actRate: 0,
		w: CFG.segW, water: 0, cap: 0, h: 0, headA: 0, headB: 0, qA: 0, qB: 0,
		ouTot: 0, inTot: 0, outScale: 1, inScale: 1, dW: 0,
		pPos: ((GR.nextSegId * 0.6180339) % 1),
		strokeId: 0
	};
	segLenRes(seg);
	GR.segs.push(seg);
	GR.segById.set(seg.id, seg);
	return seg;
}
function findSegBetween(a, b) {
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if ((s.na === a && s.nb === b) || (s.na === b && s.nb === a)) return s;
	}
	return null;
}
function removeSeg(seg) {
	if (typeof drainNode === "function") drainNode(seg);
	const i = GR.segs.indexOf(seg);
	if (i >= 0) GR.segs.splice(i, 1);
	GR.segById.delete(seg.id);
	if (typeof SEL !== "undefined" && SEL.seg === seg) SEL.seg = null;
	if (typeof HOV !== "undefined" && HOV.seg === seg) HOV.seg = null;
}
function clearGraph() {
	GR.nodes.length = 0;
	GR.segs.length = 0;
	GR.nodeById.clear();
	GR.segById.clear();
	GR.nextNodeId = 1;
	GR.nextSegId = 1;
	DRAWRES.node = null;
	DRAWRES.hit = null;
	if (typeof SEL !== "undefined") {
		SEL.node = null;
		SEL.seg = null;
	}
	if (typeof HOV !== "undefined") {
		HOV.node = null;
		HOV.seg = null;
	}
	if (typeof EDIT !== "undefined") {
		EDIT.drawing = false;
		EDIT.lastNode = null;
		EDIT.startExisting = false;
		EDIT.linkId = 0;
		if (EDIT.hits) EDIT.hits.length = 0;
	}
}
function resizeNode(node, r) {
	if (!node || !isFinite(r)) return node ? node.r : 0;
	const minR = Math.sqrt(Math.max(0, node.water / CFG.maxDepth) / Math.PI);
	if (r < minR) r = minR;
	node.r = r;
	deriveNode(node);
	return node.r;
}
function takeWater(seg) {
	const v = seg.water;
	seg.water = 0;
	return v;
}
// returns the part that did not fit; callers count it as removed
function giveWater(seg, amt) {
	if (!(amt > 0)) return 0;
	const room = seg.cap - seg.water;
	const add = amt < room ? amt : room;
	if (!(add > 0)) return amt;
	seg.water += add;
	return amt - add;
}
function adoptSegWater(seg, w, amt) {
	seg.w = w;
	segLenRes(seg);
	SIM.removed += giveWater(seg, amt);
}
function resizeSeg(seg, w) {
	if (!seg || !isFinite(w)) return seg ? seg.w : 0;
	const minW = Math.max(2, seg.water / (seg.len * CFG.maxDepth));
	seg.w = clamp(w, minW, 40);
	segLenRes(seg);
	refreshDrawRadii();
	return seg.w;
}
function refreshDrawRadii() {
	for (let i = 0; i < GR.nodes.length; i++) GR.nodes[i].drawR = GR.nodes[i].r;
	if (!CFG.segMode) return;
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i], h = s.w * 0.5;
		if (h > s.na.drawR) s.na.drawR = h;
		if (h > s.nb.drawR) s.nb.drawR = h;
	}
}
function nodeDrawR(n) {
	return CFG.segMode ? n.drawR : n.r;
}
const _nst = { water: 0, cap: 0 };
// pipe mode keeps node water at 0; a junction's storage is the sum of its pipes
function nodeStorage(n) {
	if (!CFG.segMode) {
		_nst.water = n.water;
		_nst.cap = n.cap;
		return _nst;
	}
	let w = 0, c = 0;
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s.na === n || s.nb === n) { w += s.water; c += s.cap; }
	}
	_nst.water = w;
	_nst.cap = c;
	return _nst;
}
// mean depth over the channel: integral of clamp(h + drop*t, 0, D) over t in [0,1]
function trapDepth(h, drop, p, q) {
	const D = CFG.maxDepth;
	const a = clamp(h + drop * p, 0, D), b = clamp(h + drop * q, 0, D);
	return (q - p) * (a + b) * 0.5;
}
function segDepthMean(h, drop) {
	const D = CFG.maxDepth;
	if (!(Math.abs(drop) > 1e-12)) return clamp(h, 0, D);
	const t0 = clamp(-h / drop, 0, 1), t1 = clamp((D - h) / drop, 0, 1);
	const lo = Math.min(t0, t1), hi = Math.max(t0, t1);
	return trapDepth(h, drop, 0, lo) + trapDepth(h, drop, lo, hi) + trapDepth(h, drop, hi, 1);
}
function segWaterAt(seg, h) {
	return seg.w * seg.len * segDepthMean(h, dropOf(seg));
}
// bisection on the monotone volume curve; 40 halvings keep the round-trip within 1e-6
function segSolveH(seg) {
	const drop = dropOf(seg);
	const D = CFG.maxDepth;
	const hLo = Math.min(0, -drop), hHi = D + Math.max(0, -drop);
	const area = seg.w * seg.len;
	const target = area > 0 ? seg.water / area : 0;
	let lo = hLo, hi = hHi;
	for (let k = 0; k < 40; k++) {
		const mid = (lo + hi) * 0.5;
		if (segDepthMean(mid, drop) < target) lo = mid;
		else hi = mid;
	}
	seg.h = (lo + hi) * 0.5;
	seg.headA = clamp(seg.h, 0, D);
	seg.headB = clamp(seg.h + drop, 0, D);
	return seg.h;
}
function nearestNodeAt(x, y, tol) {
	let best = null;
	let bd = tol * tol;
	for (let i = 0; i < GR.nodes.length; i++) {
		const n = GR.nodes[i];
		nearXY(_nnP, n.x, n.y, x, y);
		const ex = _nnP.x - x, ey = _nnP.y - y;
		const d2 = ex * ex + ey * ey;
		if (d2 <= bd) { bd = d2; best = n; }
	}
	return best;
}
function hitNodeAt(x, y, pad, ignoreStrokeId) {
	HITNODE.node = null;
	HITNODE.dist = Infinity;
	let bestScore = Infinity;
	for (let i = 0; i < GR.nodes.length; i++) {
		const n = GR.nodes[i];
		if (ignoreStrokeId !== undefined && n.strokeId === ignoreStrokeId) continue;
		nearXY(_nnP, n.x, n.y, x, y);
		const ex = _nnP.x - x, ey = _nnP.y - y;
		const dist = Math.hypot(ex, ey);
		const score = dist - nodeDrawR(n);
		if (score <= pad && score < bestScore) {
			bestScore = score;
			HITNODE.node = n;
			HITNODE.x = _nnP.x;
			HITNODE.y = _nnP.y;
			HITNODE.dist = dist;
		}
	}
	return HITNODE.node;
}
function nearestSegAt(x, y) {
	HITSEG.seg = null;
	HITSEG.dist = Infinity;
	HITSEG.x = x;
	HITSEG.y = y;
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		nearXY(_nsA, s.na.x, s.na.y, x, y);
		const ax = _nsA.x, ay = _nsA.y;
		const len2 = s.dx * s.dx + s.dy * s.dy;
		const t = len2 > 0 ? clamp(((x - ax) * s.dx + (y - ay) * s.dy) / len2, 0, 1) : 0;
		const px = ax + t * s.dx, py = ay + t * s.dy;
		const dist = Math.hypot(x - px, y - py);
		if (dist < HITSEG.dist) {
			HITSEG.seg = s;
			HITSEG.x = px;
			HITSEG.y = py;
			HITSEG.dist = dist;
		}
	}
	return HITSEG.seg;
}
function subdivideSeg(seg, strokeId) {
	if (!seg || seg.len <= CFG.subdivFactor * CFG.L) return seg;
	const na = seg.na, nb = seg.nb, dx = seg.dx, dy = seg.dy;
	const pieces = Math.max(2, Math.round(seg.len / CFG.L));
	const ax = na.x, ay = na.y;
	const w = seg.w, water = takeWater(seg);
	const mark = strokeId === undefined ? seg.strokeId : strokeId;
	removeSeg(seg);
	let prev = na;
	let last = null;
	for (let i = 1; i <= pieces; i++) {
		let node = nb;
		if (i < pieces) {
			const px = ax + dx * (i / pieces), py = ay + dy * (i / pieces);
			node = nearestNodeAt(px, py, CFG.coincident) || addNodeXY(px, py, CFG.nodeR, mark);
		}
		last = addSegDisp(prev, node, dx / pieces, dy / pieces);
		if (last) {
			last.strokeId = mark;
			adoptSegWater(last, w, water / pieces);
		}
		prev = node;
	}
	return last;
}
function degreeOf(node) {
	let d = 0;
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s.na === node || s.nb === node) d++;
	}
	return d;
}
function otherSegAt(seg, node) {
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s !== seg && (s.na === node || s.nb === node)) return s;
	}
	return null;
}
// interior nodes take equal arc-length steps along the original polyline: the path itself stays put, junctions stay anchored
function relaxChain(seg0, junc) {
	_rchNodes.length = 0;
	_rchSegs.length = 0;
	_rchX.length = 0;
	_rchY.length = 0;
	_rchNodes.push(junc);
	_rchX.push(junc.x);
	_rchY.push(junc.y);
	let cur = junc, seg = seg0, done = false;
	for (let guard = 0; guard <= GR.nodes.length + 1 && !done; guard++) {
		if (!seg) return 0;
		const nxt = seg.na === cur ? seg.nb : seg.na;
		const fwd = seg.na === cur;
		_rchSegs.push(seg);
		_rchNodes.push(nxt);
		_rchX.push(_rchX[_rchX.length - 1] + (fwd ? seg.dx : -seg.dx));
		_rchY.push(_rchY[_rchY.length - 1] + (fwd ? seg.dy : -seg.dy));
		if (nxt === junc || degreeOf(nxt) !== 2) { done = true; break; }
		for (let i = 1; i < _rchNodes.length - 1; i++) {
			if (_rchNodes[i] === nxt) return 0;
		}
		const ns = otherSegAt(seg, nxt);
		if (!ns) return 0;
		cur = nxt;
		seg = ns;
	}
	if (!done) return 0;
	const pieces = _rchSegs.length;
	if (pieces < 2) return 0;
	let total = 0;
	for (let i = 0; i < pieces; i++) total += Math.hypot(_rchX[i + 1] - _rchX[i], _rchY[i + 1] - _rchY[i]);
	if (!(total > 0)) return 0;
	const stepLen = total / pieces;
	_rchNX.length = 0;
	_rchNY.length = 0;
	_rchNX.push(_rchX[0]);
	_rchNY.push(_rchY[0]);
	let idx = 0, cum = 0;
	for (let k = 1; k < pieces; k++) {
		const target = stepLen * k;
		while (idx < pieces - 1) {
			const sl = Math.hypot(_rchX[idx + 1] - _rchX[idx], _rchY[idx + 1] - _rchY[idx]);
			if (cum + sl >= target || sl <= 0) break;
			cum += sl;
			idx++;
		}
		const sl = Math.hypot(_rchX[idx + 1] - _rchX[idx], _rchY[idx + 1] - _rchY[idx]);
		const t = sl > 0 ? (target - cum) / sl : 0;
		_rchNX.push(_rchX[idx] + (_rchX[idx + 1] - _rchX[idx]) * t);
		_rchNY.push(_rchY[idx] + (_rchY[idx + 1] - _rchY[idx]) * t);
	}
	_rchNX.push(_rchX[_rchX.length - 1]);
	_rchNY.push(_rchY[_rchY.length - 1]);
	for (let i = 1; i < _rchNodes.length - 1; i++) {
		const node = _rchNodes[i];
		node.x = wrapCoord(_rchNX[i], CFG.W);
		node.y = wrapCoord(_rchNY[i], CFG.H);
	}
	for (let i = 0; i < pieces; i++) {
		const seg = _rchSegs[i];
		const ndx = _rchNX[i + 1] - _rchNX[i], ndy = _rchNY[i + 1] - _rchNY[i];
		if (seg.na === _rchNodes[i]) { seg.dx = ndx; seg.dy = ndy; }
		else { seg.dx = -ndx; seg.dy = -ndy; }
		segLenRes(seg);
	}
	return 1;
}
function relaxChainsAt(junc) {
	if (!junc || !CFG.relaxCross) return 0;
	_rchInc.length = 0;
	_rchDone.length = 0;
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s.na === junc || s.nb === junc) _rchInc.push(s);
	}
	let done = 0;
	for (let i = 0; i < _rchInc.length; i++) {
		const seg0 = _rchInc[i];
		let seen = false;
		for (let j = 0; j < _rchDone.length; j++) {
			if (_rchDone[j] === seg0) { seen = true; break; }
		}
		if (seen) continue;
		done += relaxChain(seg0, junc);
		for (let j = 0; j < _rchSegs.length; j++) _rchDone.push(_rchSegs[j]);
	}
	return done;
}
function splitSegAt(seg, x, y) {
	nearXY(_spA, seg.na.x, seg.na.y, x, y);
	const ax = _spA.x, ay = _spA.y;
	const bx = ax + seg.dx, by = ay + seg.dy;
	const ct = CFG.coincident * CFG.coincident;
	const dax = x - ax, day = y - ay;
	if (dax * dax + day * day <= ct) return seg.na;
	const dbx = x - bx, dby = y - by;
	if (dbx * dbx + dby * dby <= ct) return seg.nb;
	const na = seg.na, nb = seg.nb;
	const d1x = x - ax, d1y = y - ay, d2x = bx - x, d2y = by - y;
	const mid = addNodeXY(x, y, CFG.nodeR, seg.strokeId);
	const w = seg.w, water = takeWater(seg), len = seg.len;
	removeSeg(seg);
	const s1 = addSegDisp(na, mid, d1x, d1y);
	const s2 = addSegDisp(mid, nb, d2x, d2y);
	const l1 = s1 ? s1.len : 0, l2 = s2 ? s2.len : 0;
	if (s1) adoptSegWater(s1, w, water * l1 / (l1 + l2));
	if (s2) adoptSegWater(s2, w, water * l2 / (l1 + l2));
	if (s1) subdivideSeg(s1);
	if (s2) subdivideSeg(s2);
	relaxChainsAt(mid);
	return mid;
}
function mergeNodes(keep, drop) {
	if (!keep || !drop || keep === drop) return keep;
	const adjX = deltaWrap(keep.x - drop.x, CFG.W);
	const adjY = deltaWrap(keep.y - drop.y, CFG.H);
	keep.area += drop.area;
	keep.water += drop.water;
	keep.r = Math.sqrt(keep.area / Math.PI);
	keep.cap = keep.area * CFG.maxDepth;
	const inc = [];
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s.na === drop || s.nb === drop) inc.push(s);
	}
	for (let i = 0; i < inc.length; i++) {
		const s = inc[i];
		if (s.na === drop) {
			s.na = keep; s.a = keep.id;
			s.dx -= adjX; s.dy -= adjY;
		} else {
			s.nb = keep; s.b = keep.id;
			s.dx += adjX; s.dy += adjY;
		}
		segLenRes(s);
	}
	for (let i = 0; i < inc.length; i++) {
		const s = inc[i];
		if (!GR.segById.has(s.id)) continue;
		if (s.na === s.nb) { removeSeg(s); continue; }
		const d = dupOf(s);
		if (d) {
			SIM.removed += giveWater(d, takeWater(s));
			removeSeg(s);
		}
	}
	const idx = GR.nodes.indexOf(drop);
	if (idx >= 0) GR.nodes.splice(idx, 1);
	GR.nodeById.delete(drop.id);
	if (typeof SEL !== "undefined" && SEL.node === drop) SEL.node = keep;
	return keep;
}
function removeNode(node) {
	if (!node || !GR.nodeById.has(node.id)) return false;
	if (typeof drainNode === "function") drainNode(node);
	const inc = [];
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s.na === node || s.nb === node) inc.push(s);
	}
	for (let i = 0; i < inc.length; i++) removeSeg(inc[i]);
	const idx = GR.nodes.indexOf(node);
	if (idx >= 0) GR.nodes.splice(idx, 1);
	GR.nodeById.delete(node.id);
	if (typeof SEL !== "undefined" && SEL.node === node) SEL.node = null;
	if (typeof HOV !== "undefined" && HOV.node === node) HOV.node = null;
	if (typeof EDIT !== "undefined" && EDIT.lastNode === node) { EDIT.lastNode = null; EDIT.drawing = false; }
	return true;
}
function considerHit(t, x, y, kind, node, seg) {
	if (t < 0 || t > 1) return;
	if (t < _bT - 1e-9 || (Math.abs(t - _bT) <= 1e-9 && kind !== 0 && _bKind === 0)) {
		_bT = t; _bKind = kind; _bNode = node; _bSeg = seg; _bX = x; _bY = y;
	}
}
function considerPoint(px, py, node, seg, curX, curY, vx, vy, vlen2) {
	const t = ((px - curX) * vx + (py - curY) * vy) / vlen2;
	if (t <= 0 || t >= 1) return;
	const qx = curX + t * vx, qy = curY + t * vy;
	// an endpoint sitting on the start point projects to t≈0±rounding; that is not a hit
	const fx = qx - curX, fy = qy - curY;
	if (fx * fx + fy * fy <= CFG.coincident * CFG.coincident) return;
	const ex = px - qx, ey = py - qy;
	if (ex * ex + ey * ey <= CFG.coincident * CFG.coincident) considerHit(t, qx, qy, 1, node, seg);
}
function addDrawSeg(x1, y1, x2, y2, startNode, endNodeHint, strokeId, stopAtFirstHit) {
	DRAWRES.node = null;
	DRAWRES.hit = null;
	const mark = strokeId === undefined ? 0 : strokeId;
	let curNode = startNode && GR.nodeById.get(startNode.id) === startNode ? startNode : null;
	curNode = curNode || nearestNodeAt(x1, y1, CFG.coincident) || addNodeXY(x1, y1, CFG.nodeR, mark);
	nearXY(_ddA, curNode.x, curNode.y, x1, y1);
	let curX = _ddA.x, curY = _ddA.y;
	const ct = CFG.coincident * CFG.coincident;
	let hitNode = null;
	_ddHits.length = 0;
	for (let iter = 0; iter < 10000; iter++) {
		const vx = x2 - curX, vy = y2 - curY;
		const vlen2 = vx * vx + vy * vy;
		if (vlen2 < 1e-18) break;
		_bT = Infinity; _bKind = -1; _bNode = null; _bSeg = null; _bX = 0; _bY = 0;
		for (let i = 0; i < GR.segs.length; i++) {
			const s = GR.segs[i];
			nearXY(_ddA, s.na.x, s.na.y, curX, curY);
			const ax = _ddA.x, ay = _ddA.y;
			const bx = ax + s.dx, by = ay + s.dy;
			considerPoint(ax, ay, s.na, s, curX, curY, vx, vy, vlen2);
			considerPoint(bx, by, s.nb, s, curX, curY, vx, vy, vlen2);
			segSegHit(curX, curY, x2, y2, ax, ay, bx, by);
			if (HIT.hit && HIT.t > 0) {
				const ex = HIT.x - curX, ey = HIT.y - curY;
				if (ex * ex + ey * ey > ct) {
					const dax = HIT.x - ax, day = HIT.y - ay;
					const dbx = HIT.x - bx, dby = HIT.y - by;
					if (dax * dax + day * day <= ct) considerHit(HIT.t, HIT.x, HIT.y, 1, s.na, s);
					else if (dbx * dbx + dby * dby <= ct) considerHit(HIT.t, HIT.x, HIT.y, 1, s.nb, s);
					else considerHit(HIT.t, HIT.x, HIT.y, 0, null, s);
				}
			}
			const sl2 = s.dx * s.dx + s.dy * s.dy;
			if (sl2 > 0) {
				const u = ((x2 - ax) * s.dx + (y2 - ay) * s.dy) / sl2;
				if (u > 0 && u < 1) {
					const px = ax + u * s.dx, py = ay + u * s.dy;
					const ex = x2 - px, ey = y2 - py;
					const fx = px - curX, fy = py - curY;
					if (ex * ex + ey * ey <= ct && fx * fx + fy * fy > ct) {
						const dax = px - ax, day = py - ay;
						const dbx = px - bx, dby = py - by;
						if (dax * dax + day * day <= ct) considerHit(1, px, py, 1, s.na, s);
						else if (dbx * dbx + dby * dby <= ct) considerHit(1, px, py, 1, s.nb, s);
						else considerHit(1, px, py, 0, null, s);
					}
				}
			}
		}
		if (_bKind < 0) break;
		let mid = _bKind === 1 ? _bNode : splitSegAt(_bSeg, _bX, _bY);
		if (_bKind === 0) {
			const nearNode = nearestNodeAt(_bX, _bY, CFG.mergeTol);
			if (nearNode && nearNode !== mid && nearNode !== curNode) {
				mergeNodes(nearNode, mid);
				mid = nearNode;
			}
		}
		nearXY(_ddM, mid.x, mid.y, curX, curY);
		const pdx = _ddM.x - curX, pdy = _ddM.y - curY;
		if (mid !== curNode && pdx * pdx + pdy * pdy > 1e-18) {
			const piece = addSegDisp(curNode, mid, pdx, pdy);
			if (piece) {
				piece.strokeId = mark;
				subdivideSeg(piece, mark);
			}
		}
		hitNode = mid;
		_ddHits.push(mid);
		curX = _bX;
		curY = _bY;
		curNode = mid;
		if (stopAtFirstHit) break;
	}
	if (stopAtFirstHit && hitNode) {
		endNodeHint = hitNode;
		x2 = curX;
		y2 = curY;
	}
	let endNode = endNodeHint && GR.nodeById.get(endNodeHint.id) === endNodeHint ? endNodeHint : null;
	if (!endNode) endNode = nearestNodeAt(x2, y2, CFG.coincident);
	if (!endNode) endNode = addNodeXY(x2, y2, CFG.nodeR, mark);
	nearXY(_ddM, endNode.x, endNode.y, x2, y2);
	const ex = _ddM.x, ey = _ddM.y;
	nearXY(_ddA, curNode.x, curNode.y, curX, curY);
	if (endNode !== curNode) {
		const piece = addSegDisp(curNode, endNode, ex - _ddA.x, ey - _ddA.y);
		if (piece) {
			piece.strokeId = mark;
			subdivideSeg(piece, mark);
		}
	}
	for (let i = 0; i < _ddHits.length; i++) relaxChainsAt(_ddHits[i]);
	DRAWRES.node = endNode;
	DRAWRES.x = ex;
	DRAWRES.y = ey;
	DRAWRES.hit = hitNode;
	return DRAWRES;
}
const SPAWN_MIN_GRADE = 0.02;
// Draw a downhill ray like paint, but stop at the first connection. The junction
// is eligible for a later spawn only through the normal pressure/drain checks.
// Angle and tiny-merge guards refuse before the graph is changed.
function spawnDrainFrom(unit) {
	if (!unit || GRAV.s <= 0) return null;
	const end = CFG.segMode ? (dropOf(unit) >= 0 ? unit.nb : unit.na) : unit;
	const ex = end.x, ey = end.y;
	let ux = GRAV.dx, uy = GRAV.dy;
	if (CFG.heightmap) {
		elevGrad(ex, ey, ELEV_GRAD);
		if (ELEV_GRAD.mag <= SPAWN_MIN_GRADE) return null;
		ux = -ELEV_GRAD.gx / ELEV_GRAD.mag;
		uy = -ELEV_GRAD.gy / ELEV_GRAD.mag;
	}
	const nx = ex + ux * CFG.L, ny = ey + uy * CFG.L;
	const target = nearestNodeAt(nx, ny, CFG.mergeTol);
	let tdx, tdy, tlen;
	if (target && target !== end) {
		nearXY(_spA, target.x, target.y, ex, ey);
		tdx = _spA.x - ex; tdy = _spA.y - ey;
		tlen = Math.hypot(tdx, tdy);
		if (tlen < 0.5 * CFG.L) return null;
	} else {
		tdx = ux * CFG.L; tdy = uy * CFG.L; tlen = CFG.L;
	}
	ux = tdx / tlen; uy = tdy / tlen;
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s.na !== end && s.nb !== end) continue;
		const sdx = s.na === end ? s.dx : -s.dx, sdy = s.na === end ? s.dy : -s.dy;
		const slen = Math.hypot(sdx, sdy);
		if (slen <= 1e-12) continue;
		const ang = Math.acos(clamp((ux * sdx + uy * sdy) / slen, -1, 1)) * 180 / Math.PI;
		if (ang < CFG.minSpawnAngle) return null;
	}
	const nextSegId = GR.nextSegId;
	addDrawSeg(ex, ey, nx, ny, end, target && target !== end ? target : null, 0, true);
	let fallback = null;
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s.id < nextSegId) continue;
		if (!fallback) fallback = s;
		if (s.na === end || s.nb === end) return s;
	}
	if (target && target !== end && DRAWRES.node === target) {
		const merged = findSegBetween(end, target);
		if (merged) return merged;
	}
	return fallback;
}
if (typeof module !== "undefined") module.exports = { GR, HITNODE, HITSEG, DRAWRES, areaOf, addNodeXY, addSegDisp, findSegBetween, removeSeg, removeNode, clearGraph, resizeNode, refreshRes, nearestNodeAt, hitNodeAt, nearestSegAt, subdivideSeg, splitSegAt, mergeNodes, addDrawSeg, degreeOf, relaxChain, relaxChainsAt, spawnDrainFrom };
