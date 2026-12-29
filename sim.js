// owns: fixed-step hydraulic phases, injection, conservation counters
// edit for: physics
const SIM = { paused: false, speed: 1, acc: 0, steps: 0, initial: 0, injected: 0, removed: 0, maxTotal: 0, negViol: 0, capViol: 0, rain: false, rainAcc: 0 };
const TOT = { total: 0, err: 0 };
function totalWater() {
	let t = 0;
	for (let i = 0; i < GR.nodes.length; i++) t += GR.nodes[i].water;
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
	if (!GR.nodes.length) return 0;
	return injectTo(GR.nodes[(Math.random() * GR.nodes.length) | 0], amt);
}
function drainNode(node) {
	if (!node || !(node.water > 0)) return 0;
	const amt = node.water;
	node.water = 0;
	SIM.removed += amt;
	return amt;
}
function simStep() {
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
if (typeof module !== "undefined") module.exports = { SIM, TOT, totalWater, fillTotals, simResetTotals, injectTo, injectRandom, drainNode, simStep, simAdvance };
