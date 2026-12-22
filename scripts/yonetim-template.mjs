export function buildYonetimHtml({ BASE, ORIGIN, ASSET_VER, site, ilanlar, mediaMeta }) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeJson = obj => JSON.stringify(obj).replace(/</g, '\\u003c');
  const initialPayload = safeJson({
    listings: ilanlar || [],
    meta: mediaMeta || {},
    origin: ORIGIN || 'https://maxwellemlak.com',
    siteMeta: {
      danismanlar: site.danismanlar || [],
      yetkiBelgeNo: site.yetkiBelgeNo || '3410330',
      telefon: site.telefon || '05335673720',
      adres: site.adres ? `${site.adres.sokak} ${site.adres.mahalle}, ${site.adres.ilce} / ${site.adres.il}` : ''
    }
  });

  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>PANEL · ${esc(site.marka)}</title>
<meta name="robots" content="noindex, nofollow">
<link rel="icon" type="image/png" sizes="180x180" href="${BASE}medya/panel-ikon.png?v=1">
<link rel="icon" type="image/svg+xml" href="${BASE}medya/panel-ikon.svg?v=1">
<link rel="apple-touch-icon" href="${BASE}medya/panel-ikon.png?v=1">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400..700&display=swap" rel="stylesheet">
<style>
:root {
  --red: #E62236; --red-d: #C81C2E; --ink: #16181C; --ink-2: #363940;
  --grey: #696C73; --line: #E6E7EA; --soft: #F5F6F8; --bg: #FFFFFF; --ok: #188654; --ok-d: #136C43;
  --font: 'Geist', system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
  --r: 12px;
}
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; min-width: 0; }
html { -webkit-text-size-adjust: 100%; }
body { font: 400 15px/1.55 var(--font); color: var(--ink); background: var(--soft); -webkit-font-smoothing: antialiased; overflow-x: clip; }
body.lock { overflow: hidden; }
button, input, select, textarea { font: inherit; color: inherit; }
button { cursor: pointer; border: 0; background: none; touch-action: manipulation; }
a { color: inherit; text-decoration: none; }
select {
  -webkit-appearance: none !important; -moz-appearance: none !important; appearance: none !important;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' fill='none' stroke='%2316181C' stroke-width='1.7' stroke-linecap='round'%3E%3Cpath d='M1 1.5l5 5 5-5'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 12px center; padding-right: 34px !important;
}

