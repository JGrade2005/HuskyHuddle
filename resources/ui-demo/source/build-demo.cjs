// Builds one self-contained, interactive static page from the design boards.
// Usage: node build-demo.cjs <boards dir> <husky svg> <out html> [test script] [--site]
//   default: the design demo, with a screen and style switcher bar
//   --site:  the site as students would see it, with sign-in first and no demo bar
const fs = require('fs')
const path = require('path')
const args = process.argv.slice(2)
const SITE = args.includes('--site')
const [dir, huskyPath, out, testPath] = args.filter((a) => a !== '--site')
const DESIGN_ONLY = ['marker-states', 'mobile']

const SCREENS = [
  { file: 'Main.dc.html', id: 'home', label: 'Home' },
  { file: 'Map.dc.html', id: 'map', label: 'Campus map' },
  { file: 'NewMarker.dc.html', id: 'new-marker', label: 'Drop a marker' },
  { file: 'Library.dc.html', id: 'library', label: 'Library floors' },
  { file: 'Library.dc.html', id: 'student-union', label: 'Union floors', props: { building: 'su' } },
  { file: 'MarkerStates.dc.html', id: 'marker-states', label: 'Marker states' },
  { file: 'SignIn.dc.html', id: 'sign-in', label: 'Sign in' },
  { file: 'Profile.dc.html', id: 'profile', label: 'Profile' },
  { file: 'EditGroup.dc.html', id: 'edit-group', label: 'Edit group' },
  { file: 'Mobile.dc.html', id: 'mobile', label: 'Phone' },
]

