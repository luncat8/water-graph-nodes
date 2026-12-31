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
const HM_SCENE_SEED = 424242;
const _hmG2 = { gx: 0, gy: 0, mag: 0 };
function hmTrappedPair(x, y, ux, uy, step, upR) {
	const d = addNodeXY(x, y, CFG.nodeR);
	const wx = wrapCoord(x - ux * step, CFG.W), wy = wrapCoord(y - uy * step, CFG.H);
	const u = addNodeXY(wx, wy, upR || CFG.nodeR);
	addSegDisp(u, d, deltaWrap(d.x - u.x, CFG.W), deltaWrap(d.y - u.y, CFG.H));
	u.water = u.cap;
	d.water = d.cap;
	return [u, d];
}
function hmFindBasin() {
	let best = null;
	const d = 8;
	for (let y = d; y < CFG.H - d; y += d) {
		for (let x = d; x < CFG.W - d; x += d) {
			const e = elevAt(x, y);
			let low = true;
			for (let oy = -1; oy <= 1 && low; oy++) {
				for (let ox = -1; ox <= 1; ox++) {
					if ((ox || oy) && elevAt(x + ox * d, y + oy * d) < e) { low = false; break; }
				}
			}
			if (low && (!best || e < best.e)) best = { x, y, e };
		}
	}
	if (!best) return null;
	for (let k = 0; k < 10; k++) {
		elevGrad(best.x, best.y, ELEV_GRAD);
		const gx = ELEV_GRAD.gx, gy = ELEV_GRAD.gy, e0 = elevAt(best.x, best.y);
		const a = elevAt(best.x + 1, best.y) - 2 * e0 + elevAt(best.x - 1, best.y);
		const b = elevAt(best.x, best.y + 1) - 2 * e0 + elevAt(best.x, best.y - 1);
		const c = (elevAt(best.x + 1, best.y + 1) - elevAt(best.x + 1, best.y - 1) -
			elevAt(best.x - 1, best.y + 1) + elevAt(best.x - 1, best.y - 1)) * 0.25;
		const det = a * b - c * c;
		if (!(det > 1e-9)) break;
		const nx = wrapCoord(best.x - (b * gx - c * gy) / det, CFG.W);
		const ny = wrapCoord(best.y - (-c * gx + a * gy) / det, CFG.H);
		if (elevAt(nx, ny) > e0) break;
		best.x = nx; best.y = ny; best.e = elevAt(nx, ny);
	}
	return best;
}
// Test F: noise-dominated terrain. A trapped pair on a slope spawns along the
// total height gradient (bent away from tilt), while a pair at the deepest basin
// has pressure 2 yet no downhill gradient and therefore does not spawn.
function sceneHeightmap() {
	CFG.segMode = false;
	CFG.spawnEnabled = true;
	CFG.pressureThreshold = 2;
	CFG.minSpawnAngle = 30;
	CFG.hmScale = 160;
	CFG.hmAmp = 260;
	CFG.heightmap = true;
	setGravity(180, 0.2);
	hmGenerate(HM_SCENE_SEED);
	const basin = hmFindBasin();
	let deflect = null, bestScore = -1;
	for (let y = 10; y < CFG.H; y += 10) {
		for (let x = 10; x < CFG.W; x += 10) {
			elevGrad(x, y, ELEV_GRAD);
			const mag = ELEV_GRAD.mag;
			if (mag < 0.8) continue;
			const ux = -ELEV_GRAD.gx / mag, uy = -ELEV_GRAD.gy / mag;
			const dot = clamp(ux * GRAV.dx + uy * GRAV.dy, -1, 1);
			const deg = Math.acos(dot) * 180 / Math.PI;
			if (deg < 45) continue;
			elevGrad(x + ux * 20, y + uy * 20, _hmG2);
			if (_hmG2.mag < 0.8 || (-_hmG2.gx * ux - _hmG2.gy * uy) / _hmG2.mag < 0.6) continue;
			const e = elevAt(x, y);
			if (elevAt(x - ux * 30, y - uy * 30) < e || elevAt(x + ux * 30, y + uy * 30) > e) continue;
			const score = deg * Math.min(mag, 3);
			if (score > bestScore) {
				bestScore = score;
				deflect = { x, y, ux, uy };
			}
		}
	}
	if (deflect) hmTrappedPair(deflect.x, deflect.y, deflect.ux, deflect.uy, 30);
	if (!basin) return;
	let bestUp = null;
	for (let a = 0; a < 360; a += 10) {
		const rad = a * Math.PI / 180, dx = Math.cos(rad), dy = Math.sin(rad);
		const wx = wrapCoord(basin.x + dx * 50, CFG.W), wy = wrapCoord(basin.y + dy * 50, CFG.H);
		const e = elevAt(wx, wy);
		if (!bestUp || e > bestUp.e) bestUp = { x: wx, y: wy, dx, dy, e };
	}
	if (bestUp) hmTrappedPair(basin.x, basin.y, bestUp.dx, bestUp.dy, 50);
}
// Test G: tilt-dominated terrain. Low amplitude leaves a monotone gradient, so
// the trapped pair spawns a chain that keeps flowing with gentle noise bends.
function sceneHeightmapMonotone() {
	CFG.segMode = false;
	CFG.spawnEnabled = true;
	CFG.pressureThreshold = 2;
	CFG.minSpawnAngle = 30;
	CFG.hmScale = 160;
	CFG.hmAmp = 25;
	CFG.heightmap = true;
	setGravity(180, 1);
	hmGenerate(HM_SCENE_SEED);
	elevGrad(CFG.W * 0.5, CFG.H * 0.3, ELEV_GRAD);
	const mag = ELEV_GRAD.mag || 1;
	hmTrappedPair(CFG.W * 0.5, CFG.H * 0.3, -ELEV_GRAD.gx / mag, -ELEV_GRAD.gy / mag, 30, 16);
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
	if (CFG.heightmap) data.hm = { on: true, scale: CFG.hmScale, amp: CFG.hmAmp, seed: HM.seed };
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
	if (data.hm) {
		CFG.heightmap = !!data.hm.on;
		CFG.hmScale = isFinite(data.hm.scale) ? clamp(data.hm.scale, 40, 1000) : CFG.hmScale;
		CFG.hmAmp = isFinite(data.hm.amp) ? clamp(data.hm.amp, 0, 2000) : CFG.hmAmp;
		hmGenerate(isFinite(data.hm.seed) ? data.hm.seed : HM.seed);
	} else CFG.heightmap = false;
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
	if (typeof uiSyncHeightmap === "function") uiSyncHeightmap();
}
function loadScene(name) {
	clearGraph();
	setGravity(180, 1);
	CFG.heightmap = false;
	if (name === "A") sceneA();
	else if (name === "B") sceneB();
	else if (name === "C") sceneDemo();
	else if (name === "D") sceneSpawn();
	else if (name === "E") sceneWrapSpawn();
	else if (name === "F") sceneHeightmap();
	else if (name === "G") sceneHeightmapMonotone();
	finishLoad();
	return name;
}
if (typeof module !== "undefined") module.exports = { loadScene, sceneA, sceneB, sceneDemo, sceneSpawn, sceneWrapSpawn, sceneHeightmap, sceneHeightmapMonotone, serializeGraph, restoreGraph, saveGraph, loadGraph, addWaterAt };
