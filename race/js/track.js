/* Pist: gerçek 3D merkez çizgisi (klotoid benzeri virajlar), eğim, yatış, lamba listesi */
'use strict';
const TAU = Math.PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const h2 = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
const vn = (x, y) => { const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(h2(a, b), h2(a + 1, b), u), lerp(h2(a, b + 1), h2(a + 1, b + 1), u), v); };
const fbm = (x, y, o = 4) => { let s = 0, a = .5, t = 0; for (let i = 0; i < o; i++) { s += a * vn(x, y); t += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= .5; } return s / t; };
const mkRng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* haritalar: seg = [uzunluk m, dönüş derece (+ sol), eğim %], 'T' tünel */
const MAPS = {
  akdag: { n: 'Akdağ Geçidi', wx: 'kar', seg: [[120, 0, -1], [120, 58, -3], [40, 0, -4], [130, -100, -5], [50, 0, -5], [140, 118, -5], [60, 0, -3], [130, -92, -4], [70, 0, 1], [110, 46, 3],
  ['T', 330, 28, 0], [40, 0, -2], [130, -105, -5], [60, 0, -6], [150, 150, -5], [80, 0, -5], [150, -150, -5], [70, 0, -3], [120, 78, 2], [50, 0, 4], [120, -84, 1], [60, 0, -4], [140, 112, -5], [50, 0, -4], [130, -88, -4], [170, 0, -1], [160, 0, 0]] },
  vadi: { n: 'Yeşil Vadi', wx: 'gunes', seg: [[130, 0, 1], [150, -62, 3], [60, 0, 4], [150, 96, 5], [90, 0, 3], [130, -74, 1], [170, 52, -2], [60, 0, -4], [150, -120, -5], [100, 0, -4], [150, 128, -4], [120, 0, -1], [200, -58, 2], [90, 0, 4], [140, 90, 4], [70, 0, 2], [150, -112, -1], [110, 0, -4], [180, 70, -5], [80, 0, -3], [150, -84, -2], [200, 0, 0], [160, 0, 0]] },
  kizil: { n: 'Kızıl Tepeler', wx: 'aksam', seg: [[130, 0, 0], [140, 88, 3], [50, 0, 4], [130, -118, 5], [60, 0, 4], [150, 134, 4], [70, 0, 2], [120, -70, -1], [110, 0, -4], [150, -140, -5], [60, 0, -4], [140, 104, -5], [50, 0, -2], [130, 72, 2], [90, 0, 4], [140, -126, 5], [60, 0, 3], [150, 150, 1], [80, 0, -3], [130, -92, -5], [70, 0, -4], [140, -76, -2], [170, 0, 0], [160, 0, 0]] },
  karacam: { n: 'Karaçam Geçidi', wx: 'yagmur', seg: [[130, 0, -1], [120, -72, -3], [50, 0, -4], [140, 116, -5], [60, 0, -4], [130, 64, -2], ['T', 260, -34, 0], [50, 0, 2], [140, -122, 4], [60, 0, 5], [150, 146, 4], [70, 0, 2], [130, -98, -2], [60, 0, -5], [140, -84, -5], [50, 0, -4], [150, 138, -4], [80, 0, -1], [120, -66, 3], [60, 0, 4], [140, 108, 3], [70, 0, -2], [130, -112, -4], [170, 0, -1], [160, 0, 0]] },
  sisli: { n: 'Sisli Orman', wx: 'sis', seg: [[130, 0, 1], [130, 78, 2], [60, 0, 3], [140, -108, 4], [50, 0, 3], [150, -86, 1], [70, 0, -2], [140, 132, -4], [60, 0, -5], [130, -124, -4], [60, 0, -2], [140, 94, 1], [90, 0, 3], [150, 118, 4], [50, 0, 4], [140, -142, 3], [70, 0, -1], [130, 82, -4], [60, 0, -5], [150, -128, -4], [80, 0, -2], [130, 74, 0], [180, 0, 0], [160, 0, 0]] }
};
MAPS.gece = { n: 'Yıldız Geçidi', wx: 'gece', seg: MAPS.karacam.seg };
MAPS.tunel = { n: 'Neon Tüneli', wx: 'tunel', seg: MAPS.vadi.seg };
MAPS.col = { n: 'Kızılkum Çölü', wx: 'col', seg: MAPS.vadi.seg };
MAPS.ralli = { n: 'Yosunlu Orman', wx: 'orman', seg: CFG.seg || MAPS.vadi.seg };
MAPS.festival = { n: 'Festival Alanı', wx: 'fest', seg: MAPS.vadi.seg };
const MAP = MAPS[window.__MAP || 'akdag'], WX = MAP.wx, RAL = WX === 'orman', OFR = WX === 'col' || RAL, DAY = WX === 'gunes' || OFR, SNOW = WX === 'kar', GREEN = !SNOW, LAMP = !DAY, RAIN = WX === 'yagmur', FOGGY = WX === 'sis', DUSK = WX === 'aksam', FEST = WX === 'fest', TUN = WX === 'tunel', NITE = WX === 'gece' || FEST || TUN, DIM = SNOW || RAIN || NITE, WK = NITE ? 'yagmur' : OFR ? 'gunes' : WX;
/* hava durumu: sis, ışık, gökyüzü ve görüntü ayarları */
const W = { kar: { fog: .0042, fc: [.030, .046, .082], sun: [-.42, .36, .83], sc: [.60, .74, 1.1], si: .95, hs: [.34, .46, .80], hg: [.12, .14, .20], hi: .78, sr: 26, uk: 1.5, gd: [.05, .06, .085], e: 1.12, dy: 0, re: .55, pe: 1.7, ge: 1.0, hd: 2500, bm: 1, lk: 1 },
  gunes: { fog: .0013, fc: [.52, .66, .84], sun: [-.55, .52, .55], sc: [1.0, .90, .74], si: 5.2, hs: [.62, .78, 1.0], hg: [.30, .30, .18], hi: 1.35, sr: 48, uk: 1, gd: [.16, .17, .13], e: .86, dy: 1, re: .55, pe: 1, ge: .8, hd: 0, bm: 0, lk: 0 },
  aksam: { fog: .0024, fc: [.62, .30, .19], sun: [-.62, .15, .77], sc: [1.0, .50, .20], si: 6.6, hs: [.55, .47, .72], hg: [.34, .19, .11], hi: 1.05, sr: 48, uk: 1, gd: [.13, .085, .055], e: .98, dy: .75, re: .75, pe: 1.25, ge: 1, hd: 500, bm: .25, lk: .42 },
  yagmur: { fog: .0042, fc: [.034, .048, .068], sun: [.35, .80, .30], sc: [.42, .56, .80], si: .75, hs: [.28, .40, .62], hg: [.09, .11, .12], hi: 1.05, sr: 26, uk: 1.6, gd: [.03, .04, .05], e: 1.22, dy: 0, re: 1.15, pe: 1.7, ge: 1.1, hd: 2600, bm: 1.25, lk: 1.45 },
  gece: { fog: .0027, fc: [.020, .031, .062], sun: [-.42, .46, .78], sc: [.60, .73, 1.05], si: 1.5, hs: [.30, .41, .72], hg: [.10, .12, .14], hi: 1.05, sr: 26, uk: 1.35, gd: [.035, .045, .06], e: 1.2, dy: 0, re: .55, pe: 1.7, ge: 1.0, hd: 2600, bm: .8, lk: 1.25 },
  col: { fog: .0017, fc: [.74, .60, .45], sun: [-.78, .44, -.30], sc: [1.0, .82, .60], si: 6.0, hs: [.50, .62, .90], hg: [.42, .27, .15], hi: 1.15, sr: 40, uk: 1, gd: [.34, .21, .11], e: .84, dy: 1, re: .5, pe: 1, ge: .8, hd: 0, bm: 0, lk: 0 },
  orman: { fog: .0011, fc: [.46, .60, .72], sun: [-.52, .56, .42], sc: [1.0, .88, .68], si: 5.4, hs: [.56, .74, .84], hg: [.20, .20, .11], hi: 1.12, sr: 40, uk: 1, gd: [.10, .12, .07], e: .92, dy: 1, re: .5, pe: 1, ge: .8, hd: 0, bm: 0, lk: 0 },
  tunel: { fog: .0036, fc: [.034, .014, .062], sun: [.12, .96, .22], sc: [.80, .76, 1.0], si: .8, hs: [.40, .32, .66], hg: [.30, .20, .44], hi: .62, sr: 22, uk: 1, gd: [.05, .03, .07], e: 1.1, dy: 0, re: .30, pe: 1.7, ge: 1.0, hd: 1700, bm: .22, lk: 1 },
  fest: { fog: .0021, fc: [.036, .015, .062], sun: [-.42, .52, .74], sc: [.62, .52, 1.0], si: .9, hs: [.44, .26, .74], hg: [.24, .10, .26], hi: 1.1, sr: 26, uk: 1.35, gd: [.06, .03, .07], e: 1.12, dy: 0, re: .9, pe: 1.9, ge: 1.1, hd: 2100, bm: .55, lk: 1.05 },
  sis: { fog: .0066, fc: [.46, .52, .56], sun: [-.45, .46, .60], sc: [.95, .92, .84], si: .95, hs: [.70, .78, .84], hg: [.24, .27, .22], hi: 1.55, sr: 40, uk: 1, gd: [.16, .18, .17], e: .84, dy: .85, re: .8, pe: 1, ge: .8, hd: 900, bm: .5, lk: .5 } }[WX];
