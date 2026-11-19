// Drives the student-facing site build like a user and writes PASS/FAIL lines into #hh-results.
(function () {
  var log = [];
  var box = document.createElement('pre');
  box.id = 'hh-results';
  document.body.appendChild(box);
  window.addEventListener('error', function (e) { log.push('FAIL js error: ' + e.message); });

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function q(sel) { return document.querySelector('#app ' + sel); }
  function qa(sel) { return Array.prototype.slice.call(document.querySelectorAll('#app ' + sel)); }
  function text() { return document.getElementById('app').innerText; }
  function check(name, ok, detail) { log.push((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : '')); }
  function byText(sel, t) { return qa(sel).filter(function (el) { return el.textContent.trim().indexOf(t) === 0; })[0]; }
  function hash() { return location.hash.slice(1); }
  async function click(el, label) {
    if (!el) { log.push('FAIL missing element: ' + label); return; }
    el.click(); await wait(150);
  }
  async function type(sel, value) {
    var el = q(sel); el.focus(); el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true })); await wait(120);
  }
  async function choose(sel, value) {
    var el = q(sel); el.value = value;
    el.dispatchEvent(new Event('change', { bubbles: true })); await wait(120);
  }
  var KNOWN = ['home', 'map', 'new-marker', 'library', 'student-union', 'sign-in', 'profile', 'edit-group'];
  function checkLinks(screen) {
    var bad = qa('a[href]').map(function (a) { return a.getAttribute('href'); }).filter(function (h) {
      if (/^https?:/.test(h)) return false;
      var m = h.match(/^#([a-z-]+)$/);
      if (m) return KNOWN.indexOf(m[1]) < 0 && !document.getElementById(m[1]);
      var f = h.match(/^([A-Za-z]+)\.dc\.html/);
      return !f || ['Main', 'Map', 'NewMarker', 'Library', 'SignIn', 'Profile', 'EditGroup'].indexOf(f[1]) < 0;
    });
    check('links on ' + screen + ' all lead somewhere', bad.length === 0, bad.join(', '));
  }

  (async function () {
    try {
      await wait(200);
      check('no demo bar', !document.querySelector('.hh-demo'));
      check('signed-out visitor lands on sign-in', hash() === 'sign-in' && text().indexOf('Welcome back') >= 0);
      location.hash = 'map'; await wait(150);
      check('protected page redirects to sign-in', hash() === 'sign-in' && text().indexOf('campus map') >= 0);
      function signInButton() { return qa('form button').filter(function (b) { return b.textContent.trim() === 'Sign in'; })[0]; }
      await type('#si-email', 'dev@uconn.edu');
      await type('#si-password', '9876543210');
      await click(signInButton(), 'sign in button');
      check('dev account wrong password rejected', text().indexOf('do not match') >= 0);
      await type('#si-email', 'someone.new@uconn.edu');
      await type('#si-password', '0123456789');
      await click(signInButton(), 'sign in button');
      check('unknown account rejected', text().indexOf('do not match') >= 0);
      await type('#si-email', 'dev@uconn.edu');
      await type('#si-password', '0123456789');
      await click(qa('form button').filter(function (b) { return b.textContent.trim() === 'Sign in'; })[0], 'sign in button');
      check('sign in returns to requested page', hash() === 'map' && text().indexOf('Campus map') >= 0);
      checkLinks('map');

      await click(byText('a', 'Home'), 'Home nav');
      check('Home nav', hash() === 'home' && text().indexOf('Find your study pack.') >= 0);
      checkLinks('home');
      await type('#hh-course', 'CSE');
      await choose('#hh-where', 'Anywhere');
      await click(byText('button', 'Find groups'), 'Find groups');
      check('search opens map filtered', hash() === 'map' && q('#hh-map-search').value === 'CSE' && text().indexOf('Linear algebra problem set 9') < 0 && text().indexOf('Quiet hours, bring headphones') >= 0);
      await type('#hh-map-search', '');
      check('clearing search shows all', text().indexOf('Linear algebra problem set 9') >= 0);

      await click(byText('a', 'Home'), 'Home nav');
      await choose('#hh-where', 'Student Union');
      await type('#hh-course', '');
      await click(byText('button', 'Find groups'), 'Find groups');
      check('where filter carries to map', text().indexOf('At Student Union') >= 0 && text().indexOf('Quiet hours, bring headphones') < 0);
      await click(byText('button', 'At Student Union'), 'remove where filter');
      check('where filter removable', text().indexOf('Quiet hours, bring headphones') >= 0);

      await click(byText('a', 'Home'), 'Home nav');
      var links = qa('a').filter(function (a) { return a.textContent.trim() === 'View on map'; });
      await click(links[2], 'View on map for linear algebra');
      check('View on map opens that group', hash() === 'map' && text().indexOf('Comparing answers on problems 4 through 9') >= 0);

      await click(q('a[aria-label="Your profile"]'), 'profile avatar');
      check('avatar opens profile', hash() === 'profile' && text().indexOf('My profile') >= 0);
      checkLinks('profile');
      check('no demo-only controls on profile', text().indexOf('Preview a failed save') < 0);
      await click(byText('button', 'Dark'), 'Dark style');
      check('style switch to dark', document.documentElement.getAttribute('data-hh-theme') === 'dark');
      await click(byText('button', 'Classic'), 'Classic style');
      await type('#pf-name', 'Maya Rivera');
      await click(byText('button', 'Save profile'), 'save profile');
      check('profile saves', text().indexOf('Profile saved') >= 0);
      await click(qa('#my-groups a').filter(function (a) { return a.textContent.indexOf('Quiet hours') >= 0; })[0], 'hosted group');
      check('hosted group opens edit page', hash() === 'edit-group' && text().indexOf('Edit group') >= 0);
      checkLinks('edit-group');
      await click(byText('a', 'Back to my groups'), 'back to my groups');
      check('back to my groups', hash() === 'profile');
      await click(qa('#my-groups a').filter(function (a) { return a.textContent.indexOf('Stuck on pointers') >= 0; })[0], 'joined group');
      check('joined group opens on map', hash() === 'map' && text().indexOf('I took 3100 last spring') >= 0);

      await click(qa('a').filter(function (a) { return a.textContent.indexOf('Drop a marker') >= 0; })[0], 'drop a marker');
      check('drop a marker form', hash() === 'new-marker');
      checkLinks('new-marker');
      await type('#nm-title', '');
      await click(byText('button', 'Drop marker'), 'Drop marker');
      check('empty title stops submit', text().indexOf('Give the group a title') >= 0 && hash() === 'new-marker');
      await type('#nm-title', 'Data structures cram');
      await click(byText('button', 'Drop marker'), 'Drop marker');
      check('new marker appears on map', hash() === 'map' && text().indexOf('Data structures cram') >= 0 && text().indexOf('Maya Rivera') >= 0);

      await click(byText('a', 'Homer Babbidge Library'), 'library link');
      check('library floor plans', hash() === 'library');
      checkLinks('library');
      var floor = q('button[aria-label="Drop a marker on this floor"]');
      var r = floor.getBoundingClientRect();
      floor.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width * 0.7, clientY: r.top + r.height * 0.66 }));
      await wait(150);
      await click(byText('a', 'Set details'), 'set details');
      check('floor spot carries into form', hash() === 'new-marker' && q('#nm-where').value === 'Homer Babbidge Library' && q('#nm-spot').value.indexOf('Level 1') === 0);

      await click(byText('a', 'Map'), 'Map nav');
      await click(byText('a', 'Student Union · floor plans'), 'union link');
      check('union floor plans', hash() === 'student-union' && text().indexOf('Food Court') >= 0);

      await click(q('a[aria-label="Your profile"]'), 'profile avatar');
      await click(q('button[aria-label="Account menu"]'), 'account menu');
      await click(byText('a', 'Sign out'), 'sign out');
      check('sign out returns to sign-in', hash() === 'sign-in');
      location.hash = 'profile'; await wait(150);
      check('signed-out profile is protected', hash() === 'sign-in');
      await click(qa('button[role="tab"]').filter(function (b) { return b.textContent.trim() === 'Create account'; })[0], 'create tab');
      await type('#si-email', 'dev@uconn.edu');
      await type('#si-password', 'another-password');
      await click(qa('form button').filter(function (b) { return b.textContent.trim() === 'Create account'; })[0], 'create button');
      check('cannot re-register dev account', text().indexOf('already has an account') >= 0);
      await type('#si-email', 'new.student@uconn.edu');
      await type('#si-password', 'new-student-pass');
      await click(qa('form button').filter(function (b) { return b.textContent.trim() === 'Create account'; })[0], 'create button');
      await click(byText('button', 'I confirmed my email'), 'confirm email');
      check('new account signs in after confirming', hash() === 'profile');
      await click(q('button[aria-label="Account menu"]'), 'account menu');
      await click(byText('a', 'Sign out'), 'sign out');
      await type('#si-email', 'new.student@uconn.edu');
      await type('#si-password', 'new-student-pass');
      await click(qa('form button').filter(function (b) { return b.textContent.trim() === 'Sign in'; })[0], 'sign in button');
      check('created account signs in again', hash() === 'home');
    } catch (e) {
      log.push('FAIL exception: ' + e.message);
    }
    log.push('DONE');
    box.textContent = log.join('\n');
  })();
})();
