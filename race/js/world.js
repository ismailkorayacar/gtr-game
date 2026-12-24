/* Dünya: dokular, ortak shader parçaları, yol, arazi, tünel, bariyer, lamba, ağaç, gökyüzü */
'use strict';
const V3 = THREE.Vector3, C3 = (r, g, b) => new THREE.Color().setRGB(r, g, b);
/* ---- döşenebilir detay dokuları: RG = eğim (normal xz), B = yükseklik, A = ince gürültü ---- */
function detailTex(sz, seed, fn, amp) {
  const pn = (x, y, p, sd) => { const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const m = (q, w) => h2((q % p + p) % p + sd * 131, (w % p + p) % p + sd * 57); return lerp(lerp(m(a, b), m(a + 1, b), u), lerp(m(a, b + 1), m(a + 1, b + 1), u), v); };
  const H = new Float32Array(sz * sz), D = new Uint8Array(sz * sz * 4);
  for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) H[y * sz + x] = fn((f, s) => pn(x / sz * f, y / sz * f, f, s + seed), x, y);
  for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) {
    const g = (a, b) => H[((b + sz) % sz) * sz + (a + sz) % sz], i = (y * sz + x) * 4, c = v => clamp(Math.round(127.5 + v * 127.5), 0, 255);
    D[i] = c((g(x - 1, y) - g(x + 1, y)) * amp); D[i + 1] = c((g(x, y - 1) - g(x, y + 1)) * amp); D[i + 2] = clamp(H[y * sz + x] * 255, 0, 255); D[i + 3] = h2(x + seed * 7, y) * 255;
  }
  const t = new THREE.DataTexture(D, sz, sz); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const TX = {};
function makeTextures() {
  TX.asph = detailTex(512, 1, (n) => n(128, 1) * .45 + n(200, 2) * .35 + n(8, 3) * .2, 2.2);
  TX.snow = detailTex(512, 2, (n) => n(6, 1) * .5 + n(14, 2) * .28 + n(40, 3) * .14 + n(120, 4) * .08, 7);
  TX.rock = detailTex(512, 3, (n) => { let s = 0, a = .5, f = 5; for (let i = 0; i < 5; i++) { s += a * (1 - Math.abs(n(f, i) * 2 - 1)); a *= .5; f *= 2; } return s; }, 4);
  TX.pud = detailTex(256, 4, (n) => n(4, 1) * .55 + n(9, 2) * .3 + n(24, 3) * .15, 3);
}
/* ---- ortak uniformlar ---- */
const U = {
  uLamp: { value: null }, uLN: { value: 0 }, uAsph: { value: null }, uSnow: { value: null }, uRock: { value: null }, uPud: { value: null },
  uCar: { value: new THREE.Vector4(0, 0, 0, 0) }, uTail: { value: new THREE.Vector4(0, -99, 0, 0) }, uTime: { value: 0 }, uSkid: { value: null }
};
const GL_LAMP = `
uniform highp sampler2D uLamp;uniform int uLN;
vec3 lampSum(vec3 P,vec3 N,vec3 V,float li,vec3 alb,float ro,float f0){
  vec3 o=vec3(0.);float a2=ro*ro;a2*=a2;int b=int(floor(li));
  for(int k=-1;k<=3;k++){int i=b+k;if(i<0||i>=uLN)continue;
    vec4 A=texelFetch(uLamp,ivec2(i,0),0);vec3 C=texelFetch(uLamp,ivec2(i,1),0).rgb;
    vec3 L=A.xyz-P;float d2=dot(L,L);L*=inversesqrt(d2);float nl=max(dot(N,L),0.);
    vec3 H=normalize(L+V);float nh=max(dot(N,H),0.),lh=max(dot(L,H),.05),q=nh*nh*(a2-1.)+1.;
    float sp=a2/(3.1416*q*q)*(f0+(1.-f0)*pow(clamp(1.-lh,0.,1.),5.))/(4.*lh*lh);
    o+=C*A.w/(d2+5.)*nl*(alb*smoothstep(-.1,.75,L.y)+min(sp,6.));}
  return o;}`;
