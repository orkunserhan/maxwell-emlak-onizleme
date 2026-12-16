import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildYonetimHtml } from './yonetim-template.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
// Canlı site (maxwellemlak.com) varsayılandır; önizleme derlemesi için SITE_MODE=preview ya da --preview.
const isProd = !(process.env.SITE_MODE === 'preview' || args.includes('--preview'));
const outIdx = args.indexOf('--out');
const OUT_DIR = outIdx !== -1 && args[outIdx + 1] ? path.resolve(ROOT, args[outIdx + 1]) : ROOT;

const ORIGIN = isProd ? 'https://maxwellemlak.com' : 'https://orkunserhan.github.io';
const BASE = isProd ? '/' : '/maxwell-emlak-onizleme/';
const ROBOTS_DEFAULT = isProd ? 'index, follow' : 'noindex, nofollow';
const ASSET_VER = '20261216b';

const ilanlar = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'ilanlar.json'), 'utf8'));
// İlan videoları (Reels): slug → { dosya, kapak, sure (sn), instagram }
const reelKart = (vid, th, o, cls) => {
  const kapak = vid.kapak ? BASE + vid.kapak : mu(th.full);
  const sure = vid.sure ? `${Math.floor(vid.sure / 60)}:${String(vid.sure % 60).padStart(2, '0')}` : '';
  return `<a class="${cls}" href="${esc(vid.instagram)}" target="_blank" rel="noopener" data-reel aria-label="İlan videosunu Instagram'da izle">
            <img loading="lazy" src="${esc(kapak)}" alt="${esc(o.baslik)} — ilan videosu">
            <span class="reel-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg></span>
            <span class="reel-alt"><svg class="i" aria-hidden="true"><use href="#i-ig"/></svg>İlan videosu${sure ? `<em>${sure}</em>` : ''}</span>
          </a>`;
};
const videolar = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'videolar.json'), 'utf8')); } catch { return {}; } })();
// Sıralamanın tek kaynağı dosyadaki sıra (panelde sürükle-bırak / Öne Çıkar ile belirlenir)
ilanlar.forEach((o, i) => { o.sira = i + 1; });
const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'site.json'), 'utf8'));
const mediaMetaPath = path.join(ROOT, 'data', 'medya-meta.json');

/* Para birimi: ilanlar TRY, USD veya EUR girilebilir. Fiyat filtresi/sıralaması için
   TL karşılığı derleme anında TCMB günlük kurundan hesaplanır (erişilemezse site.json > kurlar). */
const PARA = { TRY: '₺', USD: '$', EUR: '€' };
const KUR = { TRY: 1, USD: Number(site.kurlar?.USD) || 0, EUR: Number(site.kurlar?.EUR) || 0 };
try {
  const r = await fetch('https://www.tcmb.gov.tr/kurlar/today.xml', { signal: AbortSignal.timeout(6000) });
  if (r.ok) {
    const xml = await r.text();
    for (const c of ['USD', 'EUR']) {
      const m = xml.match(new RegExp(`Kod="${c}"[\\s\\S]*?<ForexSelling>([\\d.]+)</ForexSelling>`));
      if (m && +m[1] > 0) KUR[c] = +m[1];
    }
  }
} catch { /* çevrimdışı derleme: site.json kurları kullanılır */ }
const curOf = o => (PARA[o?.paraBirimi] ? o.paraBirimi : 'TRY');
const fiyatTL = o => {
  const k = KUR[curOf(o)];
  return o?.fiyat && k ? Math.round(o.fiyat * k) : null;
};
const mediaMeta = JSON.parse(fs.readFileSync(mediaMetaPath, 'utf8'));

/* İlan fotoğrafları için ayrı adres (Cloudflare R2). site.json > medyaBase boşsa fotoğraflar
   eskisi gibi sitenin kendi /medya klasöründen sunulur. Danışman ve hero görselleri her zaman sitede kalır. */
// Google Tag Manager ve Search Console: data/site.json > googleTagManager ("GTM-XXXXXXX") / googleSiteVerification
const GTM_ID = /^GTM-[A-Z0-9]+$/i.test(String(site.googleTagManager || '').trim()) ? String(site.googleTagManager).trim().toUpperCase() : '';
const GSV = String(site.googleSiteVerification || '').trim().replace(/^.*content="([^"]+)".*$/, '$1');
const GTM_HEAD = GTM_ID ? `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied',wait_for_update:500});try{if(localStorage.getItem('cerezOnay')==='evet')gtag('consent','update',{ad_storage:'granted',ad_user_data:'granted',ad_personalization:'granted',analytics_storage:'granted'});}catch(e){}</script>
<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');</script>
` : '';
const GTM_BODY = GTM_ID ? `<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${GTM_ID}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
` : '';
const CEREZ_BAR = GTM_ID ? `<div class="cerez-bar" id="cerezBar" role="region" aria-label="Çerez tercihi" hidden>
  <p>Sitemizi geliştirmek için ziyaret istatistiklerini çerezlerle ölçüyoruz. <a href="${BASE}cerez-politikasi/">Çerez Politikası</a></p>
  <div><button type="button" class="btn btn-soft" data-cerez="hayir">Reddet</button><button type="button" class="btn btn-dark" data-cerez="evet">Kabul et</button></div>
</div>
` : '';
const MEDYA_BASE = site.medyaBase ? String(site.medyaBase).replace(/\/?$/, '/') : '';
const isIlanMedya = rel => /^medya\/ilanlar\//.test(String(rel || ''));
const mu = rel => (MEDYA_BASE && isIlanMedya(rel) ? MEDYA_BASE : BASE) + rel;

