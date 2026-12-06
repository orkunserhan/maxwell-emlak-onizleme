import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const raw = JSON.parse(fs.readFileSync('C:/Users/orkun/.gemini/antigravity/brain/7e96f1fe-bc72-41aa-975d-368af4653db0/scratch/raw_extracted.json', 'utf8'));
const repo = 'C:/Users/orkun/.gemini/antigravity/scratch/maxwell-emlak-onizleme';

const outIlanDir = path.join(repo, 'medya', 'ilanlar');
const outHeroDir = path.join(repo, 'medya', 'hero');
const outDanDir = path.join(repo, 'medya', 'danismanlar');
fs.mkdirSync(outIlanDir, { recursive: true });
fs.mkdirSync(outHeroDir, { recursive: true });
fs.mkdirSync(outDanDir, { recursive: true });

// Collect unique remote paths
const avatarMap = new Map(); // remotePath -> slug
const slugify = s => s.toLocaleLowerCase('tr')
  .replace(/ğ/g,'g').replace(/ü/g,'u').replace(/ş/g,'s').replace(/ı/g,'i').replace(/ö/g,'o').replace(/ç/g,'c')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const listingImgSet = new Set();
for (const d of raw.DATA) {
  if (d.avatar && d.agent && d.agent !== 'Maxwell Emlak') {
    avatarMap.set(d.avatar, slugify(d.agent));
  }
  for (const im of (d.imgs || [])) {
    if (im) listingImgSet.add(im);
  }
}

console.log(`Avatars: ${avatarMap.size}, Listing images: ${listingImgSet.size}`);

// Helper to create a clean short filename from legacy admin/uploads/images/1796047762_649_...
function cleanImgId(remotePath) {
  const base = path.basename(remotePath, path.extname(remotePath));
  const m = base.match(/^(\d+_\d+)/);
  if (m) return m[1];
  return slugify(base).slice(0, 40);
}

// Check collisions in cleanImgId
const idCheck = new Map();
for (const im of listingImgSet) {
  let id = cleanImgId(im);
  if (idCheck.has(id) && idCheck.get(id) !== im) {
    id = slugify(path.basename(im, path.extname(im))).slice(0, 48);
  }
  idCheck.set(id, im);
}
const remoteToId = new Map();
for (const [id, im] of idCheck.entries()) remoteToId.set(im, id);

const meta = {}; // relative path -> { w, h, sm, smW, smH }
let okCount = 0, failCount = 0;

async function fetchBuffer(url) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      if (attempt === 3) throw err;
      await new Promise(r => setTimeout(r, 400 * attempt));
    }
  }
}

// 1. Process Avatars
for (const [rem, slug] of avatarMap.entries()) {
  const url = raw.IMGBASE + rem;
  try {
    const buf = await fetchBuffer(url);
    const destRel = `medya/danismanlar/${slug}.webp`;
    const destAbs = path.join(repo, destRel);
    const info = await sharp(buf).rotate().resize({ width: 640, withoutEnlargement: true }).webp({ quality: 85 }).toFile(destAbs);
    meta[destRel] = { w: info.width, h: info.height, orig: rem };
    console.log(`Avatar OK: ${destRel} (${info.width}x${info.height})`);
  } catch (e) {
    console.error(`Avatar FAIL: ${url}`, e.message);
  }
}

// 2. Process Hero local images to WebP
const heroFiles = fs.readdirSync(path.join(repo, 'hero')).filter(f => f.endsWith('.jpg'));
for (const hf of heroFiles) {
  const srcAbs = path.join(repo, 'hero', hf);
  const base = path.basename(hf, '.jpg');
  const destRel = `medya/hero/${base}.webp`;
  const destAbs = path.join(repo, destRel);
  const q = base.endsWith('-2560') ? 80 : 82;
  const info = await sharp(srcAbs).rotate().webp({ quality: q, effort: 4 }).toFile(destAbs);
  meta[destRel] = { w: info.width, h: info.height };
  console.log(`Hero OK: ${destRel} (${info.width}x${info.height}, ${Math.round(info.size/1024)}KB)`);
}

// 3. Process all listing images with concurrency = 10
const items = [...listingImgSet];
let idx = 0;
async function worker() {
  while (idx < items.length) {
    const cur = idx++;
    const rem = items[cur];
    const id = remoteToId.get(rem);
    const url = raw.IMGBASE + rem;
    const fullRel = `medya/ilanlar/${id}.webp`;
    const smRel = `medya/ilanlar/${id}-sm.webp`;
    const fullAbs = path.join(repo, fullRel);
    const smAbs = path.join(repo, smRel);
    try {
      const buf = await fetchBuffer(url);
      const fullInfo = await sharp(buf).rotate().resize({ width: 1440, height: 1440, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82, effort: 4 }).toFile(fullAbs);
      const smInfo = await sharp(buf).rotate().resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78, effort: 4 }).toFile(smAbs);
      meta[fullRel] = { w: fullInfo.width, h: fullInfo.height, sm: smRel, smW: smInfo.width, smH: smInfo.height, orig: rem };
      okCount++;
      if (okCount % 25 === 0 || okCount === items.length) {
        console.log(`Progress: ${okCount}/${items.length} OK (${failCount} failed)`);
      }
    } catch (e) {
      failCount++;
      console.error(`IMG FAIL [${cur}] ${url}: ${e.message}`);
    }
  }
}

await Promise.all(Array.from({ length: 10 }, () => worker()));

fs.mkdirSync(path.join(repo, 'data'), { recursive: true });
fs.writeFileSync(path.join(repo, 'data', 'medya-meta.json'), JSON.stringify(meta, null, 2), 'utf8');
console.log(`DONE! OK=${okCount}, FAIL=${failCount}`);
