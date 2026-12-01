// The phone's wallpaper, drawn on a canvas at three times the Compact baseline (1170 × 2532): a night
// sky with the Milky Way across it, an aurora's curtains over a mountain line, and the whole of it
// reflected in a lake. A fixed seed makes every render the same picture.
const W = 1170, H = 2532, HORIZON = 0.74 * H;
let seed = 20261127;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
// Smooth 1D noise: values at integer knots, cosine-interpolated.
const noise = (n) => { const k = Array.from({ length: n + 2 }, rand); return (t) => { const i = Math.floor(t * n), f = t * n - i, w = (1 - Math.cos(f * Math.PI)) / 2; return k[i] * (1 - w) + k[i + 1] * w; }; };

const canvas = document.createElement("canvas");
canvas.width = W; canvas.height = H;
document.body.append(canvas);
const ctx = canvas.getContext("2d");
const layer = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return [c, c.getContext("2d")]; };

// Sky: near black at the top, a deep teal-blue at the horizon.
const sky = ctx.createLinearGradient(0, 0, 0, HORIZON);
[[0, "#02030a"], [0.35, "#060b1f"], [0.62, "#0b1a3a"], [0.85, "#123a52"], [1, "#1d5560"]].forEach(([a, c]) => sky.addColorStop(a, c));
ctx.fillStyle = sky; ctx.fillRect(0, 0, W, HORIZON);

