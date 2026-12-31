"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const srcs = Array.from(html.matchAll(/<script src="([^"]+)"/g), (m) => m[1]);
const sandbox = { console };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const src of srcs) vm.runInContext(fs.readFileSync(path.join(root, src), "utf8"), sandbox, { filename: src });
const ev = (c) => vm.runInContext(c, sandbox);
const A = ev("({CFG,GR,GRAV,SIM,EDIT,SEL,HOV,VIEW,PAN,PINCH,PTRS,HIT,segSegHit,wrapCoord,deltaWrap,addNodeXY,addSegDisp,findSegBetween,clearGraph,mergeNodes,removeNode,degreeOf,relaxChainsAt,resizeNode,refreshRes,nearestNodeAt,addDrawSeg,setGravity,setGravityVec,dropOf,elevAt,elevGrad,ELEV_GRAD,HM,hmSample,hmGenerate,hmBuildTile,loadScene,serializeGraph,restoreGraph,saveGraph,simStep,simAdvance,simResetTotals,totalWater,fillTotals,injectTo,injectRandom,drainNode,setRotate,worldToScreen,screenToWorld,panBy,resetView,zoomAt,flowArrowsOn,flowParticlesOn,panBegin,panMove,panEnd,pinchSync,ptrDown,ptrUp,strokeBegin,strokeMove,strokeEnd,updateHover,deleteSelection,nodeTipText,segTipText,segColor,uiSyncGravity,segSolveH,segWaterAt,segDepthMean,resizeSeg,nodeDrawR,refreshDrawRadii,switchSegMode,addWaterAt,nodeStorage,buildAdjacency,pressureOf,canDrain,unitFill,simSpawnStep,spawnDrainFrom,pressureBucket,pressureColor,uiSyncPressure,uiSyncHeightmap,draw})");
let passed = 0, failed = 0;
function test(name, fn) {
	try { fn(); passed++; console.log("ok " + name); }
	catch (e) { failed++; console.log("FAIL " + name + " :: " + e.message); }
}
function approx(a, b, tol, label) {
	assert.ok(Math.abs(a - b) <= tol, (label || "value") + " " + a + " != " + b + " tol=" + tol);
}
function nodeAt(x, y) {
	return A.GR.nodes.find((n) => Math.abs(n.x - x) < 1e-9 && Math.abs(n.y - y) < 1e-9);
}
function segBetween(a, b) {
	return A.GR.segs.find((s) => (s.na === a && s.nb === b) || (s.na === b && s.nb === a));
}
function fresh() {
	A.clearGraph();
	A.CFG.segMode = false;
	A.CFG.heightmap = false;
	A.setGravity(180, 1);
	A.SIM.paused = false;
	A.SIM.speed = 1;
}
function err() {
	return A.fillTotals({}).err;
}
function invariants() {
	const seen = new Set();
	for (const s of A.GR.segs) {
		assert.ok(s.na !== s.nb, "self loop");
		assert.ok(s.len > 1e-9, "zero length");
		const wx = ((s.na.x + s.dx) % 800 + 800) % 800;
		const wy = ((s.na.y + s.dy) % 600 + 600) % 600;
		approx(wx, s.nb.x, 1e-6, "wrap x");
		approx(wy, s.nb.y, 1e-6, "wrap y");
		const k1 = [s.na.id, s.nb.id, Math.round(s.dx * 1e6), Math.round(s.dy * 1e6)].join(",");
		const k2 = [s.nb.id, s.na.id, Math.round(-s.dx * 1e6), Math.round(-s.dy * 1e6)].join(",");
		assert.ok(!seen.has(k1) && !seen.has(k2), "duplicate segment " + k1);
		seen.add(k1);
	}
}

test("torus_segseghit_crossing", () => {
	A.segSegHit(0, 0, 10, 0, 5, -5, 5, 5);
	assert.ok(A.HIT.hit);
	approx(A.HIT.t, 0.5, 1e-12, "t");
	approx(A.HIT.x, 5, 1e-12, "x");
	A.segSegHit(0, 0, 10, 0, 0, 5, 10, 5);
	assert.ok(!A.HIT.hit, "parallel must miss");
});

test("node_derived_area_capacity", () => {
	fresh();
	const n = A.addNodeXY(10, 10);
	approx(n.area, Math.PI * 36, 1e-9, "area");
	approx(n.cap, Math.PI * 36 * 10, 1e-9, "cap");
});

test("segment_dedup_reverse_and_period", () => {
	fresh();
	const a = A.addNodeXY(100, 100), b = A.addNodeXY(120, 100);
	const s = A.addSegDisp(a, b, 20, 0);
	assert.strictEqual(A.addSegDisp(b, a, -20, 0), s, "reversed dup");
	assert.strictEqual(A.GR.segs.length, 1);
	const s2 = A.addSegDisp(a, b, -780, 0);
	assert.notStrictEqual(s2, s, "period displacement is distinct");
	assert.strictEqual(A.GR.segs.length, 2);
	assert.strictEqual(A.addSegDisp(a, a, 5, 0), null);
	assert.strictEqual(A.addSegDisp(a, b, 0, 0), null);
	invariants();
});

test("crossing_paths_share_one_node", () => {
	fresh();
	const a = A.addNodeXY(100, 300), b = A.addNodeXY(300, 300);
	A.addSegDisp(a, b, 200, 0);
	const start = A.addNodeXY(200, 200);
	A.addDrawSeg(200, 200, 200, 400, start);
	const shared = nodeAt(200, 300);
	assert.ok(shared, "shared node at crossing");
	const deg = A.GR.segs.filter((s) => s.na === shared || s.nb === shared).length;
	assert.strictEqual(deg, 4, "degree 4");
	let hSum = 0, vSum = 0;
	for (const s of A.GR.segs) {
		if (s.na.y === 300 && s.nb.y === 300) hSum += s.len;
		if (s.na.x === 200 && s.nb.x === 200) vSum += s.len;
	}
	approx(hSum, 200, 1e-6, "horiz displacement preserved");
	approx(vSum, 200, 1e-6, "vert displacement preserved");
	invariants();
});

test("parallel_paths_stay_separate", () => {
	fresh();
	const s1 = A.addNodeXY(100, 300);
	A.addDrawSeg(100, 300, 300, 300, s1);
	const s2 = A.addNodeXY(100, 312);
	const before = new Set(A.GR.nodes);
	A.addDrawSeg(100, 312, 300, 312, s2);
	for (const s of A.GR.segs) {
		const pair = [s.na.y === 300, s.nb.y === 300, s.na.y === 312, s.nb.y === 312];
		assert.ok(!(pair[0] && pair[3]) && !(pair[1] && pair[2]), "paths merged");
	}
	assert.ok(A.GR.nodes.some((n) => before.has(n)));
	invariants();
});

function buildCross(reverse) {
	fresh();
	if (!reverse) {
		A.addDrawSeg(100, 300, 300, 300, A.addNodeXY(100, 300));
		A.addDrawSeg(200, 200, 200, 400, A.addNodeXY(200, 200));
	} else {
		A.addDrawSeg(200, 400, 200, 200, A.addNodeXY(200, 400));
		A.addDrawSeg(300, 300, 100, 300, A.addNodeXY(300, 300));
	}
	const deg = new Map();
	for (const s of A.GR.segs) {
		deg.set(s.na, (deg.get(s.na) || 0) + 1);
		deg.set(s.nb, (deg.get(s.nb) || 0) + 1);
	}
	const junctions = A.GR.nodes.filter((n) => deg.get(n) !== 2);
	const jkey = (n) => n.x.toFixed(3) + "," + n.y.toFixed(3);
	const edges = new Set();
	for (const s of A.GR.segs) {
		if (deg.get(s.na) === 2 && deg.get(s.nb) === 2) continue;
		const startJ = deg.get(s.na) !== 2 ? s.na : s.nb;
		let prevSeg = s, cur = s.na === startJ ? s.nb : s.na, len = s.len;
		while (deg.get(cur) === 2) {
			const nxt = A.GR.segs.find((q) => q !== prevSeg && (q.na === cur || q.nb === cur));
			len += nxt.len;
			cur = nxt.na === cur ? nxt.nb : nxt.na;
			prevSeg = nxt;
		}
		edges.add([jkey(startJ), jkey(cur)].sort().join("|") + " len=" + len.toFixed(3));
	}
	return junctions.map(jkey).sort().join(";") + "#" + Array.from(edges).sort().join(";");
}
test("drawing_direction_equivalent_topology", () => {
	const fwd = buildCross(false);
	const rev = buildCross(true);
	assert.strictEqual(fwd, rev);
	invariants();
});

test("wrapped_segment_split_displacement_sums", () => {
	fresh();
	const a = A.addNodeXY(400, 570), b = A.addNodeXY(400, 0);
	A.addSegDisp(a, b, 0, 30);
	const start = A.addNodeXY(350, 585);
	A.addDrawSeg(350, 585, 450, 585, start);
	const shared = nodeAt(400, 585);
	assert.ok(shared, "shared node on seam");
	const s1 = segBetween(a, shared), s2 = segBetween(shared, b);
	assert.ok(s1 && s2, "wrap pieces exist");
	approx(Math.abs(s1.dy) + Math.abs(s2.dy), 30, 1e-9, "dy sum");
	approx(s1.dy, 15, 1e-9, "piece1 dy");
	approx(s2.dy, 15, 1e-9, "piece2 dy");
	invariants();
});

test("merge_preserves_water_and_dedups", () => {
	fresh();
	const a = A.addNodeXY(100, 100), b = A.addNodeXY(104, 100), c = A.addNodeXY(200, 100);
	a.water = 300;
	b.water = 200;
	const capSum = a.cap + b.cap, areaSum = a.area + b.area;
	A.addSegDisp(a, c, 100, 0);
	A.addSegDisp(b, c, 96, 0);
	A.addSegDisp(a, b, 4, 0);
	A.mergeNodes(a, b);
	approx(a.water, 500, 1e-9, "water");
	approx(a.cap, capSum, 1e-9, "cap");
	approx(a.area, areaSum, 1e-9, "area");
	assert.strictEqual(A.GR.nodes.length, 2);
	assert.strictEqual(A.GR.segs.filter((s) => segBetween(s.na, s.nb) === s && ((s.na === a && s.nb === c) || (s.na === c && s.nb === a))).length, 1);
	invariants();
});

test("resize_clamped_by_water", () => {
	fresh();
	const a = A.addNodeXY(100, 100);
	a.water = 500;
	const r = A.resizeNode(a, 1);
	approx(a.area * 10, 500, 1e-6, "capacity at min radius");
	assert.ok(r > 3.9 && r < 4.1, "min radius ~3.99 got " + r);
	approx(a.water, 500, 1e-12, "water kept");
	const r2 = A.resizeNode(a, 20);
	assert.strictEqual(r2, 20);
});

test("testB_first_step_table", () => {
	A.loadScene("B");
	const center = nodeAt(400, 300);
	assert.ok(center && center.water === center.cap, "center full");
	const rows = [
		{ b: 180, drop: 90, pot: 100 },
		{ b: 100, drop: 15.634, pot: 25.634 },
		{ b: 90, drop: 0, pot: 10 },
		{ b: 80, drop: -15.634, pot: -5.634 }
	];
	const segs = {};
	for (const row of rows) {
		const rad = row.b * Math.PI / 180;
		const nb = nodeAt(400 + 60 * Math.sin(rad), 300 - 60 * Math.cos(rad));
		assert.ok(nb, "neighbor " + row.b);
		segs[row.b] = segBetween(center, nb);
		assert.ok(segs[row.b], "seg " + row.b);
		approx(segs[row.b].len, 60, 1e-9, "len " + row.b);
	}
	A.simStep();
	for (const row of rows) {
		approx(segs[row.b].drop, row.drop, 0.01, "drop " + row.b);
		approx(segs[row.b].pot, row.pot, 0.01, "pot " + row.b);
	}
	assert.ok(segs[180].actRate > segs[100].actRate, "180 > 100");
	assert.ok(segs[100].actRate > segs[90].actRate, "100 > 90");
	assert.ok(segs[90].actRate > 0, "90 flows");
	assert.strictEqual(segs[80].actRate, 0, "80 no flow");
	const nb80 = segs[80].nb !== center ? segs[80].nb : segs[80].na;
	for (let i = 0; i < 600; i++) A.simStep();
	assert.strictEqual(nb80.water, 0, "80 neighbor stays empty");
	assert.ok(Math.abs(err()) < 1e-6, "conservation err=" + err());
});

test("testA_wrapped_circulation", () => {
	A.loadScene("A");
	assert.strictEqual(A.GR.nodes.length, 20);
	assert.strictEqual(A.GR.segs.length, 20);
	const top = nodeAt(400, 0), second = nodeAt(400, 30), last = nodeAt(400, 570);
	assert.ok(top && second && last);
	assert.strictEqual(A.GR.segs.filter((s) => segBetween(s.na, s.nb) === s && ((s.na === last && s.nb === top) || (s.na === top && s.nb === last))).length, 1, "one wrap segment");
	A.simStep();
	assert.ok(second.water > 0, "next node gets water on first step");
	for (let i = 0; i < 299; i++) A.simStep();
	let minRate = Infinity;
	for (const s of A.GR.segs) minRate = Math.min(minRate, s.actRate);
	assert.ok(minRate > 0, "all flows downhill after 300 steps, min=" + minRate);
	assert.ok(Math.abs(err()) < 1e-6, "conservation err=" + err());
	invariants();
});

