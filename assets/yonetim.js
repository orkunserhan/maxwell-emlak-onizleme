(() => {
  const BASE = window.SITE_BASE || '/';
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const slugify = s => String(s || '').toLocaleLowerCase('tr')
    .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
    .replace(/ı/g, 'i').replace(/i̇/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  let LISTINGS = [];
  let MEDIA_META = {};
  const pendingBlobs = new Map(); // relPath -> { base64, dataUrl }
  let editingIdx = -1;
  let draftPhotos = [];
  let draftDurum = 'Satılık';

  const DURUMLAR = ['Satılık', 'Projeden', 'Kiralık', 'Satıldı', 'Kiralandı', 'Taslak'];

  function showToast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._tm);
    t._tm = setTimeout(() => t.classList.remove('show'), 3600);
  }

  function markDirty() {
    $('#btnPublish').disabled = false;
    $('#dirtyBanner').classList.add('on');
    const nUp = pendingBlobs.size ? ` (${pendingBlobs.size / 2} yeni fotoğraf eklendi)` : '';
    $('#dirtyTxt').textContent = `Kaydedilmemiş değişiklikleriniz var${nUp}. "Yayına Al" ile siteyi güncelleyebilirsiniz.`;
  }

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
      renderList();
    } catch (e) {
      showToast('Veri dosyası okunamadı: ' + e.message);
    }
  }

  function renderList() {
    const q = ($('#admSearch').value || '').toLocaleLowerCase('tr').trim();
    const st = $('#admStatus').value;
    const filtered = LISTINGS.map((o, idx) => ({ o, idx })).filter(({ o }) => {
      if (st === '') { if (!['Satılık', 'Projeden', 'Kiralık'].includes(o.durum)) return false; }
      else if (st === 'VITRIN') { if (!o.oneCikan) return false; }
      else if (st === 'SOLD') { if (o.durum !== 'Satıldı' && o.durum !== 'Kiralandı') return false; }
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
      const stCls = o.durum === 'Kiralık' ? 'kir' : (o.durum === 'Satıldı' || o.durum === 'Kiralandı') ? 'sold' : '';
      return `<article class="item" data-idx="${idx}">
        <div class="item-ph">
          ${u ? `<img src="${esc(u)}" loading="lazy" alt="">` : '<span class="empty-ph">Fotoğraf yok</span>'}
          <span class="st-pill ${stCls}">${esc(o.durum)}</span>
          ${o.oneCikan ? '<span class="st-pill vit">★ Vitrin</span>' : ''}
          <span class="ph-cnt">${o.fotograflar ? o.fotograflar.length : 0} foto</span>
        </div>
        <div class="item-b">
          <p class="item-pr">${Number(o.fiyat || 0).toLocaleString('tr-TR')} ₺</p>
          <h3 class="item-t">${esc(o.baslik)}</h3>
          <p class="item-m">${esc(o.semt)}${o.oda ? ' · ' + esc(o.oda) : ''}${o.netM2 ? ' · ' + o.netM2 + ' m²' : ''} · ${esc(o.danisman)}</p>
        </div>
      </article>`;
    }).join('');
  }

  $('#admSearch').addEventListener('input', renderList);
  $('#admStatus').addEventListener('change', renderList);
  $('#admList').addEventListener('click', e => {
    const card = e.target.closest('.item[data-idx]');
    if (card) openEditor(+card.dataset.idx);
  });

  function renderDraftPhotos() {
    const box = $('#edPhotos');
    if (!draftPhotos.length) {
      box.innerHTML = '<div style="grid-column:1/-1;padding:18px;text-align:center;color:var(--grey);font-size:13px">Henüz fotoğraf eklenmemiş. Aşağıdan fotoğraf yükleyebilirsiniz.</div>';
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
          ${i > 0 ? `<button type="button" data-act="left" data-i="${i}" title="Öne taşı">←</button>` : ''}
          ${i < draftPhotos.length - 1 ? `<button type="button" data-act="right" data-i="${i}" title="Sona taşı">→</button>` : ''}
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
    renderDurumPills();
  });

  async function imageFileToWebP(file, maxDim, quality) {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bmp, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/webp', quality);
    const base64 = dataUrl.split(',')[1];
    return { w, h, dataUrl, base64 };
  }

  $('#edFileInput').addEventListener('change', async e => {
    const files = [...(e.target.files || [])];
    if (!files.length) return;
    $('#edPhStatus').textContent = `${files.length} fotoğraf işleniyor...`;
    for (const f of files) {
      try {
        const id = `${Date.now()}_${Math.floor(100 + Math.random() * 899)}`;
        const fullRel = `medya/ilanlar/${id}.webp`;
        const smRel = `medya/ilanlar/${id}-sm.webp`;
        const full = await imageFileToWebP(f, 1440, 0.82);
        const sm = await imageFileToWebP(f, 640, 0.78);
        pendingBlobs.set(fullRel, { base64: full.base64, dataUrl: full.dataUrl });
        pendingBlobs.set(smRel, { base64: sm.base64, dataUrl: sm.dataUrl });
        MEDIA_META[fullRel] = { w: full.w, h: full.h, sm: smRel, smW: sm.w, smH: sm.h };
        draftPhotos.push(fullRel);
      } catch (err) {
        showToast('Fotoğraf işlenemedi: ' + err.message);
      }
    }
    e.target.value = '';
    $('#edPhStatus').textContent = '✓ Fotoğraflar WebP olarak hazırlandı';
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
    $('#edSlugInfo').textContent = o.slug ? `Adres: /ilan/${o.slug}/` : 'Adres başlığa göre otomatik oluşturulur';

    renderDurumPills();
    renderDraftPhotos();
    $('#edModal').classList.add('open');
  }

  function closeEditor() { $('#edModal').classList.remove('open'); }
  $('#edClose').addEventListener('click', closeEditor);
  $('#edCancel').addEventListener('click', closeEditor);
  $('#edModal').addEventListener('click', e => { if (e.target === $('#edModal')) closeEditor(); });
  $('#ghModal').addEventListener('click', e => { if (e.target === $('#ghModal')) $('#ghModal').classList.remove('open'); });
  addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeEditor();
      $('#ghModal').classList.remove('open');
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

    const updated = {
      ...(existing || {}),
      sira: existing ? existing.sira : 1,
      slug,
      durum: draftDurum,
      tip: $('#edTip').value,
      oneCikan: $('#edVitrin').checked,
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
      kapak: draftPhotos[0] || '',
      fotograflar: [...draftPhotos]
    };

    if (editingIdx >= 0) LISTINGS[editingIdx] = updated;
    else {
      LISTINGS.unshift(updated);
      LISTINGS.forEach((x, i) => { x.sira = i + 1; });
    }

    markDirty();
    closeEditor();
    renderList();
    showToast('İlan güncellendi. Yayına almak için üstteki "Değişiklikleri Yayına Al" butonuna basın.');
  });

  function exportJSON() {
    const blob = new Blob([JSON.stringify(LISTINGS, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ilanlar.json';
    a.click();
  }
  $('#btnExport').addEventListener('click', exportJSON);
  $('#btnExport2').addEventListener('click', exportJSON);

  const loadGH = () => {
    try { return JSON.parse(localStorage.getItem('mx-gh-cfg') || '{}'); } catch { return {}; }
  };
  $('#btnSettings').addEventListener('click', () => {
    const cfg = loadGH();
    $('#ghRepo').value = cfg.repo || 'orkunserhan/maxwell-emlak-onizleme';
    $('#ghBranch').value = cfg.branch || 'main';
    $('#ghToken').value = cfg.token || '';
    $('#ghModal').classList.add('open');
  });
  $('#ghClose').addEventListener('click', () => $('#ghModal').classList.remove('open'));
  $('#ghSave').addEventListener('click', () => {
    const cfg = {
      repo: $('#ghRepo').value.trim() || 'orkunserhan/maxwell-emlak-onizleme',
      branch: $('#ghBranch').value.trim() || 'main',
      token: $('#ghToken').value.trim()
    };
    localStorage.setItem('mx-gh-cfg', JSON.stringify(cfg));
    $('#ghModal').classList.remove('open');
    showToast('GitHub bağlantı ayarları kaydedildi.');
  });

  async function publishToGitHub() {
    const cfg = loadGH();
    if (!cfg.token || !cfg.repo) {
      $('#btnSettings').click();
      showToast('Önce GitHub erişim anahtarını girmeniz gerekiyor.');
      return;
    }
    const headers = {
      Authorization: `Bearer ${cfg.token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    };
    const apiBase = `https://api.github.com/repos/${cfg.repo}`;
    $('#btnPublish').disabled = true;
    $('#btnPublish').textContent = 'Yayınlanıyor...';

    try {
      const refRes = await fetch(`${apiBase}/git/ref/heads/${cfg.branch}`, { headers });
      if (!refRes.ok) throw new Error(`GitHub bağlantısı doğrulanamadı (${refRes.status})`);
      const refData = await refRes.json();
      const baseCommitSha = refData.object.sha;

      const commitRes = await fetch(`${apiBase}/git/commits/${baseCommitSha}`, { headers });
      const commitData = await commitRes.json();
      const baseTreeSha = commitData.tree.sha;

      const treeItems = [];
      for (const [relPath, obj] of pendingBlobs.entries()) {
        const bRes = await fetch(`${apiBase}/git/blobs`, {
          method: 'POST', headers,
          body: JSON.stringify({ content: obj.base64, encoding: 'base64' })
        });
        if (!bRes.ok) throw new Error('Fotoğraf yüklenemedi: ' + relPath);
        const bData = await bRes.json();
        treeItems.push({ path: relPath, mode: '100644', type: 'blob', sha: bData.sha });
      }

      const utf8ToB64 = str => btoa(unescape(encodeURIComponent(str)));
      for (const [p, contentStr] of [
        ['data/ilanlar.json', JSON.stringify(LISTINGS, null, 2)],
        ['data/medya-meta.json', JSON.stringify(MEDIA_META, null, 2)]
      ]) {
        const bRes = await fetch(`${apiBase}/git/blobs`, {
          method: 'POST', headers,
          body: JSON.stringify({ content: utf8ToB64(contentStr), encoding: 'base64' })
        });
        const bData = await bRes.json();
        treeItems.push({ path: p, mode: '100644', type: 'blob', sha: bData.sha });
      }

      const tRes = await fetch(`${apiBase}/git/trees`, {
        method: 'POST', headers,
        body: JSON.stringify({ base_tree: baseTreeSha, tree: treeItems })
      });
      const tData = await tRes.json();

      const cRes = await fetch(`${apiBase}/git/commits`, {
        method: 'POST', headers,
        body: JSON.stringify({
          message: 'Portföy güncellemesi (Yönetim Paneli)',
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

      pendingBlobs.clear();
      $('#dirtyBanner').classList.remove('on');
      $('#btnPublish').textContent = 'Değişiklikleri Yayına Al';
      showToast('✓ Kaydedildi! Otomatik derleme başladı, ~1 dakika içinde sitede yayında olacak.');
    } catch (err) {
      $('#btnPublish').disabled = false;
      $('#btnPublish').textContent = 'Değişiklikleri Yayına Al';
      showToast('Hata: ' + err.message);
    }
  }

  $('#btnPublish').addEventListener('click', publishToGitHub);
  $('#btnPublish2').addEventListener('click', publishToGitHub);

  init();
})();
