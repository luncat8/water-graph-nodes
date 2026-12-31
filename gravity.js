// owns: gravity vector and virtual elevation drop
// edit for: direction/inclination
const GRAV = { thetaDeg: 180, s: 1, dx: 0, dy: 1 };
const _hmElev = { h: 0, gx: 0, gy: 0 };
const ELEV_GRAD = { gx: 0, gy: 0, mag: 0 };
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
	const tilt = GRAV.s * CFG.slopeK * (seg.dx * GRAV.dx + seg.dy * GRAV.dy);
	if (!CFG.heightmap) return tilt;
	// tilt uses the wrapped displacement; height is periodic, so raw endpoint coordinates are safe
	return tilt + CFG.hmAmp * (hmSample(seg.na.x, seg.na.y, _hmElev).h - hmSample(seg.nb.x, seg.nb.y, _hmElev).h);
}
function elevAt(x, y) {
	const tilt = -GRAV.s * CFG.slopeK * ((x - CFG.W * 0.5) * GRAV.dx + (y - CFG.H * 0.5) * GRAV.dy);
	return tilt + (CFG.heightmap ? CFG.hmAmp * hmSample(x, y, _hmElev).h : 0);
}
// gradient of total elevation in world px; downhill direction is -grad
function elevGrad(x, y, out) {
	out.gx = -GRAV.s * CFG.slopeK * GRAV.dx;
	out.gy = -GRAV.s * CFG.slopeK * GRAV.dy;
	if (CFG.heightmap) {
		hmSample(x, y, _hmElev);
		out.gx += CFG.hmAmp * _hmElev.gx;
		out.gy += CFG.hmAmp * _hmElev.gy;
	}
	out.mag = Math.hypot(out.gx, out.gy);
	return out;
}
setGravity(180, 1);
if (typeof module !== "undefined") module.exports = { GRAV, setGravity, setGravityVec, dropOf, elevAt, elevGrad, ELEV_GRAD };