/* ==================== 0. ORPHAN MEDIA GARBAGE COLLECTION ==================== */
if (OUT_DIR === ROOT) {
  const referencedMedia = new Set();
  for (const o of ilanlar) {
    if (o.kapak) referencedMedia.add(o.kapak);
    for (const p of (o.fotograflar || [])) {
      if (p) referencedMedia.add(p);
    }
  }
  const keepFiles = new Set();
  for (const rel of referencedMedia) {
    keepFiles.add(rel);
    const m = mediaMeta[rel];
    if (m && m.sm) keepFiles.add(m.sm);
    else keepFiles.add(rel.replace(/\.(webp|jpe?g|png)$/i, '-sm.$1'));
  }

  let metaPruned = 0;
  for (const key of Object.keys(mediaMeta)) {
    if (key.startsWith('medya/ilanlar/') && !referencedMedia.has(key)) {
      delete mediaMeta[key];
      metaPruned++;
    }
  }
  if (metaPruned > 0) {
    fs.writeFileSync(mediaMetaPath, JSON.stringify(mediaMeta, null, 2) + '\n', 'utf8');
  }

  const ilanMediaDir = path.join(ROOT, 'medya', 'ilanlar');
  let filesRemoved = 0;
  if (fs.existsSync(ilanMediaDir)) {
    for (const fname of fs.readdirSync(ilanMediaDir)) {
      const rel = `medya/ilanlar/${fname}`;
      if (!keepFiles.has(rel)) {
        fs.unlinkSync(path.join(ilanMediaDir, fname));
        filesRemoved++;
      }
    }
  }
  if (filesRemoved > 0 || metaPruned > 0) {
    console.log(`Garbage collection: removed ${filesRemoved} unreferenced media files and ${metaPruned} stale metadata entries.`);
  }
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtPrice = (n, cur = 'TRY') => n ? Number(n).toLocaleString('tr-TR') + ' ' + (PARA[cur] || '₺') : 'Fiyat sorunuz';
const fmtTelClean = t => String(t || '').replace(/\D/g, '').replace(/^0/, '90');
const fmtTelPretty = t => {
  const c = fmtTelClean(t);
  return c.length === 12 ? `+${c.slice(0, 2)} ${c.slice(2, 5)} ${c.slice(5, 8)} ${c.slice(8, 10)} ${c.slice(10, 12)}` : t;
};
const waLink = (text, phone = site.whatsapp) => `https://wa.me/${fmtTelClean(phone)}?text=${encodeURIComponent(text)}`;
const fullUrl = relPath => `${ORIGIN}${BASE}${relPath.replace(/^\/+/, '')}`;

const CLOSED_SET = new Set(['Satıldı', 'Kiralandı']);
// Taslak (hiç yayınlanmamış) ve Pasif (geçici kaldırılmış, 10 gün sonra silinir) ilanlar sitede yer almaz
const GIZLI_SET = new Set(['Taslak', 'Pasif']);
const isActive = o => !CLOSED_SET.has(o.durum) && !GIZLI_SET.has(o.durum);
const isClosed = o => CLOSED_SET.has(o.durum);

const activeListings = ilanlar.filter(isActive);
const forSaleListings = activeListings.filter(o => o.durum === 'Satılık' || o.durum === 'Projeden');
const forRentListings = activeListings.filter(o => o.durum === 'Kiralık');
const closedListings = ilanlar.filter(isClosed);

// Compute consultant counts dynamically from active listings
const agentCountMap = {};
activeListings.forEach(o => { agentCountMap[o.danisman] = (agentCountMap[o.danisman] || 0) + 1; });
const agentMap = new Map(site.danismanlar.map(d => [d.ad, d]));

// Normalize semt names (trim + match canonical casing) and auto-register any new neighborhoods added via /yonetim/
const canonicalSemtByLower = new Map(site.semtler.map(s => [s.ad.toLocaleLowerCase('tr'), s.ad]));
for (const o of ilanlar) {
  if (o.semt) {
    const trimmed = String(o.semt).trim().replace(/\s+/g, ' ');
    // Bilinen semt ise kayıtlı yazımı; yeni bir semt tamamı büyük / küçük harfle girildiyse "Çiftehavuzlar" biçimine çevrilir
    const duzgun = (trimmed === trimmed.toLocaleUpperCase('tr') || trimmed === trimmed.toLocaleLowerCase('tr'))
      ? trimmed.toLocaleLowerCase('tr').replace(/(^|[\s-])(\S)/g, (m, a, c) => a + c.toLocaleUpperCase('tr'))
      : trimmed;
    o.semt = canonicalSemtByLower.get(trimmed.toLocaleLowerCase('tr')) || duzgun;
  }
}

const mergedSemtDefs = [...site.semtler];
const knownSemtSet = new Set(site.semtler.map(s => s.ad.toLocaleLowerCase('tr')));
for (const o of activeListings) {
  if (!o.semt) continue;
  const key = o.semt.toLocaleLowerCase('tr');
  if (!knownSemtSet.has(key)) {
    knownSemtSet.add(key);
    mergedSemtDefs.push({
      ad: o.semt,
      ilce: o.ilce || 'İstanbul',
      gorsel: o.kapak || 'medya/hero/salon-adalar-960.webp'
    });
  }
}

// Compute semt counts dynamically
const semtStats = mergedSemtDefs.map(s => {
  const ls = activeListings.filter(o => o.semt === s.ad);
  const satCnt = ls.filter(o => o.durum === 'Satılık' || o.durum === 'Projeden').length;
  const kirCnt = ls.filter(o => o.durum === 'Kiralık').length;
  return { ...s, total: ls.length, satCnt, kirCnt };
}).sort((a, b) => b.total - a.total || a.ad.localeCompare(b.ad, 'tr'));

/* ==================== KONUM (harita + 360° sokak görünümü) ====================
   İlanda konum (enlem/boylam) girilmişse tam nokta iğneyle gösterilir; girilmemişse semt gösterilir.
   Sokak görünümü: ilan konumu > semtin kayıtlı panoraması > semt merkezi. */
function semtSlugOf(ad) { return String(ad).toLocaleLowerCase('tr').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
const semtDefOf = ad => site.semtler.find(x => x.ad.toLocaleLowerCase('tr') === String(ad || '').toLocaleLowerCase('tr'));
const svEmbed = (lat, lng, h = 0) => `https://maps.google.com/maps?q=&layer=c&cbll=${lat},${lng}&cbp=11,${h},0,0,0&output=svembed&hl=tr`;
const panoEmbed = (p, h = 0) => `https://www.google.com/maps/embed?pb=!4v1!6m8!1m7!1s${p[0]}!2m2!1d${p[1]}!2d${p[2]}!3f${h}!4f0!5f0.8`;
function konumOf(o) {
  const k = o.konum && Number.isFinite(+o.konum.lat) && Number.isFinite(+o.konum.lng) ? { lat: +o.konum.lat, lng: +o.konum.lng } : null;
  const sd = semtDefOf(o.semt);
  const bolge = `${o.semt}, ${o.ilce} / İstanbul`;
  const adres = String(o.adres || '').trim();
  const q = k ? `${k.lat},${k.lng}` : (adres ? `${adres}, ${o.ilce}, İstanbul` : `${o.semt}, ${o.ilce}, İstanbul`);
  const sv = k ? svEmbed(k.lat, k.lng) : sd?.pano ? panoEmbed(sd.pano) : (sd?.lat ? svEmbed(sd.lat, sd.lng) : '');
  return {
    tam: !!(k || adres),
    baslik: adres || bolge,
    alt: adres ? bolge : '',
    harita: `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=${k ? 17 : adres ? 17 : 15}&hl=tr&output=embed`,
    sv,
    yol: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`,
    ac: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
  };
}
function konumKutusu(K, title) {
  return `<div class="konum-box" data-map="${esc(K.harita)}" data-sv="${esc(K.sv)}">
          <iframe class="konum-f" title="${esc(title)}" loading="lazy" allowfullscreen referrerpolicy="no-referrer-when-downgrade" src="${esc(K.harita)}"></iframe>
          <div class="konum-tabs" role="group" aria-label="Görünüm">
            <button type="button" data-kv="map" aria-pressed="true"><svg class="i"><use href="#i-map"/></svg>Harita</button>
            ${K.sv ? `<button type="button" data-kv="sv" aria-pressed="false"><svg class="i"><use href="#i-street"/></svg>360° Sokak görünümü</button>` : ''}
          </div>
        </div>`;
}

/* ==================== HAFTANIN FIRSATI ====================
   Panelde "Haftanın Fırsatı" işaretlenen aktif ilanlar: kartta ★ Fırsat etiketi, ilan listesinde
   ayrı sekme, ana sayfa ve ilan listesinde altta kapatılabilir bildirim baloncuğu. */
const firsatMi = o => !!o.firsat && isActive(o);
const FIRSAT_BASLIK = site.firsatBaslik || 'Haftanın Fırsatı İlanları';
const FIRSAT_METIN = site.firsatMetin || 'Kaçırılmayacak fiyatlarla en gözde ilanlarımızı hemen keşfedin!';
function firsatBaloncuk() {
  const n = ilanlar.filter(firsatMi).length;
  if (!n) return '';
  return `<aside class="firsat-pop" id="firsatPop" hidden aria-label="${esc(FIRSAT_BASLIK)}">
  <a class="firsat-pop-a" href="${BASE}ilanlar/?d=Firsat">
    <span class="firsat-pop-i" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="currentColor"/></svg></span>
    <span class="firsat-pop-t"><b>${esc(FIRSAT_BASLIK)}</b><small>${esc(FIRSAT_METIN)}</small></span>
  </a>
  <button class="firsat-pop-x" type="button" aria-label="Bildirimi kapat"><svg class="i"><use href="#i-x"/></svg></button>
</aside>`;
}

function getThumb(rel) {
  if (!rel) return { src: '', full: '', w: 640, h: 480, fullW: 1440, fullH: 1080 };
  const m = mediaMeta[rel];
  if (!m) return { src: rel, full: rel, w: 640, h: 480, fullW: 1440, fullH: 1080 };
  return {
    src: m.sm || rel,
    full: rel,
    w: m.smW || m.w || 640,
    h: m.smH || m.h || 480,
    fullW: m.w || 1440,
    fullH: m.h || 1080
  };
}

const SVG_SPRITE = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <symbol id="i-pin" viewBox="0 0 24 24"><path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></symbol>
  <symbol id="i-bed" viewBox="0 0 24 24"><path d="M3 18V7M3 13h18v5M21 13a3 3 0 0 0-3-3h-7v3"/><circle cx="7" cy="10.5" r="1.6"/></symbol>
  <symbol id="i-bath" viewBox="0 0 24 24"><path d="M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM6 12V6a2 2 0 0 1 4 0M7 19l-1 2M17 19l1 2"/></symbol>
  <symbol id="i-area" viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></symbol>
  <symbol id="i-floor" viewBox="0 0 24 24"><path d="M4 20h16M6 20V8l6-4 6 4v12M10 20v-5h4v5"/></symbol>
  <symbol id="i-age" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></symbol>
  <symbol id="i-heart" viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></symbol>
  <symbol id="i-arrow" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>
  <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/></symbol>
  <symbol id="i-grid" viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></symbol>
  <symbol id="i-list" viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></symbol>
  <symbol id="i-filter" viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></symbol>
  <symbol id="i-x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></symbol>
  <symbol id="i-check" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></symbol>
  <symbol id="i-phone" viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></symbol>
  <symbol id="i-cal" viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/></symbol>
  <symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 8h16M4 16h16"/></symbol>
  <symbol id="i-left" viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></symbol>
  <symbol id="i-right" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></symbol>
  <symbol id="i-home" viewBox="0 0 24 24"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></symbol>
  <symbol id="i-street" viewBox="0 0 24 24"><circle cx="12" cy="5" r="2.2"/><path d="M9.5 21v-6l-1.5-1v-3.5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2V14l-1.5 1v6"/><ellipse cx="12" cy="21" rx="7" ry="1.6"/></symbol>
  <symbol id="i-nav" viewBox="0 0 24 24"><path d="M3 11l18-8-8 18-2-8z"/></symbol>
  <symbol id="i-ext" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></symbol>
  <symbol id="i-map" viewBox="0 0 24 24"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/></symbol>
  <symbol id="i-key" viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/></symbol>
  <symbol id="i-ig" viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r=".8" fill="currentColor" stroke="none"/></symbol>
  <symbol id="i-doc" viewBox="0 0 24 24"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M9 13h6M9 17h4"/></symbol>
  <symbol id="i-print" viewBox="0 0 24 24"><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/></symbol>
  <symbol id="i-wa" viewBox="0 0 24 24"><path fill="currentColor" stroke="none" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6-.3.4c.1.3.6 1 1.3 1.6.9.8 1.6 1 1.9 1.2.2.1.4.1.5-.1l.7-.9c.2-.2.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.3z"/></symbol>
</svg>`;

// İlan tarihi (YYYY-AA-GG) → "16 Aralık 2026"
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
function trTarih(t) {
  const m = String(t || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${+m[3]} ${AYLAR[+m[2] - 1]} ${m[1]}` : '';
}

function renderCardStatic(o) {
  const th = getThumb(o.kapak);
  const altTh = o.fotograflar[1] ? getThumb(o.fotograflar[1]) : null;
  const tagCls = o.durum === 'Kiralık' ? 'kir' : o.durum === 'Projeden' ? 'proj' : isClosed(o) ? 'sold' : '';
  const metaParts = [
    o.semt,
    o.oda,
    o.netM2 ? `${o.netM2} m² net` : (o.brutM2 ? `${o.brutM2} m²` : ''),
    o.banyo ? `${o.banyo} banyo` : ''
  ].filter(Boolean);
  const ozet = (o.aciklama || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  return `<article class="card">
    <div class="card-ph">
      ${th.src
        ? `<img loading="lazy" decoding="async" src="${esc(mu(th.src))}" srcset="${esc(mu(th.src))} 640w, ${esc(mu(th.full))} 1440w" sizes="(max-width:640px) 92vw, (max-width:1023px) 46vw, 31vw" width="${th.w}" height="${th.h}" alt="${esc(o.baslik)}">${altTh && altTh.src ? `<img class="alt" loading="lazy" decoding="async" src="${esc(mu(altTh.src))}" width="${altTh.w}" height="${altTh.h}" alt="">` : ''}`
        : `<span class="noimg"><svg class="i"><use href="#i-area"/></svg>Fotoğraf hazırlanıyor</span>`}
      <div class="card-tags">
        <span class="tag ${tagCls}">${esc(o.durum)}</span>
        ${firsatMi(o) ? '<span class="tag firsat">★ Fırsat</span>' : ''}
        ${o.denizManzarasi ? '<span class="tag sea">Deniz manzaralı</span>' : ''}
      </div>
      <button class="fav" type="button" data-s="${esc(o.slug)}" aria-pressed="false" aria-label="Favorilere ekle"><svg class="i"><use href="#i-heart"/></svg></button>
    </div>
    <div class="card-b">
      <div>
        <p class="card-pr">${isClosed(o) ? esc(o.durum) : esc(fmtPrice(o.fiyat, curOf(o))) + (o.durum === 'Kiralık' ? ' <small>/ ay</small>' : '')}</p>
        <h3 class="card-t">${esc(o.baslik)}</h3>
        <p class="card-m">${metaParts.map(p => esc(p)).join('<i></i>')}</p>
      </div>
      ${ozet ? `<p class="card-excerpt">${esc(ozet)}</p>` : ''}
      <div class="card-foot"><span>${esc(o.danisman)}</span><strong>İlanı incele <svg class="i"><use href="#i-arrow"/></svg></strong></div>
    </div>
    <a class="card-a" href="${BASE}ilan/${esc(o.slug)}/" aria-label="${esc(o.baslik)}"></a>
  </article>`;
}

function renderConsultantRow(d) {
  const n = agentCountMap[d.ad] || 0;
  const waHref = waLink(`Merhaba ${d.ad.split(' ')[0]} Hanım/Bey, Maxwell Emlak web sitesinden ulaşıyorum. Bilgi almak istiyorum.`, d.whatsapp);
  const ilanHref = `${BASE}ilanlar/?ag=${encodeURIComponent(d.ad)}`;
  return `<article class="ag-row">
    <a class="ag-av" href="${ilanHref}" tabindex="-1" aria-hidden="true"><img loading="lazy" decoding="async" src="${esc(mu(d.gorsel))}" width="72" height="72" alt=""></a>
    <div class="ag-tx">
      <a href="${ilanHref}"><b>${esc(d.ad)}</b></a>
      <small>${esc(d.unvan)}${n ? `<span class="ag-n"> · ${n} ilan</span>` : ''}</small>
    </div>
    <div class="ag-btns">
      <a class="ag-ic ag-wa" href="${esc(waHref)}" target="_blank" rel="noopener" aria-label="${esc(d.ad)} ile WhatsApp'tan yazışın"><svg class="i-fill"><use href="#i-wa"/></svg></a>
      <a class="ag-ic" href="tel:${esc(d.telefon)}" aria-label="${esc(d.ad)}'ı arayın"><svg class="i"><use href="#i-phone"/></svg></a>
    </div>
  </article>`;
}

function layout({
  title,
  description,
  relCanonical = '',
  ogImage = 'medya/hero/salon-adalar-1600.webp',
  ogType = 'website',
  robots = ROBOTS_DEFAULT,
  activeNav = '',
  bodyClass = '',
  preloadHero = false,
  jsonLd = null,
  bodyContent = '',
  extraScripts = ''
}) {
  const canonUrl = fullUrl(relCanonical ?? '');
  const ogImgUrl = ogImage.startsWith('http') ? ogImage : (isIlanMedya(ogImage) && MEDYA_BASE ? mu(ogImage) : fullUrl(ogImage));
  const waGenel = waLink('Merhaba Maxwell Emlak, web sitenizden ulaşıyorum. Bilgi almak istiyorum.');

  const navItems = [
    ['ilanlar', 'İlanlar', `${BASE}ilanlar/`],
    ['semtler', 'Semtler', `${BASE}semtler/`],
    ['danismanlar', 'Danışmanlarımız', `${BASE}danismanlar/`],
    ['hakkimizda', 'Hakkımızda', `${BASE}hakkimizda/`],
    ['evimi-sat', 'Evimi Sat', `${BASE}evimi-sat/`],
    ['iletisim', 'İletişim', `${BASE}iletisim/`]
  ];

  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${GTM_HEAD}<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="${esc(robots)}">
${relCanonical === null ? '' : `<link rel="canonical" href="${esc(canonUrl)}">\n`}${GSV ? `<meta name="google-site-verification" content="${esc(GSV)}">\n` : ''}${relCanonical === null ? '' : `<link rel="alternate" hreflang="tr-TR" href="${esc(canonUrl)}">`}
<meta name="theme-color" content="#FFFFFF">
<meta name="geo.region" content="TR-34">
<meta name="geo.placename" content="Kadıköy, İstanbul">
<meta property="og:type" content="${esc(ogType)}">
<meta property="og:locale" content="tr_TR">
<meta property="og:site_name" content="Maxwell Emlak">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonUrl)}">
<meta property="og:image" content="${esc(ogImgUrl)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(ogImgUrl)}">
<link rel="icon" type="image/svg+xml" href="${BASE}medya/favicon.svg">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${preloadHero ? `<link rel="preload" as="image" href="${BASE}medya/hero/salon-adalar-1600.webp" imagesrcset="${BASE}medya/hero/salon-adalar-960.webp 960w, ${BASE}medya/hero/salon-adalar-1600.webp 1600w, ${BASE}medya/hero/salon-adalar-2560.webp 2560w" imagesizes="100vw" fetchpriority="high">` : ''}
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@300..700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${BASE}assets/style.css?v=${ASSET_VER}">
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : ''}
</head>
<body${bodyClass ? ` class="${esc(bodyClass)}"` : ''}>
${GTM_BODY}${SVG_SPRITE}

<header class="hdr" id="hdr">
  <div class="wrap">
    <a href="${BASE}" class="logo" aria-label="Maxwell Emlak Ana Sayfa">
      <img src="${BASE}maxwell-logo.svg" alt="Maxwell Emlak Ofisi" width="198" height="38">
    </a>
    <nav class="nav" aria-label="Ana menü">
      ${navItems.map(([key, label, href]) => `<a href="${href}"${activeNav === key ? ' aria-current="page"' : ''}>${label}</a>`).join('')}
    </nav>
    <div class="hdr-r">
      <a class="hdr-search" href="${BASE}ilanlar/#catKw" aria-label="Kelime ile ilan ara">
        <svg class="i"><use href="#i-search"/></svg><span>Kelime ile ara</span>
      </a>
      <a class="hdr-shb" href="${esc(site.sosyal.sahibinden)}" target="_blank" rel="noopener" aria-label="sahibinden.com kurumsal mağazamız">sahibinden.com</a>
      <a class="hdr-ig" href="${esc(site.sosyal.instagram)}" target="_blank" rel="noopener" aria-label="Instagram ${esc(site.sosyal.instagramKullanici)}">
        <svg class="i"><use href="#i-ig"/></svg>
      </a>
      <a class="btn btn-wa hdr-wa" href="${esc(waGenel)}" target="_blank" rel="noopener">
        <svg class="i-fill"><use href="#i-wa"/></svg>WhatsApp
      </a>
    </div>
    <button class="burger" id="burger" type="button" aria-label="Menüyü aç" aria-expanded="false">
      <svg class="i" style="width:24px;height:24px"><use href="#i-menu"/></svg>
    </button>
  </div>
</header>

<div class="drawer" id="drawer" role="dialog" aria-modal="true" aria-label="Mobil menü">
  <div class="drawer-top">
    <a href="${BASE}" aria-label="Maxwell Emlak Ana Sayfa"><img src="${BASE}maxwell-logo.svg" alt="Maxwell Emlak Ofisi" width="166" height="32"></a>
    <button class="xbtn" id="drawerClose" type="button" aria-label="Menüyü kapat"><svg class="i"><use href="#i-x"/></svg></button>
  </div>
  <form class="drawer-search" action="${BASE}ilanlar/" method="get" role="search">
    <input type="search" name="q" placeholder="Kelime ara: deniz manzaralı, dubleks..." aria-label="Kelime ile ilan ara">
    <button class="btn btn-red" type="submit" style="padding:0 18px">Ara</button>
  </form>
  <nav class="drawer-links" aria-label="Mobil gezinti">
    <a href="${BASE}"${activeNav === 'home' ? ' aria-current="page"' : ''}>Ana Sayfa <svg class="i"><use href="#i-right"/></svg></a>
    ${navItems.map(([key, label, href]) => `<a href="${href}"${activeNav === key ? ' aria-current="page"' : ''}>${label} <svg class="i"><use href="#i-right"/></svg></a>`).join('')}
  </nav>
  <a class="drawer-shb" href="${esc(site.sosyal.sahibinden)}" target="_blank" rel="noopener">sahibinden.com kurumsal mağazamız</a>
  <div class="drawer-foot">
    <a class="btn btn-wa" href="${esc(waGenel)}" target="_blank" rel="noopener"><svg class="i-fill"><use href="#i-wa"/></svg>WhatsApp</a>
    <a class="btn btn-dark" href="tel:${esc(site.telefon)}"><svg class="i"><use href="#i-phone"/></svg>Hemen Ara</a>
  </div>
</div>

<main>
${bodyContent}
</main>

<footer class="ft">
  <div class="wrap">
    <div class="ft-cta">
      <p>Gayrimenkul danışmanlığı için bizimle iletişime geçin.</p>
      <div>
        <a class="btn btn-wa" href="${esc(waGenel)}" target="_blank" rel="noopener"><svg class="i-fill"><use href="#i-wa"/></svg>WhatsApp</a>
        <a class="btn btn-soft" href="tel:${esc(site.telefon)}"><svg class="i"><use href="#i-phone"/></svg>${esc(site.telefonGosterim)}</a>
      </div>
    </div>
    <div class="ft-g">
      <div class="ft-b">
        <a href="${BASE}" aria-label="Maxwell Emlak Ana Sayfa"><img src="${BASE}maxwell-logo.svg" alt="Maxwell Emlak Ofisi" width="176" height="34"></a>
        <p>${esc(site.kurumsalAciklama)}</p>
        <small>Taşınmaz Ticareti Yetki Belgesi No: ${esc(site.yetkiBelgeNo)}</small>
      </div>
      <nav aria-label="Portföy">
        <h2 class="ft-h">Portföy</h2>
        <a href="${BASE}ilanlar/">Tüm İlanlar</a>
        <a href="${BASE}ilanlar/?d=Sat%C4%B1l%C4%B1k">Satılık Daireler</a>
        <a href="${BASE}ilanlar/?d=Projeden">Projeden Portföyler</a>
        <a href="${BASE}bagdat-caddesi/">Bağdat Caddesi İlanları</a>
        <a href="${BASE}semtler/caddebostan/">Caddebostan İlanları</a>
        <a href="${BASE}semtler/">Semtler</a>
      </nav>
      <nav aria-label="Kurumsal">
        <h2 class="ft-h">Kurumsal</h2>
        <a href="${BASE}hakkimizda/">Hakkımızda</a>
        <a href="${BASE}danismanlar/">Danışmanlarımız</a>
        <a href="${BASE}evimi-sat/">Evimi Sat / Kiraya Ver</a>
        <a href="${BASE}iletisim/">İletişim</a>
      </nav>
      <div>
        <h2 class="ft-h">İletişim</h2>
        <a href="tel:${esc(site.telefon)}">${esc(site.telefonGosterim)}</a>
        <a href="mailto:${esc(site.eposta)}">${esc(site.eposta)}</a>
        <a href="${esc(site.adres.yolTarifiUrl)}" target="_blank" rel="noopener">${esc(site.adres.sokak)}<br>${esc(site.adres.mahalle)}, ${esc(site.adres.ilce)} / ${esc(site.adres.il)}</a>
      </div>
    </div>
    <div class="ft-l">
      <span>© 2026 ${esc(site.tamAd)}</span>
      <span class="ft-m"><a href="${BASE}gizlilik/" style="margin-right:14px">Gizlilik ve KVKK</a><a href="${BASE}cerez-politikasi/">Çerez Politikası</a></span>
      <span class="ft-s">
        <a href="${esc(site.sosyal.instagram)}" target="_blank" rel="noopener"><svg class="i" style="width:15px;height:15px"><use href="#i-ig"/></svg>Instagram</a>
        <a href="${esc(site.sosyal.sahibinden)}" target="_blank" rel="noopener">sahibinden.com</a>
      </span>
    </div>
  </div>
</footer>

<nav class="tabbar" aria-label="Mobil hızlı menü">
  <a href="${BASE}ilanlar/"${activeNav === 'ilanlar' ? ' aria-current="page"' : ''}><svg class="i"><use href="#i-home"/></svg><span>İlanlar</span></a>
  <a href="${BASE}semtler/"${activeNav === 'semtler' ? ' aria-current="page"' : ''}><svg class="i"><use href="#i-map"/></svg><span>Semtler</span></a>
  <a href="${esc(waGenel)}" target="_blank" rel="noopener" class="tb-wa"><svg class="i-fill"><use href="#i-wa"/></svg><span>WhatsApp</span></a>
  <a href="${BASE}iletisim/"${activeNav === 'iletisim' ? ' aria-current="page"' : ''}><svg class="i"><use href="#i-pin"/></svg><span>İletişim</span></a>
  <a href="tel:${esc(site.telefon)}"><svg class="i"><use href="#i-phone"/></svg><span>Ara</span></a>
</nav>

${CEREZ_BAR}<script>window.SITE_BASE=${JSON.stringify(BASE)};window.MEDYA_BASE=${JSON.stringify(MEDYA_BASE)};</script>
${extraScripts}
<script src="${BASE}assets/app.js?v=${ASSET_VER}" defer></script>
</body>
</html>`;
}

function writeOut(relPath, html) {
  const full = path.join(OUT_DIR, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html, 'utf8');
}

/* ==================== 1. BUILD HOME PAGE (index.html) ==================== */
{
  const featured = activeListings.filter(o => o.oneCikan).slice(0, 6);
  const topSemts = semtStats.filter(s => s.total > 0).slice(0, 4);
  const semtNames = semtStats.filter(s => s.total > 0).map(s => s.ad);

  // Compact search index for instant autocomplete in Hero keyword box
  const searchIndex = activeListings.map(o => ({
    slug: o.slug,
    t: o.baslik,
    m: o.semt,
    o: o.oda,
    n: o.netM2 || o.brutM2 || '',
    p: fmtPrice(o.fiyat, curOf(o)) + (o.durum === 'Kiralık' ? ' / ay' : ''),
    img: getThumb(o.kapak).src,
    s: [
      o.baslik, o.semt, o.ilce, o.tip, o.durum, o.oda, o.danisman, o.aciklama,
      o.denizManzarasi ? 'deniz manzaralı adalar sahil' : '',
      o.teras ? 'teras teraslı' : '',
      o.balkon ? 'balkon balkonlu' : '',
      o.otopark || '',
      o.isitma || '',
      o.binaYasi === '0' ? 'sıfır yeni bina' : ''
    ].join(' ')
  }));

  const quickKeywords = [
    ['Deniz manzaralı', 'deniz manzaralı'],
    ['Dubleks', 'dubleks'],
    ['Teraslı', 'teras'],
    ['Sıfır bina', 'sıfır'],
    ['Katta tek', 'katta tek'],
    ['Havuzlu', 'havuz'],
    ['Bahçeli', 'bahçe']
  ];

  const homeJsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'RealEstateAgent',
      '@id': fullUrl('#ofis'),
      name: site.tamAd,
      url: fullUrl(''),
      logo: fullUrl('maxwell-logo.svg'),
      image: fullUrl('medya/hero/salon-adalar-1600.webp'),
      telephone: site.telefon,
      email: site.eposta,
      priceRange: '₺₺₺',
      address: {
        '@type': 'PostalAddress',
        streetAddress: site.adres.sokak,
        addressLocality: site.adres.ilce,
        addressRegion: site.adres.il,
        postalCode: site.adres.postaKodu,
        addressCountry: 'TR'
      },
      geo: { '@type': 'GeoCoordinates', latitude: site.adres.lat, longitude: site.adres.lng },
      sameAs: [site.sosyal.instagram, site.sosyal.sahibinden, site.googleProfil && site.googleProfil.url].filter(Boolean),
      hasMap: (site.googleProfil && site.googleProfil.url) || site.adres.yolTarifiUrl,
      openingHoursSpecification: (site.calismaSaatleri || []).map(c => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: c.gunler, opens: c.acilis, closes: c.kapanis })),
      areaServed: ['Bağdat Caddesi', 'Caddebostan', 'Suadiye', 'Erenköy', 'Göztepe', 'Şaşkınbakkal', 'Bostancı', 'Feneryolu', 'Fenerbahçe', 'Moda', 'Kadıköy'].map(n => ({ '@type': 'Place', name: `${n}, İstanbul` })),
      knowsAbout: site.hakkimizda.hizmetler
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: site.sss.map(f => ({
        '@type': 'Question',
        name: f.soru,
        acceptedAnswer: { '@type': 'Answer', text: f.cevap }
      }))
    }
  ];

  const waKiralik = waLink('Merhaba, kiraya vermek istediğim gayrimenkulüm için danışmanlık almak istiyorum.');

  const bodyContent = `
<section class="hero" aria-label="Tanıtım">
  <div class="hero-slides">
    ${site.heroSlaytlar.map((h, i) => `
    <div class="hero-slide${i === 0 ? ' on' : ''}" data-cap="${esc(h.etiket)}">
      <img
        src="${BASE}medya/hero/${esc(h.id)}-1600.webp"
        srcset="${BASE}medya/hero/${esc(h.id)}-960.webp 960w, ${BASE}medya/hero/${esc(h.id)}-1600.webp 1600w, ${BASE}medya/hero/${esc(h.id)}-2560.webp 2560w"
        sizes="100vw"
        width="1600" height="900"
        style="object-position:${esc(h.pos)}"
        alt="${esc(h.alt)}"
        ${i === 0 ? 'fetchpriority="high" decoding="sync"' : 'loading="lazy" decoding="async"'}>
    </div>`).join('')}
  </div>
  <div class="wrap hero-in">
    <p class="hero-kw"><i aria-hidden="true"></i><span>${esc(site.tamAd)}</span></p>
    <h1 class="hero-title">${esc(site.sloganUst)}</h1>
    <div class="hero-bar">
      <p class="hero-cap" id="heroCap"><svg class="i" style="width:14px;height:14px"><use href="#i-pin"/></svg><span>${esc(site.heroSlaytlar[0].etiket)}</span></p>
      <div class="hero-ui">
        <span class="hero-no" id="heroNo">01 / 0${site.heroSlaytlar.length}</span>
        <div class="hero-dots" id="heroDots"></div>
      </div>
    </div>
  </div>
</section>

<section class="sbar-wrap" aria-label="Anahtar kelime ve filtre ile ilan arama">
  <div class="wrap">
    <div class="sbox">
      <div class="stabs" role="tablist" aria-label="İlan türü">
        <button type="button" role="tab" data-qd="Satılık" aria-selected="true">Satılık</button>
        <button type="button" role="tab" data-qd="Kiralık" aria-selected="false">Kiralık</button>
        <button type="button" role="tab" data-qd="Ticari" aria-selected="false">Ticari</button>
      </div>
      <form class="sbar" id="quickSearch" data-target="${BASE}ilanlar/" role="search">
        <input type="hidden" id="qDurum" name="d" value="Satılık">
        <div class="sbar-kw">
          <svg class="i"><use href="#i-search"/></svg>
          <div>
            <span>Anahtar kelime</span>
            <input type="search" id="qKw" name="q" autocomplete="off" placeholder="Deniz manzaralı, dubleks, teraslı, Suadiye..." aria-label="Anahtar kelime ile ara">
          </div>
          <div class="kw-drop hidden" id="kwDrop"></div>
        </div>
        <label>Semt
          <select id="qSemt" name="m">
            <option value="">Tüm semtler</option>
            ${semtNames.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join('')}
          </select>
        </label>
        <label>Oda
          <select id="qOda" name="o">
            <option value="">Tümü</option>
            <option value="1+1">1+1</option>
            <option value="2+1">2+1</option>
            <option value="3+1">3+1</option>
            <option value="4+1">4+1</option>
            <option value="5">5+1 ve üzeri</option>
          </select>
        </label>
        <div class="sbar-fiyat" role="group" aria-labelledby="qFiyatBaslik">
          <span id="qFiyatBaslik">Fiyat (₺)</span>
          <span class="fy">
            <input type="text" id="qPmin" inputmode="numeric" autocomplete="off" placeholder="En az" aria-label="En az fiyat, TL">
            <i aria-hidden="true">–</i>
            <input type="text" id="qPmax" inputmode="numeric" autocomplete="off" placeholder="En çok" aria-label="En çok fiyat, TL">
          </span>
        </div>
        <button class="btn btn-red" type="submit">İlanları Göster</button>
      </form>
      <div class="quick-tags" aria-label="Popüler aramalar">
        <small>Hızlı arama:</small>
        ${quickKeywords.map(([lbl, q]) => `<a href="${BASE}ilanlar/?q=${encodeURIComponent(q)}">${esc(lbl)}</a>`).join('')}
      </div>
    </div>
  </div>
</section>

<section class="stats-wrap" aria-label="Portföy rakamları">
  <div class="wrap">
    <div class="stats">
      <div><b>${forSaleListings.length}</b><span>satılık ilan</span></div>
      <div><b>${forRentListings.length}</b><span>kiralık ilan</span></div>
      <div><b>${site.danismanlar.length}</b><span>danışman</span></div>
      ${site.googleProfil ? `<div><a class="stat-g" href="${esc(site.googleProfil.url)}" target="_blank" rel="noopener"><b>${String(site.googleProfil.puan).replace('.', ',')}<i aria-hidden="true">★</i></b><span>Google'da ${esc(site.googleProfil.yorumSayisi)} yorum</span></a></div>` : ''}
    </div>
  </div>
</section>

<section class="sec" aria-labelledby="vitrinH">
  <div class="wrap">
    <div class="sec-h">
      <div>
        <p class="eyebrow">Seçkin Portföy</p>
        <h2 class="h2" id="vitrinH">Öne çıkan ilanlar</h2>
      </div>
      <a class="link-u" href="${BASE}ilanlar/">Tüm ilanları görüntüle (${activeListings.length}) <svg class="i"><use href="#i-arrow"/></svg></a>
    </div>
    <div class="grid">
      ${featured.map(renderCardStatic).join('')}
    </div>
  </div>
</section>

<section class="sec" aria-labelledby="semtlerH">
  <div class="wrap">
    <div class="sec-h">
      <div>
        <p class="eyebrow">Bölgeler</p>
        <h2 class="h2" id="semtlerH">Semtler</h2>
      </div>
      <a class="link-u" href="${BASE}semtler/">Tüm semtler <svg class="i"><use href="#i-arrow"/></svg></a>
    </div>
    <div class="hood-strip">
      ${topSemts.map(s => {
        const th = getThumb(s.gorsel);
        return `<a class="hood-card" href="${BASE}ilanlar/?m=${encodeURIComponent(s.ad)}">
          <img loading="lazy" decoding="async" src="${esc(mu(th.src))}" srcset="${esc(mu(th.src))} 640w, ${esc(mu(th.full))} 1440w" sizes="(max-width:960px) 72vw, 24vw" width="${th.w}" height="${th.h}" alt="${esc(s.ad)} ilanları">
          <div class="t"><div class="n">${s.total}</div><h3>${esc(s.ad)}</h3><p>${s.total} güncel ilan</p></div>
        </a>`;
      }).join('')}
    </div>
  </div>
</section>

<section class="sec" aria-label="Hizmetlerimiz">
  <div class="wrap">
    <div class="svc">
      <a class="svc-i" href="${BASE}ilanlar/">
        <svg class="i"><use href="#i-home"/></svg>
        <h3>Satın alın veya kiralayın</h3>
        <p>Bağdat Caddesi'nden İstanbul Boğazı'na satılık ve kiralık, konut ve iş yeri ilanları.</p>
      </a>
      <a class="svc-i" href="${BASE}evimi-sat/">
        <svg class="i"><use href="#i-area"/></svg>
        <h3>Mülkünüzü satın</h3>
        <p>Karşılaştırmalı değerleme raporu, profesyonel çekim ve doğru alıcı yönetimi.</p>
      </a>
      <a class="svc-i" href="${esc(waKiralik)}" target="_blank" rel="noopener">
        <svg class="i"><use href="#i-key"/></svg>
        <h3>Mülkünüzü kiraya verin</h3>
        <p>Güvenilir kiracı seçimi ve sözleşme sürecinde uçtan uca danışmanlık.</p>
      </a>
    </div>
  </div>
</section>

<section class="sec home-ekip" aria-labelledby="ekipH">
  <div class="wrap">
    <div class="sec-h">
      <div>
        <p class="eyebrow">Ekibimiz</p>
        <h2 class="h2" id="ekipH">Danışmanlarımız</h2>
      </div>
      <a class="link-u" href="${BASE}danismanlar/">Tüm danışmanlar <svg class="i"><use href="#i-arrow"/></svg></a>
    </div>
    <div class="ag-list">
      ${site.danismanlar.map(renderConsultantRow).join('')}
    </div>
  </div>
</section>

<section class="sec sec-pb" aria-labelledby="sssH">
  <div class="wrap faq-g">
    <div class="faq-sticky">
      <p class="eyebrow">Merak Edilenler</p>
      <h2 class="h2" id="sssH">Sık sorulanlar</h2>
      <p>Maxwell Emlak, Caddebostan merkezli bir gayrimenkul danışmanlık ofisidir. Bağdat Caddesi çevresinden Boğaz hattına kadar İstanbul'un seçkin semtlerinde satılık ve kiralık konut ile ticari portföylerle hizmet veriyoruz.</p>
    </div>
    <div class="faq-l">
      ${site.sss.map(f => `<details><summary>${esc(f.soru)}</summary><p>${esc(f.cevap)}</p></details>`).join('')}
    </div>
  </div>
</section>`;

  writeOut('index.html', layout({
    title: 'Maxwell Emlak | Bağdat Caddesi\'nden Boğaz\'a Konut ve İş Yeri',
    description: 'Bağdat Caddesi\'nden İstanbul Boğazı\'na satılık ve kiralık, konut ve iş yeri ilanları. Caddebostan ofisimizde 10 yıllık gayrimenkul, 35 yıllık inşaat tecrübesi.',
    relCanonical: '',
    activeNav: 'home',
    preloadHero: true,
    jsonLd: homeJsonLd,
    bodyContent: bodyContent + firsatBaloncuk(),
    extraScripts: `<script>window.SEARCH_INDEX=${JSON.stringify(searchIndex)};</script>`
  }));
}

/* ==================== 2. BUILD CATALOG PAGE (ilanlar/index.html) ==================== */
{
  const catalogPayload = ilanlar.filter(o => !GIZLI_SET.has(o.durum)).map(o => {
    const th = getThumb(o.kapak);
    const altTh = o.fotograflar[1] ? getThumb(o.fotograflar[1]) : null;
    return {
      sira: o.sira,
      slug: o.slug,
      durum: o.durum,
      tip: o.tip,
      baslik: o.baslik,
      fiyat: o.fiyat,
      paraBirimi: curOf(o),
      fiyatTL: fiyatTL(o),
      ilce: o.ilce,
      semt: o.semt,
      oda: o.oda,
      netM2: o.netM2,
      brutM2: o.brutM2,
      banyo: o.banyo,
      binaYasi: o.binaYasi,
      isitma: o.isitma,
      otopark: o.otopark,
      balkon: o.balkon,
      teras: o.teras,
      denizManzarasi: o.denizManzarasi,
      firsat: firsatMi(o),
      tarih: o.tarih,
      danisman: o.danisman,
      ozet: (o.aciklama || '').replace(/\s+/g, ' ').trim().slice(0, 175),
      fullText: (o.aciklama || '').replace(/\s+/g, ' ').trim(),
      kapak: th.full,
      kapakSm: th.src,
      altSm: altTh ? altTh.src : '',
      w: th.w,
      h: th.h
    };
  });

  const ticariCnt = activeListings.filter(o => o.tip === 'İşyeri' || o.tip === 'Bina').length;
  const projCnt = activeListings.filter(o => o.durum === 'Projeden').length;
  const qTags = ['Deniz manzaralı', 'Dubleks', 'Teraslı', 'Sıfır bina', 'Katta tek', 'Havuzlu', 'Çift tapulu', 'Bahçeli'];

  const bodyContent = `
<div class="wrap sec-pb" id="catalogApp">
  <nav class="crumbs" aria-label="Sayfa yolu"><a href="${BASE}">Ana sayfa</a><svg class="i" style="width:14px;height:14px"><use href="#i-right"/></svg><b>İlanlar</b></nav>
  <header class="pg-h" style="margin-bottom:18px">
    <h1 class="h1">İlanlar</h1>
    <p class="lead">Bağdat Caddesi'nden İstanbul Boğazı'na satılık ve kiralık, konut ve iş yeri ilanları</p>
  </header>

  <form class="cat-search-bar" id="catSearchForm" role="search" aria-label="Anahtar kelime ile ilan ara">
    <svg class="i"><use href="#i-search"/></svg>
    <input type="search" id="catKw" name="q" autocomplete="off" placeholder="Kelime ile ara: deniz manzaralı, dubleks, teraslı, Suadiye, 4+1...">
    <button type="button" class="kw-clear hidden" id="catKwClear" aria-label="Aramayı temizle"><svg class="i" style="width:14px;height:14px"><use href="#i-x"/></svg></button>
    <button type="submit" class="btn btn-red">Ara</button>
  </form>
  <div class="cat-qtags" id="catQTags" aria-label="Hızlı anahtar kelimeler">
    ${qTags.map(t => `<button type="button" data-qtag="${esc(t)}" aria-pressed="false">${esc(t)}</button>`).join('')}
  </div>

  <div class="tabs-wrap">
    <div class="tabs" id="catTabs" role="tablist" aria-label="İlan kategorisi">
      <button type="button" role="tab" data-tab="" aria-selected="true">Tümü <span class="c">(${activeListings.length})</span></button>
      <button type="button" role="tab" data-tab="Satılık" aria-selected="false">Satılık <span class="c">(${forSaleListings.length})</span></button>
      <button type="button" role="tab" data-tab="Kiralık" aria-selected="false">Kiralık <span class="c">(${forRentListings.length})</span></button>
      <button type="button" role="tab" data-tab="Ticari" aria-selected="false">Ticari <span class="c">(${ticariCnt})</span></button>
      ${activeListings.filter(firsatMi).length ? `<button type="button" role="tab" data-tab="Firsat" aria-selected="false" class="tab-firsat">★ Haftanın Fırsatı <span class="c">(${activeListings.filter(firsatMi).length})</span></button>` : ''}
      <button type="button" role="tab" data-tab="Projeden" aria-selected="false">Projeden <span class="c">(${projCnt})</span></button>
      <button type="button" role="tab" data-tab="Satıldı" aria-selected="false">Satıldı · Kiralandı <span class="c">(${closedListings.length})</span></button>
    </div>
  </div>

  <div class="tb">
    <div class="vt" role="group" aria-label="Görünüm düzeni">
      <button type="button" data-view="grid" aria-pressed="true" aria-label="Izgara görünümü"><svg class="i"><use href="#i-grid"/></svg></button>
      <button type="button" data-view="list" aria-pressed="false" aria-label="Liste görünümü"><svg class="i"><use href="#i-list"/></svg></button>
    </div>
    <span class="count" id="cnt" aria-live="polite">${Math.min(12, activeListings.length)} / ${activeListings.length} ilan gösteriliyor</span>
    <div class="tb-r">
      <select id="sort" aria-label="Sıralama">
        <option value="oner">Önerilen</option>
        <option value="tarih">En yeni ilanlar</option>
        <option value="eski">En eski ilanlar</option>
        <option value="asc">Fiyat: düşükten yükseğe</option>
        <option value="desc">Fiyat: yüksekten düşüğe</option>
        <option value="m2">Metrekare: en geniş</option>
      </select>
      <button type="button" class="btn btn-line" id="fOpen"><svg class="i"><use href="#i-filter"/></svg>Filtreler</button>
      <button type="button" class="btn btn-line" id="fAll">Tümünü temizle</button>
    </div>
  </div>

  <div class="fbar" id="fbar" role="group" aria-label="Detaylı filtreler"></div>
  <div class="chips" id="chips"></div>

  <h2 class="sr-only">İlan sonuçları</h2>
  <div class="grid" id="grid">
    ${activeListings.slice(0, 12).map(renderCardStatic).join('')}
  </div>

  <div class="empty hidden" id="empty">
    <p>Aradığınız kriterlerle eşleşen ilan bulunamadı.</p>
    <button type="button" class="btn btn-dark" id="eClear">Filtreleri ve aramayı temizle</button>
  </div>

  <div class="more-w" id="moreWrap">
    <button type="button" class="btn btn-line" id="moreBtn">Daha fazla ilan göster</button>
  </div>
</div>

<div class="fd" id="fd" role="dialog" aria-modal="true" aria-labelledby="fdT">
  <div class="fd-bg" data-close></div>
  <div class="fd-p">
    <div class="fd-h"><b id="fdT" style="font:500 19px var(--font)">Filtreler</b><button type="button" class="xbtn" data-close aria-label="Filtreleri kapat"><svg class="i"><use href="#i-x"/></svg></button></div>
    <div class="fd-b" id="fdB"></div>
    <div class="fd-f">
      <button type="button" class="btn btn-line" id="fClear">Temizle</button>
      <button type="button" class="btn btn-red" id="fApply">Uygula</button>
    </div>
  </div>
</div>`;

  writeOut('ilanlar/index.html', layout({
    title: 'Satılık ve Kiralık Konut ve İş Yeri İlanları | Maxwell Emlak',
    description: 'Bağdat Caddesi\'nden İstanbul Boğazı\'na satılık ve kiralık, konut ve iş yeri ilanları. Semte, oda sayısına ve bütçeye göre filtreleyin.',
    relCanonical: 'ilanlar/',
    activeNav: 'ilanlar',
    bodyContent: bodyContent + firsatBaloncuk(),
    extraScripts: `<script>window.CATALOG_DATA=${JSON.stringify(catalogPayload)};</script>`
  }));
}

/* ==================== 3. BUILD INDIVIDUAL LISTING PAGES (ilan/<slug>/index.html) ==================== */
fs.rmSync(path.join(OUT_DIR, 'ilan'), { recursive: true, force: true });
for (const o of ilanlar) {
  if (GIZLI_SET.has(o.durum)) continue;
  const relCanon = `ilan/${o.slug}/`;
  const pageUrl = fullUrl(relCanon);
  const priceStr = fmtPrice(o.fiyat, curOf(o));
  const K = konumOf(o);

  if (isClosed(o)) {
    const sim = activeListings.filter(x => x.kapak && (x.semt === o.semt || x.oda === o.oda)).slice(0, 3);
    const bodyContent = `
<div class="wrap sec-pb">
  <nav class="crumbs" aria-label="Sayfa yolu">
    <a href="${BASE}">Ana sayfa</a><svg class="i" style="width:14px;height:14px"><use href="#i-right"/></svg>
    <a href="${BASE}ilanlar/">İlanlar</a><svg class="i" style="width:14px;height:14px"><use href="#i-right"/></svg>
    <b>${esc(o.durum)}</b>
  </nav>
  <div class="closed-h">
    <span class="closed-k">Bu portföy ${esc(o.durum.toLocaleLowerCase('tr'))}</span>
    <h1 class="h1">${esc(o.baslik)}</h1>
    <p class="lead">Bu gayrimenkul için satış/kiralama süreci tamamlanmıştır. ${esc(o.semt)} ve çevresindeki güncel portföylerimizi aşağıda inceleyebilirsiniz.</p>
    <a class="btn btn-red" href="${BASE}ilanlar/?m=${encodeURIComponent(o.semt)}">${esc(o.semt)} Güncel İlanları</a>
  </div>
  ${sim.length ? `<h2 class="h2" style="margin-bottom:24px">Benzer güncel ilanlar</h2><div class="grid">${sim.map(renderCardStatic).join('')}</div>` : ''}
</div>`;

    writeOut(`ilan/${o.slug}/index.html`, layout({
      title: `${o.durum} · ${o.baslik} | Maxwell Emlak`,
      description: `${o.semt}, ${o.ilce} bölgesindeki bu portföy ${o.durum.toLocaleLowerCase('tr')} durumundadır. Benzer güncel ilanlarımızı inceleyin.`,
      relCanonical: relCanon,
      ogImage: o.kapak || 'medya/hero/salon-adalar-1600.webp',
      robots: 'noindex, follow',
      activeNav: 'ilanlar',
      bodyContent
    }));
    continue;
  }

  const ag = agentMap.get(o.danisman) || null;
  const agTel = fmtTelClean(o.danismanTel || site.telefon);
  const msgInfo = `Merhaba, "${o.baslik}" ilanınız hakkında bilgi almak istiyorum.\nFiyat: ${priceStr}\n${pageUrl}`;
  const msgVisit = `Merhaba, "${o.baslik}" ilanını yerinde görmek için randevu rica ediyorum.\n${pageUrl}`;
  const shareWa = `https://wa.me/?text=${encodeURIComponent(`${o.baslik} — ${priceStr}\nMaxwell Emlak\n${pageUrl}`)}`;

  const imgs = o.fotograflar || [];
  const fullGalleryUrls = imgs.map(rel => mu(rel));

  // Feature highlights
  const vid = o.reels ? { ...(videolar[o.slug] || {}), instagram: o.reels } : (videolar[o.slug] && videolar[o.slug].instagram ? videolar[o.slug] : null);
  const feats = [];
  if (o.denizManzarasi) feats.push('Deniz manzarası');
  if (o.balkon) feats.push('Balkon');
  if (o.teras) feats.push('Teras');
  if (o.asansor) feats.push('Asansör');
  if (o.otopark && o.otopark !== 'Yok') feats.push(o.otopark);
  if (o.isitma) feats.push(o.isitma);
  if (o.krediyeUygun) feats.push('Krediye uygun');

  // Clean technical specs (never show 0 TL aidat or empty fields)
  const techRows = [
    ['İlan Tarihi', trTarih(o.tarih)],
    ['İlan Durumu', o.durum],
    ['Gayrimenkul Tipi', o.tip],
    ['İlçe / Semt', `${o.ilce} / ${o.semt}`],
    ['Oda Planı', o.oda],
    ['Net Kullanım Alanı', o.netM2 ? `${o.netM2} m²` : ''],
    ['Brüt Alan', o.brutM2 ? `${o.brutM2} m²` : ''],
    ['Bulunduğu Kat', o.bulunduguKat],
    ['Kat Sayısı', o.katSayisi],
    ['Bina Yaşı', o.binaYasi === '0' ? 'Sıfır Bina' : o.binaYasi],
    ['Banyo Sayısı', o.banyo ? String(o.banyo) : ''],
    ['Isıtma Sistemi', o.isitma],
    ['Otopark', o.otopark],
    ['Tapu Durumu', o.tapuDurumu],
    ['Kullanım Durumu', o.kullanimDurumu],
    ['Mutfak', o.mutfak],
    ['Krediye Uygunluk', o.krediyeUygun ? 'Evet' : ''],
    ['Aidat', o.aidat ? `${o.aidat.toLocaleString('tr-TR')} ₺` : '']
  ].filter(([, v]) => v);

  const sim = activeListings
    .filter(x => x.slug !== o.slug && x.kapak && x.semt === o.semt)
    .concat(activeListings.filter(x => x.slug !== o.slug && x.kapak && x.semt !== o.semt && x.durum === o.durum))
    .slice(0, 3);

  const nGal = Math.min(Math.max(imgs.length, 1), 5);
  const listingJsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'RealEstateListing',
      name: o.baslik,
      url: pageUrl,
      datePosted: o.tarih,
      description: (o.aciklama || o.baslik).slice(0, 300),
      image: imgs.length ? imgs.map(rel => (isIlanMedya(rel) && MEDYA_BASE ? mu(rel) : fullUrl(rel))) : [fullUrl('medya/hero/salon-adalar-1600.webp')],
      offers: {
        '@type': 'Offer',
        ...(o.fiyat ? { price: o.fiyat, priceCurrency: curOf(o) } : {}),
        businessFunction: o.durum === 'Kiralık' ? 'http://purl.org/goodrelations/v1#LeaseOut' : 'http://purl.org/goodrelations/v1#Sell',
        availability: 'https://schema.org/InStock',
        offeredBy: { '@id': fullUrl('') + '#ofis' }
      },
      // İlana konu gayrimenkul: tür, alan, oda, adres ve (varsa) harita konumu
      about: {
        '@type': o.tip === 'İşyeri' || o.tip === 'Bina' ? 'Place' : 'Apartment',
        name: o.baslik,
        ...(o.netM2 ? { floorSize: { '@type': 'QuantitativeValue', value: o.netM2, unitCode: 'MTK' } } : {}),
        ...(/^\d+\+\d+$/.test(String(o.oda || '')) && o.tip !== 'İşyeri' && o.tip !== 'Bina' ? { numberOfRooms: String(o.oda).split('+').reduce((x, y) => +x + +y, 0) } : {}),
        ...(o.banyo && o.tip !== 'İşyeri' && o.tip !== 'Bina' ? { numberOfBathroomsTotal: o.banyo } : {}),
        address: { '@type': 'PostalAddress', ...(o.adres ? { streetAddress: o.adres } : {}), addressLocality: o.semt, addressRegion: `${o.ilce}, İstanbul`, addressCountry: 'TR' },
        ...(o.konum && Number.isFinite(+o.konum.lat) ? { geo: { '@type': 'GeoCoordinates', latitude: +o.konum.lat, longitude: +o.konum.lng } } : {})
      }
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Ana Sayfa', item: fullUrl('') },
        { '@type': 'ListItem', position: 2, name: 'İlanlar', item: fullUrl('ilanlar/') },
        { '@type': 'ListItem', position: 3, name: o.semt, item: fullUrl(`ilanlar/?m=${encodeURIComponent(o.semt)}`) },
        { '@type': 'ListItem', position: 4, name: o.baslik, item: pageUrl }
      ]
    }
  ];

  const bodyContent = `
<div class="wrap sec-pb">
  <nav class="crumbs" aria-label="Sayfa yolu">
    <a href="${BASE}">Ana sayfa</a><svg class="i" style="width:14px;height:14px"><use href="#i-right"/></svg>
    <a href="${BASE}ilanlar/">İlanlar</a><svg class="i" style="width:14px;height:14px"><use href="#i-right"/></svg>
    <a href="${BASE}semtler/${semtSlugOf(o.semt)}/">${esc(o.semt)}</a><svg class="i" style="width:14px;height:14px"><use href="#i-right"/></svg>
    <b>${esc(o.oda || o.tip)}</b>
  </nav>

  <div class="dt-h">
    <div>
      <a class="dt-loc" href="#konum"><svg class="i" style="width:16px;height:16px;color:var(--red)"><use href="#i-pin"/></svg>${esc(K.baslik)}<span class="dt-loc-go">Haritada gör</span></a>
      <h1 class="dt-t${o.baslik.length > 70 ? ' uzun' : ''}">${esc(o.baslik)}</h1>
      ${o.tarih ? `<p class="dt-tarih"><svg class="i" aria-hidden="true"><use href="#i-cal"/></svg>İlan tarihi: <time datetime="${esc(o.tarih)}">${trTarih(o.tarih)}</time></p>` : ''}
    </div>
    <button class="fav" type="button" style="position:static;box-shadow:inset 0 0 0 1px var(--line)" data-s="${esc(o.slug)}" aria-pressed="false" aria-label="Favorilere ekle">
      <svg class="i"><use href="#i-heart"/></svg>
    </button>
  </div>

  <nav class="dt-tabs" aria-label="İlan bölümleri">
    <button type="button" data-mtab="bilgi" aria-pressed="true">İlan Bilgileri</button>
    <button type="button" data-mtab="aciklama" aria-pressed="false">Açıklama</button>
    <button type="button" data-mtab="konum" aria-pressed="false"><svg class="i"><use href="#i-pin"/></svg>Konumu</button>
    <button class="fav" type="button" data-s="${esc(o.slug)}" aria-pressed="false" aria-label="Favorilere ekle"><svg class="i"><use href="#i-heart"/></svg></button>
  </nav>

  <div class="gal n${imgs.length ? nGal : 0}">
    ${imgs.length
      ? imgs.slice(0, 5).map((rel, idx, arr) => {
          const th = getThumb(rel);
          const extra = idx === arr.length - 1 && imgs.length > 1
            ? `<span class="gal-all"><svg class="i"><use href="#i-grid"/></svg>Tüm fotoğraflar (${imgs.length})</span>`
            : '';
          if (vid && idx === 2) return reelKart(vid, th, o, 'gal-reel');
          return `<button type="button" data-gal-idx="${idx}" aria-label="Fotoğraf ${idx + 1} büyüt">
            <img ${idx === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} src="${esc(mu(idx === 0 ? th.full : th.src))}" width="${idx === 0 ? th.fullW : th.w}" height="${idx === 0 ? th.fullH : th.h}" alt="${esc(o.baslik)} — Fotoğraf ${idx + 1}">
            ${extra}
          </button>`;
        }).join('')
      : `<button type="button" aria-label="Fotoğraf hazırlanıyor"><span class="noimg"><svg class="i"><use href="#i-area"/></svg>Bu portföyün fotoğrafları hazırlanmaktadır. Detaylı bilgi için danışmanımızla iletişime geçebilirsiniz.</span></button>`}
  </div>

  <div class="gal-m n${imgs.length ? Math.min(imgs.length, 2) : 1}">
    ${imgs.length
      ? imgs.map((rel, idx) => {
          const th = getThumb(rel);
          return `<button type="button" data-gal-idx="${idx}" aria-label="Fotoğraf ${idx + 1} büyüt">
            <img ${idx === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} src="${esc(mu(th.full))}" width="${th.fullW}" height="${th.fullH}" alt="${esc(o.baslik)} — Fotoğraf ${idx + 1}">
            <span class="n">${idx + 1} / ${imgs.length}</span>
          </button>`;
        }).join('')
      : `<button type="button"><span class="noimg"><svg class="i"><use href="#i-area"/></svg>Fotoğraf hazırlanıyor</span></button>`}
  </div>
  ${vid ? `<a class="vid-chip-m${imgs.length < 3 ? ' her-ekran' : ''}" href="${esc(vid.instagram)}" target="_blank" rel="noopener" data-reel><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>İlan videosunu izle${vid.sure ? ` <small>${Math.floor(vid.sure / 60)}:${String(vid.sure % 60).padStart(2, '0')}</small>` : ''}</a>` : ''}

  <div class="dt-mob-price">
    <strong>${esc(priceStr)}${o.durum === 'Kiralık' ? ' <span style="font-weight:400">/ ay</span>' : ''}</strong>
    <span>${firsatMi(o) ? '<em class="tag firsat">★ Haftanın Fırsatı</em> ' : ''}${esc(o.durum)} ${esc(o.tip)}</span>
  </div>

  <div class="dt-g">
    <div>
      <div class="specbar">
        ${o.oda ? `<div><svg class="i"><use href="#i-bed"/></svg><span><b>${esc(o.oda)}</b><small>oda planı</small></span></div>` : ''}
        ${o.netM2 ? `<div><svg class="i"><use href="#i-area"/></svg><span><b>${o.netM2} m²</b><small>net alan</small></span></div>` : ''}
        ${o.brutM2 ? `<div><svg class="i"><use href="#i-area"/></svg><span><b>${o.brutM2} m²</b><small>brüt alan</small></span></div>` : ''}
        ${o.banyo ? `<div><svg class="i"><use href="#i-bath"/></svg><span><b>${o.banyo}</b><small>banyo</small></span></div>` : ''}
        ${o.bulunduguKat ? `<div><svg class="i"><use href="#i-floor"/></svg><span><b>${esc(o.bulunduguKat)}${o.katSayisi ? ' / ' + esc(o.katSayisi) : ''}</b><small>kat</small></span></div>` : ''}
        ${o.binaYasi !== '' && o.binaYasi != null ? `<div><svg class="i"><use href="#i-age"/></svg><span><b>${esc(o.binaYasi === '0' ? 'Sıfır' : o.binaYasi)}</b><small>bina yaşı</small></span></div>` : ''}
      </div>

      <section class="dsec konum" id="konum" aria-labelledby="konumBaslik">
        <div class="konum-h">
          <h2 id="konumBaslik">Konum</h2>
          <p class="konum-adr"><svg class="i"><use href="#i-pin"/></svg><span><b>${esc(K.baslik)}</b>${K.alt ? `<small>${esc(K.alt)}</small>` : ''}</span></p>
          ${K.tam ? '' : '<p class="konum-not">Haritada semt gösteriliyor. Tam adres yer gösteriminde danışmanımız tarafından paylaşılır.</p>'}
        </div>
        ${konumKutusu(K, o.baslik + ' konumu')}
        <div class="konum-act">
          <a class="btn btn-dark" href="${esc(K.yol)}" target="_blank" rel="noopener"><svg class="i"><use href="#i-nav"/></svg>Yol tarifi al</a>
          <a class="btn btn-line" href="${esc(K.ac)}" target="_blank" rel="noopener"><svg class="i"><use href="#i-ext"/></svg><span class="k-uzun">Google Haritalar'da aç</span><span class="k-kisa">Haritada aç</span></a>
        </div>
      </section>

      <section class="dsec dsec-aciklama">
        <h2>İlan açıklaması</h2>
        <p class="desc">${esc(o.aciklama || 'Detaylı bilgi ve yer gösterimi için danışmanımızla iletişime geçebilirsiniz.')}</p>
      </section>

      ${feats.length ? `
      <section class="dsec">
        <h2>Öne çıkan özellikler</h2>
        <div class="feat">
          ${feats.map(f => `<div><svg class="i"><use href="#i-check"/></svg><span>${esc(f)}</span></div>`).join('')}
        </div>
      </section>` : ''}

      <section class="dsec">
        <h2>Teknik bilgiler</h2>
        <dl class="tech">
          ${techRows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}
        </dl>
      </section>

    </div>

    <aside class="side" aria-label="Danışman iletişim">
      <p class="pr">${esc(priceStr)}${o.durum === 'Kiralık' ? ' <small>/ ay</small>' : ''}</p>
      <p class="st">${firsatMi(o) ? '<span class="tag firsat">★ Haftanın Fırsatı</span> ' : ''}${esc(o.durum)} ${esc(o.tip)}</p>
      <p class="ag-etiket">İlan danışmanı</p>
      <div class="agrow">
        ${ag ? `<img src="${esc(mu(ag.gorsel))}" width="52" height="52" alt="${esc(ag.ad)}">` : ''}
        <div><b>${esc(o.danisman)}</b><small>${esc(ag ? ag.unvan : 'Gayrimenkul Danışmanı')}</small>${ag && (agentCountMap[ag.ad] || 0) > 1 ? `<a class="ag-tum" href="${BASE}ilanlar/?ag=${encodeURIComponent(ag.ad)}">Danışmanın tüm ilanları (${agentCountMap[ag.ad]})</a>` : ''}</div>
      </div>
      <a class="btn btn-wa" href="${esc(waLink(msgInfo, agTel))}" target="_blank" rel="noopener"><svg class="i-fill"><use href="#i-wa"/></svg>WhatsApp'tan Bilgi Al</a>
      <a class="btn btn-dark" href="tel:+${esc(agTel)}"><svg class="i"><use href="#i-phone"/></svg>${esc(fmtTelPretty(agTel))}</a>
      <a class="btn btn-line" href="${esc(waLink(msgVisit, agTel))}" target="_blank" rel="noopener"><svg class="i"><use href="#i-cal"/></svg>Gösterim Randevusu İste</a>
      <hr>
      <p style="font-size:13px;color:var(--grey)">İlanı paylaş</p>
      <div class="share">
        <a href="${esc(shareWa)}" target="_blank" rel="noopener">WhatsApp</a>
        <button type="button" id="copyLink" data-url="${esc(pageUrl)}">Linki Kopyala</button>
      </div>
      <p class="note" id="copyNote" aria-live="polite"></p>
    </aside>
  </div>

  ${sim.length ? `
  <section class="sec">
    <div class="sec-h">
      <h2 class="h2">Benzer ilanlar</h2>
      <a class="link-u" href="${BASE}ilanlar/?m=${encodeURIComponent(o.semt)}">${esc(o.semt)} ilanları <svg class="i"><use href="#i-arrow"/></svg></a>
    </div>
    <div class="grid">${sim.map(renderCardStatic).join('')}</div>
  </section>` : ''}
</div>

<div class="stick">
  <span class="pr${priceStr.length > 13 ? ' uzun' : ''}">${esc(priceStr)}${o.durum === 'Kiralık' ? '<small>/ ay</small>' : `<small>${esc(o.semt)} · ${esc(o.oda || o.tip)}</small>`}</span>
  <a class="btn btn-wa" href="${esc(waLink(msgInfo, agTel))}" target="_blank" rel="noopener"><svg class="i-fill"><use href="#i-wa"/></svg>WhatsApp</a>
  <a class="btn btn-dark" href="tel:+${esc(agTel)}"><svg class="i"><use href="#i-phone"/></svg>Ara</a>
</div>

<div class="lb" id="lb" role="dialog" aria-modal="true" aria-label="Fotoğraf galerisi">
  <div class="lb-h"><span id="lbN"></span><button type="button" class="xbtn" id="lbX" aria-label="Galeriyi kapat"><svg class="i"><use href="#i-x"/></svg></button></div>
  <div class="lb-s" id="lbS"></div>
  <button type="button" class="lb-nav p" id="lbP" aria-label="Önceki fotoğraf"><svg class="i" style="width:24px;height:24px"><use href="#i-left"/></svg></button>
  <button type="button" class="lb-nav n" id="lbNx" aria-label="Sonraki fotoğraf"><svg class="i" style="width:24px;height:24px"><use href="#i-right"/></svg></button>
</div>`;

  const descClean = (o.aciklama || '').replace(/\s+/g, ' ').trim();
  // Google başlıkları ~60, açıklamaları ~155 karakterden sonra keser: kelime sınırında kısaltılır
  const kisalt = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); if (t.length <= n) return t; const k = t.slice(0, n - 1); return k.slice(0, Math.max(k.lastIndexOf(' '), n * 0.6)).replace(/[\s,.;:—-]+$/, '') + '…'; };
  const seoTitle = (o.seoBaslik || '').trim() || (`${o.baslik} | ${priceStr}`.length <= 48 ? `${o.baslik} | ${priceStr} | Maxwell Emlak` : `${o.baslik} | ${priceStr}`);
  const ozellikOzeti = [o.oda, o.netM2 ? `${o.netM2} m²` : '', `${String(o.durum || '').toLocaleLowerCase('tr')} ${String(o.tip || '').toLocaleLowerCase('tr')}`].filter(Boolean).join(' ');
  const metaDesc = (o.seoAciklama || '').trim() || kisalt(`${o.semt}, ${o.ilce}: ${ozellikOzeti}, ${priceStr}. ${descClean || 'Detaylı bilgi ve yer gösterimi için Maxwell Emlak danışmanlarıyla iletişime geçin.'}`, 156);

  writeOut(`ilan/${o.slug}/index.html`, layout({
    title: seoTitle,
    description: metaDesc,
    relCanonical: relCanon,
    ogImage: o.kapak || 'medya/hero/salon-adalar-1600.webp',
    ogType: 'article',
    activeNav: 'ilanlar',
    bodyClass: 'has-stick',
    jsonLd: listingJsonLd,
    bodyContent,
    extraScripts: `${imgs.length ? `<script>window.GALLERY_IMGS=${JSON.stringify(fullGalleryUrls)};</script>` : ''}`
  }));
}