test("conservation_5000_steps", () => {
	fresh();
	const c = A.addNodeXY(400, 300);
	c.water = c.cap;
	for (let i = 0; i < 8; i++) {
		const rad = i * Math.PI / 4;
		const n = A.addNodeXY(400 + 60 * Math.cos(rad), 300 + 60 * Math.sin(rad));
		if (i % 2 === 0) n.water = n.cap * 0.5;
		A.addSegDisp(c, n, n.x - c.x, n.y - c.y);
	}
	A.simResetTotals();
	const t0 = A.totalWater();
	for (let i = 0; i < 5000; i++) A.simStep();
	approx(A.totalWater(), t0, 1e-6, "total after 5000");
	assert.ok(Math.abs(err()) < 1e-6, "err=" + err());
	assert.strictEqual(A.SIM.negViol, 0);
	assert.strictEqual(A.SIM.capViol, 0);
	for (const n of A.GR.nodes) assert.ok(n.water >= 0 && n.water <= n.cap + 1e-9, "bounds");
});

function buildFan(mode) {
	fresh();
	const c = A.addNodeXY(400, 300);
	c.water = c.cap;
	const pts = [[400, 360], [460, 300], [400, 240], [340, 300], [442, 342]];
	const nbs = pts.map((p) => {
		const n = A.addNodeXY(p[0], p[1]);
		return n;
	});
	nbs[1].water = nbs[1].cap * 0.4;
	nbs[3].water = nbs[3].cap * 0.2;
	let order = [0, 1, 2, 3, 4];
	if (mode === 1) order = order.slice().reverse();
	for (const i of order) A.addSegDisp(c, nbs[i], nbs[i].x - c.x, nbs[i].y - c.y);
	if (mode === 2) {
		const s = A.GR.segs;
		let seed = 42;
		for (let i = s.length - 1; i > 0; i--) {
			seed = (seed * 1103515245 + 12345) % 2147483648;
			const j = seed % (i + 1);
			const tmp = s[i]; s[i] = s[j]; s[j] = tmp;
		}
	}
	for (let i = 0; i < 120; i++) A.simStep();
	return A.GR.nodes.map((n) => n.id + ":" + n.water).join(",");
}

test("iteration_order_invariance", () => {
	const base = buildFan(0).split(",").map((x) => parseFloat(x.split(":")[1]));
	for (const mode of [1, 2]) {
		const got = buildFan(mode).split(",").map((x) => parseFloat(x.split(":")[1]));
		assert.strictEqual(got.length, base.length);
		for (let i = 0; i < base.length; i++) approx(got[i], base[i], 1e-6, "mode " + mode + " node " + i);
	}
});

test("endpoint_reversal_same_physics", () => {
	function run(rev) {
		fresh();
		A.setGravity(180, 0);
		const a = A.addNodeXY(100, 300), b = A.addNodeXY(160, 300);
		a.water = a.cap;
		A.simResetTotals();
		const s = rev ? A.addSegDisp(b, a, -60, 0) : A.addSegDisp(a, b, 60, 0);
		for (let i = 0; i < 10; i++) A.simStep();
		return { wa: a.water, wb: b.water, rate: s.actRate };
	}
	const f = run(false), r = run(true);
	approx(r.wa, f.wa, 1e-9, "wa");
	approx(r.wb, f.wb, 1e-9, "wb");
	approx(r.rate, -f.rate, 1e-9, "rate sign");
});

test("strict_full_node_rule", () => {
	fresh();
	const src = A.addNodeXY(100, 240); src.water = src.cap;
	const dst = A.addNodeXY(100, 300); dst.water = dst.cap;
	const e = A.addNodeXY(100, 360);
	const sIn = A.addSegDisp(src, dst, 0, 60);
	const sOut = A.addSegDisp(dst, e, 0, 60);
	A.simResetTotals();
	A.simStep();
	assert.strictEqual(sIn.actRate, 0, "full dst receives nothing");
	assert.ok(dst.water < dst.cap, "dst sent out same step");
	assert.ok(sOut.actRate > 0);
	assert.ok(e.water > 0);
});

test("competing_out_and_in_limits", () => {
	fresh();
	const src = A.addNodeXY(100, 100); src.water = 10;
	const d1 = A.addNodeXY(100, 160), d2 = A.addNodeXY(160, 100);
	const so1 = A.addSegDisp(src, d1, 0, 60);
	const so2 = A.addSegDisp(src, d2, 60, 0);
	A.simResetTotals();
	A.simStep();
	approx(src.water, 0, 1e-9, "out-limited source empties exactly");
	assert.ok(so1.actRate > 0 && so2.actRate > 0);
	fresh();
	const dst = A.addNodeXY(400, 300); dst.water = dst.cap - 10;
	const u = A.addNodeXY(400, 240); u.water = u.cap;
	const l = A.addNodeXY(340, 300); l.water = l.cap;
	const si1 = A.addSegDisp(u, dst, 0, 60);
	const si2 = A.addSegDisp(l, dst, 60, 0);
	A.simResetTotals();
	A.simStep();
	approx(dst.water, dst.cap, 1e-9, "in-limited dst fills exactly");
	assert.ok(si1.actRate > 0 && si2.actRate > 0);
	assert.ok(Math.abs(err()) < 1e-9, "conservation in limits err=" + err());
});

test("send_and_receive_same_step_and_uphill_pressure", () => {
	fresh();
	A.setGravity(180, 0);
	const a = A.addNodeXY(100, 100); a.water = a.cap;
	const b = A.addNodeXY(160, 100); b.water = b.cap * 0.5;
	const c = A.addNodeXY(220, 100);
	const sab = A.addSegDisp(a, b, 60, 0);
	const sbc = A.addSegDisp(b, c, 60, 0);
	A.simResetTotals();
	A.simStep();
	assert.ok(sab.actRate > 0 && sbc.actRate > 0, "b both receives and sends");
	fresh();
	const up = A.addNodeXY(100, 105); up.water = up.cap;
	const hi = A.addNodeXY(100, 100);
	const s = A.addSegDisp(up, hi, 0, -5);
	A.simResetTotals();
	A.simStep();
	assert.ok(s.drop < 0 && s.actRate > 0 && hi.water > 0, "uphill flow under pressure");
});

test("stability_monotonic_equalization", () => {
	fresh();
	A.setGravity(180, 0);
	const a = A.addNodeXY(100, 100); a.water = a.cap;
	const b = A.addNodeXY(130, 100);
	A.addSegDisp(a, b, 30, 0);
	A.simResetTotals();
	let prev = a.water;
	for (let i = 0; i < 30; i++) {
		A.simStep();
		assert.ok(a.water >= b.water - 1e-9, "no overshoot step " + i);
		assert.ok(a.water < prev, "donor decreases step " + i);
		prev = a.water;
	}
	approx(2 * A.CFG.dt / (A.CFG.baseRes * 30 * a.area), 0.0163, 0.001, "stability ratio");
});

test("injection_capped_and_tracked", () => {
	fresh();
	const a = A.addNodeXY(100, 100);
	a.water = a.cap - 50;
	A.simResetTotals();
	assert.strictEqual(A.injectTo(a, 200), 50);
	assert.strictEqual(A.SIM.injected, 50);
	assert.strictEqual(A.injectTo(a, 200), 0);
	assert.ok(Math.abs(err()) < 1e-9);
});

test("gravity_control_vector", () => {
	A.setGravityVec(0, 60);
	approx(A.GRAV.thetaDeg, 180, 1e-9, "down theta");
	approx(A.GRAV.s, 1, 1e-12, "full s");
	A.setGravityVec(60, 0);
	approx(A.GRAV.thetaDeg, 90, 1e-9, "right theta");
	A.setGravityVec(3, 4);
	assert.strictEqual(A.GRAV.s, 0, "dead zone");
	A.setGravityVec(0, 35);
	approx(A.GRAV.s, 0.5, 1e-12, "half inclination");
});

test("live_physics_controls_recompute_derived_state", () => {
	fresh();
	const a = A.addNodeXY(100, 100), b = A.addNodeXY(160, 100);
	const s = A.addSegDisp(a, b, 60, 0);
	approx(s.res, A.CFG.baseRes * 60, 1e-12, "initial resistance");
	A.CFG.baseRes = 1.2e-3;
	A.refreshRes();
	approx(s.res, 1.2e-3 * 60, 1e-12, "resistance after live change");
	const c = A.addNodeXY(100, 160);
	const s2 = A.addSegDisp(a, c, 0, 60);
	A.CFG.slopeK = 3;
	approx(A.dropOf(s2), 180, 1e-9, "drop uses live slope");
	approx(A.dropOf(s), 0, 1e-9, "horizontal drop");
	A.CFG.slopeK = 1.5;
	A.CFG.baseRes = 6e-4;
	A.refreshRes();
});

test("live_spacing_changes_placement", () => {
	fresh();
	A.CFG.L = 20;
	A.strokeBegin(100, 100);
	A.strokeMove(160, 100);
	A.strokeEnd(160, 100);
	assert.ok(nodeAt(120, 100), "node at first 20px placement");
	assert.ok(nodeAt(140, 100), "node at second 20px placement");
	A.CFG.L = 30;
});

test("segment_color_encodes_direction_and_magnitude", () => {
	assert.strictEqual(A.segColor(0), "#41506b", "idle");
	assert.strictEqual(A.segColor(-0), "#41506b", "negative zero idle");
	assert.ok(A.segColor(10) !== A.segColor(-10), "sign changes hue");
	assert.ok(A.segColor(1600) !== A.segColor(10), "magnitude changes shade");
	assert.ok(A.segColor(-1600) !== A.segColor(-10), "negative magnitude changes shade");
});


test("transform_roundtrip_under_rotation", () => {
	A.setGravity(90, 1);
	A.setRotate(true);
	ev("updatePhi()");
	const out = {}, back = {};
	A.worldToScreen(500, 300, out);
	assert.ok(out.y > 400 && Math.abs(out.x - 640) < 1e-6, "gravity-right point renders below center: " + out.x + "," + out.y);
	A.screenToWorld(out.x, out.y, back);
	approx(back.x, 500, 1e-6, "roundtrip x");
	approx(back.y, 300, 1e-6, "roundtrip y");
	A.setRotate(false);
	ev("updatePhi()");
	A.setGravity(180, 1);
});

test("stroke_fixed_spacing_independent_of_event_cadence", () => {
	fresh();
	A.EDIT.adaptive = false;
	A.strokeBegin(100, 100);
	let x = 100;
	const steps = [3, 17, 6, 29, 11, 23, 7, 31, 5, 19, 13, 20];
	for (const st of steps) { x += st; A.strokeMove(x, 100); }
	A.strokeEnd(280, 100);
	const along = A.GR.segs.filter((s) => s.na.y === 100 && s.nb.y === 100);
	assert.ok(along.length >= 5, "segments placed: " + along.length);
	for (const s of along) approx(s.len, 30, 1e-6, "spacing 30");
});

test("stroke_adaptive_snaps_to_node_in_window", () => {
	fresh();
	const start = A.addNodeXY(100, 100);
	const target = A.addNodeXY(138, 100);
	A.EDIT.adaptive = true;
	A.strokeBegin(100, 100);
	for (let x = 105; x <= 160; x += 5) A.strokeMove(x, 100);
	A.strokeEnd(160, 100);
	A.EDIT.adaptive = false;
	const s = segBetween(start, target);
	assert.ok(s, "snapped segment start->target");
	approx(s.len, 38, 1e-6, "adaptive spacing in 0.6L..1.4L");
});

test("testB_tooltips_match_table", () => {
	A.loadScene("B");
	const center = nodeAt(400, 300);
	const down = nodeAt(400, 360);
	const seg = segBetween(center, down);
	const st = A.segTipText(seg);
	assert.ok(st.includes("drop=90.0"), "seg tip drop: " + st);
	assert.ok(st.includes("potential=100.0"), "seg tip pot: " + st);
	const nt = A.nodeTipText(center, 400, 300);
	assert.ok(nt.includes("surface=10.0"), "node tip surface: " + nt);
	assert.ok(nt.includes("fill=100.0%"), "node tip fill: " + nt);
});

test("hover_hit_prefers_node_over_segment", () => {
	fresh();
	const a = A.addNodeXY(100, 100);
	const b = A.addNodeXY(200, 100);
	A.addSegDisp(a, b, 100, 0);
	A.updateHover(100, 100);
	assert.strictEqual(A.HOV.node, a);
	A.updateHover(150, 102);
	assert.strictEqual(A.HOV.node, null);
	assert.strictEqual(A.HOV.seg.na, a);
});

test("headless_ui_guards_do_not_throw", () => {
	A.loadScene("A");
	A.uiSyncGravity();
	assert.strictEqual(A.GR.nodes.length, 20);
});

test("relax_at_intersection_evens_chains", () => {
	fresh();
	A.addDrawSeg(100, 300, 300, 300, A.addNodeXY(100, 300));
	const nbL = A.GR.nodes.find((n) => n.y === 300 && n.x > 170 && n.x < 200);
	assert.ok(nbL);
	approx(nbL.x, 185.714, 0.01, "pre-relax neighbor x");
	A.addDrawSeg(200, 200, 200, 400, A.addNodeXY(200, 200));
	const j = nodeAt(200, 300);
	assert.ok(j, "intersection node");
	assert.strictEqual(A.degreeOf(j), 4);
	const near = (x, y) => A.GR.nodes.find((n) => Math.abs(n.x - x) < 1e-6 && Math.abs(n.y - y) < 1e-6);
	assert.ok(near(175, 300), "left neighbor relaxed to 175");
	assert.ok(near(225, 300), "right neighbor relaxed to 225");
	for (const s of A.GR.segs) {
		if (s.na.y === 300 && s.nb.y === 300) approx(s.len, 25, 1e-6, "horizontal piece length");
	}
	const snap = [];
	for (const n of A.GR.nodes) snap.push(n.x, n.y);
	A.relaxChainsAt(j);
	A.GR.nodes.forEach((n, i) => {
		approx(n.x, snap[2 * i], 1e-9, "idempotent x node " + i);
		approx(n.y, snap[2 * i + 1], 1e-9, "idempotent y node " + i);
	});
	invariants();
});