/* standart malzemeye ekleme yapan yardımcı */
function patch(m, key, o) {
  m.onBeforeCompile = s => {
    for (const k in o.u || {}) s.uniforms[k] = o.u[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + (o.vh || '')).replace('#include <project_vertex>', '#include <project_vertex>\n' + (o.v || ''));
    let f = s.fragmentShader.replace('#include <common>', '#include <common>\n' + (o.fh || ''));
    if (o.col) f = f.replace('#include <map_fragment>', '#include <map_fragment>\n' + o.col);
    if (o.rough) f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + o.rough);
    if (o.nor) f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.nor);
    if (o.li) f = f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + o.li);
    s.fragmentShader = f;
  }; m.customProgramCacheKey = () => key; return m;
}
const bakedV = { vh: 'attribute vec3 aL;varying vec3 vL;varying vec3 vWP;varying vec3 vWN;', v: `vL=aL;
#ifdef USE_INSTANCING
vWP=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;vWN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal);
#else
vWP=(modelMatrix*vec4(transformed,1.)).xyz;vWN=normalize(mat3(modelMatrix)*objectNormal);
#endif
` };
const bakedLi = 'reflectedLight.indirectDiffuse+=vL*diffuseColor.rgb;';
const bakedF = 'varying vec3 vL;varying vec3 vWP;varying vec3 vWN;';
const MAT = {};
function bakedMat(p, key) { return patch(new THREE.MeshStandardMaterial(p), 'bk' + (key || ''), { vh: bakedV.vh, v: bakedV.v, fh: bakedF, li: bakedLi }); }
/* pişmiş lamba ışığı */
const _n = new V3();
/* 32 m'lik hücre başına yakındaki lambalar */ const LC = new Map(), lampN = (a, b) => { const k = a * 100003 + b; let v = LC.get(k); if (!v) { v = ROAD.LA.filter(l => { const dx = Math.max(0, a * 32 - l.x, l.x - a * 32 - 32), dz = Math.max(0, b * 32 - l.z, l.z - b * 32 - 32); return dx * dx + dz * dz <= 2501; }); LC.set(k, v); } return v; };
function lampAt(x, y, z, nx, ny, nz, out) {
  let r = 0, g = 0, b = 0;
  for (const l of lampN(Math.floor(x / 32), Math.floor(z / 32))) { const dx = l.x - x, dz = l.z - z, dh = dx * dx + dz * dz; if (dh > 2500) continue; const dy = l.y - y, d2 = dh + dy * dy, id = 1 / Math.sqrt(d2); const nl = nx === 9 ? .5 : Math.max(0, (dx * nx + dy * ny + dz * nz) * id * .85 + .15); const e = l.I / (d2 + 5) * nl * sstep(-.25, .6, dy * id) * (1 - dh / 2500); r += e * l.c[0]; g += e * l.c[1]; b += e * l.c[2]; }
  out[0] = r; out[1] = g; out[2] = b; return out;
}
function bakeGeo(g) { const p = g.attributes.position, n = g.attributes.normal, a = new Float32Array(p.count * 3), o = [0, 0, 0]; for (let i = 0; i < p.count; i++) { lampAt(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), o); a[i * 3] = o[0]; a[i * 3 + 1] = o[1]; a[i * 3 + 2] = o[2]; } g.setAttribute('aL', new THREE.BufferAttribute(a, 3)); return g; }
/* ---- arazi yüksekliği ---- */
const TER = (() => {
  const CS = 24, M = new Map(); for (let i = 0; i < ROAD.BN; i += 2) { const k = Math.floor(ROAD.X[i] / CS) * 100003 + Math.floor(ROAD.Z[i] / CS); (M.get(k) || M.set(k, []).get(k)).push(i); }
  const R = 7, CO = [Math.cos, Math.sin];
  /* bir hücrenin komşu yol noktaları bir kez toplanır; sonuç aynı, sorgu çok daha hızlı */ const NB = new Map(), near2 = (cx, cz) => { const k = cx * 100003 + cz; let v = NB.get(k); if (v) return v; const o = []; for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { const l = M.get((cx + a) * 100003 + cz + b); if (l) for (const i of l) o.push(i); } v = { I: Int32Array.from(o), P: new Float64Array(o.length * 3) }; for (let j = 0; j < o.length; j++) { v.P[j * 3] = ROAD.X[o[j]]; v.P[j * 3 + 1] = ROAD.Z[o[j]]; v.P[j * 3 + 2] = ROAD.Y[o[j]]; } NB.set(k, v); return v; };
  function q(x, z) {
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS); let w = 0, h = 0, bd = 1e9, bi = -1;
    const nb = near2(cx, cz), P = nb.P, n = nb.I.length; for (let j = 0, k = 0; j < n; j++, k += 3) { const dx = P[k] - x, dz = P[k + 1] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = nb.I[j]; } const e = 1 / (d * d + 40); w += e; h += e * P[k + 2]; }
    if (bi < 0) return null; bd = Math.sqrt(bd); const s = bi * ROAD.STEP, a = ROAD.TH[bi], sd = (x - ROAD.X[bi]) * Math.cos(a) - (z - ROAD.Z[bi]) * Math.sin(a) > 0 ? 1 : -1;
    if (RAL) { /* orman yamacı: yolun bir yanı yükselir, öbür yanı iner */ const near = ROAD.Y[bi], ih = lerp(near, h / w, sstep(9, 38, bd)), wide = sstep(16, 110, bd), hl = clamp((vn(s / 88, 3.7) - .5) * 5, -1, 1) * sd * (1 - sstep(19, 31, bd));
      let y = ih + (fbm(x / 170 + 5, z / 170 + 9, 4) - .44) * 120 * wide * wide + (fbm(x / 21, z / 21, 3) - .5) * 6.5 * sstep(8, 30, bd) + (hl > 0 ? hl * 4.6 : hl * 3.2) * sstep(6.8, 17, bd); const o = OFF.suda(s); if (o) y = lerp(Math.max(near + .5, y), y, sstep(13, 26, bd)); y -= 60 * sstep(105, 172, bd); return { y: Math.min(y, near + 4 + bd * .62), d: bd, sd, s, tun: false }; }
    if (OFR) { /* kum tepeleri: rüzgâr yönünde uzayan sırtlar; kanyonda katmanlı kaya duvar */ const near = ROAD.Y[bi], ih = lerp(near, h / w, sstep(10, 45, bd)), u = x * .82 + z * .57, v = z * .82 - x * .57, n1 = fbm(u / 78 + 4, v / 170 + 9, 3), r1 = Math.pow(Math.max(0, 1 - Math.abs(2 * n1 - 1) * 1.15), 1.9), r2 = Math.pow(1 - Math.abs(2 * vn(u / 27 + n1 * 3, v / 58) - 1), 2);
      let y = ih + sstep(13, 74, bd) * (r1 * 25 - 7.5) + sstep(12, 34, bd) * r2 * 2.6 + sstep(12, 26, bd) * 1.1; y = Math.min(y, near + 3 + bd * .62); const kn = OFF.kanyon(s); if (kn > 0) { const hh = 12 + 13 * vn(s / 40, sd * 3 + 5), e = bd - 12.2 - 2.6 * vn(s / 8, sd * 4 + 2) - 1.4 * vn(s / 3.1, sd * 9), f = sstep(0, 3.4, e) * .55 + sstep(4.2, 7.5, e) * .30 + sstep(9.5, 16, e) * .15; y = lerp(y, near + hh * f + (vn(x / 5, z / 5) - .5) * 1.6 * sstep(0, 4, e), kn); } y = lerp(y, ih - 42, sstep(92, 156, bd)); return { y, d: bd, sd, s, tun: false }; }
    if (FEST) return { y: bd < 12.5 ? ROAD.Y[bi] - .7 : ROAD.Y[bi] - .03, d: bd, sd, s, tun: false }; const near = ROAD.Y[bi], ih = lerp(near, h / w, sstep(8, 40, bd)), hl = ROAD.hill(s) * sd;
    const big = (fbm(x / 170 + 5, z / 170 + 9, 4) - .47) * 150, wide = sstep(14, 110, bd);
    let y = ih + big * wide * wide + (fbm(x / 23, z / 23, 3) - .5) * 9 * sstep(12, 45, bd);
    if (hl > 0) y += hl * (11 + 9 * vn(s / 30, 8)) * sstep(11, 22, bd) + hl * 26 * sstep(20, 90, bd); else y += hl * 16 * sstep(13, 70, bd);
    y -= 60 * sstep(105, 172, bd); y = Math.min(y, near + 14 + bd * .85);
    const tun = s > ROAD.t0 && s < ROAD.t1;
    if (tun) y = near + 10.5 + big * .35 * wide + (vn(x / 9, z / 9)) * 2.5 + 16 * sstep(ROAD.t0, ROAD.t0 + 60, s) * (1 - sstep(ROAD.t1 - 60, ROAD.t1, s)) * (1 - .5 * wide);
    else { const dp = Math.min(Math.abs(s - ROAD.t0), Math.abs(s - ROAD.t1)); if (dp < 46 && bd > 11) y += (11 - 11 * dp / 46) * sstep(11, 17, bd); if (bd < 12.5) y = near - 1; }
    return { y, d: bd, sd, s, tun };
  }
  return { q };
})();
function quadStrip(cols, rows, fn, attrs) { /* fn(r,c)->{x,y,z,...} ızgara geometri */
  const P = [], I = [], A = {}; for (const k in attrs) A[k] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const o = fn(r, c); P.push(o.x, o.y, o.z); for (const k in attrs) { const v = o[k]; Array.isArray(v) ? A[k].push(...v) : A[k].push(v); } if (r < rows - 1 && c < cols - 1) { const a = r * cols + c; I.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); for (const k in attrs) g.setAttribute(k, new THREE.Float32BufferAttribute(A[k], attrs[k])); g.setIndex(I); g.computeVertexNormals(); return g;
}
function mergeG(L) { /* konum+normal+(uv) birleştir, indekssiz */
  let n = 0; const T = L.map(g => { const q = g.index ? g.toNonIndexed() : g; n += q.attributes.position.count; return q; }); const names = Object.keys(T[0].attributes), G = new THREE.BufferGeometry();
  for (const k of names) { const it = T[0].attributes[k].itemSize, a = new Float32Array(n * it); let o = 0; for (const q of T) { a.set(q.attributes[k].array, o); o += q.attributes[k].array.length; } G.setAttribute(k, new THREE.BufferAttribute(a, it)); } return G;
}
const WORLD = { chunks: [], glow: null };
async function buildWorld(scene, Q) {
  const R = ROAD, p = {}, S2 = R.STEP;
  /* lamba veri dokusu */
  const n = R.LA.length, LD = new Float32Array(n * 2 * 4); R.LA.forEach((l, i) => { LD.set([l.x, l.y, l.z, l.I], i * 4); LD.set([...l.c, 0], (n + i) * 4); });
  const lt = new THREE.DataTexture(LD, n, 2, THREE.RGBAFormat, THREE.FloatType); lt.needsUpdate = true; U.uLamp.value = lt; U.uLN.value = n; U.uAsph.value = TX.asph; U.uSnow.value = TX.snow; U.uRock.value = TX.rock; U.uPud.value = TX.pud;
  const add = (m, s) => { scene.add(m); if (s != null) WORLD.chunks.push({ m, s }); return m; };
  if (OFR) { MAT.road = { envMapIntensity: 0 }; await OR.build(scene, Q); return; }
  /* ---------------- YOL ---------------- */
  const RVH = (TUN ? 'attribute float aK;varying float vK;' : '') + 'attribute vec3 aR;varying vec3 vR;varying vec3 vWP;' + (FEST || TUN ? 'attribute vec2 aT;varying vec2 vT;' : ''), RV = (TUN ? 'vK=aK;' : '') + (FEST || TUN ? 'vT=aT;' : '') + 'vR=aR;vWP=(modelMatrix*vec4(transformed,1.)).xyz;';
  const lu = { uLamp: U.uLamp, uLN: U.uLN };
  MAT.road = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8, metalness: 0, envMapIntensity: W.re }), 'road', {
    u: { ...lu, uAsph: U.uAsph, uPud: U.uPud, uSnow: U.uSnow, uCar: U.uCar, uTail: U.uTail, uTime: U.uTime }, vh: RVH, v: RV,
    fh: `varying vec3 vR;varying vec3 vWP;uniform sampler2D uAsph,uPud,uSnow;uniform vec4 uCar,uTail;uniform float uTime;${GL_LAMP}
      ${FEST ? `varying vec2 vT;float w0(float x,float c,float w){x=(x-c)/w;return exp(-x*x);}float hN(float n){return fract(sin(n*91.345)*47453.5453);}vec3 nC(float k){k=mod(k,4.);return k<1.?vec3(1.,.10,.62):k<2.?vec3(.52,.16,1.):k<3.?vec3(.08,.62,1.):vec3(1.,.40,.06);} vec3 yan(vec3 r,float S,float D){float rd=r.x*vT.y-r.z*vT.x,rs=r.x*vT.x+r.z*vT.y;float sg=rd>0.?1.:-1.,k=(sg*8.6-D)/(abs(rd)>.004?rd:sg*.004);float s=S+rs*k,h=max(r.y,0.)*k,w=.10+.022*k;float f=exp(-k*.013)*smoothstep(900.,60.,k); vec3 c=nC(floor(s/100.)+(sg>0.?0.:2.))*(1.6*w0(h,.15,.10+w*.6));float i=floor(s/5.6);c+=nC(floor(hN(i+sg*31.)*4.))*step(.42,hN(i*1.7+sg))*w0(fract(s/5.6)*5.6,2.8,1.4+w)*w0(h,3.0,.30+w)*1.5;float j=floor(s/24.+.17);c+=nC(j*3.+1.+sg)*w0(fract(s/24.+.17)*24.,4.,.6+w)*w0(h,3.4,2.2)*.75;c+=vec3(1.,.55,.20)*w0(h,5.4-1.2*(1.-pow(abs(fract(s/20.)*2.-1.),2.)),.30+w)*(.35+.65*pow(.5+.5*sin(s*2.1),2.))*.42;c+=mix(vec3(.30,.10,.34),nC(floor(hN(floor(s*.45))*4.)),.22)*w0(h,1.25,.9)*(.10+.10*sin(s*3.1+sin(s*1.7)*2.));return c*f;}` : TUN ? `varying vec2 vT;varying float vK;${TNL_GL} vec3 yan(vec3 r,float S,float D){float rd=r.x*vT.y-r.z*vT.x,rs=r.x*vT.x+r.z*vT.y,sg=rd>0.?1.:-1.,k=(sg*7.8-D)/(abs(rd)>.004?rd:sg*.004),kc=5.9/max(r.y,.004);k=min(k,kc);vec3 g;float w=.035+.020*k;vec3 c=neT(S+rs*k,D+rd*k,max(r.y*k,.31),vK,w,w*2.2,g);return min(c+g*.16,vec3(9.))*exp(-k*.012);}` : ''}float gRo;vec3 gN;float ln(float x,float c,float w){float a=fwidth(x)*.8+.004;return 1.-smoothstep(w-a,w+a,abs(x-c));}`,
    col: `float S=vR.x,D=vR.y,T0=${R.t0.toFixed(1)},T1=${R.t1.toFixed(1)};float tun=smoothstep(T0-4.,T0+22.,S)*(1.-smoothstep(T1-22.,T1+4.,S));
      vec4 a1=texture2D(uAsph,vWP.xz*.42),a2=texture2D(uAsph,vWP.xz*.11),pu=texture2D(uPud,vWP.xz*.031),p2=texture2D(uPud,vec2(D*.09,S*.006)),sn=texture2D(uSnow,vWP.xz*.13);
      vec3 al=vec3(.052,.054,.058)*(.65+.55*a1.b+.4*a2.b)*(.75+.5*pu.b);
      float ad=abs(D),wear=smoothstep(.2,.62,a1.b*.45+a2.b*.55+.12);
      float seam=ln(fract(S/11.+floor(D/3.25)*.37)*11.,5.5,.018)*.6;al*=1.-seam*.6;
      float trk=0.;for(int i=0;i<3;i++){float c=-4.3+4.3*float(i);trk+=exp(-pow((abs(D-c+ (p2.b-.5)*1.1)-.78)/.34,2.));}trk=min(trk,1.);
      float mk=ln(ad,6.15,.075);float la=(1.-step(.42,fract(S/9.)))*max(ln(D,-2.15,.06),ln(D,2.15,.06));mk=max(mk,la)*wear;
      al=mix(al,vec3(.62,.63,.62),mk*.85);
      float sc=(sn.b*.6+pu.b*.75-.62)*2.2+smoothstep(4.6,7.6,ad)*1.5-trk*.75;sc-=tun*3.;float snw=smoothstep(.12,.75,sc);${GREEN ? 'snw=0.;al*=vec3(' + { gunes: '2.1,2.05,1.98', aksam: '1.75,1.62,1.52', yagmur: '1.,1.02,1.06', sis: '1.45,1.47,1.48' }[WK] + ');al=mix(al,' + { gunes: 'vec3(.34,.28,.18)', aksam: 'vec3(.34,.20,.12)', yagmur: 'vec3(.085,.075,.055)', sis: 'vec3(.17,.15,.10)' }[WK] + '*(.6+.6*sn.b),smoothstep(6.5,8.2,ad+(sn.b-.5)*1.6)*' + (FEST || TUN ? '0.' : '.85') + ');al*=1.-.16*trk;' : ''}
      al=mix(al,vec3(.60,.66,.74)*(.72+.4*sn.b),snw*.92);
      float wet=(1.-snw)*clamp(smoothstep(.40,.66,pu.b+trk*.12)+.25*trk,0.,1.)*(1.-tun*.62)${{ kar: '', gunes: '*0.', aksam: '*.0', yagmur: ';wet=max(wet,(.62+.38*smoothstep(.30,.62,pu.b+trk*.10))*(1.-tun*.9))', sis: '*.55', gece: '*.22', tunel: ';wet=.70+.22*smoothstep(.30,.62,pu.b)-.28*trk', fest: ';wet=max(wet,.66+.34*smoothstep(.26,.60,pu.b+trk*.12))' }[WX]};al*=1.-.45*wet;
      gRo=mix(mix(.74,.52,tun),${RAIN || FEST || TUN ? 'mix(.30,.085,smoothstep(.36,.60,pu.b+trk*.12))' : '.17'},wet);gRo=mix(gRo,.8,snw);
      gN=normalize(vec3((a1.rg*2.-1.)*(1.-wet*.86)*(1.-snw)*.34+(sn.rg*2.-1.)*snw*.55+(pu.rg*2.-1.)*.02,1.)).xzy;${RAIN ? 'for(int i=0;i<2;i++){float k=float(i),sc2=3.6+k*2.2;vec2 q0=vWP.xz*sc2+k*7.3,ci=floor(q0),cf=fract(q0)-.5;float hh=fract(sin(dot(ci,vec2(127.1,311.7)))*43758.5453),ph=fract(uTime*1.35+hh);vec2 of=(vec2(hh,fract(hh*7.13))-.5)*.5;float rr=length(cf-of),w2=smoothstep(.05,.0,abs(rr-ph*.42))*(1.-ph);gN.xz+=normalize(cf-of+1e-4)*w2*.24*wet*(1.-tun)*smoothstep(30.,6.,length(cameraPosition-vWP));}gN=normalize(gN);' : ''}
      vec2 cd=vWP.xz-uCar.xy;vec2 cl=vec2(cd.x*cos(uCar.z)-cd.y*sin(uCar.z),cd.x*sin(uCar.z)+cd.y*cos(uCar.z));
      vec2 bx=abs(cl)-vec2(.62,1.85);float sd=length(max(bx,0.))+min(max(bx.x,bx.y),0.);float cAO=mix(.1,1.,smoothstep(-.15,.75,sd));
      diffuseColor.rgb=al;`,
    rough: 'roughnessFactor=gRo;',
    nor: 'normal=normalize(normal+(viewMatrix*vec4(gN.x,0.,gN.z,0.)).xyz);vec3 wN=normalize(vec3(gN.x,1.,gN.z));',
    li: `vec3 wV=normalize(cameraPosition-vWP);reflectedLight.indirectDiffuse*=cAO;reflectedLight.indirectSpecular*=cAO;
      reflectedLight.directDiffuse+=lampSum(vWP,wN,wV,vR.z,diffuseColor.rgb,max(gRo,.13),.035)*mix(.32,1.,cAO);${FEST || TUN ? 'vec4 pw=texture2D(uPud,vWP.xz*.19);vec2 pn=(pw.rg*2.-1.)*.10+gN.xz*.9;vec3 rR=reflect(-wV,normalize(vec3(pn.x,1.,pn.y)));float fR=.05+.95*pow(1.-max(dot(wV,vec3(0.,1.,0.)),0.),4.);reflectedLight.directDiffuse+=yan(rR,vR.x,vR.y)*fR*'+(TUN?'1.15*smoothstep(.62,.10,gRo)':'3.7*smoothstep(.34,.08,gRo)')+'*mix(.2,1.,cAO);' : ''}
      {vec3 L=uTail.xyz-vWP;float d2=dot(L,L);L*=inversesqrt(d2);vec3 H=normalize(L+wV);float nh=max(dot(wN,H),0.),a2=gRo*gRo;a2*=a2;float q=nh*nh*(a2-1.)+1.;
       float at=uTail.w/(d2+.6)*smoothstep(-1.2,.4,dot(normalize(cl+vec2(0.,1.9)),vec2(0.,-1.)));reflectedLight.directDiffuse+=vec3(1.,.035,.02)*at*(diffuseColor.rgb*max(L.y,.12)*2.2+.012*min(a2/(3.14*q*q),14.)*.25);}`
  });
  const DC = [-8.6, -7.6, -6.4, -4.3, -2.15, 0, 2.15, 4.3, 6.4, 7.6, 8.6], CH = 40;
  for (let i0 = 0; i0 < R.BN - 1; i0 += CH) {
    const rows = Math.min(CH, R.BN - 1 - i0) + 1; const g = quadStrip(DC.length, rows, (r, c) => { const i = i0 + r, s = Math.min(i * S2, R.BL - .01); R.pt(s, DC[c], 0, p); return { x: p.x, y: p.y, z: p.z, aR: [s, DC[c], R.lampIdx(s)], aK: R.K[Math.min(i, R.LN || i)], aT: [Math.sin(R.TH[Math.min(i, R.LN || i)]), Math.cos(R.TH[Math.min(i, R.LN || i)])] }; }, FEST || TUN ? { aR: 3, aT: 2, aK: 1 } : { aR: 3 });
    /* sütun yönü ters: üst yüz yukarı baksın */ fixUp(g); const m = new THREE.Mesh(g, MAT.road); m.receiveShadow = true; add(m, i0 * S2 + CH);
  }
  function fixUp(g) { const nn = g.attributes.normal; if (nn.getY(5) < 0) { const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } for (let i = 0; i < nn.array.length; i++) nn.array[i] *= -1; } }
  /* ---------------- KAR / KAYA ARAZİ ---------------- */
  MAT.snow = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .82, envMapIntensity: .8 }), 'snow', {
    u: { uSnow: U.uSnow, uRock: U.uRock }, vh: bakedV.vh, v: bakedV.v, fh: bakedF + `uniform sampler2D uSnow,uRock;vec3 gN;float gR;`,
    col: `vec3 n0=normalize(vWN);vec4 s1=texture2D(uSnow,vWP.xz*.085),s2=texture2D(uSnow,vWP.xz*.021+.3);
      vec4 rx=texture2D(uRock,vWP.zy*.11),rz=texture2D(uRock,vWP.xy*.11),ry=texture2D(uRock,vWP.xz*.09);vec3 bw=pow(abs(n0),vec3(4.));bw/=bw.x+bw.y+bw.z;vec4 rk=rx*bw.x+rz*bw.z+ry*bw.y;
      vec3 rg=(vec3(0.,rx.g,rx.r)*2.-1.)*vec3(0.,1.,1.)*bw.x+(vec3(rz.r,rz.g,0.)*2.-1.)*vec3(1.,1.,0.)*bw.z+(vec3(ry.r,0.,ry.g)*2.-1.)*vec3(1.,0.,1.)*bw.y;
      float ny=n0.y+(rg.y)*.22+(s1.b-.5)*.18+(rk.b-.5)*.3;float sn=smoothstep(.60,.74,ny);
      vec3 rc=mix(vec3(.045,.048,.058),vec3(.17,.165,.17),rk.b*rk.b*1.5);${GREEN ? 'rc=mix(' + { gunes: 'vec3(.13,.115,.095),vec3(.44,.40,.34)', aksam: 'vec3(.17,.085,.050),vec3(.56,.31,.19)', yagmur: 'vec3(.035,.036,.036),vec3(.14,.14,.135)', sis: 'vec3(.09,.092,.085),vec3(.31,.31,.29)' }[WK] + ',rk.b*rk.b*1.5);' : ''}
      diffuseColor.rgb=mix(rc,vec3(.66,.73,.84)*(.78+.3*s1.b)*(.85+.25*s2.b),sn);${GREEN ? 'float mz=texture2D(uSnow,vWP.xz*.006).b,fz=texture2D(uSnow,vWP.xz*.55).b;vec3 gs=mix(' + { gunes: 'vec3(.070,.130,.022),vec3(.200,.245,.050)', aksam: 'vec3(.165,.135,.045),vec3(.330,.235,.085)', yagmur: 'vec3(.022,.046,.014),vec3(.060,.085,.026)', sis: 'vec3(.050,.092,.030),vec3(.130,.165,.060)' }[WK] + ',smoothstep(.35,.68,mz+(s2.b-.5)*.5));gs=mix(gs,' + { gunes: 'vec3(.27,.235,.085)', aksam: 'vec3(.40,.24,.10)', yagmur: 'vec3(.070,.062,.030)', sis: 'vec3(.17,.155,.075)' }[WK] + ',smoothstep(.52,.72,s1.b*.5+mz*.55)*.55);gs*=.55+.9*fz;diffuseColor.rgb=mix(rc,gs,sn);' + (FEST ? 'diffuseColor.rgb=mix(vec3(.062,.050,.074),vec3(.105,.080,.112),s1.b)*(.62+.5*fz)*(.8+.35*mz);' : '') : ''}gR=mix(.72,.86,sn);
      gN=mix(rg*1.1,vec3(s1.r*2.-1.,0.,s1.g*2.-1.)*.42+vec3(s2.r*2.-1.,0.,s2.g*2.-1.)*.4,sn);`,
    rough: 'roughnessFactor=gR;', nor: 'normal=normalize(normal+(viewMatrix*vec4(gN,0.)).xyz);',
    li: bakedLi + `float gl=${GREEN ? '0.*' : ''}step(.9965,texture2D(uSnow,vWP.xz*1.3).a)*sn;reflectedLight.directSpecular+=gl*(reflectedLight.directDiffuse+vL*.5)*2.5;`
  });
  { const CELL = 5, BL = FEST ? 40 : 16, TR = FEST ? 1 : 3, tiles = new Map(), cache = new Map(), VQ = (i, j) => { const k = i * 100003 + j; let v = cache.get(k); if (v === undefined) { v = TER.q(i * CELL, j * CELL); if (v && v.d > 175) v = null; cache.set(k, v); } return v; };
    for (let i = 0; i < R.BN; i += 6) { const a = Math.floor(R.X[i] / (CELL * BL)), b = Math.floor(R.Z[i] / (CELL * BL)); for (let u = -TR; u <= TR; u++) for (let v = -TR; v <= TR; v++) tiles.set((a + u) + ',' + (b + v), [a + u, b + v]); } if (TUN) tiles.clear();
    let tq = 0, tt = performance.now(); for (const [a, b] of tiles.values()) { tq++; if (performance.now() - tt > 24) { await TK(.22 + .30 * tq / tiles.size); tt = performance.now(); }
      const P = [], I = [], ID = new Map(); let sm = 0, sc = 0;
      const vid = (i, j) => { const k = i * 100003 + j; if (ID.has(k)) return ID.get(k); const v = VQ(i, j); if (!v) return -1; const id = P.length / 3; P.push(i * CELL + (v.d > 25 ? (h2(i, j) - .5) * 2.4 : 0), v.y, j * CELL + (v.d > 25 ? (h2(j, i + 9) - .5) * 2.4 : 0)); ID.set(k, id); sm += v.s; sc++; return id; };
      for (let i = 0; i < BL; i++) for (let j = 0; j < BL; j++) {
        const A = a * BL + i, B = b * BL + j, q = [VQ(A, B), VQ(A, B + 1), VQ(A + 1, B), VQ(A + 1, B + 1)]; if (q.some(v => !v)) continue;
        const tn = q.filter(v => v.tun).length; if (tn && tn < 4 && Math.min(...q.map(v => v.d)) < 15) continue;
        const e = [vid(A, B), vid(A, B + 1), vid(A + 1, B), vid(A + 1, B + 1)]; if ((A + B) & 1) I.push(e[0], e[1], e[2], e[2], e[1], e[3]); else I.push(e[0], e[1], e[3], e[0], e[3], e[2]);
      }
      if (!I.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); 
      /* karo kenarında dikişsiz normal: yükseklik farkından */
      const N3 = new Float32Array(P.length); for (const [k, id] of ID) { const j = ((k % 100003) + 100003 + 50000) % 100003 - 50000, i = Math.round((k - j) / 100003), c = VQ(i, j), h = (x, y) => { const v = VQ(x, y); return v ? v.y : c.y; }; _n.set(h(i - 1, j) - h(i + 1, j), 2 * CELL, h(i, j - 1) - h(i, j + 1)).normalize(); N3[id * 3] = _n.x; N3[id * 3 + 1] = _n.y; N3[id * 3 + 2] = _n.z; }
      g.setAttribute('normal', new THREE.BufferAttribute(N3, 3)); bakeGeo(g); add(new THREE.Mesh(g, MAT.snow)).receiveShadow = false;
    } }
  await TK(.53); /* omuz: yol kenarından araziye kar bankı */
  const hq = (s, d) => { R.pt(s, d, 0, p); const t = TER.q(p.x, p.z); return t ? t.y : p.y; };
  for (const sd of [-1, 1]) for (let i0 = 0; i0 < R.BN - 1; i0 += CH) {
    const rows = Math.min(CH, R.BN - 1 - i0) + 1, sm = i0 * S2 + CH; if (TUN || i0 * S2 > R.t0 && (i0 + rows) * S2 < R.t1) continue; const D = [8.1, 8.7, 9.6, 10.8, 12.6, 15, 18.5];
    const g = quadStrip(D.length, rows, (r, c) => { const s = Math.min((i0 + r) * S2, R.BL - .01), d = D[c] + (c > 1 && c < 6 ? (vn(s / 3 + c * 9, sd * 5) - .5) * 1.1 : 0), y = R.pt(s, sd * d, 0, p).y, hl = Math.max(0, R.hill(s) * sd), bk = (.3 + .55 * vn(s / 6, sd * 7 + 2)); let h = FEST ? 0 : [.0, .16, bk, bk * .85 + hl * 1.2, .1 + hl * 5.2, 0, 0][c]; const x = p.x, z = p.z; let yy = y + h; if (c >= 5) { const T = hq(s, sd * d); yy = c === 5 ? lerp(yy, T, .55) + hl * 3 : T - .5; } if (c === 4 && hl <= 0 && !FEST) yy -= .5; if (c > 2 && c < 6 && hl > .1) yy += (vn(s / 2.2, c * 3.1) - .5) * 2.2 * hl; const q = R.inT(s) ? 1 : 0; return { x, y: q ? y - 3 : yy, z }; }, {});
    if (sd > 0 === (g.attributes.normal.getY(2) > 0)) { } if (g.attributes.normal.getY(1) < 0) fixUp2(g); bakeGeo(g); const m = add(new THREE.Mesh(g, MAT.snow), sm); m.receiveShadow = true;
  }
  function fixUp2(g) { const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } g.computeVertexNormals(); }
  /* ---------------- TÜNEL ---------------- */
  const arch = [[7.0, .0], [7.0, .28], [7.9, .28], [7.9, 3.4]]; for (let a = 1; a <= 9; a++) { const q = a / 18 * Math.PI; arch.push([7.9 * Math.cos(q), 3.4 + 2.9 * Math.sin(q)]); } const prof = [...arch, ...arch.slice(0, -1).reverse().map(a => [-a[0], a[1]])];
  MAT.tun = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .6, side: THREE.DoubleSide, envMapIntensity: .15 }), 'tun', {
    u: { ...lu, uRock: U.uRock, uPud: U.uPud, uCar: U.uCar }, vh: 'attribute vec4 aR;varying vec4 vR;varying vec3 vWP;varying vec3 vWN;', v: 'vR=aR;vWP=transformed;vWN=objectNormal;',
    fh: `varying vec4 vR;varying vec3 vWP;varying vec3 vWN;uniform sampler2D uRock,uPud;${GL_LAMP}float gRo;float jl(float x,float w){float f=fract(x),a=fwidth(x)*1.2;f=min(f,1.-f);return 1.-smoothstep(w,w+a,f);}`,
    col: `float S=vR.x,Y=vR.y;vec4 d1=texture2D(uRock,vec2(S*.12,vR.w*.12)),d2=texture2D(uPud,vec2(S*.02,vR.w*.09));float tile=step(.3,Y)*step(Y,2.75);
      vec3 c=vec3(.21,.205,.195)*(.7+.35*d1.b+.4*d2.b);float gr=max(jl(S/1.2,.008),jl(Y/.61,.014));vec3 tl=mix(vec3(.46,.46,.43),vec3(.14),gr*.8)*(.78+.35*d2.b);c=mix(c,tl,tile);
      float st=smoothstep(1.2,.3,Y)*(.4+.5*d2.b);c*=1.-st*.55;float bd=step(2.75,Y)*step(Y,2.95);c=mix(c,vec3(.55,.25,.03),bd);
      c=mix(c,mix(vec3(.6,.42,.02),vec3(.03),step(.5,fract(S/1.6))),step(.02,Y)*step(Y,.27)*.8);
      float pn=jl(S/6.,.004)*step(2.95,Y);c*=1.-pn*.7;c*=mix(1.,.72,smoothstep(3.2,6.2,Y));gRo=mix(.82,.34,tile*(1.-gr));diffuseColor.rgb=c;`,
    rough: 'roughnessFactor=gRo;', li: `vec3 wn=normalize(vWN);reflectedLight.directDiffuse+=lampSum(vWP,wn,normalize(cameraPosition-vWP),vR.z,diffuseColor.rgb,gRo,.045)*1.15+diffuseColor.rgb*vec3(.10,.058,.022);`
  });
  const PL = [0]; for (let i = 1; i < prof.length; i++) PL.push(PL[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  const inward = g => { const P = g.attributes.position, Nn = g.attributes.normal; let v = 0; const c = {}; for (let i = 0; i < P.count; i += 7) { const s = g.attributes.aR.getX(i); R.pt(s, 0, 2.2, c); v += (c.x - P.getX(i)) * Nn.getX(i) + (c.y - P.getY(i)) * Nn.getY(i) + (c.z - P.getZ(i)) * Nn.getZ(i); } if (v < 0) { const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } for (let i = 0; i < Nn.array.length; i++) Nn.array[i] *= -1; } return g; };
  if (R.t0 > 0) for (let s0 = R.t0; s0 < R.t1; s0 += 66) {
    const parts = []; /* sert kenarlar için profili parçalara böl */
    const runs = [[0, 1], [1, 2], [2, 3], [3, prof.length - 4], [prof.length - 4, prof.length - 3], [prof.length - 3, prof.length - 2], [prof.length - 2, prof.length - 1]];
    for (const [a, b] of runs) parts.push(inward(quadStrip(b - a + 1, 23, (r, c) => { const s = s0 + r * 3, k = a + c; R.pt(s, prof[k][0], prof[k][1], p); return { x: p.x, y: p.y, z: p.z, aR: [s, prof[k][1], R.lampIdx(s), PL[k]] }; }, { aR: 4 })));
    /* kaburgalar */
    for (let s = s0 + 4.5; s < s0 + 66; s += 9) { const w = .28, t = .34, rp = prof.slice(2, -2); for (const [f, h0, h1, off] of [[0, 0, 1, 0], [1, 0, 0, 0]]) parts.push(inward(quadStrip(rp.length, 4, (r, c) => { const q = rp[c], nx = -q[0] / 7.9, ny = q[1] > 3.4 ? -(q[1] - 3.4) / 2.9 : 0, L = Math.hypot(nx, ny) || 1, e = [0, t, t, 0][r], ds = [-w, -w, w, w][r]; R.pt(s + ds, q[0] + nx / L * e, q[1] + ny / L * e, p); return { x: p.x, y: p.y, z: p.z, aR: [s, Math.max(q[1], 3), R.lampIdx(s), PL[c + 2]] }; }, { aR: 4 }))); }
    const g = mergeG(parts); add(new THREE.Mesh(g, MAT.tun), s0 + 33);
  }
  /* portallar */
  MAT.conc = bakedMat({ color: 0x77746e, roughness: .85 }, 'c'); MAT.white = bakedMat({ color: 0xc9d4e6, roughness: .85 }, 'w'); MAT.metal = bakedMat({ color: 0x8b929c, roughness: .42, metalness: .75 }, 'm'); MAT.dark = bakedMat({ color: 0x15171b, roughness: .6, metalness: .4 }, 'd');
  const orient = (g, s, d, h, flip) => { const q = {}; R.pt(s, d, h, q); const { i } = R.at(s); const m = new THREE.Matrix4().makeRotationY(R.TH[i] + (flip ? Math.PI : 0)).setPosition(q.x, q.y, q.z); g.applyMatrix4(m); return g; };
  if (R.t0 > 0) for (const [s, fl] of [[R.t0 + .5, 1], [R.t1 - .5, 0]]) {
    const sh = new THREE.Shape(); sh.moveTo(-21, -3); sh.lineTo(-21, 7); sh.lineTo(-13, 11.5); sh.lineTo(13, 11.5); sh.lineTo(21, 7); sh.lineTo(21, -3); const ho = new THREE.Path(); ho.moveTo(7.9, -.6); ho.lineTo(7.9, 3.4); for (let a = 1; a <= 18; a++) { const q = a / 18 * Math.PI; ho.lineTo(7.9 * Math.cos(q), 3.4 + 2.9 * Math.sin(q)); } ho.lineTo(-7.9, -.6); sh.holes.push(ho);
    let g = new THREE.ExtrudeGeometry(sh, { depth: 1.4, bevelEnabled: false }); g.deleteAttribute('uv'); orient(g, s, 0, 0, fl); const M = [g];
    const ring = new THREE.Shape(); ring.moveTo(8.7, 0); ring.lineTo(8.7, 3.4); for (let a = 1; a <= 18; a++) { const q = a / 18 * Math.PI; ring.lineTo(8.7 * Math.cos(q), 3.4 + 3.6 * Math.sin(q)); } ring.lineTo(-8.7, 0); ring.lineTo(-7.9, 0); ring.lineTo(-7.9, 3.4); for (let a = 17; a >= 0; a--) { const q = a / 18 * Math.PI; ring.lineTo(7.9 * Math.cos(q), 3.4 + 2.9 * Math.sin(q)); } ring.lineTo(7.9, 0);
    g = new THREE.ExtrudeGeometry(ring, { depth: 2.1, bevelEnabled: false }); g.deleteAttribute('uv'); M.push(orient(g, s, 0, 0, fl)); { const pg = bakeGeo(mergeG(M)), a = pg.attributes.aL, P = pg.attributes.position, o = {}; ROAD.pt(s, 0, 0, o); for (let i = 0; i < a.count; i++) { const y = P.getY(i) - o.y, r = Math.hypot(P.getX(i) - o.x, P.getZ(i) - o.z), e = .55 * Math.exp(-y * .16) * Math.exp(-Math.max(0, r - 9) * .10); a.setXYZ(i, a.getX(i) + e, a.getY(i) + e * .62, a.getZ(i) + e * .30); } add(new THREE.Mesh(pg, MAT.conc), s); }
    const cap = []; for (const [x, y, w, r] of [[0, 11.7, 27, 0], [-17, 9.45, 9.8, -.512], [17, 9.45, 9.8, .512]]) { const b = new THREE.BoxGeometry(w, .55, 2.3, 12, 1, 2); b.rotateZ(-r); b.translate(x, y, .8); b.deleteAttribute('uv'); cap.push(orient(b, s, 0, 0, fl)); } add(new THREE.Mesh(bakeGeo(mergeG(cap)), (SNOW ? MAT.white : MAT.conc)), s);
    if (fl) { const c = document.createElement('canvas'); c.width = 1024; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#0b3f2a'; x.fillRect(0, 0, 1024, 160); x.strokeStyle = '#dfe9e2'; x.lineWidth = 8; x.strokeRect(12, 12, 1000, 136); x.fillStyle = '#eef6f0'; x.font = '700 84px "Saira Condensed",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(MAP.n.split(' ')[0].toLocaleUpperCase('tr') + ' TÜNELİ  ' + Math.round(R.t1 - R.t0) + ' m', 512, 84, 960) /*fitT*/; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const g2 = new THREE.PlaneGeometry(8.6, 1.34); orient(g2, s - 1.5, 0, 9.1, 1); add(new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ map: t, color: C3(.55, .55, .55) })), s); }
  }
  /* ---------------- BARİYER / LAMBA / LEVHA ---------------- */
  const wb = [[0, .44], [.09, .50], [.09, .56], [.0, .63], [.0, .69], [.09, .76], [.09, .82], [0, .88]], jer = [[-.05, 0], [-.0, .12], [.16, .32], [.2, .82], [.42, .82], [.42, 0]], cp = [[.13, .82], [.17, .93], [.31, .99], [.45, .93], [.48, .82]];
  const strip = (pr, d0, cond, mat, tight) => { for (const sd of [-1, 1]) for (let i0 = 0; i0 < R.BN - 1; i0 += CH) { const P = []; let run = null; const fl = () => { if (run && run.length > 1) { const rr = run; const g = quadStrip(pr.length, rr.length, (r, c) => { const s = Math.min(rr[r] * S2, R.BL - .01); R.pt(s, sd * (d0 + pr[c][0] * (tight ? 1 : 1)), pr[c][1] + (tight ? (vn(s / 1.7, sd * 3) - .5) * .09 * (c > 0 && c < 4 ? 1 : 0) : 0), p); return { x: p.x, y: p.y, z: p.z }; }, {}); const c = R.pt(rr[0] * S2, sd * d0, pr[0][1], {}), c2 = R.pt(rr[0] * S2, 0, 1.4, {}); const nn = g.attributes.normal; const v = nn.getX(pr.length + 1) * (c2.x - c.x) + nn.getY(pr.length + 1) * .8 + nn.getZ(pr.length + 1) * (c2.z - c.z); if (v < 0) fixUp2(g); P.push(g); } run = null; }; for (let i = i0; i <= Math.min(i0 + CH, R.BN - 1); i++) { if (cond(i * S2, sd)) (run = run || []).push(i); else fl(); } fl(); if (P.length) { const m = add(new THREE.Mesh(bakeGeo(mergeG(P)), mat), i0 * S2 + CH); m.castShadow = false; } } };
  const nt = s => s < R.t0 + 1 || s > R.t1 - 1, isJ = (s, sd) => !FEST && !TUN && (SNOW || RAIN || FOGGY || NITE) && nt(s) && R.hill(s) * sd > .15, isW = (s, sd) => !FEST && !TUN && nt(s) && !(R.hill(s) * sd > .18) && (!(DAY || DUSK) || vn(s / 130, sd * 4 + 9) > .42 || Math.abs(R.K[R.at(s).i]) > .008);
  MAT.metal.side = MAT.conc.side = MAT.white.side = THREE.DoubleSide;
  strip(wb, 7.62, isW, MAT.metal); strip(jer, 7.5, isJ, MAT.conc); if (SNOW) strip(cp, 7.5, isJ, MAT.white, 1); if (SNOW) strip([[-.02, .86], [.0, .93], [.07, .95], [.13, .88]], 7.62, isW, MAT.white, 1);
  const inst = (geo, mat, list, o = {}) => { /* list:{s,m,l:[r,g,b]} parçalı instancing */
    const B = new Map(); for (const e of list) { const k = Math.floor(e.s / 90); (B.get(k) || B.set(k, []).get(k)).push(e); } const out = [];
    for (const [k, L] of B) { const g = geo.clone(), a = new Float32Array(L.length * 3), im = new THREE.InstancedMesh(g, mat, L.length); L.forEach((e, i) => { im.setMatrixAt(i, e.m); if (e.l) a.set(e.l, i * 3); if (e.c) im.setColorAt(i, e.c); }); g.setAttribute('aL', new THREE.InstancedBufferAttribute(a, 3)); im.computeBoundingSphere(); im.castShadow = !!o.sh; im.receiveShadow = false; add(im, k * 90 + 45); if (o.near) WORLD.chunks[WORLD.chunks.length - 1].near = o.near; if (o.far) WORLD.chunks[WORLD.chunks.length - 1].far = o.far; out.push(im); } return out;
  }; WORLD.inst = inst;
  const M4 = (s, d, h, ry, sc = 1) => { const q = {}; R.pt(s, d, h, q); const { i } = R.at(s); return new THREE.Matrix4().compose(new V3(q.x, q.y, q.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R.TH[i] + ry, 0)), new V3(sc, sc, sc)); };
  const L3 = m => { const e = m.elements; return lampAt(e[12], e[13] + .8, e[14], 9, 0, 0, [0, 0, 0]).slice(); };
  { const g = new THREE.BoxGeometry(.11, .9, .15).translate(.1, .42, 0); g.deleteAttribute('uv'); const li = [], rf = []; for (let s = 3; s < R.BL - 3; s += 4) for (const sd of [-1, 1]) if (isW(s, sd)) { const m = M4(s, sd * 7.66, 0, sd < 0 ? Math.PI : 0); li.push({ s, m, l: L3(m) }); if (s % 12 < 4) rf.push({ s, m: M4(s, sd * 7.5, .66, 0) }); } inst(g, MAT.dark, li, { far: 150 });
    const r = new THREE.BoxGeometry(.05, .09, .14); inst(r, new THREE.MeshBasicMaterial({ color: C3(1.5, .55, .1) }), rf, { far: 170 }); }
  if (!LAMP) WORLD.glow = { material: { uniforms: { uH: { value: 0 } } } }; else { /* lamba direği */ const P = []; const cy = (r0, r1, h, x, y, rz) => { const g = new THREE.CylinderGeometry(r0, r1, h, 8); g.rotateZ(rz || 0); g.translate(x, y, 0); g.deleteAttribute('uv'); return g; }; P.push(cy(.07, .11, 7.4, 0, 3.7), cy(.05, .06, 2.3, -1.1, 7.52, Math.PI / 2 - .09)); const hd = new THREE.BoxGeometry(.75, .12, .3); hd.translate(-2.35, 7.6, 0); hd.deleteAttribute('uv'); P.push(hd); const g = mergeG(P), sn = new THREE.BoxGeometry(.72, .09, .28).translate(-2.35, 7.7, 0); sn.deleteAttribute('uv');
    const A = R.LA.filter(l => !l.tun && !l.neon).map(l => { const m = M4(l.s, l.sd * 8.3, 0, l.sd < 0 ? Math.PI : 0); return { s: l.s, m, l: L3(m) }; }); inst(g, MAT.dark, A, { sh: 1 }); if (SNOW) inst(sn, MAT.white, A);
    const em = new THREE.MeshBasicMaterial({ color: C3(26, 15.5, 6.6).multiplyScalar(Math.min(1, W.lk + .1)) }); inst(new THREE.BoxGeometry(.56, .05, .22).translate(-2.35, 7.51, 0), em, A);
    const T = R.LA.filter(l => l.tun && !TUN).map(l => ({ s: l.s, m: M4(l.s, l.sd * 3.6, 5.72, 0) })); inst(new THREE.BoxGeometry(.3, .07, 1.5), new THREE.MeshBasicMaterial({ color: C3(15, 9.6, 4.2) }), T); const bx = new THREE.BoxGeometry(.42, .16, 1.7).translate(0, .11, 0); bx.deleteAttribute('uv'); inst(bx, MAT.dark, T.map(e => ({ ...e, l: [.1, .06, .03] })));
    /* ışık hüzmesi */ const cn = new THREE.CylinderGeometry(.22, 3.3, 7.3, 20, 1, true).translate(-2.35, 3.85, 0); const cm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'varying float h;varying vec3 n,v;varying float fd;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);h=(position.y-.2)/7.3;n=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);v=cameraPosition-w.xyz;fd=length(v);v/=fd;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: 'varying float h;varying vec3 n,v;varying float fd;void main(){float f=abs(dot(normalize(n.xz),normalize(v.xz)));f=pow(f,2.2);gl_FragColor=vec4(vec3(1.,.58,.25)*f*' + ({ aksam: '.25', sis: '.55', yagmur: '1.25' }[WK] || '1.') + '*(.02+.20*pow(clamp(h,0.,1.),2.4))*exp(-fd*.010)*smoothstep(2.,9.,fd),1.);}' }); inst(cn, cm, A).forEach(m => m.renderOrder = 5);
    /* parıltı */ const pg = new THREE.BufferGeometry(), pp = [], pc = []; for (const l of R.LA) { pp.push(l.x, l.y - .05 + (l.tun ? .1 : .15), l.z); const k = l.tun ? .28 : 1; pc.push(l.c[0] * k, l.c[1] * k, l.c[2] * k); } pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); pg.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3));
    WORLD.glow = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH: { value: 700 }, uG: { value: { aksam: .55, sis: .9 }[WK] || 1 } }, vertexShader: 'attribute vec3 color;varying vec3 c;uniform float uH;void main(){vec4 m=modelViewMatrix*vec4(position,1.);float d=-m.z;c=color*exp(-d*.0055);m.z+=.6;gl_Position=projectionMatrix*m;gl_PointSize=min(uH*(3.6+d*.02)/d,uH*.5);}', fragmentShader: 'uniform float uG;varying vec3 c;void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q);float a=pow(max(0.,1.-r),3.)*.38+exp(-r*r*60.)*.5;gl_FragColor=vec4(c*a*uG,1.);}' })); WORLD.glow.frustumCulled = false; WORLD.glow.renderOrder = 6; scene.add(WORLD.glow); }
  { /* viraj okları */ const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#e9ab05'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#111'; x.lineWidth = 12; x.strokeRect(10, 10, 236, 236); x.lineWidth = 34; x.lineJoin = 'miter'; for (const o of [66, 132]) { x.beginPath(); x.moveTo(o, 52); x.lineTo(o + 56, 128); x.lineTo(o, 204); x.stroke(); } const g0 = x.createLinearGradient(0, 0, 0, 40); g0.addColorStop(0, '#dfe8f4'); g0.addColorStop(1, '#dfe8f400'); x.fillStyle = GREEN ? 'transparent' : g0; x.beginPath(); x.moveTo(0, 0); x.lineTo(256, 0); x.lineTo(256, 22); for (let i = 256; i >= 0; i -= 16) x.lineTo(i, 14 + 14 * h2(i, 4)); x.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; MAT.chev = patch(new THREE.MeshStandardMaterial({ map: t, roughness: .5, side: THREE.DoubleSide, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .16 }), 'bkch', { vh: bakedV.vh, v: bakedV.v, fh: bakedF, li: bakedLi });
    const A = [], po = []; for (let s = 12; s < (FEST || TUN ? 0 : Math.min(R.FIN, R.LOOP ? R.LAP + 46 : 1e9)); s += 11) { const { i } = R.at(s); if (Math.abs(R.K[i]) < .011 || (s > R.t0 - 6 && s < R.t1 + 6)) continue; const sd = R.K[i] > 0 ? -1 : 1; const m = M4(s, sd * 8.35, 1.75, Math.PI - sd * .28); if (sd > 0) m.multiply(new THREE.Matrix4().makeScale(-1, 1, 1)); /* sol dönüşte ok sola */ m.multiply(new THREE.Matrix4().makeScale(-1, 1, 1)); const l = L3(m).map(v => v * 1.3); A.push({ s, m, l }); po.push({ s, m: M4(s, sd * 8.4, 0, 0), l }); }
    inst(new THREE.PlaneGeometry(1.15, 1.15), MAT.chev, A); const pg = new THREE.CylinderGeometry(.045, .045, 2.3, 6).translate(0, 1.15, 0); pg.deleteAttribute('uv'); inst(pg, MAT.metal, po); }
  if (SNOW) { /* kırmızı-beyaz kar direkleri */ const gs = []; for (let k = 0; k < 6; k++) { const g = new THREE.CylinderGeometry(.035, .035, .42, 6).translate(0, .21 + k * .42, 0); g.deleteAttribute('uv'); const cc = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < cc.length; i += 3) cc.set(k % 2 ? [.6, .03, .02] : [.7, .72, .75], i); g.setAttribute('color', new THREE.BufferAttribute(cc, 3)); gs.push(g); } const A = []; for (let s = 20; s < R.BL - 5; s += 24) for (const sd of [-1, 1]) if (nt(s) && (s < R.t0 - 3 || s > R.t1 + 3)) { const m = M4(s, sd * 8.75, 0, 0); A.push({ s, m, l: L3(m) }); } inst(mergeG(gs), bakedMat({ vertexColors: true, roughness: .5 }, 'pv'), A); }
  if (R.t0 > 0) { /* tünel ekleri: fan, çıkış levhası, kablo */ const F = [], E = []; for (let s = R.t0 + 40; s < R.t1 - 20; s += 80) for (const d of [-1.5, 1.5]) F.push({ s, m: M4(s, d, 5.25, 0), l: [.35, .21, .09] }); const f = new THREE.CylinderGeometry(.48, .48, 2.6, 18, 1, true).rotateX(Math.PI / 2); f.deleteAttribute('uv'); const f2 = new THREE.TorusGeometry(.48, .06, 6, 18).translate(0, 0, -1.3); f2.deleteAttribute('uv'); const f3 = new THREE.CircleGeometry(.46, 18).rotateY(Math.PI).translate(0, 0, -1.1); f3.deleteAttribute('uv'); inst(mergeG([f, f2, f3]), MAT.metal, F);
    for (let s = R.t0 + 25; s < R.t1; s += 45) E.push({ s, m: M4(s, 7.78, 2.35, Math.PI) }); inst(new THREE.BoxGeometry(.06, .34, .75), new THREE.MeshBasicMaterial({ color: C3(.12, 1.5, .5) }), E);
    for (const [d, h, r] of [[7.75, 3.15, .05], [7.72, 3.3, .035], [-7.75, 3.15, .07]]) { const pr = [[-r, -r], [-r, r], [r, r]]; const g = quadStrip(3, 165, (q, c) => { const s = R.t0 + 1 + q * 2; R.pt(s, d + Math.sign(d) * pr[c][0], h + pr[c][1], p); return { x: p.x, y: p.y, z: p.z }; }, {}); const a = new Float32Array(g.attributes.position.count * 3).fill(.3); g.setAttribute('aL', new THREE.BufferAttribute(a, 3)); const m = new THREE.Mesh(g, MAT.dark); m.material.side = THREE.DoubleSide; add(m); } }
  await TK(.64, 900); if (TUN) { await buildTunel(scene, Q); return; } if (FEST) await buildFestival(scene, inst, Q); else { await buildTrees(scene, inst, Q); await TK(.70); buildRocks(inst); } buildFinish(scene, orient);
}
function buildFinish(scene, orient) {
  const mk = (txt, s, col, dy) => { const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d'); const ciz = txt => { x.fillStyle = '#07090d'; x.fillRect(0, 0, 1024, 128); x.fillStyle = col; x.font = '800 92px "Saira Condensed",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 512, 70); for (let i = 0; i < 1024; i += 64) { x.fillRect(i, 0, 32, 8); x.fillRect(i + 32, 120, 32, 8); } }; ciz(txt); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (dy) { let son = txt; WORLD.kapi = y => { if (y && y !== son) { son = y; ciz(y); t.needsUpdate = true; } }; }
    const g = new THREE.PlaneGeometry(15.4, 1.9); orient(g, s, 0, 6.6, 1); scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, color: C3(1.7, 1.7, 1.7) }))); const P = []; for (const [w, h, d, X, Y] of [[.5, 7.8, .5, 8.4, 3.9], [.5, 7.8, .5, -8.4, 3.9], [17.4, .3, .6, 0, 7.75], [17.4, .3, .6, 0, 5.5], [16.8, 2.1, .3, 0, 6.6]]) { const b = new THREE.BoxGeometry(w, h, d); b.translate(X, Y, -.3); b.deleteAttribute('uv'); orient(b, s, 0, 0, 1); P.push(b); } scene.add(new THREE.Mesh(bakeGeo(mergeG(P)), MAT.dark)); };
  if (ROAD.LOOP) mk('START', 46, FEST ? '#ff5ab8' : '#ffd24a', 1); else { mk('START', 34, '#ffb14a'); mk('FINISH', ROAD.FIN, '#ff5a36'); }
}
/* ---------------- AĞAÇLAR ---------------- */
function boughTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'), r = mkRng(5); x.lineCap = 'round';
  const twig = (x0, y0, a, l, w) => { for (let t = 0; t <= 1; t += .02) { const px = x0 + Math.cos(a) * l * t, py = y0 + Math.sin(a) * l * t; for (const s of [-1, 1]) { const q = a + s * (.45 + r() * .75), n = w * (1 - t * .5) * (.55 + r() * .8); const g = (DAY || DUSK ? 58 + r() * 70 : FOGGY ? 44 + r() * 54 : RAIN ? 30 + r() * 44 : 22 + r() * 34) | 0; x.strokeStyle = `rgb(${g * (DUSK ? .86 : GREEN ? .62 : .55) | 0},${g},${g * (GREEN ? .38 : .62) | 0})`; x.lineWidth = 2; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(q) * n, py + Math.sin(q) * n); x.stroke(); } } };
  twig(128, 254, -Math.PI / 2, 240, 30); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const y = 236 - i * 23, l = (118 - i * 10) * (.85 + r() * .2); twig(128, y + r() * 8, -Math.PI / 2 + s * (.85 + r() * .3), l, 24); }
  if (SNOW) /* kar */ for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const y = 236 - i * 23, l = (104 - i * 9), a = -Math.PI / 2 + s * 1.02; for (let t = .1; t < 1; t += .07) { if (r() < .42) continue; const g = 170 + r() * 80 | 0; x.fillStyle = `rgb(${g * .88 | 0},${g * .94 | 0},${g})`; x.beginPath(); x.ellipse(128 + Math.cos(a) * l * t, y + Math.sin(a) * l * t, 12 * (1 - t * .5) * (.5 + r() * .8), 6 * (1 - t * .4) * (.6 + r() * .6), a, 0, 7); x.fill(); } } if (SNOW) for (let t = 0; t < 1; t += .05) { x.fillStyle = '#d5e2f2'; x.beginPath(); x.ellipse(128, 246 - t * 226, 8 * (1 - t * .5), 8, 0, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
async function buildTrees(scene, inst, Q) {
  const tex = boughTex(), rn = mkRng(77);
  const mk = seed => { const r = mkRng(seed), P = [], N = [], UV = [], T = RAL ? 13 : 17; for (let k = 0; k < T; k++) { const f = k / (T - 1), y = .8 + f * 7.75, len = (2.25 * Math.pow(1 - f, .82) + .38) * (.9 + r() * .2), nB = Math.round(9 - f * 4), dr = .52 - f * .75, a0 = r() * 7; for (let b = 0; b < nB; b++) { const a = a0 + b / nB * TAU + (r() - .5) * .35, l = len * (.85 + r() * .3), w = l * (RAL ? .72 : .60), c = Math.cos(a), s = Math.sin(a), ey = y - l * dr, my = y - l * dr * .35 + .06; const q = (u, v) => { const yy = v < .01 ? y : v < .6 ? my : ey, R = l * v; return [c * R - s * (u - .5) * 2 * w * (.35 + v), yy - Math.abs(u - .5) * .55 * w * v, s * R + c * (u - .5) * 2 * w * (.35 + v)]; }; const vs = [0, .5, 1]; for (let i = 0; i < 2; i++) for (const [h0, h1] of [[0, .5], [.5, 1]]) { const A = q(h0, vs[i]), B = q(h1, vs[i]), C = q(h0, vs[i + 1]), D = q(h1, vs[i + 1]); P.push(...A, ...C, ...B, ...B, ...C, ...D); UV.push(h0, vs[i], h0, vs[i + 1], h1, vs[i], h1, vs[i], h0, vs[i + 1], h1, vs[i + 1]); for (const t of [A, C, B, B, C, D]) { _n.set(t[0], 1.1 + f, t[2]).normalize(); N.push(_n.x, _n.y, _n.z); } } } }
    const tr = new THREE.CylinderGeometry(.05, .17, 8.4, 6, 1, true).translate(0, 4.2, 0).toNonIndexed(); P.push(...tr.attributes.position.array); N.push(...tr.attributes.normal.array); for (let i = 0; i < tr.attributes.position.count; i++) UV.push(.5, .02); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); return g; };
  const G = [mk(11), mk(42)];
  MAT.tree = patch(new THREE.MeshStandardMaterial({ map: tex, alphaTest: .42, side: THREE.DoubleSide, roughness: .9, envMapIntensity: .7 }), 'tree', { vh: bakedV.vh + 'varying float vH;', v: bakedV.v + 'vH=length(position.xz)/(2.6*(1.-position.y/9.6)+.3);', fh: bakedF + 'varying float vH;', col: 'diffuseColor.rgb*=mix(.32,1.,smoothstep(.15,.95,vH));', nor: 'normal=normalize((viewMatrix*vec4(normalize(vWN),0.)).xyz);', li: bakedLi });
  /* uzak ağaç: yakın modelden pişirilmiş kart */
  const rt = new THREE.WebGLRenderTarget(256, 512, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), sc = new THREE.Scene(), oc = new THREE.OrthographicCamera(-2.7, 2.7, 9.2, 0, .1, 30); oc.position.set(0, 0, 12); const bm = new THREE.ShaderMaterial({ uniforms: { t: { value: tex } }, side: THREE.DoubleSide, vertexShader: 'varying vec2 u;varying vec3 p;void main(){u=uv;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D t;varying vec2 u;varying vec3 p;void main(){vec4 c=texture2D(t,u);if(c.a<.42)discard;float h=length(p.xz)/(2.6*(1.-p.y/9.6)+.3);c.rgb*=mix(.32,1.,smoothstep(.15,.95,h))*(.75+.25*smoothstep(-2.,2.,p.z));gl_FragColor=vec4(sqrt(c.rgb),1.);}' }); sc.add(new THREE.Mesh(G[0], bm)); const re = Q.renderer, oca = re.getClearAlpha(); re.setClearColor(0x050a08, 0); re.setRenderTarget(rt); re.clear(); re.render(sc, oc); re.setRenderTarget(null); re.setClearColor(0, oca);
  const card = quadStrip(2, 2, (r, c) => ({ x: (c - .5) * 5.4, y: r * 9.2, z: 0, uv: [c, r] }), { uv: 2 }), cr = card.clone().rotateY(Math.PI / 2), far = mergeG([card, cr]); { const n = far.attributes.normal, P = far.attributes.position; for (let i = 0; i < n.count; i++) { _n.set(P.getX(i) * .35, .9, P.getZ(i) * .35).normalize(); n.setXYZ(i, _n.x, _n.y, _n.z); } }
  MAT.treeF = patch(new THREE.MeshStandardMaterial({ map: rt.texture, alphaTest: .35, side: THREE.DoubleSide, roughness: .9, envMapIntensity: .7 }), 'treeF', { vh: bakedV.vh, v: bakedV.v, fh: bakedF, col: 'diffuseColor.rgb*=diffuseColor.rgb;', nor: 'normal=normalize((viewMatrix*vec4(normalize(vWN),0.)).xyz);', li: bakedLi });
  const A = [[], []], F = [], cnt = Q.trees; for (let k = 0; k < cnt; k++) { const s = rn() * ROAD.BL, sd = rn() < .5 ? -1 : 1, d = (RAL ? 8.3 : 12.5) + Math.pow(rn(), RAL ? 1.45 : 1.7) * (RAL ? 74 : 88), q = {}; if (s > ROAD.t0 - 4 && s < ROAD.t1 + 4 && d < 30) continue; ROAD.pt(s, sd * d, 0, q); const t = TER.q(q.x, q.z); if (!t || t.d < (RAL ? 8 : 11.8)) continue; if (vn(q.x / 26, q.z / 26) < (RAL ? .16 : .33)) continue; if (RAL) { t.y = RALLI.y(q.x, q.z, s, sd * d); const u = OFF.suda(s); if (u && d < 13.5) continue; } const e = 1.5, t2 = TER.q(q.x + e, q.z), t3 = TER.q(q.x, q.z + e); if (t2 && t3 && Math.hypot(t2.y - t.y, t3.y - t.y) / e > 1.5) continue; const sc = (RAL ? .85 : .62) + rn() * (RAL ? .95 : .75); const m = new THREE.Matrix4().compose(new V3(q.x, t.y - .35, q.z), new THREE.Quaternion().setFromEuler(new THREE.Euler((rn() - .5) * .08, rn() * 7, (rn() - .5) * .08)), new V3(sc, sc * (.9 + rn() * .35), sc)); if (RAL && d < 12) OR.tas.push({ s, d: sd * d, x: q.x, z: q.z, r: .28 }); const l = lampAt(q.x, t.y + 2.5, q.z, 9, 0, 0, [0, 0, 0]).map(v => v * 1.5), v = .75 + rn() * .4, o = { s: t.s, m, l, c: C3(v, v, v) }; A[k & 1].push(o); F.push(o); }
  WORLD.treeN = F.length; inst(G[0], MAT.tree, A[0], { sh: 1, far: Q.treeNear }); inst(G[1], MAT.tree, A[1], { sh: 1, far: Q.treeNear }); inst(far, MAT.treeF, F, { near: Q.treeNear, far: 420 }); if (GREEN) { await TK(.65); buildMeadow(inst, rn); }
}
/* gündüz: yapraklı ağaçlar, çimen ve çiçek */
function buildMeadow(inst, rn) {
  const mk = (sz, fn) => { const c = document.createElement('canvas'); c.width = c.height = sz; fn(c.getContext('2d'), mkRng(3)); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const lf = mk(256, (x, r) => { for (let i = 0; i < 620; i++) { const a = r() * TAU, d = Math.pow(r(), .55) * 112, px = 128 + Math.cos(a) * d, py = 128 + Math.sin(a) * d, g = (DAY ? 105 + r() * 110 : DUSK ? 100 + r() * 90 : FOGGY ? 62 + r() * 72 : 48 + r() * 62) | 0; x.save(); x.translate(px, py); x.rotate(r() * 7); x.fillStyle = DUSK ? `rgb(${g * (1.02 + r() * .22) | 0},${g * (.56 + r() * .28) | 0},${g * .15 | 0})` : `rgb(${g * (.55 + r() * .2) | 0},${g},${g * (FOGGY ? .42 : .26) | 0})`; x.beginPath(); x.ellipse(0, 0, 9 + r() * 7, 4 + r() * 3, 0, 0, 7); x.fill(); x.restore(); } }), gt = mk(256, (x, r) => { x.lineCap = 'round'; for (let i = 0; i < 150; i++) { const b = 20 + r() * 216, h = 90 + r() * 150, l = (r() - .5) * 90, g = (DAY ? 95 + r() * 95 : DUSK ? 100 + r() * 85 : FOGGY ? 66 + r() * 70 : 46 + r() * 56) | 0; x.strokeStyle = `rgb(${g * ((DUSK ? 1.15 : .72) + r() * .25) | 0},${g},${g * .28 | 0})`; x.lineWidth = 3 + r() * 3; x.beginPath(); x.moveTo(b, 256); x.quadraticCurveTo(b + l * .2, 256 - h * .6, b + l, 256 - h); x.stroke(); } for (let i = 0; i < (DAY ? 9 : DUSK ? 4 : 2); i++) { x.fillStyle = ['#fff6d8', '#ffd23a', '#f4f0ff', '#e0588c'][i % 4]; const px = 20 + r() * 216, py = 50 + r() * 110; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(px + Math.cos(k * 1.257) * 4.5, py + Math.sin(k * 1.257) * 4.5, 4, 0, 7); x.fill(); } } });
  const nrm = 'normal=normalize((viewMatrix*vec4(normalize(vWN),0.)).xyz);', M = (map, k, col) => patch(new THREE.MeshStandardMaterial({ map, alphaTest: .4, side: THREE.DoubleSide, roughness: .9, envMapIntensity: .5 }), k, { vh: bakedV.vh + 'varying float vH;', v: bakedV.v + 'vH=clamp(position.y/' + col + ',0.,1.);', fh: bakedF + 'varying float vH;', col: 'diffuseColor.rgb*=mix(.42,1.1,vH);', nor: nrm, li: bakedLi });
  /* yapraklı ağaç: gövde + küre üstüne dağılmış yaprak kartları */ const tree = seed => { const r = mkRng(seed), P = [], N = [], V = [], L = [[0, 4.6, 0, 1.9], [1.3, 3.9, .5, 1.35], [-1.2, 4.1, -.6, 1.4], [.2, 5.7, -.3, 1.3], [-.3, 3.7, 1.2, 1.2]]; for (const [cx, cy, cz, R] of L) for (let i = 0; i < 26 * R; i++) { const u = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - u * u), n = [q * Math.cos(a), u, q * Math.sin(a)], c = [cx + n[0] * R * .85, cy + n[1] * R * .8, cz + n[2] * R * .85], s = .55 + r() * .4, t1 = new V3(n[0], n[1], n[2]).cross(new V3(r() - .5, r() - .5, r() - .5)).normalize(), t2 = new V3(...n).lerp(new V3(r() - .5, r() - .5, r() - .5), .5).cross(t1).normalize(), pt = (x, y) => [c[0] + (t1.x * x + t2.x * y) * s, c[1] + (t1.y * x + t2.y * y) * s, c[2] + (t1.z * x + t2.z * y) * s]; const A = pt(-1, -1), B = pt(1, -1), C = pt(-1, 1), D = pt(1, 1); P.push(...A, ...B, ...C, ...C, ...B, ...D); V.push(0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1); for (let k = 0; k < 6; k++) N.push(n[0] * .8, n[1] * .8 + .45, n[2] * .8); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(V, 2)); return g; };
  const tk = new THREE.CylinderGeometry(.1, .2, 4.4, 7).translate(0, 2.1, 0); tk.deleteAttribute('uv'); const A = [], Gs = []; for (let k = 0; k < (RAL ? 900 : 520); k++) { const s = rn() * ROAD.BL, sd = rn() < .5 ? -1 : 1, d = (RAL ? 9.2 : 12.5) + Math.pow(rn(), 1.5) * (RAL ? 38 : 55), q = {}; ROAD.pt(s, sd * d, 0, q); const t = TER.q(q.x, q.z); if (!t || t.d < (RAL ? 9 : 12)) continue; if (RAL) { t.y = RALLI.y(q.x, q.z, s, sd * d); if (OFF.suda(s) && d < 14) continue; if (d < 12) OR.tas.push({ s, d: sd * d, x: q.x, z: q.z, r: .3 }); } const sc = .8 + rn() * .75, v = .75 + rn() * .5; A.push({ s, c: RAL ? C3(v * (.50 + rn() * .32), v * .62, v * .50) : C3(v * (1 + rn() * .35), v, v), m: new THREE.Matrix4().compose(new V3(q.x, t.y - .3, q.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rn() * 7, 0)), new V3(sc, sc * (.9 + rn() * .3), sc)) }); }
  inst(tree(4), M(lf, 'leaf', '6.5'), A, { sh: 1, far: 260 }); inst(tk, bakedMat({ color: 0x7a624a, roughness: .9 }, 'tk'), A.map(a => ({ s: a.s, m: a.m })), { sh: 1, far: 200 });
  const gg = mergeG([0, 1, 2].map(i => { const g = new THREE.PlaneGeometry(1.5, .8).translate(0, .36, 0).rotateY(i * Math.PI / 3), n = g.attributes.normal; for (let k = 0; k < n.count; k++) n.setXYZ(k, 0, 1, 0); return g; })); for (let k = 0; k < (RAL ? 26000 : 21000); k++) { const s = rn() * ROAD.BL, sd = rn() < .5 ? -1 : 1, d = (RAL ? 5.9 : 8.9) + Math.pow(rn(), RAL ? 1.6 : 1.8) * 19, q = {}; ROAD.pt(s, sd * d, 0, q); if (vn(q.x / 7, q.z / 7) < .27) continue; let y = q.y + .12; const t = TER.q(q.x, q.z); if (!t) continue; if (t.d < (RAL ? 5.7 : 8.6)) continue; if (RAL) { y = RALLI.y(q.x, q.z, s, sd * d) + .04; const u = OFF.suda(s); if (u && y < u.y + .06) continue; } else if (d > 14.5) y = t.y; else if (d > 11.5) y = lerp(q.y, t.y, (d - 11.5) / 3); const sc = .6 + rn() * .8, v = .7 + rn() * .5; Gs.push({ s, c: RAL ? C3(v * .50, v * .66, v * .46) : C3(v, v, v * .9), m: new THREE.Matrix4().compose(new V3(q.x, y - .05, q.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rn() * 7, 0)), new V3(sc, sc * (.7 + rn() * .6), sc)) }); } inst(gg, M(gt, 'grass', '.8'), Gs, { far: 95 });
}
function buildRocks(inst) {
  const r = mkRng(9), mk = sd => { const g = new THREE.IcosahedronGeometry(1, 4), P = g.attributes.position; for (let i = 0; i < P.count; i++) { _n.fromBufferAttribute(P, i); const n = fbm(_n.x * 1.6 + sd, _n.y * 1.6 + _n.z * 2.1 + sd * 3, 3); let m = .62 + n * .8; const f = Math.max(_n.x * .7 + _n.z * .6, -_n.x * .5 + _n.y * .8, _n.z * -.8 + _n.y * .3); m *= f > .72 ? .72 / f : 1; P.setXYZ(i, _n.x * m, _n.y * m * .8, _n.z * m); } g.deleteAttribute('uv'); g.computeVertexNormals(); return g; };
  const A = []; for (let k = 0; k < 520; k++) { const s = r() * ROAD.BL, sd = r() < .5 ? -1 : 1, d = 10.4 + r() * r() * 26, q = {}; if (s > ROAD.t0 - 5 && s < ROAD.t1 + 5) continue; ROAD.pt(s, sd * d, 0, q); const t = TER.q(q.x, q.z); if (!t || t.d < 10) continue; const sc = .5 + r() * r() * 3.2, y = t.d < 13 ? q.y + .2 : t.y; if (d - sc < 9) continue; const m = new THREE.Matrix4().compose(new V3(q.x, y, q.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 7, (r() - .5) * .4)), new V3(sc, sc * (.7 + r() * .5), sc)); A.push({ s, m, l: lampAt(q.x, y + sc, q.z, 9, 0, 0, [0, 0, 0]).slice() }); }
  inst(mk(1), MAT.snow, A.filter((_, i) => i & 1)); inst(mk(6), MAT.snow, A.filter((_, i) => !(i & 1)));
}
/* ---------------- GÖKYÜZÜ ---------------- */
const MOON = new V3(...W.sun).normalize(), FOGC = C3(...W.fc), COLSKY = s => s.replace('float a=atan(r.x,r.z);', 'float a=abs(atan(r.x,r.z))+.4;').replace('mix(vec3(.10,.17,.16),vec3(.26,.32,.24),smoothstep(.3,.7,s1))', 'mix(vec3(.26,.13,.075),vec3(.52,.31,.18),smoothstep(.3,.7,s1))').replace('step(k,.5)*.85', '0.').replace('vec3(.055,.17,.52)', 'vec3(.085,.27,.66)').replace('smoothstep(-.02,.75,y),.62', 'smoothstep(-.02,.62,y),.55').replace('smoothstep(.50,.74,f)', 'smoothstep(.56,.82,f)*.8');
const DAYSKY = `varying vec3 d;uniform vec3 uM,uF;uniform float uT,uK;
    float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n(p);p=mat2(.8,.6,-.6,.8)*p*2.03+7.1;a*=.5;}return s;}
    void main(){vec3 r=normalize(d);float y=r.y,m=max(dot(r,uM),0.);vec3 c=mix(uF*1.02,vec3(.055,.17,.52),pow(smoothstep(-.02,.75,y),.62));c+=vec3(1.,.86,.62)*(pow(m,6.)*.12+pow(m,60.)*.35+smoothstep(.9994,.9998,m)*30.);
      vec2 cp=r.xz/(max(y,0.)+.13)*.72+vec2(uT*.0035,0.);float f=fb(cp),cl=smoothstep(.50,.74,f)*smoothstep(.02,.16,y);float sh=fb(cp+uM.xz*.10);vec3 cc=mix(vec3(.60,.68,.80),vec3(1.55,1.50,1.42),smoothstep(-.10,.16,f-sh+.06));cc+=vec3(1.,.85,.6)*pow(m,8.)*.5;c=mix(c,cc,cl*.93);
      float a=atan(r.x,r.z);for(int i=0;i<4;i++){float k=float(i),hh=(.175-.036*k)*(.30+1.15*fb(vec2(a*(2.2+k*1.5)+k*13.,k*5.)));float e=smoothstep(hh+.0022,hh-.0022,y);float s1=fb(vec2(a*(26.+k*16.)+y*30.,y*(40.+k*18.)));vec3 mc=mix(vec3(.10,.17,.16),vec3(.26,.32,.24),smoothstep(.3,.7,s1));mc=mix(mc,vec3(.9,.94,1.),smoothstep(.62,.80,y/hh*.8+s1*.35)*step(k,.5)*.85);mc=mix(mc,uF,.72-.15*k);c=mix(c,mc,e);}
      c=mix(uF,c,smoothstep(-.02,.045,y));gl_FragColor=vec4(c*uK,1.);}`;
