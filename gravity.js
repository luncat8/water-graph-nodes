// owns: gravity vector and virtual elevation drop
// edit for: direction/inclination
const GRAV = { thetaDeg: 180, s: 1, dx: 0, dy: 1 };
function syncGravity() {
	const rad = GRAV.thetaDeg * Math.PI / 180;
	GRAV.dx = Math.sin(rad);
	GRAV.dy = -Math.cos(rad);
}
function setGravity(thetaDeg, s) {
	GRAV.thetaDeg = ((thetaDeg % 360) + 360) % 360;
	GRAV.s = clamp(s, 0, 1);
	syncGravity();
}
function setGravityVec(px, py) {
	const dist = Math.hypot(px, py);
	if (dist < CFG.controlDead) {
		GRAV.s = 0;
		return;
	}
	GRAV.thetaDeg = (Math.atan2(px, -py) * 180 / Math.PI + 360) % 360;
	GRAV.s = clamp((dist - CFG.controlDead) / (CFG.controlMax - CFG.controlDead), 0, 1);
	syncGravity();
}
function dropOf(seg) {
	return GRAV.s * CFG.slopeK * (seg.dx * GRAV.dx + seg.dy * GRAV.dy);
}
function elevAt(x, y) {
	return -GRAV.s * CFG.slopeK * ((x - CFG.W * 0.5) * GRAV.dx + (y - CFG.H * 0.5) * GRAV.dy);
}
setGravity(180, 1);
if (typeof module !== "undefined") module.exports = { GRAV, setGravity, setGravityVec, dropOf, elevAt };