// Generate SEO-safe automatic redirect pages for any renamed slugs (o.eskiSluglar)
const activeSlugSet = new Set(ilanlar.filter(o => !GIZLI_SET.has(o.durum)).map(o => o.slug));
for (const o of ilanlar) {
  if (GIZLI_SET.has(o.durum) || !Array.isArray(o.eskiSluglar)) continue;
  const targetRel = `ilan/${o.slug}/`;
  const targetAbs = fullUrl(targetRel);
  const targetHref = `${BASE}${targetRel}`;
  for (const oldSlug of o.eskiSluglar) {
    if (!oldSlug || activeSlugSet.has(oldSlug)) continue;
    activeSlugSet.add(oldSlug);
    writeOut(`ilan/${oldSlug}/index.html`, `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><meta name="robots" content="noindex, follow"><link rel="canonical" href="${esc(targetAbs)}"><meta http-equiv="refresh" content="0; url=${esc(targetHref)}"><script>location.replace(${JSON.stringify(targetHref)} + location.search + location.hash);</script><title>Yönlendiriliyor — ${esc(o.baslik)}</title></head><body><p><a href="${esc(targetHref)}">Yeni ilan adresine gitmek için tıklayın.</a></p></body></html>`);
  }
}

/* ==================== 4. BUILD SEMTLER PAGE (semtler/index.html + mahalleler/index.html) ==================== */
{
  const semtBody = `
<div class="wrap sec-pb">
  <nav class="crumbs" aria-label="Sayfa yolu"><a href="${BASE}">Ana sayfa</a><svg class="i" style="width:14px;height:14px"><use href="#i-right"/></svg><b>Semtler</b></nav>
  <header class="pg-h">
    <h1 class="h1">Semtler</h1>
  </header>
  <div class="mhs">
    ${semtStats.map(s => {
      const th = getThumb(s.gorsel);
      const countText = s.total
        ? [s.satCnt ? `${s.satCnt} satılık` : '', s.kirCnt ? `${s.kirCnt} kiralık` : ''].filter(Boolean).join(' · ')
        : 'Portföy güncelleniyor';
      return `<a class="mh" href="${BASE}semtler/${semtSlugOf(s.ad)}/">
        <div class="mh-ph">
          <img loading="lazy" decoding="async" src="${esc(mu(th.src))}" srcset="${esc(mu(th.src))} 640w, ${esc(mu(th.full))} 1440w" sizes="(max-width:540px) 92vw, (max-width:960px) 46vw, 31vw" width="${th.w}" height="${th.h}" alt="${esc(s.ad)} satılık ve kiralık ilanlar">
        </div>
        <div class="mh-b">
          <h2>${esc(s.ad)}</h2>
          <span class="ilce">${esc(s.ilce)}</span>
          <p class="cnt">${esc(countText)}</p>
        </div>
      </a>`;
    }).join('')}
  </div>
</div>`;

  const semtHtml = layout({
    title: 'Semtler | Maxwell Emlak',
    description: 'Caddebostan, Suadiye, Şaşkınbakkal, Erenköy, Göztepe, Fenerbahçe, Moda, Bostancı ve Büyükada portföylerimiz.',
    relCanonical: 'semtler/',
    activeNav: 'semtler',
    bodyContent: semtBody
  });
  writeOut('semtler/index.html', semtHtml);

  // Clean alias at /mahalleler/ so any legacy bookmarks return HTTP 200 and redirect cleanly
  writeOut('mahalleler/index.html', `<!DOCTYPE html><html lang="tr"><head><meta charset="UTF-8"><meta http-equiv="refresh" content="0; url=${BASE}semtler/"><link rel="canonical" href="${esc(fullUrl('semtler/'))}"><title>Semtler | Maxwell Emlak</title></head><body><script>location.replace(${JSON.stringify(BASE + 'semtler/')});</script></body></html>`);
}

