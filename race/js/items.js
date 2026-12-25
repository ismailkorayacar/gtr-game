/* Yol üstü N2O tüpleri: alınca nitro dolar, mıknatıs açıkken araca çekilir */
'use strict';
const ITEMS = { L: [] };
ITEMS.build = scene => { /* off-road ve rallide nitro yok */ if (OFR) return;
  const cy = new THREE.CylinderGeometry(.24, .24, .86, 20), nk = new THREE.CylinderGeometry(.09, .15, .2, 14).translate(0, .53, 0), cp = new THREE.CylinderGeometry(.13, .13, .08, 14).translate(0, .66, 0), bd = new THREE.CylinderGeometry(.247, .247, .30, 20, 1, true), M = new THREE.MeshStandardMaterial({ color: 0x1c56ff, metalness: .7, roughness: .25, emissive: 0x0a2cff, emissiveIntensity: .55, envMapIntensity: 1.6 }), S = new THREE.MeshStandardMaterial({ color: 0xd9dee8, metalness: 1, roughness: .2, envMapIntensity: 1.4 });
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#f4f7ff'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#1438c8'; x.font = 'italic 900 46px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('N2O', 64, 35); x.fillText('N2O', 192, 35); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const B = new THREE.MeshBasicMaterial({ map: t, color: C3(1.1, 1.1, 1.15) }), rg = new THREE.TorusGeometry(.72, .022, 8, 40).rotateX(Math.PI / 2), RM = new THREE.MeshBasicMaterial({ color: C3(.5, 1.7, 5) });
  for (let s = 150, k = 0; s < (ROAD.LOOP ? ROAD.LAP - 44 : ROAD.FIN - 40); s += 205, k++) { if (OFR && OFF.suda(s)) continue; const g = new THREE.Group(), b = new THREE.Group(); b.add(new THREE.Mesh(cy, M), new THREE.Mesh(nk, S), new THREE.Mesh(cp, S), new THREE.Mesh(bd, B)); b.rotation.z = .3; b.position.y = 1.0; const r = new THREE.Mesh(rg, RM); r.position.y = .14; g.add(b, r); scene.add(g); ITEMS.L.push({ g, b, r, s, d0: [-2.6, 2.6, 0][k % 3], off: 0 }); }
  ITEMS.reset();
};
ITEMS.reset = () => { const p = {}; ITEMS.px = null; for (const i of ITEMS.L) { i.off = 0; i.pull = 0; i.d = i.d0; ROAD.pt(i.s, i.d, 0, p); i.x = i.ox = p.x; i.y = i.oy = p.y; i.z = i.oz = p.z; i.g.position.set(p.x, p.y, p.z); i.b.scale.setScalar(1); i.r.scale.setScalar(1); } };
/* toplama: iki kare arasında gidilen yol taranır (hızda atlanmaz); mıknatıs tüpü araca kesin ulaştırır; alınan tüp araca çekilip küçülür, halkası açılır */
ITEMS.step = (dt, t, S, mag, got) => {
  let ax = ITEMS.px ?? S.x, az = ITEMS.pz ?? S.z; if (Math.hypot(S.x - ax, S.z - az) > 30) { ax = S.x; az = S.z; } ITEMS.px = S.x; ITEMS.pz = S.z; const vx = S.x - ax, vz = S.z - az, vv = vx * vx + vz * vz;
  for (const i of ITEMS.L) {
    let ds = i.s - S.N.s; if (ROAD.LOOP) { ds = ((ds % ROAD.LAP) + ROAD.LAP * 1.5) % ROAD.LAP - ROAD.LAP / 2; /* her turda tüpler yenilenir */ if (i.off && ds < -80) { i.off = i.pull = 0; i.x = i.ox; i.y = i.oy; i.z = i.oz; i.g.position.set(i.x, i.y, i.z); i.b.scale.setScalar(1); i.r.scale.setScalar(1); } } i.g.visible = i.off < .38 && ds > -60 && ds < 240; if (!i.g.visible) continue; i.b.rotation.y = t * 2.4; i.b.position.y = 1.0 + Math.sin(t * 2.6 + i.s) * .1;
    if (i.off) { i.off += dt; const k = Math.min(1, i.off / .38), e = k * k * (3 - 2 * k); i.g.position.set(lerp(i.x, S.x, e), lerp(i.y, S.y, e), lerp(i.z, S.z, e)); i.b.scale.setScalar(Math.max(.01, 1 - e)); i.b.rotation.y = t * 16; i.r.scale.setScalar(1 + e * 1.3); continue; }
    if (i.pull || mag && ds > -4 && ds < 26) { i.pull = Math.min(1, i.pull + dt * 2.6); const e = i.pull * i.pull; i.x = lerp(i.ox, S.x, e); i.y = lerp(i.oy, S.y, e); i.z = lerp(i.oz, S.z, e); i.g.position.set(i.x, i.y, i.z); }
    const u = vv > 1e-6 ? clamp(((i.x - ax) * vx + (i.z - az) * vz) / vv, 0, 1) : 1; if (i.pull >= 1 || Math.hypot(ax + vx * u - i.x, az + vz * u - i.z) < 2.3) { i.off = .001; got(i); }
  } };
