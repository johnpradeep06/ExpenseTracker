// My spending: Home Screen widget for the Scriptable app (iPhone).
// Shows what you spent today, this week, this month and this year.
//
// Set up once: run this script inside Scriptable and paste your setup code (the same one your Shortcut uses; copy it
// from the app's Settings). It is kept in this iPhone's Keychain and only ever sent to your own app.
// Style: long-press the widget, Edit Widget, and type clean, fresh or arcade in "Parameter" (clean if empty).
// Sizes: small, medium, large, and the Lock Screen.

const API = 'https://my-spending-two.vercel.app/api/widget';
const KEY = 'myspending.setupCode';
const STYLES = ['clean', 'fresh', 'arcade'];

// ---- the looks ----
const D = (light, dark) => Color.dynamic(new Color(light), new Color(dark));
const LOOKS = {
  clean: {
    bg: D('#ffffff', '#19191c'), tile: D('#f3f2ee', '#242428'), ink: D('#17171a', '#f4f4f6'), muted: D('#6f6f77', '#9a9aa2'), accent: D('#1f6f55', '#4fb28f'),
    label: (s) => Font.semiboldSystemFont(s), big: (s) => Font.boldSystemFont(s), num: (s) => Font.semiboldSystemFont(s),
    caps: true, radius: 14, border: null, names: { day: 'Today', week: 'This week', month: 'This month', year: 'This year' }
  },
  fresh: {
    bg: D('#ffffff', '#131f24'), tile: D('#f2f2f2', '#1f2d33'), ink: D('#4b4b4b', '#f1f7fb'), muted: D('#777777', '#9fb2bb'), accent: D('#46a302', '#58cc02'),
    label: (s) => Font.boldRoundedSystemFont(s), big: (s) => Font.heavyRoundedSystemFont(s), num: (s) => Font.boldRoundedSystemFont(s),
    caps: true, radius: 16, border: D('#e5e5e5', '#2e4048'), names: { day: 'Today', week: 'Week', month: 'Month', year: 'Year' }, mascot: '🐷'
  },
  arcade: {
    bg: new Color('#120d26'), tile: new Color('#1d1640'), ink: new Color('#e8e6ff'), muted: new Color('#9f97d8'), accent: new Color('#ffd23f'),
    label: (s) => Font.boldMonospacedSystemFont(s), big: (s) => Font.heavyMonospacedSystemFont(s), num: (s) => Font.boldMonospacedSystemFont(s),
    caps: true, radius: 0, border: new Color('#41ff94'), names: { day: 'HP today', week: 'Week', month: 'Month', year: 'Year' }
  }
};

const money = (n) => {
  const v = Number(n) || 0;
  const abs = Math.abs(v);
  const s = abs >= 1000 ? Math.round(abs).toLocaleString('en-US') : abs >= 100 || Number.isInteger(abs) ? abs.toFixed(0) : abs.toFixed(2);
  return (v < 0 ? '-$' : '$') + s;
};
const pickStyle = () => {
  const p = String(args.widgetParameter || '').trim().toLowerCase();
  return STYLES.includes(p) ? p : 'clean';
};

async function getData(code) {
  const req = new Request(API);
  req.headers = { Authorization: 'Bearer ' + code };
  req.timeoutInterval = 15;
  const data = await req.loadJSON();
  const status = req.response && req.response.statusCode;
  if (status === 401) throw new Error('Setup code not accepted. Run the script in Scriptable to enter it again.');
  if (status && status >= 400) throw new Error((data && data.error) || 'The app answered ' + status);
  if (!data || !data.day) throw new Error('No numbers came back.');
  return data;
}

// ---- drawing ----
function text(stack, s, font, color, opts) {
  const t = stack.addText(s);
  t.font = font;
  t.textColor = color;
  t.lineLimit = 1;
  t.minimumScaleFactor = (opts && opts.scale) || 0.6;
  return t;
}
function label(stack, look, s, size) {
  return text(stack, look.caps ? s.toUpperCase() : s, look.label(size || 11), look.muted);
}
function tile(parent, look, name, value, size) {
  const t = parent.addStack();
  t.layoutVertically();
  t.backgroundColor = look.tile;
  t.cornerRadius = look.radius;
  if (look.border) { t.borderColor = look.border; t.borderWidth = 2; }
  t.setPadding(8, 8, 8, 8);
  label(t, look, name, size > 20 ? 11 : 10);
  t.addSpacer(2);
  text(t, money(value), look.num(size), look.ink);
  return t;
}

function small(w, look, d) {
  label(w, look, look.names.day, 11);
  w.addSpacer(2);
  text(w, money(d.day.total), look.big(30), look.accent, { scale: 0.5 });
  if (d.limit > 0) { w.addSpacer(1); text(w, 'of ' + money(d.limit) + ' a day', look.label(11), look.muted); }
  w.addSpacer();
  [['week', 'week'], ['month', 'month'], ['year', 'year']].forEach(([k]) => {
    const r = w.addStack();
    r.centerAlignContent();
    label(r, look, look.names[k].replace(/^This /i, ''), 11);
    r.addSpacer();
    text(r, money(d[k].total), look.num(13), look.ink);
    w.addSpacer(2);
  });
}

