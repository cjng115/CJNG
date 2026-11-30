// مراقب قائمتك في MyAnimeList (دالة مجدولة على Netlify، كل دقيقتين): يحفظ أرقام أعمال قائمتك في Netlify Blobs (seen)، فإن ظهر عمل لم يكن فيها
// في المرة السابقة (أضفته، أو حذفته ثم أعدته) سجّل وقت ظهوره (ra، من updated_at عند MyAnimeList). تقرؤه مهمة السحب (scripts/mal-pull.mjs)
// عبر action: list، فيصير العمل المُعاد «آخر ما أضفته» في الموقع كأنك تضيفه أول مرة. أول تشغيل يحفظ القائمة فقط بلا تسجيل.
import { list, store } from './mal.mjs';

export default async () => {
  let items; try { items = await list(); } catch (e) { console.log('mal-watch:', e.message); return; }
  if (!items.length) return;                                           // قائمة فارغة (عطل أو ربط مفصول): لا يُمسح ما حُفظ
  const s = store(), prev = await s.get('seen', { type: 'json' }).catch(() => null), now = Math.floor(Date.now() / 1000), ra = {};
  for (const [k, v] of Object.entries(prev?.ra || {})) if (now - v < 90 * 86400) ra[k] = v;   // يُبقى تسعين يوماً، فلا يكبر بلا حد
  if (Array.isArray(prev?.ids)) { const had = new Set(prev.ids); let n = 0;
    for (const x of items) if (!had.has(x.id)) { const u = Date.parse(x.u || ''); ra[x.id] = Math.max(u ? Math.floor(u / 1000) : now, ra[x.id] || 0); n++; }
    if (n) console.log(`mal-watch: ${n} ظهر من جديد`); }
  await s.setJSON('seen', { ids: items.map(x => x.id), ra, t: now });
};
export const config = { schedule: '*/2 * * * *' };