/* ==================== 4b. SEMT SAYFALARI (/semtler/<semt>/) + BAĞDAT CADDESİ (/bagdat-caddesi/) ====================
   Her semt için Google'ın "Caddebostan satılık daire", "Caddebostan kiralık daire" gibi aramalarda gösterebileceği
   kalıcı bir sayfa. İçerik tamamen portföy verisinden üretilir; ilan eklendikçe/kalktıkça kendiliğinden güncellenir. */
const semtSlug = ad => String(ad).toLocaleLowerCase('tr')
  .replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const SEMT_NOT = {
  'Caddebostan': "Bağdat Caddesi ile Marmara sahili arasında uzanan Caddebostan; sahil parkı, Caddebostan Kültür Merkezi ve caddeye yürüme mesafesindeki sakin sokaklarıyla Kadıköy'ün en çok talep gören semtlerinden biridir. Maxwell Emlak ofisi de Caddebostan'dadır.",
  'Erenköy': "Erenköy, Bağdat Caddesi'nin iki yakasında köşkleri, yeşil sokakları ve Marmaray istasyonuyla ailelerin tercih ettiği köklü bir semttir.",
  'Göztepe': "Göztepe; Bağdat Caddesi, Göztepe Parkı ve Marmaray bağlantısıyla hem merkeze hem sahile yakın, yeni yapılaşmanın yoğun olduğu bir semttir.",
  'Suadiye': "Suadiye, Bağdat Caddesi'nin en canlı bölümü, sahil şeridi ve Marmaray istasyonuyla denize yakın yaşam arayanların öncelikli adreslerindendir.",
  'Şaşkınbakkal': "Şaşkınbakkal, Bağdat Caddesi ile sahil arasında, deniz manzaralı yüksek katlı yapıları ve sahil yürüyüş yoluyla bilinir.",
  'Bostancı': "Bostancı; iskelesi, Marmaray istasyonu ve sahiliyle Anadolu Yakası'nın ulaşım düğümlerinden biridir; Bağdat Caddesi burada sona erer.",
  'Moda': "Moda, Kadıköy merkezine yürüme mesafesinde, sahili, tarihi apartmanları ve kafeleriyle İstanbul'un en karakterli semtlerinden biridir.",
  'Fenerbahçe': "Fenerbahçe; Fenerbahçe Parkı, Kalamış Marina ve sahil yürüyüş yoluyla denize en yakın Kadıköy semtlerindendir.",
  'Feneryolu': "Feneryolu, Bağdat Caddesi'nin başlangıcında, Marmaray istasyonu ve Fenerbahçe'ye yakınlığıyla merkezi bir konumdadır.",
  'Kozyatağı': "Kozyatağı, D-100 ve metro bağlantısıyla iş merkezlerine yakın, yeni projelerin yoğunlaştığı bir bölgedir.",
  'Büyükada': "Büyükada, Adalar'ın en büyüğü; vapurla ulaşılan, tarihi köşkleri ve sakin yaşamıyla benzersiz bir İstanbul adresidir.",
  'Çiftehavuzlar': "Çiftehavuzlar, Bağdat Caddesi ile sahil arasında, Caddebostan ve Suadiye'ye komşu sakin bir yaşam bölgesidir.",
  'Kadıköy': "Kadıköy, Anadolu Yakası'nın merkezi; vapur, metro ve Marmaray bağlantılarıyla İstanbul'un en erişilebilir ilçesidir."
};
const BAGDAT_SEMTLER = ['Feneryolu', 'Göztepe', 'Çiftehavuzlar', 'Erenköy', 'Caddebostan', 'Şaşkınbakkal', 'Suadiye', 'Bostancı'];
const kisaltMeta = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); if (t.length <= n) return t; const k = t.slice(0, n - 1); return k.slice(0, Math.max(k.lastIndexOf(' '), n * 0.6)).replace(/[\s,.;:—-]+$/, '') + '…'; };
const IYELIK = { 'Kozyatağı': "Kozyatağı'nda", 'Feneryolu': "Feneryolu'nda", 'Bağdat Caddesi': "Bağdat Caddesi'nde" };
function bulunma(ad) {
  if (IYELIK[ad]) return IYELIK[ad];
  const k = String(ad).toLocaleLowerCase('tr');
  const sesli = [...k].reverse().find(c => 'aeıioöuü'.includes(c)) || 'a';
  const ek = 'aıou'.includes(sesli) ? 'a' : 'e';
  const sert = 'çfhkpsşt'.includes(k.slice(-1));
  return `${ad}'${sert ? 't' : 'd'}${ek}`;
}
const fmtTL = n => Math.round(n).toLocaleString('tr-TR') + ' TL';
const kisaTL = n => n >= 1e6 ? (Math.round(n / 1e5) / 10).toLocaleString('tr-TR') + ' milyon TL' : fmtTL(n);
function portfoyOzeti(ls) {
  const sat = ls.filter(o => o.durum === 'Satılık' || o.durum === 'Projeden');
  const kir = ls.filter(o => o.durum === 'Kiralık');
  const tl = a => a.filter(o => Number(o.fiyat) > 0 && (o.paraBirimi || 'TRY') === 'TRY');
  const satTL = tl(sat), kirTL = tl(kir);
  const m2 = satTL.filter(o => Number(o.netM2) > 20).map(o => Number(o.fiyat) / Number(o.netM2)).sort((a, b) => a - b);
  const med = m2.length ? m2[Math.floor(m2.length / 2)] : 0;
  const oda = {};
  ls.forEach(o => { if (o.oda) oda[o.oda] = (oda[o.oda] || 0) + 1; });
  const odaSira = Object.entries(oda).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
  const aralik = a => a.length ? [Math.min(...a.map(o => +o.fiyat)), Math.max(...a.map(o => +o.fiyat))] : null;
  return { sat, kir, satAralik: aralik(satTL), kirAralik: aralik(kirTL), m2Med: med, odaSira };
}
const semtSayfalari = [];
function semtSayfasi({ ad, ilce, rel, ls, baslikH1, title, giris, not, geo, komsular, kirilim }) {
  const oz = portfoyOzeti(ls);
  const sirali = [...ls].sort((a, b) => (a.sira || 9999) - (b.sira || 9999));
  const sss = [];
  if (oz.satAralik) sss.push({ s: `${bulunma(ad)} satılık daire fiyatları ne kadar?`, c: `Maxwell Emlak portföyündeki ${oz.sat.length} satılık ilanda fiyatlar ${kisaTL(oz.satAralik[0])} ile ${kisaTL(oz.satAralik[1])} arasında${oz.m2Med ? `; net metrekare başına ortanca fiyat yaklaşık ${fmtTL(oz.m2Med)}` : ''}. Rakamlar portföy güncellendikçe kendiliğinden yenilenir.` });
  sss.push({ s: `${bulunma(ad)} kiralık daire var mı?`, c: oz.kir.length
    ? `Şu anda ${bulunma(ad)} ${oz.kir.length} kiralık ilanımız var${oz.kirAralik ? `; aylık kira ${kisaTL(oz.kirAralik[0])}${oz.kirAralik[1] !== oz.kirAralik[0] ? ` ile ${kisaTL(oz.kirAralik[1])} arasında` : ''}` : ''}. Aradığınız özellikleri WhatsApp'tan iletirseniz portföye girmeden önce size haber veririz.`
    : `Kiralık portföyümüz hızla el değiştirdiği için şu an ${bulunma(ad)} yayında kiralık ilan bulunmuyor. Aradığınız oda sayısı ve bütçeyi WhatsApp'tan iletirseniz, uygun daire portföye girdiğinde ilk size haber veririz.` });
  sss.push({ s: `${bulunma(ad)}ki evimi satmak ya da kiraya vermek istiyorum, nasıl ilerliyoruz?`, c: `Ücretsiz değerleme için bize ulaşın; danışmanımız gayrimenkulünüzü yerinde görür, bölgedeki güncel satış ve kira verileriyle fiyatlandırır, profesyonel fotoğrafla portföye alır. Taşınmaz Ticareti Yetki Belgesi No: ${site.yetkiBelgeNo}.` });
  sss.push({ s: `Maxwell Emlak ofisi nerede?`, c: `Ofisimiz ${site.adres.sokak}, ${site.adres.mahalle}, ${site.adres.ilce} / ${site.adres.il} adresindedir. Telefon: ${site.telefonGosterim}.` });

  const kartlar = sirali.map(renderCardStatic).join('');
  const bilgi = [
    oz.sat.length ? `<div><dt>Satılık</dt><dd>${oz.sat.length} ilan</dd></div>` : '',
    oz.kir.length ? `<div><dt>Kiralık</dt><dd>${oz.kir.length} ilan</dd></div>` : '',
    oz.satAralik ? `<div><dt>Satılık fiyat aralığı</dt><dd>${esc(kisaTL(oz.satAralik[0]))} – ${esc(kisaTL(oz.satAralik[1]))}</dd></div>` : '',
    oz.m2Med ? `<div><dt>Ortanca m² fiyatı (net)</dt><dd>${esc(fmtTL(oz.m2Med))}</dd></div>` : '',
    oz.odaSira.length ? `<div><dt>En çok bulunan</dt><dd>${esc(oz.odaSira.join(', '))}</dd></div>` : ''
  ].join('');
  const bodyContent = `
<div class="wrap sec-pb">
  <nav class="crumbs" aria-label="Sayfa yolu"><a href="${BASE}">Ana sayfa</a><svg class="i" style="width:14px;height:14px"><use href="#i-right"/></svg><a href="${BASE}semtler/">Semtler</a><svg class="i" style="width:14px;height:14px"><use href="#i-right"/></svg><b>${esc(ad)}</b></nav>
  <header class="pg-h">
    <h1 class="h1">${esc(baslikH1)}</h1>
    <p class="lead">${esc(giris)}</p>
  </header>
  ${bilgi ? `<dl class="semt-oz">${bilgi}</dl>` : ''}
  ${ls.length ? `<div class="grid">${kartlar}</div>` : `<p class="lead">Bu bölgede yayında ilan bulunmuyor. Aradığınız gayrimenkulü bize iletin, portföye girdiğinde ilk size haber verelim.</p>`}
  <div class="semt-cta">
    <a class="btn btn-red" href="${BASE}ilanlar/${kirilim ? '' : `?m=${encodeURIComponent(ad)}`}">Filtreleyerek ara</a>
    <a class="btn btn-wa" href="${esc(waLink(`Merhaba, ${ad} bölgesinde gayrimenkul arıyorum.`))}" target="_blank" rel="noopener"><svg class="i-fill"><use href="#i-wa"/></svg>Aradığımı ilet</a>
    <a class="btn btn-line" href="${BASE}evimi-sat/">Evimi sat / kiraya ver</a>
  </div>
  ${not ? `<section class="semt-not"><h2 class="h2">${esc(ad)} hakkında</h2><p>${esc(not)}</p></section>` : ''}
  <section class="semt-sss">
    <h2 class="h2">Sık sorulan sorular</h2>
    <div class="faq-l">${sss.map(f => `<details><summary>${esc(f.s)}</summary><p>${esc(f.c)}</p></details>`).join('')}</div>
  </section>
  ${komsular.length ? `<nav class="semt-kom" aria-label="Diğer semtler"><h2 class="h2">Yakın semtler</h2><div>${komsular.map(k => `<a href="${BASE}${k.rel}">${esc(k.ad)}</a>`).join('')}</div></nav>` : ''}
</div>`;
  const jsonLd = [
    {
      '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, url: fullUrl(rel), inLanguage: 'tr-TR',
      about: { '@type': 'Place', name: `${ad}, ${ilce}, İstanbul`, ...(geo ? { geo: { '@type': 'GeoCoordinates', latitude: geo[0], longitude: geo[1] } } : {}) },
      provider: { '@id': fullUrl('#ofis') },
      mainEntity: { '@type': 'ItemList', numberOfItems: sirali.length, itemListElement: sirali.slice(0, 30).map((o, i) => ({ '@type': 'ListItem', position: i + 1, url: fullUrl(`ilan/${o.slug}/`), name: o.baslik })) }
    },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Ana sayfa', item: fullUrl('') },
      { '@type': 'ListItem', position: 2, name: 'Semtler', item: fullUrl('semtler/') },
      { '@type': 'ListItem', position: 3, name: ad, item: fullUrl(rel) }
    ] },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: sss.map(f => ({ '@type': 'Question', name: f.s, acceptedAnswer: { '@type': 'Answer', text: f.c } })) }
  ];
  const ozetMetin = [oz.sat.length ? `${oz.sat.length} satılık` : '', oz.kir.length ? `${oz.kir.length} kiralık` : ''].filter(Boolean).join(', ');
  writeOut(`${rel}index.html`, layout({
    title,
    description: kisaltMeta(`${ad} satılık ve kiralık daire ilanları${ozetMetin ? ` (${ozetMetin})` : ''}: güncel fiyatlar, m² değerleri ve bölge bilgisi. Maxwell Emlak, Caddebostan.`, 156),
    relCanonical: rel,
    ogImage: (sirali[0] && sirali[0].kapak) || 'medya/hero/salon-adalar-1600.webp',
    robots: ls.length ? ROBOTS_DEFAULT : 'noindex, follow',
    activeNav: 'semtler',
    jsonLd,
    bodyContent
  }));
  if (ls.length) semtSayfalari.push({ rel, lastmod: sirali.map(o => o.tarih).filter(Boolean).sort().pop() });
}
{
  const semtRel = ad => `semtler/${semtSlug(ad)}/`;
  const tumSemtler = semtStats.map(s => ({ ad: s.ad, rel: semtRel(s.ad), total: s.total }));
  for (const s of semtStats) {
    const ls = activeListings.filter(o => o.semt === s.ad);
    const oz = portfoyOzeti(ls);
    const def = semtDefOf(s.ad);
    const komsular = tumSemtler.filter(k => k.ad !== s.ad && k.total > 0).slice(0, 8);
    const sayilar = [oz.sat.length ? `${oz.sat.length} satılık` : '', oz.kir.length ? `${oz.kir.length} kiralık` : ''].filter(Boolean).join(' ve ');
    semtSayfasi({
      ad: s.ad, ilce: s.ilce || 'Kadıköy', rel: semtRel(s.ad), ls,
      baslikH1: `${s.ad} Satılık ve Kiralık Daireler`,
      title: `${s.ad} Satılık ve Kiralık Daire İlanları | Maxwell Emlak`,
      giris: `${s.ad} (${s.ilce || 'Kadıköy'}) bölgesindeki ${sayilar ? `${sayilar} ilanımız` : 'portföyümüz'}; güncel fiyatlar, metrekare değerleri ve danışmanımıza doğrudan ulaşma imkânıyla.`,
      not: SEMT_NOT[s.ad] || '',
      geo: def && def.lat ? [def.lat, def.lng] : null,
      komsular
    });
  }
  // Bağdat Caddesi: caddenin geçtiği semtlerdeki tüm ilanlar
  const bls = activeListings.filter(o => BAGDAT_SEMTLER.includes(o.semt));
  semtSayfasi({
    ad: 'Bağdat Caddesi', ilce: 'Kadıköy', rel: 'bagdat-caddesi/', ls: bls,
    baslikH1: "Bağdat Caddesi Satılık ve Kiralık Daireler",
    title: "Bağdat Caddesi Satılık ve Kiralık Daire İlanları | Maxwell Emlak",
    giris: `Feneryolu'ndan Bostancı'ya Bağdat Caddesi üzerindeki ve caddeye yürüme mesafesindeki ${bls.length} ilanımız: ${BAGDAT_SEMTLER.join(', ')}.`,
    not: "Bağdat Caddesi, Kızıltoprak'tan Bostancı'ya yaklaşık 6 kilometre boyunca uzanan, mağazaları, kafeleri ve caddeye paralel sakin konut sokaklarıyla İstanbul'un en prestijli adreslerinden biridir. Caddeye ve sahile yakınlık, bölgede fiyatı belirleyen en önemli etkenlerdir.",
    geo: [40.9670975, 29.0621515],
    komsular: BAGDAT_SEMTLER.map(a => ({ ad: a, rel: semtRel(a) })).filter(k => activeListings.some(o => o.semt === k.ad)),
    kirilim: true
  });
}

