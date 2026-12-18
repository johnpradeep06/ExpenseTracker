/* Monthly achievements: the badge rules. Pure maths on one month's summary (what GET /api/summary?range=month&rows=1
   returns), no network and no screen, so a test can check every rule. The home-screen widget (achieve.js) only draws them.

   Each badge has three medals (bronze, silver, gold). A badge can also be "locked" when the app cannot judge it yet
   (no daily limit set, nothing to compare with, too few purchases); it then says why instead of showing a medal.
   While a month is in progress the numbers update live; a finished month is final. */
(function () {
  const DAY = 86400000;
  const parse = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null; };
  const p2 = (n) => (n < 10 ? '0' : '') + n;
  const fmt = (ms) => { const d = new Date(ms); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()); };
  const r2 = (n) => Math.round(n * 100) / 100;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  // id, name, icon, what it counts, unit, [bronze, silver, gold], lower is better
  const DEFS = [
    ['under', 'Under the limit', '🎯', 'Days at or under your daily limit', 'days', [10, 15, 22], false],
    ['streak', 'Streak keeper', '🔥', 'Longest run of days under the limit this month', 'days', [3, 7, 14], false],
    ['less', 'Spent less', '📉', 'Less than last month, on the same days', '% less', [5, 10, 20], false],
    ['leaks', 'Fewer leaks', '🚰', 'Share of spending you marked unnecessary', '%', [35, 28, 20], true],
    ['nospend', 'No-spend days', '🧘', 'Whole days with no purchases at all', 'days', [2, 4, 6], false],
    ['delivery', 'Home cook', '🍳', 'Less on food delivery than last month', '% less', [10, 25, 50], false],
    ['sorter', 'Sorter', '🏷️', 'Purchases you marked necessary or unnecessary', 'marked', [20, 50, 100], false]
  ];
  const TIERS = ['bronze', 'silver', 'gold'];

  const tierOf = (v, t, low) => {
    const ok = (x) => (low ? v <= x : v >= x);
    let got = 'none';
    t.forEach((x, i) => { if (ok(x)) got = TIERS[i]; });
    const i = t.findIndex((x) => !ok(x));
    return { tier: got, next: i < 0 ? null : { name: TIERS[i], to: t[i] } };
  };

  // r: a month summary. limit: the daily limit in dollars (0 = not set).
  const score = (r, limit) => {
    const lim = Number(limit) || 0;
    const start = parse(r && r.startDay);
    const end = parse(r && r.endDay);
    if (start === null || end === null) return null;
    const inProgress = !!r.inProgress;
    const today = parse(r.today);
    const last = inProgress && today !== null ? Math.min(today, end) : end;
    const byDay = {};
    (r.rows || []).forEach((x) => { if (x.day) byDay[x.day] = r2((byDay[x.day] || 0) + (Number(x.amount) || 0)); });
    const days = [];
    for (let t = start; t <= last; t += DAY) days.push(fmt(t));
    const spent = (d) => byDay[d] || 0;
    const finished = inProgress ? days.filter((d) => d !== r.today) : days;

    const vals = {};
    const lock = {};
    if (lim > 0) {
      vals.under = days.filter((d) => spent(d) <= lim).length;
      let run = 0, best = 0;
      days.forEach((d) => { if (spent(d) <= lim) { run++; best = Math.max(best, run); } else run = 0; });
      vals.streak = best;
    } else { lock.under = lock.streak = 'Set a daily limit to earn this'; }

    const prev = Number(r.prevTotal) || 0;
    if (prev > 0 && days.length >= 3) vals.less = Math.round(((prev - (Number(r.total) || 0)) / prev) * 100);
    else lock.less = prev > 0 ? 'Counts from the 3rd of the month' : 'Needs last month to compare';

    const rows = r.rows || [];
    let need = 0, fun = 0, unk = 0;
    rows.forEach((x) => { const a = Number(x.amount) || 0; if (a <= 0) return; if (x.leak === 'need') need += a; else if (x.leak === 'fun') fun += a; else if (x.leak === 'unk') unk += a; });
    const judged = rows.filter((x) => x.leak === 'need' || x.leak === 'fun' || x.leak === 'unk').length;
    if (judged >= 8 && need + fun + unk > 0) vals.leaks = Math.round((fun / (need + fun + unk)) * 100);
    else lock.leaks = 'Needs 8 purchases this month';

    vals.nospend = finished.filter((d) => !(d in byDay)).length;

    const del = (r.categories || []).find((c) => c.category === 'Food Delivery');
    const delNow = del ? Number(del.amount) || 0 : 0;
    const delPrev = del ? Number(del.prevAmount) || 0 : 0;
    if (delPrev > 0) vals.delivery = Math.max(0, Math.round(((delPrev - delNow) / delPrev) * 100));
    else lock.delivery = 'Needs delivery last month to compare';

    vals.sorter = rows.filter((x) => x.kind === 'need' || x.kind === 'fun').length;

    const badges = DEFS.map(([id, name, icon, desc, unit, tiers, low]) => {
      if (lock[id]) return { id, name, icon, desc, unit, tiers, low, value: null, tier: 'lock', next: null, locked: lock[id] };
      const v = vals[id];
      const t = tierOf(v, tiers, low);
      return { id, name, icon, desc, unit, tiers, low, value: v, tier: t.tier, next: t.next, locked: '' };
    });
    const counts = { gold: 0, silver: 0, bronze: 0, todo: 0 };
    badges.forEach((b) => { if (b.tier === 'gold' || b.tier === 'silver' || b.tier === 'bronze') counts[b.tier]++; else counts.todo++; });
    const sd = new Date(start);
    const totalDays = Math.round((end - start) / DAY) + 1;
    return {
      key: fmt(start).slice(0, 7), month: MONTHS[sd.getUTCMonth()], year: sd.getUTCFullYear(),
      final: !inProgress, dayNo: days.length, days: totalDays, badges, counts
    };
  };

  // A badge's progress towards gold, 0..1, for the bar.
  const progress = (b) => {
    if (b.value === null) return 0;
    const gold = b.tiers[2];
    if (b.low) { const from = b.tiers[0] + 15; return Math.max(0, Math.min(1, (from - b.value) / (from - gold))); }
    return Math.max(0, Math.min(1, b.value / gold));
  };
  const RANK = { none: 0, lock: 0, bronze: 1, silver: 2, gold: 3 };

  const api = { score, progress, RANK, DEFS, TIERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.spendAchieve = api;
})();
