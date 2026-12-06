import fs from 'fs';
import path from 'path';

export function buildYonetimHtml({ BASE, ASSET_VER, site }) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Portföy Yönetimi | ${esc(site.marka)}</title>
<meta name="robots" content="noindex, nofollow">
<link rel="icon" type="image/svg+xml" href="${BASE}medya/favicon.svg">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@300..700&display=swap" rel="stylesheet">
<style>
:root {
  --red: #E62236; --red-d: #C81C2E; --ink: #1D1F23; --ink-2: #3A3C41;
  --grey: #6B6D72; --line: #E5E6E8; --soft: #F5F6F8; --bg: #FFFFFF; --ok: #1E8A5A;
  --font: 'Geist', system-ui, -apple-system, sans-serif;
}
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; min-width: 0; }
body { font: 400 15px/1.55 var(--font); color: var(--ink); background: var(--soft); -webkit-font-smoothing: antialiased; }
button, input, select, textarea { font: inherit; color: inherit; }
button { cursor: pointer; border: 0; background: none; }
select {
  -webkit-appearance: none; appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' fill='none' stroke='%231D1F23' stroke-width='1.7' stroke-linecap='round'%3E%3Cpath d='M1 1.5l5 5 5-5'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 12px center; padding-right: 34px !important;
}
.top {
  position: sticky; top: 0; z-index: 40; background: #fff; border-bottom: 1px solid var(--line);
  padding: 12px clamp(14px, 3vw, 32px); display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
}
.top-l { display: flex; align-items: center; gap: 14px; }
.top-l img { height: 30px; width: auto; }
.badge-adm { background: var(--soft); color: var(--ink-2); font-size: 12px; font-weight: 600; padding: 4px 10px; border-radius: 999px; }
.top-r { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 7px;
  min-height: 40px; padding: 0 16px; border-radius: 999px; font-size: 14px; font-weight: 500;
  transition: background-color .15s ease, opacity .15s ease; white-space: nowrap; text-decoration: none;
}
.btn-red { background: var(--red); color: #fff; }
.btn-red:hover { background: var(--red-d); }
.btn-dark { background: var(--ink); color: #fff; }
.btn-ok { background: var(--ok); color: #fff; }
.btn-line { background: #fff; border: 1px solid var(--line); color: var(--ink); }
.btn:disabled { opacity: .5; cursor: not-allowed; }

.container { max-width: 1380px; margin: 0 auto; padding: 20px clamp(14px, 3vw, 32px) 80px; }
.bar {
  display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-bottom: 16px;
  background: #fff; padding: 12px; border-radius: 12px; border: 1px solid var(--line);
}
.bar input[type="search"] {
  flex: 1 1 240px; min-height: 40px; border: 1px solid var(--line); border-radius: 8px; padding: 0 14px; background: var(--soft); outline: none;
}
.bar input[type="search"]:focus { background: #fff; border-color: var(--ink); }
.bar select { min-height: 40px; border: 1px solid var(--line); border-radius: 8px; padding: 0 12px; background-color: #fff; }

.dirty-banner {
  display: none; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  background: #1D1F23; color: #fff; padding: 12px 18px; border-radius: 12px; margin-bottom: 16px;
}
.dirty-banner.on { display: flex; }

.list { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
.item {
  background: #fff; border: 1px solid var(--line); border-radius: 12px; overflow: hidden;
  display: flex; flex-direction: column; cursor: pointer; transition: box-shadow .2s ease, border-color .2s ease;
}
.item:hover { border-color: #B9BBC0; box-shadow: 0 10px 26px rgba(29,31,35,.07); }
.item-ph { position: relative; aspect-ratio: 16 / 10; background: var(--soft); overflow: hidden; }
.item-ph img { width: 100%; height: 100%; object-fit: cover; display: block; }
.item-ph .empty-ph { position: absolute; inset: 0; display: grid; place-items: center; color: var(--grey); font-size: 13px; }
.st-pill {
  position: absolute; top: 10px; left: 10px; padding: 4px 9px; border-radius: 6px;
  font-size: 11px; font-weight: 600; background: rgba(255,255,255,.94); color: var(--ink);
}
.st-pill.kir { background: var(--red); color: #fff; }
.st-pill.sold { background: #3A3C41; color: #fff; }
.st-pill.vit { left: auto; right: 10px; background: #1D1F23; color: #fff; }
.ph-cnt {
  position: absolute; bottom: 8px; right: 8px; background: rgba(0,0,0,.68); color: #fff;
  font-size: 11px; padding: 3px 8px; border-radius: 999px;
}
.item-b { padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 4px; flex: 1; }
.item-pr { font-weight: 600; font-size: 17px; font-feature-settings: 'tnum'; }
.item-t { font-weight: 500; font-size: 14px; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.item-m { font-size: 12px; color: var(--grey); margin-top: auto; padding-top: 6px; }

/* Editor Modal */
.modal {
  position: fixed; inset: 0; z-index: 90; background: rgba(18,20,24,.55);
  display: none; place-items: center; padding: 16px;
}
.modal.open { display: grid; }
.sheet {
  width: min(980px, 100%); max-height: 92dvh; background: #fff; border-radius: 16px;
  display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,.25);
}
.sh-h { padding: 16px 20px; border-bottom: 1px solid var(--line); display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.sh-h h2 { font-size: 18px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sh-b { flex: 1; overflow-y: auto; padding: 20px; display: flex; flex-direction: column; gap: 22px; }
.sh-f { padding: 14px 20px; border-top: 1px solid var(--line); display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; background: #fff; }

.sec-box { border: 1px solid var(--line); border-radius: 12px; padding: 16px; background: #fff; }
.sec-box h3 { font-size: 15px; font-weight: 600; margin-bottom: 4px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
.sec-box p.hint { font-size: 13px; color: var(--grey); margin-bottom: 14px; }

/* Photo Grid in Editor */
.pgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 12px; }
.pcard { border: 2px solid var(--line); border-radius: 10px; overflow: hidden; background: var(--soft); display: flex; flex-direction: column; }
.pcard.is-cover { border-color: var(--red); }
.pcard-img { position: relative; aspect-ratio: 4 / 3; background: #e8e9ec; }
.pcard-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cov-tag {
  position: absolute; top: 6px; left: 6px; background: var(--red); color: #fff;
  font-size: 10px; font-weight: 700; padding: 3px 7px; border-radius: 4px; letter-spacing: .04em;
}
.pcard-acts { display: flex; gap: 4px; padding: 6px; background: #fff; border-top: 1px solid var(--line); flex-wrap: wrap; }
.pcard-acts button {
  flex: 1; min-height: 30px; font-size: 12px; font-weight: 500; border-radius: 6px;
  background: var(--soft); padding: 0 6px;
}
.pcard-acts button.mk-cov { background: #1D1F23; color: #fff; flex: 1 1 100%; }
.pcard-acts button.del { color: var(--red); }

.upload-zone {
  margin-top: 12px; border: 1.5px dashed #C5C7CD; border-radius: 10px; padding: 16px;
  text-align: center; background: var(--soft); cursor: pointer; display: block;
}
.upload-zone:hover { border-color: var(--ink); background: #EEEEF1; }
.upload-zone input { display: none; }

.fgrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.fg { display: flex; flex-direction: column; gap: 5px; }
.fg.span2 { grid-column: span 2; }
.fg.span3 { grid-column: 1 / -1; }
.fg label { font-size: 12px; font-weight: 600; color: var(--grey); }
.fg input, .fg select, .fg textarea {
  min-height: 42px; border: 1px solid var(--line); border-radius: 8px; padding: 8px 12px; background: #fff; outline: none; width: 100%;
}
.fg textarea { min-height: 130px; resize: vertical; line-height: 1.6; }
.fg input:focus, .fg select:focus, .fg textarea:focus { border-color: var(--ink); }

.checks { display: flex; gap: 16px; flex-wrap: wrap; padding-top: 4px; }
.checks label { display: inline-flex; align-items: center; gap: 7px; font-size: 14px; cursor: pointer; }
.checks input { width: 17px; height: 17px; accent-color: var(--red); }

.status-pills { display: flex; gap: 8px; flex-wrap: wrap; }
.status-pills button {
  min-height: 38px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--line);
  background: #fff; font-size: 13px; font-weight: 500;
}
.status-pills button.active { background: var(--ink); color: #fff; border-color: var(--ink); }

.toast {
  position: fixed; right: 18px; bottom: 18px; z-index: 120; background: #1D1F23; color: #fff;
  padding: 12px 18px; border-radius: 10px; font-size: 14px; box-shadow: 0 10px 28px rgba(0,0,0,.22);
  display: none;
}
.toast.show { display: block; }

@media (max-width: 720px) {
  .modal { padding: 0; }
  .sheet { max-height: 100dvh; height: 100dvh; border-radius: 0; }
  .fgrid { grid-template-columns: 1fr 1fr; }
  .fg.span2 { grid-column: 1 / -1; }
  .pgrid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .top-r { width: 100%; }
  .top-r .btn { flex: 1 1 auto; min-height: 36px; padding: 0 10px; font-size: 12px; }
  .sh-h, .sh-b, .sh-f { padding-inline: 14px; }
}
@media (max-width: 480px) {
  .fgrid { grid-template-columns: 1fr; }
}
</style>
</head>
<body>

<header class="top">
  <div class="top-l">
    <a href="${BASE}"><img src="${BASE}maxwell-logo.svg" alt="Maxwell Emlak"></a>
    <span class="badge-adm">Portföy Yönetimi</span>
  </div>
  <div class="top-r">
    <button type="button" class="btn btn-line" id="btnSettings">GitHub Bağlantısı</button>
    <button type="button" class="btn btn-line" id="btnExport">JSON İndir</button>
    <button type="button" class="btn btn-dark" id="btnNew">+ Yeni İlan</button>
    <button type="button" class="btn btn-ok" id="btnPublish" disabled>Değişiklikleri Yayına Al</button>
  </div>
</header>

<div class="container">
  <div class="dirty-banner" id="dirtyBanner">
    <span id="dirtyTxt">Kaydedilmemiş değişiklikleriniz var.</span>
    <div style="display:flex;gap:8px">
      <button type="button" class="btn btn-line" id="btnExport2" style="color:#1D1F23">Yedek İndir</button>
      <button type="button" class="btn btn-red" id="btnPublish2">GitHub'a Kaydet ve Yayınla</button>
    </div>
  </div>

  <div class="bar">
    <input type="search" id="admSearch" placeholder="İlan başlığı, semt veya danışman ara...">
    <select id="admStatus">
      <option value="">Aktif İlanlar (Satılık / Kiralık / Projeden)</option>
      <option value="ALL">Tüm Kayıtlar</option>
      <option value="Satılık">Sadece Satılık</option>
      <option value="Projeden">Sadece Projeden</option>
      <option value="Kiralık">Sadece Kiralık</option>
      <option value="VITRIN">Vitrin (Öne Çıkanlar)</option>
      <option value="SOLD">Satıldı · Kiralandı (Arşiv)</option>
      <option value="Taslak">Taslak / Gizli</option>
    </select>
    <span id="admCount" style="font-size:13px;color:var(--grey);margin-left:auto"></span>
  </div>

  <div class="list" id="admList"></div>
</div>

<!-- Listing Editor Modal -->
<div class="modal" id="edModal" role="dialog" aria-modal="true">
  <div class="sheet">
    <div class="sh-h">
      <h2 id="edHeader">İlan Düzenle</h2>
      <button type="button" class="btn btn-line" id="edClose" style="min-height:36px;padding:0 12px">Kapat ✕</button>
    </div>
    <div class="sh-b">
      <div class="sec-box">
        <h3>Durum ve Vitrin Ayarı</h3>
        <p class="hint">Satıldı veya Kiralandı seçilen ilanlar otomatik olarak arşive iner.</p>
        <div class="status-pills" id="edDurumPills"></div>
        <div class="checks" style="margin-top:12px">
          <label><input type="checkbox" id="edVitrin"> <b>Ana Sayfa "Öne Çıkan İlanlar" vitrininde göster</b></label>
        </div>
      </div>

      <div class="sec-box">
        <h3>
          <span>Fotoğraflar ve Kapak Seçimi</span>
          <span id="edPhStatus" style="font-size:12px;font-weight:400;color:var(--ok)"></span>
        </h3>
        <p class="hint">İstediğiniz fotoğrafın altındaki <b>"Kapak Yap"</b> butonuna dokunarak vitrin kapağını anında değiştirebilirsiniz. Yeni eklediğiniz fotoğraflar otomatik olarak küçültülüp WebP formatına çevrilir.</p>
        <div class="pgrid" id="edPhotos"></div>
        <label class="upload-zone">
          <input type="file" id="edFileInput" accept="image/*" multiple>
          <b>+ Telefon veya Bilgisayardan Fotoğraf Ekle</b>
          <div style="font-size:12px;color:var(--grey);margin-top:4px">Birden fazla fotoğraf seçebilirsiniz (otomatik WebP sıkıştırma yapılır)</div>
        </label>
      </div>

      <div class="sec-box">
        <h3>
          <span>İlan Bilgileri</span>
          <button type="button" class="btn btn-line" id="btnCleanText" style="min-height:32px;font-size:12px;padding:0 12px">Metni Kurumsallaştır ✨</button>
        </h3>
        <p class="hint">"Metni Kurumsallaştır" butonu tamamı büyük harfli Sahibinden yazılarını, emojileri ve yazım pürüzlerini otomatik düzeltir.</p>
        <div class="fgrid">
          <div class="fg span2"><label>İlan Başlığı</label><input type="text" id="edBaslik"></div>
          <div class="fg"><label>Fiyat (₺)</label><input type="number" id="edFiyat" step="5000"></div>
          <div class="fg"><label>Semt</label><input type="text" id="edSemt" list="semtDatalist"></div>
          <div class="fg"><label>İlçe</label><input type="text" id="edIlce" value="Kadıköy"></div>
          <div class="fg">
            <label>Gayrimenkul Tipi</label>
            <select id="edTip"><option>Daire</option><option>Dubleks</option><option>İşyeri</option><option>Bina</option></select>
          </div>
          <div class="fg"><label>Oda Sayısı (örn. 3+1)</label><input type="text" id="edOda"></div>
          <div class="fg"><label>Net m²</label><input type="number" id="edNet"></div>
          <div class="fg"><label>Brüt m²</label><input type="number" id="edBrut"></div>
          <div class="fg"><label>Bulunduğu Kat</label><input type="text" id="edKat"></div>
          <div class="fg"><label>Toplam Kat Sayısı</label><input type="text" id="edKatSayisi"></div>
          <div class="fg"><label>Bina Yaşı</label><input type="text" id="edYas" placeholder="0, 1-5, 6-10..."></div>
          <div class="fg"><label>Banyo Sayısı</label><input type="number" id="edBanyo"></div>
          <div class="fg"><label>Isıtma</label><input type="text" id="edIsitma" placeholder="Doğalgaz Kombi, Yerden Isıtma..."></div>
          <div class="fg"><label>Otopark</label><input type="text" id="edOtopark" placeholder="Açık ve Kapalı Otopark"></div>
          <div class="fg">
            <label>Danışman</label>
            <select id="edDanisman">
              ${site.danismanlar.map(d => `<option value="${esc(d.ad)}" data-tel="${esc(d.telefon)}">${esc(d.ad)}</option>`).join('')}
              <option value="Maxwell Emlak Ofisi" data-tel="${esc(site.telefon)}">Maxwell Emlak Ofisi</option>
            </select>
          </div>
          <div class="fg"><label>Aidat (₺, boş bırakılabilir)</label><input type="number" id="edAidat"></div>
          <div class="fg"><label>Tapu Durumu</label><input type="text" id="edTapu" placeholder="Kat Mülkiyetli"></div>
          <div class="fg span3">
            <div class="checks">
              <label><input type="checkbox" id="edDeniz"> Deniz manzaralı</label>
              <label><input type="checkbox" id="edBalkon"> Balkon</label>
              <label><input type="checkbox" id="edTeras"> Teras</label>
              <label><input type="checkbox" id="edAsansor"> Asansör</label>
              <label><input type="checkbox" id="edKredi"> Krediye uygun</label>
            </div>
          </div>
          <div class="fg span3"><label>İlan Açıklaması</label><textarea id="edAciklama"></textarea></div>
        </div>
      </div>
    </div>
    <div class="sh-f">
      <span style="font-size:12px;color:var(--grey);align-self:center" id="edSlugInfo"></span>
      <div style="display:flex;gap:8px;margin-left:auto">
        <button type="button" class="btn btn-line" id="edCancel">Vazgeç</button>
        <button type="button" class="btn btn-red" id="edSave">İlanı Güncelle</button>
      </div>
    </div>
  </div>
</div>

<!-- GitHub Settings Modal -->
<div class="modal" id="ghModal" role="dialog" aria-modal="true">
  <div class="sheet" style="max-width:520px">
    <div class="sh-h">
      <h2>GitHub Otomatik Yayın Bağlantısı</h2>
      <button type="button" class="btn btn-line" id="ghClose" style="min-height:36px;padding:0 12px">Kapat ✕</button>
    </div>
    <div class="sh-b">
      <p style="font-size:14px;color:var(--ink-2)">Yaptığınız kapak fotoğrafı, fiyat ve ilan değişikliklerinin tek tıkla GitHub'a yazılıp sitede otomatik yayınlanması için depo bilgilerini bir kez girmeniz yeterlidir (yalnızca bu cihazın tarayıcısında saklanır).</p>
      <div class="fg"><label>GitHub Depo (kullanıcı/depo)</label><input type="text" id="ghRepo" placeholder="orkunserhan/maxwell-emlak-onizleme"></div>
      <div class="fg"><label>Dal (Branch)</label><input type="text" id="ghBranch" value="main"></div>
      <div class="fg"><label>GitHub Erişim Anahtarı (Fine-grained Token)</label><input type="text" id="ghToken" autocomplete="off" spellcheck="false" style="-webkit-text-security:disc" placeholder="github_pat_..."></div>
    </div>
    <div class="sh-f">
      <button type="button" class="btn btn-red" id="ghSave" style="margin-left:auto">Bağlantıyı Kaydet</button>
    </div>
  </div>
</div>

<datalist id="semtDatalist">
  ${site.semtler.map(s => `<option value="${esc(s.ad)}"></option>`).join('')}
</datalist>

<div class="toast" id="toast"></div>

<script>window.SITE_BASE=${JSON.stringify(BASE)};</script>
<script src="${BASE}assets/yonetim.js?v=${ASSET_VER}" defer></script>
</body>
</html>`;
}
