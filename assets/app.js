(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // İlan fotoğrafları ayrı bir adresten (Cloudflare R2) sunulabilir; boşsa sitenin kendi /medya klasörü
  const MEDYA_BASE = window.MEDYA_BASE || '';
  const mu = p => ((MEDYA_BASE && /^medya\/ilanlar\//.test(p)) ? MEDYA_BASE : (window.SITE_BASE || '/')) + p;

  /* Mobil ilan sekmeleri: İlan Bilgileri | Açıklama | Konumu (yalnızca telefonda görünür) */
  const dtTabs = document.querySelector('.dt-tabs');
  if (dtTabs) {
    const mobil = () => matchMedia('(max-width: 767px)').matches;
    const setTab = (t, kaydir) => {
      if (t === 'bilgi') delete document.documentElement.dataset.mtab; else document.documentElement.dataset.mtab = t;
      dtTabs.querySelectorAll('[data-mtab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mtab === t)));
      if (kaydir) {
        const hdr = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hdr-h')) || 64;
        const y = dtTabs.getBoundingClientRect().top + scrollY - hdr;
        if (t !== 'bilgi' || scrollY > y) scrollTo({ top: Math.max(0, y), behavior: 'auto' });
      }
    };
    dtTabs.addEventListener('click', e => { const b = e.target.closest('[data-mtab]'); if (b) setTab(b.dataset.mtab, true); });
    document.querySelector('.dt-loc')?.addEventListener('click', e => { if (mobil()) { e.preventDefault(); setTab('konum', true); } });
    if (location.hash === '#konum' && mobil()) setTab('konum', false);
    matchMedia('(max-width: 767px)').addEventListener?.('change', m => { if (!m.matches) setTab('bilgi', false); });
  }

  /* Çerez onayı (yalnızca Google Tag Manager tanımlıysa görünür; Consent Mode v2) */
  function cerezSecildi() { try { return !!localStorage.getItem('cerezOnay'); } catch { return true; } }
  const cBar = document.getElementById('cerezBar');
  if (cBar) {
    if (!cerezSecildi()) { cBar.hidden = false; requestAnimationFrame(() => cBar.classList.add('on')); }
    cBar.addEventListener('click', e => {
      const b = e.target.closest('[data-cerez]'); if (!b) return;
      const evet = b.dataset.cerez === 'evet';
      try { localStorage.setItem('cerezOnay', evet ? 'evet' : 'hayir'); } catch { /* depolama kapalı */ }
      if (evet && typeof window.gtag === 'function') {
        window.gtag('consent', 'update', { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'granted' });
      }
      cBar.classList.remove('on'); setTimeout(() => { cBar.hidden = true; }, 250);
      document.dispatchEvent(new Event('cerez-secildi'));
    });
  }
  document.addEventListener('click', e => {
    if (!e.target.closest('[data-cerez-sifirla]')) return;
    try { localStorage.removeItem('cerezOnay'); } catch { /* depolama kapalı */ }
    location.reload();
  });

  /* Yönetim paneli kullanıcısının sekmesi istemeden siteye düşerse paneli geri açar; panel başka sekmedeyse "Panele dön"
     düğmesi gösterir. İşareti yalnızca panele giriş yapılmış tarayıcı taşır; ziyaretçide hiçbir şey çalışmaz. */
  const panelSon = () => { try { return Number(localStorage.getItem('mx-panel-son') || 0); } catch { return 0; } };
  if (window.self === window.top) {
    const kok = window.SITE_BASE || '/';
    const panelAcik = async () => {
      try { return (await navigator.locks.query()).held.some(l => l.name === 'mx-panel'); } catch { return false; }
    };
    const iz = olay => {
      try {
        const l = JSON.parse(localStorage.getItem('mx-iz') || '[]');
        l.push([new Date().toISOString().slice(0, 19), 'site ' + location.pathname, olay, tur(), document.referrer ? 'yönlendiren var' : 'yönlendiren yok', history.length].join(' | '));
        localStorage.setItem('mx-iz', JSON.stringify(l.slice(-60)));
      } catch { /* depolama kapalı */ }
    };
    const tur = () => performance.getEntriesByType('navigation')[0]?.type || '';
    let not = null, kapatildi = false;
    const notGoster = async () => {
      const yas = Date.now() - panelSon();
      const goster = !kapatildi && panelSon() && (yas < 30 * 6e4 || (yas < 12 * 36e5 && await panelAcik()));
      if (!goster) { not?.remove(); not = null; return; }
      if (not) return;
      not = document.createElement('div');
      not.className = 'panel-notu';
      not.setAttribute('role', 'status');
      not.innerHTML = `<p><strong>Burası web sitesi.</strong> Yaptığınız işler panelde duruyor.</p><a href="${kok}yonetim/">Panele dön</a><button type="button" aria-label="Bu notu kapat">×</button>`;
      not.querySelector('button').addEventListener('click', () => { kapatildi = true; notGoster(); });
      document.body.append(not);
    };
    const gelis = async persisted => {
      if (!panelSon()) return;
      const geri = persisted || tur() !== 'navigate';
      let ayniSekme = false;
      try { ayniSekme = !!sessionStorage.getItem('mx-panelden'); } catch { /* depolama kapalı */ }
      const baglanti = !geri && document.referrer.startsWith(location.origin);
      if (baglanti) { try { sessionStorage.removeItem('mx-panelden'); } catch { /* depolama kapalı */ } iz('bağlantıyla geldi'); return notGoster(); }
      const ana = location.pathname === kok;
      const dondur = (ana && (ayniSekme || Date.now() - panelSon() < 30 * 6e4)) || (ayniSekme && geri);
      if (dondur && await panelAcik()) await new Promise(r => setTimeout(r, 500)); // eski sayfa henüz kapanıyor olabilir
      if (dondur && !(await panelAcik())) { iz('panele geri döndürüldü'); location.replace(`${kok}yonetim/`); return; }
      try { sessionStorage.removeItem('mx-panelden'); } catch { /* depolama kapalı */ }
      iz('sitede kaldı');
      notGoster();
    };
    // Arka planda yüklenen sekme, kullanıcı ona geçene kadar bekler
    addEventListener('pageshow', e => {
      if (document.visibilityState === 'visible') return gelis(e.persisted);
      document.addEventListener('visibilitychange', () => gelis(e.persisted), { once: true });
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') notGoster(); });
  }

  /* İlan sayacı: kişisel veri tutmadan, ilan başına görüntülenme ve iletişim tıklaması sayılır (panelde görünür) */
  const ilanSlug = (location.pathname.match(/\/ilan\/([^/]+)/) || [])[1] || '';
  const sayac = (tur, slug = ilanSlug) => {
    if (!slug || !window.MEDYA_BASE || /[?&]onizleme=/.test(location.search) || window.self !== window.top) return;
    try { navigator.sendBeacon(`${window.MEDYA_BASE}sayac/${encodeURIComponent(decodeURIComponent(slug))}/${tur}`); } catch { /* sayaç isteğe bağlı */ }
  };
  window.mxSayac = sayac;
  if (ilanSlug && document.querySelector('.dt-h')) {
    try {
      const k = 'mx-gor-' + ilanSlug;
      if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, '1'); sayac('goruntulenme'); }
    } catch { sayac('goruntulenme'); }
  }

  /* Google Tag Manager olayları: WhatsApp, telefon ve e-posta tıklamaları (GTM'de dönüşüm olarak kullanılabilir) */
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]'); if (!a) return;
    const h = a.getAttribute('href') || '';
    // wa.me/?text=… ilanı paylaşmaktır (müşteri iletişimi değil); ayrı sayılır
    const paylasim = /wa\.me\/\?text=|whatsapp:\/\/send\?text=/i.test(h);
    const tur = paylasim ? 'paylasim_tiklama' : /wa\.me|whatsapp/i.test(h) ? 'whatsapp_tiklama' : /^tel:/i.test(h) ? 'telefon_tiklama' : /^mailto:/i.test(h) ? 'eposta_tiklama' : '';
    if (!tur) return;
    if (ilanSlug) sayac(tur.replace('_tiklama', ''));
    if (!window.dataLayer) return;
    window.dataLayer.push({ event: tur, ilan_slug: ilanSlug ? decodeURIComponent(ilanSlug) : '', sayfa_yolu: location.pathname });
  }, true);

  /* Haftanın Fırsatı bildirim baloncuğu (ana sayfa ve ilan listesi) */
  const fPop = document.getElementById('firsatPop');
  if (fPop) {
    let kapali = false;
    try { kapali = sessionStorage.getItem('firsatPopKapali') === '1'; } catch { /* depolama kapalı */ }
    const zatenFirsatta = new URLSearchParams(location.search).get('d') === 'Firsat';
    const gosterSimdi = () => { fPop.hidden = false; requestAnimationFrame(() => fPop.classList.add('on')); };
    const goster = () => {
      if (document.querySelector('.sbar')) {
        const kontrol = () => {
          if (window.scrollY > 260) {
            removeEventListener('scroll', kontrol);
            gosterSimdi();
          }
        };
        if (window.scrollY > 260) gosterSimdi();
        else addEventListener('scroll', kontrol, { passive: true });
      } else {
        setTimeout(gosterSimdi, 2200);
      }
    };
    // Çerez seçimi bekleniyorsa baloncuk onunla üst üste binmesin: seçimden sonra gösterilir
    if (!kapali && !zatenFirsatta) {
      const cb = document.getElementById('cerezBar');
      if (cb && !cerezSecildi()) document.addEventListener('cerez-secildi', goster, { once: true });
      else goster();
    }
    fPop.querySelector('.firsat-pop-x').addEventListener('click', () => {
      fPop.classList.remove('on'); setTimeout(() => { fPop.hidden = true; }, 250);
      try { sessionStorage.setItem('firsatPopKapali', '1'); } catch { /* depolama kapalı */ }
    });
  }

  /* Konum kutusu: Harita <-> 360° sokak görünümü */
  document.addEventListener('click', e => {
    const b = e.target.closest('.konum-tabs [data-kv]');
    if (!b) return;
    const box = b.closest('.konum-box');
    const f = box && box.querySelector('iframe');
    const url = b.dataset.kv === 'sv' ? box.dataset.sv : box.dataset.map;
    if (!f || !url) return;
    if (f.getAttribute('src') !== url) f.setAttribute('src', url);
    box.querySelectorAll('[data-kv]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  });

  /* Turkish-insensitive text normalizer so "deniz manzarali", "saskinbakkal", "dubleks" match cleanly */
  const normTR = s => String(s || '')
    .toLocaleLowerCase('tr')
    .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
    .replace(/ı/g, 'i').replace(/i̇/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/²/g, '2')
    .replace(/\s+/g, ' ')
    .trim();

  const matchesQuery = (haystackNorm, rawQ) => {
    const q = normTR(rawQ);
    if (!q) return true;
    const tokens = q.split(' ').filter(Boolean);
    return tokens.every(tok => haystackNorm.includes(tok));
  };

  /* ---------- Sticky Header Shadow ---------- */
  const hdr = $('#hdr');
  if (hdr) {
    const onScroll = () => hdr.classList.toggle('sc', scrollY > 6);
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------- Mobile Full-Height Drawer ---------- */
  const drawer = $('#drawer');
  const burger = $('#burger');
  const closeDrawerBtn = $('#drawerClose');
  function setDrawer(open) {
    if (!drawer) return;
    drawer.classList.toggle('open', open);
    document.body.classList.toggle('lock', open);
    if (burger) {
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Menüyü kapat' : 'Menüyü aç');
    }
  }
  if (burger) burger.addEventListener('click', () => setDrawer(!drawer.classList.contains('open')));
  if (closeDrawerBtn) closeDrawerBtn.addEventListener('click', () => setDrawer(false));
  if (drawer) drawer.addEventListener('click', e => { if (e.target.closest('.drawer-links a, .drawer-foot a')) setDrawer(false); });

  /* ---------- Favorites (localStorage) ---------- */
  let favs = new Set();
  try { favs = new Set(JSON.parse(localStorage.getItem('mx-fav') || '[]')); } catch {}
  const saveFavs = () => { try { localStorage.setItem('mx-fav', JSON.stringify([...favs])); } catch {} };
  function syncFavButtons() {
    $$('.fav[data-s]').forEach(b => {
      const on = favs.has(b.dataset.s);
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', on ? 'Favorilerden çıkar' : 'Favorilere ekle');
    });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('.fav[data-s]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    const slug = b.dataset.s;
    favs.has(slug) ? favs.delete(slug) : favs.add(slug);
    saveFavs();
    syncFavButtons();
  });
  syncFavButtons();

  /* ---------- Home Hero Slideshow ---------- */
  const heroSlides = $$('.hero-slide');
  const heroDots = $('#heroDots');
  if (heroSlides.length > 1 && heroDots) {
    const caps = heroSlides.map(el => el.dataset.cap || '');
    let si = 0, hTimer;
    heroDots.innerHTML = heroSlides.map((_, i) => `<button type="button" aria-label="${i + 1}. görsel" class="${i === 0 ? 'on' : ''}"></button>`).join('');
    const dotBtns = [...heroDots.children];
    function goHero(idx) {
      heroSlides[si].classList.remove('on');
      dotBtns[si].classList.remove('on');
      si = (idx + heroSlides.length) % heroSlides.length;
      heroSlides[si].classList.add('on');
      dotBtns[si].classList.add('on');
      const no = $('#heroNo');
      if (no) no.textContent = String(si + 1).padStart(2, '0') + ' / ' + String(heroSlides.length).padStart(2, '0');
      const cap = $('#heroCap span');
      if (cap && caps[si]) cap.textContent = caps[si];
      clearTimeout(hTimer);
      if (!reduce) hTimer = setTimeout(() => goHero(si + 1), 6200);
    }
    dotBtns.forEach((b, i) => b.addEventListener('click', () => goHero(i)));
    goHero(0);
  }

  /* ---------- Home Quick Search + Live Keyword Autocomplete ---------- */
  const quickForm = $('#quickSearch');
  const kwInput = $('#qKw');
  const kwDrop = $('#kwDrop');
  if (quickForm) {
    const BASE = window.SITE_BASE || '/';
    const INDEX = Array.isArray(window.SEARCH_INDEX)
      ? window.SEARCH_INDEX.map(x => ({ ...x, _h: normTR(x.s) }))
      : [];

    if (kwInput && kwDrop && INDEX.length) {
      function updateDrop() {
        const val = kwInput.value.trim();
        if (val.length < 2) { kwDrop.classList.add('hidden'); kwDrop.innerHTML = ''; return; }
        const hits = INDEX.filter(x => matchesQuery(x._h, val));
        if (!hits.length) {
          kwDrop.innerHTML = `<div class="kw-item"><div><b>"${esc(val)}" için eşleşen ilan bulunamadı</b><small>Farklı bir kelime (örn. deniz manzaralı, dubleks, Suadiye) deneyin</small></div></div>`;
          kwDrop.classList.remove('hidden');
          return;
        }
        const topHits = hits.slice(0, 5);
        const target = `${BASE}ilanlar/?q=${encodeURIComponent(val)}`;
        kwDrop.innerHTML = topHits.map(h => `
          <a class="kw-item" href="${BASE}ilan/${esc(h.slug)}/">
            ${h.img ? `<img src="${esc(mu(h.img))}" alt="" width="56" height="42">` : `<span class="kw-ph"><svg class="i"><use href="#i-area"/></svg></span>`}
            <div><b>${esc(h.t)}</b><small>${esc(h.m)}${h.o ? ' · ' + esc(h.o) : ''}${h.n ? ' · ' + h.n + ' m²' : ''}</small></div>
            <strong>${esc(h.p)}</strong>
          </a>`).join('') + `<a class="kw-all" href="${target}"><span>Tüm eşleşen ilanları gör (${hits.length})</span><svg class="i"><use href="#i-arrow"/></svg></a>`;
        kwDrop.classList.remove('hidden');
      }
      kwInput.addEventListener('input', updateDrop);
      kwInput.addEventListener('focus', updateDrop);
      document.addEventListener('click', e => {
        if (!e.target.closest('.sbar-kw')) kwDrop.classList.add('hidden');
      });
    }

    // Fiyat kutuları: yazarken binlik noktalar eklenir
    ['#qPmin', '#qPmax'].forEach(sel => $(sel)?.addEventListener('input', e => {
      const el = e.target, n = el.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 13);
      el.value = n ? Number(n).toLocaleString('tr-TR') : '';
    }));
    // Satılık / Kiralık / Ticari sekmeleri: seçilen tür aramaya eklenir
    const qTabs = [...document.querySelectorAll('.stabs [data-qd]')];
    qTabs.forEach(t => t.addEventListener('click', () => {
      qTabs.forEach(x => x.setAttribute('aria-selected', String(x === t)));
      const h = $('#qDurum'); if (h) h.value = t.dataset.qd;
    }));
    document.querySelector('.stabs')?.addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const i = qTabs.findIndex(x => x.getAttribute('aria-selected') === 'true');
      const n = qTabs[(i + (e.key === 'ArrowRight' ? 1 : qTabs.length - 1)) % qTabs.length];
      n.click(); n.focus();
    });
    quickForm.addEventListener('submit', e => {
      e.preventDefault();
      const base = quickForm.dataset.target || 'ilanlar/';
      const q = new URLSearchParams();
      const kw = kwInput?.value.trim() || '';
      const d = $('#qDurum')?.value || '';
      const m = $('#qSemt')?.value || '';
      const o = $('#qOda')?.value || '';
      let pmin = ($('#qPmin')?.value || '').replace(/\D/g, ''), pmax = ($('#qPmax')?.value || '').replace(/\D/g, '');
      if (pmin && pmax && +pmin > +pmax) [pmin, pmax] = [pmax, pmin];
      if (kw) q.set('q', kw);
      if (pmin) q.set('pmin', pmin);
      if (pmax) q.set('pmax', pmax);
      if (d) q.set('d', d);
      if (m) q.set('m', m);
      if (o) q.set('o', o);
      location.href = base + (q.toString() ? '?' + q.toString() : '');
    });
  }

  /* ---------- Lightbox (Detail Pages) ---------- */
  const lb = $('#lb');
  const lbS = $('#lbS');
  const lbN = $('#lbN');
  let lbImgs = [], lbBack = null;
  function updateLBCount() {
    if (!lbS || !lbN || !lbImgs.length) return;
    const idx = Math.round(lbS.scrollLeft / Math.max(1, lbS.clientWidth)) + 1;
    lbN.textContent = `${Math.min(lbImgs.length, Math.max(1, idx))} / ${lbImgs.length}`;
  }
  function openLB(imgs, startIdx) {
    if (!lb || !lbS || !imgs.length) return;
    lbImgs = imgs;
    lbBack = document.activeElement;
    lbS.innerHTML = imgs.map((u, j) => `<figure><img src="${esc(u)}" alt="Fotoğraf ${j + 1}" ${j === startIdx ? '' : 'loading="lazy"'}></figure>`).join('');
    lb.classList.add('open');
    document.body.classList.add('lock');
    requestAnimationFrame(() => {
      lbS.scrollLeft = lbS.clientWidth * startIdx;
      updateLBCount();
    });
    $('#lbX')?.focus();
  }
  function closeLB() {
    if (!lb) return;
    lb.classList.remove('open');
    document.body.classList.remove('lock');
    if (lbBack) lbBack.focus();
  }
  function lbStep(delta) {
    if (!lbS) return;
    lbS.scrollBy({ left: delta * lbS.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  }
  if (lbS) lbS.addEventListener('scroll', () => requestAnimationFrame(updateLBCount), { passive: true });
  $('#lbX')?.addEventListener('click', closeLB);
  $('#lbP')?.addEventListener('click', () => lbStep(-1));
  $('#lbNx')?.addEventListener('click', () => lbStep(1));

  const galBtns = $$('[data-gal-idx]');
  if (galBtns.length && window.GALLERY_IMGS) {
    galBtns.forEach(btn => btn.addEventListener('click', () => openLB(window.GALLERY_IMGS, +btn.dataset.galIdx || 0)));
  }

  /* ---------- Copy Share Link ---------- */
  const copyBtn = $('#copyLink');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const url = copyBtn.dataset.url || location.href;
      const note = $('#copyNote');
      window.mxSayac?.('paylasim');
      try {
        await navigator.clipboard.writeText(url);
        if (note) note.textContent = 'İlan bağlantısı kopyalandı.';
      } catch {
        if (note) note.textContent = url;
      }
    });
  }

  /* ---------- Escape & Lightbox Keyboard ---------- */
  addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (lb?.classList.contains('open')) closeLB();
      else if ($('#fd')?.classList.contains('open')) window.__closeFD?.();
      else if (drawer?.classList.contains('open')) setDrawer(false);
    }
    if (lb?.classList.contains('open')) {
      if (e.key === 'ArrowRight') lbStep(1);
      if (e.key === 'ArrowLeft') lbStep(-1);
    }
  });

  /* ---------- Listings Catalog Page (/ilanlar/) Interactive Engine ---------- */
  const catalogApp = $('#catalogApp');
  if (catalogApp && Array.isArray(window.CATALOG_DATA)) {
    const BASE = window.SITE_BASE || '/';
    const DATA = window.CATALOG_DATA.map(o => ({
      ...o,
      _search: normTR([
        o.baslik, o.semt, o.ilce, o.tip, o.durum, o.oda, o.danisman, o.ozet, o.fullText,
        o.denizManzarasi ? 'deniz manzarali manzara sahil adalar' : '',
        o.teras ? 'teras terasli' : '',
        o.balkon ? 'balkon balkonlu' : '',
        o.otopark || '',
        o.isitma || '',
        o.binaYasi === '0' ? 'sifir yeni bina' : ''
      ].join(' '))
    }));

    const CLOSED = new Set(['Satıldı', 'Kiralandı']);
    const isActive = o => !CLOSED.has(o.durum) && o.durum !== 'Taslak';
    const isClosed = o => CLOSED.has(o.durum);

    const F0 = { q: '', d: '', il: '', m: '', o: '', pmin: '', pmax: '', amin: '', ag: '', s: 'oner', fav: '' };
    let F = { ...F0 };
    let shown = 12;
    let view = 'grid';
    try { view = localStorage.getItem('mx-view') || 'grid'; } catch {}

    function readURL() {
      const p = new URLSearchParams(location.search);
      F = { ...F0 };
      if (p.get('q')) F.q = p.get('q').trim();
      if (p.get('d')) F.d = p.get('d');
      if (p.get('il')) F.il = p.get('il');
      if (p.get('m')) F.m = p.get('m');
      if (p.get('o')) F.o = p.get('o');
      if (p.get('pmin')) F.pmin = p.get('pmin').replace(/\D/g, '');
      if (p.get('pmax')) F.pmax = p.get('pmax').replace(/\D/g, '');
      if (p.get('amin')) F.amin = p.get('amin').replace(/\D/g, '');
      if (p.get('ag')) F.ag = p.get('ag');
      if (p.get('s')) F.s = p.get('s') === 'new' ? 'tarih' : p.get('s');
      if (p.get('fav')) F.fav = '1';
      if (p.get('p')) {
        const [a, b] = p.get('p').split('-');
        if (a) F.pmin = a.replace(/\D/g, '');
        if (b) F.pmax = b.replace(/\D/g, '');
      }
    }

    function writeURL() {
      const p = new URLSearchParams();
      if (F.q) p.set('q', F.q);
      if (F.d) p.set('d', F.d);
      if (F.il) p.set('il', F.il);
      if (F.m) p.set('m', F.m);
      if (F.o) p.set('o', F.o);
      if (F.pmin) p.set('pmin', F.pmin);
      if (F.pmax) p.set('pmax', F.pmax);
      if (F.amin) p.set('amin', F.amin);
      if (F.ag) p.set('ag', F.ag);
      if (F.s && F.s !== 'oner') p.set('s', F.s);
      if (F.fav) p.set('fav', '1');
      const qs = p.toString();
      history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
    }

    const PARA = { TRY: '₺', USD: '$', EUR: '€' };
    const fmtPrice = (n, cur) => n ? Number(n).toLocaleString('tr-TR') + ' ' + (PARA[cur] || '₺') : 'Fiyat sorunuz';
    // Fiyat filtresi ve sıralama TL karşılığı üzerinden (döviz ilanlar derlemedeki TCMB kuruyla çevrilir)
    const tl = o => (o.fiyatTL != null ? o.fiyatTL : (o.paraBirimi && o.paraBirimi !== 'TRY' ? null : o.fiyat));
    const ilceler = [...new Set(DATA.filter(isActive).map(o => o.ilce))].sort((a, b) => a.localeCompare(b, 'tr'));
    const allAgents = [...new Set(DATA.filter(isActive).map(o => o.danisman).filter(n => n && n !== 'Maxwell Emlak Ofisi'))];
    const TABS = [
      ['', 'Tümü'],
      ['Satılık', 'Satılık'],
      ['Kiralık', 'Kiralık'],
      ['Ticari', 'Ticari'],
      ['Projeden', 'Projeden'],
      ...(DATA.some(o => o.firsat) ? [['Firsat', '★ Haftanın Fırsatı']] : []),
      ['Satıldı', 'Satıldı · Kiralandı']
    ];

    function filtered() {
      const r = DATA.filter(o => {
        if (o.durum === 'Taslak') return false;
        if (F.d === 'Satıldı') {
          if (!isClosed(o)) return false;
        } else {
          if (!isActive(o)) return false;
          if (F.d === 'Ticari') { if (o.tip !== 'İşyeri' && o.tip !== 'Bina') return false; }
          else if (F.d === 'Firsat') { if (!o.firsat) return false; }
          else if (F.d === 'Satılık') { if (o.durum !== 'Satılık' && o.durum !== 'Projeden') return false; }
          else if (F.d) { if (o.durum !== F.d) return false; }
        }
        if (F.q && !matchesQuery(o._search, F.q)) return false;
        if (F.il && o.ilce !== F.il) return false;
        if (F.m && o.semt !== F.m) return false;
        if (F.ag && o.danisman !== F.ag) return false;
        if (F.o) {
          const leadNum = parseInt(o.oda, 10) || 0;
          if (F.o === '5') { if (leadNum < 5) return false; }
          else if (o.oda !== F.o) return false;
        }
        if ((F.pmin || F.pmax) && tl(o) == null) return false;
        if (F.pmin && tl(o) < +F.pmin) return false;
        if (F.pmax && tl(o) > +F.pmax) return false;
        if (F.amin && (o.netM2 || o.brutM2 || 0) < +F.amin) return false;
        if (F.fav && !favs.has(o.slug)) return false;
        return true;
      });
      r.sort((a, b) => {
        if (F.s === 'asc' || F.s === 'desc') {
          const x = tl(a), y = tl(b);
          if (x == null || y == null) return (x == null) - (y == null);
          return F.s === 'asc' ? x - y : y - x;
        }
        if (F.s === 'm2') return (b.netM2 || b.brutM2 || 0) - (a.netM2 || a.brutM2 || 0);
        // Önerilen: paneldeki sıralama (sürükle-bırak / Öne Çıkar). En yeni: ilan tarihi
        if (F.s === 'tarih') return (b.tarih || '').localeCompare(a.tarih || '') || a.sira - b.sira;
        if (F.s === 'eski') return (a.tarih || '9999').localeCompare(b.tarih || '9999') || a.sira - b.sira;
        return a.sira - b.sira;
      });
      return r;
    }

    function cardHTML(o) {
      const imgMain = o.kapakSm ? mu(o.kapakSm) : '';
      const imgFull = o.kapak ? mu(o.kapak) : '';
      const imgAlt = o.altSm ? mu(o.altSm) : '';
      const tagCls = o.durum === 'Kiralık' ? 'kir' : o.durum === 'Projeden' ? 'proj' : isClosed(o) ? 'sold' : '';
      const metaParts = [
        o.semt,
        o.oda,
        o.netM2 ? `${o.netM2} m² net` : (o.brutM2 ? `${o.brutM2} m²` : ''),
        o.banyo ? `${o.banyo} banyo` : ''
      ].filter(Boolean);
      const isFav = favs.has(o.slug);
      return `<article class="card">
        <div class="card-ph">
          ${imgMain
            ? `<img loading="lazy" decoding="async" src="${esc(imgMain)}" srcset="${esc(imgMain)} 640w, ${esc(imgFull)} 1440w" sizes="(max-width:640px) 92vw, (max-width:1023px) 46vw, 31vw" width="${o.w || 640}" height="${o.h || 480}" alt="${esc(o.baslik)}">${imgAlt ? `<img class="alt" loading="lazy" decoding="async" src="${esc(imgAlt)}" width="${o.w || 640}" height="${o.h || 480}" alt="">` : ''}`
            : `<span class="noimg"><svg class="i"><use href="#i-area"/></svg>Fotoğraf hazırlanıyor</span>`}
          <div class="card-tags">
            <span class="tag ${tagCls}">${esc(o.durum)}</span>
            ${o.firsat ? '<span class="tag firsat">★ Fırsat</span>' : ''}
            ${o.denizManzarasi ? '<span class="tag sea">Deniz manzaralı</span>' : ''}
          </div>
          <button class="fav" type="button" data-s="${esc(o.slug)}" aria-pressed="${isFav}" aria-label="${isFav ? 'Favorilerden çıkar' : 'Favorilere ekle'}"><svg class="i"><use href="#i-heart"/></svg></button>
        </div>
        <div class="card-b">
          <div>
            <p class="card-pr">${isClosed(o) ? esc(o.durum) : esc(fmtPrice(o.fiyat, o.paraBirimi)) + (o.durum === 'Kiralık' ? ' <small>/ ay</small>' : '')}</p>
            <h2 class="card-t">${esc(o.baslik)}</h2>
            <p class="card-m">${metaParts.map(p => esc(p)).join('<i></i>')}</p>
          </div>
          ${o.ozet ? `<p class="card-excerpt">${esc(o.ozet)}</p>` : ''}
          <div class="card-foot"><span>${esc(o.danisman)}</span><strong>İlanı incele <svg class="i"><use href="#i-arrow"/></svg></strong></div>
        </div>
        <a class="card-a" href="${BASE}ilan/${esc(o.slug)}/" aria-label="${esc(o.baslik)}"></a>
      </article>`;
    }

    function filterFieldsHTML(includeTabs) {
      const semts = [...new Set(DATA.filter(o => isActive(o) && (!F.il || o.ilce === F.il)).map(o => o.semt))].sort((a, b) => a.localeCompare(b, 'tr'));
      const sel = (k, lbl, opts, ph) => `<label class="fl"><span>${lbl}</span><select data-k="${k}"><option value="">${ph}</option>${opts.map(([v, l]) => `<option value="${esc(v)}" ${F[k] === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
      return `${includeTabs ? `<div class="ftabs" role="tablist">${TABS.map(([v, l]) => `<button type="button" role="tab" data-ft="${v}" aria-selected="${F.d === v}">${l}</button>`).join('')}</div>` : ''}
        ${sel('il', 'İlçe', ilceler.map(x => [x, x]), 'Tüm ilçeler')}
        ${sel('m', 'Semt', semts.map(x => [x, x]), 'Tüm semtler')}
        ${sel('o', 'Oda', [['1+1', '1+1'], ['2+1', '2+1'], ['3+1', '3+1'], ['4+1', '4+1'], ['5', '5+1 ve üzeri']], 'Tümü')}
        <label class="fl"><span>Min. fiyat (₺)</span><input inputmode="numeric" data-k="pmin" value="${esc(F.pmin)}" placeholder="Örn. 15000000"></label>
        <label class="fl"><span>Maks. fiyat (₺)</span><input inputmode="numeric" data-k="pmax" value="${esc(F.pmax)}" placeholder="Örn. 45000000"></label>
        <label class="fl"><span>Min. m²</span><input inputmode="numeric" data-k="amin" value="${esc(F.amin)}" placeholder="Örn. 100"></label>
        ${sel('ag', 'Danışman', allAgents.map(x => [x, x]), 'Tümü')}`;
    }

    function chipsHTML() {
      const c = [];
      if (F.q) c.push(['q', `"${F.q}"`]);
      if (F.d) c.push(['d', F.d === 'Satıldı' ? 'Satıldı · Kiralandı' : F.d === 'Firsat' ? 'Haftanın Fırsatı' : F.d]);
      if (F.il) c.push(['il', F.il]);
      if (F.m) c.push(['m', F.m]);
      if (F.o) c.push(['o', F.o === '5' ? '5+1 ve üzeri' : F.o]);
      if (F.pmin || F.pmax) c.push(['p', `${F.pmin ? (F.pmin / 1e6).toFixed(1).replace(/\.0$/, '') + ' M' : '0'} – ${F.pmax ? (F.pmax / 1e6).toFixed(1).replace(/\.0$/, '') + ' M ₺' : '∞'}`]);
      if (F.amin) c.push(['amin', `${F.amin}+ m²`]);
      if (F.ag) c.push(['ag', F.ag]);
      if (F.fav) c.push(['fav', 'Favorilerim']);
      return c.map(([k, v]) => `<button type="button" class="chip" data-rm="${k}">${esc(v)}<svg class="i"><use href="#i-x"/></svg></button>`).join('');
    }

    const gridEl = $('#grid');
    const fbarEl = $('#fbar');
    const chipsEl = $('#chips');
    const cntEl = $('#cnt');
    const sortEl = $('#sort');
    const emptyEl = $('#empty');
    const moreWrap = $('#moreWrap');
    const fdEl = $('#fd');
    const fdBody = $('#fdB');
    const catKwInput = $('#catKw');
    const catKwClear = $('#catKwClear');

    function render(resetShown) {
      if (resetShown) shown = 12;
      writeURL();
      const r = filtered();
      if (gridEl) {
        gridEl.classList.toggle('list', view === 'list');
        gridEl.innerHTML = r.slice(0, shown).map(cardHTML).join('');
      }
      if (cntEl) cntEl.textContent = r.length ? `${Math.min(shown, r.length)} / ${r.length} ilan gösteriliyor` : '0 ilan bulundu';
      if (chipsEl) chipsEl.innerHTML = chipsHTML();
      if (emptyEl) emptyEl.classList.toggle('hidden', r.length > 0);
      if (moreWrap) moreWrap.classList.toggle('hidden', r.length <= shown);
      if (sortEl) sortEl.value = F.s;
      if (catKwInput && document.activeElement !== catKwInput) catKwInput.value = F.q;
      if (catKwClear) catKwClear.classList.toggle('hidden', !F.q);
      $$('#catQTags [data-qtag]').forEach(b => b.setAttribute('aria-pressed', String(normTR(F.q) === normTR(b.dataset.qtag))));
      $$('#catTabs [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === F.d)));
      $$('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
      if (fbarEl && !fbarEl.contains(document.activeElement)) {
        fbarEl.innerHTML = filterFieldsHTML(false);
      }
      syncFavButtons();
    }

    // Bind keyword search bar on /ilanlar/
    if (catKwInput) {
      catKwInput.addEventListener('input', () => {
        F.q = catKwInput.value.trim();
        render(true);
      });
    }
    $('#catSearchForm')?.addEventListener('submit', e => {
      e.preventDefault();
      if (catKwInput) F.q = catKwInput.value.trim();
      render(true);
    });
    catKwClear?.addEventListener('click', () => {
      F.q = '';
      if (catKwInput) { catKwInput.value = ''; catKwInput.focus(); }
      render(true);
    });
    $('#catQTags')?.addEventListener('click', e => {
      const b = e.target.closest('[data-qtag]');
      if (!b) return;
      const tag = b.dataset.qtag;
      F.q = normTR(F.q) === normTR(tag) ? '' : tag;
      if (catKwInput) catKwInput.value = F.q;
      render(true);
    });

    // Bind tabs
    $('#catTabs')?.addEventListener('click', e => {
      const b = e.target.closest('[data-tab]');
      if (!b) return;
      F.d = b.dataset.tab;
      render(true);
    });

    // Bind view toggle
    $$('[data-view]').forEach(b => b.addEventListener('click', () => {
      view = b.dataset.view;
      try { localStorage.setItem('mx-view', view); } catch {}
      render(false);
    }));

    // Bind sort
    sortEl?.addEventListener('change', () => { F.s = sortEl.value; render(true); });

    // Bind desktop filter bar
    fbarEl?.addEventListener('change', e => {
      const k = e.target.dataset.k;
      if (!k) return;
      F[k] = ['pmin', 'pmax', 'amin'].includes(k) ? e.target.value.replace(/\D/g, '') : e.target.value;
      if (k === 'il') {
        const validSemts = new Set(DATA.filter(o => isActive(o) && (!F.il || o.ilce === F.il)).map(o => o.semt));
        if (F.m && !validSemts.has(F.m)) F.m = '';
        fbarEl.innerHTML = filterFieldsHTML(false);
      }
      render(true);
    });

    // Bind chips removal
    chipsEl?.addEventListener('click', e => {
      const b = e.target.closest('[data-rm]');
      if (!b) return;
      const k = b.dataset.rm;
      if (k === 'p') { F.pmin = ''; F.pmax = ''; }
      else F[k] = '';
      if (k === 'q' && catKwInput) catKwInput.value = '';
      if (fbarEl) fbarEl.innerHTML = filterFieldsHTML(false);
      render(true);
    });

    // Clear all buttons
    const clearAll = () => {
      F = { ...F0, s: F.s };
      if (catKwInput) catKwInput.value = '';
      if (fbarEl) fbarEl.innerHTML = filterFieldsHTML(false);
      render(true);
    };
    $('#fAll')?.addEventListener('click', clearAll);
    $('#eClear')?.addEventListener('click', clearAll);

    // Load more
    $('#moreBtn')?.addEventListener('click', () => { shown += 12; render(false); });

    // Mobile filter drawer
    let fdBack = null;
    function openFD() {
      if (!fdEl || !fdBody) return;
      fdBack = document.activeElement;
      fdBody.innerHTML = filterFieldsHTML(true);
      fdEl.classList.add('open');
      document.body.classList.add('lock');
      fdEl.querySelector('.xbtn')?.focus();
    }
    function closeFD() {
      if (!fdEl) return;
      fdEl.classList.remove('open');
      document.body.classList.remove('lock');
      if (fdBack) fdBack.focus();
    }
    window.__closeFD = closeFD;
    $('#fOpen')?.addEventListener('click', openFD);
    fdEl?.addEventListener('click', e => {
      if (e.target.closest('[data-close]')) return closeFD();
      const tab = e.target.closest('[data-ft]');
      if (tab) {
        F.d = tab.dataset.ft;
        $$('#fdB [data-ft]').forEach(x => x.setAttribute('aria-selected', String(x === tab)));
      }
    });
    fdEl?.addEventListener('change', e => {
      const k = e.target.dataset.k;
      if (!k) return;
      F[k] = ['pmin', 'pmax', 'amin'].includes(k) ? e.target.value.replace(/\D/g, '') : e.target.value;
      if (k === 'il') {
        const validSemts = new Set(DATA.filter(o => isActive(o) && (!F.il || o.ilce === F.il)).map(o => o.semt));
        if (F.m && !validSemts.has(F.m)) F.m = '';
        fdBody.innerHTML = filterFieldsHTML(true);
      }
    });
    $('#fApply')?.addEventListener('click', () => {
      $$('#fdB [data-k]').forEach(el => {
        const k = el.dataset.k;
        F[k] = ['pmin', 'pmax', 'amin'].includes(k) ? el.value.replace(/\D/g, '') : el.value;
      });
      closeFD();
      render(true);
    });
    $('#fClear')?.addEventListener('click', () => {
      F = { ...F0, s: F.s, q: F.q };
      fdBody.innerHTML = filterFieldsHTML(true);
    });

    readURL();
    if (catKwInput && F.q) catKwInput.value = F.q;
    if (fbarEl) fbarEl.innerHTML = filterFieldsHTML(false);
    render(true);
  }

  /* ==================== 5. EVİMİ SAT QUICK VALUATION FORM ==================== */
  const sellForm = $('#sellForm');
  if (sellForm) {
    sellForm.addEventListener('submit', e => {
      e.preventDefault();
      const fd = new FormData(sellForm);
      const islem = (fd.get('islem') || 'Satılık').toString().trim();
      const semt = (fd.get('semt') || '').toString().trim();
      const oda = (fd.get('oda') || '').toString().trim();
      const m2 = (fd.get('m2') || '').toString().trim();
      const not = (fd.get('not') || '').toString().trim();
      const tel = sellForm.dataset.wa || '905335673720';
      const parts = [
        `Merhaba Maxwell Emlak, ${semt ? semt + ' bölgesindeki ' : ''}${oda} (${islem}) gayrimenkulüm için değerleme ve danışmanlık talep ediyorum.`
      ];
      if (m2) parts.push(`Metrekare / Kat: ${m2}`);
      if (not) parts.push(`Not: ${not}`);
      const url = `https://wa.me/${tel}?text=${encodeURIComponent(parts.join('\n'))}`;
      window.open(url, '_blank', 'noopener');
    });
  }
})();

/* İlan videosu: Instagram Reels'e gider; tıklama ölçülür */
document.addEventListener('click', e => {
  if (!e.target.closest('[data-reel]')) return;
  try { window.dataLayer && window.dataLayer.push({ event: 'video_tiklama', sayfa_yolu: location.pathname }); } catch {}
  window.mxSayac?.('video');
});
