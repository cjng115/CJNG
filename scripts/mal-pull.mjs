// يسحب ما أضفته في MyAnimeList ولم يدخل قائمة الموقع بعد، فيكتبه في data/anime/list.json كما تكتبه «أضف أنمي» في الموقع
// (بترتيب الأسماء، والنوع والحلقات و+18 من MyAnimeList)، ومعه at: وقت إضافته هناك تقريباً، لترتيب «آخر ما أضفته».
// يقرأ قائمتك من خادم «حساباتي» (MAL_SERVER) برمز الدخول الذي حفظه الربط، فيصل إليها ولو كانت خاصة، ويعرّف نفسه له برمز OIDC من GitHub Actions
// (بلا سرّ). وإن لم يتيسر فبالواجهة الرسمية العامة (MAL_CLIENT_ID، للقائمة العامة وحدها). ولا يحذف شيئاً: ما تحذفه من MyAnimeList يبقى في قائمة الموقع.
// يكتب في GITHUB_OUTPUT: added (العدد) وmsg (عنوان الإيداع)
import fs from 'node:fs';
const ID = process.env.MAL_CLIENT_ID, USER = process.env.MAL_USER, SERVER = (process.env.MAL_SERVER || '').replace(/\/+$/, ''), OUT = process.env.GITHUB_OUTPUT;
const FILE = new URL('../data/anime/list.json', import.meta.url);
const list = JSON.parse(fs.readFileSync(FILE, 'utf8')), have = new Set(list.map(x => +x.mal));
const MTYPE = { tv: 'TV', movie: 'Movie', ova: 'OVA', ona: 'ONA', special: 'Special', tv_special: 'TV Special', music: 'Music', pv: 'PV', cm: 'CM' };
const clean = s => String(s).replace(/[\p{C}<>"`\\]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 160), up = s => String(s).toUpperCase();
// كل عمل: { id, title, ty, n, ad, u, s, p, r } (s حالته في قائمتك هناك، p حلقاته، r تقييمك)
// my في list.json: حالتك في MyAnimeList ساعة دخل العمل القائمة، يبدأ بها سجلّ الأجهزة التي لا تزامن MyAnimeList بنفسها (بلا رمز GitHub)
const myOf = x => x.s ? { s: x.s, ...(x.p ? { p: x.p } : {}), ...(x.r ? { r: x.r } : {}) } : null;
async function viaServer() { const U = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, T = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN; if (!/^https:\/\//.test(SERVER) || !U || !T) return null;
  const o = await fetch(`${U}&audience=cjng-mal-pull`, { headers: { authorization: `bearer ${T}` } }).catch(() => null); if (!o?.ok) { console.log(`رمز OIDC: ${o?.status || 'تعذّر'}`); return null; }
  const { value } = await o.json(), r = await fetch(SERVER + '/api/mal', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + value }, body: JSON.stringify({ action: 'list' }), signal: AbortSignal.timeout(60000) }).catch(() => null);
  if (!r?.ok) { console.log(`خادم «حساباتي» ردّ ${r?.status || 'بلا رد'}: ${r ? (await r.text()).slice(0, 200) : ''}`); return null; }
  return ((await r.json()).items || []).map(x => ({ id: x.id, title: x.t, ty: x.ty, n: x.n, ad: x.ad, u: x.u, ra: x.ra, s: x.s, p: x.p, r: x.r })); }
async function viaPublic() { if (!ID || !/^[\w-]{2,30}$/.test(USER || '')) return null; const out = [];
  let next = `https://api.myanimelist.net/v2/users/${USER}/animelist?fields=list_status,num_episodes,media_type,nsfw&limit=1000&nsfw=true`;
  for (let i = 0; next && i < 20; i++) { const r = await fetch(next, { headers: { 'X-MAL-CLIENT-ID': ID }, signal: AbortSignal.timeout(30000) }).catch(() => null);
    if (!r?.ok) { console.log(`الواجهة العامة ردّت ${r?.status || 'بلا رد'}${r?.status === 403 ? ' (قائمتك ليست عامة)' : ''}`); return null; }
    const j = await r.json(); for (const { node: n, list_status: s } of j.data || []) out.push({ id: n?.id, title: n?.title, ty: n?.media_type, n: n?.num_episodes, ad: n?.nsfw === 'black' ? 1 : 0, u: s?.updated_at, s: s?.status, p: s?.num_episodes_watched, r: s?.score }); next = j.paging?.next || null; }
  return out; }
const got = (await viaServer()) || (await viaPublic());
if (!got) { console.log('تعذّر الوصول إلى قائمتك في MyAnimeList هذه المرة: لا شيء'); process.exit(0); }
if (!got.length) { console.log('قائمتك في MyAnimeList رجعت فارغة: لا شيء'); process.exit(0); }
// أُعيد إلى قائمتك بعد حذفه (ra من المراقب أحدث من تاريخ إضافته في الموقع): يأخذ at جديداً، فيعود «آخر ما أضفته» كأنه يُضاف أول مرة
const CAT = new URL('../site/anime/data/catalog.json', import.meta.url); let catAt = new Map(); try { catAt = new Map(JSON.parse(fs.readFileSync(CAT, 'utf8')).anime.map(a => [a.id, a.at || 0])); } catch {}
const readded = []; const byMal = new Map(list.map(x => [+x.mal, x]));
for (const x of got) { const e = byMal.get(x.id); if (!e || !Number.isInteger(x.ra)) continue;
  if (x.ra > Math.max(e.at || 0, catAt.get(x.id) || 0) + 60) { e.at = x.ra; const my = myOf(x); if (my) e.my = my; else delete e.my; readded.push(e); } }
const added = [];
for (const x of got) { if (!Number.isInteger(x.id) || x.id <= 0 || have.has(x.id)) continue; have.add(x.id);
  const t = x.ra ? x.ra * 1000 : Date.parse(x.u || ''), e = { mal: x.id, title: clean(x.title || x.id), type: MTYPE[x.ty] || 'TV', eps: Number.isInteger(x.n) ? x.n : 0,
    ...(x.ad ? { ad: 1 } : {}), ...(t ? { at: Math.floor(t / 1000) } : {}), ...(myOf(x) ? { my: myOf(x) } : {}) };
  const i = list.findIndex(x => up(x.title) > up(e.title)); list.splice(i < 0 ? list.length : i, 0, e); added.push(e); }
if (!added.length && !readded.length) { console.log(`لا جديد (${got.length} في MyAnimeList)`); process.exit(0); }
fs.writeFileSync(FILE, '[\n' + list.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');
const one = added[0], msg = (added.length === 1 ? (one.ad ? `anime: add +18 (#${one.mal}) from MyAnimeList` : `anime: add ${one.title} (#${one.mal}) from MyAnimeList`) : added.length ? `anime: import ${added.length} from MyAnimeList` : 'anime:')
  + (readded.length ? `${added.length ? ',' : ''} re-added ${readded.length} on MyAnimeList` : '');
console.log(msg); if (OUT) fs.appendFileSync(OUT, `added=${added.length + readded.length}\nmsg=${msg.replace(/[\r\n]/g, ' ')}\n`);