test("relax_toggle_off_keeps_positions", () => {
	fresh();
	A.CFG.relaxCross = false;
	A.addDrawSeg(100, 300, 300, 300, A.addNodeXY(100, 300));
	A.addDrawSeg(200, 200, 200, 400, A.addNodeXY(200, 200));
	A.CFG.relaxCross = true;
	const j = nodeAt(200, 300);
	assert.ok(j);
	let minLen = Infinity;
	for (const s of A.GR.segs) {
		if (s.na === j || s.nb === j) minLen = Math.min(minLen, s.len);
	}
	approx(minLen, 100 / 7, 0.01, "short piece next to intersection kept");
});

test("relax_keeps_nodes_on_path", () => {
	fresh();
	A.addDrawSeg(100, 400, 300, 400, A.addNodeXY(100, 400));
	const corner = nodeAt(300, 400);
	assert.ok(corner, "corner node");
	A.addDrawSeg(300, 400, 300, 200, corner);
	A.addDrawSeg(200, 300, 200, 500, A.addNodeXY(200, 300));
	const j = nodeAt(200, 400);
	assert.ok(j, "intersection node");
	assert.strictEqual(A.degreeOf(j), 4);
	approx(corner.x, 300, 1e-6, "corner stays on vertical arm");
	approx(corner.y, 386.4896, 0.01, "corner slides along path");
	invariants();
});

test("relax_drawn_side_resets_at_crossing", () => {
	fresh();
	A.addDrawSeg(100, 300, 300, 300, A.addNodeXY(100, 300));
	A.EDIT.adaptive = false;
	A.strokeBegin(200, 200);
	for (let y = 203; y < 400; y += 3) A.strokeMove(200, y);
	A.strokeEnd(200, 400);
	const j = nodeAt(200, 300);
	assert.ok(j, "junction node");
	const inc = A.GR.segs.filter((s) => s.na === j || s.nb === j);
	assert.strictEqual(inc.length, 4, "junction has four incident segments");
	for (const s of inc) {
		assert.ok(s.len > 0.8 * A.CFG.L && s.len < 1.2 * A.CFG.L, "incident segment near average length, got " + s.len);
	}
	invariants();
});

test("relax_wrap_chain_across_seam", () => {
	fresh();
	const a = A.addNodeXY(400, 500), m1 = A.addNodeXY(400, 560), m2 = A.addNodeXY(400, 20), b = A.addNodeXY(400, 80);
	A.addSegDisp(a, m1, 0, 60);
	A.addSegDisp(m1, m2, 0, 60);
	A.addSegDisp(m2, b, 0, 60);
	A.addDrawSeg(350, 585, 450, 585, A.addNodeXY(350, 585));
	approx(m1.x, 400, 1e-9, "m1 x");
	approx(m1.y, 542.5, 1e-6, "m1 relaxed");
	approx(m2.x, 400, 1e-9, "m2 x");
	approx(m2.y, 32.5, 1e-6, "m2 relaxed across seam");
	invariants();
});

test("delete_selection_and_drain_accounted", () => {
	fresh();
	const a = A.addNodeXY(100, 100), b = A.addNodeXY(130, 100), c = A.addNodeXY(160, 100);
	A.addSegDisp(a, b, 30, 0);
	A.addSegDisp(b, c, 30, 0);
	b.water = 123;
	a.water = 77;
	A.simResetTotals();
	A.HOV.node = b;
	A.SEL.node = b;
	assert.strictEqual(A.deleteSelection(), true);
	assert.strictEqual(A.GR.nodes.length, 2);
	assert.strictEqual(A.GR.segs.length, 0);
	assert.strictEqual(A.SEL.node, null);
	assert.strictEqual(A.HOV.node, null);
	assert.ok(Math.abs(err()) < 1e-9, "err after node delete=" + err());
	const s = A.addSegDisp(a, c, 60, 0);
	A.SEL.seg = s;
	assert.strictEqual(A.deleteSelection(), true);
	assert.strictEqual(A.GR.segs.length, 0);
	assert.strictEqual(A.deleteSelection(), false);
	approx(A.drainNode(a), 77, 1e-9, "drained amount");
	approx(a.water, 0, 1e-12, "drained empty");
	assert.ok(Math.abs(err()) < 1e-9, "err after drain=" + err());
	invariants();
});

test("save_load_roundtrip_preserves_displacements", () => {
	fresh();
	const a = A.addNodeXY(100, 100, 10), b = A.addNodeXY(120, 100, 5);
	a.water = 100;
	b.water = 40;
	A.addSegDisp(a, b, 20, 0);
	A.addSegDisp(a, b, -780, 0);
	A.setGravity(90, 0.5);
	const data = A.serializeGraph();
	A.clearGraph();
	A.setGravity(180, 1);
	assert.strictEqual(A.restoreGraph(data), true);
	assert.strictEqual(A.GRAV.thetaDeg, 90);
	approx(A.GRAV.s, 0.5, 1e-12, "restored inclination");
	assert.strictEqual(A.GR.nodes.length, 2);
	assert.strictEqual(A.GR.segs.length, 2);
	approx(A.GR.nodes[0].r, 10, 1e-12, "restored radius");
	approx(A.GR.nodes[0].water, 100, 1e-12, "restored water");
	const disps = A.GR.segs.map((s) => s.dx).sort((p, q) => p - q);
	approx(disps[0], -780, 1e-9, "period displacement kept");
	approx(disps[1], 20, 1e-9, "near displacement kept");
	assert.strictEqual(A.restoreGraph(null), false);
	assert.strictEqual(A.GR.nodes.length, 2, "failed restore keeps graph");
	assert.strictEqual(A.saveGraph(), false, "headless has no localStorage");
	invariants();
});

test("testC_demo_scene_junctions_and_conservation", () => {
	A.loadScene("C");
	assert.ok(A.GR.nodes.length > 40, "demo nodes=" + A.GR.nodes.length);
	assert.ok(nodeAt(70, 70), "mesh corner");
	let maxDeg = 0;
	for (const n of A.GR.nodes) maxDeg = Math.max(maxDeg, A.degreeOf(n));
	assert.ok(maxDeg >= 4, "crossing junction degree=" + maxDeg);
	invariants();
	for (let i = 0; i < 300; i++) A.simStep();
	assert.ok(Math.abs(err()) < 1e-6, "err=" + err());
	assert.strictEqual(A.SIM.negViol, 0);
	assert.strictEqual(A.SIM.capViol, 0);
	for (const n of A.GR.nodes) assert.ok(n.water >= 0 && n.water <= n.cap + 1e-9, "water bounds");
});

test("rain_injects_and_conserves", () => {
	fresh();
	const a = A.addNodeXY(100, 100), b = A.addNodeXY(160, 100);
	A.addSegDisp(a, b, 60, 0);
	a.water = a.cap * 0.5;
	A.simResetTotals();
	A.SIM.rain = true;
	A.simAdvance(2);
	A.SIM.rain = false;
	assert.ok(A.SIM.injected > 0, "rain injected=" + A.SIM.injected);
	assert.ok(Math.abs(err()) < 1e-6, "err=" + err());
});


function pipeScene(name) {
	A.CFG.segMode = false;
	A.loadScene(name);
	A.switchSegMode(true);
}
function segKey(s) {
	return s.na.id + ">" + s.nb.id;
}
function waterMap() {
	const m = new Map();
	for (const s of A.GR.segs) m.set(segKey(s), s.water);
	return m;
}

test("pipe_geometry_round_trip_and_monotone_depth", () => {
	fresh();
	const D = A.CFG.maxDepth;
	for (const drop of [-90, -45, -15.6, 0, 15.6, 45, 90]) {
		for (const f of [0, 0.25, 0.5, 0.75, 1]) {
			fresh();
			const a = A.addNodeXY(100, 100), b = A.addNodeXY(130, 100 + drop / 1.5);
			const s = A.addSegDisp(a, b, 30, drop / 1.5);
			s.water = f * s.cap;
			A.segSolveH(s);
			approx(A.segWaterAt(s, s.h), s.water, 1e-6, "round-trip drop=" + drop + " f=" + f);
			assert.ok(s.headA >= 0 && s.headA <= D && s.headB >= 0 && s.headB <= D, "heads in [0,D]");
			const hLo = Math.min(0, -drop), hHi = D + Math.max(0, -drop);
			let prev = -Infinity;
			for (let k = 0; k <= 50; k++) {
				const m = A.segDepthMean(hLo + (hHi - hLo) * k / 50, drop);
				assert.ok(m >= prev - 1e-12, "monotone m(h)");
				prev = m;
			}
			approx(A.segDepthMean(hHi, drop), D, 1e-9, "m(hHi)=D");
		}
	}
});

test("pipe_conservation_5000_steps_mixed_graph", () => {
	pipeScene("C");
	assert.ok(A.CFG.segMode && A.GR.segs.length > 50, "pipe demo segs=" + A.GR.segs.length);
	for (let i = 0; i < 5000; i++) A.simStep();
	assert.ok(Math.abs(err()) < 1e-6, "pipe err=" + err());
	assert.strictEqual(A.SIM.negViol, 0);
	assert.strictEqual(A.SIM.capViol, 0);
	for (const s of A.GR.segs) assert.ok(s.water >= 0 && s.water <= s.cap + 1e-9, "segment bounds");
	fresh();
});

test("pipe_iteration_order_invariance", () => {
	pipeScene("A");
	const base = (() => { for (let i = 0; i < 120; i++) A.simStep(); return waterMap(); })();
	pipeScene("A");
	A.GR.segs.reverse();
	for (let i = 0; i < 120; i++) A.simStep();
	const rev = waterMap();
	for (const [k, v] of base) approx(rev.get(k), v, 1e-6, "order " + k);
	fresh();
});

test("pipe_endpoint_reversal_same_physics", () => {
	const build = (flip) => {
		fresh();
		A.CFG.segMode = true;
		const a = A.addNodeXY(100, 100), m = A.addNodeXY(130, 130), b = A.addNodeXY(160, 150);
		const s1 = flip ? A.addSegDisp(m, a, -30, -30) : A.addSegDisp(a, m, 30, 30);
		const s2 = flip ? A.addSegDisp(b, m, -30, -20) : A.addSegDisp(m, b, 30, 20);
		s1.water = s1.cap;
		for (let i = 0; i < 120; i++) A.simStep();
		return { s1, s2 };
	};
	const x = build(false), y = build(true);
	approx(x.s1.water, y.s1.water, 1e-9, "reversed seg1 water");
	approx(x.s2.water, y.s2.water, 1e-9, "reversed seg2 water");
	approx(x.s1.headA, y.s1.headB, 1e-9, "headA<->headB");
	approx(x.s1.headB, y.s1.headA, 1e-9, "headB<->headA");
	fresh();
});

test("pipe_test_a_circulates_and_reaches_bottom", () => {
	pipeScene("A");
	for (let i = 0; i < 300; i++) A.simStep();
	for (const s of A.GR.segs) assert.ok(s.actRate > 1e-9, "circulation actRate=" + s.actRate);
	const bottom = A.GR.segs[A.GR.segs.length - 1];
	assert.ok(bottom.water > 0 || A.GR.segs.some((s) => s.water > 0), "water reached column");
	assert.ok(Math.abs(err()) < 1e-6, "test A err=" + err());
	fresh();
});

test("pipe_test_b_far_end_depth_order", () => {
	pipeScene("B");
	for (let i = 0; i < 600; i++) A.simStep();
	const far = {};
	for (const s of A.GR.segs) {
		const deg = Math.round(Math.atan2(s.dx, -s.dy) * 180 / Math.PI);
		far[((deg % 360) + 360) % 360] = s.headB;
	}
	assert.ok(far[180] > far[100] && far[100] > far[90] && far[90] > far[80], "order " + JSON.stringify(far));
	assert.ok(far[80] < 1e-6, "80 deg far end dry, got " + far[80]);
	fresh();
});

test("pipe_switch_mode_conserves_and_reports_overflow", () => {
	loadTestC();
	const before = A.totalWater();
	const rem1 = A.switchSegMode(true);
	approx(A.totalWater(), before - rem1, 1e-6, "node->pipe conserved");
	approx(rem1, 0, 1e-6, "node->pipe had room");
	const mid = A.totalWater();
	const rem2 = A.switchSegMode(false);
	approx(A.totalWater(), mid - rem2, 1e-6, "pipe->node conserved");
	approx(rem2, 0, 1e-6, "demo nodes absorb pipe water");
	fresh();
	A.CFG.segMode = true;
	const a = A.addNodeXY(100, 100), b = A.addNodeXY(400, 100);
	const long = A.addSegDisp(a, b, 300, 0);
	long.water = long.cap;
	A.simResetTotals();
	const all = A.totalWater();
	const rem3 = A.switchSegMode(false);
	assert.ok(rem3 > 0, "full long pipe overflows two small nodes");
	approx(A.totalWater(), all - rem3, 1e-6, "overflow reported as removed");
	fresh();
});

function loadTestC() {
	A.CFG.segMode = false;
	A.loadScene("C");
}

