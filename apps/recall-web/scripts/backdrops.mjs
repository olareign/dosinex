/*
 * Makes the rooms people can put behind themselves (public/backdrops/*.jpg). They are our own: each is a small model of a
 * room, lit by following light through it, seen through a portrait lens focused on the person. Run by hand when a room
 * changes: node scripts/backdrops.mjs [name …]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const out = fileURLToPath(new URL("../public/backdrops/", import.meta.url));
const W = 1600,
  H = 900;
// Always the same rooms, whenever this is run.
let seed = 7;
const rnd = (a = 0, b = 1) => {
  seed = (seed * 16807) % 2147483647;
  return a + ((seed - 1) / 2147483646) * (b - a);
};
const pick = (list) => list[Math.floor(rnd(0, list.length))];
/** A box from corner to corner, in metres. The camera sits at 0, 1.35, 0 and looks along -z. */
const box = (x0, y0, z0, x1, y1, z1, colour, glow = 0) => ({
  a: [x0, y0, z0],
  b: [x1, y1, z1],
  colour,
  glow,
  round: 0,
});
const ball = (x, y, z, r, colour, glow = 0) => ({ a: [x, y, z], b: [r, r, r], colour, glow, round: 1 });
const room = (wall, floor, ceiling, back, w = 3.4, h = 2.9) => [
  box(-w - 0.2, -0.2, back - 0.2, w + 0.2, 0, 2.5, floor),
  box(-w - 0.2, h, back - 0.2, w + 0.2, h + 0.2, 2.5, ceiling),
  box(-w - 0.2, 0, back - 0.2, w + 0.2, h, back, wall),
  box(w, 0, back, w + 0.2, h, 2.5, wall),
  box(-w - 0.2, 0, 2.5, w + 0.2, h, 2.7, wall),
];
const books = (x0, x1, y, z, colours) => {
  const all = [];
  for (let x = x0; x < x1 - 0.05;) {
    const wide = rnd(0.05, 0.1);
    if (rnd() > 0.12) all.push(box(x, y, z, x + wide * 0.92, y + rnd(0.2, 0.3), z + 0.17, pick(colours)));
    x += wide;
  }
  return all;
};
const WHITE = [0.82, 0.81, 0.79],
  WOOD = [0.5, 0.34, 0.21],
  WALNUT = [0.2, 0.115, 0.07];

