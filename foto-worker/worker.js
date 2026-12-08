/**
 * Maxwell Emlak fotoğraf sunucusu (Cloudflare Worker + R2)
 *
 *  GET/HEAD /medya/ilanlar/<dosya>   → fotoğrafı R2'den sunar (uzun süreli önbellek)
 *  PUT      /medya/ilanlar/<dosya>   → yönetim panelinden fotoğraf yükler
 *  DELETE   /medya/ilanlar/<dosya>   → yönetim panelinden fotoğraf siler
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
        'Access-Control-Allow-Methods': 'GET, HEAD, PUT, DELETE, OPTIONS',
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

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const key = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
    const ch = cors(req, env);

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: ch });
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