test("pipe_node_draw_radius_is_widest_pipe", () => {
	fresh();
	A.CFG.segMode = true;
	const a = A.addNodeXY(100, 100), b = A.addNodeXY(130, 100);
	const s = A.addSegDisp(a, b, 30, 0);
	A.resizeSeg(s, 20);
	A.refreshDrawRadii();
	approx(A.nodeDrawR(a), 10, 1e-9, "pipe node radius");
	approx(A.nodeDrawR(b), 10, 1e-9, "pipe node radius b");
	A.switchSegMode(false);
	A.refreshDrawRadii();
	approx(A.nodeDrawR(a), a.r, 1e-9, "node mode radius");
	fresh();
});

test("pipe_resize_clamped_by_water_keeps_water", () => {
	fresh();
	A.CFG.segMode = true;
	const a = A.addNodeXY(100, 100), b = A.addNodeXY(130, 100);
	const s = A.addSegDisp(a, b, 30, 0);
	s.water = 0.5 * s.cap;
	const water0 = s.water;
	const w = A.resizeSeg(s, 1);
	approx(w, 4, 1e-9, "min width");
	approx(s.water, water0, 1e-9, "water unchanged");
	fresh();
});

test("pipe_save_load_roundtrip_mode_widths_water", () => {
	pipeScene("A");
	A.GR.segs[0].w = 14;
	A.GR.segs[0].water = A.GR.segs[0].cap * 0.5;
	for (let i = 0; i < 20; i++) A.simStep();
	const before = [...A.GR.segs].map((s) => [segKey(s), s.w, s.water]);
	const data = JSON.parse(JSON.stringify(A.serializeGraph()));
	assert.strictEqual(data.v, 2);
	assert.strictEqual(data.mode, "pipe");
	A.restoreGraph(data);
	assert.ok(A.CFG.segMode, "mode restored");
	for (const [k, w, water] of before) {
		const s = A.GR.segs.find((x) => segKey(x) === k);
		assert.ok(s, "seg " + k);
		approx(s.w, w, 1e-9, "width " + k);
		approx(s.water, water, 1e-9, "water " + k);
	}
	fresh();
});

test("pipe_star_junction_monotone_no_overshoot", () => {
	fresh();
	A.setGravity(180, 0);
	A.CFG.segMode = true;
	const c = A.addNodeXY(400, 300);
	const arms = [A.addNodeXY(410, 300), A.addNodeXY(400, 310), A.addNodeXY(390, 300), A.addNodeXY(400, 290)];
	const segs = arms.map((n) => A.addSegDisp(c, n, n.x - c.x, n.y - c.y));
	segs[0].water = segs[0].cap;
	const total0 = A.totalWater();
	let prev = segs.map(() => null);
	for (let step = 0; step < 2000; step++) {
		A.simStep();
		for (let i = 0; i < segs.length; i++) {
			const hd = segs[i].headA;
			if (prev[i] !== null) {
				const up = i === 0;
				assert.ok(up ? hd <= prev[i] + 1e-9 : hd >= prev[i] - 1e-9, "monotone arm " + i + " step " + step);
			}
			prev[i] = hd;
		}
	}
	approx(A.totalWater(), total0, 1e-6, "star conserved");
	fresh();
});

test("stroke_existing_node_edges_snap_and_mark_connection", () => {
	for (const pipe of [false, true]) {
		fresh();
		A.CFG.segMode = pipe;
		A.EDIT.adaptive = false;
		const a = A.addNodeXY(100, 100, 10), b = A.addNodeXY(140, 100, 10);
		A.strokeBegin(110, 100);
		A.strokeEnd(130, 100);
		const s = A.findSegBetween(a, b);
		assert.ok(s, "edge endpoints connect directly, pipe=" + pipe);
		assert.strictEqual(A.GR.nodes.length, 2, "no endpoint duplicates, pipe=" + pipe);
		assert.strictEqual(A.EDIT.linkId, A.EDIT.strokeId, "node-to-node stroke marked");
		assert.strictEqual(s.strokeId, A.EDIT.linkId, "segment carries stroke mark");
		invariants();
	}
	fresh();
});

test("stroke_end_prefers_existing_node_over_stroke_node", () => {
	fresh();
	const a = A.addNodeXY(100, 100, 20), b = A.addNodeXY(300, 100, 20);
	A.strokeBegin(100, 100);
	A.strokeMove(290, 100);
	A.strokeEnd(280, 100);
	assert.ok(A.GR.nodes.includes(b), "existing target remains the endpoint");
	const last = A.GR.segs[A.GR.segs.length - 1];
	assert.ok(last.na === b || last.nb === b, "last piece reaches existing target");
	assert.ok(A.GR.nodes.some((n) => n.strokeId === A.EDIT.strokeId), "stroke-created nodes were present");
	assert.strictEqual(A.EDIT.linkId, A.EDIT.strokeId, "connection remains marked");
	invariants();
	fresh();
});

test("scene_load_clears_stale_ui_and_stroke_state", () => {
	fresh();
	A.loadScene("A");
	const old = A.GR.nodes[0];
	A.SEL.node = old;
	A.SEL.seg = A.GR.segs[0];
	A.HOV.node = old;
	A.HOV.seg = A.GR.segs[0];
	A.EDIT.drawing = true;
	A.EDIT.lastNode = old;
	A.EDIT.hits.push(old);
	A.loadScene("B");
	assert.strictEqual(A.SEL.node, null);
	assert.strictEqual(A.SEL.seg, null);
	assert.strictEqual(A.HOV.node, null);
	assert.strictEqual(A.HOV.seg, null);
	assert.strictEqual(A.EDIT.drawing, false);
	assert.strictEqual(A.EDIT.lastNode, null);
	assert.strictEqual(A.EDIT.hits.length, 0);
	assert.strictEqual(A.EDIT.linkId, 0);
});

test("testA_wrap_closing_supports_non_dividing_spacing", () => {
	fresh();
	const oldL = A.CFG.L;
	try {
		A.CFG.L = 70;
		A.loadScene("A");
		assert.strictEqual(A.GR.nodes.length, 9);
		assert.strictEqual(A.GR.segs.length, 9);
		const last = A.GR.segs[A.GR.segs.length - 1];
		approx(last.dy, 40, 1e-9, "closing displacement reaches the seam");
		invariants();
	} finally {
		A.CFG.L = oldL;
		fresh();
	}
});

test("node_restore_ignores_segment_water", () => {
	fresh();
	const a = A.addNodeXY(100, 100), b = A.addNodeXY(200, 100);
	const s = A.addSegDisp(a, b, 100, 0);
	s.water = 123;
	const data = A.serializeGraph();
	A.restoreGraph(data);
	approx(A.GR.segs[0].water, 0, 1e-12, "node mode has no segment storage");
	approx(A.totalWater(), 0, 1e-12, "no phantom water");
	approx(A.fillTotals({}).err, 0, 1e-12, "restored totals balanced");
	fresh();
});

test("connection_render_halo_and_pipe_free_surface_toggle", () => {
	assert.strictEqual(A.CFG.showFreeSurface, true, "free-surface line defaults on");
	const oldSurface = A.CFG.showFreeSurface;
	const strokes = [], fills = [];
	const ctx = {
		setTransform() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
		stroke() { strokes.push([this.lineWidth, this.strokeStyle]); },
		arc() {}, fill() { fills.push(this.fillStyle); }, save() {}, clip() {}, translate() {}, rotate() {}, restore() {}, fillText() {}
	};
	const oldView = { cw: A.VIEW.cw, ch: A.VIEW.ch, dpr: A.VIEW.dpr, rotate: A.VIEW.rotate, zoom: A.VIEW.zoom, panX: A.VIEW.panX, panY: A.VIEW.panY };
	sandbox.__renderCtx = ctx;
	try {
		ev("ctx = __renderCtx");
		A.VIEW.cw = 800;
		A.VIEW.ch = 600;
		A.VIEW.dpr = 1;
		A.VIEW.rotate = false;
		A.resetView();
		for (const pipe of [false, true]) {
			fresh();
			A.CFG.segMode = pipe;
			A.addNodeXY(400, 300, 10);
			A.addNodeXY(440, 300, 10);
			A.strokeBegin(410, 300);
			A.strokeEnd(430, 300);
			if (pipe) A.GR.segs[0].water = A.GR.segs[0].cap * 0.5;
			strokes.length = 0;
			A.draw();
			const haloWidth = pipe ? 18 : 12;
			const connectionWidth = pipe ? 12 : 6;
			assert.ok(strokes.some((v) => v[0] === haloWidth && v[1] === "rgba(87,200,255,0.28)"), "halo width pipe=" + pipe);
			assert.ok(strokes.some((v) => v[0] === connectionWidth), "magnified connection stroke pipe=" + pipe);
			if (pipe) {
				assert.ok(strokes.some((v) => v[1] === "#bfe6ff"), "free-surface line is drawn");
				A.CFG.showFreeSurface = false;
				strokes.length = 0;
				A.draw();
				assert.ok(!strokes.some((v) => v[1] === "#bfe6ff"), "free-surface line can be hidden");
				A.CFG.showFreeSurface = true;
				A.GR.segs[0].water = A.GR.segs[0].cap;
				fills.length = 0;
				A.draw();
				assert.ok(fills.includes("#3f8fd8"), "full pipe keeps a full band");
			}
		}
	} finally {
		A.CFG.showFreeSurface = oldSurface;
		ev("ctx = null");
		A.VIEW.cw = oldView.cw;
		A.VIEW.ch = oldView.ch;
		A.VIEW.dpr = oldView.dpr;
		A.VIEW.rotate = oldView.rotate;
		A.VIEW.zoom = oldView.zoom;
		A.VIEW.panX = oldView.panX;
		A.VIEW.panY = oldView.panY;
		fresh();
	}
});

test("view_zoom_pan_roundtrip_cursor_anchor_and_clamp", () => {
	const old = { zoom: A.VIEW.zoom, panX: A.VIEW.panX, panY: A.VIEW.panY, rotate: A.VIEW.rotate, cw: A.VIEW.cw, ch: A.VIEW.ch };
	try {
		A.VIEW.cw = 1280;
		A.VIEW.ch = 800;
		A.resetView();
		A.setRotate(false);
		ev("updatePhi()");
		const before = {}, after = {}, out = {}, back = {};
		A.screenToWorld(700, 300, before);
		A.zoomAt(700, 300, 2);
		assert.strictEqual(A.VIEW.zoom, 2, "zoom factor applied");
		A.screenToWorld(700, 300, after);
		approx(after.x, before.x, 1e-9, "cursor anchor x");
		approx(after.y, before.y, 1e-9, "cursor anchor y");
		A.panBy(37, -21);
		A.worldToScreen(123, 456, out);
		A.screenToWorld(out.x, out.y, back);
		approx(back.x, 123, 1e-9, "zoomed+panned roundtrip x");
		approx(back.y, 456, 1e-9, "zoomed+panned roundtrip y");
		A.setGravity(90, 1);
		A.setRotate(true);
		ev("updatePhi()");
		A.worldToScreen(500, 300, out);
		A.screenToWorld(out.x, out.y, back);
		approx(back.x, 500, 1e-9, "rotated zoomed roundtrip x");
		approx(back.y, 300, 1e-9, "rotated zoomed roundtrip y");
		A.zoomAt(640, 400, 1e9);
		assert.strictEqual(A.VIEW.zoom, A.CFG.zoomMax, "zoom clamps high");
		A.zoomAt(640, 400, 1e-9);
		assert.strictEqual(A.VIEW.zoom, A.CFG.zoomMin, "zoom clamps low");
		A.resetView();
		assert.strictEqual(A.VIEW.zoom, 1, "reset zoom");
		assert.strictEqual(A.VIEW.panX, 0, "reset pan x");
		assert.strictEqual(A.VIEW.panY, 0, "reset pan y");
	} finally {
		A.VIEW.zoom = old.zoom;
		A.VIEW.panX = old.panX;
		A.VIEW.panY = old.panY;
		A.VIEW.rotate = old.rotate;
		A.VIEW.cw = old.cw;
		A.VIEW.ch = old.ch;
		A.setRotate(old.rotate);
		ev("updatePhi()");
		A.setGravity(180, 1);
	}
});

test("flow_chrome_defaults_off_in_pipe_mode", () => {
	const old = { a: A.CFG.showArrows, p: A.CFG.showParticles, pa: A.CFG.pipeShowArrows, pp: A.CFG.pipeShowParticles, seg: A.CFG.segMode };
	try {
		A.CFG.showArrows = true;
		A.CFG.showParticles = true;
		A.CFG.pipeShowArrows = false;
		A.CFG.pipeShowParticles = false;
		A.CFG.segMode = false;
		assert.strictEqual(A.flowArrowsOn(), true, "node mode arrows default on");
		assert.strictEqual(A.flowParticlesOn(), true, "node mode particles default on");
		A.CFG.segMode = true;
		assert.strictEqual(A.flowArrowsOn(), false, "pipe mode arrows default off despite node pref on");
		assert.strictEqual(A.flowParticlesOn(), false, "pipe mode particles default off despite node pref on");
		A.CFG.pipeShowArrows = true;
		assert.strictEqual(A.flowArrowsOn(), true, "pipe opt-in turns arrows on");
		assert.strictEqual(A.flowParticlesOn(), false, "pipe particles still off");
		A.CFG.showArrows = false;
		A.CFG.segMode = false;
		assert.strictEqual(A.flowArrowsOn(), false, "node pref independent of pipe pref");
	} finally {
		A.CFG.showArrows = old.a;
		A.CFG.showParticles = old.p;
		A.CFG.pipeShowArrows = old.pa;
		A.CFG.pipeShowParticles = old.pp;
		A.CFG.segMode = old.seg;
	}
});

