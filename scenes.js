// owns: empty/Test A/Test B/Test C/Test D construction, save/load serialization
// edit for: scenes
const SAVE_KEY = "water-graph-nodes-v1";
// node mode fills the nearest node, pipe mode the nearest segment
function addWaterAt(x, y, frac) {
	const unit = CFG.segMode ? nearestSegAt(x, y) : nearestNodeAt(x, y, CFG.W);
	if (unit) unit.water = clamp(frac, 0, 1) * unit.cap;
	return unit;
}
function sceneA() {
	const count = Math.round(CFG.H / CFG.L);
	const nodes = [];
	for (let i = 0; i < count; i++) nodes.push(addNodeXY(CFG.W * 0.5, i * CFG.L, CFG.nodeR));
	for (let i = 0; i < count; i++) {
		const dy = i + 1 < count ? CFG.L : CFG.H - nodes[i].y;
		addSegDisp(nodes[i], nodes[(i + 1) % count], 0, dy);
	}
	addWaterAt(CFG.W * 0.5, CFG.L * 0.25, 1);
}
function sceneB() {
	const cx = CFG.W * 0.5, cy = CFG.H * 0.5;
	const center = addNodeXY(cx, cy, CFG.nodeR);
	const bearings = [180, 100, 90, 80];
	let first = null;
	for (let i = 0; i < bearings.length; i++) {
		const rad = bearings[i] * Math.PI / 180;
		const dx = 60 * Math.sin(rad), dy = -60 * Math.cos(rad);
		const nb = addNodeXY(cx + dx, cy + dy, CFG.nodeR);
		const seg = addSegDisp(center, nb, dx, dy);
		if (i === 0) first = seg;
	}
	if (CFG.segMode) first.water = first.cap;
	else center.water = center.cap;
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
	addWaterAt(patch[0][0].x, patch[0][0].y, 1);
	addWaterAt(ridge[4].x, ridge[4].y, 0.75);
	addWaterAt(diag0.x, diag0.y, 0.5);
}
// Test D: a 170deg, 10-node line with its bottom six nodes full. Spacing 2L
// keeps the vertical wrap column clear of nearby nodes until it closes at the bottom.
function sceneSpawn() {
	CFG.segMode = false;
	CFG.spawnEnabled = true;
	CFG.pressureThreshold = 2;
	CFG.minSpawnAngle = 30;
	const step = 2 * CFG.L;
	const rad = 170 * Math.PI / 180;
	const dx = step * Math.sin(rad), dy = -step * Math.cos(rad);
	const bx = CFG.W * 0.5, by = CFG.H - CFG.L;
	const nodes = [];
	for (let i = 0; i < 10; i++) {
		const k = 9 - i;
		nodes.push(addNodeXY(bx - k * dx, by - k * dy, CFG.nodeR));
	}
	for (let i = 0; i < 9; i++) addSegDisp(nodes[i], nodes[i + 1], dx, dy);
	for (let i = 4; i < 10; i++) nodes[i].water = nodes[i].cap;
}
// Test E: trapped full pairs across the x seam, y seam, corner, and one interior
// control pair (gravity 225deg). Each downstream node reads pressure 2 and spawns
// a downhill stub; y/corner stubs reappear across the seam in the neighbouring tile.
function sceneWrapSpawn() {
	CFG.segMode = false;
	CFG.spawnEnabled = true;
	CFG.pressureThreshold = 2;
	CFG.minSpawnAngle = 30;
	setGravity(225, 1);
	const spots = [[CFG.W - 10, CFG.H * 0.5], [CFG.W * 0.5, CFG.H - 10], [CFG.W - 10, CFG.H - 10], [CFG.W * 0.5, CFG.H * 0.5]];
	for (let i = 0; i < spots.length; i++) {
		const u = addNodeXY(spots[i][0] - GRAV.dx * 20, spots[i][1] - GRAV.dy * 20, CFG.nodeR);
		const d = addNodeXY(spots[i][0], spots[i][1], CFG.nodeR);
		addSegDisp(u, d, deltaWrap(d.x - u.x, CFG.W), deltaWrap(d.y - u.y, CFG.H));
		u.water = u.cap;
		d.water = d.cap;
	}
}
function serializeGraph() {
	const data = { v: 2, mode: CFG.segMode ? "pipe" : "node", theta: GRAV.thetaDeg, s: GRAV.s, nodes: [], segs: [] };
	for (let i = 0; i < GR.nodes.length; i++) {
		const n = GR.nodes[i];
		data.nodes.push({ id: n.id, x: n.x, y: n.y, r: n.r, water: n.water });
	}
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		data.segs.push([s.na.id, s.nb.id, s.dx, s.dy, s.w, s.water]);
	}
	return data;
}
function restoreGraph(data) {
	if (!data || !Array.isArray(data.nodes) || !Array.isArray(data.segs)) return false;
	clearGraph();
	CFG.segMode = data.v === 2 && data.mode === "pipe";
	setGravity(isFinite(data.theta) ? data.theta : 180, isFinite(data.s) ? data.s : 1);
	const byId = new Map();
	for (let i = 0; i < data.nodes.length; i++) {
		const p = data.nodes[i];
		if (!p || !isFinite(p.x) || !isFinite(p.y)) continue;
		const node = addNodeXY(p.x, p.y, isFinite(p.r) && p.r > 0 ? p.r : CFG.nodeR);
		node.water = CFG.segMode ? 0 : clamp(isFinite(p.water) ? p.water : 0, 0, node.cap);
		byId.set(p.id, node);
	}
	for (let i = 0; i < data.segs.length; i++) {
		const q = data.segs[i];
		if (!q) continue;
		const na = byId.get(q[0]), nb = byId.get(q[1]);
		if (!na || !nb) continue;
		const s = addSegDisp(na, nb, q[2], q[3]);
		if (!s || data.v !== 2) continue;
		if (isFinite(q[4])) s.w = clamp(q[4], 2, 40);
		segLenRes(s);
		if (CFG.segMode && isFinite(q[5])) s.water = clamp(q[5], 0, s.cap);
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
	refreshDrawRadii();
	if (typeof uiSyncGravity === "function") uiSyncGravity();
	if (typeof uiSyncMode === "function") uiSyncMode();
	if (typeof uiSyncPressure === "function") uiSyncPressure();
}
function loadScene(name) {
	clearGraph();
	setGravity(180, 1);
	if (name === "A") sceneA();
	else if (name === "B") sceneB();
	else if (name === "C") sceneDemo();
	else if (name === "D") sceneSpawn();
	else if (name === "E") sceneWrapSpawn();
	finishLoad();
	return name;
}
if (typeof module !== "undefined") module.exports = { loadScene, sceneA, sceneB, sceneDemo, sceneSpawn, sceneWrapSpawn, serializeGraph, restoreGraph, saveGraph, loadGraph, addWaterAt };
