// Cloudflare Worker: pengirim notifikasi pengganti Cloud Functions.
// Secret wajib: SERVICE_ACCOUNT = isi file JSON service account Firebase.
const DB = 'https://datapenting888-94bc6-default-rtdb.asia-southeast1.firebasedatabase.app';
const API_KEY = 'AIzaSyB_FppKNjBtmP4aOd4v5JVERC-e2cjqt-s';
const CORS = { 'Access-Control-Allow-Origin': '*' };
let cache = { token: '', exp: 0 };

const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = (obj) => b64(new TextEncoder().encode(JSON.stringify(obj)));

async function accessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  if (cache.exp > now + 60) return cache.token;
  const unsigned = enc({ alg: 'RS256', typ: 'JWT' }) + '.' + enc({
    iss: sa.client_email, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
    scope: 'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email'
  });
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + b64(sig) })
  });
  const json = await res.json();
  if (!json.access_token) throw new Error('Service account ditolak');
  cache = { token: json.access_token, exp: now + json.expires_in };
  return cache.token;
}

export default {
  async fetch(request, env) {
    const reply = (status) => new Response(String(status), { status, headers: CORS });
    if (request.method !== 'POST') return reply(405);
    let body;
    try { body = await request.json(); } catch { return reply(400); }
    const { idToken, chatId, msgId } = body;
    const safe = (v) => typeof v === 'string' && /^[\w-]+$/.test(v);
    if (!safe(chatId) || !safe(msgId) || !idToken) return reply(400);

    // Pastikan pengirim benar-benar pengguna yang login.
    const who = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + API_KEY, {
      method: 'POST', body: JSON.stringify({ idToken })
    });
    const uid = (await who.json()).users?.[0]?.localId;
    if (!uid) return reply(401);

    const sa = JSON.parse(env.SERVICE_ACCOUNT);
    const auth = { Authorization: 'Bearer ' + await accessToken(sa) };
    const get = async (path) => (await fetch(`${DB}/${path}.json`, { headers: auth })).json();

    const msg = await get(`chats/${chatId}/messages/${msgId}`);
    if (!msg) return reply(404);
    if (msg.sender !== uid || Date.now() - msg.createdAt > 120000) return reply(403);

    const [type, name, members] = await Promise.all(['type', 'name', 'members'].map((k) => get(`chats/${chatId}/${k}`)));
    const text = msg.type === 'image' ? '📷 Foto' : msg.type === 'voice' ? '🎤 Pesan suara' : String(msg.text || 'Pesan baru').slice(0, 150);
    const title = type === 'group' ? `${msg.senderName} @ ${name}` : String(msg.senderName || 'Pesan baru');

    await Promise.all(Object.keys(members || {}).filter((id) => id !== uid).map(async (id) => {
      if (await get(`users/${id}/chatPrefs/${chatId}/muted`)) return;
      const tokens = Object.entries((await get(`fcmTokens/${id}`)) || {});
      await Promise.all(tokens.map(async ([device, token]) => {
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
          method: 'POST', headers: auth,
          body: JSON.stringify({ message: { token, data: { title, body: text, chatId }, webpush: { headers: { Urgency: 'high', TTL: '86400' } } } })
        });
        if (res.status === 404) await fetch(`${DB}/fcmTokens/${id}/${device}.json`, { method: 'DELETE', headers: auth });
      }));
    }));
    return reply(200);
  }
};
