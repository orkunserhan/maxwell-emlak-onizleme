/**
 * Maxwell Emlak fotoğraf sunucusu (Cloudflare Worker + R2)
 *
 *  GET/HEAD /medya/ilanlar/<dosya>   → fotoğrafı R2'den sunar (uzun süreli önbellek)
 *  PUT      /medya/ilanlar/<dosya>   → yönetim panelinden fotoğraf yükler
 *  DELETE   /medya/ilanlar/<dosya>   → yönetim panelinden fotoğraf siler
 *
 *  POST     /sayac/<ilan>/<tür>      → sitedeki ilan sayacı (görüntülenme, whatsapp, telefon, eposta, paylasim, video)
 *  GET      /sayac                   → panel için tüm sayaçlar (GitHub anahtarı ister)
 *
 * Yükleme/silme yetkisi: panelin zaten kullandığı GitHub anahtarı. Worker bu anahtarla
 * GitHub'a sorar; anahtarın depoya yazma izni varsa işlem yapılır. Ayrı bir şifre yok.
 */

const KEY_RE = /^medya\/ilanlar\/[A-Za-z0-9_-]+\.(webp|jpe?g|png)$/;
const MAX_BYTES = 10 * 1024 * 1024;
const ONAY_SURESI_MS = 10 * 60 * 1000;
const onayliAnahtarlar = new Map(); // anahtar özeti -> geçerlilik zamanı

const mimeOf = k => (/\.webp$/i.test(k) ? 'image/webp' : /\.png$/i.test(k) ? 'image/png' : 'image/jpeg');

function cors(req, env) {
  const origin = req.headers.get('Origin') || '';
  const izinli = String(env.IZINLI_KAYNAKLAR || '').split(',').map(s => s.trim()).filter(Boolean);
  const ok = izinli.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return ok
    ? {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, HEAD, PUT, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin'
      }
    : {};
}

