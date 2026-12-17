// مراقب قائمتك في MyAnimeList (دالة مجدولة على Netlify، كل دقيقتين): يحفظ أرقام أعمال قائمتك ووقت آخر تعديل لكل عمل في Netlify Blobs (seen)،
// ويسجّل وقت «الإضافة من جديد» (ra) لكل عمل يراه أُضيف أو أُعيد: عمل لم يكن في القائمة في المرة السابقة، أو عمل حذفته وأعدته بسرعة
// (بين مرتين) فعاد كأنه جديد: «أخطط لمشاهدته» بلا حلقات ولا تقييم ولا تواريخ، وتغيّر وقت تعديله. تقرؤه مهمة السحب (scripts/mal-pull.mjs)
// عبر action: list، فيصير العمل المُعاد «آخر ما أضفته» في الموقع كأنك تضيفه أول مرة. أول تشغيل يحفظ القائمة فقط بلا تسجيل.
import { list, store } from './mal.mjs';

// فإن ظهر جديد شغّل مهمة السحب في GitHub فوراً (workflow_dispatch) بدل انتظار جدولها، فـGitHub يؤخّر المهام المجدولة أحياناً أكثر من ساعة.
// يلزمه في Netlify المتغير GH_DISPATCH_TOKEN: رمز دقيق (fine-grained) لمستودعك وحده بصلاحية Actions: Read and write فقط. وبدونه يبقى الجدول وحده
const kick = async () => { const tok = (process.env.GH_DISPATCH_TOKEN || '').trim(), repo = (process.env.GH_REPO || 'cjng115/CJNG').trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$|\/+$/g, '');
  if (!tok) return 'no-token';
  try { const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/mal-pull.yml/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main' }),
      headers: { authorization: `Bearer ${tok}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'cjng-mal-watch', 'content-type': 'application/json' } });
    return r.status; } catch (e) { return 'error ' + e.message; } };

export default async () => {
  let items; try { items = await list(); } catch (e) { console.log('mal-watch:', e.message); return; }
  if (!items.length) return;                                           // قائمة فارغة (عطل أو ربط مفصول): لا يُمسح ما حُفظ
  const s = store(), prev = await s.get('seen', { type: 'json' }).catch(() => null), now = Math.floor(Date.now() / 1000), ra = {};
  for (const [k, v] of Object.entries(prev?.ra || {})) if (now - v < 90 * 86400) ra[k] = v;   // يُبقى تسعين يوماً، فلا يكبر بلا حد
  const sec = x => { const u = Date.parse(x.u || ''); return u ? Math.floor(u / 1000) : 0; }, us = {};
  const fresh = x => x.s === 'plan_to_watch' && !x.p && !x.r && !x.b && !x.e;   // هيئة العمل حين يُضاف: بلا حلقات ولا تقييم ولا تواريخ
  let due = prev?.due ? 1 : 0, kicked = prev?.kicked || 0;
  if (Array.isArray(prev?.ids)) { const had = new Set(prev.ids), pu = prev.u || {}; let n = 0;
    for (const x of items) { const u = sec(x);
      if (!had.has(x.id) || (pu[x.id] && u > pu[x.id] && fresh(x))) { ra[x.id] = Math.max(u || now, ra[x.id] || 0); n++; } }
    if (n) { console.log(`mal-watch: ${n} ظهر من جديد`); due = 1; } }
  for (const x of items) { const u = sec(x); if (u) us[x.id] = u; }
  const save = () => s.setJSON('seen', { ids: items.map(x => x.id), u: us, ra, t: now, due, kicked });
  await save();                                                        // يُحفظ ra أولاً، فتقرؤه مهمة السحب حين تبدأ
  if (due && now - kicked >= 100) { const st = await kick(); console.log('mal-watch: تشغيل السحب', st);
    if (st === 204) { due = 0; kicked = now; } else if (st === 'no-token') due = 0; await save(); }   // فشل آخر: يُعاد في الدورة التالية
};
export const config = { schedule: '*/2 * * * *' };