test("pipe_mode_default_hides_arrows_and_particles_in_draw", () => {
	const oldCfg = { a: A.CFG.showArrows, p: A.CFG.showParticles, pa: A.CFG.pipeShowArrows, pp: A.CFG.pipeShowParticles, seg: A.CFG.segMode };
	const oldView = { cw: A.VIEW.cw, ch: A.VIEW.ch, dpr: A.VIEW.dpr, rotate: A.VIEW.rotate, zoom: A.VIEW.zoom, panX: A.VIEW.panX, panY: A.VIEW.panY };
	const fills = [];
	const ctx = {
		setTransform() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
		stroke() {}, arc() {}, fill() { fills.push(this.fillStyle); }, save() {}, clip() {}, translate() {}, rotate() {}, restore() {}, fillText() {}
	};
	sandbox.__renderCtx = ctx;
	try {
		ev("ctx = __renderCtx");
		A.VIEW.cw = 800;
		A.VIEW.ch = 600;
		A.VIEW.dpr = 1;
		A.VIEW.rotate = false;
		A.resetView();
		fresh();
		A.CFG.showArrows = true;
		A.CFG.showParticles = true;
		A.CFG.pipeShowArrows = false;
		A.CFG.pipeShowParticles = false;
		const a = A.addNodeXY(400, 300, 10), b = A.addNodeXY(440, 300, 10);
		const s = A.addSegDisp(a, b, 40, 0);
		s.actRate = 900;
		const count = (style) => fills.filter((f) => f === style).length;
		A.CFG.segMode = false;
		fills.length = 0;
		A.draw();
		assert.ok(count("#f2f8ff") >= 1, "node mode arrow drawn");
		assert.ok(count("#dff4ff") >= 1, "node mode particles drawn");
		A.CFG.segMode = true;
		fills.length = 0;
		A.draw();
		assert.strictEqual(count("#f2f8ff"), 0, "pipe mode hides arrow by default");
		assert.strictEqual(count("#dff4ff"), 0, "pipe mode hides particles by default");
		A.CFG.pipeShowArrows = true;
		A.CFG.pipeShowParticles = true;
		fills.length = 0;
		A.draw();
		assert.ok(count("#f2f8ff") >= 1, "pipe opt-in draws arrow");
		assert.ok(count("#dff4ff") >= 1, "pipe opt-in draws particles");
		A.CFG.showArrows = false;
		fills.length = 0;
		A.draw();
		assert.ok(count("#f2f8ff") >= 1, "node pref off does not hide pipe arrow");
		A.CFG.segMode = false;
		fills.length = 0;
		A.draw();
		assert.strictEqual(count("#f2f8ff"), 0, "node pref off hides node arrow");
		assert.ok(count("#dff4ff") >= 1, "node particles still on");
	} finally {
		ev("ctx = null");
		A.CFG.showArrows = oldCfg.a;
		A.CFG.showParticles = oldCfg.p;
		A.CFG.pipeShowArrows = oldCfg.pa;
		A.CFG.pipeShowParticles = oldCfg.pp;
		A.CFG.segMode = oldCfg.seg;
		A.VIEW.cw = oldView.cw;
		A.VIEW.ch = oldView.ch;
		A.VIEW.dpr = oldView.dpr;
		A.VIEW.rotate = oldView.rotate;
		A.VIEW.zoom = oldView.zoom;
		A.VIEW.panX = oldView.panX;
		A.VIEW.panY = oldView.panY;
		fresh();
	}
});

test("seam_segment_copies_render_from_adjacent_tiles", () => {
	const oldView = { cw: A.VIEW.cw, ch: A.VIEW.ch, dpr: A.VIEW.dpr, rotate: A.VIEW.rotate, zoom: A.VIEW.zoom, panX: A.VIEW.panX, panY: A.VIEW.panY };
	const strokes = [];
	const ctx = {
		setTransform() {}, fillRect() {}, beginPath() {},
		moveTo(x, y) { this._x = x; this._y = y; },
		lineTo(x, y) { strokes.push([this._x, this._y, x, y, this.lineWidth, this.strokeStyle]); },
		closePath() {}, stroke() {}, arc() {}, fill() {}, save() {}, clip() {}, translate() {}, rotate() {}, scale() {}, restore() {}, fillText() {}, drawImage() {}
	};
	// a copy anchored in the top/left neighbour tile must still be stroked whenever it reaches on screen
	const spec = [
		[790, 300, 10, 300],
		[10, 300, 790, 300],
		[400, 590, 400, 10],
		[400, 10, 400, 590],
		[100, 300, 700, 300]
	];
	sandbox.__renderCtx = ctx;
	try {
		ev("ctx = __renderCtx");
		A.VIEW.cw = 1280;
		A.VIEW.ch = 800;
		A.VIEW.dpr = 1;
		A.VIEW.rotate = false;
		for (const zoom of [1, 1.5, 2, 4, 8]) {
			for (const pan of [[0, 0], [-300, -200], [300, 200], [-520, 260], [520, -260]]) {
				A.VIEW.zoom = zoom;
				A.VIEW.panX = pan[0];
				A.VIEW.panY = pan[1];
				fresh();
				A.CFG.segMode = false;
				for (const p of spec) {
					const na = A.addNodeXY(p[0], p[1]), nb = A.addNodeXY(p[2], p[3]);
					A.addSegDisp(na, nb, A.deltaWrap(p[2] - p[0], A.CFG.W), A.deltaWrap(p[3] - p[1], A.CFG.H));
				}
				A.SEL.seg = null;
				A.HOV.seg = null;
				strokes.length = 0;
				A.draw();
				const drawn = strokes.filter((s) => s[5] === "#41506b");
				const out = { x: 0, y: 0 };
				const near = (a, b) => Math.abs(a - b) <= 1e-6;
				for (const s of A.GR.segs) {
					for (let ky = -3; ky <= 3; ky++) {
						for (let kx = -3; kx <= 3; kx++) {
							A.worldToScreen(s.na.x + kx * A.CFG.W, s.na.y + ky * A.CFG.H, out);
							const ax = out.x, ay = out.y;
							A.worldToScreen(s.na.x + s.dx + kx * A.CFG.W, s.na.y + s.dy + ky * A.CFG.H, out);
							const bx = out.x, by = out.y;
							const onX = Math.min(ax, bx) <= A.VIEW.cw && Math.max(ax, bx) >= 0;
							const onY = Math.min(ay, by) <= A.VIEW.ch && Math.max(ay, by) >= 0;
							if (!onX || !onY) continue;
							assert.ok(drawn.some((d) => near(d[0], ax) && near(d[1], ay) && near(d[2], bx) && near(d[3], by)),
								"missing copy tile " + kx + "," + ky + " zoom " + zoom + " pan " + pan[0] + "," + pan[1]);
						}
					}
				}
			}
		}
	} finally {
		ev("ctx = null");
		A.VIEW.cw = oldView.cw;
		A.VIEW.ch = oldView.ch;
		A.VIEW.dpr = oldView.dpr;
		A.VIEW.rotate = oldView.rotate;
		A.VIEW.zoom = oldView.zoom;
		A.VIEW.panX = oldView.panX;
		A.VIEW.panY = oldView.panY;
		fresh();
	}
});

test("pan_click_threshold_and_pinch_zoom", () => {
	const old = { zoom: A.VIEW.zoom, panX: A.VIEW.panX, panY: A.VIEW.panY, rotate: A.VIEW.rotate, cw: A.VIEW.cw, ch: A.VIEW.ch };
	try {
		A.VIEW.cw = 1280;
		A.VIEW.ch = 800;
		A.resetView();
		A.setRotate(false);
		ev("updatePhi()");
		A.panBegin(7, 0, 100, 100);
		assert.strictEqual(A.panMove(7, 102, 101), false, "below click threshold");
		assert.strictEqual(A.VIEW.panX, 0, "no pan below threshold");
		assert.strictEqual(A.panEnd(7), true, "release below threshold is a click");
		A.panBegin(7, 0, 100, 100);
		assert.strictEqual(A.panMove(7, 130, 100), true, "past threshold pans");
		assert.strictEqual(A.VIEW.panX, 30, "pan follows drag delta");
		assert.strictEqual(A.panEnd(7), false, "dragged press is not a click");
		A.panBegin(7, 1, 100, 100);
		A.panMove(7, 101, 100);
		assert.strictEqual(A.panEnd(7), false, "middle press never clicks");
		A.resetView();
		const w0 = {}, w1 = {};
		A.screenToWorld(400, 300, w0);
		A.PTRS.clear();
		A.PINCH.active = false;
		A.ptrDown(1, 350, 300);
		A.ptrDown(2, 450, 300);
		assert.strictEqual(A.pinchSync(), true, "pinch anchors");
		assert.strictEqual(A.VIEW.zoom, 1, "anchoring does not zoom");
		A.ptrDown(2, 550, 300);
		A.pinchSync();
		approx(A.VIEW.zoom, 2, 1e-9, "spread 100->200 doubles zoom");
		A.screenToWorld(450, 300, w1);
		approx(w1.x, w0.x, 1e-9, "world under midpoint follows midpoint x");
		approx(w1.y, w0.y, 1e-9, "world under midpoint follows midpoint y");
		A.ptrUp(2);
		assert.strictEqual(A.PINCH.active, false, "lifting a finger ends pinch");
		A.ptrUp(1);
	} finally {
		A.PTRS.clear();
		A.PINCH.active = false;
		A.PAN.active = false;
		A.PAN.id = -1;
		A.VIEW.zoom = old.zoom;
		A.VIEW.panX = old.panX;
		A.VIEW.panY = old.panY;
		A.VIEW.rotate = old.rotate;
		A.VIEW.cw = old.cw;
		A.VIEW.ch = old.ch;
		A.setRotate(old.rotate);
		ev("updatePhi()");
	}
});

test("pressure_full_node_with_full_upstream_reads_two", () => {
	fresh();
	A.setGravity(180, 1);
	const a = A.addNodeXY(400, 200), b = A.addNodeXY(400, 260);
	a.water = a.cap; b.water = b.cap;
	A.addSegDisp(a, b, 0, 60);
	A.simResetTotals();
	approx(A.pressureOf(b), 2, 1e-9, "pressure b");
	assert.strictEqual(A.canDrain(b), false, "b has no drain");
});

test("pressure_drains_when_downhill_has_room", () => {
	fresh();
	A.setGravity(180, 1);
	const a = A.addNodeXY(400, 200), b = A.addNodeXY(400, 260), c = A.addNodeXY(400, 320);
	a.water = a.cap; b.water = b.cap;
	A.addSegDisp(a, b, 0, 60);
	A.addSegDisp(b, c, 0, 60);
	A.simResetTotals();
	assert.strictEqual(A.canDrain(b), true, "b drains into empty c");
});

test("spawn_disabled_is_noop", () => {
	fresh();
	A.setGravity(180, 1);
	A.CFG.spawnEnabled = false;
	const a = A.addNodeXY(400, 200), b = A.addNodeXY(400, 260);
	a.water = a.cap; b.water = b.cap;
	A.addSegDisp(a, b, 0, 60);
	A.simResetTotals();
	const n0 = A.GR.nodes.length, s0 = A.GR.segs.length;
	for (let i = 0; i < 20; i++) A.simStep();
	assert.strictEqual(A.GR.nodes.length, n0, "no new nodes");
	assert.strictEqual(A.GR.segs.length, s0, "no new segs");
});

test("spawn_creates_downhill_segment_and_node", () => {
	fresh();
	A.setGravity(180, 1);
	A.CFG.spawnEnabled = true;
	A.CFG.pressureThreshold = 2;
	const a = A.addNodeXY(400, 200), b = A.addNodeXY(400, 260);
	a.water = a.cap; b.water = b.cap;
	A.addSegDisp(a, b, 0, 60);
	A.simResetTotals();
	const n0 = A.GR.nodes.length, s0 = A.GR.segs.length;
	A.simStep();
	assert.strictEqual(A.GR.segs.length, s0 + 1, "one new seg");
	assert.strictEqual(A.GR.nodes.length, n0 + 1, "one new node");
	const ns = A.GR.segs[A.GR.segs.length - 1];
	approx(ns.len, A.CFG.L, 1e-6, "spawned seg length L");
	const nn = ns.nb !== b ? ns.nb : ns.na;
	assert.strictEqual(nn.water, 0, "new node empty");
	assert.ok(nn.y > b.y, "new node is downhill of b");
	assert.ok(Math.abs(err()) < 1e-9, "conservation after spawn err=" + err());
	invariants();
	A.CFG.spawnEnabled = false;
});

test("spawn_respects_min_angle", () => {
	fresh();
	A.setGravity(180, 1);
	A.CFG.spawnEnabled = true;
	A.CFG.pressureThreshold = 0;
	A.CFG.minSpawnAngle = 45;
	const n = A.addNodeXY(400, 300);
	const a30 = 30 * Math.PI / 180;
	A.addSegDisp(n, A.addNodeXY(400 + 30 * Math.sin(a30), 300 + 30 * Math.cos(a30)), 30 * Math.sin(a30), 30 * Math.cos(a30));
	assert.strictEqual(A.spawnDrainFrom(n), null, "30deg blocks spawn");
	const m = A.addNodeXY(400, 400);
	const a60 = 60 * Math.PI / 180;
	A.addSegDisp(m, A.addNodeXY(400 + 30 * Math.sin(a60), 400 + 30 * Math.cos(a60)), 30 * Math.sin(a60), 30 * Math.cos(a60));
	const seg = A.spawnDrainFrom(m);
	assert.ok(seg, "60deg allows spawn");
	approx(seg.len, A.CFG.L, 1e-6, "spawned len");
	invariants();
	A.CFG.spawnEnabled = false;
});

