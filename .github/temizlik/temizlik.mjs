/**
 * İlan yaşam döngüsü temizliği (her gece GitHub Actions üzerinde çalışır: .github/workflows/temizlik.yml)
 *  - Pasif ilanlar, pasife alındıktan 10 gün sonra fotoğraflarıyla birlikte silinir.
 *  - Satıldı / Kiralandı ilanlar, arşive alındıktan 180 gün sonra silinir.
 *  - Tarihi olmayan eski kayıtlara bugünün tarihi yazılır (süre bugünden başlar, hiçbir ilan aniden silinmez).
 * Silinen ilanların artık hiçbir ilanda kullanılmayan fotoğrafları /tmp/silinecek-foto.txt dosyasına yazılır;
 * iş akışı bunları kayıt gönderildikten sonra Cloudflare R2'den siler. Depodaki kopyaları derleme kendisi temizler.
 */
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const PASIF_GUN = 10;
const ARSIV_GUN = 180;
const KAPALI = new Set(['Satıldı', 'Kiralandı']);

const ilanPath = path.join(ROOT, 'data', 'ilanlar.json');
const metaPath = path.join(ROOT, 'data', 'medya-meta.json');
const ilanlar = JSON.parse(fs.readFileSync(ilanPath, 'utf8'));
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

// İstanbul saatine göre bugünün tarihi (YYYY-MM-DD)
const bugun = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
const gecenGun = d => Math.floor((Date.parse(bugun + 'T00:00:00Z') - Date.parse(String(d) + 'T00:00:00Z')) / 864e5);

let tarihEklendi = 0;
for (const o of ilanlar) {
  if (o.durum === 'Pasif' && !o.pasifTarihi) { o.pasifTarihi = bugun; tarihEklendi++; }
  if (KAPALI.has(o.durum) && !o.kapanisTarihi) { o.kapanisTarihi = bugun; tarihEklendi++; }
}

const silinen = [];
const kalan = ilanlar.filter(o => {
  if (o.durum === 'Pasif' && gecenGun(o.pasifTarihi) >= PASIF_GUN) { silinen.push([o, `pasif ${gecenGun(o.pasifTarihi)} gün`]); return false; }
  if (KAPALI.has(o.durum) && gecenGun(o.kapanisTarihi) >= ARSIV_GUN) { silinen.push([o, `${o.durum.toLocaleLowerCase('tr')} ${gecenGun(o.kapanisTarihi)} gün`]); return false; }
  return true;
});

const dosyalar = o => {
  const s = new Set();
  for (const p of [o.kapak, ...(o.fotograflar || [])]) {
    if (!p) continue;
    s.add(p);
    s.add(meta[p]?.sm || p.replace(/\.(webp|jpe?g|png)$/i, '-sm.$1'));
  }
  return s;
};
const kullanilan = new Set();
for (const o of kalan) for (const f of dosyalar(o)) kullanilan.add(f);
const silinecekFoto = new Set();
for (const [o] of silinen) for (const f of dosyalar(o)) if (!kullanilan.has(f) && f.startsWith('medya/ilanlar/')) silinecekFoto.add(f);

if (silinen.length || tarihEklendi) {
  kalan.forEach((o, i) => { o.sira = i + 1; });
  fs.writeFileSync(ilanPath, JSON.stringify(kalan, null, 2) + '\n', 'utf8');
}
fs.writeFileSync('/tmp/silinecek-foto.txt', [...silinecekFoto].join('\n') + (silinecekFoto.size ? '\n' : ''));
fs.writeFileSync('/tmp/temizlik-ozet.txt', silinen.length ? `${silinen.length} ilan silindi` : (tarihEklendi ? 'Ilan tarihleri kaydedildi' : ''));

console.log(`Bugün: ${bugun}`);
if (tarihEklendi) console.log(`${tarihEklendi} ilana başlangıç tarihi yazıldı.`);
for (const [o, neden] of silinen) console.log(`- Silindi: ${o.slug} (${neden})`);
console.log(silinen.length ? `${silinen.length} ilan ve ${silinecekFoto.size} fotoğraf dosyası temizlendi.` : 'Silinecek ilan yok.');