const SKYN = DAYSKY.slice(0, DAYSKY.indexOf('void main'));
/* akşamüstü: ufukta alçak güneş, altı kızıl aydınlanan bulutlar */
const DUSKSKY = SKYN + `void main(){vec3 r=normalize(d);float y=r.y,m=max(dot(r,uM),0.);float hz=exp(-max(y,0.)*5.2);vec3 c=mix(vec3(.075,.10,.27),vec3(.30,.20,.34),smoothstep(.62,.12,y));c=mix(c,vec3(1.05,.43,.17),hz*(.40+.60*pow(m,2.)));c+=vec3(1.3,.62,.22)*(pow(m,10.)*.35+pow(m,90.)*.9)+vec3(1.,.62,.30)*smoothstep(.9990,.9996,m)*22.;
      vec2 cp=r.xz/(max(y,0.)+.12)*.62+vec2(uT*.003,0.);float f=fb(cp*vec2(1.,1.7)),cl=smoothstep(.46,.74,f)*smoothstep(.015,.14,y);float sh=fb(cp*vec2(1.,1.7)+uM.xz*.12);vec3 cc=mix(vec3(.20,.13,.23),vec3(1.55,.60,.26),smoothstep(-.12,.16,f-sh+.05)*(.35+.65*pow(m*.5+.5,2.)));cc+=vec3(1.4,.7,.3)*pow(m,12.)*.6;c=mix(c,cc,cl*.9);
      float a=atan(r.x,r.z);for(int i=0;i<4;i++){float k=float(i),hh=(.165-.034*k)*(.30+1.15*fb(vec2(a*(2.2+k*1.5)+k*13.,k*5.)));float e=smoothstep(hh+.0022,hh-.0022,y);float s1=fb(vec2(a*(26.+k*16.)+y*30.,y*(40.+k*18.)));vec3 mc=mix(vec3(.13,.070,.085),vec3(.34,.16,.12),smoothstep(.3,.7,s1));mc=mix(mc,uF*(.55+.75*pow(m,3.)),.66-.15*k);c=mix(c,mc,e);}
      c=mix(uF*(.8+.6*pow(m,3.)),c,smoothstep(-.02,.05,y));gl_FragColor=vec4(c*uK,1.);}`;