async function sha256(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function yetkiliMi(req, env) {
  const m = (req.headers.get('Authorization') || '').match(/^Bearer\s+(.+)$/i);
  if (!m) return false;
  const ozet = await sha256(m[1]);
  const t = onayliAnahtarlar.get(ozet);
  if (t && t > Date.now()) return true;
  const r = await fetch(`https://api.github.com/repos/${env.REPO}`, {
    headers: { Authorization: `Bearer ${m[1]}`, Accept: 'application/vnd.github+json', 'User-Agent': 'maxwell-foto-worker' }
  });
  if (!r.ok) return false;
  const j = await r.json();
  const ok = !!(j.permissions && (j.permissions.push || j.permissions.admin));
  if (ok) onayliAnahtarlar.set(ozet, Date.now() + ONAY_SURESI_MS);
  return ok;
}

/* ==================== İlan sayacı ====================
 * Kişisel veri tutulmaz: yalnızca ilan + tür + gün bazında toplam sayılar. Tek bir Durable Object
 * (SQLite) içinde artırılır; aynı anda gelen istekler sırayla işlendiği için sayılar kaybolmaz. */
const SAYAC_TURLER = new Set(['goruntulenme', 'whatsapp', 'telefon', 'eposta', 'paylasim', 'video']);
const SLUG_RE = /^[a-z0-9-]{3,160}$/;
const BOT_RE = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|headless|lighthouse|pagespeed/i;
const gunOf = (d = new Date()) => new Date(d.getTime() + 3 * 3600e3).toISOString().slice(0, 10); // Türkiye günü

export class Sayac {
  constructor(state) { this.s = state.storage; }
  async fetch(req) {
    if (req.method === 'POST') {
      const { slug, tur } = await req.json();
      const k1 = `t|${slug}|${tur}`, k2 = `g|${gunOf()}|${slug}|${tur}`;
      const [a, b] = await Promise.all([this.s.get(k1), this.s.get(k2)]);
      await this.s.put({ [k1]: (a || 0) + 1, [k2]: (b || 0) + 1 });
      return new Response('ok');
    }
    const out = {};
    const yaz = (slug, tur, alan, v) => { ((out[slug] ??= {})[tur] ??= { toplam: 0, son7: 0, son30: 0 })[alan] += v; };
    for (const [k, v] of await this.s.list({ prefix: 't|' })) { const [, slug, tur] = k.split('|'); yaz(slug, tur, 'toplam', v); }
    const s30 = gunOf(new Date(Date.now() - 29 * 864e5)), s7 = gunOf(new Date(Date.now() - 6 * 864e5)), eski = [];
    for (const [k, v] of await this.s.list({ prefix: 'g|' })) {
      const [, gun, slug, tur] = k.split('|');
      if (gun < s30) { if (gun < gunOf(new Date(Date.now() - 120 * 864e5))) eski.push(k); continue; }
      yaz(slug, tur, 'son30', v);
      if (gun >= s7) yaz(slug, tur, 'son7', v);
    }
    if (eski.length) await this.s.delete(eski.slice(0, 128));
    return Response.json({ guncel: new Date().toISOString(), ilanlar: out });
  }
}

async function sayacIstegi(req, env, url, ch) {
  const stub = env.SAYAC.get(env.SAYAC.idFromName('maxwell'));
  if (req.method === 'GET' && url.pathname === '/sayac') {
    if (!(await yetkiliMi(req, env))) return new Response('Yetkisiz', { status: 401, headers: ch });
    const r = await stub.fetch('https://sayac/');
    return new Response(r.body, { headers: { ...ch, 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }
  const m = url.pathname.match(/^\/sayac\/([^/]+)\/([^/]+)$/);
  if (req.method !== 'POST' || !m) return new Response('Bulunamadı', { status: 404, headers: ch });
  const slug = decodeURIComponent(m[1]), tur = m[2];
  const origin = req.headers.get('Origin') || '';
  const izinli = String(env.IZINLI_KAYNAKLAR || '').split(',').map(s => s.trim());
  if (!SLUG_RE.test(slug) || !SAYAC_TURLER.has(tur) || !izinli.includes(origin) || BOT_RE.test(req.headers.get('User-Agent') || '')) {
    return new Response(null, { status: 204, headers: ch });
  }
  await stub.fetch('https://sayac/', { method: 'POST', body: JSON.stringify({ slug, tur }) });
  return new Response(null, { status: 204, headers: ch });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const key = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
    const ch = cors(req, env);

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: ch });
    if (url.pathname === '/sayac' || url.pathname.startsWith('/sayac/')) return sayacIstegi(req, env, url, ch);
    if (url.pathname === '/' ) return new Response('Maxwell Emlak fotoğraf sunucusu', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    if (!KEY_RE.test(key)) return new Response('Bulunamadı', { status: 404, headers: ch });

    if (req.method === 'GET' || req.method === 'HEAD') {
      const cache = caches.default;
      const cacheKey = new Request(url.toString(), { method: 'GET' });
      let res = await cache.match(cacheKey);
      if (!res) {
        const obj = await env.FOTO.get(key);
        if (!obj) return new Response('Bulunamadı', { status: 404, headers: ch });
        const h = new Headers();
        obj.writeHttpMetadata(h);
        h.set('Content-Type', h.get('Content-Type') || mimeOf(key));
        h.set('Cache-Control', 'public, max-age=31536000, immutable');
        h.set('ETag', obj.httpEtag);
        h.set('Access-Control-Allow-Origin', '*');
        res = new Response(obj.body, { headers: h });
        ctx.waitUntil(cache.put(cacheKey, res.clone()));
      }
      return req.method === 'HEAD' ? new Response(null, { headers: res.headers }) : res;
    }

    if (req.method === 'PUT' || req.method === 'DELETE') {
      if (!(await yetkiliMi(req, env))) return new Response('Yetkisiz', { status: 401, headers: ch });
      if (req.method === 'DELETE') {
        await env.FOTO.delete(key);
        ctx.waitUntil(caches.default.delete(new Request(url.toString(), { method: 'GET' })));
        return new Response(null, { status: 204, headers: ch });
      }
      const len = Number(req.headers.get('Content-Length') || 0);
      if (len > MAX_BYTES) return new Response('Dosya çok büyük', { status: 413, headers: ch });
      const body = await req.arrayBuffer();
      if (!body.byteLength || body.byteLength > MAX_BYTES) return new Response('Geçersiz dosya', { status: 400, headers: ch });
      await env.FOTO.put(key, body, {
        httpMetadata: { contentType: mimeOf(key), cacheControl: 'public, max-age=31536000, immutable' }
      });
      return new Response(null, { status: 201, headers: ch });
    }

    return new Response('Desteklenmeyen istek', { status: 405, headers: ch });
  }
};
