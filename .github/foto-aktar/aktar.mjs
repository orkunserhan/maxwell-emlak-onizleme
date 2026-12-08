/**
 * Eski siteden (maxwellemlak.com) ilan fotoğraflarının tamamını aktarır.
 *
 * İlk veri aktarımında her ilandan yalnızca 5 fotoğraf alınmıştı; eski sitede
 * ilan başına 25'e kadar fotoğraf var. Bu betik GitHub Actions üzerinde bir kez
 * çalışır (bkz. .github/workflows/foto-aktar.yml):
 *  - Eski sitenin ilan listesini ve her ilanın galerisini okur.
 *  - İlanı, fotoğrafların orijinal dosya kimliğinden (medya-meta.json > orig) eşleştirir.
 *  - Eksik fotoğrafları indirir; 1600 px WebP + 720 px WebP önizleme üretir.
 *  - Mevcut sıra ve kapak korunur; yeni fotoğraflar eski sitedeki sırayla sona eklenir.
 *  - Satıldı / Kiralandı ilanlara dokunulmaz (arşivde yalnız kapak tutulur).
 * Tekrar çalıştırmak güvenlidir: zaten aktarılmış fotoğraflar atlanır.
 */
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const ROOT = process.cwd();
const OLD = 'https://maxwellemlak.com';
const MAX_FOTO = 25;
const FULL = { dim: 1600, q: 80 };
const SM = { dim: 720, q: 76 };
const CLOSED = new Set(['Satıldı', 'Kiralandı']);
const UA = { 'User-Agent': 'Mozilla/5.0 (Maxwell site migration)' };

const ilanPath = path.join(ROOT, 'data', 'ilanlar.json');
const metaPath = path.join(ROOT, 'data', 'medya-meta.json');
const ilanlar = JSON.parse(fs.readFileSync(ilanPath, 'utf8'));
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

const sleep = ms => new Promise(r => setTimeout(r, ms));
const idOf = s => (String(s || '').match(/images\/(\d+_\d+)/) || [])[1] || null;
const flat = s => String(s || '').replace(/-/g, '');

// Görsel parmak izi (dHash): panelden elle yüklenmiş ve orijinal kimliği olmayan
// fotoğrafların eski sitedeki kopyalarını tekrar eklememek için.
async function dhash(input) {
  const { data } = await sharp(input).rotate().greyscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  let bits = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += data[y * 9 + x] > data[y * 9 + x + 1] ? '1' : '0';
  return bits;
}
const hamming = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; };

async function getText(url) {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.text();
    } catch { /* tekrar dene */ }
    await sleep(800 * i);
  }
  return null;
}
async function getBuf(url) {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
      if (r.ok) return Buffer.from(await r.arrayBuffer());
    } catch { /* tekrar dene */ }
    await sleep(800 * i);
  }
  return null;
}

// Mevcut ilanlar: orijinal fotoğraf kimliği -> ilan
const byOrigId = new Map();
for (const o of ilanlar) {
  for (const p of o.fotograflar || []) {
    const id = idOf(meta[p]?.orig);
    if (id) byOrigId.set(id, o);
  }
}

const listHtml = await getText(`${OLD}/ilanlar.php`);
if (!listHtml) {
  console.log('Eski site ilan listesi okunamadı; hiçbir değişiklik yapılmadı.');
  process.exit(0);
}
const oldSlugs = [...new Set([...listHtml.matchAll(/href="[^"]*?ilan\/([a-z0-9-]+)"/g)].map(m => m[1]))];
console.log(`Eski sitede ${oldSlugs.length} ilan bulundu.`);

let added = 0;
const report = [];
for (const slug of oldSlugs) {
  const html = await getText(`${OLD}/ilan/${slug}`);
  await sleep(250);
  if (!html) { report.push(`!  ${slug}: sayfa okunamadı`); continue; }

  // Galeri: yalnız <a href="admin/uploads/images/..."> bağlantıları (benzer ilan küçük resimleri <img> olduğu için dahil olmaz)
  const gallery = [...new Set([...html.matchAll(/<a[^>]+href="([^"]*admin\/uploads\/images\/[^"]+)"/g)].map(m => m[1]))];
  if (!gallery.length) continue;

  const ids = gallery.map(idOf);
  let o = ids.map(id => byOrigId.get(id)).find(Boolean);
  if (!o) o = ilanlar.find(x => flat(x.slug) === flat(slug));
  if (!o) { report.push(`?  ${slug}: yeni sitede eşleşen ilan yok`); continue; }
  if (CLOSED.has(o.durum)) continue;

  o.fotograflar = o.fotograflar || [];
  const have = new Set(o.fotograflar.map(p => idOf(meta[p]?.orig)).filter(Boolean));
  const hashes = [];
  for (const p of o.fotograflar) {
    if (idOf(meta[p]?.orig)) continue;
    try { hashes.push(await dhash(fs.readFileSync(path.join(ROOT, meta[p]?.sm || p)))); } catch { /* dosya yoksa atla */ }
  }
  let n = 0;
  for (let i = 0; i < gallery.length && o.fotograflar.length < MAX_FOTO; i++) {
    const id = ids[i];
    if (!id || have.has(id)) continue;
    const rel = `medya/ilanlar/${id}.webp`;
    const smRel = `medya/ilanlar/${id}-sm.webp`;
    if (fs.existsSync(path.join(ROOT, rel)) && meta[rel]) { o.fotograflar.push(rel); have.add(id); n++; continue; }

    const src = gallery[i].replace(/^\.?\//, '');
    const buf = await getBuf(`${OLD}/${encodeURI(decodeURI(src))}`);
    if (!buf) { report.push(`!  ${o.slug}: indirilemedi ${src}`); continue; }
    try {
      if (hashes.length) {
        const h = await dhash(buf);
        if (hashes.some(x => hamming(x, h) <= 6)) { have.add(id); report.push(`=  ${o.slug}: ${id} zaten panelden yüklenmiş, atlandı`); continue; }
      }
      const full = await sharp(buf).rotate()
        .resize({ width: FULL.dim, height: FULL.dim, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: FULL.q }).toBuffer({ resolveWithObject: true });
      const sm = await sharp(buf).rotate()
        .resize({ width: SM.dim, height: SM.dim, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: SM.q }).toBuffer({ resolveWithObject: true });
      fs.writeFileSync(path.join(ROOT, rel), full.data);
      fs.writeFileSync(path.join(ROOT, smRel), sm.data);
      meta[rel] = { w: full.info.width, h: full.info.height, sm: smRel, smW: sm.info.width, smH: sm.info.height, orig: src };
      o.fotograflar.push(rel);
      have.add(id);
      n++;
    } catch (e) {
      report.push(`!  ${o.slug}: işlenemedi ${src} (${e.message})`);
    }
  }
  if (!o.kapak && o.fotograflar[0]) o.kapak = o.fotograflar[0];
  if (n) { added += n; report.push(`+${String(n).padStart(2)}  ${o.slug} → ${o.fotograflar.length} fotoğraf`); }
}

fs.writeFileSync(ilanPath, JSON.stringify(ilanlar, null, 2) + '\n', 'utf8');
fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n', 'utf8');
console.log(report.join('\n'));
console.log(`\nToplam ${added} fotoğraf eklendi.`);