/* sis: ufuk erir, güneş soluk bir leke */
const FOGSKY = SKYN + `void main(){vec3 r=normalize(d);float y=r.y,m=max(dot(r,uM),0.);vec3 c=mix(uF,vec3(.60,.67,.74),smoothstep(.05,.8,y)*.8);float f=fb(r.xz/(max(y,0.)+.25)*1.1+vec2(uT*.006,uT*.002));c*=.90+.20*f;c+=vec3(1.,.94,.80)*(pow(m,5.)*.16+pow(m,40.)*.26+smoothstep(.9975,.9993,m)*.55);
      float a=atan(r.x,r.z);for(int i=0;i<3;i++){float k=float(i),hh=(.17-.045*k)*(.35+1.1*fb(vec2(a*(2.4+k*1.7)+k*13.,k*5.)));float e=smoothstep(hh+.012,hh-.012,y)*smoothstep(-.02,hh*.9,y);c=mix(c,uF*(.86-.05*k),e*.55);}
      c=mix(uF,c,smoothstep(.0,.16,y));gl_FragColor=vec4(c*uK,1.);}`;
/* yağmurlu gece: alçak bulut, ufukta zayıf şehir ışığı, arada uzak şimşek */
const RAINSKY = SKYN + `void main(){vec3 r=normalize(d);float y=r.y;vec2 cp=r.xz/(max(y,0.)+.20);float f=fb(cp*1.2+vec2(uT*.012,uT*.004)),g=fb(cp*2.6-vec2(uT*.02,0.));vec3 c=mix(vec3(.012,.018,.028),vec3(.058,.074,.098),smoothstep(.25,.80,f*.7+g*.3));c=mix(c,vec3(.075,.060,.050),exp(-max(y,0.)*7.)*.5);float t=uT/13.,ti=floor(t),tf=fract(t);float fl=step(.45,h(vec2(ti,3.)))*exp(-tf*26.)*(.6+.4*sin(tf*260.));c+=vec3(.30,.38,.55)*fl*smoothstep(.2,.8,g)*smoothstep(.75,0.,y);
      float a=atan(r.x,r.z);for(int i=0;i<3;i++){float k=float(i),hh=(.150-.038*k)*(.35+1.1*fb(vec2(a*(2.4+k*1.7)+k*13.,k*5.)));float e=smoothstep(hh+.004,hh-.004,y);c=mix(c,mix(vec3(.012,.018,.024),uF,.45+.12*k),e);}
      c=mix(uF,c,smoothstep(-.015,.07,y));gl_FragColor=vec4(c*uK,1.);}`;