const ROOMS = {
  office: () => ({
    exposure: 0.8,
    light: { at: [-3.38, 0.9, -4.4], u: [0, 0, 3.6], v: [0, 1.7, 0], n: [1, 0, 0], power: [8.5, 9.4, 10.5] },
    air: [0.2, 0.21, 0.225],
    things: [
      ...room([0.78, 0.78, 0.76], [0.52, 0.4, 0.29], WHITE, -5.2),
      box(-3.6, 0, -5.2, -3.4, 0.9, 2.5, WHITE),
      box(-3.6, 2.6, -5.2, -3.4, 2.9, 2.5, WHITE),
      ...[-4.4, -3.2, -2, -0.8].map((z) => box(-3.44, 0.9, z - 0.03, -3.36, 2.6, z + 0.03, [0.7, 0.7, 0.7])),
      box(0.7, 0.92, -5.18, 2.9, 0.97, -4.86, WOOD),
      box(0.7, 1.62, -5.18, 2.9, 1.67, -4.86, WOOD),
      ...books(0.85, 1.7, 0.97, -5.12, [
        [0.75, 0.73, 0.68],
        [0.28, 0.34, 0.42],
        [0.62, 0.5, 0.38],
        [0.85, 0.84, 0.8],
      ]),
      ...books(1.9, 2.7, 1.67, -5.12, [
        [0.75, 0.73, 0.68],
        [0.25, 0.33, 0.36],
        [0.6, 0.42, 0.3],
      ]),
      ball(2.35, 1.07, -5, 0.1, [0.8, 0.76, 0.7]),
      box(1.0, 1.67, -5.1, 1.22, 1.93, -5.02, [0.3, 0.32, 0.34]),
      box(-1.7, 0.72, -4.9, 0.1, 0.76, -4.1, WOOD),
      box(-1.6, 0, -4.8, -1.54, 0.72, -4.74, [0.2, 0.2, 0.2]),
      box(-0.06, 0, -4.8, 0, 0.72, -4.74, [0.2, 0.2, 0.2]),
      box(-1.15, 0.86, -4.76, -0.45, 1.27, -4.73, [0.09, 0.1, 0.11]),
      box(-1.5, 1.6, -5.19, -0.3, 2.3, -5.16, [0.62, 0.66, 0.66]),
    ],
  }),
  study: () => ({
    exposure: 1.15,
    light: { at: [3.35, 1, -3.4], u: [0, 0, 2.6], v: [0, 1.5, 0], n: [-1, 0, 0], power: [6.2, 5.5, 4.5] },
    air: [0.075, 0.07, 0.065],
    things: [
      ...room([0.23, 0.27, 0.25], [0.26, 0.17, 0.11], [0.6, 0.58, 0.54], -4.4, 3.4),
      box(-3.6, 0, -4.4, -3.4, 2.9, 2.5, [0.23, 0.27, 0.25]),
      ...[-3, -1.55, -0.1, 1.35].map((x) => box(x - 0.03, 0, -4.38, x + 0.03, 2.62, -4.04, WALNUT)),
      ...[0.5, 0.94, 1.38, 1.82, 2.26, 2.62].map((y) => box(-3, y - 0.03, -4.38, 1.35, y, -4.04, WALNUT)),
      ...[0.94, 1.38, 1.82, 2.26].flatMap((y) =>
        [-2.95, -1.5, -0.05].flatMap((x) =>
          books(x + rnd(0, 0.25), x + rnd(0.9, 1.36), y, -4.26, [
            [0.3, 0.14, 0.11],
            [0.13, 0.18, 0.22],
            [0.5, 0.43, 0.33],
            [0.16, 0.21, 0.16],
            [0.66, 0.6, 0.5],
            [0.24, 0.17, 0.13],
          ]),
        ),
      ),
      box(1.42, 0, -4.1, 2.75, 0.86, -3.6, WALNUT),
      ball(1.78, 1, -3.85, 0.11, [0.6, 0.5, 0.36]),
      box(1.6, 1.13, -4.02, 1.96, 1.44, -3.68, [1, 0.72, 0.42], 2.6),
      box(1.55, 1.75, -4.39, 2.1, 2.25, -4.35, [0.5, 0.46, 0.38]),
    ],
  }),
  meeting: () => ({
    exposure: 0.95,
    light: { at: [-1.7, 2.86, -4.8], u: [3.4, 0, 0], v: [0, 0, 3.2], n: [0, -1, 0], power: [4.6, 4.4, 4.1] },
    air: [0.15, 0.155, 0.165],
    things: [
      ...room([0.62, 0.62, 0.61], [0.3, 0.31, 0.33], WHITE, -6),
      box(-3.6, 0, -6, -3.4, 2.9, 2.5, [0.7, 0.72, 0.74]),
      ...Array.from({ length: 26 }, (_, i) =>
        box(-3.3 + i * 0.13, 0, -5.98, -3.22 + i * 0.13, 2.9, -5.9, [0.46, 0.31, 0.19]),
      ),
      box(0.75, 1.0, -5.97, 2.75, 2.1, -5.9, [0.035, 0.04, 0.05]),
      box(-1.5, 0.7, -5, 1.5, 0.76, -2.6, [0.42, 0.29, 0.19]),
      box(-0.5, 0, -4.4, 0.5, 0.7, -3.2, [0.13, 0.13, 0.14]),
      ...[-4.6, -3.7, -2.9].flatMap((z) =>
        [-1, 1].flatMap((s) => [
          box(s * 1.95 - 0.05, 0.5, z - 0.24, s * 1.95 + 0.05, 1.12, z + 0.24, [0.15, 0.17, 0.21]),
          box(
            Math.min(s * 1.5, s * 1.95),
            0.44,
            z - 0.24,
            Math.max(s * 1.5, s * 1.95),
            0.52,
            z + 0.24,
            [0.15, 0.17, 0.21],
          ),
        ]),
      ),
    ],
  }),
  evening: () => ({
    exposure: 1.5,
    light: { at: [2.2, 2.2, -1.4], u: [0.7, 0, 0], v: [0, 0, 0.7], n: [0, -1, 0], power: [9, 6.4, 3.9] },
    air: [0.016, 0.02, 0.036],
    sky: [0.012, 0.019, 0.045],
    things: [
      box(-3.8, -0.2, -4.2, 3.8, 0, 2.5, [0.16, 0.12, 0.1]),
      box(-3.8, 2.75, -4.2, 3.8, 2.9, 2.5, [0.3, 0.3, 0.32]),
      box(3.4, 0, -4.2, 3.6, 2.9, 2.5, [0.26, 0.25, 0.27]),
      box(-3.6, 0, -4.2, -3.4, 2.9, 2.5, [0.26, 0.25, 0.27]),
      ...[-2.3, -0.75, 0.8, 2.35].map((x) => box(x - 0.035, 0, -4.2, x + 0.035, 2.8, -4.12, [0.05, 0.05, 0.06])),
      box(-3.4, 0, -4.2, 3.4, 0.42, -4.05, [0.1, 0.1, 0.12]),
      // The city: dark blocks with lit windows, far enough away to melt into soft lights.
      ...Array.from({ length: 15 }, (_, i) =>
        box(
          -27 + i * 3.7,
          -20,
          -44 - (i % 4) * 3,
          -24.2 + i * 3.7,
          rnd(2.5, 11),
          -41 - (i % 4) * 3,
          [0.03, 0.035, 0.05],
        ),
      ),
      ...Array.from({ length: 100 }, () => {
        const x = rnd(-25, 25),
          y = rnd(-9, 4.5) - Math.abs(rnd(-2, 2)),
          big = rnd(0.08, 0.2);
        return box(
          x,
          y,
          -38.2,
          x + big,
          y + big,
          -38,
          pick([
            [1, 0.6, 0.26],
            [1, 0.74, 0.44],
            [1, 0.48, 0.18],
            [0.7, 0.82, 1],
          ]),
          rnd(2.2, 7),
        );
      }),
      box(1.7, 0, -3.7, 3, 0.62, -2.9, [0.12, 0.13, 0.17]),
      box(1.7, 0.62, -3.75, 3, 1.02, -3.55, [0.12, 0.13, 0.17]),
    ],
  }),
  grey: () => ({
    studio: [
      [236, 236, 238],
      [196, 197, 202],
      [150, 152, 160],
    ],
  }),
  navy: () => ({
    studio: [
      [70, 84, 128],
      [38, 47, 82],
      [17, 21, 42],
    ],
  }),
};

