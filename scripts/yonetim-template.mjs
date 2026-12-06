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
  --grey: #6B6D72; --line: #E5E6E8; --soft: #F5F6F8; --bg: #FFFFFF; --ok: #1E8A5A; --ok-d: #17724A;
  --font: 'Geist', system-ui, -apple-system, sans-serif;
}
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; min-width: 0; }
html { -webkit-text-size-adjust: 100%; }
body { font: 400 15px/1.55 var(--font); color: var(--ink); background: var(--soft); -webkit-font-smoothing: antialiased; overflow-x: clip; }
body.lock { overflow: hidden; }
button, input, select, textarea { font: inherit; color: inherit; }
button { cursor: pointer; border: 0; background: none; touch-action: manipulation; }
select {
  -webkit-appearance: none !important; -moz-appearance: none !important; appearance: none !important;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' fill='none' stroke='%231D1F23' stroke-width='1.7' stroke-linecap='round'%3E%3Cpath d='M1 1.5l5 5 5-5'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 12px center; padding-right: 34px !important;
}

.top {
  position: sticky; top: 0; z-index: 40; background: rgba(255,255,255,.96); backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--line);
  padding: 10px clamp(12px, 3vw, 32px); display: flex; align-items: center; justify-content: space-between; gap: 10px;
}
.top-l { display: flex; align-items: center; gap: 12px; flex: none; }
.top-l img { height: 30px; width: auto; display: block; }
.badge-adm { background: var(--soft); color: var(--ink-2); font-size: 12px; font-weight: 600; padding: 4px 10px; border-radius: 999px; white-space: nowrap; }
.top-r { display: flex; align-items: center; gap: 8px; }

