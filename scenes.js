// owns: empty/Test A/Test B construction
// edit for: scenes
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
function loadScene(name) {
	clearGraph();
	setGravity(180, 1);
	if (name === "A") sceneA();
	else if (name === "B") sceneB();
	simResetTotals();
	if (typeof uiSyncGravity === "function") uiSyncGravity();
	return name;
}
if (typeof module !== "undefined") module.exports = { loadScene, sceneA, sceneB };
