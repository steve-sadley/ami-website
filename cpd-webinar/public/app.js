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
    if (data.event.closed) {
      $('whoerr').textContent = 'This closed on ' + data.event.closesText + ', so no more points can be earned here.';
      return;
    }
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

    states = {};
    data.videos.forEach(function (v) { states[v.id] = status[v.id] || { attempts: 0, passed: false, left: data.event.maxAttempts }; });
    tally = el('p', { class: 'tally-head', 'aria-live': 'polite' });
    tabs = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'The three recordings' });
    var panels = el('div', { class: 'panels' });
    box.appendChild(tally); box.appendChild(tabs); box.appendChild(panels);
    cards = {};
    data.videos.forEach(function (v, i) { panels.appendChild(card(v, i, states[v.id])); });
    drawTally();
    // Show the first one still to do, or the first of all if every one is done.
    var next = data.videos.filter(function (v) { return !states[v.id].passed && states[v.id].left > 0; })[0] || data.videos[0];
    openCard(next.id, false);
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* The three recordings sit side by side as tabs, one showing at a time.
     Changing tab pauses the video that was playing, so two talks never play
     at once. Left and right arrow keys move between tabs. */
  var states = {}, cards = {}, tally = null, tabs = null;

  function drawTally() {
    var n = data.videos.length;
    var got = data.videos.filter(function (v) { return states[v.id].passed; }).length;
    tally.textContent = '';
    tally.appendChild(el('b', { text: 'Your progress: ' + got + ' of ' + n + ' points earned. ' }));
    tally.appendChild(document.createTextNode(got === n ? 'All three done, thank you.' : 'Choose a recording below.'));
    data.videos.forEach(function (v) { if (cards[v.id]) cards[v.id].mark(states[v.id]); });
  }

  function openCard(id, scroll) {
    Object.keys(cards).forEach(function (k) { cards[k].set(k === id); });
    if (scroll) tabs.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function badgeFor(s) {
    if (s.passed) return el('span', { class: 'badge pass', text: 'Passed, 1 point' });
    if (s.left === 0) return el('span', { class: 'badge used', text: 'Both attempts used' });
    if (s.attempts > 0) return el('span', { class: 'badge', text: '1 attempt left' });
    return el('span', { class: 'badge', text: '1 core point' });
  }

  function card(v, i, s) {
    var badge = badgeFor(s);
    var n = data.videos.length;

    // The tab: number or tick, speaker, and where they are with it.
    var dot = el('span', { class: 'dot' });
    var tabState = el('span', { class: 'tstate' });
    var tab = el('button', { type: 'button', role: 'tab', class: 'tab', id: 't-' + v.id,
                             'aria-selected': 'false', 'aria-controls': 'p-' + v.id, tabindex: '-1' }, [
      dot, el('span', { class: 'tlabel' }, [el('span', { class: 'tname', text: v.speaker }), tabState]),
    ]);
    tab.addEventListener('click', function () { openCard(v.id, false); });
    tab.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      var to = data.videos[(i + d + n) % n].id;
      openCard(to, false); document.getElementById('t-' + to).focus();
    });
    tabs.appendChild(tab);

    var head = el('div', { class: 'vhead' }, [
      el('div', { class: 'vtext' }, [
        el('span', { class: 'eyebrow', text: 'Recording ' + (i + 1) + ' of ' + n }),
        el('h3', { class: 'vtitle', text: v.title }),
        el('span', { class: 'by', text: v.speaker + ', ' + v.role }),
      ]),
      badge,
    ]);
    var slot = el('div', { id: 'yt-' + v.id });
    var player = el('div', { class: 'player' }, [slot]);
    var body = el('div', { class: 'vbody' });
    var section = el('section', { class: 'video', id: 'v-' + v.id }, [head, player, body]);
    var panel = el('div', { role: 'tabpanel', id: 'p-' + v.id, 'aria-labelledby': 't-' + v.id, hidden: '' }, [section]);
    var tracker = watch(v, slot, s.attempts > 0 || s.passed);
    cards[v.id] = {
      set: function (on) {
        panel.hidden = !on;
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.tabIndex = on ? 0 : -1;
        if (!on) tracker.pause();
      },
      mark: function (st) {
        tab.classList.toggle('done', !!st.passed);
        tab.classList.toggle('used', !st.passed && st.left === 0);
        dot.textContent = st.passed ? '\u2713' : String(i + 1);
        tabState.textContent = st.passed ? 'Passed, 1 point' : st.left === 0 ? 'Attempts used' :
                               st.attempts > 0 ? '1 attempt left' : '1 core point';
      },
    };

    function settle(st) {
      var nb = badgeFor(st); badge.parentNode.replaceChild(nb, badge); badge = nb;
      states[v.id] = st; drawTally();
    }

    if (s.passed) {
      body.appendChild(el('div', { class: 'result pass' }, [el('b', { class: 'big', text: 'You have passed this one.' }),
        'The point has gone to the AMI office to add to your record.']));
      return panel;
    }
    if (s.left === 0) {
      body.appendChild(el('div', { class: 'result fail' }, [el('b', { class: 'big', text: 'Both attempts have been used.' }),
        'If you think something has gone wrong, email the AMI office.']));
      return panel;
    }
    body.appendChild(form(v, s, body, settle, tracker));
    return panel;
  }

  /* ---------------------------------------------------------------------
     Watching. The questions stay locked until the WHOLE recording has been
     played (Steve, 29 November 2026). Each second is counted once, so
     skipping ahead or playing the same minute twice does not add up to
     more. The player is read four times a second and the stretch since the
     last reading is counted only when it is short, which is ordinary
     playback at any speed; a jump means a seek and counts nothing.
     SLACK allows the last few seconds, which a player often never reports. Progress is kept in this browser, per email
     and recording, so a member can stop and come back.

     This is a gate in the browser, not proof: it stops people answering
     without watching, which is what it is for.
     --------------------------------------------------------------------- */
  var SLACK = 3;   // seconds
  var api = null;
  function youtubeApi() {
    if (api) return api;
    api = new Promise(function (resolve, reject) {
      if (window.YT && window.YT.Player) return resolve(window.YT);
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () { if (prev) prev(); resolve(window.YT); };
      var t = document.createElement('script');
      t.src = 'https://www.youtube.com/iframe_api';
      t.onerror = function () { reject(new Error('blocked')); };
      document.head.appendChild(t);
      setTimeout(function () { reject(new Error('timeout')); }, 20000);
    });
    return api;
  }

  function watch(v, slot, already) {
    var key = STORE + ':watched:' + who.email + ':' + v.id;
    var saved = null; try { saved = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) {}
    var seen = new Set(saved && saved.s || []);
    var open = already || !!(saved && saved.open);
    var duration = (saved && saved.d) || 0;
    var listeners = [], yp = null;
    var t = {
      open: function () { return open; },
      share: function () { return duration ? Math.min(seen.size / Math.max(Math.floor(duration) - SLACK, 1), 1) : 0; },
      on: function (fn) { listeners.push(fn); fn(t); },
      pause: function () { try { if (yp && yp.pauseVideo) yp.pauseVideo(); } catch (e) {} },
      failed: false,
    };
    function tell() { listeners.forEach(function (fn) { fn(t); }); }
    function keep() {
      try { localStorage.setItem(key, JSON.stringify({ s: Array.from(seen), d: duration, open: open })); } catch (e) {}
    }

    youtubeApi().then(function (YT) {
      var p = yp = new YT.Player(slot, {
        host: 'https://www.youtube-nocookie.com',
        videoId: v.youtube,
        playerVars: { rel: 0, playsinline: 1, origin: location.origin },
        events: {
          onReady: function () {
            var f = p.getIframe && p.getIframe();
            if (f) f.setAttribute('title', v.title + ', ' + v.speaker);
            duration = p.getDuration() || duration; tell();
          },
        },
      });
      var tick = 0, last = null;
      setInterval(function () {
        if (!p.getPlayerState || p.getPlayerState() !== 1) { last = null; return; }   // 1 is playing
        duration = p.getDuration() || duration;
        var now = p.getCurrentTime();
        var end = Math.ceil(duration || Infinity);
        if (last !== null && now > last && now - last <= 2.5) {
          for (var x = Math.floor(last); x <= Math.floor(now); x++) if (x < end) seen.add(x);
        } else if (now < end) {
          seen.add(Math.floor(now));
        }
        last = now;
        if (!open && duration && seen.size >= Math.floor(duration) - SLACK) open = true;
        if (++tick % 20 === 0 || open) keep();
        if (tick % 4 === 0 || open) tell();
      }, 250);
    }).catch(function () { t.failed = true; tell(); });
    return t;
  }

  function form(v, s, body, settle, tracker) {
    var f = el('form', { novalidate: '' });
    var gate = el('div', { class: 'gate' });
    var bar = el('div', { class: 'bar' }, [el('span')]);
    var said = el('p', { class: 'note' });
    gate.appendChild(said); gate.appendChild(bar);
    f.appendChild(gate);
    var inner = el('fieldset', { class: 'qs' });
    f.appendChild(inner);
    v.questions.forEach(function (q, qi) {
      var name = v.id + '-q' + qi;
      var fs = el('fieldset', null, [el('legend', null, [el('span', { class: 'qnum', text: 'Q' + (qi + 1) + '.' }), q.q])]);
      q.opts.forEach(function (o, oi) {
        var id = name + '-' + oi;
        fs.appendChild(el('label', { class: 'option', for: id }, [
          el('input', { type: 'radio', name: name, id: id, value: String(oi) }), el('span', { text: o })]));
      });
      inner.appendChild(el('div', { class: 'question' }, [fs]));
    });
    var btn = el('button', { type: 'submit', text: 'Submit my answers' });
    var msg = el('p', { class: 'err', role: 'alert' });
    inner.appendChild(el('div', { class: 'row' }, [btn, el('span', { class: 'note',
      text: s.attempts > 0 ? 'This is your last attempt.' : 'You have two attempts.' })]));
    inner.appendChild(msg);

    // The questions are HIDDEN, not just greyed out, until the whole recording
    // has played (Steve, 29 November 2026): the page is then just the video
    // and how far through it they are. When they open during this visit, the
    // page moves down to the first question.
    var wasOpen = null;
    tracker.on(function (t) {
      var open = t.open();
      inner.disabled = !open;
      inner.hidden = !open;
      if (open && wasOpen === false) {
        setTimeout(function () { inner.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
      }
      wasOpen = open;
      bar.firstChild.style.width = Math.round(t.share() * 100) + '%';
      if (open) {
        gate.classList.add('done');
        said.textContent = 'Thank you for watching. Answer all five questions below; you need four right to pass.';
      } else if (t.failed) {
        said.textContent = 'The video player could not load, so the questions cannot open. YouTube may be blocked on this network: please try another device or network, or email matthew.boulton@ami.uk.com.';
      } else {
        said.textContent = 'Five questions will appear here once you have watched the whole recording. You can pause and come back later on this device. Watched so far: ' +
          Math.round(t.share() * 100) + '%.';
      }
    });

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
          shown(r, v, s, body, settle, f, tracker);
        })
        .catch(function (x) {
          msg.textContent = x.message || 'Something went wrong. Please try again.';
          btn.disabled = false; btn.textContent = 'Submit my answers';
        });
    });
    return f;
  }

  function shown(r, v, s, body, settle, f, tracker) {
    body.textContent = '';
    var mail = r.mailed ? ' A copy of your result is on its way to ' + who.email + '.' : '';
    if (r.passed) {
      body.appendChild(el('div', { class: 'result pass' }, [
        el('b', { class: 'big', text: 'Passed: ' + r.score + ' out of ' + r.total + ' (' + r.percentage + '%)' }),
        'You have earned 1 core AMI CPD point. The AMI office has been told and will add it to your record.' + mail]));
      var next = data.videos.filter(function (x) { return x.id !== v.id && !states[x.id].passed && states[x.id].left > 0; })[0];
      if (next) {
        var go = el('button', { type: 'button', text: 'Go to the next recording: ' + next.speaker });
        go.addEventListener('click', function () { openCard(next.id, true); });
        body.appendChild(el('div', { class: 'row' }, [go]));
      }
      return;
    }
    var box = el('div', { class: 'result fail' }, [
      el('b', { class: 'big', text: 'Not passed: ' + r.score + ' out of ' + r.total + ' (' + r.percentage + '%)' })]);
    if (r.left > 0) {
      box.appendChild(document.createTextNode('You need four out of five. You have one more attempt: watch the recording again, then try the questions again.' + mail));
      var again = el('button', { type: 'button', class: 'ghost', text: 'Try again' });
      again.addEventListener('click', function () {
        body.textContent = '';
        body.appendChild(form(v, { attempts: 1, left: 1 }, body, settle, tracker));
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