/* festival: mor ufuk, uzakta şehir ışıkları */
const FESTSKY = SKYN + `void main(){vec3 r=normalize(d);float y=r.y,a=atan(r.x,r.z);vec3 c=mix(vec3(.040,.018,.082),vec3(.005,.006,.020),smoothstep(0.,.55,y));c+=vec3(.16,.045,.17)*exp(-max(y,0.)*9.)+vec3(.05,.03,.13)*exp(-max(y,0.)*3.2)*(.5+.5*sin(a*2.+1.));
      vec2 sp=r.xz/(abs(y)+.35)*70.;vec2 g=floor(sp),f=fract(sp)-.5;float q=h(g);vec2 of=(vec2(h(g+3.),h(g+7.))-.5)*.7;c+=step(.95,q)*exp(-dot(f-of,f-of)*(90.+500.*h(g+1.)))*(.7+.3*sin(uT*2.+q*90.))*vec3(.8,.85,1.2)*.8*smoothstep(.12,.4,y);
      vec2 cp=r.xz/(max(y,0.)+.2);float cl=smoothstep(.45,.85,fb(cp*.9+vec2(uT*.004,0.)))*smoothstep(.02,.2,y);c+=vec3(.050,.018,.066)*cl;
      for(int i=0;i<2;i++){float k=float(i),n0=130.+k*70.,ci=floor(a*n0/6.2832),w=h(vec2(ci,k+2.)),hh=(.020+.052*w*w)*(1.-.35*k);if(y<hh&&y>-.01){vec2 wn=vec2(fract(a*n0/6.2832)*5.,y*330.);float l=step(.62,h(floor(wn)+ci*7.))*step(.25,fract(wn.x))*step(.35,fract(wn.y));c=mix(vec3(.020,.012,.036),vec3(.03,.018,.05),k)+l*mix(vec3(1.,.66,.32),vec3(.5,.7,1.),step(.7,h(floor(wn)+3.)))*.38;}}
      c=mix(uF,c,smoothstep(-.02,.012,y));gl_FragColor=vec4(c*uK,1.);}`;
