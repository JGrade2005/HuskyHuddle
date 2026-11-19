// Drives the demo like a user and writes PASS/FAIL lines into #hh-results.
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
  async function go(id) { location.hash = id; await wait(120); }
  async function click(el) { el.click(); await wait(120); }
  async function type(sel, value) {
    var el = q(sel); el.focus(); el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true })); await wait(120);
  }

  (async function () {
    try {
      await go('home');
      check('home renders', text().indexOf('Find your study pack.') >= 0);
      await click(byText('a', 'Open the full map'));
      check('home link goes to map', location.hash === '#map');
      check('map opens at now', text().indexOf('Thu, Nov 12 · 3:30 PM') >= 0);
      check('map shows 3 markers at 3:30', qa('button[aria-label*="open spots"], button[aria-label*="full"]').length === 3);
      var slider = q('input[type="range"]');
      check('slider has value text', slider.getAttribute('aria-valuetext') === 'Thu, Nov 12, 3:30 PM');
      slider.value = '1290';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      await wait(120);
      check('slider survives re-render', q('input[type="range"]') === slider);
      check('one marker at 9:30 PM', qa('button[aria-label*="open spots"]').length === 1);
      await click(byText('button', 'Back to now'));
      check('back to now', text().indexOf('3:30 PM') >= 0 && !byText('button', 'Back to now'));
      await click(byText('button', 'Mon 16'));
      check('Monday tab', text().indexOf('Proof writing help') >= 0);
      await click(byText('button', 'Today'));
      await click(qa('button[aria-label^="Quiet study: Quiet hours"]')[0]);
      check('pin opens card', text().indexOf('Working through lab 8 on my own') >= 0);
      await click(byText('button', 'Join group'));
      check('join works', text().indexOf('4 of 6 spots filled') >= 0);
      await click(byText('button', 'Leave'));
      check('leave works', text().indexOf('3 of 6 spots filled') >= 0);
      await click(qa('button[aria-label="Close group details"]')[0]);
      check('close button hides card', text().indexOf('Working through lab 8 on my own') < 0);
      check('Herbst Hall label', text().indexOf('Herbst Hall') >= 0);

      await click(byText('a', 'Homer Babbidge Library'));
      check('map link to library', location.hash === '#library');
      var floor = q('button[aria-label="Drop a marker on this floor"]');
      var r = floor.getBoundingClientRect();
      floor.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width * 0.7, clientY: r.top + r.height * 0.66 }));
      await wait(120);
      check('drop on open floor', text().indexOf('New marker here') >= 0);

      await go('map');
      await click(byText('a', 'Student Union · floor plans'));
      check('map link opens Union floors', location.hash === '#student-union' && text().indexOf('Food Court') >= 0);
      check('Union floor 1 pins', qa('button[aria-label*="open spots"], button[aria-label*="full"]').length === 3, 'count ' + qa('button[aria-label*="open spots"], button[aria-label*="full"]').length);
      check('Union card opens by default', text().indexOf('Orgo flashcards over lunch') >= 0 && text().indexOf('Student Union, Floor 1') >= 0);
      await click(byText('button', '3'));
      check('Union floor 3', text().indexOf('Ballroom') >= 0 && text().indexOf('Floor 3') >= 0);
      floor = q('button[aria-label="Drop a marker on this floor"]');
      r = floor.getBoundingClientRect();
      floor.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width * 0.33, clientY: r.top + r.height * 0.70 }));
      await wait(120);
      check('Union ballroom refuses marker', text().indexOf('Markers cannot go here') >= 0);
      async function dropAt(px, py) {
        var f = q('button[aria-label="Drop a marker on this floor"]');
        var b = f.getBoundingClientRect();
        f.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: b.left + b.width * px / 1650, clientY: b.top + b.height * py / 556 }));
        await wait(120);
      }
      await click(byText('button', '2'));
      await dropAt(390, 450);
      check('Union hallway behind Dunkin refuses marker', text().indexOf('That is a hallway') >= 0);
      await dropAt(500, 400);
      check('Union atrium refuses marker', text().indexOf('open to the floor below') >= 0);
      await dropAt(340, 420);
      check("Union Dunkin' refuses marker", text().indexOf('Markers cannot go here') >= 0);
      await click(byText('button', '1'));
      await dropAt(700, 300);
      check('Union lounge accepts marker', text().indexOf('New marker here') >= 0 && text().indexOf('Floor 1, Student Lounges') >= 0);
      await dropAt(1000, 240);
      check('Union walkway refuses marker', text().indexOf('That is a hallway') >= 0);
      await click(byText('button', 'Library'));
      check('building switch to library', text().indexOf('Homer Babbidge Library') >= 0 && text().indexOf('Plaza') >= 0);

      await go('new-marker');
      await click(byText('button', '1.5 hr'));
      check('duration sets end', text().indexOf('Runs about 1 h 30 min') >= 0);
      await type('#nm-title', 'Midterm cram');
      check('typing keeps focus', document.activeElement === q('#nm-title'));

      await go('marker-states');
      check('stacked marker state', text().indexOf('When several groups share a building') >= 0);

      await go('sign-in');
      await type('#si-email', 'someone@gmail.com');
      await type('#si-password', 'secret-pass-1');
      await click(qa('form button').filter(function (b) { return b.textContent.trim() === 'Sign in'; })[0]);
      check('non-UConn email rejected', text().indexOf('Use your UConn email') >= 0 && q('#si-email').getAttribute('aria-invalid') === 'true');
      await click(byText('button', 'Create account'));
      await type('#si-email', 'new.student@uconn.edu');
      await type('#si-password', 'longenough123');
      await click(qa('form button').filter(function (b) { return b.textContent.trim() === 'Create account'; })[0]);
      check('create goes to verify', text().indexOf('Check your UConn inbox') >= 0 && text().indexOf('new.student@uconn.edu') >= 0);

      await go('profile');
      await type('#pf-name', '   ');
      await click(byText('button', 'Save profile'));
      check('blank name error', text().indexOf('Spaces alone do not count') >= 0);
      await type('#pf-name', 'Maya Rivera');
      await click(byText('button', 'Save profile'));
      check('profile saves', text().indexOf('Profile saved') >= 0 && text().indexOf('MR') >= 0);
      await click(byText('button', 'Preview a failed save'));
      check('failed save keeps edits', text().indexOf('Could not save') >= 0 && q('#pf-name').value === 'Maya Rivera');
      await click(q('button[aria-label="Account menu"]'));
      check('account menu has sign out', !!byText('a', 'Sign out'));
      await click(byText('a', 'My groups'));
      check('in-page anchor keeps screen', location.hash === '#my-groups' && text().indexOf('My profile') >= 0);

      await go('edit-group');
      await click(byText('button', 'Edit group'));
      await type('#eg-cap', '2');
      await click(byText('button', 'Save changes'));
      check('capacity below members rejected', text().indexOf('Group size must be') >= 0);
      await type('#eg-cap', '8');
      await click(byText('button', 'Save changes'));
      check('edit saves', text().indexOf('Changes saved') >= 0 && text().indexOf('8 people') >= 0);
      await click(byText('button', 'Cancel group'));
      check('cancel asks first', !!q('[role="dialog"]'));
      await click(byText('button', 'Keep group'));
      check('keep closes dialog', !q('[role="dialog"]'));
      await click(byText('button', 'Cancel group'));
      await click(qa('[role="dialog"] button')[0]);
      check('cancel marks cancelled', text().indexOf('This group is cancelled') >= 0);

      await go('mobile');
      check('phone board renders', text().indexOf('Husky Huddle on a phone') >= 0 && !!q('#hh-campus-mobile'));
    } catch (e) {
      log.push('FAIL exception: ' + e.message);
    }
    log.push('DONE');
    box.textContent = log.join('\n');
  })();
})();
