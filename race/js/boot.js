/* Yarış sayfası: ana oyundan gelen ayarla yeni motoru başlatır, sonucu geri yollar */
'use strict';
let CFG = null; const hub = m => parent.postMessage(Object.assign({ msj: 1 }, m), '*');
const ACC = { push() { }, coins: () => 0 }, VER = { v: '' };
addEventListener('message', e => { if (e.source !== parent || !e.data || !e.data.msj) return; const m = e.data; if (m.t === 'init' && !CFG) { CFG = m.cfg; window.__MAP = CFG.map; const L = ['track', 'world', 'car', 'fx', 'motor', 'audio', 'agents', 'pve', 'duello', 'items', 'hud', 'modes', 'main'], v = m.v || ''; if (CFG.map === 'festival') L.splice(2, 0, 'festival'); if (CFG.map === 'tunel') L.splice(2, 0, 'tunel'); if (CFG.map === 'col' || CFG.map === 'ralli') L.splice(2, 0, 'offroad'); if (CFG.map === 'ralli') L.splice(2, 0, 'ralli'); L.forEach(n => { const s = document.createElement('script'); s.async = false; s.src = 'js/' + n + '.js' + v; s.onerror = () => hub({ t: 'err', m: 'yüklenemedi: ' + n }); document.body.append(s); }); } else if (window.G && G.msg) G.msg(m); });
addEventListener('error', e => hub({ t: 'err', m: String(e.message) }));
hub({ t: 'hi' });
