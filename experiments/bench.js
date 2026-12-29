// owns: node-vs-segment solver timing
// edit for: benchmark graph shapes and step count
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const srcs = Array.from(html.matchAll(/<script src="([^"]+)"/g), (m) => m[1]);
const sandbox = { console };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const src of srcs) vm.runInContext(fs.readFileSync(path.join(root, src), "utf8"), sandbox, { filename: src });
const A = vm.runInContext("({CFG,GR,clearGraph,addNodeXY,addSegDisp,setGravity,simResetTotals,simStep,switchSegMode})", sandbox);

function mesh(cols, rows) {
	A.clearGraph();
	A.CFG.segMode = false;
	A.setGravity(180, 1);
	const g = [];
	for (let y = 0; y < rows; y++) {
		g.push([]);
		for (let x = 0; x < cols; x++) g[y].push(A.addNodeXY(40 + x * 30, 40 + y * 30, 6));
	}
	for (let y = 0; y < rows; y++) {
		for (let x = 0; x < cols; x++) {
			if (x < cols - 1) A.addSegDisp(g[y][x], g[y][x + 1], 30, 0);
			if (y < rows - 1) A.addSegDisp(g[y][x], g[y + 1][x], 0, 30);
		}
	}
	for (let x = 0; x < cols; x++) A.addSegDisp(g[0][x], g[rows - 1][x], 0, -30 * (rows - 1));
	for (let y = 0; y < rows; y++) A.addSegDisp(g[y][0], g[y][cols - 1], 30 * (cols - 1), 0);
	for (const n of A.GR.nodes) n.water = n.cap * 0.4;
	A.simResetTotals();
}

function measure(steps) {
	for (let i = 0; i < 20; i++) A.simStep();
	const t0 = process.hrtime.bigint();
	for (let i = 0; i < steps; i++) A.simStep();
	const t1 = process.hrtime.bigint();
	return Number(t1 - t0) / 1e6 / steps;
}

const steps = Math.max(1, Number(process.argv[2]) || 200);
for (const [cols, rows] of [[5, 4], [20, 15], [40, 30]]) {
	mesh(cols, rows);
	const nodeMs = measure(steps);
	console.log("grid=" + cols + "x" + rows + " solver=node nodes=" + A.GR.nodes.length + " segments=" + A.GR.segs.length + " steps=" + steps + " step_ms=" + nodeMs.toFixed(6));
	mesh(cols, rows);
	A.switchSegMode(true);
	const segmentMs = measure(steps);
	console.log("grid=" + cols + "x" + rows + " solver=segment nodes=" + A.GR.nodes.length + " segments=" + A.GR.segs.length + " steps=" + steps + " step_ms=" + segmentMs.toFixed(6));
	console.log("grid=" + cols + "x" + rows + " metric=segment_over_node ratio=" + (segmentMs / nodeMs).toFixed(2));
}