/* ==================== 5. BUILD DANIŞMANLAR PAGE (danismanlar/index.html) ==================== */
{
  const bodyContent = `
<div class="wrap sec-pb">
  <nav class="crumbs" aria-label="Sayfa yolu"><a href="${BASE}">Ana sayfa</a><svg class="i" style="width:14px;height:14px"><use href="#i-right"/></svg><b>Danışmanlarımız</b></nav>
  <header class="pg-h">
    <p class="eyebrow">Ekibimiz</p>
    <h1 class="h1">Danışmanlarımız</h1>
    <p class="lead">Bölgeyi yakından tanıyan, doğrudan ulaşabileceğiniz uzman danışman kadromuz.</p>
  </header>
  <div class="ag-list">
    ${site.danismanlar.map(renderConsultantRow).join('')}
  </div>
</div>`;

  writeOut('danismanlar/index.html', layout({
    title: 'Danışmanlarımız | Maxwell Emlak',
    description: 'Maxwell Emlak Ofisi uzman gayrimenkul danışmanları ile doğrudan iletişime geçin.',
    relCanonical: 'danismanlar/',
    activeNav: 'danismanlar',
    bodyContent
  }));
}

/* ==================== 6. BUILD HAKKIMIZDA PAGE (hakkimizda/index.html) ==================== */
{
  const bodyContent = `
<div class="wrap sec-pb">
  <nav class="crumbs" aria-label="Sayfa yolu"><a href="${BASE}">Ana sayfa</a><svg class="i" style="width:14px;height:14px"><use href="#i-right"/></svg><b>Hakkımızda</b></nav>
  <header class="pg-h">
    <h1 class="h1">Hakkımızda</h1>
  </header>
  <div class="ab-g">
    <div class="ab-t">
      ${site.hakkimizda.paragraflar1.map(p => `<p>${esc(p)}</p>`).join('')}
      <p style="font-weight:500;color:var(--ink)">${esc(site.hakkimizda.hizmetBaslik)}</p>
      <ul class="ab-l">
        ${site.hakkimizda.hizmetler.map(h => `<li>${esc(h)}</li>`).join('')}
      </ul>
      ${site.hakkimizda.paragraflar2.map(p => `<p>${esc(p)}</p>`).join('')}
      <div class="ab-c">
        <a class="btn btn-red" href="${BASE}danismanlar/">Danışmanlarımız</a>
        <a class="btn btn-line" href="${BASE}iletisim/">İletişim</a>
      </div>
    </div>
    <div>
      <dl class="ab-n">
        <div><dt>${activeListings.length}</dt><dd>güncel ilan</dd></div>
        <div><dt>${site.danismanlar.length}</dt><dd>danışman</dd></div>
        <div><dt>35</dt><dd>yıllık inşaat tecrübesi</dd></div>
      </dl>
      <div class="ab-badge">
        <strong>Resmi Yetki ve Yeterlilik</strong>
        T.C. Ticaret Bakanlığı Taşınmaz Ticareti Yetki Belgesi No: <b>${esc(site.yetkiBelgeNo)}</b><br>
        Seviye 5 Sorumlu Emlak Danışmanlığı Yetki Belgesi · İstanbul Emlakçılar Odası Üyesi
      </div>
    </div>
  </div>
</div>`;

  writeOut('hakkimizda/index.html', layout({
    title: 'Hakkımızda | Maxwell Emlak',
    description: '10 yıllık gayrimenkul deneyimi ve 35 yıllık inşaat tecrübesiyle Caddebostan merkezli Maxwell Emlak Ofisi.',
    relCanonical: 'hakkimizda/',
    activeNav: 'hakkimizda',
    bodyContent
  }));
}