// Style variants. Each maps the base palette to new colours, plus optional regex rules
// that run first (for example, swapping hard offset shadows for soft ones).
const THEMES = {
  classic: { label: 'Classic', map: {}, rules: [] },
  warm: {
    label: 'Warm',
    map: {
      '#F4F6FB': '#FAF6EF', '#E8EDF5': '#F1EBE0', '#FFFFFF': '#FFFDF9', '#C9D2E3': '#E2D7C6',
      '#E6ECFA': '#E9EDF8', '#E3E9FA': '#E8ECF7', '#DCE3EF': '#E9E1D3', '#D7E0F5': '#E3E6F2',
      '#EEF1F6': '#F5EFE5', '#FBFCFE': '#FFFCF6', '#D7DEEB': '#E3DBCC', '#CBD3E3': '#DDD3C1',
      '#8F9CB8': '#B9A98F', '#AEB9CF': '#C4B69E', '#B9C3D6': '#CFC3AE', '#D3DAE7': '#E2D9C9',
      '#D3E7D6': '#DCE6CC', '#BCD6F0': '#BFD8EC', '#18223C': '#1E2440', '#55607A': '#5E5850',
      '#3A4563': '#3E3F55', '#8A96AE': '#A39A8A', '#F59A23': '#F08C2E', '#FDEBD2': '#FCE6CC',
    },
    rules: [],
  },
  dark: {
    label: 'Dark',
    map: {
      '#18223C': '#E6ECF8', '#FFFFFF': '#151D30', '#55607A': '#A5B1C9', '#2F4FB5': '#8EA8FF',
      '#3A4563': '#C3CDE2', '#F59A23': '#A3560C', '#F4F6FB': '#0E1424', '#E8EDF5': '#121A2C',
      '#C9D2E3': '#34405C', '#E6ECFA': '#1F2C4F', '#8A96AE': '#6B7895', '#B4232F': '#FF8A94',
      '#0E8A7B': '#4CC9B4', '#FDEBD2': '#3B2A12', '#D8F0EC': '#123A34', '#D7DEEB': '#2A3550',
      '#D6336C': '#F27AA5', '#FBE1EA': '#3D1A28', '#E3E9FA': '#1F2B4A', '#DCE3EF': '#1A2338',
      '#D7E0F5': '#1C2742', '#EEF1F6': '#1B2438', '#D3E7D6': '#16302A', '#CBD3E3': '#2C3856',
      '#BCD6F0': '#1D3A5C', '#B9C3D6': '#3A4664', '#8F9CB8': '#0A0F1C', '#FBFCFE': '#182033',
      '#D3DAE7': '#2A3550', '#AEB9CF': '#0A0F1C', '#0E6B5F': '#5FD6C1',
    },
    rules: [
      [/(\d+)px (\d+)px 0 #18223C/g, '$1px $2px 0 #04070E'],
      [/rgba\(24, 34, 60, /g, 'rgba(0, 0, 0, '],
    ],
  },
  ultralight: {
    label: 'Ultralight',
    map: {
      '#F4F6FB': '#FFFFFF', '#E8EDF5': '#F5F7FC', '#E6ECFA': '#F0F4FD', '#E3E9FA': '#F1F4FD',
      '#C9D2E3': '#E3E8F1', '#DCE3EF': '#EEF1F7', '#D7E0F5': '#EBF0FA', '#D7DEEB': '#E8ECF3',
      '#CBD3E3': '#E1E6EF', '#8F9CB8': '#D3DAE6', '#AEB9CF': '#D3DAE6', '#B9C3D6': '#D9DFEA',
      '#18223C': '#1F2A44', '#55607A': '#5B667E', '#FDEBD2': '#FEF4E6', '#D8F0EC': '#EAF7F4',
      '#FBE1EA': '#FDF0F4',
    },
    rules: [
      [/(\d+)px (\d+)px 0 #18223C/g, '0 1px 3px rgba(24, 34, 60, 0.12)'],
      [/(border(?:-left|-right|-top|-bottom)?): 2px (solid|dashed) #18223C/g, '$1: 1px $2 #C3CBDA'],
      [/(border(?:-left|-right|-top|-bottom)?): 2px (solid|dashed)/g, '$1: 1px $2'],
    ],
  },
}

const HUSKY_BLOB = '/_blob/785b55f7323796e0f919ddfcd230deb4'
const huskyUri = `data:image/svg+xml;base64,${fs.readFileSync(huskyPath).toString('base64')}`

const styles = new Set()
const screens = SCREENS.filter((s) => !(SITE && DESIGN_ONLY.includes(s.id))).map((s) => {
  const html = fs.readFileSync(path.join(dir, s.file), 'utf8')
  const helmet = (html.match(/<helmet>([\s\S]*?)<\/helmet>/) || [, ''])[1]
  for (const m of helmet.matchAll(/<style>([\s\S]*?)<\/style>/g)) styles.add(m[1].trim())
  let tpl = html
    .match(/<x-dc>([\s\S]*?)<\/x-dc>/)[1]
    .replace(/<helmet>[\s\S]*?<\/helmet>/, '')
    .trim()
  tpl = tpl.replace(/href="[A-Za-z]+\.dc\.html#([a-z-]+)"/g, 'href="#$1"')
  for (const t of SCREENS) tpl = tpl.split(`href="${t.file}"`).join(`href="#${t.id}"`)
  tpl = tpl.split(HUSKY_BLOB).join(huskyUri)
  const sm = html.match(/<script type="text\/x-dc"[^>]*data-props='([^']*)'[^>]*>([\s\S]*?)<\/script>/)
  const propsDef = JSON.parse(sm[1].replace(/&#39;/g, "'").replace(/&amp;/g, '&'))
  const props = {}
  for (const k of Object.keys(propsDef)) {
    if (k[0] !== '$' && propsDef[k] && 'default' in propsDef[k]) props[k] = propsDef[k].default
  }
  Object.assign(props, s.props || {})
  return { id: s.id, file: s.file, label: s.label, tpl, props, code: sm[2].trim() }
})

const css = [...styles]
  .join('\n')
  .split('\n')
  .filter((line, i, all) => all.indexOf(line) === i)
  .join('\n')

const safe = (s) =>
  JSON.stringify(s).replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')

const screenJs = screens
  .map(
    (s) => `  {
    id: ${safe(s.id)},
    file: ${safe(s.file)},
    label: ${safe(s.label)},
    template: ${safe(s.tpl)},
    props: ${safe(s.props)},
    make: function (DCLogic) {
${s.code
  .split('\n')
  .map((l) => `      ${l}`)
  .join('\n')}
      return Component;
    }
  }`,
  )
  .join(',\n')

const runtime = String.raw`
  // ---------- template rendering ----------
  var handlers = [];

  function lookup(expr, scope) {
    var e = expr.trim();
    if (e === 'true') return true;
    if (e === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(e)) return Number(e);
    var v = scope;
    var parts = e.split('.');
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fill(text, scope) {
    text = text.replace(/\s(on[A-Z]\w*)="\{\{([^}]*)\}\}"/g, function (_, attr, expr) {
      var fn = lookup(expr, scope);
      if (typeof fn !== 'function') return '';
      handlers.push(fn);
      return ' data-hh-' + attr.slice(2).toLowerCase() + '="' + (handlers.length - 1) + '"';
    });
    return text.replace(/\{\{([^}]*)\}\}/g, function (_, expr) {
      var v = lookup(expr, scope);
      return v == null || typeof v === 'function' ? '' : esc(v);
    });
  }

  function findClose(s, from, tag) {
    var re = new RegExp('<(/?)' + tag + '\\b', 'g');
    re.lastIndex = from;
    var depth = 1, m;
    while ((m = re.exec(s))) {
      depth += m[1] ? -1 : 1;
      if (depth === 0) return m.index;
    }
    throw new Error('Unclosed <' + tag + '>');
  }

  function render(s, scope) {
    var out = '', i = 0, m;
    var re = /<(sc-for|sc-if)\b([^>]*)>/g;
    while ((re.lastIndex = i, m = re.exec(s))) {
      out += fill(s.slice(i, m.index), scope);
      var tag = m[1], attrs = m[2];
      var innerStart = m.index + m[0].length;
      var closeAt = findClose(s, innerStart, tag);
      var inner = s.slice(innerStart, closeAt);
      if (tag === 'sc-for') {
        var list = lookup(attrs.match(/list="\{\{([^}]*)\}\}"/)[1], scope) || [];
        var as = attrs.match(/as="([^"]+)"/)[1];
        for (var k = 0; k < list.length; k++) {
          var child = Object.create(scope);
          child[as] = list[k];
          child.$index = k;
          out += render(inner, child);
        }
      } else if (lookup(attrs.match(/value="\{\{([^}]*)\}\}"/)[1], scope)) {
        out += render(inner, scope);
      }
      i = closeAt + tag.length + 3;
    }
    return out + fill(s.slice(i), scope);
  }

  // ---------- DOM patching (keeps sliders and inputs alive while state changes) ----------
  function syncValue(el) {
    var tag = el.tagName;
    if ((tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'INPUT') && el.hasAttribute('value')) {
      var v = el.getAttribute('value');
      if (document.activeElement !== el && el.value !== v) el.value = v;
    }
  }

  function morph(from, to) {
    if (from.nodeType !== to.nodeType || from.nodeName !== to.nodeName) {
      from.parentNode.replaceChild(to.cloneNode(true), from);
      return;
    }
    if (from.nodeType === 3 || from.nodeType === 8) {
      if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue;
      return;
    }
    if (from.nodeType !== 1) return;
    var i, a;
    for (i = from.attributes.length - 1; i >= 0; i--) {
      a = from.attributes[i].name;
      if (!to.hasAttribute(a)) from.removeAttribute(a);
    }
    for (i = 0; i < to.attributes.length; i++) {
      a = to.attributes[i];
      if (from.getAttribute(a.name) !== a.value) from.setAttribute(a.name, a.value);
    }
    if (from.tagName === 'INPUT' || from.tagName === 'BUTTON') from.disabled = to.hasAttribute('disabled');
    var fk = from.childNodes, tk = to.childNodes;
    for (i = 0; i < tk.length; i++) {
      if (i < fk.length) morph(fk[i], tk[i]);
      else from.appendChild(tk[i].cloneNode(true));
    }
    while (fk.length > tk.length) from.removeChild(fk[fk.length - 1]);
    syncValue(from);
  }

  // ---------- component runtime ----------
  var app = document.getElementById('app');
  var current = null;

  function DCLogic(props) {
    this.props = props || {};
  }
  DCLogic.prototype.setState = function (patch) {
    var next = typeof patch === 'function' ? patch(this.state || {}) : patch;
    this.state = Object.assign({}, this.state || {}, next);
    schedule();
  };
  DCLogic.prototype.forceUpdate = function () { schedule(); };

  var pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    Promise.resolve().then(function () { pending = false; paint(); });
  }

  var theme = 'classic';
  var baseCss = document.getElementById('hh-theme-css').textContent;
  function themed(text, t) {
    var th = THEMES[t] || THEMES.classic;
    th.rules.forEach(function (r) { text = text.replace(r[0], r[1]); });
    return text.replace(/#[0-9A-Fa-f]{6}\b/g, function (hex) { return th.map[hex.toUpperCase()] || hex; });
  }
  SCREENS.forEach(function (s) {
    s.baseTemplate = s.template;
    s.baseMake = s.make.toString();
    s.fixed = /^<div style="width: \d+px/.test(s.template);
  });
  function applyTheme(t) {
    theme = THEMES[t] ? t : 'classic';
    document.getElementById('hh-theme-css').textContent = themed(baseCss, theme);
    document.documentElement.setAttribute('data-hh-theme', theme);
    SCREENS.forEach(function (s) {
      var make = theme === 'classic' ? s.make : (0, eval)('(' + themed(s.baseMake, theme) + ')');
      var Klass = make(DCLogic);
      var old = s.instance;
      s.template = themed(s.baseTemplate, theme);
      s.instance = new Klass(s.props);
      s.instance.props = s.props;
      if (old && old.state) s.instance.state = old.state;
    });
    app.innerHTML = '';
    try { localStorage.setItem('hh-theme', theme); } catch (e) {}
    themeButtons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-theme') === theme)); });
  }

  function paint() {
    if (!current) return;
    handlers = [];
    var html = render(current.template, current.instance.renderVals());
    var tpl = document.createElement('template');
    tpl.innerHTML = '<div class="' + (current.fixed ? 'hh-fixed' : 'hh-fluid') + '" data-screen="' + current.id + '">' + html + '</div>';
    var next = tpl.content.firstChild;
    if (app.firstChild && app.firstChild.getAttribute('data-screen') === current.id) morph(app.firstChild, next);
    else {
      app.innerHTML = '';
      app.appendChild(next);
      app.querySelectorAll('select[value], textarea[value], input[value]').forEach(syncValue);
    }
  }

  function call(kind, el, ev) {
    var fn = handlers[Number(el.getAttribute('data-hh-' + kind))];
    if (!fn) return;
    fn({
      type: ev.type,
      target: ev.target,
      currentTarget: el,
      clientX: ev.clientX,
      clientY: ev.clientY,
      preventDefault: function () { ev.preventDefault(); },
      stopPropagation: function () { ev.stopPropagation(); }
    });
  }

  var FILE_TO_ID = {};
  SCREENS.forEach(function (s) { if (!FILE_TO_ID[s.file]) FILE_TO_ID[s.file] = s.id; });
  app.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-hh-click]');
    if (el && app.contains(el)) call('click', el, ev);
    var link = ev.target.closest('a[href]');
    if (!link) return;
    var href = link.getAttribute('href');
    if (href === '#') { ev.preventDefault(); return; }
    var m = href.match(/^([A-Za-z]+\.dc\.html)(?:#([a-z-]+))?$/);
    if (m) {
      ev.preventDefault();
      var target = m[2] && byId(m[2]) ? m[2] : FILE_TO_ID[m[1]];
      if (target) location.hash = target;
    }
  });
  function byId(id) { return SCREENS.filter(function (s) { return s.id === id; })[0] || null; }
  function onChange(ev) {
    var el = ev.target.closest('[data-hh-change]');
    if (!el) return;
    var textLike = el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && el.type !== 'range');
    if (ev.type === 'input' || !textLike) call('change', el, ev);
  }
  app.addEventListener('input', onChange);
  app.addEventListener('change', function (ev) {
    if (ev.target.tagName === 'SELECT' || ev.target.type === 'time') onChange(ev);
  });
  app.addEventListener('submit', function (ev) { ev.preventDefault(); });

  // ---------- routing ----------
  if (/[?&]export\b/.test(location.search)) document.documentElement.className += ' hh-export';
  var demoNav = document.querySelector('.hh-demo');
  var themeBar = document.querySelector('.hh-themes');

  // ---------- app state shared by the screens (window.HH) ----------
  var mem = {};
  var returnTo = null;
  // Test account for development. This is a client-side prototype, so the password is visible in the
  // page source; never reuse it for a real account or carry it into the real app.
  var DEV_ACCOUNTS = { 'dev@uconn.edu': '0123456789' };
  var store = { signedIn: !SITE, groups: [], accounts: {}, profile: { name: 'Maya R.', detail: 'Computer Science, junior' } };
  try {
    var saved = JSON.parse(localStorage.getItem('hh-site') || 'null');
    if (saved && SITE) store = Object.assign(store, saved);
  } catch (e) {}
  store.accounts = Object.assign({}, store.accounts || {}, DEV_ACCOUNTS);
  function persist() { if (!SITE) return; try { localStorage.setItem('hh-site', JSON.stringify(store)); } catch (e) {} }
  var NAMES = { home: 'home page', map: 'campus map', 'new-marker': 'marker form', library: 'library floor plans', 'student-union': 'Student Union floor plans', profile: 'profile', 'edit-group': 'group page' };
  window.HH = {
    site: SITE,
    go: function (id) { location.hash = id; },
    put: function (k, v) { mem[k] = v; },
    take: function (k) { var v = mem[k]; delete mem[k]; return v || null; },
    groups: function () { return store.groups.slice(); },
    addGroup: function (g) { store.groups.push(g); persist(); },
    profile: function () { return store.profile; },
    setProfile: function (p) { store.profile = p; persist(); },
    hasAccount: function (email) { return Object.prototype.hasOwnProperty.call(store.accounts, String(email).toLowerCase()); },
    checkLogin: function (email, password) { var e = String(email).toLowerCase(); return window.HH.hasAccount(e) && store.accounts[e] === password; },
    register: function (email, password) { store.accounts[String(email).toLowerCase()] = password; persist(); },
    signIn: function () {
      store.signedIn = true; persist();
      var to = returnTo || 'home'; returnTo = null;
      location.hash = to;
    },
    signOut: function () { store.signedIn = false; persist(); returnTo = null; location.hash = 'sign-in'; },
    returnTo: function () { return returnTo; },
    returnName: function () { return NAMES[returnTo] || 'home page'; },
    themes: function () { return Object.keys(THEMES).map(function (id) { return { id: id, label: THEMES[id].label, active: id === theme }; }); },
    setTheme: function (id) { applyTheme(id); paint(); }
  };

  var themeButtons = !themeBar ? [] : Object.keys(THEMES).map(function (id) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = THEMES[id].label;
    b.setAttribute('data-theme', id);
    b.addEventListener('click', function () { applyTheme(id); paint(); });
    themeBar.appendChild(b);
    return b;
  });
  var startTheme = (location.search.match(/[?&]theme=([a-z]+)/) || [])[1];
  if (!startTheme) { try { startTheme = localStorage.getItem('hh-theme'); } catch (e) {} }
  applyTheme(startTheme || 'classic');
  if (demoNav) SCREENS.forEach(function (s) {
    var a = document.createElement('a');
    a.href = '#' + s.id;
    a.textContent = s.label;
    demoNav.appendChild(a);
  });

  function route() {
    var id = (location.hash || '').slice(1);
    var next = byId(id);
    if (!next) {
      if (current && document.getElementById(id)) return;
      next = SCREENS[0];
    }
    if (SITE && !store.signedIn && next.id !== 'sign-in') {
      returnTo = next.id;
      location.replace('#sign-in');
      return;
    }
    if (SITE && store.signedIn && next.id === 'sign-in') next = byId('home');
    var changed = next !== current;
    current = next;
    document.title = next.id === 'home' ? 'Husky Huddle' : next.label + ' · Husky Huddle';
    if (demoNav) demoNav.querySelectorAll('a').forEach(function (a) {
      if (a.getAttribute('href') === '#' + next.id) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    paint();
    if (changed) window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  route();

  window.HuskyDemo = { screens: SCREENS, paint: paint, route: route };
`

const themesJs = `{${Object.entries(THEMES)
  .map(
    ([id, t]) =>
      `${JSON.stringify(id)}: { label: ${JSON.stringify(t.label)}, map: ${JSON.stringify(t.map)}, rules: [${t.rules
        .map(([re, to]) => `[${re.toString()}, ${JSON.stringify(to)}]`)
        .join(', ')}] }`,
  )
  .join(',\n    ')}}`

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${SITE ? 'Husky Huddle' : 'Husky Huddle UI demo'}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;family=Pixelify+Sans:wght@400;500;600;700&amp;display=swap">
<style id="hh-theme-css">
${css}
html{background:#F4F6FB}
#app{min-height:100vh}
#app > .hh-fixed{overflow-x:auto}
#app > .hh-fixed > div{margin:0 auto}
:focus-visible{outline:3px solid #F59A23;outline-offset:2px}
.hh-demo{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:1000;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:4px;max-width:calc(100vw - 24px);box-sizing:border-box;padding:6px;background:#18223C;border:2px solid #18223C;box-shadow:4px 4px 0 rgba(24,34,60,.35);font-family:'Inter',system-ui,sans-serif}
.hh-demo span{padding:0 8px 0 6px;font-family:'Pixelify Sans','Inter',sans-serif;font-size:13px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#C9D2E3}
.hh-demo a{padding:7px 10px;font-size:13px;font-weight:600;text-decoration:none;color:#FFFFFF;border:2px solid transparent}
.hh-demo a:hover{border-color:#55607A;color:#FFFFFF}
.hh-demo a[aria-current="page"]{background:#FFFFFF;color:#18223C}
.hh-demo-spacer{height:72px}
.hh-themes{order:2;flex-basis:100%;display:flex;justify-content:center;align-items:center;gap:2px;padding-top:4px;border-top:1px solid #3A4563}
.hh-demo .hh-themes span{padding:0 6px;font-family:'Pixelify Sans','Inter',sans-serif;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#C9D2E3}
.hh-themes button{padding:5px 9px;font:inherit;font-size:12px;font-weight:600;color:#FFFFFF;background:transparent;border:2px solid transparent;cursor:pointer}
.hh-themes button:hover{border-color:#55607A}
.hh-themes button[aria-pressed="true"]{background:#FFFFFF;color:#18223C}
@media print{.hh-demo,.hh-demo-spacer{display:none}}
.hh-export .hh-demo,.hh-export .hh-demo-spacer,.hh-export .hh-themes{display:none}
</style>
</head>
<body style="margin:0">
<div id="app"></div>
${SITE ? '' : '<div class="hh-demo-spacer" aria-hidden="true"></div>\n<nav class="hh-demo" aria-label="Demo screens"><span>Demo</span><div class="hh-themes" role="group" aria-label="Style"><span>Style</span></div></nav>'}
<script>
(function () {
  'use strict';

  var SCREENS = [
${screenJs}
  ];
  var THEMES = ${themesJs};
  var SITE = ${SITE};
${runtime}
})();
</script>
${testPath ? `<script>\n${fs.readFileSync(testPath, 'utf8')}\n</script>` : ''}
</body>
</html>
`
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, page)
console.log('wrote', out, page.length, 'bytes')
