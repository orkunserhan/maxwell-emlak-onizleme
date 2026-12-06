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
  let uploadQualityMode = 'hd'; // 'hd' (1920px @ 0.88) | 'fast' (1440px @ 0.82)

  let editingIdx = -1;
  let draftPhotos = [];
  let draftDurum = 'Satılık';
  let slugManuallyEdited = false;
  let dragSrcIdx = -1;
  let replacingPhotoIdx = -1;
  let confirmCallback = null;

  const DURUMLAR = ['Satılık', 'Projeden', 'Kiralık', 'Satıldı', 'Kiralandı', 'Taslak'];
  const isClosedStatus = d => d === 'Satıldı' || d === 'Kiralandı';
  const isActiveStatus = d => d === 'Satılık' || d === 'Projeden' || d === 'Kiralık';

  /* ==================== MODAL & MOBILE BACK-BUTTON (POPSTATE) ==================== */
  function syncBodyLock() {
    const anyOpen = ['#edModal', '#ghModal', '#confirmModal', '#zoomModal'].some(sel => $(sel)?.classList.contains('open'));
    document.body.classList.toggle('lock', anyOpen);
  }

  function pushModalHistory(name) {
    try {
      if (!history.state || history.state.mxModal !== name) {
        history.pushState({ mxModal: name }, '');
      }
    } catch {}
  }

  addEventListener('popstate', () => {
    if ($('#zoomModal')?.classList.contains('open')) return closeZoom(true);
    if ($('#confirmModal')?.classList.contains('open')) return closeConfirm(true);
    if ($('#edModal')?.classList.contains('open')) return closeEditor(true);
    if ($('#ghModal')?.classList.contains('open')) {
      $('#ghModal').classList.remove('open');
      syncBodyLock();
    }
  });

  addEventListener('beforeunload', e => {
    if (changeCount > 0) {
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
    const fullUrl = pendingBlobs.has(rel) ? pendingBlobs.get(rel).dataUrl : BASE + rel;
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
    const estMB = Math.max(2.5, (refs.size * 0.155) + 2.5);
    const pct = Math.min(100, (estMB / 1000) * 100);
    const removedFiles = getRemovedRepoFiles().length;

    const pill = $('#capPill');
    if (pill) pill.textContent = `~${estMB.toFixed(0)} MB`;
    if ($('#stActive')) $('#stActive').textContent = `${activeCnt} ilan`;
    if ($('#stArchived')) $('#stArchived').textContent = `${archCnt} ilan`;
    if ($('#stFiles')) $('#stFiles').textContent = `${fileCnt} WebP`;
    if ($('#stSize')) $('#stSize').textContent = `~${estMB.toFixed(1)} / 1000 MB`;
    if ($('#stBar')) $('#stBar').style.width = `${Math.max(2, pct).toFixed(1)}%`;
    if ($('#stNote')) {
      $('#stNote').textContent = removedFiles > 0
        ? `Yayına aldığınızda kullanılmayan ${removedFiles} fotoğraf dosyası sunucudan otomatik silinecek.`
        : `GitHub Pages 1.000 MB yayın limitinin yalnızca %${pct.toFixed(1)} kadarı kullanılıyor.`;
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
  }

  function resetDraftChanges() {
    if (!INITIAL_SNAPSHOT) return;
    LISTINGS = JSON.parse(INITIAL_SNAPSHOT.listings);
    MEDIA_META = JSON.parse(INITIAL_SNAPSHOT.meta);
    pendingBlobs.clear();
    changeCount = 0;
    $('#btnPublish').disabled = true;
    $('#dirtyBanner').classList.remove('on');
    $('#mobPubBar').classList.remove('on');
    renderFilterTabs();
    renderList();
    updateStorageStats();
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
    return BASE + sm;
  }

  function syncBaselineFromState(listings, meta) {
    LISTINGS = listings;
    MEDIA_META = meta;
    INITIAL_SNAPSHOT = {
      listings: JSON.stringify(LISTINGS),
      meta: JSON.stringify(MEDIA_META)
    };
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
    try { return JSON.parse(localStorage.getItem('mx-gh-cfg') || '{}'); } catch { return {}; }
  };

  function b64ToUtf8(b64) {
    const bin = atob(b64.replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  async function init() {
    // 1. Instant 0ms render from build-time embedded data
    if (SEED && Array.isArray(SEED.listings) && SEED.listings.length) {
      syncBaselineFromState(JSON.parse(JSON.stringify(SEED.listings)), JSON.parse(JSON.stringify(SEED.meta || {})));
    }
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

  function renderList() {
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
      const liveHref = o.slug && o.durum !== 'Taslak' ? `${BASE}ilan/${encodeURIComponent(o.slug)}/` : '';
      return `<article class="item" data-idx="${idx}">
        <div class="item-main" data-open="${idx}">
          <div class="item-ph">
            ${u ? `<img src="${esc(u)}" loading="lazy" alt="">` : '<span class="empty-ph">Fotoğraf yok</span>'}
            <span class="st-pill ${stCls}">${esc(o.durum)}</span>
            ${o.oneCikan && active ? '<span class="st-pill vit">★ Vitrin</span>' : ''}
            ${liveHref ? `<a class="live-lnk" href="${esc(liveHref)}" target="_blank" rel="noopener" data-live title="Sitedeki sayfasını aç">Sayfa ↗</a>` : ''}
            <span class="ph-cnt">${o.fotograflar ? o.fotograflar.length : 0} foto</span>
          </div>
          <div class="item-b">
            <div class="item-pr-row">
              <p class="item-pr">${Number(o.fiyat || 0).toLocaleString('tr-TR')} ₺</p>
            </div>
            <h3 class="item-t">${esc(o.baslik)}</h3>
            <p class="item-m">${esc(o.semt)}${o.oda ? ' · ' + esc(o.oda) : ''}${o.netM2 ? ' · ' + o.netM2 + ' m²' : ''} · ${esc(o.danisman)}</p>
          </div>
        </div>
        <div class="item-acts">
          <button type="button" data-qact="edit" data-idx="${idx}">Düzenle</button>
          ${active
            ? `<button type="button" class="qa-sold" data-qact="sold" data-idx="${idx}">${soldBtnLabel}</button>`
            : `<button type="button" class="qa-reopen" data-qact="reopen" data-idx="${idx}">↺ Yayına Al</button>`}
          <button type="button" class="qa-pdf" data-qact="pdf" data-idx="${idx}" title="Kurumsal A4 PDF Broşür İndir">PDF</button>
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
      if (act === 'pdf') return triggerListingBrochure(LISTINGS[idx], qbtn);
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
    return BASE + rel;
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
    o.durum = targetStatus;
    const trimmed = trimSoldGallery(o);
    markDirty();
    renderFilterTabs();
    renderList();
    showToast(`"${o.baslik}" ${targetStatus} arşivine alındı${trimmed > 0 ? ` (${trimmed} ek galeri fotoğrafı temizlenecek)` : ''}.`);
  }

  function quickReopen(idx) {
    const o = LISTINGS[idx];
    if (!o) return;
    o.durum = o.durum === 'Kiralandı' ? 'Kiralık' : 'Satılık';
    markDirty();
    renderFilterTabs();
    renderList();
    showToast(`"${o.baslik}" tekrar aktif portföye alındı.`);
  }

  function confirmDeleteListing(idx, fromModal) {
    const o = LISTINGS[idx];
    if (!o) return;
    const fCnt = o.fotograflar ? o.fotograflar.length : 0;
    askConfirm(
      'İlanı Kalıcı Olarak Sil',
      `"${o.baslik}" ilanı, sayfa rotası (/ilan/${o.slug}/) ve ${fCnt} fotoğrafı yayına aldığınızda sunucudan tamamen silinecek. Onaylıyor musunuz?`,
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
    const fullDim = uploadQualityMode === 'hd' ? 1920 : 1440;
    const fullQ = uploadQualityMode === 'hd' ? 0.88 : 0.82;
    const outPaths = [];
    let totalBytes = 0;

    for (let i = 0; i < files.length; i++) {
      if (onStep) onStep(i + 1, files.length);
      try {
        const id = `${Date.now()}_${Math.floor(100 + Math.random() * 899)}`;
        const full = await compressImageStudio(files[i], fullDim, fullQ);
        const sm = await compressImageStudio(files[i], 720, 0.84);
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
    const imgFiles = [...files].filter(f => !f.type || f.type.startsWith('image/'));
    if (!imgFiles.length) return;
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
  }
  $('#edTabs').addEventListener('click', e => {
    const b = e.target.closest('button[data-etab]');
    if (b) switchEditorTab(b.dataset.etab);
  });

  function formatPriceHelper() {
    const v = parseInt($('#edFiyat').value, 10) || 0;
    const el = $('#edPriceLive');
    if (!el) return;
    if (!v) { el.textContent = ''; return; }
    const fmt = v.toLocaleString('tr-TR') + ' ₺';
    let human = '';
    if (v >= 1_000_000) human = ` (${(v / 1_000_000).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} Milyon TL)`;
    else if (v >= 1_000) human = ` (${Math.round(v / 1_000)} Bin TL)`;
    el.textContent = fmt + human;
  }
  $('#edFiyat').addEventListener('input', () => { formatPriceHelper(); updateSeoPreview(); });

  function updateSeoPreview() {
    const baslik = ($('#edBaslik').value || '').trim() || 'İlan Başlığı';
    const semt = ($('#edSemt').value || '').trim() || 'Caddebostan';
    const ilce = ($('#edIlce').value || '').trim() || 'Kadıköy';
    const fiyatVal = parseInt($('#edFiyat').value, 10) || 0;
    const priceStr = fiyatVal ? fiyatVal.toLocaleString('tr-TR') + ' ₺' : 'Fiyat sorunuz';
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
  }
  $('#edDurumPills').addEventListener('click', e => {
    const b = e.target.closest('button[data-d]');
    if (!b) return;
    draftDurum = b.dataset.d;
    if (isClosedStatus(draftDurum)) $('#edVitrin').checked = false;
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

  $('#edPdfBtn')?.addEventListener('click', () => {
    const selOpt = $('#edDanisman').selectedOptions[0];
    const draftObj = {
      slug: slugify($('#edSlug').value.trim() || $('#edBaslik').value.trim()) || 'portfoy',
      durum: draftDurum,
      tip: $('#edTip').value,
      baslik: $('#edBaslik').value.trim() || 'Gayrimenkul Portföyü',
      fiyat: parseInt($('#edFiyat').value, 10) || 0,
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
      krediyeUygun: $('#edKredi').checked,
      aidat: parseInt($('#edAidat').value, 10) || null,
      denizManzarasi: $('#edDeniz').checked,
      teras: $('#edTeras').checked,
      balkon: $('#edBalkon').checked,
      asansor: $('#edAsansor').checked,
      aciklama: $('#edAciklama').value.trim(),
      danisman: $('#edDanisman').value,
      danismanTel: selOpt ? selOpt.dataset.tel : '05335673720',
      fotograflar: [...draftPhotos]
    };
    triggerListingBrochure(draftObj, $('#edPdfBtn'));
  });

  function openEditor(idx) {
    editingIdx = idx;
    const isNew = idx === -1;
    slugManuallyEdited = !isNew;
    const o = isNew ? {
      sira: 0, slug: '', durum: 'Satılık', tip: 'Daire', oneCikan: false,
      baslik: '', fiyat: 0, paraBirimi: 'TRY', ilce: 'Kadıköy', semt: 'Caddebostan',
      oda: '3+1', netM2: null, brutM2: null, banyo: 2, bulunduguKat: '', katSayisi: '',
      binaYasi: '', isitma: 'Doğalgaz Kombi', otopark: 'Açık ve Kapalı Otopark',
      balkon: true, teras: false, asansor: true, krediyeUygun: true, tapuDurumu: 'Kat Mülkiyetli',
      aidat: null, denizManzarasi: false, tarih: new Date().toISOString().slice(0, 10),
      danisman: 'Serdar Yaşar Şapoğlu', danismanTel: '05335673720', aciklama: '',
      seoBaslik: '', seoAciklama: '', eskiSluglar: [], kapak: '', fotograflar: []
    } : LISTINGS[idx];

    $('#edHeader').textContent = isNew ? 'Yeni İlan Ekle' : o.baslik;
    draftDurum = o.durum || 'Satılık';
    draftPhotos = [...(o.fotograflar || [])];
    $('#edVitrin').checked = !!o.oneCikan;
    $('#edTrimSold').checked = true;
    $('#edDelete').style.display = isNew ? 'none' : 'inline-flex';

    const liveBtn = $('#edViewLive');
    if (liveBtn) {
      if (!isNew && o.slug && o.durum !== 'Taslak') {
        liveBtn.href = `${BASE}ilan/${encodeURIComponent(o.slug)}/`;
        liveBtn.style.display = '';
      } else {
        liveBtn.style.display = 'none';
      }
    }

    $('#edBaslik').value = o.baslik || '';
    $('#edFiyat').value = o.fiyat || '';
    $('#edSemt').value = o.semt || '';
    $('#edIlce').value = o.ilce || 'Kadıköy';
    $('#edTip').value = o.tip || 'Daire';
    $('#edOda').value = o.oda || '';
    $('#edNet').value = o.netM2 ?? '';
    $('#edBrut').value = o.brutM2 ?? '';
    $('#edKat').value = o.bulunduguKat || '';
    $('#edKatSayisi').value = o.katSayisi || '';
    $('#edYas').value = o.binaYasi ?? '';
    $('#edBanyo').value = o.banyo ?? '';
    $('#edIsitma').value = o.isitma || '';
    $('#edOtopark').value = o.otopark || '';
    $('#edDanisman').value = o.danisman || 'Serdar Yaşar Şapoğlu';
    $('#edAidat').value = o.aidat ?? '';
    $('#edTapu').value = o.tapuDurumu || '';
    $('#edDeniz').checked = !!o.denizManzarasi;
    $('#edBalkon').checked = !!o.balkon;
    $('#edTeras').checked = !!o.teras;
    $('#edAsansor').checked = !!o.asansor;
    $('#edKredi').checked = !!o.krediyeUygun;
    $('#edAciklama').value = o.aciklama || '';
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
      oneCikan: isClosedStatus(draftDurum) ? false : $('#edVitrin').checked,
      baslik,
      orijinalBaslik: existing?.orijinalBaslik || baslik,
      fiyat: parseInt($('#edFiyat').value, 10) || 0,
      paraBirimi: 'TRY',
      ilce: $('#edIlce').value.trim() || 'Kadıköy',
      semt: $('#edSemt').value.trim() || 'Caddebostan',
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
      aidat: parseInt($('#edAidat').value, 10) || null,
      denizManzarasi: $('#edDeniz').checked,
      tarih: existing?.tarih || new Date().toISOString().slice(0, 10),
      danisman: $('#edDanisman').value,
      danismanTel: danTel,
      aciklama: $('#edAciklama').value.trim(),
      kapak: finalPhotos[0] || '',
      fotograflar: finalPhotos
    };

    if (editingIdx >= 0) LISTINGS[editingIdx] = updated;
    else {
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

  function exportJSON() {
    const blob = new Blob([JSON.stringify(LISTINGS, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ilanlar.json';
    a.click();
  }
  $('#btnExportTop').addEventListener('click', exportJSON);
  $('#btnExportModal').addEventListener('click', exportJSON);

  $('#btnSettings').addEventListener('click', () => {
    const cfg = loadGH();
    $('#ghRepo').value = cfg.repo || 'orkunserhan/maxwell-emlak-onizleme';
    $('#ghBranch').value = cfg.branch || 'main';
    $('#ghToken').value = cfg.token || '';
    updateStorageStats();
    $('#ghModal').classList.add('open');
    pushModalHistory('settings');
    syncBodyLock();
  });
  $('#ghClose').addEventListener('click', () => { $('#ghModal').classList.remove('open'); syncBodyLock(); });
  $('#ghSave').addEventListener('click', () => {
    const cfg = {
      repo: $('#ghRepo').value.trim() || 'orkunserhan/maxwell-emlak-onizleme',
      branch: $('#ghBranch').value.trim() || 'main',
      token: $('#ghToken').value.trim()
    };
    localStorage.setItem('mx-gh-cfg', JSON.stringify(cfg));
    $('#ghModal').classList.remove('open');
    syncBodyLock();
    showToast('GitHub bağlantı ayarları kaydedildi.');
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

  async function publishToGitHub() {
    const cfg = loadGH();
    if (!cfg.token || !cfg.repo) {
      $('#btnSettings').click();
      showToast('Yayınlamak için önce GitHub erişim anahtarını girin.');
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
      if (!refRes.ok) throw new Error(`GitHub yetkisi doğrulanamadı (${refRes.status})`);
      const refData = await refRes.json();
      const baseCommitSha = refData.object.sha;

      const commitRes = await fetch(`${apiBase}/git/commits/${baseCommitSha}`, { headers });
      const commitData = await commitRes.json();
      const baseTreeSha = commitData.tree.sha;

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
            const bRes = await fetch(`${apiBase}/git/blobs`, {
              method: 'POST', headers,
              body: JSON.stringify({ content: obj.base64, encoding: 'base64' })
            });
            if (!bRes.ok) throw new Error('Fotoğraf yüklenemedi: ' + relPath);
            const bData = await bRes.json();
            done++;
            const pct = 20 + Math.round((done / uploadQueue.length) * 60);
            setProgressUI(true, pct, `HD fotoğraflar yükleniyor (${Math.ceil(done / 2)} / ${Math.ceil(uploadQueue.length / 2)})...`);
            return { path: relPath, mode: '100644', type: 'blob', sha: bData.sha };
          }));
          treeItems.push(...batchResults);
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
        ['data/ilanlar.json', JSON.stringify(LISTINGS, null, 2) + '\n'],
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
      if (!uRes.ok) throw new Error('Dal güncellenemedi.');

      pendingBlobs.clear();
      changeCount = 0;
      syncBaselineFromState(LISTINGS, MEDIA_META);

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

  init();
})();