/* ==================== 7. BUILD EVİMİ SAT PAGE (evimi-sat/index.html) ==================== */
{
  const steps = [
    ['Yerinde inceleme', 'Gayrimenkulünüzü yerinde inceler; cephe, kat, yapı kalitesi, manzara ve konum avantajlarını analiz ederiz.'],
    ['Karşılaştırmalı değerleme', 'Bölgede gerçekleşmiş güncel satış ve kiralama verileriyle gerçekçi bir değerleme raporu hazırlarız.'],
    ['Profesyonel çekim ve sunum', 'Mülkünüzü en doğru açılarla fotoğraflar, kurumsal ilan metniyle yayına hazırlarız.'],
    ['Nitelikli alıcı ve süreç yönetimi', 'Web sitemizde ve kurumsal portallarda yayınlar; yer gösterimlerinden tapu/sözleşme aşamasına kadar tüm süreci yönetiriz.']
  ];
  const waSat = waLink('Merhaba, satmak istediğim gayrimenkulüm için değerleme ve satış süreci hakkında bilgi almak istiyorum.');
  const waKir = waLink('Merhaba, kiraya vermek istediğim gayrimenkulüm için danışmanlık almak istiyorum.');

  const bodyContent = `
<div class="wrap sec-pb">
  <nav class="crumbs" aria-label="Sayfa yolu"><a href="${BASE}">Ana sayfa</a><svg class="i" style="width:14px;height:14px"><use href="#i-right"/></svg><b>Evimi Sat</b></nav>
  <header class="pg-h">
    <p class="eyebrow">Mülk Sahipleri İçin</p>
    <h1 class="h1">Mülkünüzün gerçek değerini birlikte belirleyelim.</h1>
    <p class="lead">Satmak veya kiraya vermek istediğiniz konut ya da ticari gayrimenkul için süreci şeffaf ve sonuç odaklı yürütüyoruz.</p>
  </header>
  <div class="sl-g">
    <figure class="sl-ph">
      <img src="${BASE}medya/hero/salon-adalar-1600.webp" width="1600" height="900" alt="Maxwell Emlak profesyonel portföy sunumu">
    </figure>
    <div>
      <ol class="sl-s">
        ${steps.map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}
      </ol>
      <form class="sl-form" id="sellForm" data-wa="${esc(fmtTelClean(site.whatsapp || site.telefon))}">
        <h2>Hızlı Değerleme ve Danışmanlık Formu</h2>
        <p>Mülkünüzün temel bilgilerini seçin; WhatsApp üzerinden doğrudan uzman danışmanımıza iletin.</p>
        <div class="sl-fg">
          <label>İşlem Türü
            <select name="islem">
              <option value="Satılık">Satmak İstiyorum</option>
              <option value="Kiralık">Kiraya Vermek İstiyorum</option>
            </select>
          </label>
          <label>Semt / Bölge
            <input type="text" name="semt" placeholder="Örn: Caddebostan, Suadiye, Etiler..." required>
          </label>
          <label>Mülk Tipi ve Oda Sayısı
            <select name="oda">
              <option value="3+1 Daire">3+1 Daire</option>
              <option value="2+1 Daire">2+1 Daire</option>
              <option value="4+1 Daire">4+1 Daire</option>
              <option value="Dubleks Daire">Dubleks Daire</option>
              <option value="1+1 Daire">1+1 Daire</option>
              <option value="5+1 ve üzeri Konut">5+1 ve üzeri Konut</option>
              <option value="Ticari Gayrimenkul / İşyeri">Ticari Gayrimenkul / İşyeri</option>
            </select>
          </label>
          <label>Yaklaşık Brüt / Net m² (İsteğe bağlı)
            <input type="text" name="m2" placeholder="Örn: 135 m² net, 4. kat">
          </label>
          <label class="full">Eklemek İstediğiniz Not (İsteğe bağlı)
            <textarea name="not" rows="2" placeholder="Örn: Deniz manzaralı, kentsel dönüşüm, kiracılı veya boş..."></textarea>
          </label>
        </div>
        <div class="sl-form-act">
          <button type="submit" class="btn btn-wa"><svg class="i-fill"><use href="#i-wa"/></svg>WhatsApp ile Değerleme İste</button>
          <a class="btn btn-soft" href="tel:${esc(site.telefon)}"><svg class="i"><use href="#i-phone"/></svg>${esc(site.telefonGosterim)}</a>
        </div>
      </form>
    </div>
  </div>
</div>`;

  writeOut('evimi-sat/index.html', layout({
    title: 'Evimi Sat / Kiraya Ver | Maxwell Emlak',
    description: 'Gayrimenkulünüz için ücretsiz ekspertiz, karşılaştırmalı değerleme raporu ve profesyonel satış/kiralama yönetimi.',
    relCanonical: 'evimi-sat/',
    activeNav: 'evimi-sat',
    bodyContent
  }));
}

