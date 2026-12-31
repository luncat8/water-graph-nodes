// owns: DOM controls, gravity widget, tooltips, diagnostics
// edit for: panel text/bindings
let elPause = null, elReset = null, elSpeed = null, elScene = null;
let elSlope = null, elRes = null, elSpacing = null;
let elInjAmt = null, elInjMin = null, elInjMax = null, elChkRange = null, elInject = null, elInjMsg = null;
let elGrav = null, elGravCtx = null, elGravVal = null;
let elChkRotate = null, elChkAdaptive = null, elChkDiag = null, elDiag = null, elTip = null, elChkRain = null;
let elFill = null, elEmpty = null, elSave = null, elLoad = null, elModeNodes = null, elModePipes = null, elModeMsg = null, elChkFreeSurface = null;
let elChkArrows = null, elChkParticles = null;
let elChkSpawn = null, elChkPressure = null, elPressure = null, elPressureVal = null, elAngle = null, elAngleVal = null;
let elChkHeightmap = null, elHmScale = null, elHmScaleVal = null, elHmAmp = null, elHmAmpVal = null;
function fmt(v, d) {
	return v.toFixed(d === undefined ? 1 : d);
}
function uiSyncPause() {
	if (elPause) elPause.textContent = SIM.paused ? "Resume" : "Pause";
}
function drawGravity() {
	if (!elGravCtx) return;
	const g = elGravCtx;
	g.clearRect(0, 0, 140, 140);
	g.strokeStyle = "#5b7ca8";
	g.lineWidth = 1.5;
	g.beginPath(); g.arc(70, 70, 62, 0, 6.2832); g.stroke();
	g.strokeStyle = "rgba(255,255,255,0.18)";
	g.beginPath(); g.arc(70, 70, CFG.controlDead * 62 / CFG.controlMax, 0, 6.2832); g.stroke();
	g.beginPath(); g.moveTo(70, 8); g.lineTo(70, 132); g.moveTo(8, 70); g.lineTo(132, 70); g.stroke();
	g.fillStyle = "#9fb6d9";
	g.font = "10px system-ui, sans-serif";
	g.textAlign = "center";
	g.fillText("0°", 70, 18);
	g.fillText("180°", 70, 130);
	g.fillText("90°", 124, 73);
	g.fillText("270°", 16, 73);
	const deadR = CFG.controlDead * 62 / CFG.controlMax;
	const dist = GRAV.s > 0 ? deadR + GRAV.s * (62 - deadR) : 0;
	const kx = 70 + GRAV.dx * dist, ky = 70 + GRAV.dy * dist;
	g.beginPath();
	g.arc(kx, ky, 6, 0, 6.2832);
	g.fillStyle = "#ffd75c";
	g.fill();
	g.strokeStyle = "#0b1220";
	g.stroke();
	if (elGravVal) elGravVal.textContent = GRAV.s <= 0 ? "flat" : Math.round(GRAV.thetaDeg) + "° · " + Math.round(GRAV.s * 100) + "%";
}
function uiSyncGravity() {
	if (typeof document === "undefined") return;
	drawGravity();
}
function uiSyncMode() {
	if (elModeNodes) {
		elModeNodes.setAttribute("aria-pressed", CFG.segMode ? "false" : "true");
		elModeNodes.classList.toggle("on", !CFG.segMode);
	}
	if (elModePipes) {
		elModePipes.setAttribute("aria-pressed", CFG.segMode ? "true" : "false");
		elModePipes.classList.toggle("on", CFG.segMode);
	}
	if (elModeMsg) elModeMsg.textContent = CFG.segMode ? "Water in pipes" : "Water in nodes";
	if (elFill) {
		elFill.textContent = CFG.segMode ? "Fill pipe" : "Fill node";
		elFill.title = CFG.segMode ? "Fill selected pipe to capacity" : "Fill selected node to capacity";
	}
	if (elEmpty) {
		elEmpty.textContent = CFG.segMode ? "Empty pipe" : "Empty node";
		elEmpty.title = CFG.segMode ? "Empty selected pipe" : "Empty selected node";
	}
	if (elChkFreeSurface) elChkFreeSurface.checked = CFG.showFreeSurface;
	if (elChkArrows) elChkArrows.checked = flowArrowsOn();
	if (elChkParticles) elChkParticles.checked = flowParticlesOn();
}
function uiSyncPressure() {
	if (elChkSpawn) elChkSpawn.checked = CFG.spawnEnabled;
	if (elChkPressure) elChkPressure.checked = CFG.pressureView;
	if (elPressure) {
		elPressure.value = CFG.pressureThreshold;
		if (elPressureVal) elPressureVal.textContent = fmt(CFG.pressureThreshold);
	}
	if (elAngle) {
		elAngle.value = CFG.minSpawnAngle;
		if (elAngleVal) elAngleVal.textContent = Math.round(CFG.minSpawnAngle) + "°";
	}
}
function uiSyncHeightmap() {
	if (elChkHeightmap) elChkHeightmap.checked = CFG.heightmap;
	if (elHmScale) {
		elHmScale.value = CFG.hmScale;
		if (elHmScaleVal) elHmScaleVal.textContent = Math.round(CFG.hmScale);
	}
	if (elHmAmp) {
		elHmAmp.value = CFG.hmAmp;
		if (elHmAmpVal) elHmAmpVal.textContent = Math.round(CFG.hmAmp);
	}
}
function selectedUnit() {
	if (CFG.segMode) return typeof SEL !== "undefined" && SEL.seg && GR.segById.has(SEL.seg.id) ? SEL.seg : null;
	return typeof SEL !== "undefined" && SEL.node && GR.nodeById.has(SEL.node.id) ? SEL.node : null;
}
function unitName() {
	return CFG.segMode ? "segment" : "node";
}
// node pressure: its own fill in node mode, the fullest incident pipe in pipe mode
function nodePressure(n) {
	if (!CFG.segMode) return pressureOf(n);
	let m = 0;
	for (let i = 0; i < GR.segs.length; i++) {
		const s = GR.segs[i];
		if (s.na === n || s.nb === n) {
			const p = pressureOf(s);
			if (p > m) m = p;
		}
	}
	return m;
}
function nodeTipText(node, copyX, copyY) {
	const depth = node.water / node.area;
	const elev = elevAt(copyX, copyY);
	const st = nodeStorage(node);
	return "node #" + node.id +
		"\nvolume=" + fmt(st.water, 0) + " capacity=" + fmt(st.cap, 0) +
		"\nfill=" + fmt(st.cap > 0 ? st.water / st.cap * 100 : 0, 1) + "% area=" + fmt(node.area, 1) +
		"\ndepth=" + fmt(depth) + " terrain=" + fmt(elev) +
		"\nsurface=" + fmt(elev + depth) + " pressure=" + fmt(nodePressure(node));
}
function segTipText(seg) {
	const drop = dropOf(seg);
	const pot = drop + seg.na.water / seg.na.area - seg.nb.water / seg.nb.area;
	const dir = seg.actRate > 1e-7 ? "A->B" : seg.actRate < -1e-7 ? "B->A" : "none";
	return "segment #" + seg.id + " " + seg.na.id + "->" + seg.nb.id + " " + dir +
		"\nlength=" + fmt(seg.len) + " resistance=" + seg.res.toExponential(2) +
		"\ndrop=" + fmt(drop) + " depthDiff=" + fmt(seg.na.water / seg.na.area - seg.nb.water / seg.nb.area) + " potential=" + fmt(pot) +
		"\nproposed=" + fmt(pot / seg.res, 0) + "/s actual=" + fmt(seg.actRate, 0) + "/s" + (CFG.segMode ? pipeTipLines(seg) : "") +
		"\npressure=" + fmt(pressureOf(seg));
}
function pipeTipLines(seg) {
	return "\nwidth=" + fmt(seg.w) + " volume=" + fmt(seg.water, 0) + " capacity=" + fmt(seg.cap, 0) +
		"\nfill=" + fmt(seg.cap > 0 ? seg.water / seg.cap * 100 : 0, 1) + "% level=" + fmt(seg.len > 0 ? seg.water / (seg.w * seg.len) : 0) +
		"\nheadA=" + fmt(seg.headA) + " headB=" + fmt(seg.headB) + " qA=" + fmt(seg.qA, 0) + " qB=" + fmt(seg.qB, 0);
}
function uiHideTip() {
	if (elTip) elTip.hidden = true;
}
function uiHoverTip(clientX, clientY) {
	if (!elTip) return;
	let text = null;
	if (HOV.node) text = nodeTipText(HOV.node, HOV.nx, HOV.ny);
	else if (HOV.seg) text = segTipText(HOV.seg);
	if (!text) {
		elTip.hidden = true;
		return;
	}
	elTip.textContent = text;
	elTip.hidden = false;
	let lx = clientX + 14, ly = clientY + 14;
	if (lx + 250 > window.innerWidth) lx = clientX - 260;
	if (ly + 110 > window.innerHeight) ly = clientY - 120;
	elTip.style.left = lx + "px";
	elTip.style.top = ly + "px";
}
function refreshDiag() {
	if (!elDiag) return;
	fillTotals(TOT);
	const lines = [
		"water=" + fmt(TOT.total, 1) + " initial=" + fmt(SIM.initial, 1),
		"injected=" + fmt(SIM.injected, 1) + " removed=" + fmt(SIM.removed, 1),
		"nodes=" + GR.nodes.length + " segments=" + GR.segs.length,
		"steps=" + SIM.steps + " maxWater=" + fmt(SIM.maxTotal, 1),
		"conservationErr=" + TOT.err.toExponential(2),
		"violations cap=" + SIM.capViol + " neg=" + SIM.negViol
	];
	lines.push("mode=" + (CFG.segMode ? "pipes" : "nodes"));
	lines.push("zoom=" + Math.round(VIEW.zoom * 100) + "% arrows=" + (flowArrowsOn() ? 1 : 0) + " particles=" + (flowParticlesOn() ? 1 : 0));
	if (typeof SEL !== "undefined" && SEL.node && GR.nodeById.has(SEL.node.id)) {
		const st = nodeStorage(SEL.node);
		lines.push("selected node #" + SEL.node.id + " fill=" + fmt(st.cap > 0 ? st.water / st.cap * 100 : 0, 1) + "% " + fmt(st.water, 0) + "/" + fmt(st.cap, 0));
	} else if (typeof SEL !== "undefined" && SEL.seg && GR.segById.has(SEL.seg.id)) {
		lines.push("selected segment #" + SEL.seg.id + " actual=" + fmt(SEL.seg.actRate, 0) + "/s");
	}
	elDiag.textContent = lines.join("\n");
}
function initUi() {
	if (typeof document === "undefined") return;
	elPause = $("btnPause");
	elReset = $("btnReset");
	elSpeed = $("speedSel");
	elScene = $("sceneSel");
	elSlope = $("slopeInp");
	elRes = $("resInp");
	elSpacing = $("spacingInp");
	elInjAmt = $("injAmt");
	elInjMin = $("injMin");
	elInjMax = $("injMax");
	elChkRange = $("chkRange");
	elInjMsg = $("injMsg");
	elInject = $("btnInject");
	elGrav = $("grav");
	elGravCtx = elGrav.getContext("2d");
	elGravVal = $("gravVal");
	elChkRotate = $("chkRotate");
	elChkAdaptive = $("chkAdaptive");
	elChkDiag = $("chkDiag");
	elDiag = $("diag");
	elTip = $("tip");
	elFill = $("btnFill");
	elEmpty = $("btnEmpty");
	elSave = $("btnSave");
	elLoad = $("btnLoad");
	elChkRain = $("chkRain");
	elModeNodes = $("btnModeNodes");
	elModePipes = $("btnModePipes");
	elModeMsg = $("modeMsg");
	elChkFreeSurface = $("chkFreeSurface");
	elChkFreeSurface.checked = CFG.showFreeSurface;
	elChkArrows = $("chkArrows");
	elChkParticles = $("chkParticles");
	elChkSpawn = $("chkSpawn");
	elChkPressure = $("chkPressure");
	elPressure = $("pressureInp");
	elPressureVal = $("pressureVal");
	elAngle = $("angleInp");
	elAngleVal = $("angleVal");
	elChkHeightmap = $("chkHeightmap");
	elHmScale = $("hmScaleInp");
	elHmScaleVal = $("hmScaleVal");
	elHmAmp = $("hmAmpInp");
	elHmAmpVal = $("hmAmpVal");
	elChkArrows.checked = flowArrowsOn();
	elChkParticles.checked = flowParticlesOn();
	elPause.onclick = () => { SIM.paused = !SIM.paused; uiSyncPause(); };
	elReset.onclick = () => loadScene(elScene.value);
	elSpeed.onchange = () => { SIM.speed = parseFloat(elSpeed.value) || 1; };
	elScene.onchange = () => loadScene(elScene.value);
	elSlope.value = CFG.slopeK;
	elRes.value = CFG.baseRes;
	elSpacing.value = CFG.L;
	elSlope.onchange = () => { const v = parseFloat(elSlope.value); if (isFinite(v) && v >= 0) CFG.slopeK = v; };
	elRes.onchange = () => { const v = parseFloat(elRes.value); if (isFinite(v) && v > 0) { CFG.baseRes = v; refreshRes(); } };
	elSpacing.onchange = () => { const v = parseFloat(elSpacing.value); if (isFinite(v) && v >= 1) CFG.L = v; };
	elInjAmt.value = CFG.injectAmt;
	elInject.onclick = () => {
		let amt = parseFloat(elInjAmt.value);
		if (!(amt > 0)) amt = CFG.injectAmt;
		if (elChkRange.checked) {
			const lo = parseFloat(elInjMin.value) || 0;
			const hi = parseFloat(elInjMax.value) || lo;
			amt = lo + Math.random() * Math.max(0, hi - lo);
		}
		const actual = injectRandom(amt);
		elInjMsg.textContent = "+" + fmt(actual, 0) + " px³ of " + fmt(amt, 0);
		refreshDiag();
	};
	elFill.onclick = () => {
		const n = selectedUnit();
		if (!n) { elInjMsg.textContent = "select a " + unitName() + " first"; return; }
		const amt = injectTo(n, n.cap);
		elInjMsg.textContent = "+" + fmt(amt, 0) + " px³";
		refreshDiag();
	};
	elEmpty.onclick = () => {
		const n = selectedUnit();
		if (!n) { elInjMsg.textContent = "select a " + unitName() + " first"; return; }
		const amt = drainNode(n);
		elInjMsg.textContent = "-" + fmt(amt, 0) + " px³";
		refreshDiag();
	};
	elSave.onclick = () => {
		if (!saveGraph()) { elInjMsg.textContent = "save unavailable"; return; }
		elInjMsg.textContent = "saved " + GR.nodes.length + " nodes · " + GR.segs.length + " segs";
	};
	elLoad.onclick = () => {
		if (!loadGraph()) { elInjMsg.textContent = "no save found"; return; }
		elInjMsg.textContent = "loaded " + GR.nodes.length + " nodes · " + GR.segs.length + " segs";
		refreshDiag();
	};
	elChkRain.onchange = () => { SIM.rain = elChkRain.checked; SIM.rainAcc = 0; };
	const setMode = (on) => {
		const lost = switchSegMode(on);
		elInjMsg.textContent = lost > 0 ? "mode switched; " + fmt(lost, 0) + " px³ had no room and was removed" : "mode: " + (CFG.segMode ? "pipes" : "nodes");
		uiSyncMode();
		refreshDiag();
	};
	elModeNodes.onclick = () => setMode(false);
	elModePipes.onclick = () => setMode(true);
	elChkFreeSurface.onchange = () => { CFG.showFreeSurface = elChkFreeSurface.checked; };
	// each solver remembers its own choice; pipe mode starts with both off (config defaults)
	elChkArrows.onchange = () => { if (CFG.segMode) CFG.pipeShowArrows = elChkArrows.checked; else CFG.showArrows = elChkArrows.checked; };
	elChkParticles.onchange = () => { if (CFG.segMode) CFG.pipeShowParticles = elChkParticles.checked; else CFG.showParticles = elChkParticles.checked; };
	elChkSpawn.onchange = () => { CFG.spawnEnabled = elChkSpawn.checked; };
	elChkPressure.onchange = () => { CFG.pressureView = elChkPressure.checked; };
	elPressure.oninput = () => { const v = parseFloat(elPressure.value); if (isFinite(v) && v >= 0) { CFG.pressureThreshold = v; if (elPressureVal) elPressureVal.textContent = fmt(v); } };
	elAngle.oninput = () => { const v = parseFloat(elAngle.value); if (isFinite(v) && v >= 0 && v <= 180) { CFG.minSpawnAngle = v; if (elAngleVal) elAngleVal.textContent = Math.round(v) + "°"; } };
	elChkHeightmap.onchange = () => {
		CFG.heightmap = elChkHeightmap.checked;
		if (CFG.heightmap) hmGenerate((Math.random() * 0x7fffffff) | 0);
	};
	elHmScale.oninput = () => { if (elHmScaleVal) elHmScaleVal.textContent = Math.round(parseFloat(elHmScale.value)); };
	elHmScale.onchange = () => {
		const v = parseFloat(elHmScale.value);
		if (!isFinite(v) || v < 40) return;
		CFG.hmScale = v;
		uiSyncHeightmap();
		hmGenerate(HM.seed);
	};
	elHmAmp.oninput = () => {
		const v = parseFloat(elHmAmp.value);
		if (!isFinite(v) || v < 0) return;
		CFG.hmAmp = v;
		if (elHmAmpVal) elHmAmpVal.textContent = Math.round(v);
	};
	elHmAmp.onchange = () => hmBuildTile();
	elChkRotate.onchange = () => setRotate(elChkRotate.checked);
	elChkAdaptive.onchange = () => { EDIT.adaptive = elChkAdaptive.checked; };
	elChkDiag.onchange = () => {
		elDiag.hidden = !elChkDiag.checked;
		if (elChkDiag.checked) refreshDiag();
	};
	let gravDrag = false;
	const gravFromEvent = (e) => {
		const r = elGrav.getBoundingClientRect();
		const px = (e.clientX - r.left) * (140 / r.width) - 70;
		const py = (e.clientY - r.top) * (140 / r.height) - 70;
		const k = CFG.controlMax / 62;
		setGravityVec(px * k, py * k);
		drawGravity();
	};
	elGrav.addEventListener("pointerdown", (e) => {
		gravDrag = true;
		elGrav.setPointerCapture(e.pointerId);
		gravFromEvent(e);
	});
	elGrav.addEventListener("pointermove", (e) => { if (gravDrag) gravFromEvent(e); });
	elGrav.addEventListener("pointerup", () => { gravDrag = false; });
	// blur keeps Space on the canvas after a toolbar click
	$("toolbar").addEventListener("click", (e) => { if (e.target.tagName === "BUTTON") e.target.blur(); });
	uiSyncMode();
	uiSyncPressure();
	uiSyncHeightmap();
	uiSyncPause();
	drawGravity();
}
if (typeof module !== "undefined") module.exports = { initUi, uiSyncPause, uiSyncGravity, uiSyncMode, uiSyncPressure, uiSyncHeightmap, drawGravity, nodeTipText, segTipText, uiHoverTip, uiHideTip, refreshDiag };
