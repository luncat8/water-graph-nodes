// owns: wrap/near-copy/intersection geometry
// edit for: toroidal math
const HIT = { hit: false, t: 0, u: 0, x: 0, y: 0 };
function clamp(v, lo, hi) {
	return v < lo ? lo : v > hi ? hi : v;
}
function wrapCoord(v, w) {
	let r = v % w;
	if (r < 0) r += w;
	return r;
}
function deltaWrap(d, w) {
	let r = (d + w * 0.5) % w;
	if (r < 0) r += w;
	return r - w * 0.5;
}
function nearXY(out, x, y, rx, ry) {
	out.x = rx + deltaWrap(x - wrapCoord(rx, CFG.W), CFG.W);
	out.y = ry + deltaWrap(y - wrapCoord(ry, CFG.H), CFG.H);
	return out;
}
function segSegHit(x1, y1, x2, y2, x3, y3, x4, y4) {
	const rx = x2 - x1, ry = y2 - y1, sx = x4 - x3, sy = y4 - y3;
	const den = rx * sy - ry * sx;
	HIT.hit = false;
	HIT.t = 0;
	HIT.u = 0;
	HIT.x = 0;
	HIT.y = 0;
	// parallel threshold scales with the spans: near-collinear den is rounding noise, not a crossing
	if (den === 0 || Math.abs(den) < 1e-9 * Math.hypot(rx, ry) * Math.hypot(sx, sy)) return HIT;
	const cx = x3 - x1, cy = y3 - y1;
	const t = (cx * sy - cy * sx) / den;
	const u = (cx * ry - cy * rx) / den;
	HIT.t = t;
	HIT.u = u;
	HIT.x = x1 + t * rx;
	HIT.y = y1 + t * ry;
	HIT.hit = t >= 0 && t <= 1 && u >= 0 && u <= 1;
	return HIT;
}
if (typeof module !== "undefined") module.exports = { HIT, clamp, wrapCoord, deltaWrap, nearXY, segSegHit };