.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 40px; padding: 0 15px; border-radius: 999px; font-size: 14px; font-weight: 500;
  transition: background-color .15s ease, opacity .15s ease; white-space: nowrap; text-decoration: none;
}
.btn-red { background: var(--red); color: #fff; }
.btn-red:hover { background: var(--red-d); }
.btn-dark { background: var(--ink); color: #fff; }
.btn-ok { background: var(--ok); color: #fff; }
.btn-ok:hover { background: var(--ok-d); }
.btn-line { background: #fff; border: 1px solid var(--line); color: var(--ink); }
.btn-danger-line { background: #fff; border: 1px solid #F3C4C9; color: var(--red); }
.btn:disabled { opacity: .48; cursor: not-allowed; }
.cap-pill { font-size: 11px; font-weight: 600; background: var(--soft); color: var(--grey); padding: 2px 7px; border-radius: 999px; }

.container { max-width: 1380px; margin: 0 auto; padding: 18px clamp(12px, 3vw, 32px) 96px; }

.dirty-banner {
  display: none; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  background: #1D1F23; color: #fff; padding: 12px 18px; border-radius: 12px; margin-bottom: 16px;
}
.dirty-banner.on { display: flex; }

.bar {
  display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-bottom: 16px;
  background: #fff; padding: 12px; border-radius: 12px; border: 1px solid var(--line);
}
.bar input[type="search"] {
  flex: 1 1 240px; min-height: 42px; border: 1px solid var(--line); border-radius: 8px; padding: 0 14px; background: var(--soft); outline: none;
}
.bar input[type="search"]:focus { background: #fff; border-color: var(--ink); }
.bar select { min-height: 42px; border: 1px solid var(--line); border-radius: 8px; padding: 0 12px; background-color: #fff; max-width: 100%; }
.adm-cnt { font-size: 13px; color: var(--grey); margin-left: auto; }

.list { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 14px; }
.item {
  background: #fff; border: 1px solid var(--line); border-radius: 12px; overflow: hidden;
  display: flex; flex-direction: column; transition: box-shadow .2s ease, border-color .2s ease;
}
.item:hover { border-color: #B9BBC0; box-shadow: 0 10px 26px rgba(29,31,35,.07); }
.item-main { display: flex; flex-direction: column; flex: 1; cursor: pointer; }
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
.item-b { padding: 12px 14px 10px; display: flex; flex-direction: column; gap: 4px; flex: 1; }
.item-pr { font-weight: 600; font-size: 17px; font-feature-settings: 'tnum'; }
.item-t { font-weight: 500; font-size: 14px; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.item-m { font-size: 12px; color: var(--grey); margin-top: auto; padding-top: 6px; }

.item-acts {
  display: grid; grid-template-columns: 1.1fr 1.2fr auto; gap: 6px;
  padding: 8px 10px 10px; border-top: 1px solid var(--soft); background: #FAFAFB;
}
.item-acts button {
  min-height: 38px; padding: 0 10px; border-radius: 8px; font-size: 12px; font-weight: 600;
  border: 1px solid var(--line); background: #fff; color: var(--ink);
  display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap;
}
.item-acts button.qa-sold { background: #EEF7F3; border-color: #C4E3D4; color: #166B45; }
.item-acts button.qa-reopen { background: #F1F2F5; color: var(--ink-2); }
.item-acts button.qa-del { color: var(--red); border-color: #F4D0D4; padding: 0 12px; }

/* Mobile Sticky Bottom Publish Bar */
.mob-pub {
  display: none; position: fixed; left: 0; right: 0; bottom: 0; z-index: 80;
  background: #1D1F23; color: #fff;
  padding: 10px 14px calc(10px + env(safe-area-inset-bottom));
  align-items: center; justify-content: space-between; gap: 10px;
  box-shadow: 0 -8px 28px rgba(0,0,0,.2);
}
.mob-pub span { font-size: 13px; font-weight: 500; line-height: 1.25; }

/* Modals */
.modal {
  position: fixed; inset: 0; z-index: 90; background: rgba(18,20,24,.58);
  display: none; place-items: center; padding: 16px;
}
.modal.open { display: grid; }
.sheet {
  width: min(980px, 100%); max-height: 92dvh; background: #fff; border-radius: 16px;
  display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,.25);
}
.sh-h { padding: 14px 20px; border-bottom: 1px solid var(--line); display: flex; justify-content: space-between; align-items: center; gap: 12px; flex: none; }
.sh-h h2 { font-size: 17px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sh-b { flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 18px 20px; display: flex; flex-direction: column; gap: 18px; }
.sh-f {
  padding: 12px 20px calc(12px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line);
  display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; background: #fff; flex: none;
}

.sec-box { border: 1px solid var(--line); border-radius: 12px; padding: 16px; background: #fff; }
.sec-box h3 { font-size: 15px; font-weight: 600; margin-bottom: 4px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
.sec-box p.hint { font-size: 13px; color: var(--grey); margin-bottom: 12px; line-height: 1.5; }

/* Photo Grid in Editor */
.pgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 10px; }
.pcard { border: 2px solid var(--line); border-radius: 10px; overflow: hidden; background: var(--soft); display: flex; flex-direction: column; }
.pcard.is-cover { border-color: var(--red); }
.pcard-img { position: relative; aspect-ratio: 4 / 3; background: #e8e9ec; }
.pcard-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cov-tag {
  position: absolute; top: 6px; left: 6px; background: var(--red); color: #fff;
  font-size: 10px; font-weight: 700; padding: 3px 7px; border-radius: 4px; letter-spacing: .04em;
}
.pcard-acts { display: flex; gap: 5px; padding: 6px; background: #fff; border-top: 1px solid var(--line); flex-wrap: wrap; }
.pcard-acts button {
  flex: 1; min-height: 36px; font-size: 12px; font-weight: 600; border-radius: 6px;
  background: var(--soft); padding: 0 6px;
}
.pcard-acts button.mk-cov { background: #1D1F23; color: #fff; flex: 1 1 100%; }
.pcard-acts button.del { color: var(--red); background: #FDF2F3; }

.upload-zone {
  margin-top: 12px; border: 1.5px dashed #B8BAC2; border-radius: 10px; padding: 16px;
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
  min-height: 44px; border: 1px solid var(--line); border-radius: 8px; padding: 8px 12px; background: #fff; outline: none; width: 100%;
}
.fg textarea { min-height: 130px; resize: vertical; line-height: 1.6; }
.fg input:focus, .fg select:focus, .fg textarea:focus { border-color: var(--ink); }

.checks { display: flex; gap: 14px; flex-wrap: wrap; padding-top: 4px; }
.checks label { display: inline-flex; align-items: flex-start; gap: 8px; font-size: 14px; cursor: pointer; line-height: 1.4; }
.checks input { width: 18px; height: 18px; accent-color: var(--red); flex: none; margin-top: 1px; }

.status-pills { display: flex; gap: 7px; flex-wrap: wrap; }
.status-pills button {
  min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--line);
  background: #fff; font-size: 13px; font-weight: 600;
}
.status-pills button.active { background: var(--ink); color: #fff; border-color: var(--ink); }

/* Storage Stats Box inside System Modal */
.cap-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-bottom: 12px; }
.cap-card { background: var(--soft); border-radius: 8px; padding: 10px 12px; }
.cap-card small { display: block; font-size: 11px; color: var(--grey); }
.cap-card b { font-size: 16px; font-weight: 600; font-feature-settings: 'tnum'; }
.cap-meter { height: 8px; border-radius: 999px; background: #E5E7EB; overflow: hidden; margin-bottom: 6px; }
.cap-meter > i { display: block; height: 100%; background: var(--ok); border-radius: 999px; transition: width .3s ease; }
.maint-acts { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
.maint-acts .btn { width: 100%; justify-content: center; min-height: 42px; font-size: 13px; white-space: normal; text-align: center; padding: 8px 14px; }

.toast {
  position: fixed; right: 16px; left: 16px; bottom: 82px; max-width: 440px; margin-inline: auto;
  z-index: 130; background: #1D1F23; color: #fff;
  padding: 12px 16px; border-radius: 10px; font-size: 14px; box-shadow: 0 10px 28px rgba(0,0,0,.25);
  display: none; text-align: center;
}
.toast.show { display: block; }

@media (max-width: 767px) {
  input, select, textarea { font-size: 16px !important; }
}
@media (max-width: 720px) {
  .badge-adm, .hide-mob, #btnPublish, #btnExportTop { display: none !important; }
  .top-l img { height: 27px; }
  .top-r .btn { min-height: 38px; padding: 0 12px; font-size: 13px; }
  .dirty-banner.on { display: none; }
  .mob-pub.on { display: flex; }
  .bar select { width: 100%; flex: 1 1 100%; }
  .adm-cnt { margin-left: 0; }
  .list { grid-template-columns: 1fr; }
  .modal { padding: 0; }
  .sheet { max-height: 100dvh; height: 100dvh; border-radius: 0; }
  .sh-h, .sh-b, .sh-f { padding-inline: 14px; }
  .fgrid { grid-template-columns: 1fr 1fr; }
  .fg.span2 { grid-column: 1 / -1; }
  .pgrid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .pcard-acts button { min-height: 38px; }
}
@media (max-width: 520px) {
  .fgrid { grid-template-columns: 1fr; }
}
@media (max-width: 359px) {
  .top-l img { height: 23px; }
  .top-r { gap: 5px; }
  .top-r .btn { padding: 0 10px; font-size: 12px; }
  .item-acts button { font-size: 11px; padding: 0 7px; }
}
</style>
</head>
<body>

<header class="top">
  <div class="top-l">
    <a href="${BASE}" aria-label="Ana Sayfaya Dön"><img src="${BASE}maxwell-logo.svg" alt="Maxwell Emlak"></a>
    <span class="badge-adm">Portföy Yönetimi</span>
  </div>
  <div class="top-r">
    <button type="button" class="btn btn-line" id="btnSettings">Sistem &amp; Depo <span class="cap-pill hide-mob" id="capPill">...</span></button>
    <button type="button" class="btn btn-line" id="btnExportTop">JSON İndir</button>
    <button type="button" class="btn btn-dark" id="btnNew">+ Yeni İlan</button>
    <button type="button" class="btn btn-ok" id="btnPublish" disabled>Değişiklikleri Yayına Al</button>
  </div>
</header>

<div class="container">
  <div class="dirty-banner" id="dirtyBanner">
    <span id="dirtyTxt">Kaydedilmemiş değişiklikleriniz var.</span>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button type="button" class="btn btn-line" id="btnResetDraft" style="color:#1D1F23">Geri Al</button>
      <button type="button" class="btn btn-ok" id="btnPublish2">GitHub'a Kaydet ve Yayınla</button>
    </div>
  </div>

  <div class="bar">
    <input type="search" id="admSearch" placeholder="İlan başlığı, semt veya danışman ara...">
    <select id="admStatus" aria-label="Durum filtresi">
      <option value="">Aktif İlanlar (Satılık / Kiralık / Projeden)</option>
      <option value="ALL">Tüm Kayıtlar</option>
      <option value="Satılık">Sadece Satılık</option>
      <option value="Projeden">Sadece Projeden</option>
      <option value="Kiralık">Sadece Kiralık</option>
      <option value="VITRIN">Vitrin (Öne Çıkanlar)</option>
      <option value="SOLD">Satıldı · Kiralandı (Arşiv)</option>
      <option value="Taslak">Taslak / Gizli</option>
    </select>
    <span class="adm-cnt" id="admCount"></span>
  </div>

  <div class="list" id="admList"></div>
</div>

<!-- Mobile Native-Feel Sticky Publish Bar -->
<div class="mob-pub" id="mobPubBar">
  <span id="mobDirtyTxt">Değişiklikler hazır</span>
  <div style="display:flex;gap:6px;flex:none">
    <button type="button" class="btn btn-line" id="btnMobReset" style="min-height:40px;padding:0 12px;font-size:13px">Geri Al</button>
    <button type="button" class="btn btn-ok" id="btnMobPublish" style="min-height:40px;padding:0 16px;font-size:13px">Yayına Al</button>
  </div>
</div>

<!-- Listing Editor Modal -->
<div class="modal" id="edModal" role="dialog" aria-modal="true" aria-labelledby="edHeader">
  <div class="sheet">
    <div class="sh-h">
      <h2 id="edHeader">İlan Düzenle</h2>
      <button type="button" class="btn btn-line" id="edClose" style="min-height:36px;padding:0 12px">Kapat ✕</button>
    </div>
    <div class="sh-b">
      <div class="sec-box">
        <h3>Durum, Vitrin ve Arşiv Yönetimi</h3>
        <p class="hint">Satıldı veya Kiralandı seçilen ilanlar aktif vitrinden kalkar; eski WhatsApp linkleri kırılmasın diye "Satıldı" bilgilendirmesiyle arşivde kalır.</p>
        <div class="status-pills" id="edDurumPills"></div>
        <div class="checks" style="margin-top:12px;flex-direction:column;gap:10px">
          <label><input type="checkbox" id="edVitrin"> <span><b>Ana Sayfa "Öne Çıkan İlanlar" vitrininde göster</b></span></label>
          <label id="edTrimSoldWrap"><input type="checkbox" id="edTrimSold" checked> <span>Satıldı / Kiralandı olduğunda iç mekan galeri fotoğraflarını sunucudan otomatik temizle (yalnızca tek kapak görseli korunur, gereksiz yük birikmez)</span></label>
        </div>
      </div>

      <div class="sec-box">
        <h3>
          <span>Fotoğraflar ve Kapak Seçimi</span>
          <span id="edPhStatus" style="font-size:12px;font-weight:500;color:var(--ok)"></span>
        </h3>
        <p class="hint">İstediğiniz fotoğrafın altındaki <b>"★ Kapak Yap"</b> butonuna dokunarak vitrin kapağını anında değiştirebilirsiniz. Sildiğiniz fotoğraflar yayına alındığında sunucudan da otomatik kaldırılır.</p>
        <div class="pgrid" id="edPhotos"></div>
        <label class="upload-zone">
          <input type="file" id="edFileInput" accept="image/*" multiple>
          <b>+ Telefon Galerisinden veya Bilgisayardan Fotoğraf Ekle</b>
          <div style="font-size:12px;color:var(--grey);margin-top:4px">Birden fazla fotoğraf seçebilirsiniz · Otomatik yön düzeltme ve WebP sıkıştırma yapılır</div>
        </label>
      </div>

      <div class="sec-box">
        <h3>
          <span>İlan Bilgileri</span>
          <button type="button" class="btn btn-line" id="btnCleanText" style="min-height:34px;font-size:12px;padding:0 12px">Metni Kurumsallaştır ✨</button>
        </h3>
        <p class="hint">"Metni Kurumsallaştır" butonu tamamı büyük harfli Sahibinden yazılarını, emojileri ve yazım pürüzlerini tek dokunuşla düzeltir.</p>
        <div class="fgrid">
          <div class="fg span2"><label for="edBaslik">İlan Başlığı</label><input type="text" id="edBaslik"></div>
          <div class="fg"><label for="edFiyat">Fiyat (₺)</label><input type="number" id="edFiyat" inputmode="numeric" step="5000"></div>
          <div class="fg"><label for="edSemt">Semt</label><input type="text" id="edSemt" list="semtDatalist"></div>
          <div class="fg"><label for="edIlce">İlçe</label><input type="text" id="edIlce" value="Kadıköy"></div>
          <div class="fg">
            <label for="edTip">Gayrimenkul Tipi</label>
            <select id="edTip"><option>Daire</option><option>Dubleks</option><option>İşyeri</option><option>Bina</option></select>
          </div>
          <div class="fg"><label for="edOda">Oda Sayısı (örn. 3+1)</label><input type="text" id="edOda"></div>
          <div class="fg"><label for="edNet">Net m²</label><input type="number" id="edNet" inputmode="numeric"></div>
          <div class="fg"><label for="edBrut">Brüt m²</label><input type="number" id="edBrut" inputmode="numeric"></div>
          <div class="fg"><label for="edKat">Bulunduğu Kat</label><input type="text" id="edKat"></div>
          <div class="fg"><label for="edKatSayisi">Toplam Kat Sayısı</label><input type="text" id="edKatSayisi"></div>
          <div class="fg"><label for="edYas">Bina Yaşı</label><input type="text" id="edYas" placeholder="0, 1-5, 6-10..."></div>
          <div class="fg"><label for="edBanyo">Banyo Sayısı</label><input type="number" id="edBanyo" inputmode="numeric"></div>
          <div class="fg"><label for="edIsitma">Isıtma</label><input type="text" id="edIsitma" placeholder="Doğalgaz Kombi, Yerden Isıtma..."></div>
          <div class="fg"><label for="edOtopark">Otopark</label><input type="text" id="edOtopark" placeholder="Açık ve Kapalı Otopark"></div>
          <div class="fg">
            <label for="edDanisman">Danışman</label>
            <select id="edDanisman">
              ${site.danismanlar.map(d => `<option value="${esc(d.ad)}" data-tel="${esc(d.telefon)}">${esc(d.ad)}</option>`).join('')}
              <option value="Maxwell Emlak Ofisi" data-tel="${esc(site.telefon)}">Maxwell Emlak Ofisi</option>
            </select>
          </div>
          <div class="fg"><label for="edAidat">Aidat (₺, boş bırakılabilir)</label><input type="number" id="edAidat" inputmode="numeric"></div>
          <div class="fg"><label for="edTapu">Tapu Durumu</label><input type="text" id="edTapu" placeholder="Kat Mülkiyetli"></div>
          <div class="fg span3">
            <div class="checks">
              <label><input type="checkbox" id="edDeniz"> Deniz manzaralı</label>
              <label><input type="checkbox" id="edBalkon"> Balkon</label>
              <label><input type="checkbox" id="edTeras"> Teras</label>
              <label><input type="checkbox" id="edAsansor"> Asansör</label>
              <label><input type="checkbox" id="edKredi"> Krediye uygun</label>
            </div>
          </div>
          <div class="fg span3"><label for="edAciklama">İlan Açıklaması</label><textarea id="edAciklama"></textarea></div>
        </div>
      </div>
      <p style="font-size:12px;color:var(--grey)" id="edSlugInfo"></p>
    </div>
    <div class="sh-f">
      <button type="button" class="btn btn-danger-line" id="edDelete">İlanı Kalıcı Sil</button>
      <div style="display:flex;gap:8px;margin-left:auto">
        <button type="button" class="btn btn-line" id="edCancel">Vazgeç</button>
        <button type="button" class="btn btn-red" id="edSave">Kaydet</button>
      </div>
    </div>
  </div>
</div>

<!-- System, Storage Capacity & GitHub Modal -->
<div class="modal" id="ghModal" role="dialog" aria-modal="true" aria-labelledby="ghHeader">
  <div class="sheet" style="max-width:560px">
    <div class="sh-h">
      <h2 id="ghHeader">Sistem, Depolama ve Yayın Ayarları</h2>
      <button type="button" class="btn btn-line" id="ghClose" style="min-height:36px;padding:0 12px">Kapat ✕</button>
    </div>
    <div class="sh-b">
      <div class="sec-box">
        <h3>Depolama ve Yük Yönetimi</h3>
        <p class="hint">Silinen ilanların HTML sayfaları ve kullanılmayan fotoğrafları yayına alındığında sunucudan <b>otomatik olarak silinir</b>.</p>
        <div class="cap-grid">
          <div class="cap-card"><small>Aktif Portföy</small><b id="stActive">-</b></div>
          <div class="cap-card"><small>Satıldı / Arşiv</small><b id="stArchived">-</b></div>
          <div class="cap-card"><small>Medya Dosyası</small><b id="stFiles">-</b></div>
          <div class="cap-card"><small>Tahmini Medya Yükü</small><b id="stSize">-</b></div>
        </div>
        <div class="cap-meter"><i id="stBar" style="width:4%"></i></div>
        <div style="font-size:12px;color:var(--grey)" id="stNote">GitHub Pages 1.000 MB yayın limitinin çok altında, sağlıklı durumda.</div>
        <div class="maint-acts">
          <button type="button" class="btn btn-line" id="btnTrimAllSold">Satılan İlanların Galeri Fotoğraflarını Temizle (Kapağı Koru)</button>
          <button type="button" class="btn btn-danger-line" id="btnPurgeAllSold">Satılan Tüm Arşiv İlanlarını Tamamen Sil</button>
          <button type="button" class="btn btn-line" id="btnExportModal">Portföy Yedeği İndir (ilanlar.json)</button>
        </div>
      </div>

      <div class="sec-box">
        <h3>GitHub Otomatik Yayın Bağlantısı</h3>
        <p class="hint">Telefon veya bilgisayardan yaptığınız değişikliklerin tek dokunuşla yayınlanması için erişim anahtarını bir kez kaydetmeniz yeterlidir (yalnızca bu cihazda saklanır).</p>
        <div style="display:flex;flex-direction:column;gap:10px">
          <div class="fg"><label for="ghRepo">GitHub Depo (kullanıcı/depo)</label><input type="text" id="ghRepo" placeholder="orkunserhan/maxwell-emlak-onizleme"></div>
          <div class="fg"><label for="ghBranch">Dal (Branch)</label><input type="text" id="ghBranch" value="main"></div>
          <div class="fg"><label for="ghToken">GitHub Erişim Anahtarı (Fine-grained Token)</label><input type="text" id="ghToken" autocomplete="off" spellcheck="false" style="-webkit-text-security:disc" placeholder="github_pat_..."></div>
        </div>
      </div>
    </div>
    <div class="sh-f">
      <button type="button" class="btn btn-red" id="ghSave" style="margin-left:auto">Bağlantıyı Kaydet</button>
    </div>
  </div>
</div>

<!-- Custom Touch-Friendly Confirmation Modal -->
<div class="modal" id="confirmModal" role="dialog" aria-modal="true" aria-labelledby="cfmTitle" style="z-index:110">
  <div class="sheet" style="max-width:420px;height:auto;max-height:90dvh;border-radius:16px;margin:16px">
    <div class="sh-h">
      <h2 id="cfmTitle">İşlemi Onayla</h2>
    </div>
    <div class="sh-b" style="padding:18px 20px">
      <p id="cfmDesc" style="font-size:15px;color:var(--ink-2);line-height:1.55"></p>
    </div>
    <div class="sh-f">
      <button type="button" class="btn btn-line" id="cfmCancel">Vazgeç</button>
      <button type="button" class="btn btn-red" id="cfmOk">Onayla ve Sil</button>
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
