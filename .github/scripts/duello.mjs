/* Düello bildirimi: rekoru geçilen oyuncunun telefonuna haber verir. Bağımlılık yok; 5 dakikada bir çalışır.
   Kayıtlar: ghosts/d1_e_<mod>__<oyuncu> rekor, ghosts/d1_r_<rakip>__<oyuncu> düello sonucu, pt/<cihaz> bildirim izni, dbil/<kayıt> gönderildi notu */
import crypto from 'node:crypto';
const AD = { or: 'Off-Road', tss: '8 km Rekoru', ct: 'Max 300 km/s', dc: '5km Rekoru', rg: 'Ralli - Solo', wr: 'Kış Rallisi' };
const sn = t => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };
export function karar({ q, benimki, onunki, gonderilen }) {
  /* yalnız rekor gerçekten geçildiyse; aynı rekor için ikinci kez gönderilmez */
  if (!q || !(q.b > 5) || !(q.w > 0) || !(benimki > 5) || !(onunki > 5)) return false;
  return q.b < benimki - .004 && onunki <= q.b + .02 && gonderilen !== benimki;
}
export const mesaj = (n, ev, b, t, u) => ({ title: n + ' düelloda seni geçti!', body: AD[ev] + ' · ' + sn(b) + ' (' + (t - b).toFixed(2) + ' sn hızlı). Düellosuna cevap ver!', url: './#d=' + ev + '.' + u });
const dege = v => v == null ? undefined : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dege(x)])) : undefined;
const alan = d => Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, dege(v)]));
export function anahtar(ham) {
  let raw = ham.trim(); const m = raw.match(/-----BEGIN PRIVATE KEY-----([\s\S]*?)-----END PRIVATE KEY-----(?:\\n|\s)*/);
  if (m) raw = raw.replace(m[0], () => '-----BEGIN PRIVATE KEY-----\\n' + m[1].replace(/\\n|\s/g, '').match(/.{1,64}/g).join('\\n') + '\\n-----END PRIVATE KEY-----\\n');
  return JSON.parse(raw);
}
async function ana() {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { console.log('Anahtar tanımlı değil.'); return; }
  const sa = anahtar(process.env.FIREBASE_SERVICE_ACCOUNT), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
  const g = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3000 });
  const jwt = g + '.' + crypto.createSign('RSA-SHA256').update(g).sign(sa.private_key).toString('base64url');
  const tr = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) })).json(); if (!tr.access_token) throw new Error('oturum açılamadı: ' + tr.error);
  const P = 'projects/' + sa.project_id, K = 'https://firestore.googleapis.com/v1/' + P + '/databases/(default)/documents', H = { authorization: 'Bearer ' + tr.access_token, 'content-type': 'application/json' };
  const iste = async (u, o) => { const r = await fetch(u, { headers: H, ...o }); if (r.status === 404) return null; const j = await r.json(); if (!r.ok) { const e = new Error((j.error && j.error.status) || r.status); e.kod = r.status; throw e; } return j; };
  const oku = async p => { const d = await iste(K + '/' + p); return d && d.fields ? alan(d) : null; };
  const yaz = (p, f) => iste(K + '/' + p, { method: 'PATCH', body: JSON.stringify({ fields: f }) });
  const sor = async (kol, alanAdi, op, deger, sira, lim) => (await iste(K + ':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: kol }], where: { fieldFilter: { field: { fieldPath: alanAdi }, op, value: deger } }, ...(sira ? { orderBy: [{ field: { fieldPath: sira }, direction: 'ASCENDING' }] } : {}), limit: lim } }) }) || []).filter(x => x.document).map(x => ({ id: x.document.name.split('/').pop(), ...alan(x.document) }));
  const son = (await oku('dbil/_son') || {}).t || Date.now() - 36e5, L = await sor('ghosts', 'ts', 'GREATER_THAN', { integerValue: String(Math.floor(son)) }, 'ts', 300);
  let bak = 0, git = 0, cihaz = 0, sil = 0;
  for (const r of L) {
    if (!String(r.k).startsWith('d1_r_') || typeof r.u !== 'string' || !/^\w{6,64}$/.test(r.u)) continue; const hedef = r.k.slice(5); if (!/^\w{6,64}$/.test(hedef) || hedef === r.u) continue; let e; try { e = JSON.parse(r.d).e; } catch (x) { continue; } bak++;
    const not = await oku('dbil/' + r.id) || {}; let degisti = 0;
    for (const ev of Object.keys(AD)) { const q = e && e[ev]; if (!q) continue; const [a, b] = await Promise.all([oku('ghosts/d1_e_' + ev + '__' + hedef), oku('ghosts/d1_e_' + ev + '__' + r.u)]); if (!karar({ q, benimki: a && a.t, onunki: b && b.t, gonderilen: not[ev] })) continue;
      const data = mesaj(String(r.n || 'Bir oyuncu').replace(/[\u0000-\u001f]/g, '').slice(0, 12), ev, q.b, a.t, r.u), C = (await sor('pt', 'u', 'EQUAL', { stringValue: hedef }, '', 10)).filter(d => !d.off); git++;
      for (const c of C) try { await iste('https://fcm.googleapis.com/v1/' + P + '/messages:send', { method: 'POST', body: JSON.stringify({ message: { token: c.id, data, webpush: { headers: { Urgency: 'high', TTL: '86400' } } } }) }) === null ? (await iste(K + '/pt/' + encodeURIComponent(c.id), { method: 'DELETE' }), sil++) : cihaz++; } catch (x) { console.log('gönderilemedi:', x.message); }
      not[ev] = a.t; degisti = 1; }
    if (degisti) await yaz('dbil/' + r.id, Object.fromEntries(Object.entries(not).map(([k, v]) => [k, { doubleValue: v }])));
  }
  if (L.length) await yaz('dbil/_son', { t: { integerValue: String(Math.floor(Math.min(Date.now(), Math.max(...L.map(r => +r.ts || 0))))) } });
  console.log('Yeni kayıt', L.length, '· düello', bak, '· haber', git, '· cihaz', cihaz, '· silinen', sil);
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) ana().catch(e => { console.error('HATA', e.message); process.exit(1); });
