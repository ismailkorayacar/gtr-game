/* Arayüz: oyun içi görseller, yeni motorun sonuç düzeni */
(function () {
  const V = window.NX_V || ''; CARS.forEach(c => { const u = 'assets/ui/cars/' + c[0] + '.webp' + V; Object.defineProperty(thumbs, c[0], { get: () => u, set() { }, configurable: true, enumerable: true }); try { localStorage.removeItem(TBK + c[0]); } catch (e) { } }); thumbAsync = function (i, cb) { cb && cb(); }; saveTb = function () { }; try { galBtnUI(); } catch (e) { }
  const im = document.createElement('div'); im.hidden = true; document.body.appendChild(im);
  /* sonuç ekranı: arkada bitiş sinematiği akar; mod adı, başlık, satırlar ve düğmeler solda */
  const R = $('res'), sc = () => { if (!document.body.classList.contains('nxr') || R.style.display === 'none') return; R.style.setProperty('background', 'none', 'important'); };
  new MutationObserver(sc).observe(R, { attributes: true, attributeFilter: ['style', 'class'] }); new MutationObserver(sc).observe(document.body, { attributes: true, attributeFilter: ['class'] });
})();
