/* Motor sesi üretimi: silindir ateşleme sırası, egzoz borusu, susturucu, emme ve gaz türbülansı hesaplanır.
   Her devir katmanı tam motor çevrimi uzunluğundadır; döngü dikişsizdir ve katmanlar aynı krank açısında kalır */
'use strict';
(function (root) {
  const SR = 32000, TAU = Math.PI * 2;
  /* f: ateşleme açıları (720° çevrim), b: egzoz kolu, L: boru (m), D: egzoz sertliği, mf: susturucu kesimi, in: emme, tb: turbo, pop: geri tepme */
  const even = (n, b) => ({ f: Array.from({ length: n }, (_, i) => i * 720 / n), b });
  const P = {
    v8: { ...even(8, [0, 1, 1, 0, 1, 0, 0, 1]), L: [2.5, 2.72], D: 1.5, mf: 1500, in: .5, tb: 0, pop: .7, w: 1.25, red: 6600, idle: 780 },
    flatv8: { ...even(8, [0, 1, 0, 1, 0, 1, 0, 1]), L: [1.75, 1.83], D: 1.9, mf: 2700, in: .6, tb: .6, pop: 1, w: .9, red: 8300, idle: 1000 },
    v6t: { ...even(6, [0, 1, 0, 1, 0, 1]), L: [2.0, 2.16], D: 1.7, mf: 1900, in: .45, tb: 1, pop: 1, w: 1.05, red: 7200, idle: 900 },
    i6t: { ...even(6, [0, 0, 0, 0, 0, 0]), L: [2.3, 2.3], D: 1.6, mf: 2100, in: .5, tb: 1, pop: .9, w: 1, red: 7400, idle: 850 },
    v10: { ...even(10, [0, 1, 0, 1, 0, 1, 0, 1, 0, 1]), L: [1.6, 1.7], D: 1.8, mf: 3000, in: .7, tb: 0, pop: .8, w: .85, red: 8600, idle: 1000 },
    b4: { f: [0, 172, 360, 548], b: [0, 0, 0, 0], L: [2.6, 2.6], D: 1.7, mf: 1700, in: .5, tb: 1, pop: 1.2, w: 1.2, red: 7000, idle: 950 }
  };
  const RPM = p => { const a = [], n = 8, k = Math.pow(p.red * 1.02 / p.idle, 1 / (n - 1)); for (let i = 0; i < n; i++) a.push(p.idle * Math.pow(k, i)); return a; };
  const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const biq = (type, f, Q, g = 0) => { const w = TAU * Math.min(f, SR * .45) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * Q); let b0, b1, b2, a0 = 1 + al, a1 = -2 * c, a2 = 1 - al; if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; } else if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -1 - c; b2 = b0; } else { const A = Math.pow(10, g / 40); b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; } b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return x => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }; };
  /* çekirdek: verilen vuruş listesini sese çevirir. wrap=1: dikişsiz döngü */
  function pipe(p, N, ev, wrap, R, load) {
    const E = [new Float32Array(N), new Float32Array(N)], F = new Float32Array(N), I = new Float32Array(N), put = (A, i, v) => { if (wrap) A[(i % N + N) % N] += v; else if (i >= 0 && i < N) A[i] += v; };
    for (const e of ev) { /* egzoz açılışı: dik basınç cephesi, sönüm, arkasından piston süpürmesi */
      const ld = e.l, T = e.T * SR, r = (.00012 + .00022 * (1 - ld)) * SR * p.w, d = Math.min(.00085 * SR * p.w, T * .034) * (.8 + .4 * ld), sw = T * .25, n = Math.ceil(sw), i0 = Math.floor(e.t * SR), fr = e.t * SR - i0;
      for (let i = 0; i < n; i++) { const x = i - fr; if (x < 0) continue; const blow = x < r ? x / r : Math.exp(-(x - r) / d) * (1 - .55 * Math.sin(Math.min(1, (x - r) / (d * 3.2)) * Math.PI)), swp = Math.sin(Math.PI * x / sw); const v = e.a * (blow * (.45 + 1.05 * ld) + swp * .07); put(E[e.b], i0 + i, v); put(F, i0 + i, v); }
      const j0 = i0 + Math.round(T * .52), m = Math.ceil(T * .22); for (let i = 0; i < m; i++) put(I, j0 + i, -e.a * Math.sin(Math.PI * i / m) * (.2 + .8 * ld)); }
    const o = new Float32Array(N), nz = new Float32Array(N), no = new Float32Array(N); let q = 0; for (let i = 0; i < N; i++) { nz[i] = R() * 2 - 1; no[i] = R() * 2 - 1; }
    const D = p.L.map(l => Math.max(8, Math.round(2 * l / 470 * SR))), B = D.map(d => new Float32Array(d)), pt = [0, 0], lpz = [0, 0], hd = [Math.round(.0011 * SR), Math.round(.0016 * SR)], ref = -.52 - .10 * load, H = [new Float32Array(64), new Float32Array(64)];
    const m1 = biq('lp', p.mf * (1.0 + .9 * load), .7), m2 = biq('pk', 210, .8, 3), m3 = biq('pk', 480, .9, 5), m4 = biq('pk', 1150, .9, 3.5 + 3 * load), m5 = biq('hp', 70, .7), nb = biq('bp', 1700, .45), ib = biq('bp', 430, 1.1), ib2 = biq('bp', 980, 1.4), mb = biq('hp', 3200, .7), top = biq('lp', 3200 + 2300 * load, .7), top2 = biq('lp', 4200 + 2600 * load, .6);
    let fl = 0, y1 = 0, dc = 0; const P2 = wrap ? 2 : 1; for (let ps = 0; ps < P2; ps++) for (let i = 0; i < N; i++) {
      const f = F[i]; fl += (f - fl) * .12; const tur = nz[i] * fl * (.05 + .13 * load); let s = 0;
      for (let b = 0; b < 2; b++) { const u = B[b], k = pt[b], back = u[k]; lpz[b] += (back - lpz[b]) * .46; const h = H[b], hi = i & 63, x = E[b][i] + tur * .5 + ref * lpz[b]; const xx = x + .22 * h[(i - hd[b] + 64) & 63]; h[hi] = x; u[k] = xx; pt[b] = k + 1 === D[b] ? 0 : k + 1; s += xx + ref * lpz[b] * .6; }
      dc += (s - dc) * .002; s -= dc; /* yüksek basınçta dalga dikleşir: hırıltı */ s = Math.tanh(s * p.D * (.55 + .75 * load)) ; const rad = s - .86 * y1; y1 = s;
      let v = m1(s * .62 + rad * .9); v = m4(m3(m2(v))) + rad * (.05 + .16 * load); v += nb(nz[i] * fl) * (.14 + .22 * load); const iv = I[i]; v += (ib(iv) * 1.6 + ib2(iv + no[i] * Math.abs(iv) * .7) * 1.4) * p.in * (.25 + load); q += (Math.abs(f) - q) * .02; v += mb(no[i]) * (.004 + .014 * Math.min(1, fl)) * (1 + load);
      v = top2(top(m5(v))); if (ps === P2 - 1) o[i] = v; }
    return o;
  }
  const norm = (a, g) => { let s = 0, m = 0; for (const v of a) s += v * v; const k = g / Math.sqrt(s / a.length + 1e-9); for (let i = 0; i < a.length; i++) { a[i] = Math.tanh(a[i] * k * .9) / .9; m = Math.max(m, Math.abs(a[i])); } return a; };
  function layer(p, rpm, load, seed) {
    const R = rng(seed), cyc = Math.max(8, Math.round(1.25 * rpm / 120)), T = 120 / rpm, N = Math.round(cyc * T * SR), Tc = N / SR / cyc, ev = [], cg = p.f.map(() => 1 + (R() - .5) * .14), cd = p.f.map(() => (R() - .5) * .0005); const wob = load > .5 ? .10 : rpm < 1600 ? .24 : .42;
    for (let c = 0; c < cyc; c++) p.f.forEach((a, i) => { let am = cg[i] * (1 + (R() - .5) * wob); if (load < .5 && rpm > 2600 && R() < .07) am *= 1.5; ev.push({ t: (c + a / 720) * Tc + cd[i] + (R() - .5) * Tc * .006 * (1 + (load < .5 ? 1.2 : 0)), T: Tc, a: am, b: p.b[i], l: load }); });
    return norm(pipe(p, N, ev, 1, R, load), .17);
  }
  /* egzoz patlaması: aynı borudan geçer */
  const pop = (p, sd) => { const R = rng(sd), N = SR * .30 | 0, ev = [{ t: .004, T: .03, a: 2.6 + R(), b: 0, l: 1 }, { t: .012 + R() * .02, T: .03, a: 1.2 + R(), b: 1, l: .9 }]; const o = pipe(p, N, ev, 0, R, 1); for (let i = 0; i < N; i++) o[i] *= Math.exp(-i / SR * 16) * Math.min(1, (N - i) / 400); return norm(o, .16); };
  /* çalıştırma: marş, ilk ateşleme, devir sıçraması, rölanti */
  function start(p) {
    const R = rng(77), N = SR * 2.2 | 0, ev = [], rp = t => t < .62 ? 230 + 40 * Math.sin(t * 38) : t < 1.0 ? 230 + (p.red * .42 - 230) * Math.pow((t - .62) / .38, .7) : p.idle * 1.15 + (p.red * .42 - p.idle * 1.15) * Math.exp(-(t - 1.0) * 3.4); let th = 0, k = 0, c = 0; for (let i = 0; i < N; i++) { const t = i / SR, r = rp(t); th += r * 6 / SR; if (th >= 720) { th -= 720; k = 0; c++; } while (k < p.f.length && th >= p.f[k]) { const on = t > .6; ev.push({ t, T: 120 / Math.max(r, 500), a: (on ? 1 : .16) * (1 + (R() - .5) * .3), b: p.b[k], l: on ? .75 - .5 * Math.min(1, Math.max(0, t - 1) * 2) : .1 }); k++; } }
    const o = norm(pipe(p, N, ev, 0, R, .55), .15), b1 = biq('bp', 900, 3), b2 = biq('bp', 2300, 5); let ph = 0; for (let i = 0; i < N; i++) { const t = i / SR; if (t < .68) { const f = 210 + 26 * Math.sin(t * 38); ph += TAU * f / SR; const e = Math.min(1, t * 40) * Math.min(1, (.68 - t) * 16), s = Math.sin(ph) + .6 * Math.sin(ph * 3.02) + .5 * Math.sin(ph * 7.1) + (R() - .5) * 1.4; o[i] += (b1(s) * .16 + b2(s) * .10) * e * (.75 + .25 * Math.sin(t * 38)); } o[i] *= Math.min(1, (N - i) / (SR * .45)); } return o;
  }
  /* gazlama: rölantiden iki gaz, kesiciye yakın tepe, düşüş */
  function rev(k) {
    const N = SR * 2.1 | 0, sm = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); }, pr = t => .06 * (1 - sm(0, .1, t)) + .52 * sm(.05, .26, t) - .30 * sm(.30, .58, t) + .72 * sm(.60, .98, t) - .60 * sm(1.14, 1.95, t), ld = t => t < .05 ? .2 : t < .28 ? .95 : t < .60 ? .15 : t < 1.12 ? 1 : .12, son = o => { for (let i = 0; i < N; i++) o[i] *= Math.min(1, i / 300) * (1 - sm(1.25, 2.08, i / SR)); return o; };
    if (k === 'ev') { const o = new Float32Array(N), R = rng(5), nb = biq('bp', 1400, .6); let p = 0; for (let i = 0; i < N; i++) { const t = i / SR, x = Math.max(.04, pr(t)); p += TAU * (70 + 330 * x) / SR; o[i] = (Math.sin(p) * .5 + Math.sin(p * 2.01) * .34 + Math.sin(p * 4) * .20 + Math.sin(p * 6.02) * .10) * (.25 + .75 * ld(t)) * (.4 + x) + nb(R() * 2 - 1) * .3 * x; } return son(norm(o, .13)); }
    const p = P[k] || P.v8, R = rng(177), ev = []; let th = 0, j = 0, l = .2; for (let i = 0; i < N; i++) { const t = i / SR, r = p.idle + (p.red * .97 - p.idle) * Math.max(0, pr(t)); l += (ld(t) - l) * .0016; th += r * 6 / SR; if (th >= 720) { th -= 720; j = 0; } while (j < p.f.length && th >= p.f[j]) { ev.push({ t, T: 120 / r, a: 1 + (R() - .5) * (l > .5 ? .12 : .4), b: p.b[j], l: Math.max(.12, l) }); j++; } }
    const o = norm(pipe(p, N, ev, 0, R, .85), .17); /* gaz kesilince egzoz patlamaları */ [.33, 1.20, 1.31, 1.47].forEach((t, i) => { const q = pop(p, 60 + i), a = t * SR | 0; for (let m = 0; m < q.length && a + m < N; m++) o[a + m] += q[m] * p.pop * (i ? .55 : .35); }); return son(o);
  }
  /* nitro: solenoid darbesi, basınçlı gaz tıslaması, sıvı-gaz uğultusu, kapanışta tahliye */
  function nos() {
    const R = rng(909), clk = (o, i0, g) => { for (const [f, q, a] of [[1750, 190, 1], [3380, 260, .7], [620, 120, .9]]) for (let i = 0; i < SR * .05; i++) if (i0 + i < o.length) o[i0 + i] += Math.sin(TAU * f * i / SR) * Math.exp(-i / SR * q) * a * g; };
    const gas = (N, env, wrap) => { const o = new Float32Array(N), nz = new Float32Array(N); for (let i = 0; i < N; i++) nz[i] = R() * 2 - 1; const h = biq('hp', 1500, .6), j1 = biq('bp', 4300, 1.5), j2 = biq('bp', 7600, 2.1), j3 = biq('bp', 2500, 1.7), lo = biq('lp', 170, .8), md = biq('bp', 520, .8); let s1 = 0, s2 = 0, f1 = 0, f2 = 0, z = 1; for (let ps = 0; ps < (wrap ? 2 : 1); ps++) for (let i = 0; i < N; i++) { if (!(i % 64)) { s1 = nz[(i * 7 + 13) % N]; s2 = nz[(i * 3 + 401) % N]; } f1 += (s1 - f1) * .0016; f2 += (s2 - f2) * .006; const t = i / SR, e = env(t), n = nz[i], tr = 1 + f1 * .9 + f2 * .6; o[i] = (h(n) * .34 + j1(n) * (1.25 + f1 * 2.2) + j2(n) * .75 + j3(n) * (.55 + f2)) * tr * e.h + (lo(n) * 5.2 + md(n) * 1.1) * (1 + f1 * 2) * e.l; } return o; };
    const N1 = SR * 1.1 | 0, on = gas(N1, t => ({ h: Math.min(1, t / .010) * (.55 + 1.15 * Math.exp(-t * 6.5)) * Math.min(1, (1.1 - t) / .55), l: Math.min(1, t / .09) * (1.25 * Math.exp(-t * 3.2) + .2) * Math.min(1, (1.1 - t) / .55) }), 0); clk(on, 0, .5); clk(on, SR * .021 | 0, .22);
    const lp = gas(SR * 2.3 | 0, () => ({ h: .55, l: .62 }), 1);
    const N3 = SR * .75 | 0, off = gas(N3, t => ({ h: Math.min(1, t / .006) * (1.25 * Math.exp(-t * 7.5)), l: .3 * Math.exp(-t * 9) }), 0); clk(off, 0, .42); for (let i = 0; i < 600; i++) off[N3 - 1 - i] *= i / 600;
    const sc = (a, g) => { let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); for (let i = 0; i < a.length; i++) a[i] *= g / m; return a; }; return { on: sc(on, .85), loop: sc(lp, .5), off: sc(off, .7) };
  }
  /* turbo tahliyesi */
  const bov = () => { const R = rng(31), N = SR * .5 | 0, o = new Float32Array(N), a = biq('bp', 2100, .9), b = biq('bp', 5200, 1.2); for (let i = 0; i < N; i++) { const t = i / SR, n = R() * 2 - 1, fl = .62 + .38 * Math.sin(TAU * (34 - 22 * t) * t); o[i] = (a(n) + b(n) * .8) * Math.min(1, t / .012) * Math.exp(-t * 8) * fl * Math.min(1, (N - i) / 600); } return norm(o, .12); };
  /* elektrikli tahrik: rotor kutup tonları, redüktör dişlisi, sürücü anahtarlama gürültüsü */
  function ev(rpm, load, seed) { const R = rng(seed), k = Math.max(12, Math.round(1.6 * rpm / 60)), N = Math.round(k * 60 / rpm * SR), o = new Float32Array(N), w = TAU * k / N, H = [[1, .05], [4, .30], [8, .42], [12, .16], [16, .10], [9.5, 0], [24, .05], [37, .09], [74, .03]], nb = biq('bp', 900, .5), hs = biq('bp', 5200, 3); const nz = new Float32Array(N); for (let i = 0; i < N; i++) nz[i] = R() * 2 - 1; const am = Array.from({ length: 9 }, () => R() * TAU); for (let ps = 0; ps < 2; ps++) for (let i = 0; i < N; i++) { let s = 0; const lf = Math.sin(TAU * 2 * i / N), l2 = Math.sin(TAU * 5 * i / N + 1); for (let j = 0; j < H.length; j++) { const [h, a] = H[j]; if (!a || h * rpm / 60 > 9000) continue; s += Math.sin(w * h * i + am[j] + .25 * lf * (j & 1)) * a * (1 + .18 * (j & 1 ? lf : l2)) * (h > 20 ? .6 + .6 * load : 1); } o[i] = Math.tanh(s * (1 + .6 * load)) * .8 + nb(nz[i]) * (.10 + .10 * load) + hs(nz[i]) * .03; } return norm(o, .12); }
  const EV = { red: 15500, idle: 700 };
  /* k: motor tipi; put(ad, ham ses): parça parça teslim */
  function* build(k) { const N = nos(); yield ['nos_on', N.on]; yield ['nos_loop', N.loop]; yield ['nos_off', N.off]; if (k === 'ev') { const L = RPM(EV); for (let i = 0; i < 8; i++) for (const l of [0, 1]) yield ['e' + l + i, ev(L[i], l, 5 + i * 2 + l)]; return; } const p = P[k] || P.v8, L = RPM(p); for (let i = 7; i >= 0; i--) for (const l of [1, 0]) yield ['e' + l + i, layer(p, L[i], l ? 1 : .16, 100 + i * 2 + l)]; yield ['start', start(p)]; for (let i = 0; i < 3; i++) yield ['pop' + i, pop(p, 40 + i)]; if (p.tb) yield ['bov', bov()]; }
  const info = k => { const p = k === 'ev' ? EV : P[k] || P.v8; return { L: RPM(p), red: p.red, idle: p.idle, tb: p.tb || 0, pop: p.pop || 0, ev: k === 'ev' }; };
  root.MOTOR = { SR, build, info, rev };
  if (typeof document === 'undefined' && typeof postMessage === 'function' && typeof module === 'undefined') root.onmessage = e => { if (e.data && e.data.rev) { const a = rev(e.data.rev); root.postMessage({ rev: e.data.rev, a }, [a.buffer]); return; } for (const [n, a] of build(e.data)) root.postMessage([n, a], [a.buffer]); root.postMessage(0); };
  if (typeof module !== 'undefined') module.exports = root.MOTOR;
})(typeof self !== 'undefined' ? self : globalThis);