/* off-road: rampa, kum tepesi, tümsek, su yatağı, çamur ve kanyon; hepsi yol boyu (s) ve yana (d) göre tek yükseklik işlevi */
const OFF = RAL ? (() => {
  const JP = [[668, 13, 1.0], [958, 12, .8], [3135, 17, 1.75], [4775, 18, 1.95]].map(a => ({ lip: a[0], L: a[1], h: a[2], kol: [{ d: 0, w: 8, x2: 0 }] })), WH = [[1590, 1640, .13, 10], [4336, 4386, .15, 10]], SU = [{ a: 458, b: 500, dep: .62 }, { a: 3818, b: 3866, dep: .70 }, { a: 2318, b: 2372, dep: .55, or: 1 }], CM = [[440, 518], [1112, 1208], [2060, 2225], [2300, 2385], [2990, 3052], [3535, 3622], [3805, 3880], [4462, 4560]], TS = [[1250, 1305], [2490, 2575], [4242, 4325]];
  const mk = (L, e) => s => { let v = 0; for (const [a, b] of L) v = Math.max(v, sstep(a - e, a + e, s) * (1 - sstep(b - e, b + e, s))); return v; }, camur = mk(CM, 11), tas = mk(TS, 12), duz = mk([[0, 110], [450, 508], [2310, 2380], [3810, 3872], [5000, 5600]], 14), suda = s => { for (const o of SU) if (s > o.a - 5 && s < o.b + 5) return o; return null; };
  const J = (s, d) => { const ad = Math.abs(d), en = 1 - sstep(6.2, 9.5, ad), iz = .05 + .13 * camur(s); let h = (vn(s / 27, 5.5) - .5) * 1.15 * (1 - duz(s)) + ((vn(s / 8, d / 3.2 + 40) - .5) * .15 + (vn(s / 3.1, d / 1.9 + 9) - .5) * .035) * (1 - .6 * duz(s));
    /* iki teker izi, kenarda toprak sırtı */ const c = (vn(s / 60, 2.5) - .5) * 1.8; h -= iz * (Math.exp(-Math.pow((Math.abs(d - c) - 1.0) / .34, 2))); h += .30 * sstep(5.3, 6.6, ad) * (1 - sstep(6.6, 8.6, ad)) * (.5 + .9 * vn(s / 7, d > 0 ? 3 : 7)); h += tas(s) * (vn(s / 2.2, d / 1.7) - .42) * .20;
    for (const o of JP) { const x = s - o.lip; if (x < -o.L || x > 52) continue; const k = o.h / 2.5; h += en * (x <= 0 ? o.h * Math.pow((x + o.L) / o.L, 1.55) : o.h * (1 - .60 * sstep(0, 5.5, x) - .40 * sstep(18, 18 + 26 * k, x))); }
    for (const [a, b, m, w] of WH) if (s > a && s < b) h += en * m * (1 - Math.cos((s - a) / w * TAU)) * sstep(a, a + w, s) * (1 - sstep(b - w, b, s));
    for (const o of SU) if (s > o.a - 2 && s < o.b + 2) h -= o.dep * sstep(o.a - 2, o.a + 10, s) * (1 - sstep(o.b - 10, o.b + 2, s)) * (1 - sstep(9.4, 12.4, ad)) * (o.or ? lerp(1, (.18 + (vn(s / 3.6, d / 2.0 + 3) - .5) * .30) / o.dep, 1 - sstep(3.4, 5.4, ad)) : 1);
    return h; };
  return { JP, WH, CR: [], SU, KN: [], kanyon: () => 0, camur, suda, J };
})() : OFR ? (() => {
  const o0 = [[0, 8]], SOL = [[5.1, 2.9]], SAG = [[-5.1, 2.9]], IK = x => [[5.3, 2.7, x > 0], [-5.3, 2.7, x < 0]], JP = [[330, 18, 2.5, o0], [738, 16, 2.1, SOL], [1106, 18, 2.8, SAG], [2222, 16, 2.2, SOL], [2722, 19, 3.0, IK(1)], [3318, 16, 2.4, SAG], [3420, 18, 2.8, SOL], [4070, 17, 2.1, IK(-1)], [4748, 22, 3.8, o0]].map(a => ({ lip: a[0], L: a[1], h: a[2], kol: a[3].map(k => ({ d: k[0], w: k[1], x2: k[2] ? 1 : 0 })) })), WH = [[632, 696, .24, 16]], CR = [[1645, 74, 6.4], [1752, 84, 7.6], [4588, 84, 8.2]], SU = [{ a: 994, b: 1036, dep: .86 }, { a: 2606, b: 2674, dep: 1.0 }, { a: 2084, b: 2140, dep: .95, or: 1 }, { a: 3912, b: 3976, dep: 1.0, or: 1 }], CM = [[970, 1060], [2585, 2695], [2080, 2144], [3904, 3984]], KN = [[2030, 2330]], TS = [[2156, 2192]];
  const mk = (L, e) => s => { let v = 0; for (const [a, b] of L) v = Math.max(v, sstep(a - e, a + e, s) * (1 - sstep(b - e, b + e, s))); return v; }, kanyon = mk(KN, 34), camur = mk(CM, 12), tas = mk(TS, 14), duz = mk([[0, 120], [970, 1062], [2580, 2700], [2070, 2152], [3895, 3995], [4985, 5600]], 18), suda = s => { for (const o of SU) if (s > o.a - 5 && s < o.b + 5) return o; return null; };
  const J = (s, d) => { const ad = Math.abs(d), en = 1 - sstep(9.5, 14, ad); let h = (vn(s / 34, 5.5) - .5) * 1.9 * (1 - duz(s)) + ((vn(s / 11, d / 4.5 + 40) - .5) * .17 + (vn(s / 4.5, d / 2.6 + 9) - .5) * .03) * (1 - .6 * duz(s));
    /* tekerlek izleri ve kenarda birikmiş toprak */ h += .34 * sstep(8.6, 10.8, ad) * (1 - sstep(10.8, 14, ad)) * (.6 + .8 * vn(s / 9, d > 0 ? 3 : 7)); h += tas(s) * (vn(s / 3.4, d / 2.2) - .42) * .22;
    for (const o of JP) { const x = s - o.lip; if (x < -o.L || x > 58) continue; let en = 0; const k = o.h / 2.5; for (const q of o.kol) en = Math.max(en, q.w > 6 ? 1 - sstep(9.5, 14, ad) : 1 - sstep(q.w, q.w + 1.7, Math.abs(d - q.d))); h += en * (x <= 0 ? o.h * Math.pow((x + o.L) / o.L, 1.55) : o.h * (1 - .60 * sstep(0, 5.5, x) - .40 * sstep(24, 24 + 26 * k, x))); }
    for (const [a, b, m, w] of WH) if (s > a && s < b) h += en * m * (1 - Math.cos((s - a) / w * TAU)) * sstep(a, a + w, s) * (1 - sstep(b - w, b, s));
    for (const [a, L, m] of CR) if (s > a && s < a + L) { const t = (s - a) / L; h += m * sstep(0, .60, t) * (1 - sstep(.60, 1, t)) * (1 - .45 * sstep(9, 17, ad)); }
    for (const o of SU) if (s > o.a - 2 && s < o.b + 2) h -= o.dep * sstep(o.a - 2, o.a + 11, s) * (1 - sstep(o.b - 11, o.b + 2, s)) * (1 - sstep(16.5, 21, ad)) * (o.or ? lerp(1, (.20 + (vn(s / 3.6, d / 2.0 + 3) - .5) * .34 + .10 * Math.exp(-Math.pow((ad - .95) / .3, 2))) / o.dep, 1 - sstep(4.4, 7.0, ad + (vn(s / 7, d > 0 ? 2 : 6) - .5) * 1.6)) : 1);
    return h; };
  return { JP, WH, CR, SU, KN, kanyon, camur, suda, J };
})() : null;
/* tünelin 500 m'lik renk bölgeleri */
const NEZ = [[1, .10, .62], [.08, .62, 1], [.58, .16, 1], [1, .38, .06], [.12, 1, .55]];
const TNL_GL = `vec3 zc(float z){z=mod(z,5.);return z<1.?vec3(1.,.10,.62):z<2.?vec3(.08,.62,1.):z<3.?vec3(.58,.16,1.):z<4.?vec3(1.,.38,.06):vec3(.12,1.,.55);}
  float nl(float x,float c,float h,float w){return (1.-smoothstep(h,h+w*2.,abs(x-c)))*min(1.,(h+.01)/(h*.6+w*.7));}
  vec3 hu(float h){return clamp(abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.);}
  /* s yol boyu, d yan, h yükseklik, K viraj; w,ws bulanıklık; gl yumuşak ışıma */
  vec3 neT(float s,float d,float h,float K,float w,float ws,out vec3 gl){float zf=s/500.,z=floor(zf),b=smoothstep(.95,1.,fract(zf)),t=uTime;vec3 A=mix(zc(z),zc(z+1.),b),B=mix(zc(z+1.),zc(z+2.),b),c=vec3(0.);float wl=step(h,3.45),cl=1.-wl,ad=abs(d);
    c+=A*nl(h,.40,.030,w)*wl*6.;c+=B*nl(h,1.20,.018,w)*wl*(.5+2.2*pow(.5+.5*sin(s*.26-t*9.),4.))*2.6;c+=A*nl(h,3.34,.045,w)*6.;
    float lb=step(fract(s/10.),.46);c+=vec3(1.,.93,1.)*nl(ad,2.6,.16,w)*cl*mix(lb,.46,smoothstep(1.,6.,ws))*4.6;c+=B*nl(ad,5.5,.035,w)*cl*5.;
    float rk=floor(s/25.),r=abs(fract(s/25.)-.5)*25.,wv=.35+2.2*pow(.5+.5*cos(rk*.8-t*3.2),8.);c+=mix(A,B,.5+.5*sin(rk*1.7))*nl(r,0.,.10,ws)*wv*4.2*step(.29,h);
    float cv=smoothstep(.0036,.0060,abs(K))*step(0.,-K*d),gr=step(fract(s/125.),.14)*(1.-cv)*step(abs(K),.0036),v=abs(h-2.26)/.60,x=fract(s/2.1+v*.40),ar=step(v,1.)*wl*(1.-smoothstep(.17,.17+ws*.9+.02,abs(x-.5)))*mix(1.,.4,smoothstep(.6,3.,ws));float ch=.35+1.5*pow(.5+.5*sin(floor(s/2.1+v*.40)*.75-t*9.),3.);
    c+=mix(mix(vec3(1.,.42,.05),vec3(1.,.10,.42),.5+.5*sin(s*.03)),B,gr)*ar*max(cv,gr)*ch*4.4;c*=1.-.0*cv;
    float sm=smoothstep(46.,38.,abs(mod(s,1250.)-880.));vec2 gp=abs(fract(vec2(s*1.4,d*1.4))-.5);c+=hu(s*.018-t*.22+sin(d*.5+t)*.12)*(.35+.65*pow(.5+.5*sin(s*.21+d*.55*sin(t*.4)-t*4.),3.))*smoothstep(.46,.36,max(gp.x,gp.y))*cl*sm*1.5;
    gl=A*(exp(-abs(h-.40)*2.6)*.55+exp(-abs(h-3.34)*1.7)*.75)+B*exp(-abs(ad-5.5)*1.2)*cl*.45+vec3(.9,.85,1.)*exp(-abs(ad-2.6)*.9)*cl*.35+mix(A,B,.5)*exp(-r*.55)*wv*.30;return c;}`;