const SHADER = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D things, before; uniform int count, turn; uniform vec2 size;
uniform vec3 lAt, lU, lV, lN, lPower, air, sky; out vec4 ink;
uvec4 s;
float r(){ s = s * 1664525u + 1013904223u; s.x += s.y*s.w; s.y += s.z*s.x; s.z += s.x*s.y; s.w += s.y*s.z; s ^= s >> 16u; s.x += s.y*s.w; return float(s.x) / 4294967295.0; }
float hit(vec3 o, vec3 d, float far, out vec3 n, out int who){
  who = -1; vec3 inv = 1.0 / d;
  for (int i = 0; i < count; i++) {
    vec4 a = texelFetch(things, ivec2(0, i), 0), b = texelFetch(things, ivec2(1, i), 0);
    if (a.w > 0.5) {
      vec3 p = o - a.xyz; float h = dot(p, d), c = dot(p, p) - b.x * b.x, k = h * h - c;
      if (k > 0.0) { float t = -h - sqrt(k); if (t > 1e-3 && t < far) { far = t; who = i; n = normalize(p + d * t); } }
    } else {
      vec3 t0 = (a.xyz - o) * inv, t1 = (b.xyz - o) * inv, lo = min(t0, t1), hi = max(t0, t1);
      float t = max(max(lo.x, lo.y), lo.z), e = min(min(hi.x, hi.y), hi.z);
      if (t < e && t > 1e-3 && t < far) { far = t; who = i; n = -sign(d) * step(lo.yzx, lo.xyz) * step(lo.zxy, lo.xyz); }
    }
  }
  return far;
}
vec3 around(vec3 n){ float a = 6.2831853 * r(), z = 2.0 * r() - 1.0, q = sqrt(1.0 - z * z); return normalize(n + 0.999 * vec3(q * cos(a), q * sin(a), z)); }
vec3 path(vec3 o, vec3 d){
  vec3 sum = vec3(0), left = vec3(1);
  for (int k = 0; k < 6; k++) {
    vec3 n; int who; float t = hit(o, d, 1e4, n, who);
    if (k == 0) { float m = dot(lAt - o, lN) / dot(d, lN); if (m > 0.0 && m < t) { vec3 p = o + d * m - lAt; float a = dot(p, lU) / dot(lU, lU), b = dot(p, lV) / dot(lV, lV); if (a > 0.0 && a < 1.0 && b > 0.0 && b < 1.0 && dot(d, lN) < 0.0) return sum + min(lPower, vec3(3.2)); } }
    if (who < 0) return sum + left * sky;
    vec4 c = texelFetch(things, ivec2(2, who), 0);
    if (c.w > 0.0) return sum + left * c.rgb * (k == 0 ? c.w : min(c.w, 6.0));
    left *= c.rgb; o += d * t + n * 1e-3;
    sum += left * air * (0.55 + 0.45 * n.y);
    vec3 p = lAt + lU * r() + lV * r() - o; float q = dot(p, p), l = sqrt(q); vec3 g = p / l; float f = dot(g, n), e = -dot(g, lN);
    if (f > 0.0 && e > 0.0) { vec3 m; int w; if (hit(o, g, l - 2e-3, m, w) >= l - 2e-3) sum += left * lPower * f * e * length(cross(lU, lV)) / (q * 3.14159); }
    d = around(n);
  }
  return sum;
}
void main(){
  s = uvec4(gl_FragCoord.xy, uint(turn), uint(turn) * 719393u + 17u); for (int i = 0; i < 4; i++) r();
  vec2 p = (gl_FragCoord.xy + vec2(r(), r()) - 0.5 * size) / size.x;
  vec3 at = vec3(0, 1.35, 0), look = normalize(vec3(p.x * 1.04, p.y * 1.04, -1.0));
  // Focused on the person, just over a metre away, so the room is soft.
  vec3 sharp = at + look * (1.35 / -look.z); float a = 6.2831853 * r(), q = 0.021 * sqrt(r());
  at += vec3(q * cos(a), q * sin(a), 0);
  vec3 c = min(path(at, normalize(sharp - at)), vec3(14));
  ink = vec4(texelFetch(before, ivec2(gl_FragCoord.xy), 0).rgb + c, 1);
}`;

async function draw({ scene, W, H, SHADER, TURNS }) {
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const pen = c.getContext("2d");
  const noise = (amount) => {
    const im = pen.getImageData(0, 0, W, H);
    for (let i = 0; i < im.data.length; i += 4) {
      const n = (Math.random() - 0.5) * amount;
      for (let k = 0; k < 3; k++) im.data[i + k] += n;
    }
    pen.putImageData(im, 0, 0);
  };
  if (scene.studio) {
    const g = pen.createRadialGradient(W * 0.42, H * 0.36, 0, W * 0.46, H * 0.42, W * 0.72);
    scene.studio.forEach((k, i) => g.addColorStop(i / 2, `rgb(${k})`));
    pen.fillStyle = g;
    pen.fillRect(0, 0, W, H);
    // Without a little grain, a smooth wall turns into stripes once it is filmed.
    noise(5);
    return c.toDataURL("image/jpeg", 0.86);
  }
  const gl = new OffscreenCanvas(W, H).getContext("webgl2");
  gl.getExtension("EXT_color_buffer_float");
  const build = (type, text) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(
    prog,
    build(
      gl.VERTEX_SHADER,
      "#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0, 1); }",
    ),
  );
  gl.attachShader(prog, build(gl.FRAGMENT_SHADER, SHADER));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const tex = (w, h, data) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, data);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    return t;
  };
  const n = scene.things.length;
  gl.activeTexture(gl.TEXTURE0);
  tex(3, n, new Float32Array(scene.things.flatMap((t) => [...t.a, t.round, ...t.b, 0, ...t.colour, t.glow])));
  const at = (k) => gl.getUniformLocation(prog, k);
  gl.uniform1i(at("things"), 0);
  gl.uniform1i(at("before"), 1);
  gl.uniform1i(at("count"), n);
  gl.uniform2f(at("size"), W, H);
  const { light: l } = scene;
  for (const [k, v] of Object.entries({
    lAt: l.at,
    lU: l.u,
    lV: l.v,
    lN: l.n,
    lPower: l.power,
    air: scene.air,
    sky: scene.sky ?? [0, 0, 0],
  }))
    gl.uniform3fv(at(k), v);
  gl.activeTexture(gl.TEXTURE1);
  const sides = [0, 1].map(() => {
    const t = tex(W, H, null);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f };
  });
  gl.viewport(0, 0, W, H);
  const px = new Float32Array(W * H * 4);
  for (let i = 0; i < TURNS; i++) {
    gl.bindTexture(gl.TEXTURE_2D, sides[i % 2].t);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sides[(i + 1) % 2].f);
    gl.uniform1i(at("turn"), i);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (i % 8 === 7) {
      // Lets the screen breathe between rounds.
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4));
      await new Promise((r) => setTimeout(r));
    }
  }
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, px);
  const im = pen.createImageData(W, H);
  // Film-like: bright windows roll off gently instead of burning out.
  const film = (x) => Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)) ** (1 / 2.2);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const from = ((H - 1 - y) * W + x) * 4,
        to = (y * W + x) * 4;
      for (let k = 0; k < 3; k++) im.data[to + k] = 255 * film((px[from + k] / TURNS) * scene.exposure * 0.62);
      im.data[to + 3] = 255;
    }
  pen.putImageData(im, 0, 0);
  const soft = Object.assign(document.createElement("canvas"), { width: W, height: H }).getContext("2d");
  soft.filter = "blur(1.4px)";
  soft.drawImage(c, 0, 0);
  pen.drawImage(soft.canvas, 0, 0);
  noise(4);
  return c.toDataURL("image/jpeg", 0.84);
}

mkdirSync(out, { recursive: true });
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ROOMS);
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
});
for (const name of names) {
  seed = 7;
  const page = await browser.newPage();
  const began = Date.now();
  const url = await page.evaluate(draw, {
    scene: ROOMS[name](),
    W,
    H,
    SHADER,
    TURNS: Number(process.env.TURNS ?? 320),
  });
  const data = Buffer.from(url.split(",")[1], "base64");
  writeFileSync(`${out}${name}.jpg`, data);
  console.log(name, `${Math.round(data.length / 1024)} KB`, `${Date.now() - began} ms`);
  await page.close();
}
await browser.close();
