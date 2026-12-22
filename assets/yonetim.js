(() => {
  const BASE = window.SITE_BASE || '/';
  const SEED = window.INITIAL_ADMIN_STATE || null;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const normTR = s => String(s || '').toLocaleLowerCase('tr')
    .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
    .replace(/ı/g, 'i').replace(/i̇/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c');

  const slugify = s => normTR(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  let INITIAL_SNAPSHOT = null;
  let LISTINGS = [];
  let MEDIA_META = {};
  let initialRepoMediaFiles = new Set();
  const pendingBlobs = new Map(); // relPath -> { base64, dataUrl, bytes }
  let changeCount = 0;

  let activeFilterTab = ''; // '', 'VITRIN', 'Satılık', 'Projeden', 'Kiralık', 'SOLD', 'Taslak', 'ALL'
  let activeSort = 'default';
  let uploadQualityMode = 'hd'; // 'hd' (1600px @ 0.82) | 'fast' (1280px @ 0.78)
  const MAX_FOTO = 25; // ilan başına üst sınır (GitHub Pages 1 GB kapasitesi için)

  // Cloudflare R2 fotoğraf sunucusu (site.json > medyaBase / fotoApi). Boşsa fotoğraflar eskisi gibi GitHub deposunda.
  const MEDYA_BASE = window.MEDYA_BASE || '';
  const FOTO_API = window.FOTO_API || '';
  const mu = rel => ((MEDYA_BASE && /^medya\/ilanlar\//.test(rel)) ? MEDYA_BASE : BASE) + rel;
  const mimeOf = p => /\.webp$/i.test(p) ? 'image/webp' : /\.png$/i.test(p) ? 'image/png' : 'image/jpeg';

  // Rakam alanları (fiyat, aidat): yazarken binlik noktaları otomatik eklenir; değer okunurken noktalar atılır
  const rakam = sel => parseInt(String($(sel)?.value || '').replace(/\D/g, ''), 10) || 0;
  const rakamYaz = n => (n ? Number(n).toLocaleString('tr-TR', { maximumFractionDigits: 0 }) : '');
  function rakamBicimle(el) {
    const eski = el.value;
    const imlec = el.selectionStart ?? eski.length;
    const oncekiRakam = eski.slice(0, imlec).replace(/\D/g, '').length;
    const yalin = eski.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 13);
    const yeni = yalin ? Number(yalin).toLocaleString('tr-TR', { maximumFractionDigits: 0 }) : '';
    if (yeni === eski) return;
    el.value = yeni;
    let pos = 0, say = 0;
    while (pos < yeni.length && say < oncekiRakam) { if (/\d/.test(yeni[pos])) say++; pos++; }
    if (document.activeElement === el) { try { el.setSelectionRange(pos, pos); } catch { /* bazı tarayıcılar */ } }
  }
  ['#edFiyat', '#edAidat'].forEach(sel => $(sel)?.addEventListener('input', e => rakamBicimle(e.target)));

  // Seçmeli alanlar: eski kayıtlardaki farklı yazımları listedeki seçeneğe eşler; listede olmayan değer kaybolmasın diye eklenir
  const SECIM_ESLE = { 'açık ve kapalı otopark': 'Açık & Kapalı Otopark', 'açık ve kapalı': 'Açık & Kapalı Otopark', 'otopark yok': 'Yok',
    'merkezi sistem': 'Merkezi Sistem', 'merkezi': 'Merkezi Sistem', 'merkezi (pay ölçer)': 'Merkezi Pay Ölçer', 'kombi': 'Doğalgaz Kombi', 'doğalgaz (kombi)': 'Doğalgaz Kombi' };
  function secimAyarla(sel, deger) {
    const el = $(sel); if (!el) return;
    let v = String(deger ?? '').trim();
    v = SECIM_ESLE[v.toLocaleLowerCase('tr')] || v;
    if (el.tagName !== 'SELECT') { el.value = v; return; }
    if (v && ![...el.options].some(o => o.value === v)) el.add(new Option(v, v));
    el.value = v;
  }

  // Hem seçilebilen hem yazılabilen alanlar (Semt, Oda, Bina Yaşı): tıklayınca tüm seçenekler açılır, yazdıkça süzülür.
  // Tarayıcının <datalist>'i kullanılmaz: dolu alanda yalnızca eşleşeni gösterdiği için seçenekler görünmüyordu.
  $$('input[data-oneri]').forEach(inp => {
    const hepsi = inp.dataset.oneri.split('|'), kutu = inp.parentElement, ul = document.createElement('ul');
    let sec = -1;
    kutu.classList.add('oneri');
    ul.className = 'adr-list'; ul.id = inp.id + 'Liste'; ul.hidden = true;
    ul.setAttribute('role', 'listbox');
    kutu.append(ul);
    inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-controls', ul.id); inp.setAttribute('aria-expanded', 'false');
    const kapat = () => { ul.hidden = true; sec = -1; inp.setAttribute('aria-expanded', 'false'); };
    const ciz = suz => {
      const k = suz ? inp.value.trim().toLocaleLowerCase('tr') : '';
      const l = hepsi.filter(x => x.toLocaleLowerCase('tr').includes(k));
      if (!l.length) return kapat();
      ul.innerHTML = l.map(x => `<li role="option" aria-selected="${!suz && x === inp.value.trim()}"><b>${esc(x)}</b></li>`).join('');
      ul.hidden = false; sec = -1; inp.setAttribute('aria-expanded', 'true');
      if (!suz) ul.scrollIntoView({ block: 'nearest' }); // liste pencerenin altında kesilmesin
    };
    const uygula = li => {
      inp.value = li.textContent; kapat();
      ['input', 'change'].forEach(t => inp.dispatchEvent(new Event(t, { bubbles: true })));
      kapat();
    };
    inp.addEventListener('click', () => { if (ul.hidden) ciz(false); else kapat(); });
    inp.addEventListener('input', e => { if (e.isTrusted) ciz(true); });
    inp.addEventListener('blur', kapat);
    ul.addEventListener('mousedown', e => e.preventDefault()); // seçim tamamlanmadan alan odağını kaybetmesin
    ul.addEventListener('click', e => { const li = e.target.closest('li'); if (li) uygula(li); });
    inp.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !ul.hidden) { e.preventDefault(); e.stopPropagation(); return kapat(); }
      if (e.key === 'Enter' && sec >= 0) { e.preventDefault(); return uygula(ul.children[sec]); }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      if (ul.hidden) ciz(false);
      sec = (sec + (e.key === 'ArrowDown' ? 1 : -1) + ul.children.length) % ul.children.length;
      [...ul.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === sec)));
      ul.children[sec].scrollIntoView({ block: 'nearest' });
    });
  });

  // Harita konumu: Google Haritalar bağlantısından veya "enlem, boylam" yazısından koordinat çıkarır
  function parseKonum(v) {
    const t = String(v || '').trim();
    if (!t) return null;
    const pats = [/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/, /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
      /[?&](?:q|query|ll|destination|center|cbll)=(-?\d{1,2}\.\d+)(?:,|%2C)\s*(-?\d{1,3}\.\d+)/i, /^(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)$/];
    for (const re of pats) {
      const m = t.match(re);
      if (m) {
        const lat = +(+m[1]).toFixed(6), lng = +(+m[2]).toFixed(6);
        if (lat > 35 && lat < 43 && lng > 25 && lng < 45) return { lat, lng };
      }
    }
    return null;
  }
  function konumYardim(haritadan) {
    const el = $('#edKonumLive'); if (!el) return;
    const v = ($('#edKonum').value || '').trim();
    const k = parseKonum(v);
    if (!v) { if (!haritadan) igneKoy(null, false); el.style.color = 'var(--grey)'; el.textContent = 'Boş bırakılırsa haritada semt gösterilir.'; return; }
    if (!haritadan) konumOnizle(k);
    if (k) { el.style.color = 'var(--ok)'; el.textContent = `✓ Konum bulundu: ${k.lat}, ${k.lng} — ilan sayfasında iğneyle ve 360° sokak görünümüyle gösterilecek.`; return; }
    el.style.color = 'var(--red)';
    el.textContent = /goo\.gl|maps\.app/i.test(v)
      ? 'Kısa bağlantı okunamıyor. Bağlantıyı tarayıcıda açın ve adres çubuğundaki uzun adresi yapıştırın (ya da haritada noktaya sağ tıklayıp çıkan sayıları kopyalayın).'
      : 'Konum okunamadı. Google Haritalar uzun bağlantısını veya "40.9671, 29.0621" biçiminde enlem, boylam girin.';
  }

  /* Konum seçme haritası (Leaflet + OpenStreetMap / Esri uydu). Haritaya dokununca ya da iğne sürüklenince konum yazılır. */
  const KS = { map: null, marker: null, katman: {}, yukleme: null, aktif: 'sokak' };
  const OFIS = [40.9671, 29.0621];
  function leafletYukle() {
    if (window.L) return Promise.resolve();
    if (KS.yukleme) return KS.yukleme;
    KS.yukleme = new Promise((res, rej) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css';
      document.head.appendChild(css);
      const js = document.createElement('script');
      js.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
      js.onload = res; js.onerror = () => { KS.yukleme = null; rej(new Error('Harita yüklenemedi')); };
      document.head.appendChild(js);
    });
    return KS.yukleme;
  }
  const semtMerkez = () => (window.SEMT_KOORD || {})[String($('#edSemt')?.value || '').trim().toLocaleLowerCase('tr')] || OFIS;
  function igneKoy(k, ortala) {
    if (!KS.map) return;
    const L = window.L;
    if (!k) {
      if (KS.marker) { KS.map.removeLayer(KS.marker); KS.marker = null; }
      if (ortala) KS.map.setView(semtMerkez(), 15);
      return;
    }
    const ll = [k.lat, k.lng];
    if (!KS.marker) {
      const icon = L.divIcon({ className: '', iconSize: [30, 42], iconAnchor: [15, 41],
        html: '<svg class="ks-pin" viewBox="0 0 30 42" aria-hidden="true"><path d="M15 1C7.3 1 1 7.2 1 14.9 1 25.4 15 41 15 41s14-15.6 14-26.1C29 7.2 22.7 1 15 1z" fill="#E62236" stroke="#fff" stroke-width="2"/><circle cx="15" cy="15" r="5" fill="#fff"/></svg>' });
      KS.marker = L.marker(ll, { icon, draggable: true, keyboard: true, title: 'Konumu sürükleyerek düzeltebilirsiniz' }).addTo(KS.map);
      KS.marker.on('dragend', () => { const p = KS.marker.getLatLng(); konumSec(p.lat, p.lng, false); });
    } else KS.marker.setLatLng(ll);
    if (ortala) KS.map.setView(ll, Math.max(KS.map.getZoom(), 17));
  }
  function konumOnizle(k) { igneKoy(k, true); }
  let tersAdresCtrl = null;
  function konumSec(lat, lng, ortala) {
    const inp = $('#edKonum'); if (!inp) return;
    inp.value = `${(+lat).toFixed(6)}, ${(+lng).toFixed(6)}`;
    const k = parseKonum(inp.value);
    igneKoy(k, ortala);
    konumYardim(true);
    // Açık adres boşsa seçilen noktanın sokak adını öner
    const adr = $('#edAdres');
    if (adr && !adr.value.trim() && k) {
      try { tersAdresCtrl?.abort(); } catch { /* */ }
      tersAdresCtrl = new AbortController();
      fetch(`https://photon.komoot.io/reverse?lat=${k.lat}&lon=${k.lng}&lang=default`, { signal: tersAdresCtrl.signal })
        .then(r => r.ok ? r.json() : null).then(j => {
          const p = j?.features?.[0]?.properties; if (!p || adr.value.trim()) return;
          const sokak = p.street ? p.street + (p.housenumber ? ' No:' + p.housenumber : '') : '';
          const mah = String(p.locality || p.district || '').replace(/\s+Mahallesi$/i, '');
          const v = [sokak || p.name, mah].filter((x, i, a) => x && a.indexOf(x) === i).join(', ');
          if (v) { adr.value = v; adr.dispatchEvent(new Event('change')); }
        }).catch(() => {});
    }
  }
  async function haritaHazirla() {
    const kutu = $('#edKonumHarita'); if (!kutu) return;
    try { await leafletYukle(); } catch {
      kutu.innerHTML = '<p style="padding:16px;font-size:13px;color:var(--grey)">Harita yüklenemedi. İnternet bağlantınızı kontrol edin; konumu aşağıdaki kutuya da yapıştırabilirsiniz.</p>';
      return;
    }
    const L = window.L;
    if (!KS.map) {
      KS.map = L.map(kutu, { zoomControl: true, attributionControl: true, tap: true }).setView(semtMerkez(), 15);
      KS.katman.sokak = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, subdomains: 'abc', attribution: '© OpenStreetMap' });
      KS.katman.uydu = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: '© Esri' });
      KS.katman.sokak.addTo(KS.map);
      KS.map.on('click', e => konumSec(e.latlng.lat, e.latlng.lng, false));
      $$('#edKonumMap [data-ks]').forEach(b => b.addEventListener('click', () => {
        const t = b.dataset.ks; if (t === KS.aktif) return;
        KS.map.removeLayer(KS.katman[KS.aktif]); KS.katman[t].addTo(KS.map); KS.aktif = t;
        $$('#edKonumMap [data-ks]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      }));
      $('#edKonumSil')?.addEventListener('click', () => { $('#edKonum').value = ''; konumYardim(); igneKoy(null, true); });
      $('#edSemt')?.addEventListener('change', () => { if (!parseKonum($('#edKonum').value)) KS.map.setView(semtMerkez(), 15); });
    }
    requestAnimationFrame(() => {
      KS.map.invalidateSize();
      const k = parseKonum($('#edKonum')?.value);
      if (KS.marker && !k) { KS.map.removeLayer(KS.marker); KS.marker = null; }
      if (k) igneKoy(k, true); else KS.map.setView(semtMerkez(), 15);
    });
  }

  /* Adres önerileri: OpenStreetMap tabanlı Photon (ücretsiz, anahtarsız), İstanbul ile sınırlı */
  (function adresOnerileri() {
    const inp = $('#edAdres'), list = $('#adrList');
    if (!inp || !list) return;
    let timer = 0, ctrl = null, items = [], active = -1;
    const uniq = a => a.filter((x, i) => x && a.indexOf(x) === i);
    const ist = x => /^[İI]stanbul$/i.test(String(x || '').trim());
    const fmt = p => {
      const sokak = p.street ? p.street + (p.housenumber ? ' No:' + p.housenumber : '') : '';
      const yer = p.name && p.name !== p.street ? p.name : '';
      const bas = uniq([yer, sokak]).join(', ') || p.name || '';
      const mah = String(p.locality || (!ist(p.district) ? p.district : '') || '').replace(/\s+Mahallesi$/i, '');
      const ilce = [p.county, p.district, p.city].find(x => x && !ist(x) && x.replace(/\s+Mahallesi$/i, '') !== mah) || '';
      const bolge = uniq([mah && (p.locality ? mah + ' Mah.' : mah), ilce, 'İstanbul']).join(', ');
      const kisa = uniq([sokak || p.name, mah, ilce]).join(', ');
      return { bas, bolge, kisa };
    };
    const kapat = () => { list.hidden = true; inp.setAttribute('aria-expanded', 'false'); active = -1; };
    const ciz = () => {
      if (!items.length) { list.innerHTML = '<li class="adr-bos">Sonuç bulunamadı. Daha kısa yazmayı deneyin (örn. "Bağdat Caddesi 350").</li>'; }
      else list.innerHTML = items.map((it, i) => `<li role="option" id="adr${i}" data-i="${i}" aria-selected="${i === active}"><b>${esc(it.f.bas)}</b><small>${esc(it.f.bolge)}</small></li>`).join('');
      list.hidden = false; inp.setAttribute('aria-expanded', 'true');
    };
    const sec = i => {
      const it = items[i]; if (!it) return;
      inp.value = it.f.kisa;
      $('#edKonum').value = `${it.lat}, ${it.lng}`;
      konumYardim(); kapat();
    };
    inp.addEventListener('input', () => {
      clearTimeout(timer);
      const q = inp.value.trim();
      if (q.length < 3) { kapat(); return; }
      timer = setTimeout(async () => {
        try {
          if (ctrl) ctrl.abort(); ctrl = new AbortController();
          const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&lat=40.97&lon=29.06&bbox=28.4,40.75,29.6,41.35`, { signal: ctrl.signal });
          const j = await r.json();
          const seen = new Set();
          items = (j.features || []).map(f => ({ f: fmt(f.properties || {}), lat: +f.geometry.coordinates[1].toFixed(6), lng: +f.geometry.coordinates[0].toFixed(6) }))
            .filter(it => { const k = it.f.bas + '|' + it.f.bolge; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 5);
          active = -1; ciz();
        } catch (e) { if (e.name !== 'AbortError') kapat(); }
      }, 320);
    });
    inp.addEventListener('keydown', e => {
      if (list.hidden || !items.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; ciz(); inp.setAttribute('aria-activedescendant', 'adr' + active); }
      else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); sec(active); }
      else if (e.key === 'Escape') kapat();
    });
    list.addEventListener('mousedown', e => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); sec(+li.dataset.i); } });
    inp.addEventListener('blur', () => setTimeout(kapat, 150));
  })();

  const PARA_SEMBOL = { TRY: '₺', USD: '$', EUR: '€' };
  const PARA_AD = { TRY: 'TL', USD: 'Dolar', EUR: 'Euro' };
  const paraSembol = c => PARA_SEMBOL[c] || '₺';

  let editingIdx = -1;
  let draftPhotos = [];
  let draftDurum = 'Satılık';
  let slugManuallyEdited = false;
  let dragSrcIdx = -1;
  let replacingPhotoIdx = -1;
  let confirmCallback = null;

  /* ==================== ZERO-PLAINTEXT CRYPTO AUTH & ROLE VAULT ==================== */
  const AUTH_USERS = {"admin":{"role":"admin","displayName":"admin","salt":"ruhf9BYC3f/maLk+omT/JA==","iv":"OcomitUZplZIxaiB","pub":"MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAo4mem5ncuIqCtxOG2Lr8BQHqSCLfLzbd4dTh+2l5HQAh9Lh8TQBaBAyqTDABI2djtT89BlSW7/4qTvysB19uUwfmwM11kEG2X2ME3XhQNIEXZpYIhA3YlAIx9EzC7Wc3PpG0s4WmbpPEZFOLhYePO/XsKruDSNrn8dA7NDrzo2C5hVw3iBDsTSJVpbMgn9WEHa+JxuMBoV5czSWl4hsBvnbYpf7ABs/Rq93jGWQt5kKobK7lE2iD07nU94dllzsCIm34/E8ZI2+vWxm8CB8+HCu89i2jKgEuJYO8+14g52cEd8jgjX4oHpdmoOW+Tccvue6GXzXCIom+RltqU+8GEwIDAQAB","encPriv":"cMQcQKiRnptDrDTGJllUUBcjBJN7wbNxHvWpOYpMHwXn+7hHWKR5TIuXoWJkQ91H83lACkOgrOdZWqoGhGi1X5NtO8CdYvUwXGjdOxWZRl8+Em3ucfBCY+Y1iMp246US/uynvuNbqEvH38XEyzpA0URN//1PUI2wKOXw5l4Rni/obtUX5+PexIT5uP1V1zQsnmpYMIl7eJjFnm+DV2wIJOX7wCZ5vSP/ALhTWoZ28KMDrDDfvK9SfupmRTFzVqwXxEc2WK5qVOraIk3YYCGuoxGWc1H1U9WeMrv3+tPMyUKEbTicgxeCyHJK/LzgZyVbvSdtCfnED/79g/q4dWEUZxd9ftp+8//AZikU4lyyqkWSJvJUSXKRdxl5gc7Wnti5PXsoNctOJLJdBB+zu07Yhwz/nUbfLLWoSAMDRvR6lSUZthcqZE3Y2M7rxu7QndZTrpXdzdWPbQsbFlrIShcAwGNTSAxn0c7skRApUijzDUvawl3RFD6tZxNbk4+MlZUsiTLdRGiF0ygXSCZTnABWKdUmFwm1FJg+trU2DCrHDJcTlFDwEzJWb54pS5s4H9rm8Wq1S4teumvDtATv5vK5QP7NIevmStE+R0C79f5wnxZzckQKgU8GLFcBDBqV9eHToDOXNvs67tMKETRp2yJl2gRRjnuAV48zL17iwBPxinDA79siJWy0kH5ft/nw5B474qKLINV9F+uTCslqWz1h2X+RwRzjdetLndXdhzyOe6jszjyGzef05Ahmu9VsEJaTWbRIb3zcKyCV+OH5wdrzQbC+TLB4XyhOc5SKPsTtKjnVffan4u9Eb9DuXchl/QOXclhjXMfXvNaK8bukjsZGBgjKxIJ+GAMr+1Pv1j0Wv7sG2EfeUb7TYoNWyE4DmFKNQ4nRPhyb7d/eZcLRQhSlcGm4c2q+1AdGVyoWuUZKl4keQOwgduYM1EJd/cZMlM8Iux8nz1NZXCWWriHqeDNuJLiTzdlduesvqIaICaKSOjmhIDhHRLf+S0X2KEl+8n+uocYcarjRo+digPByauK7yLFrTumGoNuUif1mZTvA++L7z/lXQSfxuovNIEE8G9RHyloiYux4mwfGh1cLDjk7jQ26A9jEPuHtHqHIVrdnp2qhwLFvUEEnEIT7+5dLIRzINwJvJQ9EprUQih1/jJ0JKypRP2CVdZGx8ciWmP8T1Y4a6MP+OPDUCTqWrrclcCszHKXf4jRQUMqRP0txB2k3Ush8UEeQaPm1gdJhqsMC+cb/nuym7GKCBRlDvKxA69Bj+/f5G/pnI6E4Hq3PUc5c7/obyyu1mjg1Gljd6psd2DDhaiTV4mWSMlwEM2tEfT7OUT+bORemC2qxWka9sGj8YYNu5yDjTio8l7HynijNd31vMrhGVcuAenif7ULvYAvk1aVrc2AXeeBnfvxy+SGOeTdGaqtJj4gnZiVTiga+AAjdXkiC31A8157FYucCLkxJ4Y5AEKiRKTegxc0S4v9r+V5nvfy9pE/6Rv8z7N1FR+6QVaqLkW2Dko/PgGhGES87bc0Cxt2q0fvFwiQ9oUhzZr1lqA7+OajO/jcWcs6AVyMLcJYSmUjuf9vFonc3HI7tb0KFoFUdkCSLSf9ll0PEb3KfJcurEDXKu/4cY9eyJQ=="},"eakyurek":{"role":"editor","displayName":"eakyurek","salt":"mWTaWtQesGn/PAgRQ/yE1A==","iv":"nLdzw3bsOsioubk8","pub":"MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAshd9/NCiAdDrvPOE+Iswv/ZlJKToQjrwq0ZY6XWj532dmlva/CC1plElasK6R7qSiyyAcCzgByykETCOow4sGHAzE+m6SPcFXZxcu8PFepXpNQo+O6HWK+8wATS4BjuFMn9mGRQYYlmm4GKz2d2dpJXtyfgcWNHBsNgx2tn/mxWpWX5TYUsVPrvq1ymTr+9fniU2+XNSaOzCu641chAXGwvZZXlDgOBYpqVFdhYSkwxtl1PX1YR5LB7wankS0WXUW2s2XZ962sRfmOGRY68QxUCgcuZhOvUzTY6r9Hk12C6XcHeC9Lh+eNYSra4FeS8g5CUgibqt8zvOxWnFrWUDIwIDAQAB","encPriv":"Amjt/9F24C1e7vD71UoG10Um4ugUfMbu2z9b9t8+4JApC+v9M5wB2S4iS+iAzmIR1P67k+m5Wt6KF15Hg02m9cdOocNljR5bj/hXdnlZbHZWd0Nv/6LrQmrLj6+UNdjnhJA1CJ6T2NbgAO9aldglTyMZ9KHfSVT3ALwnJzOBb9CWsOuXU5j1WEPO0MnhQCf+N9Za3O4sL0OdmJjH6SZ1aumOzKCv8/DQGgJcUVCkEXGbdu4ij6JSlxtb3eaZtpQhxKaDSqL19tPC9TV/Gr6ocP8+MFMjTgWyeCcQLEIwQrlmwyu/EjESSHPY0C/vRyciLdYGAM384atlu3G+C2vAPz4SZdDV24Ac/Ule6mZU8DBMNVvWO6LXBI2C0u+oyrMICusQp8qbzRdCrZdwV+RLGsZnSE9oPsktU5hAbGyfJXa97OF2hPCcUdlfFVsDwpSgZ5x0R9bVancbeVEBbxNfmTVjsWEpFBJaozjkV/yS8gtOk4+hVuP7u+6EdPZhPciQeBZ0oDBR5h7mlFT0u+QRCqlbUOhCPbisWkrMIdszt0eNFqHSHPXOmkao6XTd6rNcHEjW7opcT5LYbKOMVVwQElj2JR0TiL0gQ6roAQW/2y57BkOQrPeO/boBT4R+0mQ4M9Ayevsv+zm60twq9/Cv7be72RWPKuPGvWlSLt6/V3uX88nZaveYrZcLS2OdYQMT2lJkiuTl0ywfp6QogoTDOf4d4a+bBZDeV2LiGciFU228sI7OOkYfu/Q/bdU/lfAr2XfBCZchtFjRVCjOEgD5zWJtmE0IQhW3USAaH5oT+GcYA/tTSj6Eqe2gMpWyEc0Z83SlLvvz/ulG9CvnBGiuCouc6QRSRItntpXX8n5zrjJ1zzdYldC3hoWR/7LAaZWn8mAxFh9AKg6vurdhSSZLtlVYTz+ld8vuuqUWDf/OVPxxZWQa06zHzr54gSDSJhyyIeZ7DOg2HbKrycvXgDwVymcpb1yoSg4QrSM0EePOmHNyVyCWeICUomILoJjs3ZSVBSBvfyiUaoqLNlTy3IW/wYbs9tR35HS++quGs2SM6siM/47PgX/XeeQ3TBQBbc/c133poBNv/aH2mS89K1kKnH80ZKmOX02asVQsRiNkBlhXuDlBN45K8veuLcA6n95+PggAtS2wSb3H4AVHyA1A/KOY9F7FA6HDW1G5Fwa+m8zrRKip3unxgob4j4BH7cpq3Bt6xPIOgWN50T4hMUV6DUMMeEtvxtS/i0wgw5db5rMdkpM1OsxQgy2+FcCR0qRI4WPrkGSuMe7Y4Kc9EOrh4WNmPhzfubZivFdmH3H7lxuqSpu7AuUyBDS9F1+pSUTDrL434ti0QV7oUX5ybjWLFT0ujLCPBWp/MxkpnJk0PgtelAmquHaSP+MCYv38jHjadxnQQePBki/K9LqogUkYQnVRXb6vqAf6JfeiHY3lRY6PS+EnESzq4jPq8hu7JqqdspDJL2eRtAhveJas9FmnK0qXkmFRbj8k9WCoIsAPEPaib8cCP2kTFkIP11Pte/6l2KOX09uTnQZ78/iwGSSf4PL1hfQ60NaZkjMQ9U3OGMSonibsanL/TVklWAltOyFHM3mxBXbyn7cJtahyCg/6igqlOp7Qup2sv4vyfHS5tmJU"}};
  const AUTH_STORAGE_KEY = 'mx-auth-session-v1';

  let currentUser = null; // { uname, role, displayName, privKey }
  let unlockedVaultCfg = null; // { repo, branch, token }
  let appInitialized = false;
  let failedLoginCount = 0;
  let lockoutUntil = 0;

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function bytesToB64(buf) {
    const arr = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
    return btoa(bin);
  }

  async function unlockUserPrivateKey(uname, password) {
    const u = AUTH_USERS[uname];
    if (!u) throw new Error('BAD_CREDENTIALS');
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey('raw', enc.encode(`${uname}:${password}`), 'PBKDF2', false, ['deriveKey']);
    const aesKey = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: b64ToBytes(u.salt), iterations: 120000, hash: 'SHA-256' },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
    const privPkcs8 = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(u.iv) }, aesKey, b64ToBytes(u.encPriv));
    const privKey = await crypto.subtle.importKey('pkcs8', privPkcs8, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt']);
    return { privKey, privB64: bytesToB64(privPkcs8), role: u.role, displayName: u.displayName };
  }

  async function tryUnlockCloudVault() {
    if (!currentUser || !currentUser.privKey) return null;
    try {
      const res = await fetch(`${BASE}data/yayin-kasasi.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return null;
      const vault = await res.json();
      const envB64 = vault?.envelopes?.[currentUser.uname];
      if (!envB64) return null;
      const plainBuf = await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, currentUser.privKey, b64ToBytes(envB64));
      const token = new TextDecoder().decode(plainBuf).trim();
      if (!token) return null;
      unlockedVaultCfg = {
        repo: vault.repo || 'orkunserhan/maxwell-emlak-onizleme',
        branch: vault.branch || 'main',
        token
      };
      return unlockedVaultCfg;
    } catch {
      return null;
    }
  }

  async function encryptTokenForAllUsers(token) {
    const enc = new TextEncoder();
    const envelopes = {};
    for (const [uname, u] of Object.entries(AUTH_USERS)) {
      const pubKey = await crypto.subtle.importKey('spki', b64ToBytes(u.pub), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
      const ct = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, pubKey, enc.encode(token));
      envelopes[uname] = bytesToB64(ct);
    }
    return envelopes;
  }

  function applyAuthenticatedUI(userObj) {
    currentUser = userObj;
    document.body.classList.add('authed');
    document.body.dataset.role = userObj.role;
    const chip = $('#userChip');
    if (chip) {
      chip.textContent = userObj.role === 'admin' ? `🛡️ ${userObj.displayName}` : `👤 ${userObj.displayName}`;
    }
    ensurePanelHistoryGuard();
    panelGoruldu();
    izYaz('açıldı');
  }

  async function restoreStoredSession() {
    const raw = sessionStorage.getItem(AUTH_STORAGE_KEY) || localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return false;
    try {
      const parsed = JSON.parse(raw);
      const u = AUTH_USERS[parsed.uname];
      if (!u || !parsed.privB64) return false;
      const privKey = await crypto.subtle.importKey('pkcs8', b64ToBytes(parsed.privB64), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt']);
      applyAuthenticatedUI({ uname: parsed.uname, role: u.role, displayName: u.displayName, privKey });
      await tryUnlockCloudVault();
      await panelKilidiAl();
      if (!appInitialized) {
        appInitialized = true;
        await init();
      }
      return true;
    } catch {
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return false;
    }
  }

  const DURUMLAR = ['Satılık', 'Projeden', 'Kiralık', 'Satıldı', 'Kiralandı', 'Pasif', 'Taslak'];
  // İlan yaşam döngüsü kuralları (otomatik temizlik her gece GitHub üzerinde çalışır: .github/workflows/temizlik.yml)
  const PASIF_GUN = 10;   // Pasif ilan bu kadar gün sonra fotoğraflarıyla birlikte silinir
  const ARSIV_GUN = 180;  // Satıldı / Kiralandı ilan bu kadar gün arşivde kalır, sonra silinir
  const bugunISO = () => new Date().toLocaleDateString('sv-SE');
  const gunGecti = d => Math.floor((Date.now() - new Date(String(d) + 'T00:00:00').getTime()) / 864e5);
  const kalanGun = (d, sinir) => Math.max(0, sinir - (d ? gunGecti(d) : 0));
  const tarihTR = (d, ekGun) => { const t = new Date(String(d || bugunISO()) + 'T00:00:00'); t.setDate(t.getDate() + ekGun); return t.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }); };
  const DURUM_NOTU = {
    'Pasif': `İlan siteden hemen kaldırılır, kimse göremez. ${PASIF_GUN} gün içinde "Aktife Al" ile aynen geri getirebilirsiniz; ${PASIF_GUN} gün sonra ilan ve fotoğrafları sistemden otomatik silinir.`,
    'Satıldı': `İlan sitede "Satıldı" etiketiyle arşive geçer; iletişim düğmeleri kalkar, yalnızca kapak fotoğrafı kalır, diğer fotoğraflar silinir. ${ARSIV_GUN / 30} ay sonra arşivden otomatik kaldırılır.`,
    'Kiralandı': `İlan sitede "Kiralandı" etiketiyle arşive geçer; iletişim düğmeleri kalkar, yalnızca kapak fotoğrafı kalır, diğer fotoğraflar silinir. ${ARSIV_GUN / 30} ay sonra arşivden otomatik kaldırılır.`,
    'Taslak': 'Taslak ilan sitede görünmez ve silinmez; hazır olduğunda durumunu Satılık / Kiralık yapıp yayına alın.'
  };
  const isClosedStatus = d => d === 'Satıldı' || d === 'Kiralandı';
  const isActiveStatus = d => d === 'Satılık' || d === 'Projeden' || d === 'Kiralık';

  /* ==================== MODAL & MOBILE BACK-BUTTON (POPSTATE) ==================== */
  function syncBodyLock() {
    const anyOpen = ['#edModal', '#ghModal', '#confirmModal', '#zoomModal'].some(sel => $(sel)?.classList.contains('open'));
    document.body.classList.toggle('lock', anyOpen);
  }

  function ensurePanelHistoryGuard() {
    try {
      if (!currentUser) return;
      if (!history.state || (!history.state.mxPanel && !history.state.mxModal)) {
        history.replaceState({ mxPanel: 'base' }, '');
        history.pushState({ mxPanel: 'guard' }, '');
      } else if (history.state.mxPanel === 'base') {
        history.pushState({ mxPanel: 'guard' }, '');
      }
    } catch {}
  }

  function pushModalHistory(name) {
    try {
      if (!history.state || history.state.mxModal !== name) {
        history.pushState({ mxModal: name }, '');
      }
    } catch {}
  }

  addEventListener('popstate', () => {
    if ($('#onzModal') && !$('#onzModal').hidden) return onizlemeKapat();
    if ($('#paylasModal')?.classList.contains('open')) return paylasKapat();
    if ($('#zoomModal')?.classList.contains('open')) return closeZoom(true);
    if ($('#confirmModal')?.classList.contains('open')) return closeConfirm(true);
    if ($('#edModal')?.classList.contains('open')) {
      // "Geri" hareketi yazılanları silmesin: form açık kalır, yalnızca kendi düğmeleriyle kapanır
      ckHemen();
      try { history.pushState({ mxModal: 'editor' }, ''); } catch {}
      showToast('Form açık kaldı. Kapatmak için "Vazgeç" düğmesini kullanın.');
      return;
    }
    if ($('#ghModal')?.classList.contains('open')) {
      $('#ghModal').classList.remove('open');
      syncBodyLock();
      return;
    }
    if (currentUser) {
      try { history.pushState({ mxPanel: 'guard' }, ''); } catch {}
      showToast('Panelden çıkmak için sağ üstteki Çıkış butonunu kullanın.');
    }
  });

  addEventListener('pageshow', e => {
    if (e.persisted && currentUser) {
      ensurePanelHistoryGuard();
      surumKontrol();
    }
  });

  $('#brandTopLink')?.addEventListener('click', e => {
    e.preventDefault();
    scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Panel açıkken sayfadan yanlışlıkla çıkılmasın (Mac touchpad'de "geri" kaydırması, logoya tıklama, sürüklenen fotoğrafın
  // tarayıcıda açılması gibi). Oturum açıkken her ayrılışta tarayıcı onay sorar; sürüm yenilemesi bu sorudan muaftır.
  let bilerekCikis = false;
  /* ==================== PANEL SEKMESİ ====================
     Safari paneli gösteren sekmeyi kullanıcı istemeden sitenin ana sayfasına döndürebiliyor (sabitlenmiş sekme hep
     sabitlendiği adresi açar, "geri" kaydırması, sekmenin yeniden yüklenmesi). Panel açık olduğunu 'mx-panel' kilidiyle
     belli eder; site sayfası (assets/app.js) kilit yoksa paneli geri açar, varsa "Panele dön" düğmesi gösterir.
     Panel ikinci bir sekmede açılırsa eski sekme işini kaydedip bırakır, yeni sekme kaldığı yerden sürdürür. */
  const panelKanali = 'BroadcastChannel' in window ? new BroadcastChannel('mx-panel') : null;
  let kilitBirak = null, devredildi = false, yayinda = false;
  function izYaz(olay) {
    try {
      const l = JSON.parse(localStorage.getItem('mx-iz') || '[]');
      l.push([new Date().toISOString().slice(0, 19), 'panel', olay, performance.getEntriesByType('navigation')[0]?.type || '', document.visibilityState, history.length].join(' | '));
      localStorage.setItem('mx-iz', JSON.stringify(l.slice(-60)));
    } catch { /* depolama kapalı */ }
  }
  function panelGoruldu() {
    if (!currentUser || devredildi) return;
    try { localStorage.setItem('mx-panel-son', String(Date.now())); sessionStorage.setItem('mx-panelden', '1'); } catch { /* depolama kapalı */ }
  }
  function panelBirakildi() {
    kilitBirak?.(); kilitBirak = null;
    try { localStorage.removeItem('mx-panel-son'); sessionStorage.removeItem('mx-panelden'); } catch { /* depolama kapalı */ }
  }
  async function panelKilidiAl() {
    if (!navigator.locks || kilitBirak) return;
    await new Promise(ok => {
      let t = setTimeout(ok, 2500);
      const mesgul = e => { if (e.data === 'mesgul') { clearTimeout(t); t = setTimeout(ok, 90000); showToast('Diğer sekmedeki yayının bitmesi bekleniyor...'); } };
      panelKanali?.addEventListener('message', mesgul);
      navigator.locks.request('mx-panel', () => {
        clearTimeout(t); panelKanali?.removeEventListener('message', mesgul); ok();
        return new Promise(r => { kilitBirak = r; });
      }).catch(ok);
      panelKanali?.postMessage('devral');
    });
  }
  panelKanali?.addEventListener('message', async e => {
    if (e.data !== 'devral' || !kilitBirak || devredildi) return;
    if (yayinda) panelKanali.postMessage('mesgul');
    while (yayinda) await new Promise(r => setTimeout(r, 300));
    if (!kilitBirak || devredildi) return;
    clearTimeout(ckZaman);
    await ckKaydet();
    devredildi = true; ckHazir = false; bilerekCikis = true;
    izYaz('devredildi');
    const d = document.createElement('div');
    d.className = 'devir';
    d.innerHTML = '<div><h2>Panel başka bir sekmede açıldı</h2><p>Yaptığınız işler o sekmeye taşındı.</p><button type="button" class="btn btn-red">Burada devam et</button></div>';
    d.querySelector('button').addEventListener('click', () => location.reload());
    document.body.append(d);
    kilitBirak(); kilitBirak = null;
  });
  document.addEventListener('visibilitychange', panelGoruldu);
  setInterval(panelGoruldu, 60000);
  addEventListener('pagehide', () => { panelGoruldu(); if (currentUser) izYaz('sekme ayrıldı'); });
  addEventListener('pageshow', e => { if (e.persisted && currentUser) { bilerekCikis = true; location.reload(); } });
  // Fotoğraf alanların dışına bırakılırsa tarayıcı resmi açıp paneli kapatmasın (alanların kendi işleyicileri önce çalışır)
  ['dragover', 'drop'].forEach(t => addEventListener(t, e => e.preventDefault()));
  addEventListener('beforeunload', e => {
    if (currentUser && !bilerekCikis) { e.preventDefault(); e.returnValue = ''; return; }
    if (changeCount > 0 && !bilerekCikis) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  function showToast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._tm);
    t._tm = setTimeout(() => t.classList.remove('show'), 3800);
  }

  function askConfirm(title, desc, okLabel, onConfirm) {
    $('#cfmTitle').textContent = title;
    $('#cfmDesc').textContent = desc;
    $('#cfmOk').textContent = okLabel || 'Onayla';
    confirmCallback = onConfirm;
    $('#confirmModal').classList.add('open');
    pushModalHistory('confirm');
    syncBodyLock();
  }
  function closeConfirm() {
    $('#confirmModal').classList.remove('open');
    confirmCallback = null;
    syncBodyLock();
  }
  $('#cfmCancel').addEventListener('click', closeConfirm);
  $('#cfmOk').addEventListener('click', () => {
    const fn = confirmCallback;
    closeConfirm();
    if (fn) fn();
  });
  $('#confirmModal').addEventListener('click', e => { if (e.target === $('#confirmModal')) closeConfirm(); });

  /* ==================== FULL-SCREEN PHOTO SHARPNESS INSPECTOR ==================== */
  function openZoom(rel) {
    const fullUrl = pendingBlobs.has(rel) ? pendingBlobs.get(rel).dataUrl : mu(rel);
    const m = MEDIA_META[rel];
    const kb = pendingBlobs.has(rel) ? ` · ${Math.round(pendingBlobs.get(rel).bytes / 1024)} KB` : '';
    $('#zoomMeta').textContent = m && m.w ? `${m.w} × ${m.h} px HD WebP${kb}` : 'Tam Ekran Fotoğraf Kontrolü';
    $('#zoomImg').src = fullUrl;
    $('#zoomModal').classList.add('open');
    pushModalHistory('zoom');
    syncBodyLock();
  }
  function closeZoom() {
    $('#zoomModal').classList.remove('open');
    $('#zoomImg').src = '';
    syncBodyLock();
  }
  $('#zoomClose').addEventListener('click', closeZoom);
  $('#zoomBody').addEventListener('click', e => { if (e.target === $('#zoomBody')) closeZoom(); });

  /* ==================== MEDIA TRACKING & CAPACITY METER ==================== */
  function getReferencedMediaSet() {
    const refs = new Set();
    for (const o of LISTINGS) {
      if (o.kapak) refs.add(o.kapak);
      for (const p of (o.fotograflar || [])) {
        if (p) refs.add(p);
      }
    }
    return refs;
  }

  function getRemovedRepoFiles() {
    const refs = getReferencedMediaSet();
    const keepFiles = new Set();
    for (const rel of refs) {
      keepFiles.add(rel);
      const m = MEDIA_META[rel];
      if (m && m.sm) keepFiles.add(m.sm);
      else keepFiles.add(rel.replace(/\.(webp|jpe?g|png)$/i, '-sm.$1'));
    }
    const removed = [];
    for (const oldFile of initialRepoMediaFiles) {
      if (!keepFiles.has(oldFile)) removed.push(oldFile);
    }
    return removed;
  }

  function updateStorageStats() {
    const activeCnt = LISTINGS.filter(o => isActiveStatus(o.durum)).length;
    const archCnt = LISTINGS.filter(o => isClosedStatus(o.durum)).length;
    const refs = getReferencedMediaSet();
    const fileCnt = refs.size * 2;
    // Fotoğraflar Cloudflare R2'de: büyük + önizleme çifti ortalama ~0,18 MB; ücretsiz kota 10 GB
    const KOTA = FOTO_API ? 10000 : 1000;
    const estMB = FOTO_API ? refs.size * 0.18 : Math.max(2.5, (refs.size * 0.3) + 2.5);
    const pct = Math.min(100, (estMB / KOTA) * 100);
    const removedFiles = getRemovedRepoFiles().length;

    const pill = $('#capPill');
    if (pill) pill.textContent = `~${estMB.toFixed(0)} MB`;
    if ($('#stActive')) $('#stActive').textContent = `${activeCnt} ilan`;
    if ($('#stArchived')) $('#stArchived').textContent = `${archCnt} ilan`;
    if ($('#stFiles')) $('#stFiles').textContent = `${fileCnt.toLocaleString('tr-TR')} dosya`;
    if ($('#stSize')) $('#stSize').textContent = `~${Math.round(estMB).toLocaleString('tr-TR')} / ${KOTA.toLocaleString('tr-TR')} MB`;
    if ($('#stBar')) $('#stBar').style.width = `${Math.max(2, pct).toFixed(1)}%`;
    if ($('#stNote')) {
      $('#stNote').textContent = removedFiles > 0
        ? `Yayına aldığınızda kullanılmayan ${removedFiles} fotoğraf dosyası sunucudan otomatik silinecek.`
        : FOTO_API
          ? `Fotoğraf deposunun 10 GB ücretsiz alanının yaklaşık %${pct.toFixed(1)} kadarı kullanılıyor.`
          : `Yayın alanının yaklaşık %${pct.toFixed(1)} kadarı kullanılıyor.`;
    }
  }

  function markDirty() {
    changeCount++;
    const removedCnt = getRemovedRepoFiles().length;
    const addedCnt = Math.round(pendingBlobs.size / 2);
    const parts = [`${changeCount} düzenleme hazır`];
    if (addedCnt) parts.push(`+${addedCnt} HD foto`);
    if (removedCnt) parts.push(`-${removedCnt} dosya temizlenecek`);
    const summary = parts.join(' · ');

    $('#btnPublish').disabled = false;
    $('#dirtyBanner').classList.add('on');
    $('#mobPubBar').classList.add('on');
    $('#dirtyTxt').textContent = `${summary}. "Yayına Al" ile canlı siteyi güncelleyin.`;
    $('#mobDirtyTxt').textContent = summary;
    updateStorageStats();
    if (!ckGeriYukleniyor) ckPlanla();
  }

  function resetDraftChanges() {
    if (!INITIAL_SNAPSHOT) return;
    LISTINGS = anahtarla(JSON.parse(INITIAL_SNAPSHOT.listings));
    MEDIA_META = JSON.parse(INITIAL_SNAPSHOT.meta);
    pendingBlobs.clear();
    changeCount = 0;
    $('#btnPublish').disabled = true;
    $('#dirtyBanner').classList.remove('on');
    $('#mobPubBar').classList.remove('on');
    renderFilterTabs();
    renderList();
    updateStorageStats();
    ckHemen();
    showToast('Kaydedilmemiş değişiklikler geri alındı.');
  }
  $('#btnResetDraft').addEventListener('click', resetDraftChanges);
  $('#btnMobReset').addEventListener('click', resetDraftChanges);

  function resolveThumbUrl(rel) {
    if (!rel) return '';
    const m = MEDIA_META[rel];
    const sm = m && m.sm ? m.sm : rel;
    if (pendingBlobs.has(sm)) return pendingBlobs.get(sm).dataUrl;
    if (pendingBlobs.has(rel)) return pendingBlobs.get(rel).dataUrl;
    return mu(sm);
  }

  // Her ilana, panelin açıldığı andaki adresi (slug) gizli anahtar olarak eklenir (__k, dosyaya yazılmaz).
  // Yayında bu anahtarla "bu panelde ne değişti" bulunur ve yalnızca o değişiklikler depodaki en güncel listeye işlenir.
  /* ==================== ÇALIŞMA KOPYASI: yayınlanmamış işler kaybolmasın ====================
     Safari ve diğer tarayıcılar arka plandaki sekmeyi bellekten atıp yeniden yükleyebilir; başka sekmeye geçip
     dönünce panel baştan açılır. Bu yüzden yayınlanmamış her değişiklik (ilanlar, yeni fotoğraflar, açık düzenleme
     formu) bu cihazın tarayıcısında saklanır; panel yeniden açılınca kaldığı yerden otomatik geri yüklenir.
     Yayına alınınca veya "Geri Al" denince silinir. */
  const CK_SURE = 7 * 864e5;
  let ckDb = null;
  function ckAc() {
    if (ckDb) return ckDb;
    ckDb = new Promise((ok, hata) => {
      const r = indexedDB.open('mx-panel', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => hata(r.error);
    });
    ckDb.catch(() => { ckDb = null; });
    return ckDb;
  }
  async function ckIslem(mod, fn) {
    const db = await ckAc();
    return new Promise((ok, hata) => {
      const tx = db.transaction('kv', mod), st = tx.objectStore('kv');
      const r = fn(st);
      tx.oncomplete = () => ok(r && r.result);
      tx.onerror = tx.onabort = () => hata(tx.error);
    });
  }
  const ckAnahtar = () => currentUser ? 'calisma-' + currentUser.uname : '';
  let ckGeriYukleniyor = false;
  let ckHazir = false; // geri yükleme bitmeden kayıt yapılmaz (yoksa saklı kopya boş durumla silinirdi)
  function ckEditorDurumu() {
    if (!$('#edModal')?.classList.contains('open')) return null;
    const alanlar = {};
    $$('#edModal input[id], #edModal select[id], #edModal textarea[id]').forEach(el => {
      if (el.type === 'file') return;
      alanlar[el.id] = (el.type === 'checkbox' || el.type === 'radio') ? el.checked : el.value;
    });
    return { idx: editingIdx, alanlar, fotolar: [...draftPhotos], durum: draftDurum, slugElle: slugManuallyEdited };
  }
  async function ckKaydet() {
    if (ckKapali) return;
    const k = ckAnahtar(); if (!k || !ckHazir || ckGeriYukleniyor || !INITIAL_SNAPSHOT) return;
    const editor = ckEditorDurumu();
    try {
      if (changeCount === 0 && !editor) { await ckIslem('readwrite', st => st.delete(k)); return; }
      await ckIslem('readwrite', st => st.put({
        t: Date.now(), changeCount, editor,
        listings: temizJSON(LISTINGS), meta: JSON.stringify(MEDIA_META), snap: INITIAL_SNAPSHOT,
        repo: [...initialRepoMediaFiles],
        blobs: [...pendingBlobs].map(([rel, b]) => [rel, b.base64, b.bytes])
      }, k));
    } catch { /* depolama kapalıysa panel eskisi gibi çalışır */ }
  }
  let ckZaman = 0;
  const ckPlanla = () => { clearTimeout(ckZaman); ckZaman = setTimeout(ckKaydet, 250); };
  const ckHemen = () => { clearTimeout(ckZaman); ckKaydet(); };
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') ckHemen(); });
  // Sayfa kapanırken yazma başlatılmaz: WebKit'te yarım kalan işlem depoyu kilitliyor ve yeniden açılan panel formu
  // geri yükleyemiyordu. Kayıt zaten her değişiklikten hemen sonra yapılır; burada yalnızca bağlantı kapatılır.
  let ckKapali = false;
  addEventListener('pagehide', () => { ckKapali = true; clearTimeout(ckZaman); ckDb?.then(d => d.close()).catch(() => {}); });
  ['input', 'change'].forEach(t => document.addEventListener(t, e => { if (e.target.closest?.('#edModal')) ckPlanla(); }, true));

  async function ckGeriYukle() {
    const k = ckAnahtar(); if (!k) { ckHazir = true; return; }
    let v;
    try { v = await ckIslem('readonly', st => st.get(k)); } catch { ckHazir = true; return; }
    ckHazir = true;
    if (!v || changeCount || $('#edModal')?.classList.contains('open')) return; // geç geldiyse kullanıcının yeni işini ezme
    if (Date.now() - v.t > CK_SURE || (!v.changeCount && !v.editor)) { ckKaydet(); return; }
    ckGeriYukleniyor = true;
    try {
      LISTINGS = anahtarla(JSON.parse(v.listings));
      MEDIA_META = JSON.parse(v.meta);
      INITIAL_SNAPSHOT = v.snap;
      initialRepoMediaFiles = new Set(v.repo || []);
      pendingBlobs.clear();
      (v.blobs || []).forEach(([rel, base64, bytes]) => pendingBlobs.set(rel, { base64, bytes, dataUrl: `data:${mimeOf(rel)};base64,${base64}` }));
      changeCount = Math.max(0, (v.changeCount || 0) - 1);
      if (v.changeCount) markDirty();
      renderFilterTabs();
      renderList();
      updateStorageStats();
      const e = v.editor;
      if (e) {
        const idx = e.idx >= 0 && e.idx < LISTINGS.length ? e.idx : -1;
        openEditor(idx);
        for (const [id, val] of Object.entries(e.alanlar || {})) {
          const el = document.getElementById(id); if (!el) continue;
          if (el.type === 'checkbox' || el.type === 'radio') el.checked = !!val; else if (el.tagName === 'SELECT') secimAyarla('#' + id, val); else el.value = val;
        }
        draftPhotos = [...(e.fotolar || [])];
        draftDurum = e.durum || draftDurum;
        slugManuallyEdited = !!e.slugElle;
        formatPriceHelper(); renderDurumPills(); renderDraftPhotos(); updateSeoPreview();
        if (typeof konumYardim === 'function') konumYardim();
        switchEditorTab('basic');
      }
      showToast(e ? '✓ Yarım kalan ilan formunuz geri yüklendi; kaldığınız yerden devam edebilirsiniz.' : '✓ Yayına alınmamış değişiklikleriniz geri yüklendi.');
      return true;
    } catch {
      /* bozuk kopya: yok say */
    } finally {
      ckGeriYukleniyor = false;
    }
  }

  const temizJSON = v => JSON.stringify(v, (k, x) => (k === '__k' ? undefined : x));
  const anahtarla = list => { (list || []).forEach(o => { if (o && o.slug) o.__k = o.slug; }); return list; };

  function syncBaselineFromState(listings, meta) {
    LISTINGS = listings;
    MEDIA_META = meta;
    INITIAL_SNAPSHOT = {
      listings: temizJSON(LISTINGS),
      meta: JSON.stringify(MEDIA_META)
    };
    anahtarla(LISTINGS);
    initialRepoMediaFiles = new Set();
    for (const [k, v] of Object.entries(MEDIA_META)) {
      if (k.startsWith('medya/ilanlar/')) {
        initialRepoMediaFiles.add(k);
        if (v && v.sm) initialRepoMediaFiles.add(v.sm);
      }
    }
    renderFilterTabs();
    renderList();
    updateStorageStats();
  }

  /* ==================== INSTANT 0ms RENDER + LIVE GITHUB SYNC ==================== */
  const loadGH = () => {
    if (currentUser && currentUser.role === 'admin') {
      try {
        const local = JSON.parse(localStorage.getItem('mx-gh-cfg') || '{}');
        if (local && local.token) return local;
      } catch {}
    }
    if (unlockedVaultCfg && unlockedVaultCfg.token) return unlockedVaultCfg;
    return {};
  };

  function b64ToUtf8(b64) {
    const bin = atob(b64.replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  // Panel sayfası tarayıcı önbelleğinde eski sürümle kalmasın: açılışta sunucudaki sürüme bakılır,
  // yeni sürüm varsa (kaydedilmemiş değişiklik yokken) sayfa kendini yeni sürümle açar.
  async function surumKontrol() {
    if (devredildi || yayinda) return;
    try {
      if (!/\/yonetim\/?$/.test(location.pathname)) return;
      const simdiki = (document.querySelector('script[src*="yonetim.js"]')?.src.match(/[?&]v=(\w+)/) || [])[1];
      const r = await fetch(`${location.pathname}?surum=${Date.now()}`, { cache: 'no-store' });
      const yeni = ((await r.text()).match(/yonetim\.js\?v=(\w+)/) || [])[1];
      if (simdiki && yeni && yeni !== simdiki && !changeCount && !sessionStorage.getItem('mx-surum-' + yeni)) {
        sessionStorage.setItem('mx-surum-' + yeni, '1');
        bilerekCikis = true;
        location.replace(`${location.pathname}?v=${yeni}${location.hash}`);
      }
    } catch { /* çevrimdışı: mevcut sürümle devam */ }
  }
  surumKontrol();
  // Saatlerce açık kalan sekme de güncel kalsın: sekmeye dönüldüğünde ve 15 dakikada bir sürüm kontrol edilir
  document.addEventListener('visibilitychange', () => { if (!document.hidden) surumKontrol(); });
  setInterval(() => { if (!document.hidden) surumKontrol(); }, 15 * 60 * 1000);

  /* ==================== İLAN SAYACI (görüntülenme ve iletişim tıklamaları) ==================== */
  let SAYAC = null;
  const SAYAC_ETIKET = [['goruntulenme', '👁', 'görüntülenme'], ['whatsapp', '💬', 'WhatsApp'], ['telefon', '📞', 'telefon'], ['eposta', '✉', 'e-posta'], ['paylasim', '↗', 'paylaşım']];
  function sayacSatiri(o) {
    if (!SAYAC || !o.slug || o.durum === 'Taslak') return '';
    const v = SAYAC[o.slug] || {};
    const parca = SAYAC_ETIKET.filter(([k], i) => i < 2 || v[k]?.toplam).map(([k, ic, ad]) => {
      const x = v[k] || { toplam: 0, son30: 0 };
      return `<span title="${ad}: toplam ${x.toplam.toLocaleString('tr-TR')}, son 30 gün ${x.son30.toLocaleString('tr-TR')}">${ic} ${x.toplam.toLocaleString('tr-TR')}</span>`;
    });
    return `<p class="item-sayac" title="Sayım ${SAYAC_BASLANGIC} tarihinde başladı">${parca.join('')}</p>`;
  }
  const SAYAC_BASLANGIC = '16 Aralık 2026';
  async function sayacYukle() {
    const cfg = loadGH();
    if (!MEDYA_BASE || !cfg.token) return;
    try {
      const r = await fetch(`${MEDYA_BASE}sayac`, { headers: { Authorization: `Bearer ${cfg.token}` }, cache: 'no-store' });
      if (!r.ok) return;
      SAYAC = (await r.json()).ilanlar || {};
      renderList();
    } catch { /* sayaç yoksa panel normal çalışır */ }
  }

  async function init() {
    sayacYukle();
    // 1. Instant 0ms render from build-time embedded data
    if (SEED && Array.isArray(SEED.listings) && SEED.listings.length) {
      syncBaselineFromState(JSON.parse(JSON.stringify(SEED.listings)), JSON.parse(JSON.stringify(SEED.meta || {})));
    }
    // Saklı çalışma kopyası varsa ağ beklenmeden hemen geri yüklenir (yayında depodaki güncel veriyle birleştirilir)
    if (await Promise.race([ckGeriYukle(), new Promise(r => setTimeout(r, 4000))])) return;
    // 2. Background refresh (reads direct from GitHub API if token configured so CDN lag never shows stale data)
    try {
      const cfg = loadGH();
      if (cfg.token && cfg.repo) {
        const headers = { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json' };
        const [r1, r2] = await Promise.all([
          fetch(`https://api.github.com/repos/${cfg.repo}/contents/data/ilanlar.json?ref=${encodeURIComponent(cfg.branch || 'main')}`, { headers, cache: 'no-store' }),
          fetch(`https://api.github.com/repos/${cfg.repo}/contents/data/medya-meta.json?ref=${encodeURIComponent(cfg.branch || 'main')}`, { headers, cache: 'no-store' })
        ]);
        if (r1.ok && r2.ok && changeCount === 0) {
          const [j1, j2] = await Promise.all([r1.json(), r2.json()]);
          syncBaselineFromState(JSON.parse(b64ToUtf8(j1.content)), JSON.parse(b64ToUtf8(j2.content)));
          return;
        }
      }
      const [r1, r2] = await Promise.all([
        fetch(`${BASE}data/ilanlar.json?t=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${BASE}data/medya-meta.json?t=${Date.now()}`, { cache: 'no-store' })
      ]);
      if (r1.ok && r2.ok && changeCount === 0) {
        syncBaselineFromState(await r1.json(), await r2.json());
      }
    } catch {
      if (!LISTINGS.length) showToast('Veri dosyası okunamadı.');
    }
  }

  /* ==================== FILTER PILL TABS, SORT & PORTFOLIO LIST ==================== */
  function renderFilterTabs() {
    const cnt = fn => LISTINGS.filter(fn).length;
    const missingPhCnt = cnt(o => isActiveStatus(o.durum) && (!o.fotograflar || o.fotograflar.length < 4));
    const tabs = [
      ['', 'Aktif Portföy', cnt(o => isActiveStatus(o.durum))],
      ['VITRIN', '★ Vitrin', cnt(o => o.oneCikan && isActiveStatus(o.durum))],
      ['MISSING_PH', '📷 Fotoğraf Eksiği', missingPhCnt],
      ['Satılık', 'Satılık', cnt(o => o.durum === 'Satılık')],
      ['Projeden', 'Projeden', cnt(o => o.durum === 'Projeden')],
      ['Kiralık', 'Kiralık', cnt(o => o.durum === 'Kiralık')],
      ['SOLD', 'Satıldı · Arşiv', cnt(o => isClosedStatus(o.durum))],
      ['Pasif', '⏸ Pasif', cnt(o => o.durum === 'Pasif')],
      ['Taslak', 'Taslak', cnt(o => o.durum === 'Taslak')],
      ['ALL', 'Tümü', LISTINGS.length]
    ];
    $('#admTabs').innerHTML = tabs.map(([key, label, c]) =>
      `<button type="button" role="tab" data-ftab="${esc(key)}" class="${activeFilterTab === key ? 'active' : ''}">${esc(label)} <b>${c}</b></button>`
    ).join('') + `<span class="adm-cnt" id="admCount"></span>`;
  }

  $('#admTabs').addEventListener('click', e => {
    const b = e.target.closest('button[data-ftab]');
    if (!b) return;
    activeFilterTab = b.dataset.ftab;
    renderFilterTabs();
    renderList();
  });

  $('#admSort').addEventListener('click', e => {
    const b = e.target.closest('button[data-sort]');
    if (!b) return;
    activeSort = b.dataset.sort;
    $$('#admSort button').forEach(x => x.classList.toggle('active', x === b));
    renderList();
  });

  /* ==================== SIRALAMA DÜZENLEME: sürükle-bırak, en üste al, öne çıkar ==================== */
  // Sitede ilanlar bu sırayla görünür (ilan listesi "Önerilen" sıralaması ve ana sayfa vitrini).
  const aktifSira = () => LISTINGS.filter(o => isActiveStatus(o.durum));
  function siraUygula(yeniAktif) {
    // Aktif ilanların LISTINGS içindeki yerleri korunur, yalnızca kendi aralarındaki sıra değişir
    const yerler = LISTINGS.map((o, i) => (isActiveStatus(o.durum) ? i : -1)).filter(i => i >= 0);
    yerler.forEach((yer, k) => { LISTINGS[yer] = yeniAktif[k]; });
    LISTINGS.forEach((x, i) => { x.sira = i + 1; });
    markDirty();
  }
  function enUsteAl(o) {
    const i = LISTINGS.indexOf(o);
    if (i > 0) { LISTINGS.splice(i, 1); LISTINGS.unshift(o); LISTINGS.forEach((x, k) => { x.sira = k + 1; }); }
  }
  function renderSiralama() {
    const liste = aktifSira();
    const vitrinSay = liste.filter(o => o.oneCikan).length;
    $('#admList').innerHTML = `<div class="sr-bilgi"><b>Sıralamayı düzenleyin.</b> İlanı soldaki <b>⋮⋮</b> tutamağından tutup sürükleyin ya da okları kullanın. Sitede ilanlar bu sırayla gösterilir. <b>★ Öne Çıkar</b> ilanı en üste taşır ve ana sayfa vitrinine ekler (vitrinde ilk 6 ilan görünür; şu an ${vitrinSay} ilan işaretli). Bitince "Yayına Al".</div>
      <div class="sr-liste" id="srListe">${liste.map((o, k) => {
        const u = resolveThumbUrl(o.kapak);
        return `<div class="sr-row" data-k="${k}">
          <button type="button" class="sr-tut" aria-label="${esc(o.baslik)}: sürükleyerek taşı">⋮⋮</button>
          <span class="sr-no">${k + 1}</span>
          ${u ? `<img src="${esc(u)}" alt="" loading="lazy">` : '<span class="sr-ph"></span>'}
          <div class="sr-b"><b>${esc(o.baslik)}</b><small>${Number(o.fiyat || 0).toLocaleString('tr-TR')} ${paraSembol(o.paraBirimi)} · ${esc(o.semt)}${o.firsat ? ' · ★ Fırsat' : ''}</small></div>
          <div class="sr-act">
            <button type="button" class="sr-yildiz${o.oneCikan ? ' on' : ''}" data-sr="yildiz" data-k="${k}" aria-pressed="${!!o.oneCikan}" title="${o.oneCikan ? 'Öne çıkarılanlardan kaldır' : 'Öne çıkar (en üste taşı, vitrine ekle)'}">★</button>
            <button type="button" data-sr="ust" data-k="${k}" title="En üste taşı" ${k === 0 ? 'disabled' : ''}>⇈</button>
            <button type="button" data-sr="yukari" data-k="${k}" title="Bir yukarı" aria-label="Bir yukarı" ${k === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" data-sr="asagi" data-k="${k}" title="Bir aşağı" aria-label="Bir aşağı" ${k === liste.length - 1 ? 'disabled' : ''}>↓</button>
          </div>
        </div>`;
      }).join('')}</div>`;
    const cntEl = $('#admCount'); if (cntEl) cntEl.textContent = `${liste.length} aktif ilan`;
  }
  $('#admList').addEventListener('click', e => {
    const b = e.target.closest('button[data-sr]'); if (!b) return;
    e.stopPropagation();
    const liste = aktifSira(); const k = +b.dataset.k; const o = liste[k]; if (!o) return;
    const y = scrollY;
    if (b.dataset.sr === 'yildiz') {
      o.oneCikan = !o.oneCikan;
      if (o.oneCikan) { enUsteAl(o); showToast('İlan öne çıkarıldı: listenin en üstüne taşındı ve vitrine eklendi.'); }
      markDirty();
    } else {
      const hedef = b.dataset.sr === 'ust' ? 0 : b.dataset.sr === 'yukari' ? k - 1 : k + 1;
      if (hedef < 0 || hedef >= liste.length) return;
      liste.splice(k, 1); liste.splice(hedef, 0, o);
      siraUygula(liste);
    }
    renderFilterTabs(); renderList(); scrollTo(0, y);
  }, true);
  // Sürükle-bırak (fare ve dokunmatik): tutamaktan tutulan satır, parmağın/imlecin geçtiği satırla yer değiştirir
  (function surukleBirak() {
    let satir = null, liste = null, sonY = 0, otoKaydir = 0;
    const bitir = () => {
      if (!satir) return;
      cancelAnimationFrame(otoKaydir);
      satir.classList.remove('surukleniyor');
      const eski = aktifSira();
      const yeni = [...liste.querySelectorAll('.sr-row')].map(r => eski[+r.dataset.k]);
      satir = null;
      if (yeni.some((o, i) => o !== eski[i])) { siraUygula(yeni); renderFilterTabs(); }
      const y = scrollY; renderList(); scrollTo(0, y);
    };
    const yerlestir = y => {
      const kardesler = [...liste.querySelectorAll('.sr-row:not(.surukleniyor)')];
      const sonraki = kardesler.find(r => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; });
      if (sonraki) { if (satir.nextElementSibling !== sonraki) liste.insertBefore(satir, sonraki); }
      else if (liste.lastElementChild !== satir) liste.appendChild(satir);
      liste.querySelectorAll('.sr-row').forEach((r, i) => { const n = r.querySelector('.sr-no'); if (n) n.textContent = i + 1; });
    };
    const kaydir = () => {
      const h = innerHeight, kenar = 80;
      if (sonY < kenar) scrollBy(0, -Math.ceil((kenar - sonY) / 6));
      else if (sonY > h - kenar) scrollBy(0, Math.ceil((sonY - (h - kenar)) / 6));
      if (satir) { yerlestir(sonY); otoKaydir = requestAnimationFrame(kaydir); }
    };
    $('#admList').addEventListener('pointerdown', e => {
      const t = e.target.closest('.sr-tut'); if (!t || e.button > 0) return;
      e.preventDefault();
      satir = t.closest('.sr-row'); liste = satir.parentElement; sonY = e.clientY;
      satir.classList.add('surukleniyor');
      try { t.setPointerCapture(e.pointerId); } catch { /* */ }
      otoKaydir = requestAnimationFrame(kaydir);
    });
    $('#admList').addEventListener('pointermove', e => { if (satir) { sonY = e.clientY; e.preventDefault(); yerlestir(sonY); } });
    $('#admList').addEventListener('pointerup', e => { if (satir) { sonY = e.clientY; yerlestir(sonY); } bitir(); });
    $('#admList').addEventListener('pointercancel', bitir);
    $('#admList').addEventListener('keydown', e => {
      // Klavye: tutamak odaktayken ↑ / ↓ ile taşı
      const t = e.target.closest('.sr-tut'); if (!t || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      const k = +t.closest('.sr-row').dataset.k; const l = aktifSira(); const h = e.key === 'ArrowUp' ? k - 1 : k + 1;
      if (h < 0 || h >= l.length) return;
      const o = l[k]; l.splice(k, 1); l.splice(h, 0, o); siraUygula(l); renderFilterTabs(); renderList();
      $(`#srListe .sr-row[data-k="${h}"] .sr-tut`)?.focus();
    });
  })();

  function renderList() {
    if (activeSort === 'manual') return renderSiralama();
    const q = normTR($('#admSearch').value || '').trim();
    const filtered = LISTINGS.map((o, idx) => ({ o, idx })).filter(({ o }) => {
      if (activeFilterTab === '') { if (!isActiveStatus(o.durum)) return false; }
      else if (activeFilterTab === 'VITRIN') { if (!o.oneCikan || !isActiveStatus(o.durum)) return false; }
      else if (activeFilterTab === 'MISSING_PH') { if (!isActiveStatus(o.durum) || (o.fotograflar && o.fotograflar.length >= 4)) return false; }
      else if (activeFilterTab === 'SOLD') { if (!isClosedStatus(o.durum)) return false; }
      else if (activeFilterTab !== 'ALL') { if (o.durum !== activeFilterTab) return false; }
      if (q) {
        const hay = normTR(`${o.baslik} ${o.semt} ${o.ilce} ${o.danisman} ${o.oda} ${o.tip} ${o.slug}`);
        if (!q.split(/\s+/).every(tok => hay.includes(tok))) return false;
      }
      return true;
    });

    if (activeSort === 'priceDesc') filtered.sort((a, b) => (b.o.fiyat || 0) - (a.o.fiyat || 0));
    else if (activeSort === 'priceAsc') filtered.sort((a, b) => (a.o.fiyat || 0) - (b.o.fiyat || 0));
    else if (activeSort === 'newest') filtered.sort((a, b) => String(b.o.tarih || '').localeCompare(String(a.o.tarih || '')));
    else if (activeSort === 'oldest') filtered.sort((a, b) => String(a.o.tarih || '9999').localeCompare(String(b.o.tarih || '9999')));

    const cntEl = $('#admCount');
    if (cntEl) cntEl.textContent = `${filtered.length} ilan gösteriliyor`;

    if (!filtered.length) {
      $('#admList').innerHTML = `<div style="grid-column:1/-1;background:#fff;border:1px solid var(--line);border-radius:14px;padding:36px;text-align:center;color:var(--grey)">Bu filtreyle eşleşen ilan bulunamadı.</div>`;
      return;
    }

    $('#admList').innerHTML = filtered.map(({ o, idx }) => {
      const u = resolveThumbUrl(o.kapak);
      const stCls = o.durum === 'Kiralık' ? 'kir' : isClosedStatus(o.durum) ? 'sold' : '';
      const active = isActiveStatus(o.durum);
      const soldBtnLabel = o.durum === 'Kiralık' ? '✓ Kiralandı Yap' : '✓ Satıldı Yap';
      const liveHref = o.slug && o.durum !== 'Taslak' && o.durum !== 'Pasif' ? `${BASE}ilan/${encodeURIComponent(o.slug)}/` : '';
      const pasif = o.durum === 'Pasif';
      const omurNotu = pasif
        ? `<p class="item-not uyari">⏸ Pasif · ${kalanGun(o.pasifTarihi, PASIF_GUN)} gün sonra otomatik silinecek</p>`
        : isClosedStatus(o.durum) ? `<p class="item-not">Arşivde · ${tarihTR(o.kapanisTarihi, ARSIV_GUN)} tarihinde kaldırılacak</p>` : '';
      return `<article class="item${pasif ? ' is-pasif' : ''}" data-idx="${idx}">
        <div class="item-main" data-open="${idx}">
          <div class="item-ph">
            ${u ? `<img src="${esc(u)}" loading="lazy" alt="">` : '<span class="empty-ph">Fotoğraf yok</span>'}
            <span class="st-pill ${stCls}${pasif ? ' pasif' : ''}">${esc(o.durum)}</span>
            ${o.oneCikan && active ? '<span class="st-pill vit">★ Vitrin</span>' : ''}
            ${o.firsat && active ? `<span class="st-pill vit" style="background:#FFC83D;color:#1D1F23${o.oneCikan ? ';top:42px' : ''}">★ Fırsat</span>` : ''}
            ${liveHref ? `<a class="live-lnk" href="${esc(liveHref)}" target="_blank" rel="noopener" data-live title="Sitedeki sayfasını aç">Sayfa ↗</a>` : ''}
            <span class="ph-cnt">${o.fotograflar ? o.fotograflar.length : 0} foto</span>
          </div>
          <div class="item-b">
            <div class="item-pr-row">
              <p class="item-pr">${Number(o.fiyat || 0).toLocaleString('tr-TR')} ${paraSembol(o.paraBirimi)}</p>
            </div>
            <h3 class="item-t">${esc(o.baslik)}</h3>
            <p class="item-m">${esc(o.semt)}${o.oda ? ' · ' + esc(o.oda) : ''}${o.netM2 ? ' · ' + o.netM2 + ' m²' : ''} · ${esc(o.danisman)}</p>
            ${o.tarih ? `<p class="item-tarih">İlan tarihi: ${tarihTR(o.tarih, 0)}</p>` : ''}
            ${sayacSatiri(o)}
            ${omurNotu}
          </div>
        </div>
        <div class="item-acts">
          <button type="button" data-qact="edit" data-idx="${idx}">Düzenle</button>
          ${active
            ? `<button type="button" class="qa-sold" data-qact="sold" data-idx="${idx}">${soldBtnLabel}</button>`
            : `<button type="button" class="qa-reopen" data-qact="reopen" data-idx="${idx}">↺ ${pasif ? 'Aktife Al' : 'Yayına Al'}</button>`}
          ${active ? `<button type="button" class="qa-pasif" data-qact="pasif" data-idx="${idx}" title="İlanı geçici olarak siteden kaldır">⏸ Pasife Al</button>` : ''}
          <button type="button" class="qa-pdf" data-qact="pdf" data-idx="${idx}" title="PDF broşürü indir veya WhatsApp / e-posta ile gönder">📤 Paylaş</button>
          <button type="button" class="qa-del" data-qact="del" data-idx="${idx}" aria-label="İlanı sil">Sil</button>
        </div>
      </article>`;
    }).join('');
  }

  $('#admSearch').addEventListener('input', renderList);
  $('#admList').addEventListener('click', e => {
    if (e.target.closest('[data-live]')) {
      e.stopPropagation();
      return;
    }
    const qbtn = e.target.closest('button[data-qact]');
    if (qbtn) {
      e.stopPropagation();
      const idx = +qbtn.dataset.idx;
      const act = qbtn.dataset.qact;
      if (act === 'edit') return openEditor(idx);
      if (act === 'sold') return quickMarkSold(idx);
      if (act === 'reopen') return quickReopen(idx);
      if (act === 'pasif') return quickPasif(idx);
      if (act === 'pdf') return paylasAc(LISTINGS[idx]);
      if (act === 'del') return confirmDeleteListing(idx);
      return;
    }
    const main = e.target.closest('[data-open]');
    if (main) openEditor(+main.dataset.open);
  });

  // Drag-and-Drop external image files directly onto any Listing Card on Dashboard!
  $('#admList').addEventListener('dragover', e => {
    if (!e.dataTransfer || !e.dataTransfer.types.includes('Files')) return;
    const card = e.target.closest('.item[data-idx]');
    if (!card) return;
    e.preventDefault();
    card.classList.add('drop-active');
  });
  $('#admList').addEventListener('dragleave', e => {
    const card = e.target.closest('.item[data-idx]');
    if (card && !card.contains(e.relatedTarget)) card.classList.remove('drop-active');
  });
  $('#admList').addEventListener('drop', async e => {
    const card = e.target.closest('.item[data-idx]');
    if (!card) return;
    card.classList.remove('drop-active');
    const files = [...(e.dataTransfer?.files || [])].filter(f => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    const idx = +card.dataset.idx;
    const o = LISTINGS[idx];
    if (!o) return;
    const room = MAX_FOTO - (o.fotograflar || []).length;
    if (room <= 0) { showToast(`Bu ilanda zaten ${MAX_FOTO} fotoğraf var.`); return; }
    if (files.length > room) files.splice(room);
    showToast(`"${o.baslik}" için ${files.length} fotoğraf HD işleniyor...`);
    const added = await processAndStoreFiles(files);
    if (added.length) {
      o.fotograflar = [...(o.fotograflar || []), ...added];
      if (!o.kapak) o.kapak = o.fotograflar[0];
      markDirty();
      renderFilterTabs();
      renderList();
      showToast(`✓ ${added.length} HD fotoğraf "${o.baslik}" ilanına eklendi!`);
    }
  });

  function resolveFullImgUrl(rel) {
    if (!rel) return '';
    if (pendingBlobs.has(rel)) return pendingBlobs.get(rel).dataUrl;
    return mu(rel);
  }

  function triggerListingBrochure(o, btnEl) {
    if (!o || !window.MaxwellBrochure) {
      showToast('PDF modülü yüklenemedi.');
      return;
    }
    const siteMeta = (SEED && SEED.siteMeta) || {};
    const ag = (siteMeta.danismanlar || []).find(d => d.ad === o.danisman) || null;
    const itemPayload = {
      ...o,
      danismanUnvan: ag ? ag.unvan : 'Gayrimenkul Danışmanı',
      danismanTel: o.danismanTel || siteMeta.telefon || '05335673720',
      danismanGorsel: ag && ag.gorsel ? BASE + ag.gorsel : '',
      photoUrls: (o.fotograflar || []).map(resolveFullImgUrl)
    };
    const opts = {
      base: BASE,
      logoUrl: `${BASE}maxwell-logo.svg`,
      yetkiBelgeNo: siteMeta.yetkiBelgeNo || '3410330',
      telefon: siteMeta.telefon || '05335673720',
      adres: siteMeta.adres || 'Ressam Vecihi Bereketoğlu Sok. Fardan Apt. No:7 Caddebostan, Kadıköy / İstanbul'
    };
    window.MaxwellBrochure.downloadBrochure(itemPayload, opts, btnEl)
      .then(res => showToast(`✓ Kurumsal PDF broşür indirildi (${res.fileName})`))
      .catch(err => showToast('PDF oluşturulamadı: ' + err.message));
  }

  /* ==================== BROŞÜR PAYLAŞMA: WhatsApp, e-posta, PDF indir, link ====================
     Telefonda PDF broşür doğrudan mesaja eklenir (paylaşım menüsünden WhatsApp / Posta seçilir).
     Bilgisayarda WhatsApp Web / e-posta ilan bilgisi ve linkiyle açılır, PDF aynı anda indirilir. */
  // Instagram Reels linkini tek biçime getirir; geçersizse boş döner
  function reelsLinki(v) {
    const m = String(v || '').trim().match(/^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/(?:[A-Za-z0-9._]+\/)?(?:reel|reels|p)\/([A-Za-z0-9_-]{5,})/i);
    return m ? `https://www.instagram.com/reel/${m[1]}/` : '';
  }
  document.addEventListener('input', e => {
    if (e.target.id !== 'edReels') return;
    const v = e.target.value.trim(), n = $('#edReelsNot');
    if (!n) return;
    if (!v) { n.style.color = '#667'; n.textContent = 'Link eklenirse ilan sayfasının galerisinde video kartı çıkar; ziyaretçi oynat\'a basınca Reels Instagram\'da açılır.'; return; }
    const ok = reelsLinki(v);
    n.style.color = ok ? '#1a7f37' : '#c0392b';
    n.textContent = ok ? '✓ Reels linki geçerli.' : 'Bu bir Instagram Reels linki değil. Reels\'te Paylaş → Bağlantıyı kopyala ile alın.';
  });
  function brosurUret(o) {
    if (!window.MaxwellBrochure?.generateBrochurePdf) return Promise.reject(new Error('PDF modülü yüklenemedi'));
    const siteMeta = (SEED && SEED.siteMeta) || {};
    const ag = (siteMeta.danismanlar || []).find(d => d.ad === o.danisman) || null;
    return window.MaxwellBrochure.generateBrochurePdf({
      ...o,
      danismanUnvan: ag ? ag.unvan : 'Gayrimenkul Danışmanı',
      danismanTel: o.danismanTel || siteMeta.telefon || '05335673720',
      danismanGorsel: ag && ag.gorsel ? BASE + ag.gorsel : '',
      photoUrls: (o.fotograflar || []).map(resolveFullImgUrl)
    }, {
      base: BASE, logoUrl: `${BASE}maxwell-logo.svg`, yetkiBelgeNo: siteMeta.yetkiBelgeNo || '3410330',
      telefon: siteMeta.telefon || '05335673720',
      adres: siteMeta.adres || 'Ressam Vecihi Bereketoğlu Sok. Fardan Apt. No:7 Caddebostan, Kadıköy / İstanbul'
    });
  }
  // Dosyalı paylaşım yalnızca dokunmatik cihazlarda (telefon / tablet); bilgisayarda WhatsApp Web ve e-posta programı açılır
  const dosyaPaylasilir = (() => { try { return matchMedia('(pointer: coarse)').matches && !!(navigator.canShare && navigator.canShare({ files: [new File(['x'], 'a.pdf', { type: 'application/pdf' })] })); } catch { return false; } })();
  const PY = { o: null, pdf: null, hazir: null };
  function ilanLinki(o) {
    const yayinda = o.slug && isActiveStatus(o.durum) && INITIAL_SNAPSHOT && JSON.parse(INITIAL_SNAPSHOT.listings).some(x => x.slug === o.slug && isActiveStatus(x.durum));
    return yayinda ? `${location.origin}${BASE}ilan/${encodeURIComponent(o.slug)}/` : '';
  }
  function paylasMetni(o) {
    const fiyat = o.fiyat ? `${Number(o.fiyat).toLocaleString('tr-TR')} ${paraSembol(o.paraBirimi)}${o.durum === 'Kiralık' ? ' / ay' : ''}` : 'Fiyat için arayınız';
    const ozet = [o.oda, o.netM2 ? `${o.netM2} m² net` : '', o.tip].filter(Boolean).join(' · ');
    const link = ilanLinki(o);
    const tel = String(o.danismanTel || '').replace(/\D/g, '').replace(/^0/, '90');
    const telG = tel.length === 12 ? `+${tel.slice(0, 2)} ${tel.slice(2, 5)} ${tel.slice(5, 8)} ${tel.slice(8, 10)} ${tel.slice(10)}` : (o.danismanTel || '');
    return [o.baslik, `${fiyat} · ${o.semt}, ${o.ilce}`, ozet, link ? `İlan sayfası: ${link}` : '', '', `Maxwell Emlak · ${o.danisman}${telG ? ' · ' + telG : ''}`].filter((x, i) => x || i === 4).join('\n');
  }
  function pdfIndir() {
    if (!PY.pdf) return false;
    const url = URL.createObjectURL(PY.pdf.blob);
    const a = document.createElement('a'); a.href = url; a.download = PY.pdf.fileName; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
    return true;
  }
  function paylasAc(o) {
    if (!o) return;
    PY.o = o; PY.pdf = null;
    $('#pyIlan').textContent = o.baslik || 'İlan';
    const d = $('#pyDurum'); d.className = 'py-durum'; d.textContent = 'PDF broşür hazırlanıyor…';
    $$('#paylasModal [data-py]').forEach(b => { b.disabled = b.dataset.py !== 'link'; });
    $('#paylasModal [data-py="link"]').disabled = !ilanLinki(o);
    $('#pyNot').textContent = dosyaPaylasilir
      ? 'WhatsApp veya e-postaya bastığınızda PDF broşür mesaja eklenmiş olarak paylaşım menüsü açılır; listeden WhatsApp ya da Posta uygulamasını seçin.'
      : 'Bilgisayarda WhatsApp Web veya e-posta programınız ilan bilgisi ve linkiyle açılır; PDF broşür aynı anda indirilir, mesaja ekleyebilirsiniz.';
    if (!ilanLinki(o)) $('#pyNot').textContent += ' Bu ilan henüz yayında olmadığı için mesajda site linki yer almaz.';
    $('#paylasModal').classList.add('open'); pushModalHistory('paylas'); syncBodyLock();
    const benim = o;
    PY.hazir = brosurUret(o).then(r => {
      if (PY.o !== benim) return;
      PY.pdf = r;
      d.className = 'py-durum ok'; d.textContent = `✓ PDF broşür hazır (${Math.max(1, Math.round(r.blob.size / 1024)).toLocaleString('tr-TR')} KB)`;
      $$('#paylasModal [data-py]').forEach(b => { if (b.dataset.py !== 'link') b.disabled = false; });
    }).catch(err => {
      d.textContent = 'PDF oluşturulamadı: ' + err.message + ' — mesaj yine de ilan bilgisiyle gönderilebilir.';
      $$('#paylasModal [data-py="wa"], #paylasModal [data-py="mail"]').forEach(b => { b.disabled = false; });
    });
  }
  function paylasKapat() { $('#paylasModal').classList.remove('open'); syncBodyLock(); }
  $('#pyKapat')?.addEventListener('click', paylasKapat);
  $('#paylasModal')?.addEventListener('click', async e => {
    if (e.target === $('#paylasModal')) return paylasKapat();
    const b = e.target.closest('[data-py]'); if (!b || b.disabled || !PY.o) return;
    const o = PY.o, metin = paylasMetni(o), konu = `${o.baslik} | Maxwell Emlak`;
    const eylem = b.dataset.py;
    if (eylem === 'indir') { if (pdfIndir()) showToast(`✓ PDF broşür indirildi (${PY.pdf.fileName})`); return; }
    if (eylem === 'yazdir') {
      if (!PY.pdf) return;
      const url = URL.createObjectURL(PY.pdf.blob);
      if (matchMedia('(pointer: coarse)').matches) { window.open(url, '_blank'); showToast('Broşür açıldı; paylaş menüsünden Yazdır\'ı seçin.'); return; }
      const fr = document.createElement('iframe');
      fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
      fr.src = url; document.body.appendChild(fr);
      fr.onload = () => {
        try { fr.contentWindow.focus(); fr.contentWindow.print(); }
        catch { window.open(url, '_blank'); }
        setTimeout(() => { fr.remove(); URL.revokeObjectURL(url); }, 60000);
      };
      showToast('Yazdırma penceresi açılıyor…');
      return;
    }
    if (eylem === 'link') {
      try { await navigator.clipboard.writeText(ilanLinki(o)); showToast('✓ İlan linki kopyalandı.'); } catch { showToast(ilanLinki(o)); }
      return;
    }
    // Telefon: PDF ekli olarak sistem paylaşım menüsü (WhatsApp / Posta seçilir)
    if (dosyaPaylasilir && PY.pdf) {
      try {
        await navigator.share({ files: [new File([PY.pdf.blob], PY.pdf.fileName, { type: 'application/pdf' })], title: konu, text: metin });
        return;
      } catch (err) { if (err && err.name === 'AbortError') return; }
    }
    // Bilgisayar (veya dosya paylaşımı desteklenmiyorsa): bağlantı + PDF indirme
    if (eylem === 'wa') {
      window.open(`https://wa.me/?text=${encodeURIComponent(metin)}`, '_blank', 'noopener');
      if (pdfIndir()) showToast('WhatsApp açıldı; PDF broşür indirildi, mesaja ekleyebilirsiniz.');
    } else {
      location.href = `mailto:?subject=${encodeURIComponent(konu)}&body=${encodeURIComponent(metin + '\n\nPDF broşür ektedir.')}`;
      if (pdfIndir()) showToast('E-posta açıldı; PDF broşür indirildi, e-postaya ekleyin.');
    }
  });

  /* ==================== LIFECYCLE ACTIONS (SOLD ARCHIVE & DELETE) ==================== */
  function trimSoldGallery(listing) {
    const photos = listing.fotograflar || [];
    const cover = listing.kapak || photos[0] || '';
    const trimmedCount = Math.max(0, photos.length - (cover ? 1 : 0));
    listing.kapak = cover;
    listing.fotograflar = cover ? [cover] : [];
    listing.oneCikan = false;
    return trimmedCount;
  }

  function quickMarkSold(idx) {
    const o = LISTINGS[idx];
    if (!o) return;
    const targetStatus = o.durum === 'Kiralık' ? 'Kiralandı' : 'Satıldı';
    askConfirm(
      `İlanı "${targetStatus}" Yap`,
      `"${o.baslik}" — ${DURUM_NOTU[targetStatus]}`,
      `Evet, ${targetStatus} Yap`,
      () => {
        o.durum = targetStatus;
        o.kapanisTarihi = bugunISO();
        delete o.firsat; delete o.pasifTarihi; delete o.oncekiDurum;
        const trimmed = trimSoldGallery(o);
        markDirty();
        renderFilterTabs();
        renderList();
        showToast(`"${o.baslik}" ${targetStatus} arşivine alındı${trimmed > 0 ? ` (${trimmed} ek galeri fotoğrafı temizlenecek)` : ''}. "Yayına Al" ile siteye uygulayın.`);
      }
    );
  }

  function quickPasif(idx) {
    const o = LISTINGS[idx];
    if (!o || !isActiveStatus(o.durum)) return;
    askConfirm(
      'İlanı Pasife Al',
      `"${o.baslik}" — ${DURUM_NOTU.Pasif} (Silinme tarihi: ${tarihTR(bugunISO(), PASIF_GUN)})`,
      'Evet, Pasife Al',
      () => {
        o.oncekiDurum = o.durum;
        o.durum = 'Pasif';
        o.pasifTarihi = bugunISO();
        o.oneCikan = false;
        delete o.firsat;
        markDirty();
        renderFilterTabs();
        renderList();
        showToast(`"${o.baslik}" pasife alındı. "Yayına Al" ile siteden kaldırılır; ${PASIF_GUN} gün içinde geri alabilirsiniz.`);
      }
    );
  }

  function quickReopen(idx) {
    const o = LISTINGS[idx];
    if (!o) return;
    o.durum = o.durum === 'Pasif' ? (isActiveStatus(o.oncekiDurum) ? o.oncekiDurum : 'Satılık') : o.durum === 'Kiralandı' ? 'Kiralık' : 'Satılık';
    delete o.pasifTarihi; delete o.oncekiDurum; delete o.kapanisTarihi;
    markDirty();
    renderFilterTabs();
    renderList();
    showToast(`"${o.baslik}" tekrar aktif portföye alındı. "Yayına Al" ile sitede görünür.`);
  }

  function confirmDeleteListing(idx, fromModal) {
    const o = LISTINGS[idx];
    if (!o) return;
    const fCnt = o.fotograflar ? o.fotograflar.length : 0;
    askConfirm(
      'İlanı Kalıcı Olarak Sil',
      `"${o.baslik}" ilanı, sayfası ve ${fCnt} fotoğrafı yayına aldığınızda sunucudan tamamen silinir; bu işlem geri alınamaz. Yanlış girilmiş ilanlar içindir. İlanı yalnızca geçici olarak kaldırmak istiyorsanız "Pasife Al"ı kullanın (${PASIF_GUN} gün içinde geri getirilebilir).`,
      'Kalıcı Olarak Sil',
      () => {
        LISTINGS.splice(idx, 1);
        LISTINGS.forEach((x, i) => { x.sira = i + 1; });
        if (fromModal) closeEditor();
        markDirty();
        renderFilterTabs();
        renderList();
        showToast('İlan silindi. Canlı siteden kaldırmak için "Yayına Al" butonuna basın.');
      }
    );
  }

  /* ==================== STUDIO-GRADE MULTI-STEP HD PHOTO ENGINE ==================== */
  $('#qualPills').addEventListener('click', e => {
    const b = e.target.closest('button[data-qmode]');
    if (!b) return;
    uploadQualityMode = b.dataset.qmode;
    $$('#qualPills button').forEach(x => x.classList.toggle('active', x === b));
  });

  async function loadImageSource(file) {
    if (window.createImageBitmap) {
      try {
        const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
        return { src: bmp, w: bmp.width, h: bmp.height, cleanup: () => bmp.close && bmp.close() };
      } catch {
        const bmp = await createImageBitmap(file);
        return { src: bmp, w: bmp.width, h: bmp.height, cleanup: () => bmp.close && bmp.close() };
      }
    }
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => resolve({ src: img, w: img.naturalWidth, h: img.naturalHeight, cleanup: () => URL.revokeObjectURL(url) });
      img.onerror = err => { URL.revokeObjectURL(url); reject(err); };
      img.src = url;
    });
  }

  // Progressive half-step downscaling prevents aliasing/blur when shrinking 12MP–48MP iPhone photos
  function drawSteppedHighQuality(source, srcW, srcH, targetW, targetH) {
    let curSource = source;
    let curW = srcW;
    let curH = srcH;

    while (curW * 0.5 > targetW && curH * 0.5 > targetH) {
      const nextW = Math.max(targetW, Math.round(curW * 0.5));
      const nextH = Math.max(targetH, Math.round(curH * 0.5));
      const stepCanvas = document.createElement('canvas');
      stepCanvas.width = nextW;
      stepCanvas.height = nextH;
      const sctx = stepCanvas.getContext('2d');
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(curSource, 0, 0, nextW, nextH);
      curSource = stepCanvas;
      curW = nextW;
      curH = nextH;
    }

    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = targetW;
    finalCanvas.height = targetH;
    const fctx = finalCanvas.getContext('2d');
    fctx.imageSmoothingEnabled = true;
    fctx.imageSmoothingQuality = 'high';
    fctx.drawImage(curSource, 0, 0, targetW, targetH);
    return finalCanvas;
  }

  async function compressImageStudio(file, maxDim, quality) {
    const loaded = await loadImageSource(file);
    try {
      const scale = Math.min(1, maxDim / Math.max(loaded.w, loaded.h));
      const w = Math.max(1, Math.round(loaded.w * scale));
      const h = Math.max(1, Math.round(loaded.h * scale));
      const canvas = drawSteppedHighQuality(loaded.src, loaded.w, loaded.h, w, h);

      let dataUrl = canvas.toDataURL('image/webp', quality);
      let ext = 'webp';
      if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = canvas.toDataURL('image/jpeg', quality);
        ext = 'jpg';
      }
      const base64 = dataUrl.split(',')[1];
      const bytes = Math.round((base64.length * 3) / 4);
      return { w, h, ext, dataUrl, base64, bytes };
    } finally {
      loaded.cleanup();
    }
  }

  async function processAndStoreFiles(files, onStep) {
    // 1600 px ekranda tam boy galeri için yeterli; 1920 px / 0.88 kalite fotoğraf başına ~0,7 MB tutuyordu
    const fullDim = uploadQualityMode === 'hd' ? 1600 : 1280;
    const fullQ = uploadQualityMode === 'hd' ? 0.82 : 0.78;
    const outPaths = [];
    let totalBytes = 0;

    for (let i = 0; i < files.length; i++) {
      if (onStep) onStep(i + 1, files.length);
      try {
        const id = `${Date.now()}_${Math.floor(100 + Math.random() * 899)}`;
        const full = await compressImageStudio(files[i], fullDim, fullQ);
        const sm = await compressImageStudio(files[i], 720, 0.76);
        const fullRel = `medya/ilanlar/${id}.${full.ext}`;
        const smRel = `medya/ilanlar/${id}-sm.${sm.ext}`;
        pendingBlobs.set(fullRel, { base64: full.base64, dataUrl: full.dataUrl, bytes: full.bytes });
        pendingBlobs.set(smRel, { base64: sm.base64, dataUrl: sm.dataUrl, bytes: sm.bytes });
        MEDIA_META[fullRel] = { w: full.w, h: full.h, sm: smRel, smW: sm.w, smH: sm.h };
        outPaths.push(fullRel);
        totalBytes += full.bytes + sm.bytes;
      } catch (err) {
        showToast('Fotoğraf işlenemedi: ' + err.message);
      }
    }
    outPaths.totalBytes = totalBytes;
    return outPaths;
  }

  async function appendFilesToDraft(files) {
    let imgFiles = [...files].filter(f => !f.type || f.type.startsWith('image/'));
    if (!imgFiles.length) return;
    const room = MAX_FOTO - draftPhotos.length;
    if (room <= 0) { showToast(`Bir ilana en fazla ${MAX_FOTO} fotoğraf eklenebilir. Yenisini eklemek için önce birini silin.`); return; }
    if (imgFiles.length > room) {
      showToast(`En fazla ${MAX_FOTO} fotoğraf: seçilenlerin ilk ${room} tanesi eklendi.`);
      imgFiles = imgFiles.slice(0, room);
    }
    const added = await processAndStoreFiles(imgFiles, (cur, tot) => {
      $('#edPhStatus').textContent = `${cur} / ${tot} fotoğraf HD işleniyor...`;
    });
    if (added.length) {
      draftPhotos.push(...added);
      const kb = Math.round((added.totalBytes || 0) / 1024);
      $('#edPhStatus').textContent = `✓ ${added.length} HD fotoğraf hazır (${kb} KB)`;
      renderDraftPhotos();
      updateSeoPreview();
    }
  }

  async function replaceSingleDraftPhoto(slotIdx, file) {
    if (slotIdx < 0 || slotIdx >= draftPhotos.length || !file) return;
    $('#edPhStatus').textContent = `${slotIdx + 1}. fotoğraf yenisiyle değiştiriliyor...`;
    const added = await processAndStoreFiles([file]);
    if (added.length) {
      draftPhotos[slotIdx] = added[0];
      const kb = Math.round((added.totalBytes || 0) / 1024);
      $('#edPhStatus').textContent = `✓ ${slotIdx + 1}. fotoğraf HD yenilendi (${kb} KB)`;
      renderDraftPhotos();
      updateSeoPreview();
      showToast('Fotoğraf bulunduğu sırada birebir yenisiyle değiştirildi.');
    }
  }

  $('#edFileInput').addEventListener('change', async e => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    await appendFilesToDraft(files);
  });

  $('#edReplaceInput').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    const idx = replacingPhotoIdx;
    replacingPhotoIdx = -1;
    if (f && idx >= 0) await replaceSingleDraftPhoto(idx, f);
  });

  // Drag-and-Drop files onto #uploadZone inside Editor Modal
  const upZone = $('#uploadZone');
  if (upZone) {
    upZone.addEventListener('dragover', e => { e.preventDefault(); upZone.classList.add('drop-active'); });
    upZone.addEventListener('dragleave', e => { if (!upZone.contains(e.relatedTarget)) upZone.classList.remove('drop-active'); });
    upZone.addEventListener('drop', async e => {
      e.preventDefault();
      upZone.classList.remove('drop-active');
      if (e.dataTransfer?.files?.length) await appendFilesToDraft(e.dataTransfer.files);
    });
  }

  function renderDraftPhotos() {
    if (!ckGeriYukleniyor) ckPlanla();
    const box = $('#edPhotos');
    if (!draftPhotos.length) {
      box.innerHTML = '<div style="grid-column:1/-1;padding:18px;text-align:center;color:var(--grey);font-size:13px">Henüz fotoğraf yok. Yukarıdaki alana sürükleyerek veya dokunarak telefon/bilgisayardan fotoğraf ekleyebilirsiniz.</div>';
      return;
    }
    box.innerHTML = draftPhotos.map((rel, i) => {
      const u = resolveThumbUrl(rel);
      const m = MEDIA_META[rel];
      const dimBadge = m && m.w ? `${m.w}p` : '';
      return `<div class="pcard ${i === 0 ? 'is-cover' : ''}" draggable="true" data-pidx="${i}">
        <div class="pcard-img" data-zoom="${esc(rel)}" title="Tam ekran incelemek için dokunun (veya yeni fotoğrafı üstüne sürükleyin)">
          <img src="${esc(u)}" alt="">
          ${i === 0 ? '<span class="cov-tag">KAPAK FOTOĞRAFI</span>' : ''}
          ${dimBadge ? `<span class="dim-tag">${esc(dimBadge)}</span>` : ''}
        </div>
        <div class="pcard-acts">
          ${i > 0 ? `<button type="button" class="mk-cov" data-act="cover" data-i="${i}">★ Kapak Yap</button>` : ''}
          <button type="button" class="rep" data-act="replace" data-i="${i}" title="Bu fotoğrafı yenisiyle değiştir">Değiştir ↻</button>
          ${i > 0 ? `<button type="button" data-act="left" data-i="${i}" aria-label="Öne taşı">←</button>` : ''}
          ${i < draftPhotos.length - 1 ? `<button type="button" data-act="right" data-i="${i}" aria-label="Sona taşı">→</button>` : ''}
          <button type="button" class="del" data-act="del" data-i="${i}">Sil</button>
        </div>
      </div>`;
    }).join('');
  }

  $('#edPhotos').addEventListener('click', e => {
    const z = e.target.closest('[data-zoom]');
    if (z && !e.target.closest('button')) {
      openZoom(z.dataset.zoom);
      return;
    }
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    const i = +b.dataset.i;
    if (act === 'cover') {
      const [picked] = draftPhotos.splice(i, 1);
      draftPhotos.unshift(picked);
    } else if (act === 'replace') {
      replacingPhotoIdx = i;
      $('#edReplaceInput').click();
      return;
    } else if (act === 'left' && i > 0) {
      [draftPhotos[i - 1], draftPhotos[i]] = [draftPhotos[i], draftPhotos[i - 1]];
    } else if (act === 'right' && i < draftPhotos.length - 1) {
      [draftPhotos[i + 1], draftPhotos[i]] = [draftPhotos[i], draftPhotos[i + 1]];
    } else if (act === 'del') {
      draftPhotos.splice(i, 1);
    }
    renderDraftPhotos();
    updateSeoPreview();
  });

  // Desktop Drag & Drop Photo Reordering + External File Drop onto Specific Photo Card (In-Place Replace!)
  $('#edPhotos').addEventListener('dragstart', e => {
    const card = e.target.closest('.pcard[data-pidx]');
    if (!card) return;
    dragSrcIdx = +card.dataset.pidx;
    card.classList.add('dragging');
  });
  $('#edPhotos').addEventListener('dragend', e => {
    e.target.closest('.pcard')?.classList.remove('dragging');
    dragSrcIdx = -1;
  });
  $('#edPhotos').addEventListener('dragover', e => {
    const card = e.target.closest('.pcard[data-pidx]');
    if (dragSrcIdx >= 0 || (e.dataTransfer && e.dataTransfer.types.includes('Files'))) {
      e.preventDefault();
      if (card && dragSrcIdx < 0) card.classList.add('drop-active');
    }
  });
  $('#edPhotos').addEventListener('dragleave', e => {
    const card = e.target.closest('.pcard[data-pidx]');
    if (card && !card.contains(e.relatedTarget)) card.classList.remove('drop-active');
  });
  $('#edPhotos').addEventListener('drop', async e => {
    e.preventDefault();
    const target = e.target.closest('.pcard[data-pidx]');
    if (target) target.classList.remove('drop-active');

    // External image file dropped onto a specific photo card -> replace in-place!
    if (dragSrcIdx < 0 && e.dataTransfer?.files?.length) {
      const files = [...e.dataTransfer.files].filter(f => f.type.startsWith('image/'));
      if (!files.length) return;
      if (target && files.length === 1) {
        await replaceSingleDraftPhoto(+target.dataset.pidx, files[0]);
      } else {
        await appendFilesToDraft(files);
      }
      return;
    }

    if (!target || dragSrcIdx < 0) return;
    const toIdx = +target.dataset.pidx;
    if (toIdx !== dragSrcIdx) {
      const [moved] = draftPhotos.splice(dragSrcIdx, 1);
      draftPhotos.splice(toIdx, 0, moved);
      renderDraftPhotos();
      updateSeoPreview();
    }
    dragSrcIdx = -1;
  });

  /* ==================== SEGMENTED EDITOR TABS, PRICE HELPER & SEO PREVIEW ==================== */
  function switchEditorTab(tabKey) {
    $$('#edTabs button').forEach(b => b.classList.toggle('active', b.dataset.etab === tabKey));
    $$('#edBodyScroll .ed-pane').forEach(p => p.classList.toggle('active', p.dataset.epane === tabKey));
    $('#edBodyScroll').scrollTop = 0;
    if (tabKey === 'seo') updateSeoPreview();
    if (tabKey === 'basic') haritaHazirla();
  }
  $('#edTabs').addEventListener('click', e => {
    const b = e.target.closest('button[data-etab]');
    if (b) switchEditorTab(b.dataset.etab);
  });

  function formatPriceHelper() {
    const v = rakam('#edFiyat');
    const el = $('#edPriceLive');
    if (!el) return;
    if (!v) { el.textContent = ''; return; }
    const cur = $('#edParaBirimi')?.value || 'TRY';
    const fmt = v.toLocaleString('tr-TR') + ' ' + paraSembol(cur);
    const ad = PARA_AD[cur] || 'TL';
    let human = '';
    if (v >= 1_000_000) human = ` (${(v / 1_000_000).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} Milyon ${ad})`;
    else if (v >= 1_000) human = ` (${Math.round(v / 1_000)} Bin ${ad})`;
    el.textContent = fmt + human;
  }
  $('#edFiyat').addEventListener('input', () => { formatPriceHelper(); updateSeoPreview(); });
  $('#edParaBirimi')?.addEventListener('change', () => { formatPriceHelper(); updateSeoPreview(); });
  $('#edKonum')?.addEventListener('input', () => konumYardim());

  function updateSeoPreview() {
    const baslik = ($('#edBaslik').value || '').trim() || 'İlan Başlığı';
    const semt = ($('#edSemt').value || '').trim() || 'Caddebostan';
    const ilce = ($('#edIlce').value || '').trim() || 'Kadıköy';
    const fiyatVal = rakam('#edFiyat') || 0;
    const priceStr = fiyatVal ? fiyatVal.toLocaleString('tr-TR') + ' ' + paraSembol($('#edParaBirimi')?.value) : 'Fiyat sorunuz';
    const slug = slugify($('#edSlug').value || baslik) || 'yeni-ilan';
    const aciklamaClean = ($('#edAciklama').value || '').replace(/\s+/g, ' ').trim();

    const seoTitle = ($('#edSeoTitle').value || '').trim() || `${baslik} | ${priceStr} | Maxwell Emlak`;
    const seoDesc = ($('#edSeoDesc').value || '').trim() || `${semt}, ${ilce} — ${priceStr}. ${aciklamaClean.slice(0, 135)}${aciklamaClean.length > 135 ? '…' : ''}`;

    $('#prevGUrl').textContent = `maxwellemlak.com › ilan › ${slug}`;
    $('#prevGTitle').textContent = seoTitle;
    $('#prevGDesc').textContent = seoDesc;
    $('#prevWaTitle').textContent = seoTitle;
    $('#prevWaDesc').textContent = seoDesc;
    const cov = draftPhotos[0] ? resolveThumbUrl(draftPhotos[0]) : `${BASE}medya/hero/salon-adalar-960.webp`;
    $('#prevWaImg').src = cov;

    const existing = editingIdx >= 0 ? LISTINGS[editingIdx] : null;
    const noteEl = $('#edRedirectNote');
    if (existing && existing.slug && slug && existing.slug !== slug) {
      noteEl.textContent = `✓ Rota değiştiğinde eski "/ilan/${existing.slug}/" adresi otomatik olarak yeni adrese yönlendirilir (SEO kaybı olmaz).`;
    } else {
      noteEl.textContent = '';
    }
  }

  $('#edBaslik').addEventListener('input', () => {
    if (editingIdx === -1 && !slugManuallyEdited) {
      $('#edSlug').value = slugify($('#edBaslik').value);
    }
    updateSeoPreview();
  });
  $('#edSlug').addEventListener('input', () => { slugManuallyEdited = true; updateSeoPreview(); });
  $('#edSlug').addEventListener('blur', () => { $('#edSlug').value = slugify($('#edSlug').value); updateSeoPreview(); });
  $('#btnRegenSlug').addEventListener('click', () => {
    const semt = $('#edSemt').value.trim();
    const baslik = $('#edBaslik').value.trim();
    const baseStr = baslik.toLocaleLowerCase('tr').includes(semt.toLocaleLowerCase('tr')) ? baslik : `${semt} ${baslik}`;
    $('#edSlug').value = slugify(baseStr);
    slugManuallyEdited = true;
    updateSeoPreview();
    showToast('SEO uyumlu URL rotası oluşturuldu.');
  });
  ['#edSemt', '#edIlce', '#edAciklama', '#edSeoTitle', '#edSeoDesc'].forEach(sel => {
    $(sel)?.addEventListener('input', updateSeoPreview);
  });

  function renderDurumPills() {
    $('#edDurumPills').innerHTML = DURUMLAR.map(d =>
      `<button type="button" data-d="${esc(d)}" class="${draftDurum === d ? 'active' : ''}">${esc(d)}</button>`
    ).join('');
    const not = $('#edDurumNot');
    if (not) { const t = DURUM_NOTU[draftDurum] || ''; not.textContent = t; not.hidden = !t; not.classList.toggle('uyari', draftDurum === 'Pasif'); }
  }
  $('#edDurumPills').addEventListener('click', e => {
    const b = e.target.closest('button[data-d]');
    if (!b) return;
    draftDurum = b.dataset.d;
    if (isClosedStatus(draftDurum) || draftDurum === 'Pasif') { $('#edVitrin').checked = false; if ($('#edFirsat')) $('#edFirsat').checked = false; }
    renderDurumPills();
  });

  function cleanTurkishText(str, isTitle) {
    let s = String(str || '')
      .replace(/[‼️❗❕🔥💥⚡️🏡🌊📐🚗✨⭐️🎯📍📞✅☑️👉➡️•]+/gu, ' ')
      .replace(/!{2,}/g, isTitle ? '' : '.')
      .replace(/\b(\d+)\s*M2\b/gi, '$1 m²')
      .replace(/\bM2\b/gi, 'm²');
    if (isTitle) {
      s = s.replace(/\bFIRSAT FİYATA\b|\bFIRSAT\b|\bKAÇIRILMAYACAK\b/gi, '')
           .replace(/\s+/g, ' ').trim();
      s = s.toLocaleLowerCase('tr')
           .replace(/(^|[\s(])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase('tr'))
           .replace(/'(\p{Lu})/gu, (m, b) => "'" + b.toLocaleLowerCase('tr'))
           .replace(/\bM²\b/g, 'm²');
    } else {
      s = s.split(/\n+/).map(line => {
        const t = line.trim();
        if (!t) return '';
        const letters = t.replace(/[^a-zA-ZğüşıöçĞÜŞİÖÇ]/g, '');
        const uppers = letters.replace(/[^A-ZĞÜŞİÖÇ]/g, '');
        if (letters.length > 6 && uppers.length / letters.length > 0.75) {
          const low = t.toLocaleLowerCase('tr');
          return low.charAt(0).toLocaleUpperCase('tr') + low.slice(1);
        }
        return t;
      }).filter(Boolean).join('\n\n');
    }
    return s;
  }

  $('#btnCleanText1').addEventListener('click', () => {
    $('#edBaslik').value = cleanTurkishText($('#edBaslik').value, true);
    if (editingIdx === -1 && !slugManuallyEdited) $('#edSlug').value = slugify($('#edBaslik').value);
    updateSeoPreview();
    showToast('Başlık kurumsal dile çevrildi.');
  });
  $('#btnCleanText').addEventListener('click', () => {
    $('#edBaslik').value = cleanTurkishText($('#edBaslik').value, true);
    $('#edAciklama').value = cleanTurkishText($('#edAciklama').value, false);
    updateSeoPreview();
    showToast('Başlık ve açıklama kurumsal dile çevrildi.');
  });

  // Düzenleyicideki (henüz kaydedilmemiş) bilgilerden ilan nesnesi: PDF broşür ve önizleme bunu kullanır
  function taslakNesnesi() {
    const selOpt = $('#edDanisman').selectedOptions[0];
    const draftObj = {
      slug: slugify($('#edSlug').value.trim() || $('#edBaslik').value.trim()) || 'portfoy',
      durum: draftDurum,
      tip: $('#edTip').value,
      baslik: $('#edBaslik').value.trim() || 'Gayrimenkul Portföyü',
      fiyat: rakam('#edFiyat') || 0,
      paraBirimi: $('#edParaBirimi')?.value || 'TRY',
      semt: $('#edSemt').value.trim() || 'Caddebostan',
      ilce: $('#edIlce').value.trim() || 'Kadıköy',
      oda: $('#edOda').value.trim(),
      netM2: parseInt($('#edNet').value, 10) || null,
      brutM2: parseInt($('#edBrut').value, 10) || null,
      bulunduguKat: $('#edKat').value.trim(),
      katSayisi: $('#edKatSayisi').value.trim(),
      binaYasi: $('#edYas').value.trim(),
      banyo: parseInt($('#edBanyo').value, 10) || null,
      isitma: $('#edIsitma').value.trim(),
      otopark: $('#edOtopark').value.trim(),
      tapuDurumu: $('#edTapu').value.trim(),
      kullanimDurumu: ($('#edKullanim')?.value || '').trim() || undefined,
      mutfak: ($('#edMutfak')?.value || '').trim() || undefined,
      krediyeUygun: $('#edKredi').checked,
      aidat: rakam('#edAidat') || null,
      denizManzarasi: $('#edDeniz').checked,
      teras: $('#edTeras').checked,
      balkon: $('#edBalkon').checked,
      asansor: $('#edAsansor').checked,
      aciklama: $('#edAciklama').value.trim(),
      danisman: $('#edDanisman').value,
      danismanTel: selOpt ? selOpt.dataset.tel : '05335673720',
      fotograflar: [...draftPhotos],
      adres: ($('#edAdres')?.value || '').trim(),
      konum: parseKonum($('#edKonum')?.value),
      firsat: isActiveStatus(draftDurum) && !!$('#edFirsat')?.checked
    };
    return draftObj;
  }
  $('#edPdfBtn')?.addEventListener('click', () => paylasAc(taslakNesnesi()));

  /* ==================== ÖNİZLEME: ilanın sitede nasıl görüneceği (telefon / masaüstü) ====================
     Sitedeki gerçek bir ilan sayfası şablon olarak açılır ve içi düzenleyicideki bilgilerle doldurulur;
     böylece önizleme sitenin kendi tasarımı ve CSS'iyle birebir aynıdır. */
  let onzMod = innerWidth > 900 ? 'masa' : 'tel';
  function onzBoyutla() {
    const sahne = $('#onzSahne'), c = $('#onzCerceve'); if (!sahne || !c) return;
    const sw = sahne.clientWidth, sh = sahne.clientHeight;
    $('#onzModal').classList.toggle('tel', onzMod === 'tel');
    $('#onzModal').classList.toggle('masa', onzMod === 'masa');
    $$('#onzModal [data-onz]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.onz === onzMod)));
    if (onzMod === 'tel') {
      const kucuk = innerWidth <= 640;
      c.style.transform = ''; c.style.width = (kucuk ? sw : 390 + 20) + 'px'; c.style.height = (kucuk ? sh : Math.min(844 + 20, sh - 32)) + 'px'; c.style.marginBottom = '';
    } else {
      const W = 1366, olcek = Math.min(1, (sw - (innerWidth <= 640 ? 0 : 32)) / W);
      const H = Math.max(400, (sh - (innerWidth <= 640 ? 0 : 32)) / olcek);
      c.style.width = W + 'px'; c.style.height = H + 'px'; c.style.transform = `scale(${olcek})`;
      c.style.marginBottom = `${-(H * (1 - olcek))}px`;
      sahne.style.justifyContent = olcek < 1 ? 'flex-start' : 'center';
      c.style.transformOrigin = olcek < 1 ? 'top left' : 'top center';
    }
  }
  function onizlemeUygula(d, w, o) {
    const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fiyatStr = o.fiyat ? `${Number(o.fiyat).toLocaleString('tr-TR')} ${paraSembol(o.paraBirimi)}` : 'Fiyat sorunuz';
    const kira = o.durum === 'Kiralık';
    const firsat = !!o.firsat;
    const bolge = `${o.semt}, ${o.ilce} / İstanbul`;
    const imgs = (o.fotograflar || []).filter(Boolean);
    const tam = imgs.map(resolveFullImgUrl), kucuk = imgs.map(r => resolveThumbUrl(r) || resolveFullImgUrl(r));
    const q = sel => d.querySelector(sel);
    // Önizlemeye ait olmayan parçalar
    ['#firsatPop', '#cerezBar'].forEach(sel => q(sel)?.remove());
    [...d.querySelectorAll('main section.sec')].forEach(x => { if (/Benzer/.test(x.textContent)) x.remove(); });
    q('.ag-tum')?.remove();
    // Bağlantılar önizlemede çalışmaz (yanlışlıkla siteye gidilmesin)
    d.addEventListener('click', ev => { const a = ev.target.closest('a[href]'); if (a && !a.getAttribute('href').startsWith('#')) ev.preventDefault(); }, true);
    const serit = d.createElement('div');
    serit.setAttribute('style', 'background:#FFC83D;color:#1D1F23;font:600 13px/1.4 inherit;text-align:center;padding:8px 12px');
    serit.textContent = 'Önizleme · bu ilan henüz yayında değil';
    d.body.insertBefore(serit, d.body.firstChild);
    d.title = `${o.baslik} | Önizleme`;
    // Başlık bölümü
    const loc = q('.dt-loc'); if (loc) { const t = [...loc.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()); if (t) t.textContent = o.adres || bolge; }
    const h1 = q('.dt-t'); if (h1) { h1.textContent = o.baslik; h1.classList.toggle('uzun', o.baslik.length > 70); }
    const kr = d.querySelectorAll('.crumbs a, .crumbs b'); if (kr.length >= 4) { kr[2].textContent = o.semt; kr[kr.length - 1].textContent = o.oda || o.tip; }
    // Galeri (masaüstü ızgara + mobil kaydırmalı)
    const gal = q('.gal');
    if (gal) {
      gal.className = `gal n${imgs.length ? Math.min(Math.max(imgs.length, 1), 5) : 0}`;
      gal.innerHTML = imgs.length ? imgs.slice(0, 5).map((_, i, arr) => `<button type="button" data-gal-idx="${i}"><img src="${e(i === 0 ? tam[i] : kucuk[i])}" alt="">${i === arr.length - 1 && imgs.length > 1 ? `<span class="gal-all"><svg class="i"><use href="#i-grid"/></svg>Tüm fotoğraflar (${imgs.length})</span>` : ''}</button>`).join('')
        : '<button type="button"><span class="noimg"><svg class="i"><use href="#i-area"/></svg>Bu portföyün fotoğrafları hazırlanmaktadır. Detaylı bilgi için danışmanımızla iletişime geçebilirsiniz.</span></button>';
    }
    const galm = q('.gal-m');
    if (galm) {
      galm.className = `gal-m n${imgs.length ? Math.min(imgs.length, 2) : 1}`;
      galm.innerHTML = imgs.length ? tam.map((u, i) => `<button type="button" data-gal-idx="${i}"><img src="${e(u)}" alt=""><span class="n">${i + 1} / ${imgs.length}</span></button>`).join('')
        : '<button type="button"><span class="noimg"><svg class="i"><use href="#i-area"/></svg>Fotoğraf hazırlanıyor</span></button>';
    }
    w.GALLERY_IMGS = tam;
    // Fiyat ve durum
    const etiket = `${firsat ? '<span class="tag firsat">★ Haftanın Fırsatı</span> ' : ''}${e(o.durum)} ${e(o.tip)}`;
    const mp = q('.dt-mob-price'); if (mp) mp.innerHTML = `<strong>${e(fiyatStr)}${kira ? ' <span style="font-weight:400">/ ay</span>' : ''}</strong><span>${etiket.replace('span class="tag', 'em class="tag').replace('</span> ', '</em> ')}</span>`;
    const sp = q('.side .pr'); if (sp) sp.innerHTML = `${e(fiyatStr)}${kira ? ' <small>/ ay</small>' : ''}`;
    const st = q('.side .st'); if (st) st.innerHTML = etiket;
    const sk = q('.stick .pr'); if (sk) { sk.innerHTML = `${e(fiyatStr)}${kira ? '<small>/ ay</small>' : `<small>${e(o.semt)} · ${e(o.oda || o.tip)}</small>`}`; sk.classList.toggle('uzun', fiyatStr.length > 13); }
    // Öne çıkan bilgiler
    const sb = q('.specbar');
    if (sb) sb.innerHTML = [
      o.oda && `<div><svg class="i"><use href="#i-bed"/></svg><span><b>${e(o.oda)}</b><small>oda planı</small></span></div>`,
      o.netM2 && `<div><svg class="i"><use href="#i-area"/></svg><span><b>${o.netM2} m²</b><small>net alan</small></span></div>`,
      o.brutM2 && `<div><svg class="i"><use href="#i-area"/></svg><span><b>${o.brutM2} m²</b><small>brüt alan</small></span></div>`,
      o.banyo && `<div><svg class="i"><use href="#i-bath"/></svg><span><b>${o.banyo}</b><small>banyo</small></span></div>`,
      o.bulunduguKat && `<div><svg class="i"><use href="#i-floor"/></svg><span><b>${e(o.bulunduguKat)}${o.katSayisi ? ' / ' + e(o.katSayisi) : ''}</b><small>kat</small></span></div>`,
      (o.binaYasi !== '' && o.binaYasi != null) && `<div><svg class="i"><use href="#i-age"/></svg><span><b>${e(o.binaYasi === '0' ? 'Sıfır' : o.binaYasi)}</b><small>bina yaşı</small></span></div>`
    ].filter(Boolean).join('');
    const ac = q('.dsec-aciklama .desc'); if (ac) ac.textContent = o.aciklama || 'Detaylı bilgi ve yer gösterimi için danışmanımızla iletişime geçebilirsiniz.';
    const ozellik = [o.denizManzarasi && 'Deniz manzarası', o.balkon && 'Balkon', o.teras && 'Teras', o.asansor && 'Asansör', o.otopark && o.otopark !== 'Yok' && o.otopark, o.isitma, o.krediyeUygun && 'Krediye uygun'].filter(Boolean);
    const ft = q('.feat'); if (ft) ft.innerHTML = ozellik.map(f => `<div><svg class="i"><use href="#i-check"/></svg><span>${e(f)}</span></div>`).join('');
    const dtt = q('.dt-tarih time'); if (dtt) dtt.textContent = o.tarih ? tarihTR(o.tarih, 0) : '';
    const tech = q('.tech');
    if (tech) tech.innerHTML = [
      ['İlan Tarihi', o.tarih ? tarihTR(o.tarih, 0) : ''], ['İlan Durumu', o.durum], ['Gayrimenkul Tipi', o.tip], ['İlçe / Semt', `${o.ilce} / ${o.semt}`], ['Oda Planı', o.oda],
      ['Net Kullanım Alanı', o.netM2 ? `${o.netM2} m²` : ''], ['Brüt Alan', o.brutM2 ? `${o.brutM2} m²` : ''], ['Bulunduğu Kat', o.bulunduguKat], ['Kat Sayısı', o.katSayisi],
      ['Bina Yaşı', o.binaYasi === '0' ? 'Sıfır Bina' : o.binaYasi], ['Banyo Sayısı', o.banyo ? String(o.banyo) : ''], ['Isıtma Sistemi', o.isitma], ['Otopark', o.otopark],
      ['Tapu Durumu', o.tapuDurumu], ['Kullanım Durumu', o.kullanimDurumu], ['Mutfak', o.mutfak], ['Krediye Uygunluk', o.krediyeUygun ? 'Evet' : ''], ['Aidat', o.aidat ? `${Number(o.aidat).toLocaleString('tr-TR')} ₺` : '']
    ].filter(([, v]) => v).map(([k, v]) => `<div><dt>${e(k)}</dt><dd>${e(v)}</dd></div>`).join('');
    // Konum
    const kb = q('.konum-box');
    if (kb) {
      const k = o.konum;
      const harita = k ? `https://maps.google.com/maps?q=${k.lat},${k.lng}&z=17&hl=tr&output=embed`
        : `https://maps.google.com/maps?q=${encodeURIComponent(o.adres ? `${o.adres}, ${o.ilce}, İstanbul` : `${o.semt}, ${o.ilce}, İstanbul`)}&z=${o.adres ? 16 : 14}&hl=tr&output=embed`;
      kb.dataset.map = harita;
      if (k) kb.dataset.sv = `https://maps.google.com/maps?q=&layer=c&cbll=${k.lat},${k.lng}&cbp=11,0,0,0,0&output=svembed&hl=tr`;
      const f = kb.querySelector('iframe'); if (f) f.setAttribute('src', harita);
      kb.querySelectorAll('.konum-tabs [data-kv]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kv !== 'sv')));
    }
    const kadr = q('.konum-adr span'); if (kadr) kadr.innerHTML = `<b>${e(o.adres || bolge)}</b>${o.adres ? `<small>${e(bolge)}</small>` : ''}`;
    const knot = q('.konum-not'); if (knot) knot.hidden = !!(o.konum || o.adres);
    // Danışman
    const sm = (SEED && SEED.siteMeta) || {};
    const ag = (sm.danismanlar || []).find(x => x.ad === o.danisman);
    const row = q('.agrow');
    if (row) row.innerHTML = `${ag?.gorsel ? `<img src="${e(BASE + ag.gorsel)}" width="52" height="52" alt="">` : ''}<div><b>${e(o.danisman)}</b><small>${e(ag ? ag.unvan : 'Gayrimenkul Danışmanı')}</small></div>`;
    const tel = String(o.danismanTel || '').replace(/\D/g, '').replace(/^0/, '90');
    const telGoster = tel.length === 12 ? `+${tel.slice(0, 2)} ${tel.slice(2, 5)} ${tel.slice(5, 8)} ${tel.slice(8, 10)} ${tel.slice(10)}` : o.danismanTel;
    const ara = q('.side .btn-dark'); if (ara) ara.lastChild.textContent = telGoster;
  }
  function onizlemeAc() {
    const o = taslakNesnesi();
    if (!$('#edBaslik').value.trim()) { switchEditorTab('basic'); $('#edBaslik').focus(); showToast('Önizleme için önce ilan başlığını girin.'); return; }
    const aktif = LISTINGS.filter(x => isActiveStatus(x.durum) && x.slug && (x.fotograflar || []).length);
    const mevcut = editingIdx >= 0 ? LISTINGS[editingIdx] : null;
    const sablon = mevcut && isActiveStatus(mevcut.durum) && INITIAL_SNAPSHOT && JSON.parse(INITIAL_SNAPSHOT.listings).some(x => x.slug === mevcut.slug && isActiveStatus(x.durum)) ? mevcut.slug : aktif[0]?.slug;
    if (!sablon) { showToast('Önizleme şablonu bulunamadı.'); return; }
    const m = $('#onzModal'); m.hidden = false; $('#onzYuk').hidden = false;
    pushModalHistory('onizleme');
    onzBoyutla();
    const f = $('#onzFrame');
    f.onload = () => {
      try { onizlemeUygula(f.contentDocument, f.contentWindow, o); } catch (err) { console.error(err); }
      $('#onzYuk').hidden = true;
    };
    f.src = `${BASE}ilan/${encodeURIComponent(sablon)}/?onizleme=${Date.now()}`;
  }
  function onizlemeKapat() { $('#onzModal').hidden = true; $('#onzFrame').src = 'about:blank'; }
  $('#edOnizle')?.addEventListener('click', onizlemeAc);
  $('#onzKapat')?.addEventListener('click', onizlemeKapat);
  $$('#onzModal [data-onz]').forEach(b => b.addEventListener('click', () => { onzMod = b.dataset.onz; onzBoyutla(); }));
  addEventListener('resize', () => { if (!$('#onzModal').hidden) onzBoyutla(); });
  addEventListener('keydown', ev => { if (ev.key === 'Escape' && !$('#onzModal').hidden) { ev.stopImmediatePropagation(); onizlemeKapat(); } }, true);


  function openEditor(idx) {
    editingIdx = idx;
    const isNew = idx === -1;
    slugManuallyEdited = !isNew;
    const o = isNew ? {
      sira: 0, slug: '', durum: 'Satılık', tip: 'Daire', oneCikan: false,
      baslik: '', fiyat: 0, paraBirimi: 'TRY', ilce: 'Kadıköy', semt: 'Caddebostan',
      oda: '3+1', netM2: null, brutM2: null, banyo: 2, bulunduguKat: '', katSayisi: '',
      binaYasi: '', isitma: 'Doğalgaz Kombi', otopark: 'Açık & Kapalı Otopark',
      balkon: true, teras: false, asansor: true, krediyeUygun: true, tapuDurumu: 'Kat Mülkiyetli',
      aidat: null, denizManzarasi: false, tarih: new Date().toISOString().slice(0, 10),
      danisman: 'Serdar Yaşar Şapoğlu', danismanTel: '05335673720', aciklama: '',
      seoBaslik: '', seoAciklama: '', eskiSluglar: [], kapak: '', fotograflar: []
    } : LISTINGS[idx];

    $('#edHeader').textContent = isNew ? 'Yeni İlan Ekle' : o.baslik;
    draftDurum = o.durum || 'Satılık';
    draftPhotos = [...(o.fotograflar || [])];
    $('#edVitrin').checked = !!o.oneCikan;
    if ($('#edFirsat')) $('#edFirsat').checked = !!o.firsat;
    $('#edTrimSold').checked = true;
    $('#edDelete').style.display = isNew ? 'none' : 'inline-flex';

    const liveBtn = $('#edViewLive');
    if (liveBtn) {
      if (!isNew && o.slug && o.durum !== 'Taslak' && o.durum !== 'Pasif') {
        liveBtn.href = `${BASE}ilan/${encodeURIComponent(o.slug)}/`;
        liveBtn.style.display = '';
      } else {
        liveBtn.style.display = 'none';
      }
    }

    $('#edBaslik').value = o.baslik || '';
    $('#edFiyat').value = rakamYaz(o.fiyat);
    if ($('#edParaBirimi')) $('#edParaBirimi').value = PARA_AD[o.paraBirimi] ? o.paraBirimi : 'TRY';
    $('#edSemt').value = o.semt || '';
    $('#edIlce').value = o.ilce || 'Kadıköy';
    if ($('#edAdres')) $('#edAdres').value = o.adres || '';
    if ($('#edKonum')) { $('#edKonum').value = o.konum ? `${o.konum.lat}, ${o.konum.lng}` : ''; konumYardim(); }
    secimAyarla('#edTip', o.tip || 'Daire');
    $('#edOda').value = o.oda || '';
    $('#edNet').value = o.netM2 ?? '';
    $('#edBrut').value = o.brutM2 ?? '';
    $('#edKat').value = o.bulunduguKat || '';
    $('#edKatSayisi').value = o.katSayisi || '';
    $('#edYas').value = o.binaYasi ?? '';
    $('#edBanyo').value = o.banyo ?? '';
    secimAyarla('#edIsitma', o.isitma);
    secimAyarla('#edOtopark', o.otopark);
    secimAyarla('#edKullanim', o.kullanimDurumu);
    secimAyarla('#edMutfak', o.mutfak);
    secimAyarla('#edDanisman', o.danisman || 'Serdar Yaşar Şapoğlu');
    $('#edAidat').value = rakamYaz(o.aidat);
    secimAyarla('#edTapu', o.tapuDurumu);
    $('#edDeniz').checked = !!o.denizManzarasi;
    $('#edBalkon').checked = !!o.balkon;
    $('#edTeras').checked = !!o.teras;
    $('#edAsansor').checked = !!o.asansor;
    $('#edKredi').checked = !!o.krediyeUygun;
    $('#edAciklama').value = o.aciklama || '';
    if ($('#edReels')) $('#edReels').value = o.reels || '';
    $('#edSlug').value = o.slug || '';
    $('#edSeoTitle').value = o.seoBaslik || '';
    $('#edSeoDesc').value = o.seoAciklama || '';
    $('#edPhStatus').textContent = '';

    formatPriceHelper();
    renderDurumPills();
    renderDraftPhotos();
    updateSeoPreview();
    switchEditorTab(isNew ? 'basic' : 'photos');
    $('#edModal').classList.add('open');
    pushModalHistory('editor');
    syncBodyLock();
  }

  function closeEditor() {
    $('#edModal').classList.remove('open');
    syncBodyLock();
    ckPlanla();
  }
  $('#edClose').addEventListener('click', closeEditor);
  $('#edCancel').addEventListener('click', closeEditor);
  $('#edDelete').addEventListener('click', () => {
    if (editingIdx >= 0) confirmDeleteListing(editingIdx, true);
  });
  $('#edModal').addEventListener('click', e => { if (e.target === $('#edModal')) closeEditor(); });
  $('#ghModal').addEventListener('click', e => {
    if (e.target === $('#ghModal')) { $('#ghModal').classList.remove('open'); syncBodyLock(); }
  });
  addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if ($('#zoomModal').classList.contains('open')) return closeZoom();
      if ($('#confirmModal').classList.contains('open')) return closeConfirm();
      closeEditor();
      $('#ghModal').classList.remove('open');
      syncBodyLock();
    }
  });
  $('#btnNew').addEventListener('click', () => openEditor(-1));

  $('#edSave').addEventListener('click', () => {
    const baslik = $('#edBaslik').value.trim();
    if (!baslik) {
      switchEditorTab('basic');
      $('#edBaslik').focus();
      showToast('Lütfen ilan başlığını girin.');
      return;
    }
    const selOpt = $('#edDanisman').selectedOptions[0];
    const danTel = selOpt ? selOpt.dataset.tel : '05335673720';

    const existing = editingIdx >= 0 ? LISTINGS[editingIdx] : null;
    let desiredSlug = slugify($('#edSlug').value.trim() || baslik) || `ilan-${Date.now()}`;
    const taken = new Set(LISTINGS.filter((_, i) => i !== editingIdx).map(x => x.slug));
    if (taken.has(desiredSlug)) desiredSlug += `-${Math.floor(10 + Math.random() * 89)}`;

    // Preserve SEO redirect history if an existing listing's slug was changed
    const eskiSluglar = Array.isArray(existing?.eskiSluglar) ? [...existing.eskiSluglar] : [];
    if (existing && existing.slug && existing.slug !== desiredSlug && !eskiSluglar.includes(existing.slug)) {
      eskiSluglar.push(existing.slug);
    }

    let finalPhotos = [...draftPhotos];
    if (isClosedStatus(draftDurum) && $('#edTrimSold').checked && finalPhotos.length > 1) {
      finalPhotos = [finalPhotos[0]];
    }

    const updated = {
      ...(existing || {}),
      sira: existing ? existing.sira : 1,
      slug: desiredSlug,
      eskiSluglar: eskiSluglar.length ? eskiSluglar : undefined,
      seoBaslik: $('#edSeoTitle').value.trim() || undefined,
      seoAciklama: $('#edSeoDesc').value.trim() || undefined,
      durum: draftDurum,
      tip: $('#edTip').value,
      oneCikan: isActiveStatus(draftDurum) ? $('#edVitrin').checked : false,
      firsat: (isActiveStatus(draftDurum) && $('#edFirsat')?.checked) || undefined,
      baslik,
      orijinalBaslik: existing?.orijinalBaslik || baslik,
      fiyat: rakam('#edFiyat') || 0,
      paraBirimi: $('#edParaBirimi')?.value || 'TRY',
      ilce: $('#edIlce').value.trim() || 'Kadıköy',
      semt: $('#edSemt').value.trim() || 'Caddebostan',
      adres: ($('#edAdres')?.value || '').trim() || undefined,
      konum: parseKonum($('#edKonum')?.value) || undefined,
      reels: reelsLinki($('#edReels')?.value) || undefined,
      oda: $('#edOda').value.trim(),
      netM2: parseInt($('#edNet').value, 10) || null,
      brutM2: parseInt($('#edBrut').value, 10) || null,
      banyo: parseInt($('#edBanyo').value, 10) || null,
      bulunduguKat: $('#edKat').value.trim(),
      katSayisi: $('#edKatSayisi').value.trim(),
      binaYasi: $('#edYas').value.trim(),
      isitma: $('#edIsitma').value.trim(),
      otopark: $('#edOtopark').value.trim(),
      balkon: $('#edBalkon').checked,
      teras: $('#edTeras').checked,
      asansor: $('#edAsansor').checked,
      krediyeUygun: $('#edKredi').checked,
      tapuDurumu: $('#edTapu').value.trim(),
      kullanimDurumu: ($('#edKullanim')?.value || '').trim() || undefined,
      mutfak: ($('#edMutfak')?.value || '').trim() || undefined,
      aidat: rakam('#edAidat') || null,
      denizManzarasi: $('#edDeniz').checked,
      tarih: existing?.tarih || new Date().toISOString().slice(0, 10),
      danisman: $('#edDanisman').value,
      danismanTel: danTel,
      aciklama: $('#edAciklama').value.trim(),
      kapak: finalPhotos[0] || '',
      fotograflar: finalPhotos
    };
    // Yaşam döngüsü tarihleri: pasife alınma ve satılma/kiralanma günü (otomatik temizlik bunlara bakar)
    const oncekiD = existing?.durum;
    if (draftDurum === 'Pasif') {
      updated.pasifTarihi = (oncekiD === 'Pasif' && existing.pasifTarihi) || bugunISO();
      updated.oncekiDurum = isActiveStatus(oncekiD) ? oncekiD : (existing?.oncekiDurum || 'Satılık');
    } else { delete updated.pasifTarihi; delete updated.oncekiDurum; }
    if (isClosedStatus(draftDurum)) updated.kapanisTarihi = (isClosedStatus(oncekiD) && existing.kapanisTarihi) || bugunISO();
    else delete updated.kapanisTarihi;

    if (editingIdx >= 0) {
      LISTINGS[editingIdx] = updated;
      // "Öne Çıkan" yeni işaretlendiyse ilan listenin en üstüne taşınır
      if (updated.oneCikan && !existing?.oneCikan) enUsteAl(updated);
    } else {
      LISTINGS.unshift(updated);
      LISTINGS.forEach((x, i) => { x.sira = i + 1; });
    }

    markDirty();
    closeEditor();
    renderFilterTabs();
    renderList();
    showToast('Değişiklik uygulandı. Canlıya almak için "Yayına Al" butonuna dokunun.');
  });

  /* ==================== BULK ARCHIVE MAINTENANCE & EXPORT ==================== */
  $('#btnTrimAllSold').addEventListener('click', () => {
    if (!currentUser || currentUser.role !== 'admin') return;
    let trimmedTotal = 0;
    for (const o of LISTINGS) {
      if (isClosedStatus(o.durum)) trimmedTotal += trimSoldGallery(o);
    }
    if (trimmedTotal === 0) {
      showToast('Arşivdeki tüm satılan ilanlar zaten sadeleştirilmiş durumda.');
      return;
    }
    markDirty();
    renderFilterTabs();
    renderList();
    showToast(`${trimmedTotal} adet gereksiz galeri fotoğrafı temizlik listesine alındı.`);
  });

  $('#btnPurgeAllSold').addEventListener('click', () => {
    if (!currentUser || currentUser.role !== 'admin') return;
    const soldCnt = LISTINGS.filter(o => isClosedStatus(o.durum)).length;
    if (!soldCnt) {
      showToast('Silinecek Satıldı/Kiralandı arşiv kaydı bulunmuyor.');
      return;
    }
    askConfirm(
      'Arşivdeki Satılan İlanları Sil',
      `Arşivdeki ${soldCnt} adet Satıldı/Kiralandı ilanı ve bunlara ait tüm fotoğraflar kalıcı olarak kaldırılacak. Onaylıyor musunuz?`,
      'Arşivi Temizle',
      () => {
        LISTINGS = LISTINGS.filter(o => !isClosedStatus(o.durum));
        LISTINGS.forEach((x, i) => { x.sira = i + 1; });
        markDirty();
        renderFilterTabs();
        renderList();
        showToast(`${soldCnt} arşiv ilanı temizlendi. "Yayına Al" ile canlıya uygulayın.`);
      }
    );
  });

  // Yedek: ilanlar + sıralama + fotoğraf bilgileri tek dosyada (eski "ilanlar.json" yedekleri de geri yüklenebilir)
  function exportJSON() {
    const temizListe = JSON.parse(JSON.stringify(LISTINGS, (k, x) => (k === '__k' ? undefined : x)));
    const yedek = { tur: 'maxwell-portfoy-yedegi', surum: 1, tarih: new Date().toISOString(), ilanSayisi: temizListe.length, ilanlar: temizListe, medyaMeta: MEDIA_META };
    const blob = new Blob([JSON.stringify(yedek, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `maxwell-portfoy-yedegi-${bugunISO()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    showToast(`✓ Yedek indirildi (${temizListe.length} ilan). Dosyayı bilgisayarınızda saklayın.`);
  }

  $('#btnImportBackup')?.addEventListener('click', () => { $('#importBackupInput').value = ''; $('#importBackupInput').click(); });
  $('#importBackupInput')?.addEventListener('change', async e => {
    const dosya = e.target.files && e.target.files[0];
    if (!dosya) return;
    let veri;
    try { veri = JSON.parse(await dosya.text()); } catch { showToast('Bu dosya okunamadı. Panelden indirilen yedek dosyasını seçin.'); return; }
    const liste = Array.isArray(veri) ? veri : (veri && Array.isArray(veri.ilanlar) ? veri.ilanlar : null);
    const gecerli = liste && liste.length && liste.every(o => o && typeof o.slug === 'string' && o.slug && typeof o.baslik === 'string');
    if (!gecerli) { showToast('Bu dosya bir Maxwell portföy yedeği değil.'); return; }
    const yedekMeta = (!Array.isArray(veri) && veri.medyaMeta && typeof veri.medyaMeta === 'object') ? veri.medyaMeta : {};
    const tarih = !Array.isArray(veri) && veri.tarih ? new Date(veri.tarih).toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' }) : 'tarihi bilinmiyor';
    const aktifSay = liste.filter(o => isActiveStatus(o.durum)).length;
    askConfirm(
      'Yedekten Geri Yükle',
      `Yedek: ${tarih} · ${liste.length} ilan (${aktifSay} aktif). Paneldeki liste yedekteki hâline döner; yedekte olmayan ilanlar listeden çıkar. "Yayına Al"a basana kadar sitede hiçbir şey değişmez, vazgeçmek için "Geri Al"ı kullanabilirsiniz.`,
      'Geri Yükle',
      async () => {
        showToast('Yedek kontrol ediliyor, fotoğraflar doğrulanıyor...');
        const yeni = JSON.parse(JSON.stringify(liste));
        // Fotoğraf bilgisi: önce mevcut kayıt, yoksa yedekteki kayıt. Sunucuda artık bulunmayan fotoğraflar listeden çıkarılır.
        const kontrol = new Set();
        yeni.forEach(o => (o.fotograflar || []).forEach(p => { if (p && !MEDIA_META[p]) kontrol.add(p); }));
        const yok = new Set();
        const dizi = [...kontrol];
        for (let i = 0; i < dizi.length; i += 8) {
          await Promise.all(dizi.slice(i, i + 8).map(async p => {
            if (!yedekMeta[p]) { yok.add(p); return; }
            try { const r = await fetch(mu(p), { cache: 'no-store' }); if (!r.ok) yok.add(p); } catch { yok.add(p); }
          }));
        }
        let cikan = 0;
        yeni.forEach(o => {
          const once = (o.fotograflar || []).length;
          o.fotograflar = (o.fotograflar || []).filter(p => p && !yok.has(p));
          cikan += once - o.fotograflar.length;
          if (!o.fotograflar.includes(o.kapak)) o.kapak = o.fotograflar[0] || '';
          o.fotograflar.forEach(p => { if (!MEDIA_META[p] && yedekMeta[p]) MEDIA_META[p] = yedekMeta[p]; });
        });
        yeni.forEach((o, i) => { o.sira = i + 1; });
        LISTINGS = anahtarla(yeni);
        markDirty();
        renderFilterTabs();
        renderList();
        $('#ghModal').classList.remove('open'); syncBodyLock();
        showToast(`✓ Yedek yüklendi: ${yeni.length} ilan${cikan ? ` (sunucuda artık bulunmayan ${cikan} fotoğraf çıkarıldı)` : ''}. Kontrol edip "Yayına Al" ile siteye uygulayın.`);
      }
    );
  });
  $('#btnExportTop').addEventListener('click', exportJSON);
  $('#btnExportModal').addEventListener('click', exportJSON);
  $('#btnIz')?.addEventListener('click', async () => {
    const metin = [navigator.userAgent, ...JSON.parse(localStorage.getItem('mx-iz') || '[]')].join('\n');
    try { await navigator.clipboard.writeText(metin); showToast('✓ Sorun kaydı kopyalandı; WhatsApp mesajına yapıştırabilirsiniz.'); }
    catch { prompt('Kaydı kopyalayın:', metin); }
  });

  function updateVaultStatusUI() {
    const el = $('#vaultStatus');
    if (!el) return;
    if (unlockedVaultCfg && unlockedVaultCfg.token) {
      el.className = 'vault-note ok';
      el.textContent = '✓ Şifreli Bulut Kasası Aktif: eakyurek dahil tüm yetkili kullanıcılar kendi telefon ve bilgisayarlarından hiçbir teknik ayar görmeden doğrudan yayın yapabilir.';
    } else {
      const localCfg = loadGH();
      if (localCfg && localCfg.token) {
        el.className = 'vault-note';
        el.textContent = 'ℹ️ Erişim anahtarı şu an yalnızca bu cihazda kayıtlı. Aşağıdaki butona bastığınızda şifreli bulut kasasına yazılır ve eakyurek kullanıcısı da her cihazdan yayın yapabilir.';
      } else {
        el.className = 'vault-note';
        el.textContent = '⚠️ Bulut yayın kasası henüz tanımlanmadı. Aşağıya GitHub erişim anahtarını (Fine-grained Token) girip kaydettiğinizde tüm yetkili kullanıcılara otomatik tanımlanır.';
      }
    }
  }

  $('#btnSettings').addEventListener('click', () => {
    if (!currentUser) return;
    // GitHub bağlantı bilgileri yalnızca yöneticinin ekranına doldurulur
    if (currentUser.role === 'admin') {
      const cfg = loadGH();
      $('#ghRepo').value = cfg.repo || 'orkunserhan/maxwell-emlak-onizleme';
      $('#ghBranch').value = cfg.branch || 'main';
      $('#ghToken').value = cfg.token || '';
      updateVaultStatusUI();
    } else {
      $('#ghToken').value = '';
    }
    updateStorageStats();
    $('#ghModal').classList.add('open');
    pushModalHistory('settings');
    syncBodyLock();
  });
  $('#ghClose').addEventListener('click', () => { $('#ghModal').classList.remove('open'); syncBodyLock(); });
  $('#ghSave').addEventListener('click', async () => {
    if (!currentUser || currentUser.role !== 'admin') return;
    const cfg = {
      repo: $('#ghRepo').value.trim() || 'orkunserhan/maxwell-emlak-onizleme',
      branch: $('#ghBranch').value.trim() || 'main',
      token: $('#ghToken').value.trim()
    };
    localStorage.setItem('mx-gh-cfg', JSON.stringify(cfg));
    if (!cfg.token) {
      unlockedVaultCfg = null;
      $('#ghModal').classList.remove('open');
      syncBodyLock();
      showToast('Bağlantı ayarları temizlendi.');
      return;
    }

    const saveBtn = $('#ghSave');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Şifrelenip Kasaya Yazılıyor...';
    try {
      const envelopes = await encryptTokenForAllUsers(cfg.token);
      const vaultJson = JSON.stringify({ repo: cfg.repo, branch: cfg.branch, envelopes }, null, 2) + '\n';
      const headers = {
        Authorization: `Bearer ${cfg.token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json'
      };
      const apiBase = `https://api.github.com/repos/${cfg.repo}`;
      let existingSha = undefined;
      const curRes = await fetch(`${apiBase}/contents/data/yayin-kasasi.json?ref=${encodeURIComponent(cfg.branch)}`, { headers, cache: 'no-store' });
      if (curRes.ok) {
        const curData = await curRes.json();
        existingSha = curData.sha;
      }
      const putRes = await fetch(`${apiBase}/contents/data/yayin-kasasi.json`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          message: 'Şifreli yayın kasası güncellendi [skip ci]',
          content: utf8ToBase64(vaultJson),
          branch: cfg.branch,
          ...(existingSha ? { sha: existingSha } : {})
        })
      });
      if (!putRes.ok) throw new Error(`GitHub doğrulaması başarısız (${putRes.status}). Anahtar yetkisini kontrol edin.`);
      unlockedVaultCfg = cfg;
      $('#ghModal').classList.remove('open');
      syncBodyLock();
      showToast('✓ Bağlantı doğrulandı ve şifreli kasaya kaydedildi! eakyurek artık her cihazdan yayın yapabilir.');
    } catch (err) {
      showToast('Yerel kaydedildi ancak bulut kasası yazılamadı: ' + err.message);
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Bağlantıyı Kaydet ve Tüm Cihazlara Aktif Et';
    }
  });

  /* ==================== PARALLEL HIGH-SPEED GITHUB PUBLISH + BUILD TRACKER ==================== */
  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function setProgressUI(show, pct, label) {
    ['#deskProgWrap', '#mobProgWrap'].forEach(sel => $(sel)?.classList.toggle('on', show));
    if (show) {
      if ($('#deskProgBar')) $('#deskProgBar').style.width = `${pct}%`;
      if ($('#mobProgBar')) $('#mobProgBar').style.width = `${pct}%`;
      if ($('#deskProgTxt')) $('#deskProgTxt').textContent = label;
      if ($('#mobProgTxt')) $('#mobProgTxt').textContent = label;
    }
  }

  async function pollActionsBuildStatus(apiBase, headers) {
    const badge = $('#buildBadge');
    if (!badge) return;
    badge.className = 'build-badge on';
    badge.textContent = '⏳ SEO sayfaları derleniyor...';
    for (let attempt = 0; attempt < 14; attempt++) {
      await new Promise(r => setTimeout(r, 5000));
      try {
        const res = await fetch(`${apiBase}/actions/runs?per_page=1`, { headers, cache: 'no-store' });
        if (!res.ok) break;
        const data = await res.json();
        const run = data.workflow_runs && data.workflow_runs[0];
        if (run && run.status === 'completed') {
          badge.className = 'build-badge on ok';
          badge.textContent = '✓ Canlı yayında aktif';
          setTimeout(() => badge.classList.remove('on'), 12000);
          return;
        }
      } catch { break; }
    }
    badge.className = 'build-badge on ok';
    badge.textContent = '✓ Yayın tamamlandı';
    setTimeout(() => badge.classList.remove('on'), 8000);
  }

  // Üç yollu birleştirme: açılıştaki kopya (INITIAL_SNAPSHOT) + bu paneldeki hâl (LISTINGS) + depodaki en güncel hâl (uzak)
  function portfoyBirlestir(uzak, uzakMeta) {
    const acilis = JSON.parse(INITIAL_SNAPSHOT.listings);
    // Karşılaştırmada sıra numarası (sira) yok sayılır: yeni ilan eklenince tüm sıralar kayar, bu "değişiklik" sayılmaz
    const ozet = o => JSON.stringify(o, (k, x) => (k === '__k' || k === 'sira' ? undefined : x));
    const acilisJson = new Map(acilis.map(o => [o.slug, ozet(o)]));
    const uzakBy = new Map(uzak.map(o => [o.slug, o]));
    const yereldeKalan = new Set(LISTINGS.map(o => o.__k).filter(Boolean));
    const sonuc = [];
    for (const o of LISTINGS) {
      if (!o.__k) { sonuc.push(o); continue; }                                  // bu panelde eklendi
      if (ozet(o) !== acilisJson.get(o.__k)) { sonuc.push(o); continue; }   // bu panelde değiştirildi: bu hâli geçerli
      const u = uzakBy.get(o.__k);
      if (u) sonuc.push(u);                                                     // değişmedi: depodaki güncel hâli al
      // depoda yoksa başka yerden silinmiş: eklenmez
    }
    // Başka yerden eklenmiş ilanlar, depodaki sıralarıyla eklenir
    uzak.forEach((u, i) => {
      if (acilisJson.has(u.slug) || yereldeKalan.has(u.slug) || sonuc.some(x => x.slug === u.slug)) return;
      sonuc.splice(Math.min(i, sonuc.length), 0, u);
    });
    sonuc.forEach((o, i) => { o.sira = i + 1; });
    const acilisMeta = JSON.parse(INITIAL_SNAPSHOT.meta);
    const meta = { ...uzakMeta };
    for (const [k, v] of Object.entries(MEDIA_META)) if (JSON.stringify(v) !== JSON.stringify(acilisMeta[k])) meta[k] = v;
    for (const k of Object.keys(acilisMeta)) if (!(k in MEDIA_META)) delete meta[k];
    return { ilanlar: sonuc, meta };
  }

  async function publishToGitHub() {
    if (yayinda || devredildi) return;
    yayinda = true;
    try { return await yayinaGonder(); } finally { yayinda = false; }
  }
  async function yayinaGonder() {
    if (!currentUser) return;
    let cfg = loadGH();
    if (!cfg.token) {
      await tryUnlockCloudVault();
      cfg = loadGH();
    }
    if (!cfg.token || !cfg.repo) {
      if (currentUser.role === 'admin') {
        $('#btnSettings').click();
        showToast('Yayınlamak için önce GitHub erişim anahtarını girip kasaya kaydedin.');
      } else {
        showToast('Canlı yayın bağlantısı sistem yöneticisi (admin) tarafından aktifleştirildiğinde ilanlarınız tek tıkla yayına alınacaktır. Şimdilik "Yedek İndir" ile kaydınızı alabilirsiniz.');
      }
      return;
    }
    const headers = {
      Authorization: `Bearer ${cfg.token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    };
    const apiBase = `https://api.github.com/repos/${cfg.repo}`;
    const setPubBusy = busy => {
      $('#btnPublish').disabled = busy;
      $('#btnPublish2').disabled = busy;
      $('#btnMobPublish').disabled = busy;
      $('#btnPublish').textContent = busy ? 'Yayınlanıyor...' : 'Değişiklikleri Yayına Al';
      $('#btnMobPublish').textContent = busy ? 'Yükleniyor...' : 'Yayına Al';
    };
    setPubBusy(true);
    setProgressUI(true, 8, 'Sunucu bağlantısı kuruluyor...');

    try {
      const refRes = await fetch(`${apiBase}/git/ref/heads/${cfg.branch}`, { headers, cache: 'no-store' });
      if (!refRes.ok) throw new Error(`Yayın sunucusuna bağlanılamadı (${refRes.status}). Biraz sonra tekrar deneyin; sorun sürerse yöneticiye haber verin.`);
      const refData = await refRes.json();
      const baseCommitSha = refData.object.sha;

      const commitRes = await fetch(`${apiBase}/git/commits/${baseCommitSha}`, { headers });
      const commitData = await commitRes.json();
      const baseTreeSha = commitData.tree.sha;

      // Panel açıldıktan sonra depoya başka bir yerden (başka cihaz, otomatik aktarım) yazılmış olabilir.
      // Tüm listeyi üstüne yazmak yerine yalnızca bu panelde yapılan değişiklikler en güncel veriye işlenir.
      setProgressUI(true, 12, 'Güncel portföy ile birleştiriliyor...');
      const uzakOku = async p => {
        const r = await fetch(`${apiBase}/contents/${p}?ref=${baseCommitSha}`, { headers: { ...headers, Accept: 'application/vnd.github.raw+json' }, cache: 'no-store' });
        if (!r.ok) throw new Error(`Güncel portföy okunamadı (${r.status})`);
        return JSON.parse(await r.text());
      };
      const [uzakIlan, uzakMeta] = await Promise.all([uzakOku('data/ilanlar.json'), uzakOku('data/medya-meta.json')]);
      const birlesik = portfoyBirlestir(uzakIlan, uzakMeta);
      LISTINGS = birlesik.ilanlar;
      MEDIA_META = birlesik.meta;

      setProgressUI(true, 16, 'Depo dosya ağacı kontrol ediliyor...');
      const treeListRes = await fetch(`${apiBase}/git/trees/${baseTreeSha}?recursive=1`, { headers });
      const existingRepoPaths = new Set();
      if (treeListRes.ok) {
        const treeListData = await treeListRes.json();
        for (const item of (treeListData.tree || [])) {
          if (item.type === 'blob') existingRepoPaths.add(item.path);
        }
      }

      const refs = getReferencedMediaSet();
      const cleanedMeta = {};
      for (const [k, v] of Object.entries(MEDIA_META)) {
        if (!k.startsWith('medya/ilanlar/') || refs.has(k)) cleanedMeta[k] = v;
      }
      MEDIA_META = cleanedMeta;

      const treeItems = [];
      const uploadQueue = [...pendingBlobs.entries()].filter(([relPath]) =>
        refs.has(relPath) || [...refs].some(r => MEDIA_META[r]?.sm === relPath)
      );

      // 1. Parallel batch upload (5 concurrent blobs) for 5x faster mobile uploads
      if (uploadQueue.length > 0) {
        let done = 0;
        const CONCURRENCY = 5;
        for (let i = 0; i < uploadQueue.length; i += CONCURRENCY) {
          const batch = uploadQueue.slice(i, i + CONCURRENCY);
          const batchResults = await Promise.all(batch.map(async ([relPath, obj]) => {
            // Fotoğraf sunucusu (Cloudflare R2) tanımlıysa ilan fotoğrafları oraya gider, GitHub deposuna girmez.
            const toR2 = FOTO_API && relPath.startsWith('medya/ilanlar/');
            // GitHub dakikada ~80 / saatte ~500 içerik oluşturma isteğine izin verir.
            // Çok fotoğraflı yayınlarda sınıra takılırsa bekleyip yeniden dener.
            let bRes;
            for (let attempt = 1; attempt <= 6; attempt++) {
              bRes = toR2
                ? await fetch(FOTO_API + relPath, {
                    method: 'PUT',
                    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': mimeOf(relPath) },
                    body: b64ToBytes(obj.base64)
                  }).catch(() => ({ ok: false, status: 503, headers: new Headers() }))
                : await fetch(`${apiBase}/git/blobs`, {
                    method: 'POST', headers,
                    body: JSON.stringify({ content: obj.base64, encoding: 'base64' })
                  });
              if (bRes.ok || ![403, 429, 500, 502, 503].includes(bRes.status)) break;
              const waitSec = Math.min(120, parseInt(bRes.headers.get('retry-after'), 10) || 20 * attempt);
              setProgressUI(true, 20 + Math.round((done / uploadQueue.length) * 60), `Sunucu yoğun: ${waitSec} sn bekleniyor, yükleme kaldığı yerden sürecek...`);
              await new Promise(r => setTimeout(r, waitSec * 1000));
            }
            if (!bRes.ok) throw new Error('Fotoğraf yüklenemedi: ' + relPath + ` (${bRes.status})`);
            done++;
            const pct = 20 + Math.round((done / uploadQueue.length) * 60);
            setProgressUI(true, pct, `HD fotoğraflar yükleniyor (${Math.ceil(done / 2)} / ${Math.ceil(uploadQueue.length / 2)})...`);
            if (toR2) return null;
            const bData = await bRes.json();
            return { path: relPath, mode: '100644', type: 'blob', sha: bData.sha };
          }));
          treeItems.push(...batchResults.filter(Boolean));
        }
      }

      // 2. Delete removed/orphan media files directly from GitHub tree (sha: null)
      const removedFiles = getRemovedRepoFiles();
      for (const remPath of removedFiles) {
        if (existingRepoPaths.has(remPath)) {
          treeItems.push({ path: remPath, mode: '100644', type: 'blob', sha: null });
        }
      }

      // 3. Commit updated data/ilanlar.json and data/medya-meta.json in parallel
      setProgressUI(true, 86, 'Portföy ve SEO rotaları kaydediliyor...');
      const dataBlobs = await Promise.all([
        ['data/ilanlar.json', JSON.stringify(LISTINGS, (k, x) => (k === '__k' ? undefined : x), 2) + '\n'],
        ['data/medya-meta.json', JSON.stringify(MEDIA_META, null, 2) + '\n']
      ].map(async ([p, contentStr]) => {
        const bRes = await fetch(`${apiBase}/git/blobs`, {
          method: 'POST', headers,
          body: JSON.stringify({ content: utf8ToBase64(contentStr), encoding: 'base64' })
        });
        const bData = await bRes.json();
        return { path: p, mode: '100644', type: 'blob', sha: bData.sha };
      }));
      treeItems.push(...dataBlobs);

      const tRes = await fetch(`${apiBase}/git/trees`, {
        method: 'POST', headers,
        body: JSON.stringify({ base_tree: baseTreeSha, tree: treeItems })
      });
      if (!tRes.ok) throw new Error('Git ağacı oluşturulamadı.');
      const tData = await tRes.json();

      const cRes = await fetch(`${apiBase}/git/commits`, {
        method: 'POST', headers,
        body: JSON.stringify({
          message: `Portföy güncellemesi (${LISTINGS.filter(o => isActiveStatus(o.durum)).length} aktif ilan)`,
          tree: tData.sha,
          parents: [baseCommitSha]
        })
      });
      const cData = await cRes.json();

      setProgressUI(true, 96, 'Canlı dal güncelleniyor...');
      const uRes = await fetch(`${apiBase}/git/refs/heads/${cfg.branch}`, {
        method: 'PATCH', headers,
        body: JSON.stringify({ sha: cData.sha })
      });
      if (!uRes.ok) throw new Error('Bu sırada başka bir yayın kaydedildi. Lütfen "Yayına Al" düğmesine tekrar basın; değişiklikleriniz korunuyor.');

      // Yayın kaydedildikten sonra artık kullanılmayan fotoğrafları R2'den de sil (başarısızlık yayını etkilemez)
      if (FOTO_API) {
        const r2Removed = removedFiles.filter(p => p.startsWith('medya/ilanlar/'));
        await Promise.all(r2Removed.map(p => fetch(FOTO_API + p, {
          method: 'DELETE', headers: { Authorization: `Bearer ${cfg.token}` }
        }).catch(() => null)));
      }

      pendingBlobs.clear();
      changeCount = 0;
      syncBaselineFromState(LISTINGS, MEDIA_META);
      ckHemen();

      setProgressUI(false, 100, '');
      setPubBusy(false);
      $('#btnPublish').disabled = true;
      $('#dirtyBanner').classList.remove('on');
      $('#mobPubBar').classList.remove('on');
      showToast('✓ Kaydedildi! SEO sayfaları otomatik derleniyor (~45 sn içinde aktif olur).');
      pollActionsBuildStatus(apiBase, headers);
    } catch (err) {
      setProgressUI(false, 0, '');
      setPubBusy(false);
      showToast('Hata: ' + err.message);
    }
  }

  $('#btnPublish').addEventListener('click', publishToGitHub);
  $('#btnPublish2').addEventListener('click', publishToGitHub);
  $('#btnMobPublish').addEventListener('click', publishToGitHub);

  /* ==================== LOGIN FORM & LOGOUT BINDINGS ==================== */
  $('#mxTogglePin')?.addEventListener('click', () => {
    const inp = $('#mxPin');
    const unmasked = inp.classList.toggle('unmasked');
    $('#mxTogglePin').textContent = unmasked ? 'Gizle' : 'Göster';
  });

  $('#mxLoginForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const errEl = $('#mxLoginErr');
    errEl.classList.remove('on');

    if (Date.now() < lockoutUntil) {
      const rem = Math.ceil((lockoutUntil - Date.now()) / 1000);
      errEl.textContent = `Çok fazla hatalı deneme. Lütfen ${rem} saniye bekleyin.`;
      errEl.classList.add('on');
      return;
    }

    const uname = ($('#mxUser').value || '').trim().toLowerCase();
    const pin = ($('#mxPin').value || '').trim();
    const remember = !!$('#mxRemember')?.checked;
    const btn = $('#mxLoginBtn');
    btn.disabled = true;
    btn.textContent = 'Doğrulanıyor...';

    try {
      const unlocked = await unlockUserPrivateKey(uname, pin);
      failedLoginCount = 0;
      const sessPayload = JSON.stringify({ uname, privB64: unlocked.privB64 });
      sessionStorage.setItem(AUTH_STORAGE_KEY, sessPayload);
      if (remember) localStorage.setItem(AUTH_STORAGE_KEY, sessPayload);
      else localStorage.removeItem(AUTH_STORAGE_KEY);

      $('#mxPin').value = '';
      applyAuthenticatedUI({ uname, role: unlocked.role, displayName: unlocked.displayName, privKey: unlocked.privKey });
      await tryUnlockCloudVault();
      await panelKilidiAl();
      if (!appInitialized) {
        appInitialized = true;
        await init();
      } else {
        renderFilterTabs();
        renderList();
      }
      showToast(`Hoş geldiniz, ${unlocked.displayName}.`);
    } catch {
      failedLoginCount++;
      if (failedLoginCount >= 5) {
        lockoutUntil = Date.now() + 15000;
        failedLoginCount = 0;
        errEl.textContent = 'Çok fazla hatalı giriş denemesi. 15 saniye bekleyin.';
      } else {
        errEl.textContent = 'Kullanıcı adı veya şifre hatalı.';
      }
      errEl.classList.add('on');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Giriş Yap';
    }
  });

  $('#btnLogout')?.addEventListener('click', () => {
    sessionStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem(AUTH_STORAGE_KEY);
    currentUser = null;
    panelBirakildi();
    unlockedVaultCfg = null;
    document.body.classList.remove('authed', 'lock');
    delete document.body.dataset.role;
    ['#edModal', '#ghModal', '#confirmModal', '#zoomModal'].forEach(sel => $(sel)?.classList.remove('open'));
    $('#mxUser').value = '';
    $('#mxPin').value = '';
    $('#mxLoginErr')?.classList.remove('on');
  });

  restoreStoredSession();
})();
