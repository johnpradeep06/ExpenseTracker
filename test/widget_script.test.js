// Runs the Scriptable widget script (public/widget/my-spending-widget.js) against a stand-in for Scriptable's API, in
// every size and style, with good data, a refused code and no code. It cannot show the real look (only an iPhone can),
// but it catches crashes, wrong numbers and calls that would fail. Run: node test/widget_script.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'widget', 'my-spending-widget.js'), 'utf8');
let pass = 0;
const ok = (c, l) => { assert.ok(c, l); pass++; console.log('  ok', l); };

const DATA = { day: { total: 42.4, count: 2, title: 'Today' }, week: { total: 186.2, count: 9, title: 'Dec 14 – 20' }, month: { total: 1642.75, count: 61, title: 'December 2026' }, year: { total: 21890.1, count: 802, title: '2026' }, limit: 50, at: '2026-12-18T15:00:00Z' };

function run({ family, param, data, status = 200, code = 'sp_abcdefghijklmnopqrstuvwxyz', inApp = false, alertPick = -1 }) {
  const texts = [];
  const calls = { setWidget: 0, presented: 0, requests: [] };
  const node = () => {
    const n = { kids: [] };
    n.addText = (s) => { const t = { text: String(s), centerAlignText() {}, leftAlignText() {}, rightAlignText() {} }; texts.push(String(s)); n.kids.push(t); return t; };
    n.addStack = () => { const s = node(); n.kids.push(s); return s; };
    n.addSpacer = () => ({});
    n.addImage = () => ({});
    n.setPadding = () => {}; n.layoutVertically = () => {}; n.layoutHorizontally = () => {}; n.centerAlignContent = () => {}; n.topAlignContent = () => {};
    n.presentMedium = async () => { calls.presented++; }; n.presentSmall = n.presentMedium; n.presentLarge = n.presentMedium;
    return n;
  };
  class Color { constructor(hex) { assert.ok(/^#[0-9a-fA-F]{6}$/.test(hex), 'colour ' + hex); this.hex = hex; } static dynamic(a, b) { assert.ok(a instanceof Color && b instanceof Color); return a; } }
  const Font = new Proxy({}, { get: (t, k) => (size) => { assert.ok(typeof size === 'number' && size > 0, 'font ' + String(k)); return { k, size }; } });
  class Size { constructor(w, h) { this.w = w; this.h = h; } }
  class Request {
    constructor(url) { this.url = url; this.headers = {}; calls.requests.push(this); }
    async loadJSON() { this.response = { statusCode: status }; if (status >= 400) return { error: 'no' }; return JSON.parse(JSON.stringify(data)); }
  }
  const store = code ? { 'myspending.setupCode': code } : {};
  const ctx = {
    args: { widgetParameter: param || null }, config: { runsInApp: inApp, runningInWidget: !inApp, widgetFamily: family },
    Keychain: { contains: (k) => k in store, get: (k) => store[k], set: (k, v) => { store[k] = v; } },
    ListWidget: function () { return node(); }, Color, Font, Size, Request,
    Alert: class { constructor() { this.acts = []; } addAction(a) { this.acts.push(a); } addCancelAction() {} addSecureTextField() {} async present() { return alertPick; } textFieldValue() { return ''; } },
    Script: { setWidget: () => { calls.setWidget++; }, complete: () => {} }, console, Date, Math, JSON, Number, String, Object, Array, Promise, Error
  };
  return vm.runInNewContext('(async () => {' + SRC + '\n})()', ctx).then(() => ({ texts, calls, store }));
}

(async () => {
  for (const style of [null, 'clean', 'fresh', 'arcade', 'ARCADE ', 'nonsense']) {
    for (const family of ['small', 'medium', 'large']) {
      const r = await run({ family, param: style, data: DATA });
      const all = r.texts.join(' | ');
      ok(r.calls.setWidget === 1 && ['$42.40', '$186', '$1,643', '$21,890'].every((m) => all.includes(m)), `${style || 'default'} ${family}: today, week, month and year all show (${all.slice(0, 90)}...)`);
    }
  }
  const first = await run({ family: 'small', data: DATA });
  ok(first.calls.requests.length === 1 && first.calls.requests[0].url === 'https://my-spending-two.vercel.app/api/widget' && first.calls.requests[0].headers.Authorization === 'Bearer sp_abcdefghijklmnopqrstuvwxyz', 'it asks your own app, with the setup code from the Keychain');
  for (const family of ['accessoryRectangular', 'accessoryInline', 'accessoryCircular']) {
    const r = await run({ family, data: DATA });
    ok(r.calls.setWidget === 1 && r.texts.join(' ').includes('$42.40'), 'Lock Screen ' + family + ' shows today');
  }
  let r = await run({ family: 'medium', data: DATA, status: 401 });
  ok(r.calls.setWidget === 1 && r.texts.join(' ').includes('Setup code not accepted'), 'a refused code says so on the widget, without crashing');
  r = await run({ family: 'medium', data: DATA, code: null });
  ok(r.calls.setWidget === 1 && r.calls.requests.length === 0 && /enter your setup code/.test(r.texts.join(' ')), 'no code yet: no request, and the widget says how to set it up');
  r = await run({ family: 'medium', data: DATA, status: 500 });
  ok(r.calls.setWidget === 1 && r.texts.length > 0, 'a server error shows a message, not a blank widget');
  r = await run({ family: null, data: DATA, inApp: true, alertPick: 2 });
  ok(r.calls.presented === 1 && r.texts.join(' ').includes('$42.40'), 'inside Scriptable: picking "Preview Arcade" shows a preview');
  r = await run({ family: null, data: DATA, inApp: true, code: null, alertPick: -1 });
  ok(r.calls.presented === 0 && !('myspending.setupCode' in r.store), 'inside Scriptable with no code: cancelling the code prompt saves nothing');
  ok(!/sp_[A-Za-z0-9_-]{20,}/.test(SRC), 'the script itself holds no setup code');
  console.log('\nALL PASSED: ' + pass);
})().catch((e) => { console.error('FAILED:', e); process.exit(1); });
