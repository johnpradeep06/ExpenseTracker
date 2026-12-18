// Tests of the monthly achievement rules (public/achievements.js). Run: node test/achievements.test.js
'use strict';
const assert = require('assert');
const A = require('../public/achievements');
let pass = 0;
const eq = (a, b, l) => { assert.deepStrictEqual(a, b, l + ' (got ' + JSON.stringify(a) + ')'); pass++; console.log('  ok', l); };
const ok = (c, l) => { assert.ok(c, l); pass++; console.log('  ok', l); };
const day = (n) => '2026-12-' + (n < 10 ? '0' : '') + n;
const row = (n, amount, extra) => Object.assign({ day: day(n), amount, merchant: 'Shop', category: 'Other', kind: '', leak: 'unk' }, extra || {});
const base = (rows, extra) => Object.assign({ startDay: '2026-12-01', endDay: '2026-12-31', today: '2026-12-18', inProgress: true, total: rows.reduce((s, r) => s + r.amount, 0), prevTotal: 0, categories: [], rows }, extra || {});
const get = (s, id) => s.badges.find((b) => b.id === id);

// 18 days in: spent $30 on days 1-12, $80 on day 13 (over a $50 limit), $20 on days 14-18; nothing on days 4 and 9
let rows = [];
for (let n = 1; n <= 18; n++) { if (n === 4 || n === 9) continue; rows.push(row(n, n === 13 ? 80 : n > 13 ? 20 : 30)); }
let s = A.score(base(rows), 50);
eq([s.month, s.year, s.dayNo, s.days, s.final], ['December', 2026, 18, 31, false], 'December, day 18 of 31, still going');
eq(get(s, 'under').value, 17, '17 of 18 days at or under the $50 limit (day 13 was over)');
eq(get(s, 'under').tier, 'silver', 'which is silver (15+), gold needs 22');
eq(get(s, 'under').next, { name: 'gold', to: 22 }, 'and the next medal is gold at 22 days');
eq(get(s, 'streak').value, 12, 'the longest run is days 1 to 12');
eq(get(s, 'streak').tier, 'silver', '12 days is silver (7+), gold needs 14');
eq(get(s, 'nospend').value, 2, 'two whole days with no purchases (today does not count yet)');
eq(get(s, 'nospend').tier, 'bronze', 'which is bronze');
eq(get(s, 'less').tier, 'lock', 'nothing last month: "spent less" is locked');
ok(/last month/.test(get(s, 'less').locked), 'and says why');

// no limit set
s = A.score(base(rows), 0);
eq([get(s, 'under').tier, get(s, 'streak').tier], ['lock', 'lock'], 'no daily limit: the limit badges are locked');
ok(/limit/.test(get(s, 'under').locked), 'and ask for a limit');

// spent less than last month
s = A.score(base(rows, { prevTotal: 600, total: 480 }), 50);
eq([get(s, 'less').value, get(s, 'less').tier], [20, 'gold'], '$480 against $600 on the same days is 20% less: gold');
s = A.score(base(rows, { prevTotal: 400, total: 480 }), 50);
eq([get(s, 'less').value, get(s, 'less').tier], [-20, 'none'], 'spending more than last month earns nothing (and shows -20)');

// leaks: lower is better
const leaky = [];
for (let n = 1; n <= 10; n++) leaky.push(row(n, 10, { leak: n <= 2 ? 'fun' : 'need' }));
s = A.score(base(leaky), 50);
eq([get(s, 'leaks').value, get(s, 'leaks').tier], [20, 'gold'], '20% marked unnecessary is gold (lower is better)');
s = A.score(base(leaky.slice(0, 5)), 50);
eq(get(s, 'leaks').tier, 'lock', 'fewer than 8 purchases: too early to judge leaks');

// delivery against last month
s = A.score(base(rows, { categories: [{ category: 'Food Delivery', amount: 30, prevAmount: 100 }] }), 50);
eq([get(s, 'delivery').value, get(s, 'delivery').tier], [70, 'gold'], '$30 of delivery against $100 last month is 70% less: gold');
s = A.score(base(rows, { categories: [{ category: 'Food Delivery', amount: 130, prevAmount: 100 }] }), 50);
eq([get(s, 'delivery').value, get(s, 'delivery').tier], [0, 'none'], 'more delivery than last month earns nothing');

// sorter counts your own marks
const marked = rows.map((r, i) => Object.assign({}, r, { kind: i < 12 ? 'need' : '' }));
eq(get(A.score(base(marked), 50), 'sorter').value, 12, 'twelve purchases you marked yourself');

// a finished month is final and counts every day
s = A.score(base(rows, { inProgress: false, today: '2027-01-05' }), 50);
eq([s.final, s.dayNo], [true, 31], 'a past month is final and counts all 31 days');
eq(get(s, 'nospend').value, 2 + 13, 'its no-spend days include the 13 days after the 18th');

// counts and progress
s = A.score(base(rows, { prevTotal: 600, total: 480 }), 50);
eq(s.counts.gold + s.counts.silver + s.counts.bronze + s.counts.todo, A.DEFS.length, 'every badge is counted once');
ok(A.progress(get(s, 'under')) > 0.7 && A.progress(get(s, 'under')) < 0.8, 'the under-limit bar is 17/22 of the way to gold');
eq(A.score({}, 50), null, 'no month: nothing to score');
console.log('\nALL PASSED: ' + pass);