function skyMat() {
  return new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { uM: { value: MOON }, uF: { value: FOGC }, uT: U.uTime, uK: { value: 1 } }, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: FEST ? FESTSKY : RAL ? DAYSKY.replace('float a=atan(r.x,r.z);', 'float a=abs(atan(r.x,r.z))+.4;') : OFR ? COLSKY(DAYSKY) : DAY ? DAYSKY : DUSK ? DUSKSKY : FOGGY ? FOGSKY : RAIN ? RAINSKY : `varying vec3 d;uniform vec3 uM,uF;uniform float uT,uK;
    float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
    void main(){vec3 r=normalize(d);float y=r.y;vec3 c=mix(vec3(.034,.056,.108),vec3(.006,.011,.030),smoothstep(0.,.62,y));float m=max(dot(r,uM),0.);
      vec2 sp=r.xz/(abs(y)+.35)*70.;vec2 g=floor(sp),f=fract(sp)-.5;float q=h(g);vec2 of=(vec2(h(g+3.),h(g+7.))-.5)*.7;float st=step(.93,q)*exp(-dot(f-of,f-of)*(90.+500.*h(g+1.)))*(.7+.3*sin(uT*2.+q*90.));
      vec2 cp=r.xz/(max(y,0.)+.16);float cl=smoothstep(.46,.86,fb(cp*.95+vec2(uT*.004,0.)))*smoothstep(.02,.2,y);
      c+=st*vec3(.8,.9,1.2)*1.1*(1.-cl)*smoothstep(.05,.3,y);
      c+=vec3(.42,.52,.75)*(pow(m,14.)*.10+pow(m,220.)*.5);float dk=smoothstep(.99925,.99945,m);vec2 mp=(r.xz-uM.xz)*60.;c+=dk*vec3(3.4,3.5,3.6)*(.62+.5*n(mp+4.))*(1.-cl*.8);
      c=mix(c,vec3(.032,.044,.074)+vec3(.30,.36,.50)*pow(m,5.)*(.25+.75*fb(cp*2.1)),cl*.86);
      float a=atan(r.x,r.z);vec3 fo=uF;
      for(int i=0;i<3;i++){float k=float(i),hh=(.155-.040*k)*(.35+1.1*fb(vec2(a*(2.4+k*1.7)+k*13.,k*5.)));float e=smoothstep(hh+.0025,hh-.0025,y);float sn=1.-abs(fb(vec2(a*(30.+k*18.)+y*22.,y*(26.+k*10.)))*2.-1.);vec3 mc=mix(vec3(.026,.036,.066),${NITE ? 'vec3(.031,.043,.066)' : 'vec3(.074,.096,.150)'},smoothstep(.55,1.,sn+(y/hh-.6)*.25))*(1.-.22*k);mc=mix(mc,fo,smoothstep(hh,0.,y)*.8);c=mix(c,mc,e);}
      c=mix(fo,c,smoothstep(-.015,.05,y));gl_FragColor=vec4(c*uK,1.);}` });
}
