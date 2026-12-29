// owns: empty/Test A/Test B/Test C construction, save/load serialization
// edit for: scenes
const SAVE_KEY = "water-graph-nodes-v1";
function sceneA() {
	const count = Math.round(CFG.H / CFG.L);
	const nodes = [];
	for (let i = 0; i < count; i++) nodes.push(addNodeXY(CFG.W * 0.5, i * CFG.L, CFG.nodeR));
	for (let i = 0; i < count; i++) addSegDisp(nodes[i], nodes[(i + 1) % count], 0, CFG.L);
	nodes[0].water = nodes[0].cap;
}
function sceneB() {
	const cx = CFG.W * 0.5, cy = CFG.H * 0.5;
	const center = addNodeXY(cx, cy, CFG.nodeR);
	center.water = center.cap;
	const bearings = [180, 100, 90, 80];
	for (let i = 0; i < bearings.length; i++) {
		const rad = bearings[i] * Math.PI / 180;
		const dx = 60 * Math.sin(rad), dy = -60 * Math.cos(rad);
		const nb = addNodeXY(cx + dx, cy + dy, CFG.nodeR);
		addSegDisp(center, nb, dx, dy);
	}
}
function sceneDemo() {
	const patch = [];
	for (let y = 0; y < 4; y++) {
		const row = [];
		for (let x = 0; x < 5; x++) row.push(addNodeXY(70 + x * 20, 70 + y * 20, CFG.nodeR));
		patch.push(row);
	}
	for (let y = 0; y < 4; y++) {
		for (let x = 0; x < 5; x++) {
			if (x < 4) addSegDisp(patch[y][x], patch[y][x + 1], 20, 0);
			if (y < 3) addSegDisp(patch[y][x], patch[y + 1][x], 0, 20);
		}
	}
	const ridge = [];
	let prev = null;
	for (let i = 0; i < 16; i++) {
		const n = addNodeXY(140 + i * 34, 270 + Math.sin(i * 0.55) * 60, CFG.nodeR);
		ridge.push(n);
		if (prev) addSegDisp(prev, n, deltaWrap(n.x - prev.x, CFG.W), deltaWrap(n.y - prev.y, CFG.H));
		prev = n;
	}
	let p = ridge[8], bx = p.x, by = p.y;
	for (let i = 0; i < 7; i++) {
		const tx = bx + 26, ty = by + 30;
		const res = addDrawSeg(bx, by, tx, ty, p);
		p = res.node; bx = res.x; by = res.y;
	}
	p = addNodeXY(210, 90, CFG.nodeR);
	const diag0 = p;
	bx = p.x; by = p.y;
	for (let i = 0; i < 8; i++) {
		const tx = bx + 42, ty = by + 36;
		const res = addDrawSeg(bx, by, tx, ty, p);
		p = res.node; bx = res.x; by = res.y;
	}
	patch[0][0].water = patch[0][0].cap;
	ridge[4].water = ridge[4].cap * 0.75;
	diag0.water = diag0.cap * 0.5;
}
function serializeGraph() {
	const data = { v: 1, theta: GRAV.thetaDeg, s: GRAV.s, nodes: [], segs: [] };
	for (let i = 0; i < GR.nodes.length; i++) {
		const n = GR.nodes[i];
		data.nodes.push({ id: n.id, x: n.x, y: n.y, r: n.r, water: n.water });
	}
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		data.segs.push([s.na.id, s.nb.id, s.dx, s.dy]);
	}
	return data;
}
function restoreGraph(data) {
	if (!data || !Array.isArray(data.nodes) || !Array.isArray(data.segs)) return false;
	clearGraph();
	setGravity(isFinite(data.theta) ? data.theta : 180, isFinite(data.s) ? data.s : 1);
	const byId = new Map();
	for (let i = 0; i < data.nodes.length; i++) {
		const p = data.nodes[i];
		if (!p || !isFinite(p.x) || !isFinite(p.y)) continue;
		const node = addNodeXY(p.x, p.y, isFinite(p.r) && p.r > 0 ? p.r : CFG.nodeR);
		node.water = clamp(isFinite(p.water) ? p.water : 0, 0, node.cap);
		byId.set(p.id, node);
	}
	for (let i = 0; i < data.segs.length; i++) {
		const q = data.segs[i];
		if (!q) continue;
		const na = byId.get(q[0]), nb = byId.get(q[1]);
		if (na && nb) addSegDisp(na, nb, q[2], q[3]);
	}
	finishLoad();
	return true;
}
function saveGraph() {
	try {
		localStorage.setItem(SAVE_KEY, JSON.stringify(serializeGraph()));
		return true;
	} catch (e) {
		return false;
	}
}
function loadGraph() {
	let data = null;
	try {
		data = JSON.parse(localStorage.getItem(SAVE_KEY));
	} catch (e) {
		return false;
	}
	return restoreGraph(data);
}
function finishLoad() {
	simResetTotals();
	if (typeof uiSyncGravity === "function") uiSyncGravity();
}
function loadScene(name) {
	clearGraph();
	setGravity(180, 1);
	if (name === "A") sceneA();
	else if (name === "B") sceneB();
	else if (name === "C") sceneDemo();
	finishLoad();
	return name;
}
if (typeof module !== "undefined") module.exports = { loadScene, sceneA, sceneB, sceneDemo, serializeGraph, restoreGraph, saveGraph, loadGraph };
