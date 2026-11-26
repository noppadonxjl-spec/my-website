// ต้องใช้ Node.js 20.6 ขึ้นไป (ไม่ต้องติดตั้ง package เพิ่ม)
// รัน: node --env-file=.env server.js
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const {
  CLIENT_ID, CLIENT_SECRET, BOT_TOKEN, GUILD_ID,
  BASE_URL = 'http://localhost:3000', PORT = 3000,
} = process.env;
for (const k of ['CLIENT_ID', 'CLIENT_SECRET', 'BOT_TOKEN', 'GUILD_ID']) {
  if (!process.env[k]) { console.error(`ยังไม่ได้ตั้งค่า ${k} ในไฟล์ .env`); process.exit(1); }
}

const API = 'https://discord.com/api/v10';
const REDIRECT_URI = `${BASE_URL}/callback`;
const SECURE = BASE_URL.startsWith('https://') ? '; Secure' : '';
const MAX_AGE = 3600;
// เก็บ session ในหน่วยความจำ (รีสตาร์ทแล้วต้อง login ใหม่)
const sessions = new Map();

const cookie = (name, value, age) =>
  `${name}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${age}${SECURE}`;
const readCookie = (req, name) =>
  (req.headers.cookie || '').split('; ').find(c => c.startsWith(name + '='))?.slice(name.length + 1);

function getSession(req) {
  const s = sessions.get(readCookie(req, 'sid'));
  return s && s.expires > Date.now() ? s : null;
}
function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
function redirect(res, location, cookies = []) {
  res.writeHead(302, { Location: location, 'Set-Cookie': cookies });
  res.end();
}
const bot = (url, options = {}) => fetch(API + url, {
  ...options,
  headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json', ...options.headers },
});

async function readBody(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 2000) throw new Error('body too large');
  }
  return JSON.parse(body);
}

async function handle(req, res) {
  const url = new URL(req.url, BASE_URL);

  if (url.pathname === '/login') {
    const state = crypto.randomBytes(16).toString('hex');
    const q = new URLSearchParams({
      client_id: CLIENT_ID, redirect_uri: REDIRECT_URI,
      response_type: 'code', scope: 'identify', state,
    });
    return redirect(res, `https://discord.com/oauth2/authorize?${q}`, [cookie('state', state, 600)]);
  }

  if (url.pathname === '/callback') {
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    if (!code || !state || state !== readCookie(req, 'state')) return redirect(res, '/?error=login');

    const tokenRes = await fetch(`${API}/oauth2/token`, {
      method: 'POST',
      body: new URLSearchParams({
        client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
        grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI,
      }),
    });
    if (!tokenRes.ok) return redirect(res, '/?error=login');
    const { access_token } = await tokenRes.json();

    const userRes = await fetch(`${API}/users/@me`, { headers: { Authorization: `Bearer ${access_token}` } });
    if (!userRes.ok) return redirect(res, '/?error=login');
    const user = await userRes.json();

    // ต้องอยู่ในเซิร์ฟเวอร์ก่อน
    const memberRes = await bot(`/guilds/${GUILD_ID}/members/${user.id}`);
    if (memberRes.status === 404) return redirect(res, '/?error=notmember');
    if (!memberRes.ok) return redirect(res, '/?error=bot');
    const member = await memberRes.json();

    for (const [k, s] of sessions) if (s.expires <= Date.now()) sessions.delete(k);
    const sid = crypto.randomBytes(32).toString('hex');
    sessions.set(sid, {
      id: user.id,
      username: user.username,
      nick: member.nick || null,
      avatar: user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=256` : null,
      expires: Date.now() + MAX_AGE * 1000,
    });
    return redirect(res, '/', [cookie('sid', sid, MAX_AGE), cookie('state', '', 0)]);
  }

  if (url.pathname === '/api/me') {
    const s = getSession(req);
    if (!s) return json(res, 401, { error: 'ยังไม่ได้เข้าสู่ระบบ' });
    const { id, username, nick, avatar } = s;
    return json(res, 200, { id, username, nick, avatar });
  }

  if (url.pathname === '/api/profile' && req.method === 'POST') {
    const s = getSession(req);
    if (!s) return json(res, 401, { error: 'กรุณาเข้าสู่ระบบใหม่' });
    // กันเว็บอื่นยิงคำขอแทนผู้ใช้
    if (req.headers.origin !== new URL(BASE_URL).origin) return json(res, 403, { error: 'ที่มาของคำขอไม่ถูกต้อง' });

    let name;
    try { name = String((await readBody(req)).name || '').trim().replace(/\s+/g, ' '); }
    catch { return json(res, 400, { error: 'ข้อมูลไม่ถูกต้อง' }); }
    // Discord จำกัดชื่อเล่น 32 ตัวอักษร
    if (name.length < 2 || name.length > 32 || /[\p{Cc}@#`]|:\/\//u.test(name)) {
      return json(res, 400, { error: 'ชื่อต้องยาว 2-32 ตัว และห้ามมี @ # ` หรือลิงก์' });
    }

    const r = await bot(`/guilds/${GUILD_ID}/members/${s.id}`, {
      method: 'PATCH', body: JSON.stringify({ nick: name }),
    });
    if (r.status === 403) return json(res, 403, { error: 'บอทไม่มีสิทธิ์เปลี่ยนชื่อคุณ (ตรวจยศของบอท / เจ้าของเซิร์ฟเปลี่ยนไม่ได้)' });
    if (r.status === 429) return json(res, 429, { error: 'ทำรายการถี่เกินไป รอสักครู่แล้วลองใหม่' });
    if (!r.ok) { console.error(r.status, await r.text()); return json(res, 502, { error: 'เปลี่ยนชื่อไม่สำเร็จ' }); }
    s.nick = name;
    return json(res, 200, { nick: name });
  }

  // ไฟล์หน้าเว็บ (อนุญาตเฉพาะรายชื่อนี้)
  const files = {
    '/': ['index.html', 'text/html; charset=utf-8'],
    '/bg.jpg': ['bg.jpg', 'image/jpeg'],
    '/logo.png': ['logo.png', 'image/png'],
    '/qr.png': ['qr.png', 'image/png'],
  };
  const f = Object.hasOwn(files, url.pathname) && files[url.pathname];
  const full = f && path.join(__dirname, 'public', f[0]);
  if (full && fs.existsSync(full)) {
    res.writeHead(200, { 'Content-Type': f[1] });
    return res.end(fs.readFileSync(full));
  }
  res.writeHead(404); res.end('Not found');
}

http.createServer((req, res) => handle(req, res).catch(err => {
  console.error(err);
  if (!res.headersSent) json(res, 500, { error: 'เซิร์ฟเวอร์ผิดพลาด' });
})).listen(PORT, () => console.log(`เปิดเว็บที่ ${BASE_URL}`));