test("spawn_merges_nearby_node", () => {
	fresh();
	A.setGravity(180, 1);
	A.CFG.spawnEnabled = true;
	const b = A.addNodeXY(400, 300);
	const target = A.addNodeXY(400, 300 + A.CFG.L);
	A.simResetTotals();
	const n0 = A.GR.nodes.length, s0 = A.GR.segs.length;
	const seg = A.spawnDrainFrom(b);
	assert.ok(seg, "spawn merged with target");
	assert.strictEqual(A.GR.nodes.length, n0, "no new node (merged)");
	assert.strictEqual(A.GR.segs.length, s0 + 1, "one new seg");
	assert.ok(seg.na === b || seg.nb === b, "seg attaches to b");
	assert.ok(seg.na === target || seg.nb === target, "seg attaches to target");
	approx(seg.len, A.CFG.L, 1e-6, "merged seg length");
	invariants();
	A.CFG.spawnEnabled = false;
});

test("spawn_skips_short_leftover", () => {
	fresh();
	A.setGravity(180, 1);
	A.CFG.spawnEnabled = true;
	const oldL = A.CFG.L;
	A.CFG.L = 8;
	const b = A.addNodeXY(400, 300);
	A.addNodeXY(400, 303);
	A.simResetTotals();
	const n0 = A.GR.nodes.length, s0 = A.GR.segs.length;
	assert.strictEqual(A.spawnDrainFrom(b), null, "short leftover skipped");
	assert.strictEqual(A.GR.segs.length, s0, "no new seg");
	assert.strictEqual(A.GR.nodes.length, n0, "no new node");
	A.CFG.L = oldL;
	A.CFG.spawnEnabled = false;
});

test("spawn_intersects_on_crossing", () => {
	fresh();
	A.setGravity(180, 1);
	A.CFG.spawnEnabled = true;
	const b = A.addNodeXY(400, 300);
	const l = A.addNodeXY(300, 315), r = A.addNodeXY(500, 315);
	A.addSegDisp(l, r, 200, 0);
	A.simResetTotals();
	const seg = A.spawnDrainFrom(b);
	assert.ok(seg, "spawn intersects and connects");
	approx(seg.len, 15, 1e-6, "first piece to crossing");
	const j = nodeAt(400, 315);
	assert.ok(j, "intersection node at crossing");
	assert.strictEqual(A.degreeOf(j), 3, "crossing junction connects without continuing");
	assert.ok(!nodeAt(400, 330), "no overshoot node beyond intersection");
	assert.ok(A.GR.segs.every((s) => !(s.na === l && s.nb === r) && !(s.na === r && s.nb === l)), "crossed segment split");
	assert.ok(Math.abs(err()) < 1e-9, "conservation after intersect err=" + err());
	invariants();
	A.CFG.spawnEnabled = false;
});

test("spawn_stops_at_connection_when_junction_can_drain", () => {
	fresh();
	A.setGravity(180, 1);
	A.CFG.spawnEnabled = true;
	A.CFG.pressureThreshold = 2;
	A.CFG.minSpawnAngle = 45;
	const source = A.addNodeXY(400, 300);
	const upstream = A.addNodeXY(400, 240);
	source.water = source.cap;
	upstream.water = upstream.cap;
	A.addSegDisp(upstream, source, 0, 60);
	const left = A.addNodeXY(300, 300), right = A.addNodeXY(500, 330);
	A.addSegDisp(left, right, 200, 30);
	A.simResetTotals();
	A.simStep();
	const junction = nodeAt(400, 315);
	assert.ok(junction, "spawn connected at intersection");
	assert.strictEqual(A.degreeOf(junction), 3, "connection has no continuation");
	assert.ok(A.pressureOf(junction) < A.CFG.pressureThreshold, "junction pressure is insufficient");
	assert.strictEqual(A.canDrain(junction), true, "junction can flow downhill");
	assert.ok(!nodeAt(400, 330), "no overshoot endpoint");
	const nodes = A.GR.nodes.length, segs = A.GR.segs.length;
	for (let i = 0; i < 5; i++) A.simStep();
	assert.strictEqual(A.GR.nodes.length, nodes, "no later spawn at draining junction");
	assert.strictEqual(A.GR.segs.length, segs, "no overshoot segment after intersection");
	invariants();
	A.CFG.spawnEnabled = false;
});

test("spawn_intersects_across_wrap", () => {
	fresh();
	A.setGravity(180, 1);
	A.CFG.spawnEnabled = true;
	const e = A.addNodeXY(400, 580);
	const l = A.addNodeXY(300, 10), r = A.addNodeXY(500, 10);
	A.addSegDisp(l, r, 200, 0);
	A.simResetTotals();
	const seg = A.spawnDrainFrom(e);
	assert.ok(seg, "wrapped spawn intersects");
	approx(seg.len, A.CFG.L, 1e-6, "wrapped piece length");
	const j = nodeAt(400, 10);
	assert.ok(j, "wrapped intersection node");
	assert.ok(A.GR.segs.every((s) => !(s.na === l && s.nb === r) && !(s.na === r && s.nb === l)), "wrapped crossed segment split");
	invariants();
	A.CFG.spawnEnabled = false;
});

test("pressure_across_wrap_seams_reads_two", () => {
	fresh();
	A.setGravity(180, 1);
	const upY = A.addNodeXY(400, 580), downY = A.addNodeXY(400, 10);
	upY.water = upY.cap; downY.water = downY.cap;
	A.addSegDisp(upY, downY, 0, 30);
	A.simResetTotals();
	approx(A.pressureOf(downY), 2, 1e-9, "y-seam downstream pressure");
	assert.strictEqual(A.canDrain(downY), false, "y-seam downstream trapped");
	fresh();
	A.setGravity(90, 1);
	const upX = A.addNodeXY(780, 300), downX = A.addNodeXY(10, 300);
	upX.water = upX.cap; downX.water = downX.cap;
	A.addSegDisp(upX, downX, 30, 0);
	A.simResetTotals();
	approx(A.pressureOf(downX), 2, 1e-9, "x-seam downstream pressure");
	assert.strictEqual(A.canDrain(downX), false, "x-seam downstream trapped");
	invariants();
});

test("spawn_from_x_seam_node_diagonal_gravity", () => {
	for (const theta of [225, 315]) {
		fresh();
		A.CFG.spawnEnabled = true;
		A.CFG.pressureThreshold = 2;
		A.CFG.minSpawnAngle = 30;
		A.setGravity(theta, 1);
		const d = A.addNodeXY(790, 300);
		const u = A.addNodeXY(790 - A.GRAV.dx * 20, 300 - A.GRAV.dy * 20);
		A.addSegDisp(u, d, A.deltaWrap(d.x - u.x, A.CFG.W), A.deltaWrap(d.y - u.y, A.CFG.H));
		u.water = u.cap; d.water = d.cap;
		A.simResetTotals();
		approx(A.pressureOf(d), 2, 1e-9, "theta " + theta + " seam pressure");
		assert.strictEqual(A.canDrain(d), false, "theta " + theta + " trapped");
		const s0 = A.GR.segs.length, n0 = A.GR.nodes.length;
		A.simStep();
		assert.strictEqual(A.GR.segs.length, s0 + 1, "theta " + theta + " spawns across seam");
		assert.strictEqual(A.GR.nodes.length, n0 + 1, "theta " + theta + " new node");
		const ns = A.GR.segs[A.GR.segs.length - 1];
		assert.ok(ns.na === d || ns.nb === d, "theta " + theta + " spawn attaches to seam node");
		approx(ns.len, A.CFG.L, 1e-6, "theta " + theta + " spawn length");
		assert.ok(Math.abs(err()) < 1e-9, "theta " + theta + " conservation err=" + err());
		invariants();
	}
	A.CFG.spawnEnabled = false;
	A.CFG.minSpawnAngle = 45;
});

test("pipe_spawn_across_wrap_seam", () => {
	fresh();
	A.CFG.segMode = true;
	A.CFG.spawnEnabled = true;
	A.CFG.pressureThreshold = 2;
	A.CFG.minSpawnAngle = 30;
	A.setGravity(180, 1);
	const up = A.addNodeXY(400, 570), mid = A.addNodeXY(400, 590), down = A.addNodeXY(400, 10);
	const sUp = A.addSegDisp(up, mid, 0, 20);
	const sDown = A.addSegDisp(mid, down, 0, 20);
	sUp.water = sUp.cap; sDown.water = sDown.cap;
	A.simResetTotals();
	approx(A.pressureOf(sDown), 2, 1e-9, "pipe seam pressure");
	assert.strictEqual(A.canDrain(sDown), false, "pipe seam trapped");
	const s0 = A.GR.segs.length, n0 = A.GR.nodes.length;
	A.simStep();
	assert.strictEqual(A.GR.segs.length, s0 + 1, "pipe seam spawn adds seg");
	assert.strictEqual(A.GR.nodes.length, n0 + 1, "pipe seam spawn adds node");
	const ns = A.GR.segs[A.GR.segs.length - 1];
	assert.ok(ns.na === down || ns.nb === down, "pipe seam spawn attaches to downhill end");
	assert.ok(Math.abs(err()) < 1e-9, "pipe seam conservation err=" + err());
	invariants();
	A.CFG.spawnEnabled = false;
	A.CFG.minSpawnAngle = 45;
	A.CFG.segMode = false;
});

test("scene_wrap_spawn_loads_and_spawns_across_seams", () => {
	fresh();
	A.loadScene("E");
	assert.strictEqual(A.CFG.segMode, false, "node mode");
	assert.strictEqual(A.CFG.spawnEnabled, true, "spawn on");
	assert.strictEqual(A.CFG.pressureThreshold, 2, "threshold 2");
	assert.strictEqual(A.CFG.minSpawnAngle, 30, "angle 30");
	assert.strictEqual(A.GRAV.thetaDeg, 225, "gravity down-left");
	assert.strictEqual(A.GR.nodes.length, 8, "4 pairs of nodes");
	assert.strictEqual(A.GR.segs.length, 4, "4 seam/control segments");
	for (let i = 1; i < A.GR.nodes.length; i += 2) {
		approx(A.pressureOf(A.GR.nodes[i]), 2, 1e-9, "downstream node " + i + " pressure");
		assert.strictEqual(A.canDrain(A.GR.nodes[i]), false, "downstream node " + i + " trapped");
	}
	A.simResetTotals();
	const s0 = A.GR.segs.length;
	for (let i = 0; i < 12; i++) A.simStep();
	assert.ok(A.GR.segs.length >= s0 + 4, "seam pairs spawned, segs " + s0 + "->" + A.GR.segs.length);
	invariants();
	A.CFG.spawnEnabled = false;
	A.CFG.minSpawnAngle = 45;
});

test("spawn_relaxes_close_intersection", () => {
	fresh();
	A.setGravity(180, 1);
	A.CFG.spawnEnabled = true;
	const a = A.addNodeXY(100, 300), c = A.addNodeXY(208, 300), bb = A.addNodeXY(300, 300);
	A.addSegDisp(a, c, 108, 0);
	A.addSegDisp(c, bb, 92, 0);
	const sp = A.addNodeXY(200, 270);
	A.simResetTotals();
	const seg = A.spawnDrainFrom(sp);
	assert.ok(seg, "spawn crosses near node");
	const j = nodeAt(200, 300);
	assert.ok(j, "intersection node");
	approx(c.x, 250, 1e-6, "close node relaxed away");
	approx(c.y, 300, 1e-6, "close node stays on path");
	let minLen = Infinity;
	for (const s of A.GR.segs) {
		if (s.na === j || s.nb === j) minLen = Math.min(minLen, s.len);
	}
	assert.ok(minLen > 20, "no tiny piece left at junction, min=" + minLen);
	invariants();
	A.CFG.spawnEnabled = false;
});

test("spawn_respects_threshold", () => {
	fresh();
	A.setGravity(180, 1);
	A.CFG.spawnEnabled = true;
	const b = A.addNodeXY(400, 300);
	b.water = b.cap;
	A.simResetTotals();
	A.CFG.pressureThreshold = 2;
	const s0 = A.GR.segs.length;
	A.simStep();
	assert.strictEqual(A.GR.segs.length, s0, "pressure 1 below threshold 2: no spawn");
	A.CFG.pressureThreshold = 1;
	A.simStep();
	assert.strictEqual(A.GR.segs.length, s0 + 1, "pressure 1 meets threshold 1: spawn");
	invariants();
	A.CFG.spawnEnabled = false;
	A.CFG.pressureThreshold = 2;
});

test("pipe_spawn_full_trapped_segment", () => {
	fresh();
	A.setGravity(180, 1);
	A.CFG.segMode = true;
	A.CFG.spawnEnabled = true;
	A.CFG.pressureThreshold = 2;
	const up = A.addNodeXY(400, 200), mid = A.addNodeXY(400, 260), down = A.addNodeXY(400, 320);
	const sUp = A.addSegDisp(up, mid, 0, 60);
	const sDown = A.addSegDisp(mid, down, 0, 60);
	sUp.water = sUp.cap;
	sDown.water = sDown.cap;
	A.simResetTotals();
	approx(A.pressureOf(sDown), 2, 1e-9, "seg pressure");
	assert.strictEqual(A.canDrain(sDown), false, "trapped");
	const s0 = A.GR.segs.length, n0 = A.GR.nodes.length;
	A.simStep();
	assert.strictEqual(A.GR.segs.length, s0 + 1, "pipe spawn adds seg");
	assert.strictEqual(A.GR.nodes.length, n0 + 1, "pipe spawn adds node");
	const ns = A.GR.segs[A.GR.segs.length - 1];
	assert.ok(ns.na === down || ns.nb === down, "new seg attaches to downhill end");
	approx(ns.len, A.CFG.L, 1e-6, "pipe spawn len");
	assert.ok(Math.abs(err()) < 1e-9, "pipe conservation err=" + err());
	invariants();
	A.CFG.spawnEnabled = false;
	A.CFG.segMode = false;
});

