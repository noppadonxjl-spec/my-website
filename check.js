// รัน: node --env-file=.env check.js
const { BOT_TOKEN, GUILD_ID } = process.env;
async function get(url) {
  const r = await fetch('https://discord.com/api/v10' + url, { headers: { Authorization: `Bot ${BOT_TOKEN}` } });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status} ${await r.text()}`);
  return r.json();
}
(async () => {
  const me = await get('/users/@me');
  const guild = await get(`/guilds/${GUILD_ID}`);
  const bot = await get(`/guilds/${GUILD_ID}/members/${me.id}`);
  const owner = await get(`/guilds/${GUILD_ID}/members/${guild.owner_id}`);
  const mine = guild.roles.filter(r => r.id === GUILD_ID || bot.roles.includes(r.id));
  const perms = mine.reduce((p, r) => p | BigInt(r.permissions), 0n);
  const can = (perms & (8n | (1n << 27n))) !== 0n; // Administrator หรือ Manage Nicknames
  const top = Math.max(0, ...mine.map(r => r.position));
  console.log('Server        :', guild.name);
  console.log('Bot           :', me.username);
  console.log('Owner         :', owner.user.username, '(bot can NEVER rename this account)');
  console.log('Manage Nicks  :', can ? 'YES' : 'NO  <-- enable "Manage Nicknames" on the bot role');
  console.log('Bot top role  :', top);
  console.log('\nRoles (high -> low):');
  for (const r of [...guild.roles].sort((a, b) => b.position - a.position))
    console.log(`  ${r.position}  ${r.name}${bot.roles.includes(r.id) ? '   <-- bot' : ''}`);
  const name = process.argv[2];
  if (!name) return;
  const found = await get(`/guilds/${GUILD_ID}/members/search?query=${encodeURIComponent(name)}&limit=10`);
  const m = found.find(x => x.user.username === name);
  if (!m) return console.log(`\nUser ${name} not found`);
  const high = Math.max(0, ...guild.roles.filter(r => m.roles.includes(r.id)).map(r => r.position));
  console.log(`\nUser ${name}: top role ${high}`);
  if (m.user.id === guild.owner_id) console.log('RESULT: this user is the OWNER. Test with another account.');
  else if (!can) console.log('RESULT: bot is missing Manage Nicknames.');
  else if (high >= top) console.log('RESULT: move the bot role ABOVE this user\'s roles.');
  else console.log('RESULT: permissions look OK.');
})().catch(e => console.error('ERROR:', e.message));
