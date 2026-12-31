// owns: fixed-step hydraulic phases, injection, conservation counters
// edit for: physics
const SIM = { paused: false, speed: 1, acc: 0, steps: 0, initial: 0, injected: 0, removed: 0, maxTotal: 0, negViol: 0, capViol: 0, rain: false, rainAcc: 0 };
const TOT = { total: 0, err: 0 };
function totalWater() {
	let t = 0;
	for (let i = 0; i < GR.nodes.length; i++) t += GR.nodes[i].water;
	for (let i = 0; i < GR.segs.length; i++) t += GR.segs[i].water;
	return t;
}
function fillTotals(out) {
	out.total = totalWater();
	out.err = out.total - SIM.initial - SIM.injected + SIM.removed;
	return out;
}
function simResetTotals() {
	SIM.injected = 0;
	SIM.removed = 0;
	SIM.steps = 0;
	SIM.acc = 0;
	SIM.negViol = 0;
	SIM.capViol = 0;
	SIM.rainAcc = 0;
	SIM.initial = totalWater();
	SIM.maxTotal = SIM.initial;
}
function injectTo(node, amt) {
	if (!node || !(amt > 0)) return 0;
	const free = node.cap - node.water;
	const actual = amt < free ? amt : free;
	if (!(actual > 0)) return 0;
	node.water += actual;
	SIM.injected += actual;
	return actual;
}
function injectRandom(amt) {
	const units = CFG.segMode ? GR.segs : GR.nodes;
	if (!units.length) return 0;
	return injectTo(units[(Math.random() * units.length) | 0], amt);
}
function drainNode(node) {
	if (!node || !(node.water > 0)) return 0;
	const amt = node.water;
	node.water = 0;
	SIM.removed += amt;
	return amt;
}
function simStep() {
	if (CFG.segMode) simStepSeg();
	else simStepNode();
	simSpawnStep();
}
function simStepNode() {
	const dt = CFG.dt;
	for (let i = 0; i < GR.nodes.length; i++) {
		const n = GR.nodes[i];
		n.outTot = 0;
		n.inTot = 0;
		n.outScale = 1;
		n.inScale = 1;
		n.nextWater = n.water;
	}
	// head is computed from the old state only: elevation drop plus depth difference
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		s.drop = dropOf(s);
		s.pot = s.drop + s.na.water / s.na.area - s.nb.water / s.nb.area;
		s.propRate = s.pot / s.res;
		s.propVol = s.propRate * dt;
	}
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s.propVol > 0) s.na.outTot += s.propVol;
		else if (s.propVol < 0) s.nb.outTot -= s.propVol;
	}
	for (let i = 0; i < GR.nodes.length; i++) {
		const n = GR.nodes[i];
		if (n.outTot > n.water && n.outTot > 0) n.outScale = n.water / n.outTot;
	}
	// capacity freed this step is not reused: incoming is limited against pre-step water
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		let v = s.propVol;
		if (v > 0) {
			v *= s.na.outScale;
			s.nb.inTot += v;
		} else if (v < 0) {
			v *= s.nb.outScale;
			s.na.inTot -= v;
		}
		s.accVol = v;
	}
	for (let i = 0; i < GR.nodes.length; i++) {
		const n = GR.nodes[i];
		const avail = n.cap - n.water;
		if (n.inTot > avail && n.inTot > 0) n.inScale = avail > 0 ? avail / n.inTot : 0;
	}
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s.propVol > 0) s.accVol *= s.nb.inScale;
		else if (s.propVol < 0) s.accVol *= s.na.inScale;
		if (s.accVol === 0) s.accVol = 0;
		s.actRate = s.accVol / dt;
		s.na.nextWater -= s.accVol;
		s.nb.nextWater += s.accVol;
	}
	let total = 0;
	for (let i = 0; i < GR.nodes.length; i++) {
		const n = GR.nodes[i];
		let w = n.nextWater;
		if (w < 0) {
			if (w >= -1e-9) w = 0;
			else SIM.negViol++;
		} else if (w > n.cap) {
			if (w <= n.cap + 1e-9) w = n.cap;
			else SIM.capViol++;
		}
		n.water = w;
		total += w;
	}
	SIM.steps++;
	if (total > SIM.maxTotal) SIM.maxTotal = total;
}
let _adjStart = new Int32Array(0), _adjFill = new Int32Array(0), _adjList = new Int32Array(0);
// flat incidence lists, rebuilt each step into grown-on-demand buffers: O(V+E), no per-step allocation
function buildAdjacency() {
	const nN = GR.nodes.length, nS = GR.segs.length;
	if (_adjStart.length < nN + 1) {
		_adjStart = new Int32Array(2 * nN + 2);
		_adjFill = new Int32Array(2 * nN + 2);
	}
	if (_adjList.length < 2 * nS) _adjList = new Int32Array(4 * nS + 2);
	for (let i = 0; i <= nN; i++) _adjStart[i] = 0;
	for (let i = 0; i < nN; i++) GR.nodes[i].idx = i;
	for (let i = 0; i < nS; i++) {
		const s = GR.segs[i];
		_adjStart[s.na.idx + 1]++;
		_adjStart[s.nb.idx + 1]++;
	}
	for (let i = 0; i < nN; i++) _adjStart[i + 1] += _adjStart[i];
	for (let i = 0; i < nN; i++) _adjFill[i] = _adjStart[i];
	for (let i = 0; i < nS; i++) {
		const s = GR.segs[i];
		_adjList[_adjFill[s.na.idx]++] = i;
		_adjList[_adjFill[s.nb.idx]++] = i;
	}
}
// signed flow from segment i to segment j through their shared node; k is the node degree
function pairFlow(i, j, node, k) {
	const a = GR.segs[i], b = GR.segs[j];
	const ha = a.na === node ? a.headA : a.headB;
	const hb = b.na === node ? b.headA : b.headB;
	const c = 1 / ((a.res / a.w + b.res / b.w) * (k - 1));
	return c * (ha - hb) * CFG.dt;
}
function setEndQ(seg, node, q) {
	if (seg.na === node) seg.qA += q;
	else seg.qB += q;
}
// the first pass sums each segment's gross outflow and inflow; the second applies the limited transfers
function proposeFlows(pass) {
	const dt = CFG.dt;
	for (let v = 0; v < GR.nodes.length; v++) {
		const start = _adjStart[v], end = _adjStart[v + 1], k = end - start;
		if (k < 2) continue;
		const node = GR.nodes[v];
		for (let a = start; a < end; a++) {
			for (let b = a + 1; b < end; b++) {
				const ia = _adjList[a], ib = _adjList[b];
				const p = pairFlow(ia, ib, node, k);
				if (p === 0) continue;
				let src = GR.segs[ia], dst = GR.segs[ib], amt = p;
				if (p < 0) { src = GR.segs[ib]; dst = GR.segs[ia]; amt = -p; }
				if (pass === 0) {
					src.outTot += amt;
					dst.inTot += amt;
					continue;
				}
				amt *= src.outScale * dst.inScale;
				if (!(amt > 0)) continue;
				src.dW -= amt;
				dst.dW += amt;
				setEndQ(src, node, -amt / dt);
				setEndQ(dst, node, amt / dt);
			}
		}
	}
}
function simStepSeg() {
	const segs = GR.segs;
	buildAdjacency();
	for (let i = 0; i < segs.length; i++) {
		const s = segs[i];
		if (s.water > s.cap) { SIM.removed += s.water - s.cap; s.water = s.cap; }
		if (s.water < 0) s.water = 0;
		segSolveH(s);
		s.outTot = 0; s.inTot = 0; s.dW = 0; s.qA = 0; s.qB = 0;
	}
	proposeFlows(0);
	for (let i = 0; i < segs.length; i++) {
		const s = segs[i];
		const room = s.cap - s.water;
		s.outScale = s.outTot > s.water && s.outTot > 0 ? s.water / s.outTot : 1;
		s.inScale = s.inTot > room && s.inTot > 0 ? Math.max(0, room) / s.inTot : 1;
	}
	proposeFlows(1);
	let total = 0;
	for (let i = 0; i < segs.length; i++) {
		const s = segs[i];
		let w = s.water + s.dW;
		if (w < 0) {
			if (w >= -1e-9) w = 0;
			else SIM.negViol++;
		} else if (w > s.cap) {
			if (w <= s.cap + 1e-9) w = s.cap;
			else SIM.capViol++;
		}
		s.water = w;
		s.actRate = (s.qA - s.qB) * 0.5;
		total += w;
	}
	for (let i = 0; i < GR.nodes.length; i++) total += GR.nodes[i].water;
	SIM.steps++;
	if (total > SIM.maxTotal) SIM.maxTotal = total;
}
function spreadNodeToSegs(node) {
	const W = node.water;
	node.water = 0;
	if (!(W > 0)) return 0;
	let free = 0;
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s.na === node || s.nb === node) free += Math.max(0, s.cap - s.water);
	}
	if (!(free > 0)) return W;
	const give = W < free ? W : free;
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s.na === node || s.nb === node) s.water += give * Math.max(0, s.cap - s.water) / free;
	}
	return W - give;
}
function spreadSegToNodes(seg) {
	const W = seg.water;
	seg.water = 0;
	if (!(W > 0)) return 0;
	const fa = Math.max(0, seg.na.cap - seg.na.water);
	const fb = seg.nb === seg.na ? 0 : Math.max(0, seg.nb.cap - seg.nb.water);
	const free = fa + fb;
	if (!(free > 0)) return W;
	const give = W < free ? W : free;
	seg.na.water += give * fa / free;
	seg.nb.water += give * fb / free;
	return W - give;
}
// conversion keeps water where it can be stored; the returned remainder had no room and is removed
function switchSegMode(on) {
	const want = !!on;
	if (want === CFG.segMode) return 0;
	let rem = 0;
	if (want) {
		for (let i = 0; i < GR.nodes.length; i++) rem += spreadNodeToSegs(GR.nodes[i]);
	} else {
		for (let i = 0; i < GR.segs.length; i++) rem += spreadSegToNodes(GR.segs[i]);
	}
	CFG.segMode = want;
	refreshDrawRadii();
	simResetTotals();
	return rem;
}
// pressure is the unit's own fill plus the fullest upstream storage unit stacked above it:
// a full node fed by a full upstream node (or a full pipe fed by a full upstream pipe) reads 2.
function unitFill(u) {
	return u.cap > 0 ? u.water / u.cap : 0;
}
// signed virtual elevation change from node to the other end of seg (<0 = other end is higher)
function elevOut(seg, node) {
	return seg.na === node ? dropOf(seg) : -dropOf(seg);
}
// node mode: fullest upstream node reached via an above (downhill-feeding) incident segment
function maxUpstreamNodeFill(node) {
	let m = 0;
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s.na !== node && s.nb !== node) continue;
		if (elevOut(s, node) >= 0) continue;
		const other = s.na === node ? s.nb : s.na;
		const f = unitFill(other);
		if (f > m) m = f;
	}
	return m;
}
// pipe mode: fullest upstream segment feeding the uphill end of seg
function maxUpstreamSegFill(seg) {
	const up = dropOf(seg) >= 0 ? seg.na : seg.nb;
	let m = 0;
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s === seg || (s.na !== up && s.nb !== up)) continue;
		if (elevOut(s, up) >= 0) continue;
		const f = unitFill(s);
		if (f > m) m = f;
	}
	return m;
}
function pressureOf(unit) {
	const p = unitFill(unit) + (CFG.segMode ? maxUpstreamSegFill(unit) : maxUpstreamNodeFill(unit));
	return p;
}
// node mode: a downhill segment leading to a node with spare capacity
function canDrainNode(node) {
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s.na !== node && s.nb !== node) continue;
		if (elevOut(s, node) <= 0) continue;
		const other = s.na === node ? s.nb : s.na;
		if (unitFill(other) < 1) return true;
	}
	return false;
}
// pipe mode: a downhill segment at the downhill end with spare capacity
function canDrainSeg(seg) {
	const down = dropOf(seg) >= 0 ? seg.nb : seg.na;
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s === seg || (s.na !== down && s.nb !== down)) continue;
		if (elevOut(s, down) <= 0) continue;
		if (unitFill(s) < 1) return true;
	}
	return false;
}
function canDrain(unit) {
	return CFG.segMode ? canDrainSeg(unit) : canDrainNode(unit);
}
let _spawnSeen = new Uint8Array(0);
// relieve the single most-pressured trapped unit, at most one spawn per step; a unit
// blocked by geometry (angle/leftover) yields to the next most-pressured candidate
function simSpawnStep() {
	if (!CFG.spawnEnabled || (!CFG.heightmap && GRAV.s <= 0)) return;
	const units = CFG.segMode ? GR.segs : GR.nodes;
	const n = units.length;
	if (_spawnSeen.length < n) _spawnSeen = new Uint8Array(2 * n + 2);
	for (let i = 0; i < n; i++) _spawnSeen[i] = 0;
	for (let attempt = 0; attempt < n; attempt++) {
		let best = null, bestP = -1, bestIdx = -1;
		for (let i = 0; i < n; i++) {
			if (_spawnSeen[i]) continue;
			const u = units[i];
			if (canDrain(u)) continue;
			const p = pressureOf(u);
			if (p < CFG.pressureThreshold) continue;
			if (p > bestP) { bestP = p; best = u; bestIdx = i; }
		}
		if (!best) return;
		_spawnSeen[bestIdx] = 1;
		if (spawnDrainFrom(best)) return;
	}
}
function simAdvance(realDt) {
	if (SIM.paused || !(realDt > 0)) return 0;
	if (SIM.rain) {
		SIM.rainAcc += realDt;
		while (SIM.rainAcc >= CFG.rainEvery) {
			SIM.rainAcc -= CFG.rainEvery;
			injectRandom(CFG.rainAmt);
		}
	}
	SIM.acc += realDt * SIM.speed;
	const cap = CFG.maxSteps * CFG.dt;
	if (SIM.acc > cap) SIM.acc = cap;
	let ran = 0;
	while (SIM.acc >= CFG.dt) {
		simStep();
		SIM.acc -= CFG.dt;
		ran++;
		if (ran >= CFG.maxSteps) break;
	}
	return ran;
}
if (typeof module !== "undefined") module.exports = { SIM, TOT, totalWater, fillTotals, simResetTotals, injectTo, injectRandom, drainNode, simStep, simStepNode, simStepSeg, switchSegMode, buildAdjacency, proposeFlows, simAdvance, unitFill, elevOut, pressureOf, canDrain, simSpawnStep };