test("spawn_one_per_step", () => {
	fresh();
	A.setGravity(180, 1);
	A.CFG.spawnEnabled = true;
	A.CFG.pressureThreshold = 2;
	const a1 = A.addNodeXY(100, 200), b1 = A.addNodeXY(100, 260);
	const a2 = A.addNodeXY(700, 200), b2 = A.addNodeXY(700, 260);
	a1.water = a1.cap; b1.water = b1.cap;
	a2.water = a2.cap; b2.water = b2.cap;
	A.addSegDisp(a1, b1, 0, 60);
	A.addSegDisp(a2, b2, 0, 60);
	A.simResetTotals();
	const s0 = A.GR.segs.length;
	A.simStep();
	assert.strictEqual(A.GR.segs.length, s0 + 1, "one spawn per step");
	invariants();
	A.CFG.spawnEnabled = false;
});

test("scene_spawn_loads_pressure_scene", () => {
	fresh();
	A.loadScene("D");
	assert.strictEqual(A.CFG.segMode, false, "node mode");
	assert.strictEqual(A.CFG.spawnEnabled, true, "spawn on");
	assert.strictEqual(A.CFG.pressureThreshold, 2, "threshold 2");
	assert.strictEqual(A.CFG.minSpawnAngle, 30, "angle 30");
	assert.strictEqual(A.GRAV.thetaDeg, 180, "gravity down");
	assert.strictEqual(A.GRAV.s, 1, "gravity strength");
	assert.strictEqual(A.GR.nodes.length, 10, "10 nodes");
	assert.strictEqual(A.GR.segs.length, 9, "9 segments");
	const bottom = A.GR.nodes[9];
	approx(bottom.x, A.CFG.W * 0.5, 1e-9, "bottom x");
	approx(bottom.y, A.CFG.H - A.CFG.L, 1e-9, "bottom y");
	for (let i = 4; i < 10; i++) approx(A.GR.nodes[i].water, A.GR.nodes[i].cap, 1e-9, "bottom 6 full " + i);
	for (let i = 0; i < 4; i++) approx(A.GR.nodes[i].water, 0, 1e-9, "top 4 empty " + i);
	approx(A.pressureOf(bottom), 2, 1e-9, "bottom pressure 2");
	// 170deg line: unit direction from node i to i+1
	const s = A.GR.segs[0];
	const sl = Math.hypot(s.dx, s.dy);
	const ux = s.dx / sl, uy = s.dy / sl;
	const ang = Math.acos(Math.max(-1, Math.min(1, ux * 0 + uy * 1))) * 180 / Math.PI;
	approx(ang, 10, 1e-6, "line 10deg off gravity");
	assert.ok(ang < A.CFG.minSpawnAngle, "angle below threshold");
});

test("scene_spawn_only_bottom_node_spawns", () => {
	fresh();
	A.loadScene("D");
	A.simResetTotals();
	const bottom = A.GR.nodes[9];
	for (let i = 0; i < 9; i++) {
		assert.strictEqual(A.spawnDrainFrom(A.GR.nodes[i]), null, "above node " + i + " blocked by angle");
	}
	const seg = A.spawnDrainFrom(bottom);
	assert.ok(seg, "bottom spawns");
	approx(seg.dx, 0, 1e-9, "straight down x");
	approx(seg.dy, A.CFG.L, 1e-9, "straight down y");
	const nb = seg.na === bottom ? seg.nb : seg.na;
	approx(nb.x, bottom.x, 1e-9, "new node below x");
	approx(((nb.y - bottom.y) % A.CFG.H + A.CFG.H) % A.CFG.H, A.CFG.L, 1e-9, "new node below y wraps");
	invariants();
});

test("scene_spawn_column_wraps_back_to_start", () => {
	fresh();
	A.loadScene("D");
	A.simResetTotals();
	const start = A.GR.nodes[9];
	let cur = start, guard = 0, closed = false;
	const colX = [];
	while (guard < 30) {
		const seg = A.spawnDrainFrom(cur);
		assert.ok(seg, "spawn " + guard);
		const nn = seg.na === cur ? seg.nb : seg.na;
		colX.push(nn.x);
		if (nn === start) { closed = true; break; }
		cur = nn;
		guard++;
	}
	assert.ok(closed, "column reaches start within 30 spawns");
	for (let i = 0; i < colX.length; i++) approx(colX[i], start.x, 1e-9, "column straight x " + i);
	assert.ok(A.GR.segs.length >= 19, "closed loop segments " + A.GR.segs.length);
	assert.ok(A.degreeOf(start) >= 3, "start junction degree " + A.degreeOf(start));
	invariants();
});

test("scene_spawn_sim_column_closes", () => {
	fresh();
	A.loadScene("D");
	A.simResetTotals();
	const bottom = A.GR.nodes[9];
	const s0 = A.GR.segs.length, n0 = A.GR.nodes.length;
	A.simStep();
	assert.strictEqual(A.GR.segs.length, s0 + 1, "one spawn per sim step");
	assert.strictEqual(A.GR.nodes.length, n0 + 1, "one node per sim step");
	const seg = A.GR.segs.find((s) => (s.na === bottom || s.nb === bottom) && s.len === A.CFG.L);
	assert.ok(seg, "new segment from bottom");
	for (let step = 1; step < 600; step++) {
		A.simStep();
		if (A.GR.nodes.length === 29 && A.GR.segs.length === 29) break;
	}
	assert.strictEqual(A.GR.nodes.length, 29, "wrapped column node count");
	assert.strictEqual(A.GR.segs.length, 29, "wrapped column segment count");
	assert.strictEqual(A.degreeOf(bottom), 3, "column closes at the starting node");
	for (let i = 10; i < A.GR.nodes.length; i++) approx(A.GR.nodes[i].x, bottom.x, 1e-9, "sim column stays straight " + i);
	invariants();
	A.CFG.spawnEnabled = false;
	A.CFG.minSpawnAngle = 45;
});

test("pressure_tooltips_include_pressure", () => {
	fresh();
	A.setGravity(180, 1);
	const a = A.addNodeXY(400, 200), b = A.addNodeXY(400, 260);
	a.water = a.cap; b.water = b.cap;
	A.addSegDisp(a, b, 0, 60);
	const nt = A.nodeTipText(b, 400, 260);
	assert.ok(nt.includes("pressure="), "node tip pressure: " + nt);
	const st = A.segTipText(A.GR.segs[0]);
	assert.ok(st.includes("pressure="), "seg tip pressure: " + st);
});

test("pressure_view_colors_nodes_in_node_mode", () => {
	const oldCfg = { pv: A.CFG.pressureView, a: A.CFG.showArrows, p: A.CFG.showParticles, seg: A.CFG.segMode };
	const oldView = { cw: A.VIEW.cw, ch: A.VIEW.ch, dpr: A.VIEW.dpr, rotate: A.VIEW.rotate, zoom: A.VIEW.zoom, panX: A.VIEW.panX, panY: A.VIEW.panY };
	const fills = [];
	const ctx = {
		setTransform() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
		stroke() {}, arc() {}, fill() { fills.push(this.fillStyle); }, save() {}, clip() {}, translate() {}, rotate() {}, restore() {}, fillText() {}
	};
	sandbox.__renderCtx = ctx;
	try {
		ev("ctx = __renderCtx");
		A.VIEW.cw = 800; A.VIEW.ch = 600; A.VIEW.dpr = 1; A.VIEW.rotate = false; A.resetView();
		fresh();
		A.CFG.segMode = false;
		A.CFG.showArrows = false; A.CFG.showParticles = false;
		A.CFG.pressureView = true;
		const a = A.addNodeXY(400, 200), b = A.addNodeXY(400, 260);
		a.water = a.cap; b.water = b.cap;
		A.addSegDisp(a, b, 0, 60);
		fills.length = 0;
		A.draw();
		assert.ok(fills.includes("#e0563f"), "pressure-2 node is red, got " + fills.join(","));
		A.CFG.pressureView = false;
		fills.length = 0;
		A.draw();
		assert.ok(!fills.includes("#e0563f"), "no pressure red when view off");
	} finally {
		ev("ctx = null");
		A.CFG.pressureView = oldCfg.pv; A.CFG.showArrows = oldCfg.a; A.CFG.showParticles = oldCfg.p; A.CFG.segMode = oldCfg.seg;
		A.VIEW.cw = oldView.cw; A.VIEW.ch = oldView.ch; A.VIEW.dpr = oldView.dpr; A.VIEW.rotate = oldView.rotate;
		A.VIEW.zoom = oldView.zoom; A.VIEW.panX = oldView.panX; A.VIEW.panY = oldView.panY;
		fresh();
	}
});

test("pressure_view_colors_pipes_in_pipe_mode", () => {
	const oldCfg = { pv: A.CFG.pressureView, pa: A.CFG.pipeShowArrows, pp: A.CFG.pipeShowParticles, seg: A.CFG.segMode };
	const oldView = { cw: A.VIEW.cw, ch: A.VIEW.ch, dpr: A.VIEW.dpr, rotate: A.VIEW.rotate, zoom: A.VIEW.zoom, panX: A.VIEW.panX, panY: A.VIEW.panY };
	const fills = [];
	const ctx = {
		setTransform() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
		stroke() {}, arc() {}, fill() { fills.push(this.fillStyle); }, save() {}, clip() {}, translate() {}, rotate() {}, restore() {}, fillText() {}
	};
	sandbox.__renderCtx = ctx;
	try {
		ev("ctx = __renderCtx");
		A.VIEW.cw = 800; A.VIEW.ch = 600; A.VIEW.dpr = 1; A.VIEW.rotate = false; A.resetView();
		fresh();
		A.CFG.segMode = true;
		A.CFG.pipeShowArrows = false; A.CFG.pipeShowParticles = false;
		A.CFG.pressureView = true;
		const up = A.addNodeXY(400, 200), mid = A.addNodeXY(400, 260), down = A.addNodeXY(400, 320);
		const sUp = A.addSegDisp(up, mid, 0, 60), sDown = A.addSegDisp(mid, down, 0, 60);
		sUp.water = sUp.cap; sDown.water = sDown.cap;
		fills.length = 0;
		A.draw();
		assert.ok(fills.includes("#e0563f"), "pressure-2 pipe is red, got " + fills.join(","));
		A.CFG.pressureView = false;
		fills.length = 0;
		A.draw();
		assert.ok(fills.includes("#3f8fd8"), "full pipe shows water blue when view off");
		assert.ok(!fills.includes("#e0563f"), "no pressure red when view off");
	} finally {
		ev("ctx = null");
		A.CFG.pressureView = oldCfg.pv; A.CFG.pipeShowArrows = oldCfg.pa; A.CFG.pipeShowParticles = oldCfg.pp; A.CFG.segMode = oldCfg.seg;
		A.VIEW.cw = oldView.cw; A.VIEW.ch = oldView.ch; A.VIEW.dpr = oldView.dpr; A.VIEW.rotate = oldView.rotate;
		A.VIEW.zoom = oldView.zoom; A.VIEW.panX = oldView.panX; A.VIEW.panY = oldView.panY;
		fresh();
	}
});

test("fake_dom_boot_wires_pressure_controls", () => {
	const ids = Array.from(html.matchAll(/id="([^"]+)"/g), (m) => m[1]);
	const mkCtx = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
	const els = {};
	for (const id of ids) {
		els[id] = {
			id, value: "", checked: false, textContent: "", title: "", hidden: false, width: 0, height: 0,
			style: {}, tagName: "DIV", setAttribute() {}, getAttribute() { return null; }, blur() {}, focus() {},
			getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 800 }; },
			setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {}, removeEventListener() {},
			classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
			getContext() { return mkCtx(); }
		};
	}
	sandbox.document = { getElementById: (id) => els[id] || null, createElement: () => ({ style: {}, getContext: () => mkCtx(), addEventListener() {}, setAttribute() {}, getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; } }), addEventListener() {} };
	sandbox.innerWidth = 1280; sandbox.innerHeight = 800; sandbox.devicePixelRatio = 1;
	let rafCb = null;
	sandbox.requestAnimationFrame = (cb) => { rafCb = cb; return 1; };
	sandbox.cancelAnimationFrame = () => {};
	sandbox.addEventListener = () => {};
	try {
		ev("boot()");
		assert.ok(typeof els.chkSpawn.onchange === "function", "spawn checkbox wired");
		assert.ok(typeof els.pressureInp.oninput === "function", "threshold slider wired");
		assert.ok(typeof els.angleInp.oninput === "function", "angle slider wired");
		assert.ok(typeof els.chkPressure.onchange === "function", "pressure view wired");
		els.chkSpawn.checked = true; els.chkSpawn.onchange();
		assert.strictEqual(A.CFG.spawnEnabled, true, "spawn checkbox sets CFG");
		els.pressureInp.value = "3"; els.pressureInp.oninput();
		approx(A.CFG.pressureThreshold, 3, 1e-9, "threshold slider sets CFG");
		els.angleInp.value = "60"; els.angleInp.oninput();
		approx(A.CFG.minSpawnAngle, 60, 1e-9, "angle slider sets CFG");
		els.chkPressure.checked = true; els.chkPressure.onchange();
		assert.strictEqual(A.CFG.pressureView, true, "pressure view sets CFG");
		assert.ok(A.GR.nodes.length > 0, "scene A loaded by boot");
		for (let i = 0; i < 5; i++) rafCb();
		assert.ok(A.GR.segs.length > 0, "frames ran without throwing");
	} finally {
		delete sandbox.document;
		delete sandbox.requestAnimationFrame;
		delete sandbox.cancelAnimationFrame;
		delete sandbox.addEventListener;
		A.CFG.spawnEnabled = false;
		A.CFG.pressureThreshold = 2;
		A.CFG.minSpawnAngle = 45;
		A.CFG.pressureView = false;
		fresh();
	}
});

