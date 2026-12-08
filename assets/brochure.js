/* Maxwell Emlak — Zero-Dependency Studio A4 PDF Portfolio Brochure Generator */
(() => {
  const W = 1654; // 200 DPI A4 width
  const H = 2339; // 200 DPI A4 height
  const PAD = 92;
  const CW = W - PAD * 2;

  function loadImg(src) {
    return new Promise(resolve => {
      if (!src) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawCoverImg(ctx, img, x, y, w, h, r) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, r);
    ctx.clip();
    if (!img) {
      ctx.fillStyle = '#EAECEF';
      ctx.fillRect(x, y, w, h);
      ctx.restore();
      return;
    }
    const iw = img.naturalWidth || img.width || w;
    const ih = img.naturalHeight || img.height || h;
    const scale = Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = x + (w - dw) / 2;
    const dy = y + (h - dh) / 2;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
  }

  function wrapLines(ctx, text, maxWidth, maxLines) {
    const paragraphs = String(text || '').replace(/\r/g, '').split(/\n+/).map(s => s.trim()).filter(Boolean);
    const lines = [];
    let truncated = false;
    for (let p = 0; p < paragraphs.length; p++) {
      const words = paragraphs[p].split(/\s+/);
      let cur = '';
      for (let wi = 0; wi < words.length; wi++) {
        const word = words[wi];
        const test = cur ? `${cur} ${word}` : word;
        if (ctx.measureText(test).width <= maxWidth || !cur) {
          cur = test;
        } else {
          lines.push(cur);
          cur = word;
          if (maxLines && lines.length >= maxLines) {
            truncated = true;
            cur = '';
            break;
          }
        }
      }
      if (cur) {
        if (!maxLines || lines.length < maxLines) lines.push(cur);
        else truncated = true;
      }
      if (maxLines && lines.length >= maxLines) {
        if (p < paragraphs.length - 1) truncated = true;
        break;
      }
      if (p < paragraphs.length - 1 && (!maxLines || lines.length < maxLines)) {
        lines.push('');
      }
    }
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    if (truncated && lines.length > 0 && !lines[lines.length - 1].endsWith('.')) {
      lines[lines.length - 1] = lines[lines.length - 1].replace(/[,.:\s]+$/, '') + '…';
    }
    return lines;
  }

  // Encodes a JPEG Uint8Array into a genuine, standards-compliant single-page A4 PDF 1.4 Blob
  function jpegBytesToPdfBlob(jpegBytes, imgW, imgH) {
    const enc = new TextEncoder();
    const chunks = [];
    let offset = 0;
    const offsets = [0];

    const pushStr = s => {
      const b = enc.encode(s);
      chunks.push(b);
      offset += b.length;
    };
    const pushBytes = b => {
      chunks.push(b);
      offset += b.length;
    };
    const startObj = id => {
      offsets[id] = offset;
      pushStr(`${id} 0 obj\n`);
    };

    pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    const ptW = '595.28';
    const ptH = '841.89';
    const contentStream = `q ${ptW} 0 0 ${ptH} 0 0 cm /Im0 Do Q\n`;

    startObj(1);
    pushStr(`<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);

    startObj(2);
    pushStr(`<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n`);

    startObj(3);
    pushStr(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);

    startObj(4);
    pushStr(`<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`);
    pushBytes(jpegBytes);
    pushStr(`\nendstream\nendobj\n`);

    startObj(5);
    const contentBytes = enc.encode(contentStream);
    pushStr(`<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr(`endstream\nendobj\n`);

    const xrefOffset = offset;
    pushStr(`xref\n0 6\n0000000000 65535 f \n`);
    for (let i = 1; i <= 5; i++) {
      pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

    return new Blob(chunks, { type: 'application/pdf' });
  }

  function dataUrlToUint8(dataUrl) {
    const bin = atob(dataUrl.split(',')[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  function fmtTelPretty(t) {
    const c = String(t || '').replace(/\D/g, '').replace(/^0/, '90');
    return c.length === 12 ? `+${c.slice(0, 2)} ${c.slice(2, 5)} ${c.slice(5, 8)} ${c.slice(8, 10)} ${c.slice(10, 12)}` : t;
  }

  async function generateBrochurePdf(item, opts = {}) {
    const base = opts.base || window.SITE_BASE || '/';
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch {}
    }

    const fontStack = `'Geist', system-ui, -apple-system, 'Segoe UI', sans-serif`;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#E62236';
    ctx.fillRect(0, 0, W, 12);

    const photoUrls = (item.photoUrls || []).slice(0, 4);
    const [logoImg, agentImg, ...loadedPhotos] = await Promise.all([
      loadImg(opts.logoUrl || `${base}maxwell-logo.svg`),
      loadImg(item.danismanGorsel || ''),
      ...photoUrls.map(u => loadImg(u))
    ]);
    const validPhotos = loadedPhotos.filter(Boolean);

    // 1. HEADER BAND
    if (logoImg) {
      const lw = 290;
      const lh = Math.round(lw * ((logoImg.naturalHeight || 38) / (logoImg.naturalWidth || 198)));
      ctx.drawImage(logoImg, PAD, 62, lw, lh);
    } else {
      ctx.fillStyle = '#16181C';
      ctx.font = `700 38px ${fontStack}`;
      ctx.fillText('MAXWELL EMLAK', PAD, 102);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = '#E62236';
    ctx.font = `700 18px ${fontStack}`;
    ctx.fillText('PORTFÖY SUNUM DOSYASI', W - PAD, 80);
    ctx.fillStyle = '#696C73';
    ctx.font = `500 17px ${fontStack}`;
    const todayStr = new Date().toLocaleDateString('tr-TR');
    ctx.fillText(`Yetki Belgesi No: ${opts.yetkiBelgeNo || '3410330'}  ·  ${todayStr}`, W - PAD, 110);
    ctx.textAlign = 'left';

    ctx.strokeStyle = '#E6E7EA';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(PAD, 154);
    ctx.lineTo(W - PAD, 154);
    ctx.stroke();

    // 2. PHOTO SHOWCASE GRID
    const galTop = 182;
    if (validPhotos.length >= 4) {
      drawCoverImg(ctx, validPhotos[0], PAD, galTop, CW, 568, 16);
      const subGap = 18;
      const subW = (CW - subGap * 2) / 3;
      for (let i = 0; i < 3; i++) {
        drawCoverImg(ctx, validPhotos[i + 1], PAD + i * (subW + subGap), galTop + 586, subW, 246, 12);
      }
    } else if (validPhotos.length === 3) {
      drawCoverImg(ctx, validPhotos[0], PAD, galTop, CW, 568, 16);
      const subGap = 18;
      const subW = (CW - subGap) / 2;
      drawCoverImg(ctx, validPhotos[1], PAD, galTop + 586, subW, 246, 12);
      drawCoverImg(ctx, validPhotos[2], PAD + subW + subGap, galTop + 586, subW, 246, 12);
    } else if (validPhotos.length === 2) {
      const halfGap = 18;
      const halfW = (CW - halfGap) / 2;
      drawCoverImg(ctx, validPhotos[0], PAD, galTop, halfW, 832, 16);
      drawCoverImg(ctx, validPhotos[1], PAD + halfW + halfGap, galTop, halfW, 832, 16);
    } else if (validPhotos.length === 1) {
      drawCoverImg(ctx, validPhotos[0], PAD, galTop, CW, 832, 16);
    } else {
      roundRectPath(ctx, PAD, galTop, CW, 832, 18);
      ctx.fillStyle = '#16181C';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.font = `600 34px ${fontStack}`;
      ctx.fillText('ÖZEL PORTFÖY SUNUMU', W / 2, galTop + 395);
      ctx.fillStyle = '#A0A4AE';
      ctx.font = `400 23px ${fontStack}`;
      ctx.fillText('Detaylı görsel dosyası ve yerinde inceleme için danışmanımızla iletişime geçebilirsiniz.', W / 2, galTop + 445);
      ctx.textAlign = 'left';
    }

    // 3. LOCATION BADGE, TITLE & PRICE BLOCK
    const badgeTxt = `${String(item.durum || 'Satılık').toLocaleUpperCase('tr')} ${String(item.tip || 'GAYRİMENKUL').toLocaleUpperCase('tr')}  ·  ${String(item.semt || '').toLocaleUpperCase('tr')}, ${String(item.ilce || 'İSTANBUL').toLocaleUpperCase('tr')}`;
    ctx.font = `700 17px ${fontStack}`;
    const bw = ctx.measureText(badgeTxt).width + 32;
    roundRectPath(ctx, PAD, 1052, bw, 38, 19);
    ctx.fillStyle = '#FDF2F3';
    ctx.fill();
    ctx.fillStyle = '#E62236';
    ctx.fillText(badgeTxt, PAD + 16, 1077);

    const priceStr = item.fiyat ? Number(item.fiyat).toLocaleString('tr-TR') + ' ' + ({ USD: '$', EUR: '€' }[item.paraBirimi] || '₺') : 'Fiyat Sorunuz';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#696C73';
    ctx.font = `600 17px ${fontStack}`;
    ctx.fillText(item.durum === 'Kiralık' ? 'AYLIK KİRA BEDELİ' : 'PORTFÖY DEĞERİ', W - PAD, 1080);
    ctx.fillStyle = '#16181C';
    ctx.font = `700 46px ${fontStack}`;
    ctx.fillText(priceStr, W - PAD, 1138);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#16181C';
    ctx.font = `600 38px ${fontStack}`;
    const titleLines = wrapLines(ctx, item.baslik || 'Gayrimenkul Portföyü', 950, 2);
    titleLines.forEach((ln, idx) => {
      ctx.fillText(ln, PAD, 1138 + idx * 48);
    });

    // 4. KEY ARCHITECTURAL SPECS STRIP
    const specTop = 1228;
    const specGap = 18;
    const specW = (CW - specGap * 3) / 4;
    const areaVal = item.netM2 && item.brutM2
      ? `${item.netM2} / ${item.brutM2} m²`
      : item.netM2 ? `${item.netM2} m² Net` : item.brutM2 ? `${item.brutM2} m² Brüt` : '-';
    const floorVal = item.bulunduguKat
      ? `${item.bulunduguKat}${item.katSayisi ? ' / ' + item.katSayisi + '. Kat' : '. Kat'}`
      : (item.katSayisi ? `${item.katSayisi} Katlı` : '-');
    const ageVal = item.binaYasi === '0' ? 'Sıfır Bina' : (item.binaYasi || '-');

    const kpis = [
      ['ODA PLANI', item.oda || item.tip || '-'],
      ['NET / BRÜT ALAN', areaVal],
      ['KAT BİLGİSİ', floorVal],
      ['BİNA YAŞI', ageVal]
    ];
    kpis.forEach(([lbl, val], i) => {
      const sx = PAD + i * (specW + specGap);
      roundRectPath(ctx, sx, specTop, specW, 122, 14);
      ctx.fillStyle = '#F6F7F9';
      ctx.fill();
      ctx.strokeStyle = '#E6E7EA';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#696C73';
      ctx.font = `600 15px ${fontStack}`;
      ctx.fillText(lbl, sx + 22, specTop + 42);

      ctx.fillStyle = '#16181C';
      ctx.font = `600 25px ${fontStack}`;
      const vLines = wrapLines(ctx, String(val), specW - 40, 1);
      ctx.fillText(vLines[0] || '-', sx + 22, specTop + 86);
    });

    // 5. TWO-COLUMN DETAILS & DESCRIPTION
    const bodyTop = 1396;
    const leftW = 876;
    const rightX = PAD + leftW + 46;
    const rightW = CW - leftW - 46;

    ctx.fillStyle = '#16181C';
    ctx.font = `700 21px ${fontStack}`;
    ctx.fillText('PORTFÖY AÇIKLAMASI', PAD, bodyTop + 24);

    ctx.fillStyle = '#363940';
    ctx.font = `400 21px ${fontStack}`;
    const descFallback = `${item.semt || 'Kadıköy'} bölgesinde yer alan bu ${item.oda || ''} ${(item.tip || 'gayrimenkul').toLocaleLowerCase('tr')}, konumu ve mimari planıyla öne çıkmaktadır.`;
    const descLines = wrapLines(ctx, item.aciklama || descFallback, leftW, 12);
    let dy = bodyTop + 68;
    for (const ln of descLines) {
      if (ln === '') {
        dy += 16;
      } else {
        ctx.fillText(ln, PAD, dy);
        dy += 33;
      }
    }

    const feats = [];
    if (item.denizManzarasi) feats.push('Deniz Manzaralı');
    if (item.teras) feats.push('Teras');
    if (item.balkon) feats.push('Balkon');
    if (item.asansor) feats.push('Asansör');
    if (item.otopark && item.otopark !== 'Yok') feats.push(item.otopark);
    if (item.krediyeUygun) feats.push('Krediye Uygun');

    if (feats.length) {
      let fx = PAD;
      let fy = Math.min(1940, Math.max(dy + 20, 1860));
      ctx.font = `600 17px ${fontStack}`;
      for (const f of feats) {
        const label = `✓ ${f}`;
        const fw = ctx.measureText(label).width + 28;
        if (fx + fw > PAD + leftW) {
          fx = PAD;
          fy += 46;
          if (fy > 1985) break;
        }
        roundRectPath(ctx, fx, fy - 26, fw, 36, 18);
        ctx.fillStyle = '#F2F4F7';
        ctx.fill();
        ctx.fillStyle = '#16181C';
        ctx.fillText(label, fx + 14, fy - 2);
        fx += fw + 10;
      }
    }

    const techRows = [
      ['İlan Durumu', item.durum],
      ['Gayrimenkul Tipi', item.tip],
      ['Konum', `${item.ilce || 'Kadıköy'} / ${item.semt || ''}`],
      ['Isıtma Sistemi', item.isitma],
      ['Banyo Sayısı', item.banyo ? String(item.banyo) : ''],
      ['Otopark', item.otopark],
      ['Tapu Durumu', item.tapuDurumu],
      ['Krediye Uygunluk', item.krediyeUygun ? 'Uygun' : ''],
      ['Aidat', item.aidat ? `${Number(item.aidat).toLocaleString('tr-TR')} ₺` : '']
    ].filter(([, v]) => v);

    const cardH = Math.min(585, 86 + techRows.length * 52);
    roundRectPath(ctx, rightX, bodyTop, rightW, cardH, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E6E7EA';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = '#16181C';
    ctx.font = `700 20px ${fontStack}`;
    ctx.fillText('TEKNİK ÖZELLİKLER', rightX + 26, bodyTop + 44);

    techRows.forEach(([k, v], i) => {
      const ry = bodyTop + 92 + i * 50;
      ctx.strokeStyle = '#F1F2F5';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(rightX + 26, ry - 32);
      ctx.lineTo(rightX + rightW - 26, ry - 32);
      ctx.stroke();

      ctx.fillStyle = '#696C73';
      ctx.font = `500 17px ${fontStack}`;
      ctx.fillText(k, rightX + 26, ry);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#16181C';
      ctx.font = `600 17px ${fontStack}`;
      const vTrunc = wrapLines(ctx, String(v), rightW * 0.56, 1)[0] || '';
      ctx.fillText(vTrunc, rightX + rightW - 26, ry);
      ctx.textAlign = 'left';
    });

    // 6. CONSULTANT & MAXWELL OFFICE LUXURY FOOTER CARD
    const footY = 2032;
    const footH = 216;
    roundRectPath(ctx, PAD, footY, CW, footH, 20);
    ctx.fillStyle = '#16181C';
    ctx.fill();

    let textStartX = PAD + 38;
    if (agentImg) {
      const cx = PAD + 98;
      const cy = footY + footH / 2;
      const rad = 64;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      const scale = Math.max((rad * 2) / agentImg.naturalWidth, (rad * 2) / agentImg.naturalHeight);
      const dw = agentImg.naturalWidth * scale;
      const dh = agentImg.naturalHeight * scale;
      ctx.drawImage(agentImg, cx - dw / 2, cy - dh * 0.38, dw, dh);
      ctx.restore();

      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
      textStartX = PAD + 190;
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 28px ${fontStack}`;
    ctx.fillText(item.danisman || 'Maxwell Emlak Ofisi', textStartX, footY + 72);

    ctx.fillStyle = '#A2A6B0';
    ctx.font = `500 19px ${fontStack}`;
    ctx.fillText(item.danismanUnvan || 'Sorumlu Gayrimenkul Danışmanı', textStartX, footY + 104);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `600 25px ${fontStack}`;
    ctx.fillText(fmtTelPretty(item.danismanTel || opts.telefon || '05335673720'), textStartX, footY + 148);

    ctx.fillStyle = '#8E929C';
    ctx.font = `400 17px ${fontStack}`;
    ctx.fillText(opts.adres || 'Ressam Vecihi Bereketoğlu Sok. Fardan Apt. No:7 Caddebostan, Kadıköy / İstanbul', textStartX, footY + 184);

    const boxW = 420;
    const boxX = W - PAD - boxW - 30;
    roundRectPath(ctx, boxX, footY + 38, boxW, 140, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();

    ctx.fillStyle = '#E62236';
    ctx.font = `700 15px ${fontStack}`;
    ctx.fillText('ONLINE İLAN & DETAYLAR', boxX + 24, footY + 76);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `600 20px ${fontStack}`;
    ctx.fillText('maxwellemlak.com', boxX + 24, footY + 112);

    ctx.fillStyle = '#A2A6B0';
    ctx.font = `400 15px ${fontStack}`;
    const slugShort = item.slug ? `/ilan/${item.slug.slice(0, 34)}${item.slug.length > 34 ? '…' : ''}/` : '/ilanlar/';
    ctx.fillText(slugShort, boxX + 24, footY + 144);

    const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.90);
    const jpegBytes = dataUrlToUint8(jpegDataUrl);
    const pdfBlob = jpegBytesToPdfBlob(jpegBytes, W, H);
    const fileName = `Maxwell-Emlak-${(item.slug || 'Portfoy').slice(0, 48)}.pdf`;

    return { blob: pdfBlob, fileName };
  }

  async function downloadBrochure(item, opts = {}, triggerBtn = null) {
    const origHtml = triggerBtn ? triggerBtn.innerHTML : '';
    const isCompact = triggerBtn && triggerBtn.textContent.trim().length <= 6;
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = isCompact ? '...' : 'PDF Hazırlanıyor...';
    }
    try {
      const { blob, fileName } = await generateBrochurePdf(item, opts);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      if (triggerBtn) {
        triggerBtn.textContent = isCompact ? '✓ PDF' : '✓ PDF Broşür İndirildi';
        setTimeout(() => {
          triggerBtn.disabled = false;
          triggerBtn.innerHTML = origHtml;
        }, 2200);
      }
      return { ok: true, fileName, size: blob.size };
    } catch (err) {
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.innerHTML = origHtml;
      }
      throw err;
    }
  }

  window.MaxwellBrochure = { generateBrochurePdf, downloadBrochure };

  document.addEventListener('DOMContentLoaded', () => {
    const data = window.LISTING_BROCHURE_DATA;
    if (!data) return;
    const pdfBtn = document.getElementById('btnPdfBrochure');
    if (pdfBtn) {
      pdfBtn.addEventListener('click', () => {
        downloadBrochure(data.item, data.opts, pdfBtn);
      });
    }
    const printBtn = document.getElementById('btnPrintBrochure');
    if (printBtn) {
      printBtn.addEventListener('click', () => window.print());
    }
  });
})();
