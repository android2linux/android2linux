// The wallpaper, drawn on a canvas: a sky, a light (moon or sun), stars, and five mountain ridges
// fading into haze, with a fine grain. <body data-palette="night|dawn"> picks the colours; a
// fixed seed makes every render the same picture.
const W = 1920, H = 1200;
const palettes = {
  night: {
    sky: [[0, "#050816"], [0.38, "#10163a"], [0.62, "#2a2561"], [0.78, "#5b3a7e"], [0.9, "#a85b86"], [1, "#e58c7c"]],
    glow: { x: 0.66, y: 0.74, r: 900, color: "rgba(255, 140, 120, 0.32)" },
    light: { x: 0.7, y: 0.2, r: 44, color: "#f4efe6", halo: "rgba(220, 220, 255, 0.22)" },
    stars: 320,
    ridges: [["#4a3a78", "#2e2858"], ["#352c63", "#221d4a"], ["#241f4c", "#17153a"], ["#16153a", "#0e0d28"], ["#0b0b22", "#06061a"]],
    rim: "rgba(255, 170, 160, 0.35)",
    haze: "rgba(160, 110, 170, 0.32)",
  },
  dawn: {
    sky: [[0, "#5e8fd0"], [0.35, "#9db7e6"], [0.6, "#d9c9e3"], [0.78, "#f6cfc0"], [0.9, "#ffdcbc"], [1, "#ffe9cf"]],
    glow: { x: 0.36, y: 0.62, r: 1000, color: "rgba(255, 190, 150, 0.55)" },
    light: { x: 0.36, y: 0.5, r: 58, color: "#fffaf0", halo: "rgba(255, 230, 200, 0.5)" },
    stars: 0,
    ridges: [["#c2bedf", "#aeaed6"], ["#a3a6d2", "#8d93c4"], ["#7f88b9", "#6b75a8"], ["#58669a", "#475584"], ["#34416c", "#26315a"]],
    rim: "rgba(255, 240, 220, 0.6)",
    haze: "rgba(255, 236, 228, 0.42)",
  },
};
const palette = palettes[document.body.dataset.palette || "night"];

let seed = 20261121;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

const canvas = document.createElement("canvas");
canvas.width = W; canvas.height = H;
document.body.append(canvas);
const ctx = canvas.getContext("2d");

// Sky
const sky = ctx.createLinearGradient(0, 0, 0, H * 0.86);
for (const [at, color] of palette.sky) sky.addColorStop(at, color);
ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
const g = palette.glow;
const glow = ctx.createRadialGradient(g.x * W, g.y * H, 0, g.x * W, g.y * H, g.r);
glow.addColorStop(0, g.color); glow.addColorStop(1, "rgba(0,0,0,0)");
ctx.globalCompositeOperation = "screen";
ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
ctx.globalCompositeOperation = "source-over";

// Stars: denser and brighter near the top
for (let i = 0; i < palette.stars; i++) {
  const x = rand() * W, y = Math.pow(rand(), 1.6) * H * 0.62;
  const r = rand() < 0.08 ? 1.4 + rand() : 0.4 + rand() * 0.8;
  ctx.globalAlpha = (0.25 + rand() * 0.7) * (1 - y / (H * 0.7));
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  if (r > 1.4) {
    const soft = ctx.createRadialGradient(x, y, 0, x, y, r * 5);
    soft.addColorStop(0, "rgba(255,255,255,0.35)"); soft.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = soft; ctx.beginPath(); ctx.arc(x, y, r * 5, 0, Math.PI * 2); ctx.fill();
  }
}
ctx.globalAlpha = 1;

// The moon or the sun, with its halo
const l = palette.light;
const halo = ctx.createRadialGradient(l.x * W, l.y * H, l.r * 0.8, l.x * W, l.y * H, l.r * 7);
halo.addColorStop(0, l.halo); halo.addColorStop(1, "rgba(0,0,0,0)");
ctx.globalCompositeOperation = "screen";
ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
ctx.globalCompositeOperation = "source-over";
ctx.fillStyle = l.color; ctx.beginPath(); ctx.arc(l.x * W, l.y * H, l.r, 0, Math.PI * 2); ctx.fill();

// Ridges: midpoint displacement, far to near
function profile(levels, rough) {
  const size = (1 << levels) + 1, a = new Array(size).fill(0);
  a[0] = rand() * 2 - 1; a[size - 1] = rand() * 2 - 1;
  let step = size - 1, scale = 1;
  while (step > 1) {
    const half = step / 2;
    for (let i = half; i < size; i += step) a[i] = (a[i - half] + a[i + half]) / 2 + (rand() * 2 - 1) * scale;
    scale *= rough; step = half;
  }
  const max = Math.max(...a.map(Math.abs));
  return a.map((v) => v / max);
}
const bases = [0.64, 0.7, 0.76, 0.83, 0.91], amps = [120, 110, 100, 88, 76], roughs = [0.52, 0.55, 0.58, 0.6, 0.62];
palette.ridges.forEach(([top, bottom], i) => {
  const base = bases[i] * H, amp = amps[i], p = profile(9, roughs[i]);
  const points = p.map((v, k) => [(k / (p.length - 1)) * W, base - v * amp]);
  const fill = ctx.createLinearGradient(0, base - amp, 0, H);
  fill.addColorStop(0, top); fill.addColorStop(1, bottom);
  ctx.beginPath(); ctx.moveTo(0, H);
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.lineTo(W, H); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  // A thin rim of light along the far ridges' crests
  if (i < 3) {
    ctx.beginPath();
    points.forEach(([x, y], k) => (k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.strokeStyle = palette.rim; ctx.globalAlpha = 0.5 - i * 0.15; ctx.lineWidth = 1.2; ctx.stroke(); ctx.globalAlpha = 1;
  }
  // Haze rising from the valley in front of this ridge
  if (i < palette.ridges.length - 1) {
    const hz = ctx.createLinearGradient(0, base - amp * 0.5, 0, base + amp * 0.7);
    hz.addColorStop(0, "rgba(0,0,0,0)"); hz.addColorStop(1, palette.haze);
    ctx.fillStyle = hz; ctx.fillRect(0, base - amp * 0.5, W, H);
  }
});

// Grain, so the gradients do not band
const image = ctx.getImageData(0, 0, W, H), d = image.data;
for (let i = 0; i < d.length; i += 4) {
  const n = (rand() - 0.5) * 7;
  d[i] += n; d[i + 1] += n; d[i + 2] += n;
}
ctx.putImageData(image, 0, 0);