/* ==================== 8. BUILD İLETİŞİM PAGE (iletisim/index.html) ==================== */
{
  const waMsg = waLink('Merhaba Maxwell Emlak, iletişim sayfanızdan ulaşıyorum.');
  const mapFallbackSvg = `<svg viewBox="0 0 600 460" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Caddebostan ofis konumu haritası">
    <rect width="600" height="460" fill="#F2F3F5"/>
    <path d="M0 360 C120 340 220 390 330 372 C440 354 520 400 600 384 L600 460 L0 460 Z" fill="#DDE4EC"/>
    <g stroke="#FFFFFF" stroke-width="6" fill="none"><path d="M0 120 L600 96"/><path d="M110 0 L132 356"/><path d="M250 0 L268 364"/><path d="M390 0 L404 356"/></g>
    <path d="M0 215 L600 185" stroke="#DFE1E6" stroke-width="14" fill="none"/>
    <text x="28" y="202" fill="#55585E" font-size="13" font-weight="600" font-family="sans-serif">Bağdat Caddesi</text>
    <circle cx="300" cy="276" r="13" fill="#E62236"/><circle cx="300" cy="276" r="5" fill="#fff"/>
    <rect x="320" y="258" width="142" height="34" rx="17" fill="#1D1F23"/>
    <text x="391" y="280" text-anchor="middle" fill="#fff" font-size="13" font-weight="600" font-family="sans-serif">Maxwell Emlak</text>
  </svg>`;

  const bodyContent = `
<div class="wrap sec-pb">
  <nav class="crumbs" aria-label="Sayfa yolu"><a href="${BASE}">Ana sayfa</a><svg class="i" style="width:14px;height:14px"><use href="#i-right"/></svg><b>İletişim</b></nav>
  <header class="pg-h">
    <p class="eyebrow">Bize Ulaşın</p>
    <h1 class="h1">İletişim</h1>
  </header>
  <div class="ct-g">
    <div class="ct-i">
      <address>${esc(site.adres.sokak)}<br>${esc(site.adres.mahalle)}, ${esc(site.adres.ilce)} / ${esc(site.adres.il)}</address>
      <dl>
        <div><dt>Telefon</dt><dd><a href="tel:${esc(site.telefon)}">${esc(site.telefonGosterim)}</a></dd></div>
        <div><dt>E-posta</dt><dd><a href="mailto:${esc(site.eposta)}">${esc(site.eposta)}</a></dd></div>
        <div><dt>Instagram</dt><dd><a href="${esc(site.sosyal.instagram)}" target="_blank" rel="noopener">${esc(site.sosyal.instagramKullanici)}</a></dd></div>
        <div><dt>Kurumsal Mağaza</dt><dd><a href="${esc(site.sosyal.sahibinden)}" target="_blank" rel="noopener">sahibinden.com</a></dd></div>
        <div><dt>Yetki Belgesi</dt><dd>No: ${esc(site.yetkiBelgeNo)}</dd></div>
        ${(site.calismaSaatleri || []).length ? `<div><dt>Çalışma saatleri</dt><dd>${site.calismaSaatleri.map(c => `${esc(c.gun)}: ${esc(c.saat)}`).join('<br>')}</dd></div>` : ''}
        ${site.googleProfil ? `<div class="ct-gp"><dt>Yorumlar</dt><dd><a class="g-puan" href="${esc(site.googleProfil.url)}" target="_blank" rel="noopener" aria-label="Google'da ${String(site.googleProfil.puan).replace('.', ',')} puan, ${esc(site.googleProfil.yorumSayisi)} yorum"><b>${String(site.googleProfil.puan).replace('.', ',')}</b><span class="g-yildiz" style="--p:${Math.round(site.googleProfil.puan / 5 * 100)}%" aria-hidden="true">★★★★★</span><span class="g-say">${esc(site.googleProfil.yorumSayisi)} Google yorumu</span></a></dd></div>` : ''}
      </dl>
      <div class="ct-b">
        <a class="btn btn-wa" href="${esc(waMsg)}" target="_blank" rel="noopener"><svg class="i-fill"><use href="#i-wa"/></svg>WhatsApp</a>
        <a class="btn btn-dark" href="tel:${esc(site.telefon)}"><svg class="i"><use href="#i-phone"/></svg>Hemen Ara</a>
        <a class="btn btn-line" href="${esc(site.adres.yolTarifiUrl)}" target="_blank" rel="noopener"><svg class="i"><use href="#i-pin"/></svg>Yol Tarifi Al</a>
      </div>
    </div>
    <div class="ct-m">
      <div class="ct-m-fb">${mapFallbackSvg}</div>
      ${konumKutusu({ harita: `https://maps.google.com/maps?q=${site.adres.lat},${site.adres.lng}&hl=tr&z=17&output=embed`, sv: site.adres.pano ? panoEmbed(site.adres.pano, site.adres.pano[3] || 0) : svEmbed(site.adres.lat, site.adres.lng) }, 'Maxwell Emlak Ofisi Konumu')}
    </div>
  </div>
</div>`;

  writeOut('iletisim/index.html', layout({
    title: 'İletişim | Maxwell Emlak',
    description: 'Maxwell Emlak Ofisi iletişim bilgileri ve adres: Ressam Vecihi Bereketoğlu Sok. Fardan Apt. No:7 Caddebostan, Kadıköy / İstanbul.',
    relCanonical: 'iletisim/',
    activeNav: 'iletisim',
    bodyContent
  }));
}

/* ==================== 9. LEGAL PAGES & REAL 404 PAGE ==================== */
writeOut('gizlilik/index.html', layout({
  title: 'Gizlilik ve KVKK Aydınlatma Metni | Maxwell Emlak',
  description: 'Maxwell Emlak Ofisi 6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) kapsamında aydınlatma ve gizlilik politikası.',
  relCanonical: 'gizlilik/',
  bodyContent: `
<div class="wrap prose">
  <nav class="crumbs" aria-label="Sayfa yolu"><a href="${BASE}">Ana sayfa</a><svg class="i" style="width:14px;height:14px"><use href="#i-right"/></svg><b>Gizlilik ve KVKK</b></nav>
  <header class="pg-h"><h1 class="h1">Gizlilik ve KVKK Aydınlatma Metni</h1></header>
  <p>Maxwell Emlak Ofisi olarak, 6698 sayılı Kişisel Verilerin Korunması Kanunu (“KVKK”) uyarınca, müşterilerimizin ve web sitemizi ziyaret eden kullanıcılarımızın kişisel verilerinin güvenliğine azami özen göstermekteyiz.</p>
  <h2>1. İşlenen Kişisel Veriler ve Amaç</h2>
  <p>Telefon, e-posta veya WhatsApp üzerinden bizimle iletişime geçtiğinizde paylaştığınız iletişim bilgileriniz ve gayrimenkul talepleriniz; yalnızca gayrimenkul danışmanlığı hizmetlerimizin sunulması, randevu oluşturulması ve yasal yükümlülüklerin yerine getirilmesi amacıyla işlenmektedir.</p>
  <h2>2. Üçüncü Taraflarla Paylaşım</h2>
  <p>Kişisel verileriniz, açık rızanız olmaksızın veya kanuni zorunluluklar haricinde üçüncü kişilerle ticari amaçla paylaşılmaz.</p>
  <h2>3. İletişim ve Haklarınız</h2>
  <p>KVKK’nın 11. maddesi kapsamındaki talepleriniz için <a href="mailto:${esc(site.eposta)}" style="text-decoration:underline">${esc(site.eposta)}</a> adresinden bizimle iletişime geçebilirsiniz.</p>
</div>`
}));

writeOut('cerez-politikasi/index.html', layout({
  title: 'Çerez Politikası | Maxwell Emlak',
  description: 'Maxwell Emlak web sitesinde kullanılan çerezler, yerel tarayıcı belleği ve ziyaret istatistikleri hakkında bilgilendirme; tercihlerinizi nasıl değiştirebileceğiniz.',
  relCanonical: 'cerez-politikasi/',
  bodyContent: `
<div class="wrap prose">
  <nav class="crumbs" aria-label="Sayfa yolu"><a href="${BASE}">Ana sayfa</a><svg class="i" style="width:14px;height:14px"><use href="#i-right"/></svg><b>Çerez Politikası</b></nav>
  <header class="pg-h"><h1 class="h1">Çerez Politikası</h1></header>
  ${GTM_ID ? `<p>Favori ilanlarınızı ve görünüm tercihinizi hatırlamak için tarayıcınızın yerel belleği (localStorage) kullanılır. Bunun yanında, yalnızca onay vermeniz hâlinde, sitenin nasıl kullanıldığını anonim olarak ölçmek için Google Tag Manager üzerinden Google Analytics çerezleri çalıştırılır. Onay vermezseniz bu çerezler kullanılmaz.</p>
  <h2>Tercihinizi Değiştirme</h2>
  <p>Verdiğiniz onayı geri almak için <button type="button" class="lnk-btn" data-cerez-sifirla>çerez tercihinizi sıfırlayın</button>; sayfayı yenilediğinizde seçim kutusu yeniden görünür.</p>` : `<p>Web sitemizde reklam veya üçüncü taraf takip çerezi kullanılmamaktadır. Yalnızca favori ilanlarınızı ve liste/ızgara görünüm tercihinizi kendi tarayıcınızda hatırlamak amacıyla yerel tarayıcı belleği (localStorage) kullanılır.</p>`}
  <h2>Tarayıcı Ayarları</h2>
  <p>Tarayıcınızın ayarlarından dilediğiniz zaman site verilerini temizleyebilir veya engelleyebilirsiniz.</p>
</div>`
}));

// Eski sitenin (PHP) adresleri: Google'daki ve paylaşılmış eski bağlantılar yeni sayfalara yönlenir.
const ESKI_ADRES_JS = `<script>(function(){var B=${JSON.stringify(BASE)};var p=location.pathname.slice(B.length-1).replace(/\\/+$/,'').toLowerCase();var q=new URLSearchParams(location.search);var d={'satılık':'Satılık','satilik':'Satılık','kiralık':'Kiralık','kiralik':'Kiralık','projeden':'Projeden','firsat':'Firsat','fırsat':'Firsat','satilmis':'Satıldı','satılmış':'Satıldı'}[(q.get('durum')||'').toLocaleLowerCase('tr')];var m={'/index.php':'','/index.html':'','/anasayfa':'','/ilanlar.php':'ilanlar/'+(d?'?d='+encodeURIComponent(d):''),'/hakkimizda.php':'hakkimizda/','/iletisim.php':'iletisim/','/gizlilik.php':'gizlilik/','/gizlilik-politikasi.php':'gizlilik/','/cerez-politikasi.php':'cerez-politikasi/','/cerez.php':'cerez-politikasi/'};if(Object.prototype.hasOwnProperty.call(m,p)){location.replace(B+m[p]);return;}var il=p.match(/^\\/ilan(?:\\.php)?\\/?([a-z0-9-]*)$/);if(il){location.replace(B+'ilanlar/'+(il[1]?'?q='+encodeURIComponent(il[1].replace(/-/g,' ')):''));}})();</script>`;
writeOut('404.html', layout({
  title: 'Sayfa Bulunamadı | Maxwell Emlak',
  description: 'Aradığınız sayfa taşınmış veya kaldırılmış olabilir.',
  relCanonical: null, // 404: canonical yok (Google ana sayfanın kopyası sanmasın)
  robots: 'noindex, follow',
  extraScripts: ESKI_ADRES_JS,
  bodyContent: `
<div class="wrap sec-pb">
  <div class="closed-h" style="margin-top:64px">
    <span class="closed-k">404</span>
    <h1 class="h1">Aradığınız sayfa bulunamadı.</h1>
    <p class="lead">Bağlantı adresi değişmiş veya ilan yayından kaldırılmış olabilir. Güncel portföyümüze aşağıdan ulaşabilirsiniz.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <a class="btn btn-red" href="${BASE}ilanlar/">Tüm İlanları Gör</a>
      <a class="btn btn-line" href="${BASE}">Ana Sayfaya Dön</a>
    </div>
  </div>
</div>`
}));

/* ==================== 10. SITEMAP.XML & ROBOTS.TXT ==================== */
const staticRoutes = ['', 'ilanlar/', 'semtler/', 'danismanlar/', 'hakkimizda/', 'evimi-sat/', 'iletisim/'];
const sitemapUrls = [
  ...staticRoutes.map(r => ({ loc: fullUrl(r), prio: r === '' ? '1.0' : '0.8' })),
  ...semtSayfalari.map(p => ({ loc: fullUrl(p.rel), lastmod: p.lastmod, prio: '0.9' })),
  ...activeListings.map(o => ({ loc: fullUrl(`ilan/${o.slug}/`), lastmod: o.tarih, prio: '0.7' })),
  ...['gizlilik/', 'cerez-politikasi/'].map(r => ({ loc: fullUrl(r), prio: '0.2' }))
];

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls.map(u => `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${esc(u.lastmod)}</lastmod>` : ''}<priority>${u.prio}</priority></url>`).join('\n')}
</urlset>
`;
writeOut('sitemap.xml', sitemapXml);

const robotsTxt = isProd
  ? `User-agent: *\nAllow: /\nDisallow: /yonetim/\nSitemap: ${fullUrl('sitemap.xml')}\n`
  : `User-agent: *\nDisallow: /\n`;
writeOut('robots.txt', robotsTxt);
// llms.txt: yapay zekâ arama motorlarına (ChatGPT, Gemini, Perplexity, Claude) siteyi özetleyen dosya
if (isProd) {
  const satir = o => `- [${o.baslik}](${fullUrl(`ilan/${o.slug}/`)}): ${o.durum}, ${o.semt}/${o.ilce}${o.oda ? `, ${o.oda}` : ''}${o.netM2 ? `, ${o.netM2} m² net` : ''}${Number(o.fiyat) > 0 ? `, ${fmtPrice(o.fiyat, o.paraBirimi)}` : ''}`;
  const llms = `# ${site.tamAd}