// The Milky Way: a diagonal band of soft colour, then stars gathered along it.
const band = (t) => [W * (-0.15 + 1.3 * t), H * (0.04 + 0.5 * t)];
const [neb, nctx] = layer();
nctx.globalCompositeOperation = "lighter";
for (let i = 0; i < 260; i++) {
  const t = rand(), [bx, by] = band(t), off = (rand() + rand() + rand() - 1.5) * 260;
  const x = bx + off * 0.6, y = by - off * 0.8, r = 80 + rand() * 220;
  const hue = rand() < 0.5 ? "120, 110, 200" : rand() < 0.5 ? "90, 150, 210" : "200, 120, 170";
  const g = nctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${hue}, ${0.025 + rand() * 0.03})`); g.addColorStop(1, `rgba(${hue}, 0)`);
  nctx.fillStyle = g; nctx.fillRect(x - r, y - r, r * 2, r * 2);
}
// Dust lanes: darker streaks along the band's spine.
nctx.globalCompositeOperation = "destination-out";
for (let i = 0; i < 70; i++) {
  const t = rand(), [x, y] = band(t), r = 18 + rand() * 40;
  const g = nctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, "rgba(0,0,0,0.18)"); g.addColorStop(1, "rgba(0,0,0,0)");
  nctx.fillStyle = g; nctx.fillRect(x - r, y - r, r * 2, r * 2);
}
ctx.save(); ctx.filter = "blur(18px)"; ctx.globalCompositeOperation = "screen"; ctx.drawImage(neb, 0, 0); ctx.restore();

const star = (x, y, r, a, tint = "255,255,255") => {
  ctx.globalAlpha = a; ctx.fillStyle = `rgb(${tint})`; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  if (r > 2.2) { const s = ctx.createRadialGradient(x, y, 0, x, y, r * 6); s.addColorStop(0, `rgba(${tint},0.4)`); s.addColorStop(1, `rgba(${tint},0)`); ctx.fillStyle = s; ctx.fillRect(x - r * 6, y - r * 6, r * 12, r * 12); }
};
for (let i = 0; i < 2600; i++) {
  const t = rand(), [bx, by] = band(t), off = (rand() + rand() + rand() + rand() - 2) * 220;
  const x = bx + off * 0.6, y = by - off * 0.8;
  if (y > HORIZON * 0.92 || y < 0) continue;
  star(x, y, 0.6 + rand() * 1.1, 0.25 + rand() * 0.6);
}
for (let i = 0; i < 900; i++) {
  const x = rand() * W, y = Math.pow(rand(), 1.3) * HORIZON * 0.9, big = rand() < 0.04;
  const tint = rand() < 0.15 ? "255,226,200" : rand() < 0.2 ? "200,220,255" : "255,255,255";
  star(x, y, big ? 2.4 + rand() * 1.4 : 0.6 + rand() * 1.2, (0.3 + rand() * 0.7) * (1 - y / HORIZON * 0.6), tint);
}
ctx.globalAlpha = 1;

// The aurora: curtains of thin vertical rays along a wandering line, green at the foot, teal, then
// violet at the top, fading out; drawn additively, then glowed.
const [aur, actx] = layer();
actx.globalCompositeOperation = "lighter";
const curtain = ({ y0, amp, freq, height, phase, bright, lean }) => {
  const wander = noise(6), tall = noise(14), rays = noise(90), flicker = noise(400);
  for (let x = -60; x < W + 60; x += 1.5) {
    const t = (x + 60) / (W + 120);
    const foot = y0 + Math.sin(t * Math.PI * freq + phase) * amp + (wander(t) - 0.5) * amp * 1.2;
    const h = height * (0.45 + tall(t) * 0.8);
    const a = bright * (0.35 + 0.65 * Math.pow(rays(t), 1.3)) * (0.6 + flicker(t) * 0.5);
    if (a < 0.01) continue;
    const top = foot - h;
    const g = actx.createLinearGradient(0, foot + 12, 0, top);
    g.addColorStop(0, `rgba(120, 255, 170, 0)`);
    g.addColorStop(0.04, `rgba(150, 255, 190, ${a})`);
    g.addColorStop(0.22, `rgba(70, 230, 160, ${a * 0.75})`);
    g.addColorStop(0.5, `rgba(40, 190, 190, ${a * 0.38})`);
    g.addColorStop(0.78, `rgba(120, 90, 220, ${a * 0.2})`);
    g.addColorStop(1, `rgba(170, 80, 200, 0)`);
    actx.strokeStyle = g; actx.lineWidth = 2;
    actx.beginPath(); actx.moveTo(x, foot + 12); actx.lineTo(x + lean * h, top); actx.stroke();
    // The curtain's lower edge, where it is brightest.
    actx.fillStyle = `rgba(190, 255, 210, ${Math.min(0.8, a * 2.6 * Math.pow(rays(t), 1.5))})`; actx.fillRect(x, foot - 2, 1.5, 6);
  }
};
curtain({ y0: H * 0.44, amp: 120, freq: 1.6, height: H * 0.24, phase: 0.4, bright: 0.3, lean: -0.08 });
curtain({ y0: H * 0.53, amp: 90, freq: 2.3, height: H * 0.2, phase: 2.1, bright: 0.36, lean: 0.06 });
curtain({ y0: H * 0.62, amp: 60, freq: 1.2, height: H * 0.17, phase: 4.0, bright: 0.26, lean: -0.04 });
ctx.save(); ctx.globalCompositeOperation = "screen";
ctx.filter = "blur(60px)"; ctx.globalAlpha = 1; ctx.drawImage(aur, 0, 0); ctx.drawImage(aur, 0, 0);
ctx.filter = "blur(14px)"; ctx.globalAlpha = 0.8; ctx.drawImage(aur, 0, 0);
ctx.filter = "blur(3px)"; ctx.globalAlpha = 1; ctx.drawImage(aur, 0, 0);
ctx.restore();
// The aurora lights the air low over the mountains.
const lit = ctx.createLinearGradient(0, HORIZON - 420, 0, HORIZON);
lit.addColorStop(0, "rgba(60, 200, 150, 0)"); lit.addColorStop(1, "rgba(60, 200, 150, 0.16)");
ctx.fillStyle = lit; ctx.fillRect(0, HORIZON - 420, W, 420);

// Mountains: midpoint displacement, three ridges down to the shore, the far crest rimmed in green.
function profile(levels, rough) {
  const size = (1 << levels) + 1, a = new Array(size).fill(0);
  a[0] = rand() * 2 - 1; a[size - 1] = rand() * 2 - 1;
  let step = size - 1, scale = 1;
  while (step > 1) { const half = step / 2; for (let i = half; i < size; i += step) a[i] = (a[i - half] + a[i + half]) / 2 + (rand() * 2 - 1) * scale; scale *= rough; step = half; }
  const max = Math.max(...a.map(Math.abs)); return a.map((v) => v / max);
}
[[HORIZON - 150, 150, 0.56, "#0d2533", "#081521"], [HORIZON - 70, 110, 0.6, "#071723", "#050e17"], [HORIZON - 18, 60, 0.64, "#03080e", "#03070c"]].forEach(([base, amp, rough, top, bottom], i) => {
  const p = profile(9, rough), pts = p.map((v, k) => [(k / (p.length - 1)) * W, base - Math.abs(v) * amp]);
  const fill = ctx.createLinearGradient(0, base - amp, 0, HORIZON); fill.addColorStop(0, top); fill.addColorStop(1, bottom);
  ctx.beginPath(); ctx.moveTo(0, HORIZON); pts.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.lineTo(W, HORIZON); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  if (i === 0) { ctx.beginPath(); pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.strokeStyle = "rgba(110, 255, 190, 0.35)"; ctx.lineWidth = 2; ctx.stroke(); }
});

// The lake: the sky and the mountains mirrored, darker, broken by ripples; a glint at the shore.
const [up] = layer(); up.getContext("2d").drawImage(canvas, 0, 0);
ctx.fillStyle = "#02060b"; ctx.fillRect(0, HORIZON, W, H - HORIZON);
ctx.save(); ctx.translate(0, HORIZON * 2); ctx.scale(1, -1); ctx.globalAlpha = 0.75; ctx.filter = "blur(3px)";
ctx.drawImage(up, 0, 0, W, HORIZON, 0, 0, W, HORIZON); ctx.restore();
const deep = ctx.createLinearGradient(0, HORIZON, 0, H);
deep.addColorStop(0, "rgba(2, 6, 11, 0.05)"); deep.addColorStop(0.5, "rgba(2, 6, 11, 0.45)"); deep.addColorStop(1, "rgba(2, 6, 11, 0.92)");
ctx.fillStyle = deep; ctx.fillRect(0, HORIZON, W, H - HORIZON);
for (let i = 0; i < 520; i++) {
  const y = HORIZON + Math.pow(rand(), 1.6) * (H - HORIZON), len = 20 + rand() * 200 * (1 + (y - HORIZON) / 400), x = rand() * W;
  ctx.globalAlpha = 0.05 + rand() * 0.12; ctx.fillStyle = rand() < 0.5 ? "#9fe8d0" : "#000";
  ctx.fillRect(x, y, len, 1 + rand() * 2);
}
ctx.globalAlpha = 1;
const shore = ctx.createLinearGradient(0, HORIZON - 2, 0, HORIZON + 10);
shore.addColorStop(0, "rgba(140, 255, 210, 0)"); shore.addColorStop(0.4, "rgba(140, 255, 210, 0.18)"); shore.addColorStop(1, "rgba(140, 255, 210, 0)");
ctx.fillStyle = shore; ctx.fillRect(0, HORIZON - 2, W, 12);

// Grain, so the gradients do not band.
const image = ctx.getImageData(0, 0, W, H), d = image.data;
for (let i = 0; i < d.length; i += 4) { const n = (rand() - 0.5) * 6; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
ctx.putImageData(image, 0, 0);
document.body.dataset.done = "1";
