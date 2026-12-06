(() => {
  const BASE = window.SITE_BASE || '/';
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const slugify = s => String(s || '').toLocaleLowerCase('tr')
    .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
    .replace(/ı/g, 'i').replace(/i̇/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  let INITIAL_SNAPSHOT = null;
  let LISTINGS = [];
  let MEDIA_META = {};
  let initialRepoMediaFiles = new Set(); // tracks existing full + sm paths so removed ones get sha:null in GitHub tree
  const pendingBlobs = new Map(); // relPath -> { base64, dataUrl, bytes }
  let changeCount = 0;
  let editingIdx = -1;
  let draftPhotos = [];
  let draftDurum = 'Satılık';
  let confirmCallback = null;

  const DURUMLAR = ['Satılık', 'Projeden', 'Kiralık', 'Satıldı', 'Kiralandı', 'Taslak'];
  const isClosedStatus = d => d === 'Satıldı' || d === 'Kiralandı';
  const isActiveStatus = d => d === 'Satılık' || d === 'Projeden' || d === 'Kiralık';

  function syncBodyLock() {
    const anyOpen = ['#edModal', '#ghModal', '#confirmModal'].some(sel => $(sel)?.classList.contains('open'));
    document.body.classList.toggle('lock', anyOpen);
  }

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
    // Avg ~145 KB per (full + sm) WebP pair + ~2.5 MB core site/hero
    const estMB = Math.max(2.5, (refs.size * 0.148) + 2.5);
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
    if (addedCnt) parts.push(`+${addedCnt} yeni foto`);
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
    renderList();
    updateStorageStats();
    showToast('Kaydedilmemiş değişiklikler geri alındı.');
  }
  $('#btnResetDraft').addEventListener('click', resetDraftChanges);
  $('#btnMobReset').addEventListener('click', resetDraftChanges);

  function resolveImgUrl(rel) {
    if (!rel) return '';
    if (pendingBlobs.has(rel)) return pendingBlobs.get(rel).dataUrl;
    const m = MEDIA_META[rel];
    const sm = m && m.sm ? m.sm : rel;
    if (pendingBlobs.has(sm)) return pendingBlobs.get(sm).dataUrl;
    return BASE + sm;
  }

  async function init() {
    try {
      const [r1, r2] = await Promise.all([
        fetch(`${BASE}data/ilanlar.json?t=${Date.now()}`),
        fetch(`${BASE}data/medya-meta.json?t=${Date.now()}`)
      ]);
      LISTINGS = await r1.json();
      MEDIA_META = await r2.json();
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
      renderList();
      updateStorageStats();
    } catch (e) {
      showToast('Veri dosyası okunamadı: ' + e.message);
    }
  }

  function renderList() {
    const q = ($('#admSearch').value || '').toLocaleLowerCase('tr').trim();
    const st = $('#admStatus').value;
    const filtered = LISTINGS.map((o, idx) => ({ o, idx })).filter(({ o }) => {
      if (st === '') { if (!isActiveStatus(o.durum)) return false; }
      else if (st === 'VITRIN') { if (!o.oneCikan || !isActiveStatus(o.durum)) return false; }
      else if (st === 'SOLD') { if (!isClosedStatus(o.durum)) return false; }
      else if (st !== 'ALL') { if (o.durum !== st) return false; }
      if (q) {
        const hay = `${o.baslik} ${o.semt} ${o.danisman} ${o.oda}`.toLocaleLowerCase('tr');
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    $('#admCount').textContent = `${filtered.length} ilan gösteriliyor`;
    $('#admList').innerHTML = filtered.map(({ o, idx }) => {
      const u = resolveImgUrl(o.kapak);
      const stCls = o.durum === 'Kiralık' ? 'kir' : isClosedStatus(o.durum) ? 'sold' : '';
      const active = isActiveStatus(o.durum);
      const soldBtnLabel = o.durum === 'Kiralık' ? '✓ Kiralandı Yap' : '✓ Satıldı Yap';
      return `<article class="item" data-idx="${idx}">
        <div class="item-main" data-open="${idx}">
          <div class="item-ph">
            ${u ? `<img src="${esc(u)}" loading="lazy" alt="">` : '<span class="empty-ph">Fotoğraf yok</span>'}
            <span class="st-pill ${stCls}">${esc(o.durum)}</span>
            ${o.oneCikan && active ? '<span class="st-pill vit">★ Vitrin</span>' : ''}
            <span class="ph-cnt">${o.fotograflar ? o.fotograflar.length : 0} foto</span>
          </div>
          <div class="item-b">
            <p class="item-pr">${Number(o.fiyat || 0).toLocaleString('tr-TR')} ₺</p>
            <h3 class="item-t">${esc(o.baslik)}</h3>
            <p class="item-m">${esc(o.semt)}${o.oda ? ' · ' + esc(o.oda) : ''}${o.netM2 ? ' · ' + o.netM2 + ' m²' : ''} · ${esc(o.danisman)}</p>
          </div>
        </div>
        <div class="item-acts">
          <button type="button" data-qact="edit" data-idx="${idx}">Düzenle</button>
          ${active
            ? `<button type="button" class="qa-sold" data-qact="sold" data-idx="${idx}">${soldBtnLabel}</button>`
            : `<button type="button" class="qa-reopen" data-qact="reopen" data-idx="${idx}">↺ Yayına Al</button>`}
          <button type="button" class="qa-del" data-qact="del" data-idx="${idx}" aria-label="İlanı sil">Sil</button>
        </div>
      </article>`;
    }).join('');
  }

  $('#admSearch').addEventListener('input', renderList);
  $('#admStatus').addEventListener('change', renderList);
  $('#admList').addEventListener('click', e => {
    const qbtn = e.target.closest('button[data-qact]');
    if (qbtn) {
      e.stopPropagation();
      const idx = +qbtn.dataset.idx;
      const act = qbtn.dataset.qact;
      if (act === 'edit') return openEditor(idx);
      if (act === 'sold') return quickMarkSold(idx);
      if (act === 'reopen') return quickReopen(idx);
      if (act === 'del') return confirmDeleteListing(idx);
      return;
    }
    const main = e.target.closest('[data-open]');
    if (main) openEditor(+main.dataset.open);
  });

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
    renderList();
    showToast(`"${o.baslik}" ${targetStatus} arşivine alındı${trimmed > 0 ? ` (${trimmed} ek galeri fotoğrafı temizlenecek)` : ''}.`);
  }

  function quickReopen(idx) {
    const o = LISTINGS[idx];
    if (!o) return;
    o.durum = o.durum === 'Kiralandı' ? 'Kiralık' : 'Satılık';
    markDirty();
    renderList();
    showToast(`"${o.baslik}" tekrar aktif listeye alındı.`);
  }

  function confirmDeleteListing(idx, fromModal) {
    const o = LISTINGS[idx];
    if (!o) return;
    const fCnt = o.fotograflar ? o.fotograflar.length : 0;
    askConfirm(
      'İlanı Kalıcı Olarak Sil',
      `"${o.baslik}" ilanı, sayfa bağlantısı (/ilan/${o.slug}/) ve ${fCnt} fotoğrafı yayına aldığınızda sunucudan tamamen silinecek. Onaylıyor musunuz?`,
      'Kalıcı Olarak Sil',
      () => {
        LISTINGS.splice(idx, 1);
        LISTINGS.forEach((x, i) => { x.sira = i + 1; });
        if (fromModal) closeEditor();
        markDirty();
        renderList();
        showToast('İlan silindi. Canlı siteden kaldırmak için "Yayına Al" butonuna basın.');
      }
    );
  }

  function renderDraftPhotos() {
    const box = $('#edPhotos');
    if (!draftPhotos.length) {
      box.innerHTML = '<div style="grid-column:1/-1;padding:18px;text-align:center;color:var(--grey);font-size:13px">Henüz fotoğraf yok. Aşağıdan telefon kamerası veya galeriden fotoğraf ekleyebilirsiniz.</div>';
      return;
    }
    box.innerHTML = draftPhotos.map((rel, i) => {
      const u = resolveImgUrl(rel);
      return `<div class="pcard ${i === 0 ? 'is-cover' : ''}">
        <div class="pcard-img">
          <img src="${esc(u)}" alt="">
          ${i === 0 ? '<span class="cov-tag">KAPAK FOTOĞRAFI</span>' : ''}
        </div>
        <div class="pcard-acts">
          ${i > 0 ? `<button type="button" class="mk-cov" data-act="cover" data-i="${i}">★ Kapak Yap</button>` : ''}
          ${i > 0 ? `<button type="button" data-act="left" data-i="${i}" aria-label="Öne taşı">←</button>` : ''}
          ${i < draftPhotos.length - 1 ? `<button type="button" data-act="right" data-i="${i}" aria-label="Sona taşı">→</button>` : ''}
          <button type="button" class="del" data-act="del" data-i="${i}">Sil</button>
        </div>
      </div>`;
    }).join('');
  }

  $('#edPhotos').addEventListener('click', e => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    const i = +b.dataset.i;
    if (act === 'cover') {
      const [picked] = draftPhotos.splice(i, 1);
      draftPhotos.unshift(picked);
    } else if (act === 'left' && i > 0) {
      [draftPhotos[i - 1], draftPhotos[i]] = [draftPhotos[i], draftPhotos[i - 1]];
    } else if (act === 'right' && i < draftPhotos.length - 1) {
      [draftPhotos[i + 1], draftPhotos[i]] = [draftPhotos[i], draftPhotos[i + 1]];
    } else if (act === 'del') {
      draftPhotos.splice(i, 1);
    }
    renderDraftPhotos();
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

  async function compressImage(file, maxDim, quality) {
    const loaded = await loadImageSource(file);
    try {
      const scale = Math.min(1, maxDim / Math.max(loaded.w, loaded.h));
      const w = Math.max(1, Math.round(loaded.w * scale));
      const h = Math.max(1, Math.round(loaded.h * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(loaded.src, 0, 0, w, h);

      let dataUrl = canvas.toDataURL('image/webp', quality);
      let ext = 'webp';
      // Fallback to JPEG if older mobile WebKit returned uncompressed PNG instead of WebP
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

  $('#edFileInput').addEventListener('change', async e => {
    const files = [...(e.target.files || [])];
    if (!files.length) return;
    let totalBytes = 0;
    for (let i = 0; i < files.length; i++) {
      $('#edPhStatus').textContent = `${i + 1} / ${files.length} fotoğraf optimize ediliyor...`;
      try {
        const id = `${Date.now()}_${Math.floor(100 + Math.random() * 899)}`;
        const full = await compressImage(files[i], 1440, 0.82);
        const sm = await compressImage(files[i], 640, 0.78);
        const fullRel = `medya/ilanlar/${id}.${full.ext}`;
        const smRel = `medya/ilanlar/${id}-sm.${sm.ext}`;
        pendingBlobs.set(fullRel, { base64: full.base64, dataUrl: full.dataUrl, bytes: full.bytes });
        pendingBlobs.set(smRel, { base64: sm.base64, dataUrl: sm.dataUrl, bytes: sm.bytes });
        MEDIA_META[fullRel] = { w: full.w, h: full.h, sm: smRel, smW: sm.w, smH: sm.h };
        draftPhotos.push(fullRel);
        totalBytes += full.bytes + sm.bytes;
      } catch (err) {
        showToast('Fotoğraf işlenemedi: ' + err.message);
      }
    }
    e.target.value = '';
    const kb = Math.round(totalBytes / 1024);
    $('#edPhStatus').textContent = `✓ ${files.length} fotoğraf sıkıştırıldı (${kb} KB)`;
    renderDraftPhotos();
  });

  function cleanTurkishText(str, isTitle) {
    let s = String(str || '')
      .replace(/[‼️❗❕🔥💥⚡️🏡🌊📐🚗✨⭐️🎯📍📞✅☑️👉➡️•]+/gu, ' ')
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

  $('#btnCleanText').addEventListener('click', () => {
    $('#edBaslik').value = cleanTurkishText($('#edBaslik').value, true);
    $('#edAciklama').value = cleanTurkishText($('#edAciklama').value, false);
    showToast('Başlık ve açıklama kurumsal dile çevrildi.');
  });

  function openEditor(idx) {
    editingIdx = idx;
    const isNew = idx === -1;
    const o = isNew ? {
      sira: 0, slug: '', durum: 'Satılık', tip: 'Daire', oneCikan: false,
      baslik: '', fiyat: 0, paraBirimi: 'TRY', ilce: 'Kadıköy', semt: 'Caddebostan',
      oda: '3+1', netM2: null, brutM2: null, banyo: 2, bulunduguKat: '', katSayisi: '',
      binaYasi: '', isitma: 'Doğalgaz Kombi', otopark: 'Açık ve Kapalı Otopark',
      balkon: true, teras: false, asansor: true, krediyeUygun: true, tapuDurumu: 'Kat Mülkiyetli',
      aidat: null, denizManzarasi: false, tarih: new Date().toISOString().slice(0, 10),
      danisman: 'Serdar Yaşar Şapoğlu', danismanTel: '05335673720', aciklama: '', kapak: '', fotograflar: []
    } : LISTINGS[idx];

    $('#edHeader').textContent = isNew ? 'Yeni İlan Ekle' : o.baslik;
    draftDurum = o.durum || 'Satılık';
    draftPhotos = [...(o.fotograflar || [])];
    $('#edVitrin').checked = !!o.oneCikan;
    $('#edTrimSold').checked = true;
    $('#edDelete').style.display = isNew ? 'none' : 'inline-flex';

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
    $('#edPhStatus').textContent = '';
    $('#edSlugInfo').textContent = o.slug ? `Sayfa adresi: /ilan/${o.slug}/` : 'Sayfa adresi başlığa göre otomatik oluşturulur';

    renderDurumPills();
    renderDraftPhotos();
    $('#edModal').classList.add('open');
    $('#edModal .sh-b').scrollTop = 0;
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
      if ($('#confirmModal').classList.contains('open')) return closeConfirm();
      closeEditor();
      $('#ghModal').classList.remove('open');
      syncBodyLock();
    }
  });
  $('#btnNew').addEventListener('click', () => openEditor(-1));

  $('#edSave').addEventListener('click', () => {
    const baslik = $('#edBaslik').value.trim();
    if (!baslik) { showToast('Lütfen ilan başlığını girin.'); return; }
    const selOpt = $('#edDanisman').selectedOptions[0];
    const danTel = selOpt ? selOpt.dataset.tel : '05335673720';

    const existing = editingIdx >= 0 ? LISTINGS[editingIdx] : null;
    let slug = existing ? existing.slug : slugify(baslik);
    if (!existing) {
      const taken = new Set(LISTINGS.map(x => x.slug));
      if (taken.has(slug)) slug += `-${Math.floor(10 + Math.random() * 89)}`;
    }

    let finalPhotos = [...draftPhotos];
    if (isClosedStatus(draftDurum) && $('#edTrimSold').checked && finalPhotos.length > 1) {
      finalPhotos = [finalPhotos[0]];
    }

    const updated = {
      ...(existing || {}),
      sira: existing ? existing.sira : 1,
      slug,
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
    renderList();
    showToast('Değişiklik kaydedildi. Canlıya almak için "Yayına Al" butonuna dokunun.');
  });

  /* Bulk Archive Maintenance Tools */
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

  const loadGH = () => {
    try { return JSON.parse(localStorage.getItem('mx-gh-cfg') || '{}'); } catch { return {}; }
  };
  $('#btnSettings').addEventListener('click', () => {
    const cfg = loadGH();
    $('#ghRepo').value = cfg.repo || 'orkunserhan/maxwell-emlak-onizleme';
    $('#ghBranch').value = cfg.branch || 'main';
    $('#ghToken').value = cfg.token || '';
    updateStorageStats();
    $('#ghModal').classList.add('open');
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

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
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
      const lbl = busy ? 'Yayınlanıyor...' : 'Değişiklikleri Yayına Al';
      $('#btnPublish').textContent = lbl;
      $('#btnMobPublish').textContent = busy ? 'Yayınlanıyor...' : 'Yayına Al';
    };
    setPubBusy(true);

    try {
      const refRes = await fetch(`${apiBase}/git/ref/heads/${cfg.branch}`, { headers });
      if (!refRes.ok) throw new Error(`GitHub yetkisi doğrulanamadı (${refRes.status})`);
      const refData = await refRes.json();
      const baseCommitSha = refData.object.sha;

      const commitRes = await fetch(`${apiBase}/git/commits/${baseCommitSha}`, { headers });
      const commitData = await commitRes.json();
      const baseTreeSha = commitData.tree.sha;

      // Fetch recursive tree so we only send sha:null for files actually present in repo
      const treeListRes = await fetch(`${apiBase}/git/trees/${baseTreeSha}?recursive=1`, { headers });
      const existingRepoPaths = new Set();
      if (treeListRes.ok) {
        const treeListData = await treeListRes.json();
        for (const item of (treeListData.tree || [])) {
          if (item.type === 'blob') existingRepoPaths.add(item.path);
        }
      }

      // Prune unreferenced entries from MEDIA_META before saving
      const refs = getReferencedMediaSet();
      const cleanedMeta = {};
      for (const [k, v] of Object.entries(MEDIA_META)) {
        if (!k.startsWith('medya/ilanlar/') || refs.has(k)) cleanedMeta[k] = v;
      }
      MEDIA_META = cleanedMeta;

      const treeItems = [];

      // 1. Upload only newly added blobs that are STILL referenced
      for (const [relPath, obj] of pendingBlobs.entries()) {
        const isStillUsed = refs.has(relPath) || [...refs].some(r => MEDIA_META[r]?.sm === relPath);
        if (!isStillUsed) continue;
        const bRes = await fetch(`${apiBase}/git/blobs`, {
          method: 'POST', headers,
          body: JSON.stringify({ content: obj.base64, encoding: 'base64' })
        });
        if (!bRes.ok) throw new Error('Fotoğraf yüklenemedi: ' + relPath);
        const bData = await bRes.json();
        treeItems.push({ path: relPath, mode: '100644', type: 'blob', sha: bData.sha });
      }

      // 2. Delete removed/orphan media files directly from GitHub tree (sha: null)
      const removedFiles = getRemovedRepoFiles();
      for (const remPath of removedFiles) {
        if (existingRepoPaths.has(remPath)) {
          treeItems.push({ path: remPath, mode: '100644', type: 'blob', sha: null });
        }
      }

      // 3. Commit updated data/ilanlar.json and data/medya-meta.json
      for (const [p, contentStr] of [
        ['data/ilanlar.json', JSON.stringify(LISTINGS, null, 2) + '\n'],
        ['data/medya-meta.json', JSON.stringify(MEDIA_META, null, 2) + '\n']
      ]) {
        const bRes = await fetch(`${apiBase}/git/blobs`, {
          method: 'POST', headers,
          body: JSON.stringify({ content: utf8ToBase64(contentStr), encoding: 'base64' })
        });
        const bData = await bRes.json();
        treeItems.push({ path: p, mode: '100644', type: 'blob', sha: bData.sha });
      }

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

      const uRes = await fetch(`${apiBase}/git/refs/heads/${cfg.branch}`, {
        method: 'PATCH', headers,
        body: JSON.stringify({ sha: cData.sha })
      });
      if (!uRes.ok) throw new Error('Dal güncellenemedi.');

      // Refresh baseline snapshot
      pendingBlobs.clear();
      changeCount = 0;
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

      setPubBusy(false);
      $('#btnPublish').disabled = true;
      $('#dirtyBanner').classList.remove('on');
      $('#mobPubBar').classList.remove('on');
      updateStorageStats();
      showToast('✓ Yayınlandı! Otomatik sayfa ve medya derlemesi başladı (~45 sn içinde sitede aktif olur).');
    } catch (err) {
      setPubBusy(false);
      showToast('Hata: ' + err.message);
    }
  }

  $('#btnPublish').addEventListener('click', publishToGitHub);
  $('#btnPublish2').addEventListener('click', publishToGitHub);
  $('#btnMobPublish').addEventListener('click', publishToGitHub);

  init();
})();
