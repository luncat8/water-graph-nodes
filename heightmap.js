// owns: tileable 2D noise heightfield, its gradient and the cached tile image
// edit for: octaves, palette, grid resolution
const HM = { seed: 1, baseNx: 4, baseNy: 4, gw: 200, gh: 150, grid: null, oct: [], tile: null, tileCtx: null, imageData: null, tileData: null, tileW: 0, tileH: 0 };
const HM_OCTAVES = 4;
const HM_GRAD_X = new Float32Array(16), HM_GRAD_Y = new Float32Array(16);
for (let i = 0; i < 16; i++) {
	const a = i * Math.PI / 8;
	HM_GRAD_X[i] = Math.cos(a);
	HM_GRAD_Y[i] = Math.sin(a);
}
const HM_PALETTE = [
	[10, 24, 44], [22, 54, 68], [42, 78, 62], [104, 102, 62], [156, 128, 82]
];
const _hmS = { h: 0, gx: 0, gy: 0 };
const _crH = new Float64Array(4), _crDX = new Float64Array(4);

function hmPow2(v) {
	let p = 2;
	while (p * Math.SQRT2 < v) p *= 2;
	return p;
}
function hmOctVal(fx, fy, px, py, g) {
	const ix = Math.floor(fx), iy = Math.floor(fy);
	const tx = fx - ix, ty = fy - iy;
	const u = tx * tx * tx * (tx * (tx * 6 - 15) + 10);
	const v = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
	const x0 = ix & (px - 1), x1 = (ix + 1) & (px - 1);
	const y0 = (iy & (py - 1)) * px, y1 = ((iy + 1) & (py - 1)) * px;
	const g00 = g[y0 + x0], g10 = g[y0 + x1], g01 = g[y1 + x0], g11 = g[y1 + x1];
	const n00 = HM_GRAD_X[g00] * tx + HM_GRAD_Y[g00] * ty;
	const n10 = HM_GRAD_X[g10] * (tx - 1) + HM_GRAD_Y[g10] * ty;
	const n01 = HM_GRAD_X[g01] * tx + HM_GRAD_Y[g01] * (ty - 1);
	const n11 = HM_GRAD_X[g11] * (tx - 1) + HM_GRAD_Y[g11] * (ty - 1);
	const a = n00 + u * (n10 - n00), b = n01 + u * (n11 - n01);
	return a + v * (b - a);
}
// Catmull-Rom over the periodic height grid: C1 smooth, no block steps, O(1) per query
function hmSample(x, y, out) {
	const gw = HM.gw, gh = HM.gh, grid = HM.grid;
	const fx = wrapCoord(x, CFG.W) * gw / CFG.W, fy = wrapCoord(y, CFG.H) * gh / CFG.H;
	const ix = Math.floor(fx), iy = Math.floor(fy);
	const tx = fx - ix, ty = fy - iy;
	const tx2 = tx * tx, ty2 = ty * ty;
	const x0 = ix > 0 ? ix - 1 : gw - 1, x1 = ix, x2 = ix + 1 < gw ? ix + 1 : 0, x3 = ix + 2 < gw ? ix + 2 : ix + 2 - gw;
	const y0 = iy > 0 ? iy - 1 : gh - 1, y1 = iy, y2 = iy + 1 < gh ? iy + 1 : 0, y3 = iy + 2 < gh ? iy + 2 : iy + 2 - gh;
	const r0 = y0 * gw, r1 = y1 * gw, r2 = y2 * gw, r3 = y3 * gw;
	let p0 = grid[r0 + x0], p1 = grid[r0 + x1], p2 = grid[r0 + x2], p3 = grid[r0 + x3];
	let e = p2 - p0, b = 2 * p0 - 5 * p1 + 4 * p2 - p3, c = 3 * (p1 - p2) + p3 - p0;
	_crH[0] = p1 + 0.5 * tx * (e + tx * (b + tx * c));
	_crDX[0] = 0.5 * (e + 2 * tx * b + 3 * tx2 * c);
	p0 = grid[r1 + x0]; p1 = grid[r1 + x1]; p2 = grid[r1 + x2]; p3 = grid[r1 + x3];
	e = p2 - p0; b = 2 * p0 - 5 * p1 + 4 * p2 - p3; c = 3 * (p1 - p2) + p3 - p0;
	_crH[1] = p1 + 0.5 * tx * (e + tx * (b + tx * c));
	_crDX[1] = 0.5 * (e + 2 * tx * b + 3 * tx2 * c);
	p0 = grid[r2 + x0]; p1 = grid[r2 + x1]; p2 = grid[r2 + x2]; p3 = grid[r2 + x3];
	e = p2 - p0; b = 2 * p0 - 5 * p1 + 4 * p2 - p3; c = 3 * (p1 - p2) + p3 - p0;
	_crH[2] = p1 + 0.5 * tx * (e + tx * (b + tx * c));
	_crDX[2] = 0.5 * (e + 2 * tx * b + 3 * tx2 * c);
	p0 = grid[r3 + x0]; p1 = grid[r3 + x1]; p2 = grid[r3 + x2]; p3 = grid[r3 + x3];
	e = p2 - p0; b = 2 * p0 - 5 * p1 + 4 * p2 - p3; c = 3 * (p1 - p2) + p3 - p0;
	_crH[3] = p1 + 0.5 * tx * (e + tx * (b + tx * c));
	_crDX[3] = 0.5 * (e + 2 * tx * b + 3 * tx2 * c);
	p0 = _crH[0]; p1 = _crH[1]; p2 = _crH[2]; p3 = _crH[3];
	e = p2 - p0; b = 2 * p0 - 5 * p1 + 4 * p2 - p3; c = 3 * (p1 - p2) + p3 - p0;
	out.h = p1 + 0.5 * ty * (e + ty * (b + ty * c));
	p0 = _crDX[0]; p1 = _crDX[1]; p2 = _crDX[2]; p3 = _crDX[3];
	e = p2 - p0; b = 2 * p0 - 5 * p1 + 4 * p2 - p3; c = 3 * (p1 - p2) + p3 - p0;
	out.gx = (p1 + 0.5 * ty * (e + ty * (b + ty * c))) * gw / CFG.W;
	p0 = _crH[0]; p1 = _crH[1]; p2 = _crH[2]; p3 = _crH[3];
	e = p2 - p0; b = 2 * p0 - 5 * p1 + 4 * p2 - p3; c = 3 * (p1 - p2) + p3 - p0;
	out.gy = 0.5 * (e + 2 * ty * b + 3 * ty2 * c) * gh / CFG.H;
	return out;
}
function hmColorAt(t, shade, out, idx) {
	const s = clamp(t, 0, 1) * (HM_PALETTE.length - 1);
	const i = Math.min(HM_PALETTE.length - 2, s | 0);
	const f = s - i;
	const a = HM_PALETTE[i], b = HM_PALETTE[i + 1];
	out[idx] = clamp((a[0] + (b[0] - a[0]) * f) * shade, 0, 255);
	out[idx + 1] = clamp((a[1] + (b[1] - a[1]) * f) * shade, 0, 255);
	out[idx + 2] = clamp((a[2] + (b[2] - a[2]) * f) * shade, 0, 255);
	out[idx + 3] = 255;
}
function hmBuildTile() {
	const tw = Math.max(2, Math.round(CFG.W * 0.5)), th = Math.max(2, Math.round(CFG.H * 0.5));
	if (HM.tileW !== tw || HM.tileH !== th) {
		HM.tileW = tw;
		HM.tileH = th;
		HM.tileData = new Uint8ClampedArray(tw * th * 4);
		HM.tile = null;
		HM.tileCtx = null;
		HM.imageData = null;
	}
	const data = HM.tileData;
	for (let y = 0; y < th; y++) {
		for (let x = 0; x < tw; x++) {
			hmSample(x * CFG.W / tw, y * CFG.H / th, _hmS);
			const amp = CFG.hmAmp / 220;
			const t = clamp(0.5 + 0.5 * _hmS.h * amp, 0, 1);
			const shade = clamp(1 - (_hmS.gx * 4 + _hmS.gy * 4) * amp, 0.72, 1.32);
			hmColorAt(t, shade, data, (y * tw + x) * 4);
		}
	}
	if (typeof document === "undefined" || !document.createElement) return;
	if (!HM.tile || HM.tile.width !== tw || HM.tile.height !== th) {
		const c = document.createElement("canvas");
		c.width = tw;
		c.height = th;
		const g = c.getContext && c.getContext("2d");
		const img = g && g.createImageData && g.createImageData(tw, th);
		if (!img || !img.data || img.data.length !== data.length || !g.putImageData) return;
		HM.tile = c;
		HM.tileCtx = g;
		HM.imageData = img;
	}
	HM.imageData.data.set(data);
	HM.tileCtx.putImageData(HM.imageData, 0, 0);
}
function hmGenerate(seed) {
	HM.seed = (seed | 0) || 1;
	HM.baseNx = clamp(hmPow2(CFG.W / CFG.hmScale), 2, 16);
	HM.baseNy = clamp(hmPow2(CFG.H / CFG.hmScale), 2, 16);
	HM.oct.length = 0;
	let st = HM.seed;
	for (let k = 0; k < HM_OCTAVES; k++) {
		const px = HM.baseNx << k, py = HM.baseNy << k;
		const g = new Uint8Array(px * py);
		for (let i = 0; i < g.length; i++) {
			st = (Math.imul(st, 1664525) + 1013904223) | 0;
			g[i] = (st >>> 28) & 15;
		}
		HM.oct.push({ px, py, g, w: Math.pow(0.5, k) });
	}
	const gw = HM.gw, gh = HM.gh;
	if (!HM.grid || HM.grid.length !== gw * gh) HM.grid = new Float32Array(gw * gh);
	let norm = 0;
	for (let k = 0; k < HM_OCTAVES; k++) norm += HM.oct[k].w;
	const gain = 1.5 / norm;
	for (let y = 0; y < gh; y++) {
		for (let x = 0; x < gw; x++) {
			let h = 0;
			for (let k = 0; k < HM_OCTAVES; k++) {
				const o = HM.oct[k];
				h += o.w * hmOctVal(x * o.px / gw, y * o.py / gh, o.px, o.py, o.g);
			}
			HM.grid[y * gw + x] = h * gain;
		}
	}
	hmBuildTile();
	return HM;
}
if (typeof module !== "undefined") module.exports = { HM, hmSample, hmBuildTile, hmGenerate };