const ROAD = (() => {
  const STEP = 2, HW = 6.5, WALL = 7.7;
  /* istenen mesafeye kadar harita bölümleri tekrar eder; tünel bir kez */ const SEG = [], KM = Math.max(1, CFG.km || 3) * 1000 + 216, TAIL = MAP.seg.slice(-2); if (CFG.seg) SEG.push(...CFG.seg); /* bölüme özel pist */ else { let s = 0, k = 0; const B = MAP.seg.slice(0, -2); while (s < KM - 330) { let q = B[k % B.length]; if (q[0] === 'T' && k >= B.length) q = q.slice(1); SEG.push(q); s += q[0] === 'T' ? q[1] : q[0]; k++; } SEG.push(...TAIL); }
  const L = []; let t0 = -999, t1 = -999, len = 0;
  SEG.forEach(a => { const tun = a[0] === 'T'; if (tun) { a = a.slice(1); t0 = len; t1 = len + a[0]; } L.push({ s: len, l: a[0], t: a[1] * Math.PI / 180, p: a[2] / 100 }); len += a[0]; });
  /* tur pisti: LAP metrelik halka, görüş ve mini harita için başı EXT metre yinelenir; araç yinelenen yerden fark edilmeden başa alınır */ const LOOP = CFG.laps > 1, LAP = LOOP ? Math.round(len / STEP) * STEP : 0, LN = LAP / STEP; /* rakipli tur yarışı: halka tur sayısı kadar ardışık açılır, sıralama ve mesafe tek uzun yol gibi sayılır */ const UN = LOOP && (CFG.mode === 'race' || !!CFG.endless); if (LOOP) len = LAP * (UN ? CFG.laps : 1) + 480;
  const N = Math.floor(len / STEP) + 1, X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N), TH = new Float32Array(N), K = new Float32Array(N), B = new Float32Array(N);
  const G = new Float32Array(N); let j = 0;
  for (let i = 0; i < N; i++) { if (LOOP && i % LN === 0) j = 0; const s = LOOP ? i * STEP % LAP : i * STEP; while (j < L.length - 1 && s >= L[j].s + L[j].l) j++; const g = L[j], t = (s - g.s) / g.l; K[i] = g.t / (g.l * .7) * sstep(0, .3, t) * (1 - sstep(.7, 1, t)); G[i] = g.p; }
  for (let r = 0; r < 14; r++) for (let i = 1; i < N - 1; i++) G[i] = (G[i - 1] + G[i] * 2 + G[i + 1]) / 4;
  if (LOOP) { let a = 0, m = 0; for (let i = 0; i < LN; i++) { a += K[i] * STEP; m += G[i]; } const f = Math.sign(a) * TAU / a, C = new Float32Array(LN); m /= LN; for (let i = 0; i < N; i++) { K[i] = K[i] * f; if (i < LN) C[i] = G[i] - m; } for (let q = 0; q < 14; q++) { const D = C.slice(); for (let i = 0; i < LN; i++) C[i] = (D[(i + LN - 1) % LN] + D[i] * 2 + D[(i + 1) % LN]) / 4; } m = 0; for (const v of C) m += v / LN; for (let i = 0; i < N; i++) G[i] = C[i % LN] - m; }
  let x = 0, y = 0, z = 0, th = 0;
  for (let i = 0; i < N; i++) { X[i] = x; Y[i] = y; Z[i] = z; TH[i] = th; B[i] = OFR ? clamp(K[i] * 5.5, -.085, .085) : clamp(K[i] * 2.1, -.06, .06); th += K[i] * STEP; x += Math.sin(th) * STEP; z += Math.cos(th) * STEP; y += G[i] * STEP; }
  if (LOOP) { const e = [X, Y, Z].map(A => A[LN] - A[0]); for (let i = 0; i <= LN; i++) [X, Y, Z].forEach((A, k) => { A[i] -= e[k] * i / LN; }); const w = Math.sign(TH[LN]) * TAU; for (let i = LN; i < N; i++) { X[i] = X[i - LN]; Y[i] = Y[i - LN]; Z[i] = Z[i - LN]; B[i] = B[i - LN]; TH[i] = TH[i - LN] + w; } }
  const at = s => { const f = clamp(s / STEP, 0, N - 1.001), i = f | 0, t = f - i; return { i, t }; };
  const I = (A, i, t) => A[i] + (A[i + 1] - A[i]) * t;
  /* yol yüzeyindeki nokta: d>0 sol */
  function pt(s, d, h, o) { const { i, t } = at(s), a = I(TH, i, t); o.x = I(X, i, t) + Math.cos(a) * d; o.z = I(Z, i, t) - Math.sin(a) * d; o.y = I(Y, i, t) - d * I(B, i, t) + (h || 0) + (OFR ? OFF.J(s, d) : 0); return o; }
  /* dünya konumu -> (s,d); hint indeks etrafında arar */
  function near(px, pz, hint) {
    let b = 0, bd = 1e9; const a0 = Math.max(0, hint - 12), a1 = Math.min(N - 1, hint + 12);
    for (let i = a0; i <= a1; i++) { const q = (X[i] - px) ** 2 + (Z[i] - pz) ** 2; if (q < bd) { bd = q; b = i; } }
    const a = TH[b], along = (px - X[b]) * Math.sin(a) + (pz - Z[b]) * Math.cos(a), s = clamp(b * STEP + along, 0, (N - 1.01) * STEP), { i, t } = at(s), h = I(TH, i, t);
    return { i: b, s, d: (px - I(X, i, t)) * Math.cos(h) - (pz - I(Z, i, t)) * Math.sin(h), th: h, k: I(K, i, t), y: I(Y, i, t), b: I(B, i, t) };
  }
  if (OFR) for (const o of OFF.SU) { let m = 1e9; for (let s = o.a - 6; s <= o.b + 6; s += 2) m = Math.min(m, Y[s / 2 | 0]); o.y = m - .30; }
  const inT = s => TUN || s > t0 && s < t1;
  /* yamaç tarafı (kaya duvar): işaretli pürüzsüz katsayı, + sol */
  const hill = s => { if (FEST || TUN || OFR) return 0; if (LOOP) { s %= LAP; const w = sstep(LAP - 170, LAP, s), h = q => clamp((vn(q / 95, 3.7) - .5) * 5, -1, 1); return h(s) * (1 - w) + h(s - LAP) * w; } if (s > t0 - 50 && s < t1 + 50) return 0; const v = (vn(s / 95, 3.7) - .5) * 5; return clamp(v, -1, 1); };
  /* lambalar */
  const LA = []; const p = {};
  for (let s = 14, k = 0; s < (LOOP ? LAP - 12 : len - 4); k++) {
    if (TUN) { /* bölge rengine çalan tavan ışığı */ const q = NEZ[Math.floor(s / 500) % 5], sd = k % 2 ? 1 : -1; pt(s, sd * 2.6, 5.6, p); LA.push({ s, x: p.x, y: p.y, z: p.z, sd, tun: 1, I: 23, c: [0, 1, 2].map(i => .62 * [1, .92, 1][i] + .55 * q[i]) }); s += 10; continue; }
    if (!LAMP) { pt(s, 0, -400, p); LA.push({ s, x: p.x, y: p.y, z: p.z, sd: 1, tun: 0, off: 1, I: 0, c: [0, 0, 0] }); s += 60; continue; }
    if (s > t0 - 12 && s < t0 + 6) s = t0 + 6;
    if (inT(s)) { const sd = k % 2 ? 1 : -1; pt(s, sd * 3.4, 5.55, p); LA.push({ s, x: p.x, y: p.y, z: p.z, sd, tun: 1, I: 24, c: [1, .62, .26] }); s += 9; if (s > t1 - 3) s = t1 + 16; }
    else if (FEST && k % 2) { /* neon ışık: ıslak yolda renkli yansıma */ const n = k >> 1, sd = n % 2 ? 1 : -1, c = [[1, .10, .62], [.12, .55, 1], [.55, .18, 1], [1, .36, .06]][n % 4]; pt(s, sd * 9.6, 3.9, p); LA.push({ s, x: p.x, y: p.y, z: p.z, sd, tun: 0, neon: 1, I: 74, c }); s += 13; } else { const { i } = at(s), sd = K[i] > .002 ? -1 : K[i] < -.002 ? 1 : (k % 2 ? 1 : -1); pt(s, sd * 6.1, 7.3, p); LA.push({ s, x: p.x, y: p.y, z: p.z, sd, tun: 0, I: 62 * W.lk, c: [1, .6, .27] }); s += FEST ? 13 : 29; }
  }
  const lampIdx = s => { if (LOOP) s %= LAP; let a = 0, b = LA.length - 1; if (s <= LA[0].s) return 0; if (s >= LA[b].s) return b; while (b - a > 1) { const m = a + b >> 1; LA[m].s <= s ? a = m : b = m; } return a + (s - LA[a].s) / (LA[b].s - LA[a].s); };
  return { LOOP, UN, LAP, LN, BL: LOOP ? LAP : len, BN: LOOP ? LN + 1 : N, STEP, HW, WALL, N, X, Y, Z, TH, K, B, len, t0, t1, at, pt, near, inT, hill, LA, lampIdx, FIN: LOOP ? 46 + LAP * (UN ? CFG.laps : 1) : Math.min(len - 170, 46 + (CFG.km || 3) * 1000) };
})();
if (typeof module !== 'undefined') module.exports = { ROAD };