test("heightmap_noise_smooth_and_tileable", () => {
	const old = { on: A.CFG.heightmap, scale: A.CFG.hmScale, amp: A.CFG.hmAmp };
	const a = { h: 0, gx: 0, gy: 0 }, b = { h: 0, gx: 0, gy: 0 };
	try {
		A.CFG.heightmap = true;
		A.CFG.hmScale = 160;
		A.CFG.hmAmp = 200;
		A.hmGenerate(424242);
		A.hmSample(799.99, 300, a); A.hmSample(0.01, 300, b);
		approx(a.h, b.h, 0.001, "x seam height");
		approx(a.gx, b.gx, 0.01, "x seam slope");
		A.hmSample(400, 599.99, a); A.hmSample(400, 0.01, b);
		approx(a.h, b.h, 0.001, "y seam height");
		approx(a.gy, b.gy, 0.01, "y seam slope");
		let min = 1e9, max = -1e9, maxStep = 0, prev = null;
		for (let x = 0; x <= 800; x++) {
			A.hmSample(x, 300, a);
			min = Math.min(min, a.h); max = Math.max(max, a.h);
			if (prev !== null) maxStep = Math.max(maxStep, Math.abs(a.h - prev));
			prev = a.h;
		}
		assert.ok(max - min > 0.5, "height range=" + (max - min));
		assert.ok(maxStep < 0.05, "smooth 1px step=" + maxStep);
		A.hmBuildTile();
		const d = A.HM.tileData;
		assert.ok(d && d.length === A.HM.tileW * A.HM.tileH * 4, "tile data present");
		assert.strictEqual(d[3], 255, "tile opaque");
		const colors = new Set();
		for (let i = 0; i < d.length; i += 4 * 37) colors.add(d[i] + "," + d[i + 1] + "," + d[i + 2]);
		assert.ok(colors.size > 20, "tile has varied colors: " + colors.size);
	} finally {
		A.CFG.heightmap = old.on; A.CFG.hmScale = old.scale; A.CFG.hmAmp = old.amp;
		fresh();
	}
});

test("heightmap_octaves_stay_one_subdivision_coarse", () => {
	const old = { on: A.CFG.heightmap, scale: A.CFG.hmScale, amp: A.CFG.hmAmp };
	const a = { h: 0, gx: 0, gy: 0 };
	try {
		A.CFG.heightmap = true;
		A.CFG.hmScale = 160;
		A.CFG.hmAmp = 200;
		A.hmGenerate(424242);
		assert.strictEqual(A.HM.baseNx, 4, "base nx");
		assert.strictEqual(A.HM.baseNy, 4, "base ny");
		assert.strictEqual(A.HM.oct.length, 3, "octave count");
		const finest = A.HM.oct[A.HM.oct.length - 1];
		assert.strictEqual(finest.px, A.HM.baseNx * 4, "finest subdivision x is two doublings");
		assert.strictEqual(finest.py, A.HM.baseNy * 4, "finest subdivision y is two doublings");
		A.hmSample(799.99, 300, a);
		const h1 = a.h;
		A.hmSample(0.01, 300, a);
		approx(h1, a.h, 0.001, "coarser noise still tiles at the x seam");
		let min = 1e9, max = -1e9;
		for (const v of A.HM.grid) { min = Math.min(min, v); max = Math.max(max, v); }
		assert.ok(max - min > 0.5, "grid height range=" + (max - min));
	} finally {
		A.CFG.heightmap = old.on; A.CFG.hmScale = old.scale; A.CFG.hmAmp = old.amp;
		fresh();
	}
});

test("heightmap_drop_adds_noise_across_wrap", () => {
	const old = { on: A.CFG.heightmap, scale: A.CFG.hmScale, amp: A.CFG.hmAmp };
	const a = { h: 0, gx: 0, gy: 0 }, b = { h: 0, gx: 0, gy: 0 };
	try {
		fresh();
		A.CFG.heightmap = true;
		A.CFG.hmScale = 160;
		A.CFG.hmAmp = 200;
		A.hmGenerate(424242);
		const na = A.addNodeXY(795, 300), nb = A.addNodeXY(5, 300);
		const s = A.addSegDisp(na, nb, A.deltaWrap(nb.x - na.x, 800), A.deltaWrap(nb.y - na.y, 600));
		const tilt = A.GRAV.s * A.CFG.slopeK * (s.dx * A.GRAV.dx + s.dy * A.GRAV.dy);
		A.hmSample(na.x, na.y, a); A.hmSample(nb.x, nb.y, b);
		const noise = A.CFG.hmAmp * (a.h - b.h);
		approx(A.dropOf(s), tilt + noise, 1e-9, "drop with noise");
		assert.ok(Math.abs(noise) > 1e-6, "noise contributes");
		A.CFG.heightmap = false;
		approx(A.dropOf(s), tilt, 1e-9, "flat drop");
		A.CFG.heightmap = true;
		const e = A.elevAt(400, 300);
		A.hmSample(400, 300, a);
		approx(e, -A.GRAV.s * A.CFG.slopeK * (400 * A.GRAV.dx + 0 * A.GRAV.dy) + A.CFG.hmAmp * a.h, 1e-9, "elevAt");
	} finally {
		A.CFG.heightmap = old.on; A.CFG.hmScale = old.scale; A.CFG.hmAmp = old.amp;
		fresh();
	}
});

test("heightmap_spawn_follows_total_gradient", () => {
	const old = { on: A.CFG.heightmap, scale: A.CFG.hmScale, amp: A.CFG.hmAmp };
	try {
		fresh();
		A.CFG.heightmap = true;
		A.CFG.hmScale = 160;
		A.CFG.hmAmp = 260;
		A.setGravity(180, 0.2);
		A.hmGenerate(424242);
		let spot = null;
		for (let y = 20; y < 580; y += 20) {
			for (let x = 20; x < 780; x += 20) {
				A.elevGrad(x, y, A.ELEV_GRAD);
				const mag = A.ELEV_GRAD.mag;
				if (mag < 1) continue;
				const ux = -A.ELEV_GRAD.gx / mag, uy = -A.ELEV_GRAD.gy / mag;
				const dot = Math.max(-1, Math.min(1, ux * A.GRAV.dx + uy * A.GRAV.dy));
				const deg = Math.acos(dot) * 180 / Math.PI;
				if (deg > 90 && (!spot || mag > spot.mag)) spot = { x, y, ux, uy, mag };
			}
		}
		assert.ok(spot, "found slope opposed to planar tilt");
		const d = A.addNodeXY(spot.x, spot.y);
		const u = A.addNodeXY(A.wrapCoord(spot.x - spot.ux * 30, 800), A.wrapCoord(spot.y - spot.uy * 30, 600));
		A.addSegDisp(u, d, A.deltaWrap(d.x - u.x, 800), A.deltaWrap(d.y - u.y, 600));
		u.water = u.cap; d.water = d.cap;
		A.simResetTotals();
		const seg = A.spawnDrainFrom(d);
		assert.ok(seg, "spawn created");
		const sx = seg.na === d ? seg.dx : -seg.dx, sy = seg.na === d ? seg.dy : -seg.dy;
		const len = Math.hypot(sx, sy);
		approx((sx * spot.ux + sy * spot.uy) / len, 1, 0.02, "aligns with total gradient");
		const tiltDot = (sx * A.GRAV.dx + sy * A.GRAV.dy) / len;
		assert.ok(tiltDot < -0.5, "heads against planar tilt: " + tiltDot);
		approx(err(), 0, 1e-9, "conservation");
	} finally {
		A.CFG.heightmap = old.on; A.CFG.hmScale = old.scale; A.CFG.hmAmp = old.amp;
		fresh();
	}
});

test("heightmap_basin_prevents_spawn_and_tilt_dominated_flow", () => {
	try {
		A.loadScene("F");
		assert.strictEqual(A.CFG.heightmap, true, "Test F enables heightmap");
		const basin = A.GR.nodes.find((n) => A.pressureOf(n) >= 2 && A.elevGrad(n.x, n.y, A.ELEV_GRAD).mag < 0.02);
		assert.ok(basin, "deep local minimum has pressure 2 and no gradient");
		const initialIds = new Set(A.GR.segs.map((s) => s.id));
		for (let i = 0; i < 120; i++) A.simStep();
		assert.strictEqual(A.GR.segs.filter((s) => s.na === basin || s.nb === basin).length, 1, "no spawn from basin");
		const spawned = A.GR.segs.filter((s) => !initialIds.has(s.id));
		assert.ok(spawned.length > 0, "slope pair spawned");
		const againstTilt = spawned.some((s) => s.dx * A.GRAV.dx + s.dy * A.GRAV.dy < -10);
		assert.ok(againstTilt, "spawn followed total gradient against planar tilt");
		approx(err(), 0, 1e-6, "conservation F");
		A.loadScene("G");
		assert.strictEqual(A.CFG.heightmap, true, "Test G enables heightmap");
		assert.ok(A.CFG.hmAmp < 50 && A.GRAV.s === 1, "tilt dominated");
		for (let i = 0; i < 200; i++) A.simStep();
		assert.ok(A.GR.segs.length >= 8, "monotone chain grew: " + A.GR.segs.length);
		for (let i = 0; i < A.GR.segs.length; i++) assert.ok(A.dropOf(A.GR.segs[i]) > 0, "positive drop");
		const dxs = A.GR.segs.map((s) => s.dx);
		assert.ok(Math.max(...dxs) - Math.min(...dxs) > 2, "channel bends with heightmap");
		approx(err(), 0, 1e-6, "conservation G");
	} finally {
		fresh();
	}
});

test("fake_dom_boot_wires_heightmap_controls_and_background", () => {
	const ids = Array.from(html.matchAll(/id="([^"]+)"/g), (m) => m[1]);
	const images = [];
	const mkCtx = () => new Proxy({
		createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
		putImageData() {},
		drawImage: (img) => { images.push(img); }
	}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
	const els = {};
	for (const id of ids) {
		els[id] = {
			id, value: "", checked: false, textContent: "", title: "", hidden: false, width: 0, height: 0,
			style: {}, tagName: "DIV", setAttribute() {}, getAttribute() { return null; }, blur() {}, focus() {},
			getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 800 }; },
			setPointerCapture() {}, releasePointerCapture() {}, addEventListener() {}, removeEventListener() {},
			classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
			getContext() { return mkCtx(); }
		};
	}
	sandbox.document = { getElementById: (id) => els[id] || null, createElement: () => ({ style: {}, getContext: () => mkCtx(), addEventListener() {}, setAttribute() {}, getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; } }), addEventListener() {} };
	sandbox.innerWidth = 1280; sandbox.innerHeight = 800; sandbox.devicePixelRatio = 1;
	let rafCb = null;
	sandbox.requestAnimationFrame = (cb) => { rafCb = cb; return 1; };
	sandbox.cancelAnimationFrame = () => {};
	sandbox.addEventListener = () => {};
	const old = { scale: A.CFG.hmScale, amp: A.CFG.hmAmp, seed: A.HM.seed, tile: A.HM.tile };
	try {
		A.CFG.heightmap = false;
		ev("boot()");
		assert.ok(typeof els.chkHeightmap.onchange === "function", "heightmap checkbox wired");
		assert.ok(typeof els.hmScaleInp.onchange === "function", "scale slider wired");
		assert.ok(typeof els.hmAmpInp.oninput === "function", "amplitude slider wired");
		images.length = 0;
		for (let i = 0; i < 3; i++) rafCb();
		assert.strictEqual(images.length, 0, "no background tile when disabled");
		els.chkHeightmap.checked = true; els.chkHeightmap.onchange();
		assert.strictEqual(A.CFG.heightmap, true, "checkbox enables heightmap");
		assert.ok(A.HM.tile && A.HM.imageData, "tile generated");
		images.length = 0;
		rafCb();
		assert.ok(images.includes(A.HM.tile), "tile drawn tiled in background");
		els.hmScaleInp.value = "240"; els.hmScaleInp.oninput(); els.hmScaleInp.onchange();
		approx(A.CFG.hmScale, 240, 1e-9, "scale slider sets CFG");
		assert.strictEqual(A.HM.baseNx, 4, "power-of-two lattice rebuilt");
		els.hmAmpInp.value = "300"; els.hmAmpInp.oninput(); els.hmAmpInp.onchange();
		approx(A.CFG.hmAmp, 300, 1e-9, "amplitude slider sets CFG");
		rafCb();
		assert.ok(images.includes(A.HM.tile), "regenerated tile drawn");
		const data = A.serializeGraph();
		assert.ok(data.hm && data.hm.on && data.hm.amp === 300, "heightmap serialized");
		els.chkHeightmap.checked = false; els.chkHeightmap.onchange();
		assert.strictEqual(A.CFG.heightmap, false, "checkbox disables heightmap");
	} finally {
		delete sandbox.document;
		delete sandbox.requestAnimationFrame;
		delete sandbox.cancelAnimationFrame;
		delete sandbox.addEventListener;
		A.CFG.heightmap = false; A.CFG.hmScale = old.scale; A.CFG.hmAmp = old.amp;
		A.HM.seed = old.seed; A.HM.tile = old.tile; A.HM.tileCtx = null; A.HM.imageData = null;
		fresh();
	}
});

console.log("pass=" + passed + " fail=" + failed + " scripts=" + srcs.length);
if (failed) process.exit(1);