/* Sticky Top Header */
.top {
  position: sticky; top: 0; z-index: 40;
  background: rgba(255,255,255,.94); backdrop-filter: saturate(1.4) blur(14px); -webkit-backdrop-filter: saturate(1.4) blur(14px);
  border-bottom: 1px solid var(--line);
  padding: 10px clamp(12px, 3vw, 32px); display: flex; align-items: center; justify-content: space-between; gap: 10px;
}
.top-l { display: flex; align-items: center; gap: 12px; flex: none; }
.top-l img { height: 30px; width: auto; display: block; }
.badge-adm { background: var(--soft); color: var(--ink-2); font-size: 12px; font-weight: 600; padding: 4px 10px; border-radius: 999px; white-space: nowrap; }
.build-badge {
  display: none; align-items: center; gap: 6px; font-size: 12px; font-weight: 600;
  padding: 4px 11px; border-radius: 999px; background: #EEF6FF; color: #1D4ED8; white-space: nowrap;
}
.build-badge.on { display: inline-flex; }
.build-badge.ok { background: #ECFDF5; color: var(--ok); }
.top-r { display: flex; align-items: center; gap: 8px; }

.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 40px; padding: 0 15px; border-radius: 999px; font-size: 14px; font-weight: 500;
  transition: background-color .15s ease, opacity .15s ease, transform .1s ease; white-space: nowrap;
}
.btn:active { transform: scale(.98); }
.btn-red { background: var(--red); color: #fff; }
.btn-red:hover { background: var(--red-d); }
.btn-dark { background: var(--ink); color: #fff; }
.btn-ok { background: var(--ok); color: #fff; }
.btn-ok:hover { background: var(--ok-d); }
.btn-line { background: #fff; border: 1px solid var(--line); color: var(--ink); }
.btn-danger-line { background: #fff; border: 1px solid #F3C4C9; color: var(--red); }
.btn:disabled { opacity: .48; cursor: not-allowed; transform: none; }
.cap-pill { font-size: 11px; font-weight: 600; background: var(--soft); color: var(--grey); padding: 2px 7px; border-radius: 999px; }

.container { max-width: 1400px; margin: 0 auto; padding: 18px clamp(12px, 3vw, 32px) 104px; }

/* Desktop Unsaved Banner */
.dirty-banner {
  display: none; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  background: var(--ink); color: #fff; padding: 12px 18px; border-radius: var(--r); margin-bottom: 16px;
  box-shadow: 0 10px 26px rgba(22,24,28,.12);
}
.dirty-banner.on { display: flex; }

/* Search, Pill Filter Tabs & Sort Toolbar */
.toolbar {
  background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; margin-bottom: 16px;
  display: flex; flex-direction: column; gap: 10px;
}
.tb-top { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.search-box {
  flex: 1 1 240px; display: flex; align-items: center; gap: 8px;
  background: var(--soft); border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; min-height: 42px;
}
.search-box:focus-within { background: #fff; border-color: var(--ink); }
.search-box svg { width: 17px; height: 17px; color: var(--grey); flex: none; }
.search-box input { flex: 1; border: 0; background: transparent; outline: none; min-height: 40px; }
.sort-pills { display: flex; gap: 4px; background: var(--soft); padding: 3px; border-radius: 9px; flex: none; }
.sort-pills button { font-size: 12px; font-weight: 500; color: var(--grey); padding: 6px 10px; border-radius: 7px; white-space: nowrap; }
.sort-pills button.active { background: #fff; color: var(--ink); box-shadow: 0 1px 3px rgba(0,0,0,.08); }
.sort-pills button.sr-ac { color: var(--ink); font-weight: 600; }
.sort-pills button.sr-ac.active { background: var(--ink); color: #fff; }

.ftabs {
  display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; align-items: center;
}
.ftabs::-webkit-scrollbar { display: none; }
.ftabs button {
  flex: none; min-height: 36px; padding: 0 13px; border-radius: 999px; font-size: 13px; font-weight: 500;
  background: var(--soft); color: var(--ink-2); border: 1px solid transparent; display: inline-flex; align-items: center; gap: 5px;
}
.ftabs button b { font-size: 11px; font-weight: 600; opacity: .72; }
.ftabs button.active { background: var(--ink); color: #fff; }
.adm-cnt { font-size: 12px; color: var(--grey); margin-left: auto; white-space: nowrap; padding-left: 8px; }

/* Portfolio Grid */
.list { display: grid; grid-template-columns: repeat(auto-fill, minmax(295px, 1fr)); gap: 14px; }
.item {
  background: #fff; border: 1px solid var(--line); border-radius: 14px; overflow: hidden; position: relative;
  display: flex; flex-direction: column; transition: box-shadow .2s ease, border-color .2s ease;
}
.item.drop-active { border: 2px dashed var(--ok); box-shadow: 0 0 0 4px rgba(24,134,84,.14); }
.item.drop-active::after {
  content: "+ Yeni fotoğrafları bu ilana bırakın"; position: absolute; inset: 0; z-index: 20;
  background: rgba(24,134,84,.9); color: #fff; font-weight: 600; font-size: 15px;
  display: grid; place-items: center; text-align: center; padding: 16px; pointer-events: none;
}
@media (hover: hover) { .item:hover { border-color: #B9BBC0; box-shadow: 0 12px 28px rgba(22,24,28,.07); } }
.item-main { display: flex; flex-direction: column; flex: 1; cursor: pointer; }
.item-ph { position: relative; aspect-ratio: 16 / 10; background: var(--soft); overflow: hidden; }
.item-ph img { width: 100%; height: 100%; object-fit: cover; display: block; }
.item-ph .empty-ph { position: absolute; inset: 0; display: grid; place-items: center; color: var(--grey); font-size: 13px; }
.st-pill {
  position: absolute; top: 10px; left: 10px; padding: 4px 9px; border-radius: 6px;
  font-size: 11px; font-weight: 600; background: rgba(255,255,255,.95); color: var(--ink); box-shadow: 0 2px 8px rgba(0,0,0,.08);
}
.st-pill.kir { background: var(--red); color: #fff; }
.st-pill.sold { background: #363940; color: #fff; }
.st-pill.vit { left: auto; right: 10px; background: var(--ink); color: #fff; }
.ph-cnt {
  position: absolute; bottom: 8px; right: 8px; background: rgba(0,0,0,.68); color: #fff;
  font-size: 11px; font-weight: 500; padding: 3px 8px; border-radius: 999px;
}
.live-lnk {
  position: absolute; bottom: 8px; left: 8px; background: rgba(255,255,255,.92); color: var(--ink);
  font-size: 11px; font-weight: 600; padding: 3px 8px; border-radius: 999px;
}
.item-b { padding: 12px 14px 10px; display: flex; flex-direction: column; gap: 4px; flex: 1; }
.item-pr-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.item-pr { font-weight: 600; font-size: 17px; font-feature-settings: 'tnum'; letter-spacing: -.01em; }
.item-t { font-weight: 500; font-size: 14px; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.item-m { font-size: 12px; color: var(--grey); margin-top: auto; padding-top: 6px; }
.item-tarih { font-size: 11.5px; color: var(--grey); margin-top: 3px; }
.item-sayac { display: flex; flex-wrap: wrap; gap: 4px 10px; margin-top: 5px; font-size: 12px; font-weight: 600; color: var(--ink-2, #333); font-variant-numeric: tabular-nums; }

.item-acts {
  display: grid; grid-template-columns: repeat(6, 1fr); gap: 5px;
  padding: 8px 10px 10px; border-top: 1px solid var(--soft); background: #FAFAFB;
}
.item-acts button {
  min-height: 38px; padding: 0 9px; border-radius: 8px; font-size: 12px; font-weight: 600;
  border: 1px solid var(--line); background: #fff; color: var(--ink);
  display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap;
}
.item-acts button.qa-sold { background: #ECFDF5; border-color: #BCEAD5; color: #146C43; }
.item-acts button.qa-reopen { background: #F1F2F5; color: var(--ink-2); }
.item-acts button.qa-pdf { background: #F5F6F9; color: var(--ink-2); }
.item-acts button.qa-del { color: var(--red); border-color: #F4D0D4; padding: 0 10px; }
.item-acts > button { grid-column: span 2; }
.item-acts > button[data-qact="edit"], .item-acts > button.qa-sold, .item-acts > button.qa-reopen { grid-column: span 3; }
.item-acts button.qa-pasif { background: #FFF8EB; border-color: #F5DFB3; color: #8A5A00; }
.item:not(:has(.qa-pasif)) .item-acts > button.qa-pdf, .item:not(:has(.qa-pasif)) .item-acts > button.qa-del { grid-column: span 3; }
/* Sıralama düzenleme (sürükle-bırak) */
.sr-bilgi { grid-column: 1 / -1; background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 14px 16px; font-size: 13.5px; line-height: 1.5; color: var(--ink-2); }
.sr-liste { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 6px; }
.sr-row { display: grid; grid-template-columns: 40px 30px 64px 1fr auto; align-items: center; gap: 10px; background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 6px 8px 6px 4px; min-height: 60px; }
.sr-row.surukleniyor { box-shadow: 0 14px 34px rgba(22,24,28,.18); border-color: var(--ink); position: relative; z-index: 5; transform: scale(1.01); background: #fff; }
.sr-tut { width: 40px; height: 48px; border: 0; background: transparent; color: var(--grey); font-size: 18px; letter-spacing: -2px; cursor: grab; touch-action: none; border-radius: 8px; }
.sr-tut:active { cursor: grabbing; background: var(--soft); }
.sr-no { font-size: 13px; font-weight: 700; color: var(--grey); text-align: center; font-variant-numeric: tabular-nums; }
.sr-row img, .sr-row .sr-ph { width: 64px; height: 48px; border-radius: 8px; object-fit: cover; background: var(--soft); display: block; }
.sr-b { min-width: 0; }
.sr-b b { display: block; font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sr-b small { display: block; font-size: 12px; color: var(--grey); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sr-act { display: flex; gap: 4px; }
.sr-act button { min-width: 38px; height: 38px; border: 1px solid var(--line); border-radius: 8px; background: #fff; font-size: 14px; color: var(--ink-2); cursor: pointer; padding: 0 8px; }
.sr-act button[disabled] { opacity: .35; cursor: default; }
.sr-act button.sr-yildiz.on { background: var(--ink); color: #FFC83D; border-color: var(--ink); }
@media (max-width: 640px) {
  .sr-row { grid-template-columns: 36px 52px 1fr; grid-template-rows: auto auto; row-gap: 6px; padding-right: 8px; }
  .sr-no { display: none; }
  .sr-tut { grid-row: 1 / 3; height: 100%; }
  .sr-row img, .sr-row .sr-ph { width: 52px; height: 40px; }
  .sr-act { grid-column: 2 / 4; justify-content: flex-end; }
}
.item-not { font-size: 12px; font-weight: 600; color: var(--grey); margin-top: 6px; }
.item-not.uyari { color: #8A5A00; }
.item.is-pasif .item-ph img { filter: grayscale(.85); opacity: .65; }
.st-pill.pasif { background: #8A5A00; color: #fff; }
.durum-not { margin-top: 10px; padding: 10px 12px; border-radius: 10px; background: var(--soft); font-size: 13px; line-height: 1.5; color: var(--ink-2); }
.durum-not.uyari { background: #FFF8EB; color: #6B4600; border: 1px solid #F5DFB3; }

/* Mobile Sticky Bottom Publish Bar */
.mob-pub {
  display: none; position: fixed; left: 0; right: 0; bottom: 0; z-index: 80;
  background: var(--ink); color: #fff;
  padding: 10px 14px calc(10px + env(safe-area-inset-bottom));
  align-items: center; justify-content: space-between; gap: 10px;
  box-shadow: 0 -8px 28px rgba(0,0,0,.22);
}
.mob-pub span { font-size: 13px; font-weight: 500; line-height: 1.25; }

/* Modals */
.modal {
  position: fixed; inset: 0; z-index: 90; background: rgba(16,18,22,.58);
  display: none; place-items: center; padding: 16px;
}
.modal.open { display: grid; }
.sheet {
  width: min(960px, 100%); max-height: 92dvh; background: #fff; border-radius: 18px;
  display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 24px 64px rgba(0,0,0,.26);
}
.sh-h { padding: 14px 20px; border-bottom: 1px solid var(--line); display: flex; justify-content: space-between; align-items: center; gap: 12px; flex: none; }
.sh-h h2 { font-size: 17px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* 4-Tab Segmented Navigation inside Editor (Calm, Uncluttered UX) */
.ed-tabs {
  display: flex; gap: 6px; padding: 8px 20px; background: var(--soft); border-bottom: 1px solid var(--line);
  overflow-x: auto; scrollbar-width: none; flex: none;
}
.ed-tabs::-webkit-scrollbar { display: none; }
.ed-tabs button {
  flex: 1 0 auto; min-height: 38px; padding: 0 14px; border-radius: 9px;
  font-size: 13px; font-weight: 600; color: var(--grey); white-space: nowrap;
  transition: background-color .15s ease, color .15s ease;
}
.ed-tabs button.active { background: #fff; color: var(--ink); box-shadow: 0 2px 6px rgba(0,0,0,.07); }

.sh-b { flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 18px 20px; display: flex; flex-direction: column; gap: 16px; }
.ed-pane { display: none; flex-direction: column; gap: 16px; }
.ed-pane.active { display: flex; }

.sh-f {
  padding: 12px 20px calc(12px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line);
  display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; background: #fff; flex: none;
}

.sec-box { border: 1px solid var(--line); border-radius: 12px; padding: 16px; background: #fff; }
.sec-box h3 { font-size: 15px; font-weight: 600; margin-bottom: 4px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
.sec-box p.hint { font-size: 13px; color: var(--grey); margin-bottom: 12px; line-height: 1.5; }

/* Upload Zone & Quality Selector */
.upload-zone {
  margin-bottom: 14px; border: 1.5px dashed #B5B8C2; border-radius: 12px; padding: 18px 16px;
  text-align: center; background: #FAFBFD; cursor: pointer; display: block; transition: border-color .15s ease, background-color .15s ease;
}
.upload-zone:hover, .upload-zone.drop-active { border-color: var(--ok); background: #ECFDF5; }
.upload-zone input { display: none; }
.pcard.drop-active { border-color: var(--ok) !important; box-shadow: 0 0 0 3px rgba(24,134,84,.2); }
.pcard-acts button.rep { background: #EEF2FF; color: #1E40AF; }
.qual-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; font-size: 12px; color: var(--grey); }
.qual-pills { display: inline-flex; background: var(--soft); padding: 3px; border-radius: 8px; gap: 3px; }
.qual-pills button { padding: 5px 10px; border-radius: 6px; font-size: 12px; font-weight: 600; color: var(--grey); }
.qual-pills button.active { background: #fff; color: var(--ink); box-shadow: 0 1px 3px rgba(0,0,0,.08); }

/* Photo Grid in Editor */
.pgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(168px, 1fr)); gap: 10px; }
.pcard { border: 2px solid var(--line); border-radius: 10px; overflow: hidden; background: var(--soft); display: flex; flex-direction: column; }
.pcard.is-cover { border-color: var(--red); }
.pcard.dragging { opacity: .45; }
.pcard-img { position: relative; aspect-ratio: 4 / 3; background: #e8e9ec; cursor: zoom-in; }
.pcard-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cov-tag {
  position: absolute; top: 6px; left: 6px; background: var(--red); color: #fff;
  font-size: 10px; font-weight: 700; padding: 3px 7px; border-radius: 4px; letter-spacing: .04em;
}
.dim-tag {
  position: absolute; bottom: 6px; right: 6px; background: rgba(0,0,0,.65); color: #fff;
  font-size: 10px; font-weight: 500; padding: 2px 6px; border-radius: 4px;
}
.pcard-acts { display: flex; gap: 5px; padding: 6px; background: #fff; border-top: 1px solid var(--line); flex-wrap: wrap; }
.pcard-acts button {
  flex: 1; min-height: 36px; font-size: 12px; font-weight: 600; border-radius: 6px;
  background: var(--soft); padding: 0 6px;
}
.pcard-acts button.mk-cov { background: var(--ink); color: #fff; flex: 1 1 100%; }
.pcard-acts button.rep { background: #EEF2FF; color: #1E40AF; flex: 1 1 100%; }
.pcard-acts button.del { color: var(--red); background: #FDF2F3; }

/* Form Grid & Live Price Helper */
.fgrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.fg { display: flex; flex-direction: column; gap: 5px; }
.adr-wrap { position: relative; }
.adr-list { position: absolute; left: 0; right: 0; top: 100%; z-index: 40; margin: 4px 0 0; padding: 6px; list-style: none; background: #fff; border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 12px 32px rgba(29,31,35,.16); max-height: 300px; overflow: auto; }
.adr-list li { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; border-radius: 8px; cursor: pointer; }
.adr-list li b { font-size: 14px; font-weight: 600; color: var(--ink); }
.adr-list li small { font-size: 12.5px; color: var(--grey); }
.adr-list li[aria-selected="true"], .adr-list li:hover { background: #f3f4f5; }
.oneri { position: relative; }
.adr-list .adr-bos { cursor: default; color: var(--grey); font-size: 13px; }
.konum-secici { margin: 4px 0 8px; border-radius: 12px; overflow: hidden; border: 1px solid var(--line); background: #eef0f2; }
/* Broşür paylaşma */
.py-sheet { width: min(460px, 100%); }
.py-ilan { font-weight: 600; font-size: 15px; line-height: 1.35; }
.py-durum { font-size: 13px; color: var(--grey); margin-top: 4px; min-height: 18px; }
.py-durum.ok { color: var(--ok); }
.py-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 14px; }
.py-btn { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 52px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; background: #fff; font: inherit; font-size: 14px; font-weight: 600; color: var(--ink); cursor: pointer; text-align: center; line-height: 1.25; }
.py-btn svg { width: 20px; height: 20px; flex: none; }
.py-btn.py-wa { background: #25D366; border-color: #25D366; color: #fff; }
.py-btn:disabled { opacity: .55; cursor: progress; }
@media (max-width: 640px) {
  #paylasModal { place-items: end stretch; }
  #paylasModal .py-sheet { height: auto; max-height: 90dvh; border-radius: 18px 18px 0 0; padding-bottom: env(safe-area-inset-bottom); }
  .py-grid { grid-template-columns: 1fr; }
}
/* İlan önizlemesi (telefon / masaüstü) */
.onz { position: fixed; inset: 0; z-index: 130; background: #23262c; display: flex; flex-direction: column; }
.onz[hidden] { display: none; }
.onz-bar { display: flex; align-items: center; gap: 12px; padding: 10px 14px; background: #fff; border-bottom: 1px solid var(--line); flex-wrap: wrap; }
.onz-baslik { display: flex; flex-direction: column; min-width: 0; margin-right: auto; }
.onz-baslik b { font-size: 15px; }
.onz-baslik span { font-size: 12px; color: var(--grey); }
.onz-seg { display: inline-flex; background: var(--soft); border-radius: 999px; padding: 3px; }
.onz-seg button { border: 0; background: transparent; font: inherit; font-size: 13px; font-weight: 600; color: var(--grey); padding: 8px 14px; min-height: 38px; border-radius: 999px; cursor: pointer; }
.onz-seg button[aria-pressed="true"] { background: #fff; color: var(--ink); box-shadow: 0 1px 3px rgba(0,0,0,.12); }
.onz-kapat { min-height: 40px; }
.onz-sahne { flex: 1; overflow: auto; display: flex; justify-content: center; align-items: flex-start; padding: 16px; }
.onz-cerceve { position: relative; background: #fff; flex: none; transform-origin: top center; }
.onz-cerceve iframe { width: 100%; height: 100%; border: 0; display: block; background: #fff; }
.onz.tel .onz-cerceve { border: 10px solid #0d0e10; border-radius: 34px; overflow: hidden; box-shadow: 0 20px 60px rgba(0,0,0,.45); }
.onz.masa .onz-cerceve { border-radius: 10px; overflow: hidden; box-shadow: 0 20px 60px rgba(0,0,0,.45); }
.onz-yuk { position: absolute; inset: 0; display: grid; place-items: center; background: #fff; color: var(--grey); font-size: 14px; }
.onz-yuk[hidden] { display: none; }
@media (max-width: 640px) {
  .onz-bar { padding: 8px 10px; gap: 8px; }
  .onz-baslik span { display: none; }
  .onz-seg button { padding: 7px 10px; font-size: 12.5px; }
  .onz-kapat { padding: 0 12px; font-size: 13px; }
  .onz-sahne { padding: 0; }
  .onz.tel .onz-cerceve { border: 0; border-radius: 0; box-shadow: none; }
}
.ks-map { height: 300px; width: 100%; cursor: crosshair; z-index: 0; }
.ks-map .leaflet-control-attribution { font-size: 10px; }
.ks-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px; background: #fff; border-top: 1px solid var(--line); }
.ks-seg { display: inline-flex; background: #f1f2f4; border-radius: 999px; padding: 3px; }
.ks-seg button { border: 0; background: transparent; font: inherit; font-size: 13px; font-weight: 600; color: var(--grey); padding: 7px 14px; min-height: 34px; border-radius: 999px; cursor: pointer; }
.ks-seg button[aria-pressed="true"] { background: #fff; color: var(--ink, #1d1f23); box-shadow: 0 1px 3px rgba(0,0,0,.12); }
.ks-btn { border: 1px solid var(--line); background: #fff; font: inherit; font-size: 13px; color: var(--grey); padding: 7px 12px; min-height: 34px; border-radius: 999px; cursor: pointer; }
.ks-pin { width: 30px; height: 42px; }
@media (max-width: 640px) {
  .ks-map { height: 260px; }
  .fg label { flex-wrap: wrap; justify-content: flex-start; row-gap: 2px; }
  .fg label > span { flex: 1 1 100%; font-size: 11.5px; line-height: 1.4; }
}
.fg.span2 { grid-column: span 2; }
.fg.span3 { grid-column: 1 / -1; }
.fg label { font-size: 12px; font-weight: 600; color: var(--grey); display: flex; justify-content: space-between; align-items: center; gap: 6px; }
.fg input, .fg select, .fg textarea {
  min-height: 44px; border: 1px solid var(--line); border-radius: 9px; padding: 8px 12px; background: #fff; outline: none; width: 100%;
}
.fg textarea { min-height: 150px; resize: vertical; line-height: 1.65; }
.fg input:focus, .fg select:focus, .fg textarea:focus { border-color: var(--ink); }
.price-live { font-size: 12px; font-weight: 600; color: var(--ok); min-height: 18px; }
.price-row { display: flex; gap: 8px; }
.price-row input { flex: 1; min-width: 0; }
.price-row select { flex: none; width: 110px; }

.checks { display: flex; gap: 14px; flex-wrap: wrap; padding-top: 4px; }
.checks label { display: inline-flex; align-items: flex-start; gap: 8px; font-size: 14px; cursor: pointer; line-height: 1.4; }
.checks input { width: 18px; height: 18px; accent-color: var(--red); flex: none; margin-top: 1px; }

.status-pills { display: flex; gap: 7px; flex-wrap: wrap; }
.status-pills button {
  min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--line);
  background: #fff; font-size: 13px; font-weight: 600;
}
.status-pills button.active { background: var(--ink); color: #fff; border-color: var(--ink); }

/* SEO & Route Preview Cards */
.slug-row { display: flex; gap: 8px; align-items: center; }
.slug-prefix { font-size: 13px; color: var(--grey); background: var(--soft); padding: 10px 10px; border: 1px solid var(--line); border-radius: 9px; white-space: nowrap; }
.seo-prev-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 6px; }
.g-card { border: 1px solid var(--line); border-radius: 12px; padding: 14px; background: #fff; }
.g-card small.lbl { display: block; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--grey); margin-bottom: 8px; }
.g-url { font-size: 12px; color: #202124; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.g-title { font-size: 16px; font-weight: 500; color: #1a0dab; line-height: 1.3; margin: 3px 0 5px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.g-desc { font-size: 13px; color: #4d5156; line-height: 1.45; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.wa-card { border: 1px solid #D9FDD3; background: #F4FBF2; border-radius: 12px; padding: 12px; display: flex; gap: 10px; align-items: center; }
.wa-card img { width: 68px; height: 68px; border-radius: 8px; object-fit: cover; background: #e5e7eb; flex: none; }
.wa-card b { display: block; font-size: 13px; line-height: 1.3; margin-bottom: 3px; }
.wa-card span { display: block; font-size: 12px; color: var(--grey); line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }

/* Storage Stats Box & Upload Progress */
.cap-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-bottom: 12px; }
.cap-card { background: var(--soft); border-radius: 8px; padding: 10px 12px; }
.cap-card small { display: block; font-size: 11px; color: var(--grey); }
.cap-card b { font-size: 16px; font-weight: 600; font-feature-settings: 'tnum'; }
.cap-meter { height: 8px; border-radius: 999px; background: #E5E7EB; overflow: hidden; margin-bottom: 6px; }
.cap-meter > i { display: block; height: 100%; background: var(--ok); border-radius: 999px; transition: width .3s ease; }
.maint-acts { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
.maint-acts .btn { width: 100%; justify-content: center; min-height: 42px; font-size: 13px; white-space: normal; text-align: center; padding: 8px 14px; }

/* Full-screen Photo Sharpness Inspector */
.zoom-modal {
  position: fixed; inset: 0; z-index: 125; background: rgba(10,12,15,.94);
  display: none; flex-direction: column;
}
.zoom-modal.open { display: flex; }
.zoom-top { display: flex; justify-content: space-between; align-items: center; padding: 14px 18px; color: #fff; font-size: 13px; }
.zoom-body { flex: 1; display: grid; place-items: center; padding: 12px; overflow: auto; }
.zoom-body img { max-width: 100%; max-height: calc(100dvh - 80px); object-fit: contain; border-radius: 8px; }

/* Upload Progress Overlay */
.prog-bar-wrap { display: none; flex-direction: column; gap: 6px; margin-top: 8px; width: 100%; }
.prog-bar-wrap.on { display: flex; }
.prog-track { height: 6px; border-radius: 999px; background: rgba(255,255,255,.2); overflow: hidden; }
.prog-track > i { display: block; height: 100%; width: 0%; background: #34D399; transition: width .2s ease; }

.toast {
  position: fixed; right: 16px; left: 16px; bottom: 82px; max-width: 440px; margin-inline: auto;
  z-index: 140; background: var(--ink); color: #fff;
  padding: 12px 16px; border-radius: 10px; font-size: 14px; box-shadow: 0 10px 28px rgba(0,0,0,.25);
  display: none; text-align: center;
}
.toast.show { display: block; }

/* ==================== AUTH LOGIN GATE & ROLE VISIBILITY ==================== */
body:not(.authed) #appShell { display: none !important; }
body.authed #loginGate { display: none !important; }
/* GitHub bağlantısı, toplu silme gibi teknik bölümleri yalnızca yönetici (admin) görür; diğer tüm kullanıcılardan gizlenir */
body:not([data-role="admin"]) .admin-only { display: none !important; }

.masked-pass { -webkit-text-security: disc; }
.masked-pass.unmasked { -webkit-text-security: none; }

.login-gate {
  min-height: 100dvh; display: grid; place-items: center; padding: 20px;
  background: radial-gradient(circle at 50% 0%, #FFFFFF 0%, #EEF0F4 100%);
}
.login-card {
  width: min(410px, 100%); background: #fff; border: 1px solid var(--line); border-radius: 20px;
  padding: 30px 26px 26px; box-shadow: 0 20px 50px rgba(22,24,28,.09);
  display: flex; flex-direction: column; gap: 16px;
}
.login-brand { display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; padding-bottom: 6px; }
.login-brand img { height: 36px; width: auto; }
.login-brand span { font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--red); background: #FDF2F3; padding: 4px 10px; border-radius: 999px; }
.login-brand p { font-size: 13px; color: var(--grey); }
.pin-wrap { position: relative; display: flex; align-items: center; }
.pin-wrap input { padding-right: 68px !important; }
.pin-tog {
  position: absolute; right: 8px; height: 30px; padding: 0 10px; border-radius: 6px;
  font-size: 12px; font-weight: 600; color: var(--grey); background: var(--soft);
}
.login-err {
  display: none; font-size: 13px; font-weight: 500; color: var(--red); background: #FDF2F3;
  border: 1px solid #F6CFD4; border-radius: 9px; padding: 10px 12px; text-align: center;
}
.login-err.on { display: block; }
.user-chip {
  font-size: 12px; font-weight: 600; color: var(--ink-2); background: var(--soft);
  padding: 5px 11px; border-radius: 999px; border: 1px solid var(--line); white-space: nowrap;
}
.vault-note {
  font-size: 12px; line-height: 1.45; padding: 10px 12px; border-radius: 9px;
  background: #F4F6F9; color: var(--ink-2); border: 1px solid var(--line); margin-bottom: 10px;
}
.vault-note.ok { background: #ECFDF5; border-color: #BCEAD5; color: #146C43; }

@media (max-width: 767px) {
  input, select, textarea { font-size: 16px !important; }
}
@media (max-width: 720px) {
  .badge-adm, .hide-mob, #btnPublish { display: none !important; }
  body[data-role="admin"] #btnExportTop { display: none !important; }
  .top-l img { height: 26px; }
  .top-r { gap: 6px; }
  .top-r .btn { min-height: 36px; padding: 0 11px; font-size: 12px; }
  .dirty-banner.on { display: none; }
  .mob-pub.on { display: flex; flex-wrap: wrap; }
  .tb-top { flex-direction: column; align-items: stretch; }
  .search-box { flex: none; width: 100%; }
  .sort-pills { width: 100%; justify-content: space-between; }
  .sort-pills button { flex: 1; text-align: center; }
  .sort-pills { flex-wrap: wrap; }
  .sort-pills button.sr-ac { flex-basis: 100%; }
  .adm-cnt { display: none; }
  .list { grid-template-columns: 1fr; }
  .modal { padding: 0; }
  .sheet { max-height: 100dvh; height: 100dvh; border-radius: 0; }
  .sh-h, .sh-b, .sh-f, .ed-tabs { padding-inline: 14px; }
  .fgrid, .seo-prev-grid { grid-template-columns: 1fr 1fr; }
  .seo-prev-grid { grid-template-columns: 1fr; }
  .fg.span2 { grid-column: 1 / -1; }
  .pgrid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .pcard-acts button { min-height: 38px; }
  .slug-row { flex-direction: column; align-items: stretch; }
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
/* Mac touchpad'de yana kaydırma tarayıcıda "geri" sayılıp paneli kapatmasın */
html, body { overscroll-behavior-x: none; }
.devir { position: fixed; inset: 0; z-index: 9999; display: grid; place-items: center; padding: 24px; background: rgba(255,255,255,.97); text-align: center; }
.devir h2 { font-size: 22px; }
.devir p { margin: 8px 0 20px; color: var(--grey); }
/* Seçilebilen alanlar düz yazı kutusundan ayırt edilsin: ok işareti */
.fg.oneri input[data-oneri], .fg select { -webkit-appearance: none; appearance: none; padding-right: 34px; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' fill='none' stroke='%23666' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m1 1.5 5 5 5-5'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 13px center; }
.konum-secici { position: relative; z-index: 0; }
</style>
</head>
<body>

<!-- Encrypted Role-Based Login Gate -->
<div class="login-gate" id="loginGate">
  <form class="login-card" id="mxLoginForm" autocomplete="off">
    <div class="login-brand">
      <span class="login-logo" aria-label="Maxwell Emlak Ofisi"><img src="${BASE}maxwell-logo.svg" alt="Maxwell Emlak Ofisi"></span>
      <span>Portföy Yönetim Paneli</span>
      <p>Devam etmek için yetkili kullanıcı bilgilerinizi girin.</p>
    </div>
    <div class="login-err" id="mxLoginErr" role="alert"></div>
    <div class="fg">
      <label for="mxUser">Kullanıcı Adı</label>
      <input type="text" id="mxUser" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="Kullanıcı adınız" required>
    </div>
    <div class="fg">
      <label for="mxPin">Şifre</label>
      <div class="pin-wrap">
        <input type="text" id="mxPin" class="masked-pass" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="••••••" required>
        <button type="button" class="pin-tog" id="mxTogglePin">Göster</button>
      </div>
    </div>
    <div class="checks" style="padding-top:0">
      <label style="font-size:13px;color:var(--grey)"><input type="checkbox" id="mxRemember" checked> Bu cihazda oturumu açık tut</label>
    </div>
    <button type="submit" class="btn btn-red" id="mxLoginBtn" style="min-height:46px;font-size:15px;width:100%">Giriş Yap</button>
  </form>
</div>

<div id="appShell">
<header class="top">
  <div class="top-l">
    <a href="#top" id="brandTopLink" aria-label="Portföy Yönetimi başa dön"><img src="${BASE}maxwell-logo.svg" alt="Maxwell Emlak"></a>
    <span class="badge-adm">Portföy Yönetimi</span>
    <span class="build-badge" id="buildBadge"></span>
  </div>
  <div class="top-r">
    <span class="user-chip hide-mob" id="userChip"></span>
    <button type="button" class="btn btn-line" id="btnSettings">Sistem<span class="hide-mob"> &amp; Depo</span> <span class="cap-pill hide-mob" id="capPill">...</span></button>
    <button type="button" class="btn btn-line" id="btnExportTop">Yedek<span class="hide-mob"> İndir</span></button>
    <button type="button" class="btn btn-dark" id="btnNew">+ Yeni<span class="hide-mob"> İlan</span></button>
    <button type="button" class="btn btn-ok" id="btnPublish" disabled>Değişiklikleri Yayına Al</button>
    <button type="button" class="btn btn-line" id="btnLogout" title="Oturumu Kapat">Çıkış</button>
  </div>
</header>

<div class="container">
  <div class="dirty-banner" id="dirtyBanner">
    <div style="flex:1;min-width:220px">
      <div id="dirtyTxt" style="font-weight:500">Kaydedilmemiş değişiklikleriniz var.</div>
      <div class="prog-bar-wrap" id="deskProgWrap">
        <small id="deskProgTxt" style="color:#A7F3D0;font-size:12px">Fotoğraflar yükleniyor...</small>
        <div class="prog-track"><i id="deskProgBar"></i></div>
      </div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button type="button" class="btn btn-line" id="btnResetDraft" style="color:#16181C">Geri Al</button>
      <button type="button" class="btn btn-ok" id="btnPublish2">Kaydet ve Yayınla</button>
    </div>
  </div>

  <div class="toolbar">
    <div class="tb-top">
      <div class="search-box">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/></svg>
        <input type="search" id="admSearch" placeholder="Başlık, semt, oda (3+1) veya danışman ara...">
      </div>
      <div class="sort-pills" id="admSort" role="group" aria-label="Sıralama">
        <button type="button" data-sort="default" class="active">Vitrin Sırası</button>
        <button type="button" data-sort="priceDesc">Fiyat ↓</button>
        <button type="button" data-sort="priceAsc">Fiyat ↑</button>
        <button type="button" data-sort="newest">En Yeni</button>
        <button type="button" data-sort="oldest">En Eski</button>
        <button type="button" data-sort="manual" class="sr-ac">↕ Sıralamayı Düzenle</button>
      </div>
    </div>
    <div class="ftabs" id="admTabs" role="tablist" aria-label="Durum filtreleri"></div>
  </div>

  <div class="list" id="admList"></div>
</div>

<!-- Mobile Native-Feel Sticky Publish Bar -->
<div class="mob-pub" id="mobPubBar">
  <div style="flex:1;min-width:160px">
    <span id="mobDirtyTxt">Değişiklikler hazır</span>
    <div class="prog-bar-wrap" id="mobProgWrap">
      <small id="mobProgTxt" style="color:#A7F3D0;font-size:11px">Yükleniyor...</small>
      <div class="prog-track"><i id="mobProgBar"></i></div>
    </div>
  </div>
  <div style="display:flex;gap:6px;flex:none">
    <button type="button" class="btn btn-line" id="btnMobReset" style="min-height:40px;padding:0 12px;font-size:13px">Geri Al</button>
    <button type="button" class="btn btn-ok" id="btnMobPublish" style="min-height:40px;padding:0 16px;font-size:13px">Yayına Al</button>
  </div>
</div>

<!-- Segmented 4-Tab Listing Editor Modal -->
<div class="modal" id="edModal" role="dialog" aria-modal="true" aria-labelledby="edHeader">
  <div class="sheet">
    <div class="sh-h">
      <h2 id="edHeader">İlan Düzenle</h2>
      <div style="display:flex;gap:6px;align-items:center;flex:none">
        <button type="button" class="btn btn-line" id="edPdfBtn" style="min-height:36px;padding:0 12px;font-size:12px">📤 Broşür &amp; Paylaş</button>
        <a href="#" target="_blank" rel="noopener" class="btn btn-line hide-mob" id="edViewLive" style="min-height:36px;padding:0 12px;font-size:12px">Sitede Gör ↗</a>
        <button type="button" class="btn btn-line" id="edClose" style="min-height:36px;padding:0 12px">Kapat ✕</button>
      </div>
    </div>

    <nav class="ed-tabs" id="edTabs" role="tablist" aria-label="İlan düzenleme bölümleri">
      <button type="button" role="tab" data-etab="photos" class="active">1. Fotoğraf &amp; Durum</button>
      <button type="button" role="tab" data-etab="basic">2. Fiyat &amp; Konum</button>
      <button type="button" role="tab" data-etab="details">3. Özellik &amp; Metin</button>
      <button type="button" role="tab" data-etab="seo">4. SEO &amp; Rota</button>
    </nav>

    <div class="sh-b" id="edBodyScroll">
      <!-- TAB 1: PHOTOS & STATUS -->
      <div class="ed-pane active" data-epane="photos">
        <div class="sec-box">
          <h3>Durum ve Vitrin Ayarı</h3>
          <p class="hint">Satıldı / Kiralandı: sitede arşive geçer, 6 ay sonra otomatik kaldırılır. Pasif: siteden hemen kalkar, 10 gün içinde geri alınabilir, sonra otomatik silinir. Yanlış girilen ilan için "İlanı Sil".</p>
          <div class="status-pills" id="edDurumPills"></div>
          <p class="durum-not" id="edDurumNot" hidden></p>
          <div class="checks" style="margin-top:12px;flex-direction:column;gap:10px">
            <label><input type="checkbox" id="edVitrin"> <span><b>Ana Sayfa "Öne Çıkan İlanlar" vitrininde göster</b></span></label>
            <label><input type="checkbox" id="edFirsat"> <span><b>★ Haftanın Fırsatı</b> — ilanda dikkat çekici "Fırsat" etiketi çıkar, ilan listesinde "Haftanın Fırsatı" sekmesinde görünür ve sitede altta bildirim baloncuğu açılır</span></label>
            <label id="edTrimSoldWrap"><input type="checkbox" id="edTrimSold" checked> <span>Satıldı / Kiralandı olduğunda iç mekan galeri fotoğraflarını sunucudan otomatik temizle (yalnızca tek kapak görseli korunur, gereksiz yük birikmez)</span></label>
          </div>
        </div>

        <div class="sec-box">
          <h3>
            <span>Fotoğraflar ve Kapak Seçimi</span>
            <span id="edPhStatus" style="font-size:12px;font-weight:600;color:var(--ok)"></span>
          </h3>
          <div class="qual-bar">
            <span>Fotoğrafa dokunarak netliği tam ekran inceleyebilirsiniz.</span>
            <div class="qual-pills" id="qualPills" role="group" aria-label="Fotoğraf yükleme kalitesi">
              <button type="button" data-qmode="hd" class="active">✨ Vitrin HD (1600p)</button>
              <button type="button" data-qmode="fast">⚡ Hızlı (1280p)</button>
            </div>
          </div>
          <label class="upload-zone" id="uploadZone">
            <input type="file" id="edFileInput" accept="image/*" multiple>
            <b style="font-size:15px">+ Fotoğrafları Buraya Sürükleyin veya Seçmek İçin Dokunun</b>
            <div style="font-size:12px;color:var(--grey);margin-top:4px">Tekil bir eski/filigranlı fotoğrafı değiştirmek için fotoğrafın üstüne yeni dosyayı sürükleyebilir veya "Değiştir ↻" butonuna dokunabilirsiniz.</div>
          </label>
          <input type="file" id="edReplaceInput" accept="image/*" style="display:none">
          <div class="pgrid" id="edPhotos"></div>
        </div>
      </div>

      <!-- TAB 2: PRICE & LOCATION -->
      <div class="ed-pane" data-epane="basic">
        <div class="sec-box">
          <h3>
            <span>Temel Bilgiler ve Fiyat</span>
            <button type="button" class="btn btn-line" id="btnCleanText1" style="min-height:34px;font-size:12px;padding:0 12px">Başlığı Kurumsallaştır ✨</button>
          </h3>
          <p class="hint">Fiyat kutusuna yazdığınız rakam, sıfır hatası yapmamanız için aşağıda otomatik olarak okunuşuyla gösterilir.</p>
          <div class="fgrid">
            <div class="fg span2">
              <label for="edBaslik">İlan Başlığı</label>
              <input type="text" id="edBaslik" placeholder="Örn: Caddebostan Sahilde Deniz Manzaralı 4+1 Daire">
            </div>
            <div class="fg">
              <label for="edFiyat">Fiyat</label>
              <div class="price-row">
                <input type="text" id="edFiyat" inputmode="numeric" autocomplete="off" placeholder="23.500.000">
                <select id="edParaBirimi" aria-label="Para birimi"><option value="TRY">₺ TL</option><option value="USD">$ Dolar</option><option value="EUR">€ Euro</option></select>
              </div>
              <div class="price-live" id="edPriceLive"></div>
            </div>
            <div class="fg">
              <label for="edTip">Gayrimenkul Tipi</label>
              <select id="edTip"><option>Daire</option><option>Dubleks</option><option>İşyeri</option><option>Bina</option></select>
            </div>
            <div class="fg"><label for="edOda">Oda Sayısı / Oda Planı (örn. 3+1)</label><input type="text" id="edOda" autocomplete="off" data-oneri="1+0|1+1|2+1|3+1|3+2|4+1|4+2|5+1|5+2|6+1|6+2|7+1|7+2" placeholder="3+1"></div>
            <div class="fg"><label for="edNet">Net m²</label><input type="number" id="edNet" inputmode="numeric"></div>
            <div class="fg"><label for="edBrut">Brüt m²</label><input type="number" id="edBrut" inputmode="numeric"></div>
            <div class="fg"><label for="edSemt">Semt / Mahalle</label><input type="text" id="edSemt" autocomplete="off" data-oneri="${esc(site.semtler.map(s => s.ad).join('|'))}"></div>
            <div class="fg"><label for="edIlce">İlçe</label><input type="text" id="edIlce" value="Kadıköy"></div>
            <div class="fg span3 adr-wrap"><label for="edAdres">Açık adres <span style="font-weight:400;color:var(--grey)">(yazmaya başlayın, öneriden seçin; sitede gösterilir, boş bırakılırsa yalnızca semt görünür)</span></label>
              <input type="text" id="edAdres" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="adrList" aria-autocomplete="list" placeholder="Örn: Bağdat Caddesi 350  veya  Fırın Sokak Erenköy">
              <ul class="adr-list" id="adrList" role="listbox" hidden></ul></div>
            <div class="fg span3"><label for="edKonum">Harita konumu <span style="font-weight:400;color:var(--grey)">(haritada binaya dokunun ya da iğneyi sürükleyin; adres seçince de otomatik dolar)</span></label>
              <div class="konum-secici" id="edKonumMap">
                <div class="ks-map" id="edKonumHarita" role="application" aria-label="Konum seçme haritası: binanın üzerine dokunun"></div>
                <div class="ks-bar">
                  <div class="ks-seg" role="group" aria-label="Harita görünümü"><button type="button" data-ks="sokak" aria-pressed="true">Sokak</button><button type="button" data-ks="uydu" aria-pressed="false">Uydu</button></div>
                  <button type="button" class="ks-btn" id="edKonumSil">Konumu temizle</button>
                </div>
              </div>
              <input type="text" id="edKonum" inputmode="url" placeholder="Ya da Google Haritalar bağlantısı / 40.9671, 29.0621 yapıştırın"><div class="price-live" id="edKonumLive"></div></div>
            <div class="fg span3">
              <label for="edDanisman">Sorumlu Gayrimenkul Danışmanı</label>
              <select id="edDanisman">
                ${site.danismanlar.map(d => `<option value="${esc(d.ad)}" data-tel="${esc(d.telefon)}">${esc(d.ad)}</option>`).join('')}
                <option value="Maxwell Emlak Ofisi" data-tel="${esc(site.telefon)}">Maxwell Emlak Ofisi</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <!-- TAB 3: TECHNICAL SPECS & DESCRIPTION -->
      <div class="ed-pane" data-epane="details">
        <div class="sec-box">
          <h3>
            <span>Bina Özellikleri ve Açıklama</span>
            <button type="button" class="btn btn-line" id="btnCleanText" style="min-height:34px;font-size:12px;padding:0 12px">Metni Kurumsallaştır ✨</button>
          </h3>
          <p class="hint">Sahibinden'den kopyalanan tamamı büyük harfli ve emojili metinleri tek dokunuşla kurumsal Maxwell diline çevirebilirsiniz.</p>
          <div class="fgrid">
            <div class="fg"><label for="edKat">Bulunduğu Kat</label><input type="text" id="edKat" placeholder="Örn: 4"></div>
            <div class="fg"><label for="edKatSayisi">Toplam Kat Sayısı</label><input type="text" id="edKatSayisi" placeholder="Örn: 10"></div>
            <div class="fg"><label for="edYas">Bina Yaşı</label><input type="text" id="edYas" autocomplete="off" data-oneri="0|1-5|6-10|11-15|16-20|21-25|26-30|31 ve üstü" placeholder="Seçin veya yazın"></div>
            <div class="fg"><label for="edBanyo">Banyo Sayısı</label><input type="number" id="edBanyo" inputmode="numeric"></div>
            <div class="fg"><label for="edIsitma">Isıtma Sistemi</label><select id="edIsitma"><option value="">Belirtilmemiş</option><option>Doğalgaz Kombi</option><option>Merkezi Sistem</option><option>Merkezi Pay Ölçer</option><option>Yerden Isıtma</option><option>Doğalgaz Sobası</option><option>Kat Kaloriferi</option><option>Klima</option><option>VRV</option><option>Fancoil</option><option>Isı Pompası</option><option>Elektrikli Radyatör</option><option>Soba</option><option>Yok</option></select></div>
            <div class="fg"><label for="edOtopark">Otopark</label><select id="edOtopark"><option value="">Belirtilmemiş</option><option>Açık Otopark</option><option>Kapalı Otopark</option><option>Açık &amp; Kapalı Otopark</option><option>Yok</option></select></div>
            <div class="fg"><label for="edAidat">Aidat (₺, boş bırakılabilir)</label><input type="text" id="edAidat" inputmode="numeric" autocomplete="off" placeholder="3.500"></div>
            <div class="fg"><label for="edTapu">Tapu Durumu</label><select id="edTapu"><option value="">Belirtilmemiş</option><option>Kat Mülkiyetli</option><option>Kat İrtifaklı</option><option>Hisseli Tapu</option><option>Müstakil Tapulu</option><option>Arsa Tapulu</option><option>Kooperatif Hisseli Tapu</option><option>İntifa Hakkı Tesisli</option><option>Yurt Dışı Tapulu</option><option>Tapu Kaydı Yok</option></select></div>
            <div class="fg"><label for="edKullanim">Kullanım Durumu</label><select id="edKullanim"><option value="">Belirtilmemiş</option><option>Boş</option><option>Kiracılı</option><option>Mülk Sahibi</option></select></div>
            <div class="fg"><label for="edMutfak">Mutfak</label><select id="edMutfak"><option value="">Belirtilmemiş</option><option>Açık Mutfak</option><option>Kapalı Mutfak</option></select></div>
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
            <div class="fg span3"><label for="edReels">Instagram Reels videosu (isteğe bağlı)</label><input id="edReels" type="url" inputmode="url" autocomplete="off" placeholder="https://www.instagram.com/reel/…  (Reels'te Paylaş → Bağlantıyı kopyala)"><small id="edReelsNot" class="hint" style="display:block;margin-top:6px;color:#667">Link eklenirse ilan sayfasının galerisinde video kartı çıkar; ziyaretçi oynat'a basınca Reels Instagram'da açılır.</small></div>
          </div>
        </div>
      </div>

      <!-- TAB 4: SEO & URL ROUTE MANAGEMENT -->
      <div class="ed-pane" data-epane="seo">
        <div class="sec-box">
          <h3>
            <span>URL Rotası (Slug) ve Arama Motoru (SEO)</span>
            <button type="button" class="btn btn-line" id="btnRegenSlug" style="min-height:32px;font-size:12px;padding:0 12px">Rotayı Başlıktan Üret</button>
          </h3>
          <p class="hint">Her ilan Google'ın doğrudan indekslediği gerçek bir statik HTML sayfasına (<code>/ilan/.../</code>) sahiptir. Mevcut bir ilanın rotasını değiştirirseniz eski adres otomatik olarak yeni adrese yönlendirilir (kırık link oluşmaz).</p>
          <div class="fgrid">
            <div class="fg span3">
              <label for="edSlug">Kalıcı Sayfa Rotası (URL Slug)</label>
              <div class="slug-row">
                <span class="slug-prefix">/ilan/</span>
                <input type="text" id="edSlug" placeholder="caddebostan-deniz-manzarali-3-1-daire">
              </div>
              <small id="edRedirectNote" style="font-size:12px;color:var(--ok)"></small>
            </div>
            <div class="fg span3">
              <label for="edSeoTitle">Özel SEO Başlığı (Boş bırakılırsa otomatik oluşturulur)</label>
              <input type="text" id="edSeoTitle" placeholder="Otomatik: İlan Başlığı | Fiyat | Maxwell Emlak">
            </div>
            <div class="fg span3">
              <label for="edSeoDesc">Özel Google Meta Açıklaması (İsteğe bağlı, 150–160 karakter önerilir)</label>
              <textarea id="edSeoDesc" style="min-height:78px" placeholder="Boş bırakılırsa semt, fiyat ve ilan açıklamasından otomatik üretilir..."></textarea>
            </div>
          </div>

          <div class="seo-prev-grid">
            <div class="g-card">
              <small class="lbl">Google Arama Önizlemesi</small>
              <div class="g-url" id="prevGUrl">maxwellemlak.com › ilan › ...</div>
              <div class="g-title" id="prevGTitle">-</div>
              <div class="g-desc" id="prevGDesc">-</div>
            </div>
            <div>
              <small class="lbl" style="display:block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--grey);margin-bottom:8px">WhatsApp Link Paylaşım Önizlemesi</small>
              <div class="wa-card">
                <img id="prevWaImg" src="" alt="">
                <div>
                  <b id="prevWaTitle">-</b>
                  <span id="prevWaDesc">-</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="sh-f">
      <button type="button" class="btn btn-danger-line" id="edDelete">İlanı Sil</button>
      <div style="display:flex;gap:8px;margin-left:auto">
        <button type="button" class="btn btn-line" id="edOnizle" title="İlanın sitede nasıl görüneceğini telefon ve masaüstü görünümünde gösterir">👁 Önizle</button>
        <button type="button" class="btn btn-line" id="edCancel">Vazgeç</button>
        <button type="button" class="btn btn-red" id="edSave">Değişikliği Uygula</button>
      </div>
    </div>
  </div>
</div>

<!-- Sistem & Depo: herkes istatistik ve yedekleri görür; GitHub bağlantısı ve toplu silme yalnızca admin -->
<div class="modal" id="ghModal" role="dialog" aria-modal="true" aria-labelledby="ghHeader">
  <div class="sheet" style="max-width:560px">
    <div class="sh-h">
      <h2 id="ghHeader">Sistem, Depolama ve Yedekler</h2>
      <button type="button" class="btn btn-line" id="ghClose" style="min-height:36px;padding:0 12px">Kapat ✕</button>
    </div>
    <div class="sh-b">
      <div class="sec-box">
        <h3>Portföy ve Fotoğraf Deposu</h3>
        <p class="hint">Silinen ilanların sayfaları ve kullanılmayan fotoğrafları yayına alındığında otomatik temizlenir. Pasif ilanlar 10 gün, satılan / kiralanan ilanlar 6 ay sonra kendiliğinden kaldırılır.</p>
        <div class="cap-grid">
          <div class="cap-card"><small>Aktif Portföy</small><b id="stActive">-</b></div>
          <div class="cap-card"><small>Satıldı / Arşiv</small><b id="stArchived">-</b></div>
          <div class="cap-card"><small>Fotoğraf Dosyası</small><b id="stFiles">-</b></div>
          <div class="cap-card"><small>Fotoğraf Deposu</small><b id="stSize">-</b></div>
        </div>
        <div class="cap-meter"><i id="stBar" style="width:4%"></i></div>
        <div style="font-size:12px;color:var(--grey)" id="stNote"></div>
        <div class="maint-acts admin-only">
          <button type="button" class="btn btn-line" id="btnTrimAllSold">Satılan İlanların Galeri Fotoğraflarını Temizle (Kapağı Koru)</button>
          <button type="button" class="btn btn-danger-line" id="btnPurgeAllSold">Satılan Tüm Arşiv İlanlarını Tamamen Sil</button>
        </div>
      </div>

      <div class="sec-box">
        <h3>Yedekler</h3>
        <p class="hint">Yedek dosyası tüm ilanları, sıralamayı ve fotoğraf bilgilerini içerir. Düzenli yedek alıp bilgisayarınızda saklayın. Geri yüklediğinizde liste yedekteki hâline döner; "Yayına Al"a basana kadar sitede hiçbir şey değişmez.</p>
        <div class="maint-acts">
          <button type="button" class="btn btn-line" id="btnExportModal">⬇ Portföy Yedeği İndir</button>
          <button type="button" class="btn btn-line" id="btnIz">Sorun kaydını kopyala</button>
          <button type="button" class="btn btn-line" id="btnImportBackup">⬆ Yedekten Geri Yükle</button>
          <input type="file" id="importBackupInput" accept=".json,application/json" hidden>
        </div>
      </div>

      <div class="sec-box admin-only">
        <h3>GitHub Otomatik Yayın Bağlantısı</h3>
        <p class="hint">Erişim anahtarını kaydedip senkronladığınızda, uçtan uca RSA-2048 şifrelemeyle bulut kasasına yazılır; böylece <b>eakyurek</b> kullanıcısı kendi telefon veya bilgisayarından hiçbir teknik ekran görmeden doğrudan yayın yapabilir.</p>
        <div class="vault-note" id="vaultStatus">Bulut yayın kasası kontrol ediliyor...</div>
        <div style="display:flex;flex-direction:column;gap:10px">
          <div class="fg"><label for="ghRepo">GitHub Depo (kullanıcı/depo)</label><input type="text" id="ghRepo" placeholder="orkunserhan/maxwell-emlak-onizleme"></div>
          <div class="fg"><label for="ghBranch">Dal (Branch)</label><input type="text" id="ghBranch" value="main"></div>
          <div class="fg"><label for="ghToken">GitHub Erişim Anahtarı (Fine-grained Token)</label><input type="text" id="ghToken" class="masked-pass" autocomplete="off" spellcheck="false" placeholder="github_pat_..."></div>
        </div>
      </div>
    </div>
    <div class="sh-f admin-only">
      <button type="button" class="btn btn-red" id="ghSave" style="margin-left:auto">Bağlantıyı Kaydet ve Tüm Cihazlara Aktif Et</button>
    </div>
  </div>
</div>

<!-- Custom Touch-Friendly Confirmation Modal -->
<div class="onz" id="onzModal" role="dialog" aria-modal="true" aria-label="İlan önizlemesi" hidden>
  <div class="onz-bar">
    <div class="onz-baslik"><b>Önizleme</b><span>Sitede böyle görünecek · henüz yayında değil</span></div>
    <div class="onz-seg" role="group" aria-label="Görünüm"><button type="button" data-onz="tel" aria-pressed="true">📱 Telefon</button><button type="button" data-onz="masa" aria-pressed="false">🖥 Masaüstü</button></div>
    <button type="button" class="btn btn-red onz-kapat" id="onzKapat">Düzenlemeye dön</button>
  </div>
  <div class="onz-sahne" id="onzSahne"><div class="onz-cerceve" id="onzCerceve"><iframe id="onzFrame" title="İlan önizlemesi"></iframe><div class="onz-yuk" id="onzYuk">Önizleme hazırlanıyor…</div></div></div>
</div>

<div class="modal" id="paylasModal" role="dialog" aria-modal="true" aria-labelledby="pyBaslik" style="z-index:112">
  <div class="sheet py-sheet">
    <div class="sh-h">
      <h2 id="pyBaslik">Broşürü Paylaş</h2>
      <button type="button" class="btn btn-line" id="pyKapat" style="min-height:36px;padding:0 12px">Kapat ✕</button>
    </div>
    <div class="sh-b">
      <p class="py-ilan" id="pyIlan"></p>
      <p class="py-durum" id="pyDurum" aria-live="polite"></p>
      <div class="py-grid">
        <button type="button" class="py-btn py-wa" data-py="wa"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91A9.9 9.9 0 0 0 12.04 2Zm5.8 14.13c-.24.68-1.41 1.3-1.95 1.35-.5.05-1.13.07-1.82-.12-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.17-4.94-4.36-.14-.19-1.18-1.57-1.18-3s.75-2.13 1.02-2.42c.27-.29.58-.36.78-.36h.56c.18 0 .42-.07.66.5.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.3-.13.59.17.29.74 1.22 1.58 1.97 1.09.97 2.01 1.27 2.3 1.41.29.14.46.12.63-.07.17-.19.72-.84.92-1.13.19-.29.38-.24.65-.14.26.1 1.68.79 1.97.94.29.14.48.22.55.34.07.12.07.7-.17 1.38Z"/></svg><span>WhatsApp ile gönder</span></button>
        <button type="button" class="py-btn" data-py="mail"><span aria-hidden="true">✉️</span><span>E-posta ile gönder</span></button>
        <button type="button" class="py-btn" data-py="indir"><span aria-hidden="true">⬇</span><span>PDF broşür indir</span></button>
        <button type="button" class="py-btn" data-py="yazdir"><span aria-hidden="true">🖨</span><span>Broşürü yazdır</span></button>
        <button type="button" class="py-btn" data-py="link"><span aria-hidden="true">🔗</span><span>İlan linkini kopyala</span></button>
      </div>
      <p class="hint" id="pyNot" style="margin-top:12px"></p>
    </div>
  </div>
</div>

<div class="modal" id="confirmModal" role="dialog" aria-modal="true" aria-labelledby="cfmTitle" style="z-index:115">
  <div class="sheet" style="max-width:420px;height:auto;max-height:90dvh;border-radius:16px;margin:16px">
    <div class="sh-h"><h2 id="cfmTitle">İşlemi Onayla</h2></div>
    <div class="sh-b" style="padding:18px 20px"><p id="cfmDesc" style="font-size:15px;color:var(--ink-2);line-height:1.55"></p></div>
    <div class="sh-f">
      <button type="button" class="btn btn-line" id="cfmCancel">Vazgeç</button>
      <button type="button" class="btn btn-red" id="cfmOk">Onayla ve Sil</button>
    </div>
  </div>
</div>

<!-- Full-Screen Photo Quality & Sharpness Inspector -->
<div class="zoom-modal" id="zoomModal" role="dialog" aria-modal="true" aria-label="Fotoğraf önizleme">
  <div class="zoom-top">
    <span id="zoomMeta">Fotoğraf Önizleme</span>
    <button type="button" class="btn btn-line" id="zoomClose" style="min-height:36px;padding:0 14px;background:rgba(255,255,255,.14);color:#fff;border-color:transparent">Kapat ✕</button>
  </div>
  <div class="zoom-body" id="zoomBody"><img id="zoomImg" src="" alt=""></div>
</div>

</div><!-- /#appShell -->

<div class="toast" id="toast"></div>

<script>window.SITE_BASE=${JSON.stringify(BASE)};window.MEDYA_BASE=${JSON.stringify(site.medyaBase ? String(site.medyaBase).replace(/\/?$/, '/') : '')};window.FOTO_API=${JSON.stringify(site.fotoApi ? String(site.fotoApi).replace(/\/?$/, '/') : '')};window.SEMT_KOORD=${JSON.stringify(Object.fromEntries(site.semtler.filter(x => x.lat).map(x => [x.ad.toLocaleLowerCase('tr'), [x.lat, x.lng]])))};window.INITIAL_ADMIN_STATE=${initialPayload};</script>
<script src="${BASE}assets/brochure.js?v=${ASSET_VER}" defer></script>
<script src="${BASE}assets/yonetim.js?v=${ASSET_VER}" defer></script>
</body>
</html>`;
}
