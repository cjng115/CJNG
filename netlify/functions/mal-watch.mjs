// مراقب قائمتك في MyAnimeList (دالة مجدولة على Netlify، كل دقيقتين): يحفظ أرقام أعمال قائمتك ووقت آخر تعديل لكل عمل في Netlify Blobs (seen)،
// ويسجّل وقت «الإضافة من جديد» (ra) لكل عمل يراه أُضيف أو أُعيد: عمل لم يكن في القائمة في المرة السابقة، أو عمل حذفته وأعدته بسرعة
// (بين مرتين) فعاد كأنه جديد: «أخطط لمشاهدته» بلا حلقات ولا تقييم ولا تواريخ، وتغيّر وقت تعديله. تقرؤه مهمة السحب (scripts/mal-pull.mjs)
// عبر action: list، فيصير العمل المُعاد «آخر ما أضفته» في الموقع كأنك تضيفه أول مرة. أول تشغيل يحفظ القائمة فقط بلا تسجيل.
import { list, store } from './mal.mjs';

export default async () => {
  let items; try { items = await list(); } catch (e) { console.log('mal-watch:', e.message); return; }
  if (!items.length) return;                                           // قائمة فارغة (عطل أو ربط مفصول): لا يُمسح ما حُفظ
  const s = store(), prev = await s.get('seen', { type: 'json' }).catch(() => null), now = Math.floor(Date.now() / 1000), ra = {};
  for (const [k, v] of Object.entries(prev?.ra || {})) if (now - v < 90 * 86400) ra[k] = v;   // يُبقى تسعين يوماً، فلا يكبر بلا حد
  const sec = x => { const u = Date.parse(x.u || ''); return u ? Math.floor(u / 1000) : 0; }, us = {};
  const fresh = x => x.s === 'plan_to_watch' && !x.p && !x.r && !x.b && !x.e;   // هيئة العمل حين يُضاف: بلا حلقات ولا تقييم ولا تواريخ
  if (Array.isArray(prev?.ids)) { const had = new Set(prev.ids), pu = prev.u || {}; let n = 0;
    for (const x of items) { const u = sec(x);
      if (!had.has(x.id) || (pu[x.id] && u > pu[x.id] && fresh(x))) { ra[x.id] = Math.max(u || now, ra[x.id] || 0); n++; } }
    if (n) console.log(`mal-watch: ${n} ظهر من جديد`); }
  for (const x of items) { const u = sec(x); if (u) us[x.id] = u; }
  await s.setJSON('seen', { ids: items.map(x => x.id), u: us, ra, t: now });
};
export const config = { schedule: '*/2 * * * *' };
