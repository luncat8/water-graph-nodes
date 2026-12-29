// owns: tunable parameters
// edit for: defaults
const CFG = {
	W: 800,
	H: 600,
	L: 30,
	nodeR: 6,
	maxDepth: 10,
	slopeK: 1.5,
	baseRes: 6e-4,
	dt: 1 / 60,
	maxSteps: 5,
	coincident: 2,
	mergeTol: 6,
	subdivFactor: 1.5,
	relaxCross: true,
	rainAmt: 15,
	rainEvery: 0.25,
	controlDead: 10,
	controlMax: 60,
	injectAmt: 200,
	segMode: false,
	showFreeSurface: true,
	segW: 8,
	showArrows: true,
	showParticles: true,
	pipeShowArrows: false,
	pipeShowParticles: false,
	zoomMin: 0.25,
	zoomMax: 8
};
if (typeof module !== "undefined") module.exports = { CFG };