function medium(w, look, d) {
  const head = w.addStack();
  head.centerAlignContent();
  label(head, look, look.name === 'arcade' ? 'Spending' : 'My spending', 11);
  head.addSpacer();
  if (look.mascot) text(head, look.mascot, Font.systemFont(16), look.ink);
  else text(head, d.month.title || '', look.label(11), look.muted);
  w.addSpacer(8);
  const row = w.addStack();
  ['day', 'week', 'month', 'year'].forEach((k, i) => {
    if (i) row.addSpacer(6);
    const t = tile(row, look, look.names[k].replace(/^This /i, ''), d[k].total, 17);
    t.size = new Size(70, 0);           // four equal tiles across the medium widget
  });
  w.addSpacer();
  if (d.limit > 0) {
    const left = d.limit - d.day.total;
    text(w, left >= 0 ? money(left) + ' left today' : money(-left) + ' over today', look.label(12), left >= 0 ? look.accent : new Color('#ef5b5b'));
  }
}

function large(w, look, d) {
  label(w, look, 'My spending', 12);
  w.addSpacer(4);
  text(w, money(d.day.total), look.big(44), look.accent, { scale: 0.5 });
  text(w, d.limit > 0 ? 'today, of ' + money(d.limit) + ' a day' : 'today', look.label(13), look.muted);
  w.addSpacer(14);
  [['week', 'month'], ['year', null]].forEach((pair, i) => {
    if (i) w.addSpacer(8);
    const r = w.addStack();
    pair.forEach((k, j) => {
      if (!k) { r.addSpacer(); return; }
      if (j) r.addSpacer(8);
      const t = tile(r, look, look.names[k], d[k].total, 26);
      t.size = new Size(146, 74);
    });
  });
  w.addSpacer();
  text(w, d.week.title + '  ·  ' + d.month.title, look.label(11), look.muted);
}

function lock(w, d, family) {
  if (family === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true;
    const t = w.addText(money(d.day.total)); t.font = Font.boldSystemFont(14); t.minimumScaleFactor = 0.5; t.centerAlignText();
    return;
  }
  if (family === 'accessoryInline') { w.addText('Today ' + money(d.day.total) + ' · Month ' + money(d.month.total)); return; }
  const a = w.addText('Today ' + money(d.day.total)); a.font = Font.boldSystemFont(15);
  const b = w.addText('Week ' + money(d.week.total) + '  Month ' + money(d.month.total)); b.font = Font.systemFont(12);
  const c = w.addText('Year ' + money(d.year.total)); c.font = Font.systemFont(12);
}

async function build(family, styleName, data, error) {
  const look = Object.assign({ name: styleName }, LOOKS[styleName]);
  const w = new ListWidget();
  w.url = 'https://my-spending-two.vercel.app/';
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  if (String(family).startsWith('accessory')) {
    if (error) w.addText('Spending: open Scriptable');
    else lock(w, data, family);
    return w;
  }
  w.backgroundColor = look.bg;
  w.setPadding(14, 14, 14, 14);
  if (error) {
    label(w, look, 'My spending', 11);
    w.addSpacer(6);
    text(w, error, look.label(13), look.ink, { scale: 0.7 }).lineLimit = 4;
    return w;
  }
  if (family === 'small') small(w, look, data);
  else if (family === 'large' || family === 'extraLarge') large(w, look, data);
  else medium(w, look, data);
  return w;
}

// ---- set up and run ----
async function askCode() {
  const a = new Alert();
  a.title = 'My spending';
  a.message = 'Paste your setup code from the app (Settings, the same code your Shortcut uses). It stays in this iPhone\'s Keychain.';
  a.addSecureTextField('sp_...', '');
  a.addAction('Save');
  a.addCancelAction('Cancel');
  if ((await a.present()) === -1) return null;
  const code = a.textFieldValue(0).trim();
  if (!/^sp_[A-Za-z0-9_-]{20,}$/.test(code)) { const e = new Alert(); e.title = 'That does not look like a setup code'; e.message = 'It starts with sp_. Copy it again from the app.'; e.addAction('OK'); await e.present(); return null; }
  Keychain.set(KEY, code);
  return code;
}

async function main() {
  let code = Keychain.contains(KEY) ? Keychain.get(KEY) : null;
  if (config.runsInApp) {
    if (!code) code = await askCode();
    else {
      const m = new Alert();
      m.title = 'My spending widget';
      m.message = 'Pick a preview, or change your setup code.';
      ['Clean', 'Fresh', 'Arcade'].forEach((s) => m.addAction('Preview ' + s));
      m.addAction('Change setup code');
      m.addCancelAction('Done');
      const i = await m.present();
      if (i === 3) code = await askCode() || code;
      else if (i >= 0) {
        const style = STYLES[i];
        let data = null, err = null;
        try { data = await getData(code); } catch (e) { err = e.message; }
        await (await build('medium', style, data, err)).presentMedium();
        Script.complete();
        return;
      }
    }
    if (!code) { Script.complete(); return; }
  }
  const family = config.widgetFamily || 'medium';
  let data = null, err = null;
  if (!code) err = 'Open Scriptable and run "My spending" once to enter your setup code.';
  else { try { data = await getData(code); } catch (e) { err = e.message || 'Could not reach the app.'; } }
  const w = await build(family, pickStyle(), data, err);
  if (config.runningInWidget) Script.setWidget(w);
  else await w.presentMedium();
  Script.complete();
}

await main();
