// يسحب ما أضفته في MyAnimeList ولم يدخل قائمة الموقع بعد، فيكتبه في data/anime/list.json كما تكتبه «أضف أنمي» في الموقع
// (بترتيب الأسماء، والنوع والحلقات و+18 من MyAnimeList)، ومعه at: وقت إضافته هناك تقريباً، لترتيب «آخر ما أضفته».
// يقرأ قائمتك العامة بالواجهة الرسمية (MAL_CLIENT_ID)، ولا يحذف شيئاً: ما تحذفه من MyAnimeList يبقى في قائمة الموقع.
// يكتب في GITHUB_OUTPUT: added (العدد) وmsg (عنوان الإيداع)
import fs from 'node:fs';
const ID = process.env.MAL_CLIENT_ID, USER = process.env.MAL_USER, OUT = process.env.GITHUB_OUTPUT;
if (!ID || !/^[\w-]{2,30}$/.test(USER || '')) { console.log('MAL_CLIENT_ID أو MAL_USER غير موجود: لا سحب'); process.exit(0); }
const FILE = new URL('../data/anime/list.json', import.meta.url);
const list = JSON.parse(fs.readFileSync(FILE, 'utf8')), have = new Set(list.map(x => +x.mal));
const MTYPE = { tv: 'TV', movie: 'Movie', ova: 'OVA', ona: 'ONA', special: 'Special', tv_special: 'TV Special', music: 'Music', pv: 'PV', cm: 'CM' };
const clean = s => String(s).replace(/[\p{C}<>"`\\]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 160), up = s => String(s).toUpperCase();
const got = []; let next = `https://api.myanimelist.net/v2/users/${USER}/animelist?fields=list_status,num_episodes,media_type,nsfw&limit=1000&nsfw=true`;
for (let i = 0; next && i < 20; i++) { const r = await fetch(next, { headers: { 'X-MAL-CLIENT-ID': ID }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) { console.log(`MyAnimeList ردّ ${r.status}: لا سحب هذه المرة`); process.exit(0); }
  const j = await r.json(); got.push(...(j.data || [])); next = j.paging?.next || null; }
if (!got.length) { console.log('قائمتك في MyAnimeList رجعت فارغة: لا شيء'); process.exit(0); }
const added = [];
for (const { node: n, list_status: s } of got) { if (!Number.isInteger(n?.id) || n.id <= 0 || have.has(n.id)) continue; have.add(n.id);
  const t = Date.parse(s?.updated_at || ''), e = { mal: n.id, title: clean(n.title || n.id), type: MTYPE[n.media_type] || 'TV', eps: Number.isInteger(n.num_episodes) ? n.num_episodes : 0,
    ...(n.nsfw === 'black' ? { ad: 1 } : {}), ...(t ? { at: Math.floor(t / 1000) } : {}) };
  const i = list.findIndex(x => up(x.title) > up(e.title)); list.splice(i < 0 ? list.length : i, 0, e); added.push(e); }
if (!added.length) { console.log(`لا جديد (${got.length} في MyAnimeList)`); process.exit(0); }
fs.writeFileSync(FILE, '[\n' + list.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');
const one = added[0], msg = added.length === 1 ? (one.ad ? `anime: add +18 (#${one.mal}) from MyAnimeList` : `anime: add ${one.title} (#${one.mal}) from MyAnimeList`) : `anime: import ${added.length} from MyAnimeList`;
console.log(msg); if (OUT) fs.appendFileSync(OUT, `added=${added.length}\nmsg=${msg.replace(/[\r\n]/g, ' ')}\n`);