> ${site.kurumsalAciklama} İstanbul Kadıköy Caddebostan'da faaliyet gösteren, Taşınmaz Ticareti Yetki Belgesi (No: ${site.yetkiBelgeNo}) sahibi emlak ofisi. Bağdat Caddesi ve çevresinde (${BAGDAT_SEMTLER.join(', ')}) satılık ve kiralık daire, villa, iş yeri ve ticari işletme devri danışmanlığı verir.

- Adres: ${site.adres.sokak}, ${site.adres.mahalle}, ${site.adres.ilce} / ${site.adres.il} ${site.adres.postaKodu}
- Telefon / WhatsApp: ${site.telefonGosterim}
- E-posta: ${site.eposta}
${(site.calismaSaatleri || []).length ? `- Çalışma saatleri: ${site.calismaSaatleri.map(c => `${c.gun} ${c.saat}`).join('; ')}\n` : ''}${site.googleProfil ? `- Google İşletme Profili: ${site.googleProfil.url} (${site.googleProfil.puan} puan, ${site.googleProfil.yorumSayisi} yorum)\n` : ''}- Hizmetler: ${site.hakkimizda.hizmetler.join('; ')}
- sahibinden.com mağazası: ${site.sosyal.sahibinden}
- Instagram: ${site.sosyal.instagram}

## Ana sayfalar
- [Tüm ilanlar](${fullUrl('ilanlar/')}): ${activeListings.length} güncel satılık ve kiralık ilan
- [Bağdat Caddesi ilanları](${fullUrl('bagdat-caddesi/')})
- [Semtler](${fullUrl('semtler/')})
- [Evimi sat / kiraya ver](${fullUrl('evimi-sat/')}): ücretsiz değerleme
- [Danışmanlarımız](${fullUrl('danismanlar/')})
- [Hakkımızda](${fullUrl('hakkimizda/')})
- [İletişim](${fullUrl('iletisim/')})

## Semt sayfaları
${semtStats.filter(x => x.total).map(x => `- [${x.ad} satılık ve kiralık daireler](${fullUrl(`semtler/${semtSlugOf(x.ad)}/`)}): ${x.satCnt} satılık, ${x.kirCnt} kiralık`).join('\n')}

## Güncel ilanlar
${[...activeListings].sort((a, b) => (a.sira || 9999) - (b.sira || 9999)).map(satir).join('\n')}

## Sık sorulan sorular
${site.sss.map(f => `- ${f.soru} ${f.cevap}`).join('\n')}
`;
  writeOut('llms.txt', llms);
}
writeOut('.nojekyll', '');
if (isProd) writeOut('CNAME', 'maxwellemlak.com\n');
writeOut('yonetim/index.html', buildYonetimHtml({ BASE, ORIGIN, ASSET_VER, site, ilanlar, mediaMeta }));

if (OUT_DIR !== ROOT) {
  for (const dir of ['assets', 'medya', 'data']) {
    fs.cpSync(path.join(ROOT, dir), path.join(OUT_DIR, dir), { recursive: true });
  }
  fs.copyFileSync(path.join(ROOT, 'maxwell-logo.svg'), path.join(OUT_DIR, 'maxwell-logo.svg'));
}

console.log(`Build complete [${isProd ? 'PRODUCTION' : 'PREVIEW'}] -> ${OUT_DIR}`);
console.log(`Generated: Home + Catalog + ${activeListings.length} active detail pages + ${closedListings.length} archive pages + 7 inner/legal pages + sitemap.xml + robots.txt`);
