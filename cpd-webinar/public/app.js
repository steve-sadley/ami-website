/* The seminar recordings page.
   This page never knows the answers. It shows the questions it is given by
   /api/questions, sends the member's choices to /api/submit, and shows what
   the Worker says. Everything is built with textContent, never innerHTML, so
   nothing a visitor types can become markup. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var data = null;          // { event, videos } from the Worker
  var who = null;           // { name, email, number }
  var STORE = 'ami-cpd-webinar-2026-11-26';

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'class') n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }

  // Browser storage is a convenience only, so a refusal to store is ignored.
  function remember(v) { try { localStorage.setItem(STORE, JSON.stringify(v)); } catch (e) {} }
  function recall() { try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { return null; } }

  // Read as text first, then parse, so a failure still says something.
  function call(path, body) {
    var opts = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {};
    return fetch(path, opts).then(function (res) {
      return res.text().then(function (t) {
        var j = null; try { j = JSON.parse(t); } catch (e) {}
        if (!j) throw new Error('The server gave an unexpected answer (' + res.status + '). Please try again.');
        j._status = res.status;
        return j;
      });
    });
  }

  var ready = call('/api/questions').then(function (j) { data = j; return j; });

  // Fill the form from last time, if this browser remembers it.
  var last = recall();
  if (last) { $('name').value = last.name || ''; $('email').value = last.email || ''; $('number').value = last.number || ''; }

  $('who').addEventListener('submit', function (e) {
    e.preventDefault();
    var err = $('whoerr'); err.textContent = '';
    var name = $('name').value.trim(), email = $('email').value.trim().toLowerCase(), number = $('number').value.trim();
    if (name.length < 2) { err.textContent = 'Please enter your full name.'; $('name').focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) { err.textContent = 'Please enter a valid email address.'; $('email').focus(); return; }
    if ($('website').value) return;   // a robot filled the hidden field
    $('go').disabled = true;
    who = { name: name, email: email, number: number };
    remember(who);
    Promise.all([ready, call('/api/status', { email: email })]).then(function (r) {
      if (r[1].error) throw new Error(r[1].error);
      draw(r[1].videos || {});
    }).catch(function (x) {
      err.textContent = x.message || 'Something went wrong. Please try again.';
    }).then(function () { $('go').disabled = false; });
  });

  function draw(status) {
    $('details').classList.add('hidden');
    var box = $('videos'); box.textContent = ''; box.classList.remove('hidden');

    var change = el('button', { type: 'button', class: 'ghost', text: 'Change' });
    change.addEventListener('click', function () {
      box.classList.add('hidden'); box.textContent = '';
      $('details').classList.remove('hidden'); $('name').focus();
    });
    box.appendChild(el('h2', { text: 'The recordings' }));
    box.appendChild(el('div', { class: 'who-line' }, [
      el('span', { text: 'Answering as ' + who.name + ' (' + who.email + ')' + (who.number ? ', membership number ' + who.number : '') }),
      change,
    ]));

    data.videos.forEach(function (v, i) { box.appendChild(card(v, i, status[v.id] || { attempts: 0, passed: false, left: data.event.maxAttempts })); });
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function badgeFor(s) {
    if (s.passed) return el('span', { class: 'badge pass', text: 'Passed, 1 point' });
    if (s.left === 0) return el('span', { class: 'badge used', text: 'Both attempts used' });
    if (s.attempts > 0) return el('span', { class: 'badge', text: '1 attempt left' });
    return el('span', { class: 'badge', text: '1 core point' });
  }

  function card(v, i, s) {
    var badge = badgeFor(s);
    var head = el('div', { class: 'vhead' }, [
      el('div', null, [
        el('h3', { text: (i + 1) + '. ' + v.title }),
        el('p', { class: 'by', text: v.speaker + ', ' + v.role }),
      ]),
      badge,
    ]);
    var player = el('div', { class: 'player' }, [
      el('iframe', {
        src: 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(v.youtube) + '?rel=0',
        title: v.title + ', ' + v.speaker,
        loading: 'lazy',
        allow: 'encrypted-media; picture-in-picture; fullscreen',
        allowfullscreen: '',
        referrerpolicy: 'strict-origin-when-cross-origin',
      }),
    ]);
    var body = el('div', { class: 'vbody' });
    var section = el('section', { class: 'video', id: 'v-' + v.id }, [head, player, body]);

    function settle(st) {
      var nb = badgeFor(st); head.replaceChild(nb, badge); badge = nb;
    }

    if (s.passed) {
      body.appendChild(el('div', { class: 'result pass' }, [el('b', { class: 'big', text: 'You have passed this one.' }),
        'The point has gone to the AMI office to add to your record.']));
      return section;
    }
    if (s.left === 0) {
      body.appendChild(el('div', { class: 'result fail' }, [el('b', { class: 'big', text: 'Both attempts have been used.' }),
        'If you think something has gone wrong, email the AMI office.']));
      return section;
    }
    body.appendChild(form(v, s, body, settle));
    return section;
  }

  function form(v, s, body, settle) {
    var f = el('form', { novalidate: '' });
    f.appendChild(el('p', { class: 'note', text: 'Watch the recording first, then answer all five questions. You need four right to pass.' }));
    v.questions.forEach(function (q, qi) {
      var name = v.id + '-q' + qi;
      var fs = el('fieldset', null, [el('legend', null, [el('span', { class: 'qnum', text: 'Q' + (qi + 1) + '.' }), q.q])]);
      q.opts.forEach(function (o, oi) {
        var id = name + '-' + oi;
        fs.appendChild(el('label', { class: 'option', for: id }, [
          el('input', { type: 'radio', name: name, id: id, value: String(oi) }), el('span', { text: o })]));
      });
      f.appendChild(el('div', { class: 'question' }, [fs]));
    });
    var btn = el('button', { type: 'submit', text: 'Submit my answers' });
    var msg = el('p', { class: 'err', role: 'alert' });
    f.appendChild(el('div', { class: 'row' }, [btn, el('span', { class: 'note',
      text: s.attempts > 0 ? 'This is your last attempt.' : 'You have two attempts.' })]));
    f.appendChild(msg);

    f.addEventListener('submit', function (e) {
      e.preventDefault(); msg.textContent = '';
      var answers = v.questions.map(function (q, qi) {
        var c = f.querySelector('input[name="' + v.id + '-q' + qi + '"]:checked');
        return c ? Number(c.value) : null;
      });
      var missing = answers.indexOf(null);
      if (missing !== -1) { msg.textContent = 'Please answer question ' + (missing + 1) + '.'; return; }
      btn.disabled = true; btn.textContent = 'Marking...';
      call('/api/submit', { name: who.name, email: who.email, number: who.number, video: v.id, answers: answers, website: '' })
        .then(function (r) {
          if (r.error) {
            if (r.status) { settle(r.status); }
            throw new Error(r.error);
          }
          settle(r.status);
          shown(r, v, s, body, settle, f);
        })
        .catch(function (x) {
          msg.textContent = x.message || 'Something went wrong. Please try again.';
          btn.disabled = false; btn.textContent = 'Submit my answers';
        });
    });
    return f;
  }

  function shown(r, v, s, body, settle, f) {
    body.textContent = '';
    var mail = r.mailed ? ' A copy of your result is on its way to ' + who.email + '.' : '';
    if (r.passed) {
      body.appendChild(el('div', { class: 'result pass' }, [
        el('b', { class: 'big', text: 'Passed: ' + r.score + ' out of ' + r.total + ' (' + r.percentage + '%)' }),
        'You have earned 1 core AMI CPD point. The AMI office has been told and will add it to your record.' + mail]));
      return;
    }
    var box = el('div', { class: 'result fail' }, [
      el('b', { class: 'big', text: 'Not passed: ' + r.score + ' out of ' + r.total + ' (' + r.percentage + '%)' })]);
    if (r.left > 0) {
      box.appendChild(document.createTextNode('You need four out of five. You have one more attempt: watch the recording again, then try the questions again.' + mail));
      var again = el('button', { type: 'button', class: 'ghost', text: 'Try again' });
      again.addEventListener('click', function () {
        body.textContent = '';
        body.appendChild(form(v, { attempts: 1, left: 1 }, body, settle));
        document.getElementById('v-' + v.id).scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      body.appendChild(box);
      body.appendChild(el('div', { class: 'row' }, [again]));
    } else {
      box.appendChild(document.createTextNode('That was your last attempt at this recording, so no point can be awarded for it.' + mail));
      body.appendChild(box);
    }
  }
})();
