/* bouquet.js — a browser port of lily_bouquet.py.
 *
 * Same scene as the Python original: pink & white lilies with freckles and dew,
 * pink/cream roses, a leafy dome, a two-layer pink paper cone, a ribbon with a bow,
 * and a blue morpho butterfly. Points are built once, then every frame they are
 * rotated, z-buffered into a small pixel grid, shaded with the original key/rim
 * lights, outlined, and upscaled with a soft glow. The intro (dots flying in along
 * the butterfly's path, lilies opening from buds) follows the original too.
 */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const RAD = Math.PI / 180;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));

  // ---- Scene constants (names and values from lily_bouquet.py) --------------
  const TURN_SECONDS = 34;          // one slow revolution (original: 11 s video loop)
  const START_ANGLE = 30 * RAD;
  const INTRO_SECONDS = 6.5;        // original: 4 s
  const INTRO_FLIGHT = 0.22;
  const INTRO_TURNS = 1.3;
  const INTRO_GLOW = 0.14;
  const BLOOM_START = 0.52, BLOOM_END = 1.0;
  const BREATH = 0.05;
  const BUTTERFLY_LOOP = 15;
  const BUTTERFLY_FLAP_HZ = 2.6;
  const BUTTERFLY_SPAN = 1.35;

  const LILY_RINGS = [[3, 27, 30], [6, 70, 0]];
  const LILY_LENGTH = 1.22, PETAL_WIDTH = 0.33, SEPAL_WIDTH = 0.22, DEW_PER_PETAL = 4;
  const ROSE_SIZE = 0.43, ROSE_CREAM_RATIO = 0.40, LEAF_COUNT = 26;
  const STEPS = 320;

  const CAMERA_TILT = 30 * RAD, CAMERA_DISTANCE = 17, CENTER_HEIGHT = 1.05;
  const BRIGHTNESS = 1.22, OUTLINE = 0.55;

  const LILY_WHITE = [255, 242, 248], LILY_PINK = [250, 98, 168], LILY_DEEP = [214, 14, 100];
  const LILY_SPOT = [122, 0, 44], LILY_THROAT = [190, 216, 84], PETAL_SHADOW = [236, 128, 184];
  const FILAMENT = [224, 226, 172], ANTHER = [164, 60, 16], STIGMA = [150, 70, 110];
  const ROSE_PINK = [244, 150, 150], ROSE_PINK_DARK = [128, 34, 52];
  const ROSE_CREAM = [250, 230, 188], ROSE_CREAM_DARK = [146, 98, 56];
  const LEAF_LIGHT = [104, 158, 74], LEAF_DARK = [16, 46, 26];
  const PAPER_LIGHT = [246, 164, 184], PAPER_DARK = [150, 62, 92];
  const RIBBON_LIGHT = [255, 236, 226], RIBBON_DARK = [176, 120, 124];
  const MORPHO_LIGHT = [120, 222, 255], MORPHO_BLUE = [26, 120, 246], MORPHO_EDGE = [22, 34, 84];
  const DUST = [150, 226, 255];

  const LILY_M = 1, STAMEN_M = 2, ROSE_M = 3, LEAF_M = 4, PAPER_M = 5, RIBBON_M = 6, WING_M = 7, DEW_M = 8;
  const SHINE = [0, 0.13, 0.25, 0.04, 0.12, 0.10, 0.38, 0.30, 0.20];
  const AMBIENT = [0, 0.50, 0.54, 0.46, 0.38, 0.60, 0.58, 0.66, 0.62];

  const DOME = [0, -0.45, 0];
  const KEY = norm([-0.50, 0.68, 0.54]);
  const RIM = norm([0.80, 0.35, 0.10]);

  // World box that is rendered (x, and screen-up y measured from the view centre).
  const BOX_X = 3.4, BOX_TOP = 3.75, BOX_BOTTOM = 4.05;

  // ---- Small math helpers ---------------------------------------------------
  function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1e-9; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function smooth(lo, hi, x) { let t = (x - lo) / (hi - lo); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function scaleC(c, k) { return [c[0] * k, c[1] * k, c[2] * k]; }
  function interp(x, xs, ys) { // numpy.interp: clamps outside the knots
    if (x <= xs[0]) return ys[0];
    for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
    return ys[ys.length - 1];
  }
  function direction(polar, az) { return [Math.sin(polar) * Math.sin(az), Math.cos(polar), Math.sin(polar) * Math.cos(az)]; }
  function flowerFrame(axis, spin) {
    const ref = Math.abs(axis[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
    const side = norm(cross(ref, axis)), other = cross(side, axis);
    const c = Math.cos(spin), s = Math.sin(spin);
    return [
      [c * side[0] + s * other[0], c * side[1] + s * other[1], c * side[2] + s * other[2]],
      axis,
      [c * other[0] - s * side[0], c * other[1] - s * side[1], c * other[2] - s * side[2]],
    ];
  }
  function place(local, F, o) { // local @ frame + origin
    return [
      o[0] + local[0] * F[0][0] + local[1] * F[1][0] + local[2] * F[2][0],
      o[1] + local[0] * F[0][1] + local[1] * F[1][1] + local[2] * F[2][1],
      o[2] + local[0] * F[0][2] + local[1] * F[1][2] + local[2] * F[2][2],
    ];
  }
  function bezier(p, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1), u = 1 - t;
      const a = u * u * u, b = 3 * t * u * u, c = 3 * t * t * u, d = t * t * t;
      out.push([0, 1, 2].map(k => a * p[0][k] + b * p[1][k] + c * p[2][k] + d * p[3][k]));
    }
    return out;
  }
  function resample(path, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const f = (i / (n - 1)) * (path.length - 1), j = Math.min(path.length - 2, Math.floor(f)), t = f - j;
      out.push(mix(path[j], path[j + 1], t));
    }
    return out;
  }
  function pathLength(p) { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]); return l; }
  function gradientAt(arr, i) { // numpy.gradient along a list of vectors
    const n = arr.length;
    if (i === 0) return sub(arr[1], arr[0]);
    if (i === n - 1) return sub(arr[n - 1], arr[n - 2]);
    return sub(arr[i + 1], arr[i - 1]);
  }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function spreadOrder(i, j) { return (i * 0.7548776662 + j * 0.5698402910) % 1; }

  function makeRng(seed) { // mulberry32
    let a = seed >>> 0;
    const r = () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.uniform = (lo, hi) => lo + (hi - lo) * r();
    r.normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r());
    return r;
  }

  // A grid surface (rows x cols) with normals from finite differences, like sheet_normals().
  function sheet(rows, cols, fn) {
    const P = new Array(rows * cols);
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) P[i * cols + j] = fn(i, j);
    const at = (i, j) => P[i * cols + j];
    const N = new Array(rows * cols);
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const di = i === 0 ? sub(at(1, j), at(0, j)) : i === rows - 1 ? sub(at(i, j), at(i - 1, j)) : sub(at(i + 1, j), at(i - 1, j));
      const dj = j === 0 ? sub(at(i, 1), at(i, 0)) : j === cols - 1 ? sub(at(i, j), at(i, j - 1)) : sub(at(i, j + 1), at(i, j - 1));
      N[i * cols + j] = norm(cross(di, dj));
    }
    return { P, N, at, nat: (i, j) => N[i * cols + j] };
  }

  // ---- Point store ----------------------------------------------------------
  class Store {
    constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.chunks = []; this.start = 0; }
    get length() { return this.m.length; }
    add(p, n, c, m) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]); this.m.push(m); }
    close(axis, hidden) {
      const end = this.m.length;
      if (end > this.start) this.chunks.push({ start: this.start, end, axis: axis || [0, 0, 0], hidden: hidden === undefined ? -1 : hidden, paper: this.m[this.start] === PAPER_M });
      this.start = end;
    }
  }

  function tube(store, path, profile, spacing, color, mat) {
    const n = Math.max(3, Math.floor(pathLength(path) / spacing));
    const center = resample(path, n);
    const prof = Array.isArray(profile) ? profile : [profile];
    const xs = prof.map((_, i) => (prof.length === 1 ? 0 : i / (prof.length - 1)));
    const r = center.map((_, i) => (prof.length === 1 ? prof[0] : interp(i / (n - 1), xs, prof)));
    const m = Math.max(6, Math.floor(TAU * Math.max(...r) / spacing));
    for (let i = 0; i < n; i++) {
      const tan = norm(gradientAt(center, i));
      const side = norm(cross(tan, [0.31, 0.22, 0.92])), up = cross(side, tan);
      for (let k = 0; k < m; k++) {
        const a = TAU * k / m, ca = Math.cos(a), sa = Math.sin(a);
        const nr = [side[0] * ca + up[0] * sa, side[1] * ca + up[1] * sa, side[2] * ca + up[2] * sa];
        store.add([center[i][0] + nr[0] * r[i], center[i][1] + nr[1] * r[i], center[i][2] + nr[2] * r[i]], nr, color, mat);
      }
    }
  }

  // ---- Geometry (ports of the Python builders) ------------------------------
  function arrange() {
    const rng = makeRng(4);
    const lilies = [];
    for (const [count, polar, turn] of LILY_RINGS)
      for (let k = 0; k < count; k++)
        lilies.push(direction((polar + rng.uniform(-3, 3)) * RAD, TAU * k / count + (turn + rng.uniform(-4, 4)) * RAD));
    const roses = [];
    for (let i = 0; i < 9000; i++) {
      const s = norm([rng.normal(), rng.normal(), rng.normal()]);
      if (s[1] <= Math.cos(93 * RAD)) continue;
      if (Math.max(...lilies.map(l => dot(s, l))) >= Math.cos(0.30)) continue;
      if (roses.every(o => dot(s, o) < Math.cos(0.42))) roses.push(s);
    }
    return { lilies, roses };
  }

  function rosePetals(axis, spin, sp) {
    const F = flowerFrame(axis, spin);
    const o = [DOME[0] + axis[0] * 1.6, DOME[1] + axis[1] * 1.6, DOME[2] + axis[2] * 1.6];
    const petals = [], count = 17;
    for (let k = 0; k < count; k++) {
      const q = k / (count - 1);
      const reach = ROSE_SIZE * (0.95 + 0.22 * q), span = 1.35 - 0.50 * q;
      const ns = Math.max(6, Math.floor(0.75 * reach / sp));
      const nu = Math.max(6, Math.floor(2 * span * ROSE_SIZE * (0.25 + 0.75 * q) / sp));
      const lean = (3 + 62 * Math.pow(q, 1.15)) * RAD;
      const radii = [];
      const g = sheet(ns, nu, (i, j) => {
        const s = 0.25 + 0.75 * i / (ns - 1), u = -1 + 2 * j / (nu - 1);
        const curl = 0.55 * q * smooth(0.62, 1, s), edge = 1 - 0.20 * Math.pow(Math.abs(u), 2.6);
        const radius = 0.035 + 0.11 * q + reach * s * edge * Math.sin(lean) * 0.8 + 0.11 * curl + 0.03 * u * (1 - 0.4 * q);
        const height = reach * s * edge * Math.cos(lean) * (1 - 0.12 * q) - 0.09 * curl + 0.06 * (1 - q);
        const angle = GOLDEN * k + u * span;
        radii[i * nu + j] = radius;
        return place([radius * Math.cos(angle), height, radius * Math.sin(angle)], F, o);
      });
      petals.push({ k, q, ns, nu, g, radii });
    }
    return petals;
  }

  // Which rose points can be seen from any outside direction (visible_from_outside); the rest stay hidden.
  function roseVisibility(sp) {
    const petals = rosePetals([0, 1, 0], 0, sp);
    const pts = petals.flatMap(pt => pt.g.P);
    const seen = new Uint8Array(pts.length), size = sp * 2;
    const views = [[0, 0]];
    for (const polar of [0.45, 0.90, 1.35]) for (let k = 0; k < 10; k++) views.push([polar, TAU * k / 10]);
    for (const [polar, az] of views) {
      const F = flowerFrame(direction(polar, az), 0);
      const xs = pts.map(p => dot(p, F[0])), ds = pts.map(p => dot(p, F[1])), ys = pts.map(p => dot(p, F[2]));
      const x0 = Math.min(...xs), y0 = Math.min(...ys);
      const top = new Map();
      const cell = pts.map((_, i) => Math.floor((ys[i] - y0) / size) * 100000 + Math.floor((xs[i] - x0) / size));
      cell.forEach((c, i) => { if (!(top.get(c) >= ds[i])) top.set(c, ds[i]); });
      cell.forEach((c, i) => { if (ds[i] >= top.get(c) - 0.04) seen[i] = 1; });
    }
    let at = 0;
    return petals.map(pt => { const part = seen.subarray(at, at + pt.ns * pt.nu); at += pt.ns * pt.nu; return part; });
  }

  function buildRose(S, axis, light, dark, spin, sp, lilyDirs, kept) {
    for (const { k, q, ns, nu, g, radii } of rosePetals(axis, spin, sp)) {
      for (let i = 0; i < ns; i++) for (let j = 0; j < nu; j++) {
        if (!kept[k][i * nu + j]) continue;
        const s = 0.25 + 0.75 * i / (ns - 1), p = g.at(i, j);
        const tone = smooth(0.62, 1, s) * (0.85 + 0.15 * q) + 0.08 * Math.sin(k * 2.1);
        let c = mix(dark, light, clamp01(tone));
        const d = norm(sub(p, DOME));
        const cover = Math.max(...lilyDirs.map(l => dot(d, l)));
        c = scaleC(c, (1 - 0.28 * smooth(Math.cos(0.50), Math.cos(0.18), cover)) * (1 - 0.45 * smooth(0.70, 1.22, radii[i * nu + j] / ROSE_SIZE)));
        S.add(p, g.nat(i, j), c, ROSE_M);
      }
    }
    S.close(axis, -0.60);
  }

  function buildLeaves(S, rng, sp, roseDirs, lilyDirs) {
    const count = Math.floor(TAU * 2 * 1.56 * 1.56 / Math.pow(1.3 * sp, 2));
    const buckets = roseDirs.map(() => []);
    for (let i = 0; i < count; i++) {
      const h = 1 - 2 * (i + 0.5) / count;
      if (h <= -0.37) continue;
      const turnA = GOLDEN * i, ring = Math.sqrt(1 - h * h);
      const d = [ring * Math.sin(turnA), h, ring * Math.cos(turnA)];
      const turn = Math.atan2(d[0], d[2]), polar = Math.acos(d[1]);
      const tone = 0.28 + 0.22 * Math.sin(9 * turn + 14 * polar) * Math.sin(17 * polar - 4 * turn);
      let best = 0, bd = -2;
      roseDirs.forEach((r, k) => { const v = dot(d, r); if (v > bd) { bd = v; best = k; } });
      if (bd < Math.cos(0.20)) buckets[best].push([d, scaleC(mix(LEAF_DARK, LEAF_LIGHT, tone), 0.6)]);
    }
    buckets.forEach((pts, k) => {
      for (const [d, c] of pts) S.add([DOME[0] + d[0] * 1.56, DOME[1] + d[1] * 1.56, DOME[2] + d[2] * 1.56], d, c, LEAF_M);
      S.close(roseDirs[k], -0.45);
    });
    for (let k = 0; k < LEAF_COUNT; k++) {
      const az = TAU * (k + rng.uniform(-0.3, 0.3)) / LEAF_COUNT;
      const axis = direction(rng.uniform(58, 86) * RAD, az);
      if (Math.max(...lilyDirs.map(l => dot(l, axis))) > Math.cos(0.36)) continue;
      let side = norm(cross(axis, [0, 1, 0]));
      const tw = rng.uniform(-0.5, 0.5), cs = cross(axis, side);
      side = norm([side[0] + tw * cs[0], side[1] + tw * cs[1], side[2] + tw * cs[2]]);
      const back = cross(side, axis);
      const length = rng.uniform(0.95, 1.25), width = rng.uniform(0.13, 0.19), jitter = rng.uniform(-0.1, 0.1);
      const ns = Math.max(8, Math.floor(length / sp)), nv = Math.max(5, Math.floor(2 * width / sp));
      const g = sheet(ns, nv, (i, j) => {
        const s = i / (ns - 1), v = -1 + 2 * j / (nv - 1);
        const w = width * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.8)), 0.8);
        const a = 1.45 + length * s, b = w * v, c = 0.22 * s * s + 0.05 * Math.abs(v);
        return [0, 1, 2].map(q => DOME[q] + axis[q] * a + side[q] * b + back[q] * c);
      });
      for (let i = 0; i < ns; i++) for (let j = 0; j < nv; j++) {
        const s = i / (ns - 1), v = -1 + 2 * j / (nv - 1);
        const tone = clamp01(0.35 + 0.45 * s - 0.35 * Math.exp(-Math.pow(v / 0.22, 2)) + jitter);
        S.add(g.at(i, j), g.nat(i, j), mix(LEAF_DARK, LEAF_LIGHT, tone), LEAF_M);
      }
      S.close();
    }
  }

  function buildPaper(S, sp) {
    const stops = [0, 0.10, 0.16, 0.50, 0.78, 1.0, 1.2];
    const radiiK = [0.95, 0.42, 0.36, 1.34, 2.16, 2.76, 3.18];
    const heights = [-5.15, -4.42, -4.10, -2.10, -0.80, 0.02, 0.52];
    const layers = [[5, 0.2, 0.0], [6, 0.75, 0.09]];
    const na = Math.floor(TAU * 2.5 / sp);
    // Rows along the cone; twice as dense below the ribbon, where the paper is seen face-on.
    const sv = [], base = 1 / (Math.floor(6.4 / sp) - 1);
    for (let s = 0; s < 1; s += s < 0.22 ? base * 0.5 : base) sv.push(s);
    sv.push(1);
    const ns = sv.length;
    layers.forEach(([corners, turn, gap], layer) => {
      const info = [];
      const g = sheet(ns, na, (i, j) => {
        const a = TAU * j / na, s = sv[i];
        const wedge = Math.abs(((a / TAU * corners + turn) % 1) * 2 - 1);
        const q = s * (0.84 + (0.25 - 0.05 * layer) * Math.pow(wedge, 1.2));
        const fold = Math.sin(a * corners * 3 + 1.4 * layer) + 0.5 * Math.sin(a * corners * 5 + 2.0);
        let r = interp(q, stops, radiiK) + gap * smooth(0.2, 0.8, q);
        r *= 1 + 0.040 * fold * smooth(0.02, 0.35, q) * (1 - 0.45 * q) + 0.05 * fold * smooth(0.12, 0, q);
        const y = interp(q, stops, heights) - 0.10 * layer * smooth(0.3, 0.9, q);
        info[i * na + j] = [q, r, fold, s];
        return [r * Math.sin(a), y, r * Math.cos(a)];
      });
      const rowsPer = Math.ceil(ns / 14), colsPer = Math.ceil(na / 24);
      for (let r0 = 0; r0 < ns; r0 += rowsPer) for (let c0 = 0; c0 < na; c0 += colsPer) {
        let qsum = 0, qn = 0;
        for (let i = r0; i < Math.min(ns, r0 + rowsPer); i++) for (let j = c0; j < Math.min(na, c0 + colsPer); j++) {
          const [q, r, fold, s] = info[i * na + j];
          qsum += q; qn++;
          if ((spreadOrder(i, j) * 7) % 1 >= 1.3 * r / 2.9) continue;
          const tone = 0.62 + 0.10 * fold + 0.22 * smooth(0.35, 1, s) - 0.45 * Math.exp(-Math.pow((q - 0.14) / 0.06, 2));
          let c = mix(PAPER_DARK, PAPER_LIGHT, clamp01(tone));
          c = mix(c, [255, 226, 232], 0.75 * smooth(0.975, 0.99, s));
          S.add(g.at(i, j), g.nat(i, j), c, PAPER_M);
        }
        const middle = TAU * (c0 + Math.min(colsPer, na - c0) / 2) / na;
        S.close(qsum / qn < 0.70 ? [Math.sin(middle), 0, Math.cos(middle)] : [0, 0, 0], -0.15);
      }
    });
  }

  function buildRibbon(S, sp) {
    const na = Math.floor(TAU * 0.5 / sp), nh = Math.max(6, Math.floor(0.34 / sp));
    const band = sheet(nh, na, (i, j) => {
      const h = -1 + 2 * i / (nh - 1), a = TAU * j / na, r = 0.44 + 0.03 * Math.cos(h * 2.5);
      return [r * Math.sin(a), -4.22 + 0.17 * h, r * Math.cos(a)];
    });
    for (let i = 0; i < nh; i++) for (let j = 0; j < na; j++) {
      const h = -1 + 2 * i / (nh - 1);
      S.add(band.at(i, j), band.nat(i, j), mix(RIBBON_DARK, RIBBON_LIGHT, 0.80 + 0.2 * Math.sin(h * 9)), RIBBON_M);
    }
    const front = [0, -4.20, 0.52];
    for (const sign of [-1, 1]) {
      const loop = bezier([[0, 0, 0], [sign * 0.85, 0.80, 0.16], [sign * 1.45, -0.25, 0.20], [0, 0, 0.10]], 60);
      const tail = bezier([[0, 0, 0.05], [sign * 0.20, -0.35, 0.22], [sign * 0.28, -0.75, 0.20], [sign * 0.62, -1.22, 0.30]], 40);
      for (const [path, width, isLoop] of [[loop, 0.17, true], [tail, 0.13, false]]) {
        const n = Math.floor(pathLength(path) / sp), center = resample(path, n);
        const nv = Math.max(6, Math.floor(2 * width / sp));
        const g = sheet(n, nv, (i, j) => {
          const t = i / (n - 1), v = -1 + 2 * j / (nv - 1);
          const flat = norm(cross(gradientAt(center, i), [0, 0, 1]));
          const across = norm([0.75 * flat[0], 0.75 * flat[1], 0.75 * flat[2] + 0.66]);
          const pinch = isLoop ? smooth(1.0, 0.7, t) : 1;
          const w = width * (0.35 + 0.65 * smooth(0, 0.3, t) * pinch);
          return [0, 1, 2].map(k => front[k] + center[i][k] + across[k] * w * v);
        });
        for (let i = 0; i < n; i++) for (let j = 0; j < nv; j++) {
          const t = i / (n - 1), v = -1 + 2 * j / (nv - 1);
          S.add(g.at(i, j), g.nat(i, j), mix(RIBBON_DARK, RIBBON_LIGHT, clamp01(0.55 + 0.45 * Math.abs(v) + 0.2 * Math.sin(5 * t))), RIBBON_M);
        }
      }
    }
    const rng = makeRng(1);
    for (let i = 0; i < 900; i++) {
      const b = norm([rng.normal(), rng.normal(), rng.normal()]);
      S.add([front[0] + b[0] * 0.13, front[1] + b[1] * 0.15, front[2] + 0.08 + b[2] * 0.11], b, RIBBON_LIGHT, RIBBON_M);
    }
    S.close();
  }

  // Lilies keep their petal parameters, so the bloom can reshape them every frame.
  function surface(s, v, width, wave) {
    const shape = Math.pow(Math.max(Math.sin(Math.PI * Math.pow(0.07 + 0.93 * s, 0.95)), 0), 0.80);
    const sv = Math.sign(v), av = Math.abs(v);
    const w = 17 * s + wave + 1.2 * sv;
    let lift = (0.17 * v * v - 0.055 * Math.exp(-Math.pow(v / 0.16, 2))) * shape * width / 0.29;
    lift += 0.050 * Math.sin(w) * Math.pow(av, 2.5) * shape;
    const tiltV = -(0.80 * v + 0.55 * sv * Math.exp(-Math.pow((av - 0.12) / 0.14, 2)) + 0.10 * Math.sin(v * 30) * (1 - v * v));
    const tiltS = -0.48 * Math.cos(w) * Math.pow(av, 2.5);
    return [shape, lift, tiltV, tiltS];
  }

  function petalColor(s, v) {
    const av = Math.abs(v), sv = Math.sign(v);
    const edge = 0.80 + 0.06 * Math.sin(23 * s + 2 * sv) - 0.22 * smooth(0.55, 1, s);
    const blush = smooth(edge + 0.14, edge - 0.40, av) * (0.25 + 0.75 * smooth(1.04, 0.62, s));
    let c = mix(LILY_WHITE, LILY_PINK, blush);
    const heart = Math.exp(-Math.pow(v / (0.46 - 0.22 * s), 2)) * smooth(1.02, 0.50, s);
    c = mix(c, LILY_DEEP, 0.80 * heart);
    const vein = 0.5 + 0.5 * Math.cos(v * 30 * (1 - 0.15 * s));
    c = mix(c, LILY_DEEP, 0.20 * vein * vein * vein * blush);
    c = mix(c, LILY_WHITE, 0.28 * Math.exp(-Math.pow(v / 0.055, 2)) * smooth(0.95, 0.60, s));
    const nectar = smooth(0.30, 0.12, s) * Math.exp(-Math.pow(v / 0.30, 2));
    c = mix(c, LILY_WHITE, 0.55 * smooth(0.26, 0.10, s));
    c = mix(c, LILY_THROAT, nectar);
    return scaleC(c, 0.60 + 0.40 * smooth(0, 0.20, s));
  }

  function buildLilies(axes, sp) {
    const rng = makeRng(6);
    const count = axes.length;
    const L = {
      count, frames: [], origins: [], size: [], offset: [],
      lily: [], row: [], step: [], cphi: [], sphi: [], across: [], lift: [], tv: [], ts: [], c: [], m: [], chunks: [],
    };
    axes.forEach((axis, lily) => {
      L.frames.push(flowerFrame(axis, rng.uniform(0, TAU)));
      L.origins.push([DOME[0] + axis[0] * 1.8, DOME[1] + axis[1] * 1.8, DOME[2] + axis[2] * 1.8]);
      L.size.push(rng.uniform(0.95, 1.06));
      L.offset.push(rng.uniform(0, TAU));
    });
    const push = (lily, k, s, across, lift, tv, ts, color, mat) => {
      L.lily.push(lily); L.row.push(lily * 2 + (k % 2)); L.step.push(Math.round(s * STEPS));
      L.cphi.push(Math.cos(TAU * k / 6)); L.sphi.push(Math.sin(TAU * k / 6));
      L.across.push(across); L.lift.push(lift); L.tv.push(tv); L.ts.push(ts);
      L.c.push(color[0], color[1], color[2]); L.m.push(mat);
    };
    axes.forEach((axis, lily) => {
      const start = L.m.length;
      for (let k = 0; k < 6; k++) {
        const kind = k % 2, width = kind ? SEPAL_WIDTH : PETAL_WIDTH;
        const wave = rng.uniform(0, TAU);
        const ns = Math.floor(LILY_LENGTH / sp), nv = Math.max(7, Math.floor(2 * width / sp));
        const nf = kind ? 30 : 46;
        const fs = [], fv = [], fsz = [];
        for (let f = 0; f < nf; f++) { fs.push(0.16 + 0.48 * Math.pow(rng(), 0.9)); fv.push(rng.uniform(-0.70, 0.70)); fsz.push(rng.uniform(0.010, 0.018)); }
        for (let i = 0; i < ns; i++) for (let j = 0; j < nv; j++) {
          const s = i / (ns - 1), v = -1 + 2 * j / (nv - 1);
          let [shape, lift, tv, ts] = surface(s, v, width, wave);
          let c = petalColor(s, v);
          let peak = 0, pds = 0, pdv = 0, psz = 1;
          for (let f = 0; f < nf; f++) {
            const ds = (s - fs[f]) * LILY_LENGTH / 1.5, dv = (v - fv[f]) * width;
            const b = Math.exp(-(ds * ds + dv * dv) / (fsz[f] * fsz[f]));
            if (b > peak) { peak = b; pds = ds; pdv = dv; psz = fsz[f]; }
          }
          lift += 0.014 * peak; tv += 0.9 * peak * pdv / psz; ts += 0.9 * peak * pds / psz;
          c = mix(c, LILY_SPOT, 0.92 * Math.min(1.25 * peak, 1));
          push(lily, k, s, v * shape * width, lift, tv, ts, c, LILY_M);
        }
        // Dew drops resting on the petal.
        const n = Math.max(5, Math.floor(2 * 0.034 / (sp * 0.8)));
        for (let d = 0; d < DEW_PER_PETAL; d++) {
          const as = rng.uniform(0.34, 0.90), av = rng.uniform(-0.75, 0.75), radius = rng.uniform(0.016, 0.034);
          const [shape, lift] = surface(as, av, width, wave);
          const base = petalColor(as, av);
          for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
            const a = -1 + 2 * i / (n - 1), b = -1 + 2 * j / (n - 1);
            if (Math.hypot(a, b) > 1) continue;
            const dome = Math.sqrt(Math.max(1 - a * a - b * b, 0));
            const s = clamp01(as + a * radius / LILY_LENGTH);
            const c = scaleC(mix(base, [255, 250, 255], 0.12 + 0.50 * smooth(0.2, 1, -a)), 0.74 + 0.26 * dome);
            push(lily, k, s, av * shape * width + b * radius, lift + 0.008 + 0.75 * radius * dome, 1.1 * b, 1.1 * a, c, DEW_M);
          }
        }
      }
      L.chunks.push({ start, end: L.m.length, axis, hidden: -0.75 });
    });

    // Stamens and pistil, shared by every lily and scaled by its bloom.
    const S = new Store();
    const up = [0, 1, 0], ssp = sp * 1.35;
    for (let k = 0; k < 7; k++) {
      const angle = TAU * (k + 0.5) / 6, pistil = k === 6;
      const out = [Math.cos(angle), 0, Math.sin(angle)];
      const reach = pistil ? 0.90 : 0.72, spread = pistil ? 0.14 : 0.46;
      const pt = (h, o) => [up[0] * h + out[0] * o, up[1] * h + out[1] * o, up[2] * h + out[2] * o];
      const path = bezier([pt(0.05, 0), pt(reach * 0.4, 0.17 * spread), pt(reach * 0.8, 0.38 * spread), pt(reach, spread)], 24);
      tube(S, path, pistil ? [0.022, 0.018, 0.020] : [0.018, 0.013, 0.009], ssp * 0.8, FILAMENT, STAMEN_M);
      const tip = path[path.length - 1];
      if (pistil) {
        const r2 = makeRng(2);
        for (let i = 0; i < 900; i++) {
          const b = norm([r2.normal(), r2.normal(), r2.normal()]);
          const lobes = 1 + 0.22 * Math.cos(3 * Math.atan2(b[2], b[0]));
          S.add([tip[0] + b[0] * 0.058 * lobes, tip[1] + b[1] * 0.035 * lobes, tip[2] + b[2] * 0.058 * lobes], b, STIGMA, STAMEN_M);
        }
      } else {
        const tan = cross(up, out), bar = [];
        for (let i = 0; i < 14; i++) { const a = -1 + 2 * i / 13; bar.push([0, 1, 2].map(q => tip[q] + 0.100 * a * tan[q] - 0.030 * a * a * up[q])); }
        tube(S, bar, [0.016, 0.036, 0.040, 0.036, 0.016], ssp * 0.7, ANTHER, STAMEN_M);
      }
    }
    L.stamen = { p: new Float32Array(S.p), n: new Float32Array(S.n), c: new Float32Array(S.c), count: S.length };
    for (const key of ['lily', 'row', 'step']) L[key] = Int32Array.from(L[key]);
    for (const key of ['cphi', 'sphi', 'across', 'lift', 'tv', 'ts', 'c']) L[key] = Float32Array.from(L[key]);
    L.m = Uint8Array.from(L.m);
    L.petals = L.m.length;
    return L;
  }

  function buildButterfly(sp) {
    const half = BUTTERFLY_SPAN / 2, step = sp * 0.75 / half;
    const wx = [], wz = [], wc = [];
    for (let x = -1.1; x < 1.1; x += step) {
      if (x <= 0) continue;
      for (let z = -1.1; z < 1.1; z += step) {
        const r = Math.hypot(x, z), a = Math.atan2(z, x) / RAD;
        const fore = interp(a, [-12, 2, 22, 42, 58, 72], [0.40, 0.74, 0.96, 1.08, 0.80, 0]);
        const hind = interp(a, [-84, -70, -48, -28, -8, 6], [0, 0.55, 0.80, 0.80, 0.66, 0]);
        const limit = Math.max(fore, hind);
        if (r >= limit) continue;
        const q = r / limit;
        let c = mix(MORPHO_LIGHT, MORPHO_BLUE, smooth(0.10, 0.62, q));
        c = mix(c, MORPHO_EDGE, smooth(0.80, 0.88, q));
        c = mix(c, [230, 240, 255], smooth(0.90, 0.93, q) * (Math.sin(a * 0.42) > 0.75 ? 1 : 0));
        wx.push(x * half); wz.push(z * half); wc.push(c);
      }
    }
    const S = new Store();
    tube(S, [[0, 0, -0.52], [0, 0.02, 0], [0, 0.02, 0.46]].map(p => p.map(v => v * half)),
      [0.02, 0.06, 0.07, 0.10, 0.07, 0.05].map(v => v * half), sp * 0.6, [92, 70, 62], WING_M);
    for (const sign of [-1, 1])
      tube(S, [[0, 0.03, 0.42], [sign * 0.12, 0.12, 0.62], [sign * 0.24, 0.16, 0.80]].map(p => p.map(v => v * half)), 0.012, sp * 0.6, [92, 70, 62], WING_M);
    const nw = wx.length, nb = S.length, total = nw * 2 + nb;
    const color = new Float32Array(total * 3);
    for (let i = 0; i < nw; i++) for (let k = 0; k < 3; k++) { color[i * 3 + k] = wc[i][k]; color[(nw + i) * 3 + k] = wc[i][k]; }
    color.set(S.c, nw * 6);
    return { wx: Float32Array.from(wx), wz: Float32Array.from(wz), nw, body: Float32Array.from(S.p), bodyN: Float32Array.from(S.n), nb, total, color,
      pos: new Float32Array(total * 3), nrm: new Float32Array(total * 3) };
  }

  function butterflyPath(seconds) {
    const phase = TAU * seconds / BUTTERFLY_LOOP;
    const early = Math.max(0, -seconds / INTRO_SECONDS);
    const orbit = phase - TAU * INTRO_TURNS * Math.pow(early, 1.6);
    const height = 2.15 + 0.28 * Math.sin(2 * phase + 0.6) + 0.10 * Math.sin(5 * phase);
    return [2.30 * Math.sin(orbit) - 5.0 * Math.pow(early, 7), height - 6.6 * Math.pow(early, 1.4), (1.9 + 0.5 * early) * Math.cos(orbit)];
  }

  // ---- The renderer ---------------------------------------------------------
  class BouquetRenderer {
    constructor(bufferHeight) {
      const unit = (BOX_TOP + BOX_BOTTOM) / bufferHeight; // world units per buffer pixel at the centre plane
      this.unit = unit;
      this.bw = Math.round(2 * BOX_X / unit);
      this.bh = bufferHeight;
      this.focal = CAMERA_DISTANCE / unit;
      this.cx = BOX_X / unit;
      this.cy = BOX_TOP / unit;
      const sp = unit * 0.78;

      const { lilies, roses } = arrange();
      const rng = makeRng(5);
      const S = new Store();
      buildPaper(S, sp * 1.4);
      buildRibbon(S, sp * 1.1);
      buildLeaves(S, rng, sp, roses, lilies);
      const kept = roseVisibility(sp * 1.1);
      for (const axis of roses) {
        const cream = rng() < ROSE_CREAM_RATIO;
        buildRose(S, axis, cream ? ROSE_CREAM : ROSE_PINK, cream ? ROSE_CREAM_DARK : ROSE_PINK_DARK, rng.uniform(0, TAU), sp * 1.1, lilies, kept);
      }
      this.P = new Float32Array(S.p); this.N = new Float32Array(S.n); this.C = new Float32Array(S.c); this.M = Uint8Array.from(S.m);
      this.chunks = S.chunks;
      this.NS = S.length;
      this.L = buildLilies(lilies, sp);
      this.B = buildButterfly(sp * 0.9);
      this.base = { petals: this.NS, stamens: this.NS + this.L.petals };
      this.base.fly = this.base.stamens + this.L.count * this.L.stamen.count;
      this.total = this.base.fly + this.B.total;

      this._planIntro(rng);
      this.curves = { sin: new Float32Array(this.L.count * 2 * (STEPS + 1)), cos: null, r: null, h: null };
      this.curves.cos = new Float32Array(this.curves.sin.length);
      this.curves.r = new Float32Array(this.curves.sin.length);
      this.curves.h = new Float32Array(this.curves.sin.length);
      this.bloom = new Float32Array(this.L.count);
      this.lm = new Float32Array(this.L.count * 12); // per-lily camera matrix (3x3) + origin

      const n = this.bw * this.bh;
      this.zb = new Float32Array(n);
      this.ib = new Int32Array(n);
      this.canvas = document.createElement('canvas');
      this.canvas.width = this.bw; this.canvas.height = this.bh;
      this.ctx = this.canvas.getContext('2d');
      this.image = this.ctx.createImageData(this.bw, this.bh);
      this.px = new Uint32Array(this.image.data.buffer);
      this.tmp = new Uint32Array(n);
    }

    get pointCount() { return this.total; }

    _planIntro(rng) {
      const L = this.L, climb = y => clamp01((y + 5.2) / 7);
      const arrive = raw => INTRO_FLIGHT + clamp01(raw + rng.uniform(-0.03, 0.03)) * (0.98 - INTRO_FLIGHT);
      this.arrive = new Float32Array(this.NS);
      for (let i = 0; i < this.NS; i++) {
        const m = this.M[i], c = climb(this.P[i * 3 + 1]);
        this.arrive[i] = arrive(m === PAPER_M || m === RIBBON_M ? 0.70 * c : 0.05 + 0.80 * c);
      }
      this.lilyArrive = new Float32Array(L.petals);
      for (let i = 0; i < L.petals; i++) this.lilyArrive[i] = arrive(0.02 + 0.80 * climb(L.origins[L.lily[i]][1]));
      this.stamenArrive = L.origins.map(o => arrive(0.02 + 0.80 * climb(o[1])));

      // A weighted sample of points flies in as glowing dust along the butterfly's spiral.
      const want = Math.min(9000, Math.round(this.bw * this.bh * 0.09));
      const pTotal = this.NS + 2 * L.petals;
      const dots = [];
      for (let i = 0; i < this.NS; i++) if (rng() < want / pTotal) dots.push(i);
      for (let i = 0; i < L.petals; i++) if (rng() < 2 * want / pTotal) dots.push(this.base.petals + i);
      this.dots = Int32Array.from(dots);
      this.dotStart = new Float32Array(dots.length * 3);
      this.dotDrift = new Float32Array(dots.length * 2);
      const ct = Math.cos(CAMERA_TILT), st = Math.sin(CAMERA_TILT);
      dots.forEach((id, k) => {
        const a = id < this.NS ? this.arrive[id] : this.lilyArrive[id - this.NS];
        const p = butterflyPath((a - INTRO_FLIGHT - 1) * INTRO_SECONDS);
        const jitter = 0.15;
        this.dotStart[k * 3] = p[0] + rng.normal() * jitter;
        this.dotStart[k * 3 + 1] = p[1] * ct - p[2] * st + rng.normal() * jitter;
        this.dotStart[k * 3 + 2] = p[1] * st + p[2] * ct;
        this.dotDrift[k * 2] = rng.normal() * 0.67;
        this.dotDrift[k * 2 + 1] = rng.uniform(0.13, 1.07);
      });
    }

    _bloomAndCurves(phase, t) {
      const L = this.L, cv = this.curves, knots = [0, 0.2, 0.4, 0.6, 0.8, 1.0];
      const closed = [24, 14, 4, -4, -10, -15];
      const opened = [[22, 38, 56, 76, 108, 158], [26, 43, 64, 88, 124, 176]];
      const step = LILY_LENGTH / STEPS;
      for (let i = 0; i < L.count; i++) {
        const order = 0.30 * (1 - i / (L.count - 1));
        const open = t >= 1 ? 1 : smooth(0, 1, (t - BLOOM_START) / (BLOOM_END - BLOOM_START) * 1.30 - order);
        this.bloom[i] = open * (1 - BREATH * (0.5 + 0.5 * Math.sin(2 * phase + L.offset[i])));
      }
      for (let i = 0; i < L.count; i++) for (let kind = 0; kind < 2; kind++) {
        const row = (i * 2 + kind) * (STEPS + 1), b = this.bloom[i];
        let r = 0.05, h = 0;
        for (let k = 0; k <= STEPS; k++) {
          const s = k / STEPS, c0 = interp(s, knots, closed);
          const th = (c0 + (interp(s, knots, opened[kind]) - c0) * b) * RAD;
          const sn = Math.sin(th), cs = Math.cos(th);
          r += sn * step; h += cs * step;
          cv.sin[row + k] = sn; cv.cos[row + k] = cs; cv.r[row + k] = Math.max(r, 0.01); cv.h[row + k] = h;
        }
      }
    }

    /** Render one frame. time: seconds since the intro began; yawOffset: extra turn from dragging. */
    render(time, yawOffset) {
      const t = Math.min(1, time / INTRO_SECONDS), intro = t < 1;
      const phase = TAU * (time - INTRO_SECONDS) / TURN_SECONDS;
      const yaw = phase + 0.5 * Math.sin(phase) + START_ANGLE + yawOffset;
      const cyw = Math.cos(yaw), syw = Math.sin(yaw), ct = Math.cos(CAMERA_TILT), st = Math.sin(CAMERA_TILT);
      // camera = view · yaw  (rows)
      const m00 = cyw, m01 = 0, m02 = syw;
      const m10 = st * syw, m11 = ct, m12 = -st * cyw;
      const m20 = -ct * syw, m21 = st, m22 = ct * cyw;
      this._m = [m00, m01, m02, m10, m11, m12, m20, m21, m22];
      this._t = t;
      this._bloomAndCurves(phase, t);

      const { bw, bh, zb, ib, focal, cx } = this;
      const cyc = this.cy, D = CAMERA_DISTANCE, H = CENTER_HEIGHT;
      zb.fill(Infinity); ib.fill(-1);
      const P = this.P, arrive = this.arrive;

      // Static points: paper, ribbon, leaves, roses.
      for (const ch of this.chunks) {
        const az = m20 * ch.axis[0] + m21 * ch.axis[1] + m22 * ch.axis[2];
        if (!(az > ch.hidden || (intro && ch.paper))) continue;
        for (let i = ch.start; i < ch.end; i++) {
          if (intro && arrive[i] > t) continue;
          const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
          const depth = D - (m20 * x + m21 * y + m22 * z), sc = focal / depth;
          const fx = cx + sc * (m00 * x + m02 * z), fy = cyc - sc * (m10 * x + m11 * y + m12 * z + H);
          if (fx < 0 || fy < 0 || fx >= bw || fy >= bh) continue;
          const p = (fy | 0) * bw + (fx | 0);
          if (depth < zb[p]) { zb[p] = depth; ib[p] = i; }
        }
      }

      // Lilies: per-lily matrix = camera · frameᵀ, so local petal coords go straight to camera space.
      const L = this.L, lm = this.lm, cv = this.curves;
      for (let l = 0; l < L.count; l++) {
        const F = L.frames[l], o = L.origins[l], k = l * 12, sz = L.size[l];
        for (let a = 0; a < 3; a++) { // column a of the 3x3 = camera · F[a]
          lm[k + a] = m00 * F[a][0] + m01 * F[a][1] + m02 * F[a][2];
          lm[k + 3 + a] = m10 * F[a][0] + m11 * F[a][1] + m12 * F[a][2];
          lm[k + 6 + a] = m20 * F[a][0] + m21 * F[a][1] + m22 * F[a][2];
        }
        lm[k + 9] = m00 * o[0] + m01 * o[1] + m02 * o[2];
        lm[k + 10] = m10 * o[0] + m11 * o[1] + m12 * o[2];
        lm[k + 11] = m20 * o[0] + m21 * o[1] + m22 * o[2];
        L._sz = L._sz || new Float32Array(L.count); L._sz[l] = sz;
      }
      const pb = this.base.petals;
      for (const ch of L.chunks) {
        if (m20 * ch.axis[0] + m21 * ch.axis[1] + m22 * ch.axis[2] <= ch.hidden) continue;
        for (let i = ch.start; i < ch.end; i++) {
          if (intro && this.lilyArrive[i] > t) continue;
          const l = L.lily[i], k = l * 12, key = L.row[i] * (STEPS + 1) + L.step[i];
          const lift = L.lift[i], sz = L._sz[l];
          const radial = (cv.r[key] - lift * cv.cos[key]) * sz, height = (cv.h[key] + lift * cv.sin[key]) * sz;
          const across = L.across[i] * (0.55 + 0.45 * this.bloom[l]) * sz, c = L.cphi[i], s = L.sphi[i];
          const lx = radial * c - across * s, lz = radial * s + across * c;
          const X = lm[k] * lx + lm[k + 1] * height + lm[k + 2] * lz + lm[k + 9];
          const Y = lm[k + 3] * lx + lm[k + 4] * height + lm[k + 5] * lz + lm[k + 10];
          const Z = lm[k + 6] * lx + lm[k + 7] * height + lm[k + 8] * lz + lm[k + 11];
          const depth = D - Z, sc = focal / depth;
          const fx = cx + sc * X, fy = cyc - sc * (Y + H);
          if (fx < 0 || fy < 0 || fx >= bw || fy >= bh) continue;
          const p = (fy | 0) * bw + (fx | 0);
          if (depth < zb[p]) { zb[p] = depth; ib[p] = pb + i; }
        }
      }
      const ST = L.stamen, sb = this.base.stamens;
      for (let l = 0; l < L.count; l++) {
        const ch = L.chunks[l];
        if (m20 * ch.axis[0] + m21 * ch.axis[1] + m22 * ch.axis[2] <= ch.hidden) continue;
        if (intro && this.stamenArrive[l] > t) continue;
        const k = l * 12, grow = 0.35 + 0.65 * this.bloom[l], g2 = grow * grow * L._sz[l], g1 = grow * L._sz[l];
        for (let j = 0; j < ST.count; j++) {
          const lx = ST.p[j * 3] * g2, ly = ST.p[j * 3 + 1] * g1, lz = ST.p[j * 3 + 2] * g2;
          const X = lm[k] * lx + lm[k + 1] * ly + lm[k + 2] * lz + lm[k + 9];
          const Y = lm[k + 3] * lx + lm[k + 4] * ly + lm[k + 5] * lz + lm[k + 10];
          const Z = lm[k + 6] * lx + lm[k + 7] * ly + lm[k + 8] * lz + lm[k + 11];
          const depth = D - Z, sc = focal / depth;
          const fx = cx + sc * X, fy = cyc - sc * (Y + H);
          if (fx < 0 || fy < 0 || fx >= bw || fy >= bh) continue;
          const p = (fy | 0) * bw + (fx | 0);
          if (depth < zb[p]) { zb[p] = depth; ib[p] = sb + l * ST.count + j; }
        }
      }

      // Butterfly: orbits in the camera's frame (tilted, not turned with the bouquet).
      const seconds = intro ? (t - 1) * INTRO_SECONDS : time - INTRO_SECONDS;
      this._poseButterfly(seconds, time);
      const B = this.B, fb = this.base.fly;
      for (let i = 0; i < B.total; i++) {
        const X = B.pos[i * 3], Y = B.pos[i * 3 + 1], Z = B.pos[i * 3 + 2];
        const depth = D - Z, sc = focal / depth;
        const fx = cx + sc * X, fy = cyc - sc * (Y + H);
        if (fx < 0 || fy < 0 || fx >= bw || fy >= bh) continue;
        const p = (fy | 0) * bw + (fx | 0);
        if (depth < zb[p]) { zb[p] = depth; ib[p] = fb + i; }
      }

      this._shade(time);
      if (intro) this._dust(t);
      this.ctx.putImageData(this.image, 0, 0);
      return this.canvas;
    }

    _poseButterfly(seconds, time) {
      const B = this.B;
      const beat = Math.sin(TAU * BUTTERFLY_FLAP_HZ * time);
      const flap = (24 + 40 * beat) * RAD, c = Math.cos(flap), s = Math.sin(flap);
      const a0 = butterflyPath(seconds + 0.04), a1 = butterflyPath(seconds - 0.04);
      const ahead = norm([(a0[0] - a1[0]), (a0[1] - a1[1]) * 0.6, (a0[2] - a1[2])]);
      const side = norm(cross([-0.15, 1, 0.75], ahead)), upv = cross(ahead, side);
      const where = butterflyPath(seconds); where[1] -= 0.05 * beat;
      const ct = Math.cos(CAMERA_TILT), st = Math.sin(CAMERA_TILT);
      const put = (i, lx, ly, lz, nx, ny, nz) => {
        const x = lx * side[0] + ly * upv[0] + lz * ahead[0] + where[0];
        const y = lx * side[1] + ly * upv[1] + lz * ahead[1] + where[1];
        const z = lx * side[2] + ly * upv[2] + lz * ahead[2] + where[2];
        B.pos[i * 3] = x; B.pos[i * 3 + 1] = ct * y - st * z; B.pos[i * 3 + 2] = st * y + ct * z;
        const wx = nx * side[0] + ny * upv[0] + nz * ahead[0];
        const wy = nx * side[1] + ny * upv[1] + nz * ahead[1];
        const wz = nx * side[2] + ny * upv[2] + nz * ahead[2];
        B.nrm[i * 3] = wx; B.nrm[i * 3 + 1] = ct * wy - st * wz; B.nrm[i * 3 + 2] = st * wy + ct * wz;
      };
      for (let i = 0; i < B.nw; i++) {
        const x = B.wx[i], z = B.wz[i];
        put(i, x * c, x * s, z, -s, c, 0);
        put(B.nw + i, -x * c, x * s, z, s, c, 0);
      }
      for (let j = 0; j < B.nb; j++)
        put(2 * B.nw + j, B.body[j * 3], B.body[j * 3 + 1], B.body[j * 3 + 2], B.bodyN[j * 3], B.bodyN[j * 3 + 1], B.bodyN[j * 3 + 2]);
    }

    _shade(time) {
      const { bw, bh, zb, ib, px, focal, cx } = this;
      const cyc = this.cy, D = CAMERA_DISTANCE, H = CENTER_HEIGHT;
      const [m00, m01, m02, m10, m11, m12, m20, m21, m22] = this._m;
      const L = this.L, cv = this.curves, lm = this.lm, ST = L.stamen, B = this.B;
      const { petals: pb, stamens: sb, fly: fb } = this.base;
      const t = this._t, intro = t < 1;
      const sr = PETAL_SHADOW[0] / 255 - 1, sg = PETAL_SHADOW[1] / 255 - 1, sbb = PETAL_SHADOW[2] / 255 - 1;
      for (let p = 0, n = bw * bh; p < n; p++) {
        const id = ib[p];
        if (id < 0) { px[p] = 0; continue; }
        let nx, ny, nz, r, g, b, mat, age = 9;
        if (id < pb) {
          const x = this.N[id * 3], y = this.N[id * 3 + 1], z = this.N[id * 3 + 2];
          nx = m00 * x + m01 * y + m02 * z; ny = m10 * x + m11 * y + m12 * z; nz = m20 * x + m21 * y + m22 * z;
          r = this.C[id * 3]; g = this.C[id * 3 + 1]; b = this.C[id * 3 + 2]; mat = this.M[id];
          if (intro) age = (t - this.arrive[id]) * INTRO_SECONDS;
        } else if (id < sb) {
          const i = id - pb, l = L.lily[i], k = l * 12, key = L.row[i] * (STEPS + 1) + L.step[i];
          const sn = cv.sin[key], cs = cv.cos[key], along = L.ts[i], side = L.tv[i];
          const radial = along * sn - cs, height = sn + along * cs, c = L.cphi[i], s = L.sphi[i];
          const lx = radial * c - side * s, lz = radial * s + side * c;
          nx = lm[k] * lx + lm[k + 1] * height + lm[k + 2] * lz;
          ny = lm[k + 3] * lx + lm[k + 4] * height + lm[k + 5] * lz;
          nz = lm[k + 6] * lx + lm[k + 7] * height + lm[k + 8] * lz;
          r = L.c[i * 3]; g = L.c[i * 3 + 1]; b = L.c[i * 3 + 2]; mat = L.m[i];
          if (intro) age = (t - this.lilyArrive[i]) * INTRO_SECONDS;
        } else if (id < fb) {
          const q = id - sb, l = (q / ST.count) | 0, j = q - l * ST.count, k = l * 12;
          const x = ST.n[j * 3], y = ST.n[j * 3 + 1], z = ST.n[j * 3 + 2];
          nx = lm[k] * x + lm[k + 1] * y + lm[k + 2] * z;
          ny = lm[k + 3] * x + lm[k + 4] * y + lm[k + 5] * z;
          nz = lm[k + 6] * x + lm[k + 7] * y + lm[k + 8] * z;
          r = ST.c[j * 3]; g = ST.c[j * 3 + 1]; b = ST.c[j * 3 + 2]; mat = STAMEN_M;
          if (intro) age = (t - this.stamenArrive[l]) * INTRO_SECONDS;
        } else {
          const j = id - fb;
          nx = B.nrm[j * 3]; ny = B.nrm[j * 3 + 1]; nz = B.nrm[j * 3 + 2];
          r = B.color[j * 3]; g = B.color[j * 3 + 1]; b = B.color[j * 3 + 2]; mat = WING_M;
        }
        const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        // View direction rebuilt from the pixel and its depth.
        const depth = zb[p], sc = focal / depth;
        const X = ((p % bw) + 0.5 - cx) / sc, Y = (cyc - ((p / bw) | 0) - 0.5) / sc - H;
        const vl = Math.sqrt(X * X + Y * Y + depth * depth);
        const vx = -X / vl, vy = -Y / vl, vz = depth / vl;
        let facing = nx * vx + ny * vy + nz * vz;
        if (facing < 0) { nx = -nx; ny = -ny; nz = -nz; facing = -facing; }
        const key = nx * KEY[0] + ny * KEY[1] + nz * KEY[2];
        const diffuse = Math.max((key + 0.35) / 1.35, 0);
        const rimD = Math.max(nx * RIM[0] + ny * RIM[1] + nz * RIM[2], 0) * (1 - facing) * (1 - facing);
        let hx = KEY[0] + vx, hy = KEY[1] + vy, hz = KEY[2] + vz; const hl = Math.sqrt(hx * hx + hy * hy + hz * hz);
        let mirror = Math.max((nx * hx + ny * hy + nz * hz) / hl, 0);
        const amb = AMBIENT[mat], light = amb + (1.10 - amb) * diffuse + 0.30 * rimD;
        r *= light; g *= light; b *= light;
        if (mat === LILY_M || mat === DEW_M) {
          const sh = Math.min(Math.max(1.05 - light, 0), 0.5) * 2;
          r *= 1 + sh * sr; g *= 1 + sh * sg; b *= 1 + sh * sbb;
        }
        const m2 = mirror * mirror, m4 = m2 * m2, m8 = m4 * m4, m16 = m8 * m8;
        const spec = 255 * SHINE[mat] * m16 * m8;
        r += spec; g += spec; b += spec;
        // Contact outline: darken where a neighbour sits clearly in front.
        const x0 = p % bw;
        let near = depth;
        if (x0 > 0 && zb[p - 1] < near) near = zb[p - 1];
        if (x0 < bw - 1 && zb[p + 1] < near) near = zb[p + 1];
        if (p >= bw && zb[p - bw] < near) near = zb[p - bw];
        if (p + bw < n && zb[p + bw] < near) near = zb[p + bw];
        let k = (1 - OUTLINE * smooth(0.10, 0.50, depth - near)) * BRIGHTNESS;
        r *= k; g *= k; b *= k;
        if (mat === DEW_M) {
          const glint = smooth(0.90, 0.985, mirror);
          r += (255 - r) * glint; g += (255 - g) * glint; b += (255 - b) * glint;
        }
        if (age < 3) { // freshly arrived points flash white, as in the original intro
          const f = 0.7 * Math.exp(-Math.max(age, 0) / INTRO_GLOW);
          r += (255 - r) * f; g += (244 - g) * f; b += (248 - b) * f;
        }
        px[p] = 0xff000000 | (Math.min(b, 255) << 16) | (Math.min(g, 255) << 8) | Math.min(r, 255);
      }
      this._closeGaps();
    }

    // Fill one-pixel see-through gaps between neighbours on the same surface (like _close_gaps).
    _closeGaps() {
      const { bw, bh, zb, px, tmp } = this;
      tmp.set(px);
      for (let y = 1; y < bh - 1; y++) for (let x = 1; x < bw - 1; x++) {
        const p = y * bw + x, z = zb[p];
        let a = p - 1, b = p + 1;
        let za = zb[a], zc = zb[b];
        if (!(z > Math.max(za, zc) + 0.09 && Math.abs(za - zc) < 0.16)) {
          a = p - bw; b = p + bw; za = zb[a]; zc = zb[b];
          if (!(z > Math.max(za, zc) + 0.09 && Math.abs(za - zc) < 0.16)) continue;
        }
        const u = px[a], v = px[b];
        tmp[p] = 0xff000000 | ((((u >>> 16) & 255) + ((v >>> 16) & 255)) >> 1) << 16 |
          ((((u >>> 8) & 255) + ((v >>> 8) & 255)) >> 1) << 8 | (((u & 255) + (v & 255)) >> 1);
      }
      px.set(tmp);
    }

    // Intro dust: a sample of points flies from the butterfly's trail to where it belongs.
    _dust(t) {
      const { bw, bh, px, focal, cx } = this, cyc = this.cy, D = CAMERA_DISTANCE, H = CENTER_HEIGHT;
      const [m00, m01, m02, m10, m11, m12, m20, m21, m22] = this._m;
      const L = this.L, cv = this.curves, lm = this.lm;
      const ct = Math.cos(CAMERA_TILT), st = Math.sin(CAMERA_TILT);
      for (let k = 0; k < this.dots.length; k++) {
        const id = this.dots[k];
        const a = id < this.NS ? this.arrive[id] : this.lilyArrive[id - this.NS];
        const prog = 1 + (t - a) / INTRO_FLIGHT;
        if (prog <= 0 || prog >= 1) continue;
        let X, Y, Z, r, g, b;
        if (id < this.NS) {
          const x = this.P[id * 3], y = this.P[id * 3 + 1], z = this.P[id * 3 + 2];
          X = m00 * x + m01 * y + m02 * z; Y = m10 * x + m11 * y + m12 * z; Z = m20 * x + m21 * y + m22 * z;
          r = this.C[id * 3]; g = this.C[id * 3 + 1]; b = this.C[id * 3 + 2];
        } else {
          const i = id - this.NS, l = L.lily[i], q = l * 12, key = L.row[i] * (STEPS + 1) + L.step[i], sz = L._sz[l];
          const lift = L.lift[i];
          const radial = (cv.r[key] - lift * cv.cos[key]) * sz, height = (cv.h[key] + lift * cv.sin[key]) * sz;
          const across = L.across[i] * (0.55 + 0.45 * this.bloom[l]) * sz, c = L.cphi[i], s = L.sphi[i];
          const lx = radial * c - across * s, lz = radial * s + across * c;
          X = lm[q] * lx + lm[q + 1] * height + lm[q + 2] * lz + lm[q + 9];
          Y = lm[q + 3] * lx + lm[q + 4] * height + lm[q + 5] * lz + lm[q + 10];
          Z = lm[q + 6] * lx + lm[q + 7] * height + lm[q + 8] * lz + lm[q + 11];
          r = L.c[i * 3]; g = L.c[i * 3 + 1]; b = L.c[i * 3 + 2];
        }
        const sc = focal / (D - Z), tx = cx + sc * X, ty = cyc - sc * (Y + H);
        const S = this.dotStart, s0 = focal / (D - S[k * 3 + 2]);
        const sx = cx + s0 * S[k * 3], sy = cyc - s0 * (S[k * 3 + 1] + H);
        const e = prog * prog * (3 - 2 * prog), arc = Math.sin(Math.PI * prog) / this.unit;
        const fx = sx * (1 - e) + tx * e + this.dotDrift[k * 2] * arc;
        const fy = sy * (1 - e) + ty * e + this.dotDrift[k * 2 + 1] * arc;
        if (fx < 0 || fy < 0 || fx >= bw || fy >= bh) continue;
        const peak = Math.max(r, g, b, 1), boost = Math.max(1, 185 / peak), d = 0.85 * Math.pow(1 - prog, 1.5);
        r = r * boost + (DUST[0] - r * boost) * d; g = g * boost + (DUST[1] - g * boost) * d; b = b * boost + (DUST[2] - b * boost) * d;
        px[(fy | 0) * bw + (fx | 0)] = 0xff000000 | (Math.min(b, 255) << 16) | (Math.min(g, 255) << 8) | Math.min(r, 255);
      }
    }
  }

  BouquetRenderer.INTRO_SECONDS = INTRO_SECONDS;
  BouquetRenderer.ASPECT = (2 * BOX_X) / (BOX_TOP + BOX_BOTTOM);
  window.BouquetRenderer = BouquetRenderer;
})();
