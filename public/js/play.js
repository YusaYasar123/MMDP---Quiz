(function () {
  'use strict';
  const { esc, starfield, rocketSVG, planet, planetHTML, engineerSVG, SKINS } = window.Space;
  const $ = (id) => document.getElementById(id);
  const sky = starfield($('stars'), { density: 0.8 });
  const socket = io({ transports: ['websocket', 'polling'] });
  const LS = 'mmdpPlayer';

  const COLORS = ['#e94560', '#ff8a00', '#ffd23f', '#3ef0a0', '#00c2a8', '#2bb3ff', '#3d5afe', '#8e44ff', '#ff4fa3', '#f5f5f5', '#9aa3b5', '#2d3436', '#8d6e63', '#000000'];
  const PATTERNS = [['plain', 'Ohne'], ['stripes', 'Streifen'], ['dots', 'Punkte'], ['checker', 'Karo'], ['zigzag', 'Zickzack'], ['stars', 'Sterne'], ['rings', 'Ringe']];
  const SHAPES = ['classic', 'shuttle', 'retro'];
  const PILOTS = window.Space.PILOTS;
  const SHAPE_ICONS = ['▲', '◆', '●', '■'];

  let me = null;               // Spielerzustand vom Server
  let joined = false;
  let avatar = randomAvatar();
  let settings = {};
  let currentQ = null;
  let qTick = null;
  let place = null;
  let pendingTimers = [];

  const later = (fn, ms) => { const t = setTimeout(fn, ms); pendingTimers.push(t); return t; };
  const clearLater = () => { pendingTimers.forEach(clearTimeout); pendingTimers = []; };

  function randomAvatar() {
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const body = pick(COLORS.slice(0, 9));
    let accent = pick(['#f5f5f5', '#ffd23f', '#2d3436', '#2bb3ff', '#ff4fa3']);
    if (accent === body) accent = '#f5f5f5';
    return { body, accent, pattern: pick(PATTERNS)[0], shape: pick(SHAPES), pilot: pick(PILOTS)[0], skin: Math.floor(Math.random() * 4) };
  }

  // ------------------------------------------------------------ Ansichten
  function show(name) {
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('hidden', v.id !== 'v-' + name));
    $('hud').classList.toggle('hidden', !['question', 'feedback', 'repeat', 'finished'].includes(name));
  }

  function setHud() {
    if (!me) return;
    $('hudName').textContent = me.name;
    $('hudScore').textContent = me.score || 0;
  }

  function setPlace(p, of) {
    const el = $('hudPlace');
    const txt = `Platz ${p} / ${of}`;
    if (place !== null && p < place) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
    place = p; el.textContent = txt;
    if ($('finPlace')) $('finPlace').textContent = p + '.';
  }

  // ------------------------------------------------------------ Verbindung
  socket.on('connect', () => {
    $('conn').classList.add('hidden');
    const saved = JSON.parse(localStorage.getItem(LS) || 'null');
    if (saved && saved.id) {
      socket.emit('player:rejoin', { id: saved.id }, (st) => {
        if (st) { joined = true; applyState(st, true); }
        else { localStorage.removeItem(LS); joined = false; if (saved.avatar) avatar = saved.avatar; startJoin(saved.name); }
      });
    } else if (!joined) startJoin();
  });
  socket.on('disconnect', () => { if (joined) $('conn').classList.remove('hidden'); });

  function applyState(st, fromRejoin) {
    me = st; settings = st.settings; avatar = st.avatar;
    localStorage.setItem(LS, JSON.stringify({ id: st.id, name: st.name, avatar: st.avatar }));
    setHud();
    if (st.place) setPlace(st.place, st.of);
    if (st.phase === 'lobby') { clearLater(); showWait(); }
    else if (st.phase === 'podium') showPodium(st.podium || []);
    else if (st.phase === 'countdown') showWait();
    else if (fromRejoin && st.finished) showFinished({ score: st.score });
  }

  socket.on('state', (st) => { place = null; applyState(st); });
  socket.on('place', ({ place: p, of, score }) => { setPlace(p, of); if (me) { me.score = score; setHud(); } });
  socket.on('kicked', (info) => {
    joined = false; localStorage.removeItem(LS);
    $('kickedTitle').textContent = 'Verbindung beendet';
    $('kickedMsg').textContent = info && info.reason === 'other-device' ? 'Du spielst jetzt auf einem anderen Gerät/Tab weiter.' : 'Du wurdest von Mission Control aus dem Spiel entfernt.';
    show('kicked');
  });

  // ------------------------------------------------------------ Beitreten
  function startJoin(name) {
    $('logoRocket').innerHTML = rocketSVG(avatar, 'thrust bob');
    if (name) $('nameInput').value = name;
    show('join');
  }
  $('joinForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!$('nameInput').value.trim()) return;
    buildBuilder(); show('build');
  });

  function buildBuilder() {
    const chipRow = (id, items, render, key) => {
      const row = $(id); row.innerHTML = '';
      items.forEach((it) => {
        const val = Array.isArray(it) ? it[0] : it;
        const isNum = typeof val === 'number';
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'chip' + (key === 'pattern' ? ' pat' : '');
        b.innerHTML = render(it); b.dataset.val = val;
        if (Array.isArray(it)) b.title = it[1];
        b.onclick = () => { avatar[key] = isNum ? Number(val) : val; updateBuilder(); };
        row.appendChild(b);
      });
    };
    chipRow('optShape', SHAPES, (s) => rocketSVG(Object.assign({}, avatar, { shape: s })), 'shape');
    chipRow('optBody', COLORS, (c) => `<span style="display:block;width:100%;height:100%;border-radius:50%;background:${c}"></span>`, 'body');
    chipRow('optAccent', COLORS, (c) => `<span style="display:block;width:100%;height:100%;border-radius:50%;background:${c}"></span>`, 'accent');
    chipRow('optPattern', PATTERNS, ([p]) => patternSwatch(p), 'pattern');
    chipRow('optPilot', PILOTS, ([p]) => engineerSVG(p, avatar.skin), 'pilot');
    chipRow('optSkin', SKINS.map((c, i) => [i, c]), ([, c]) => `<span style="display:block;width:100%;height:100%;border-radius:50%;background:${c}"></span>`, 'skin');
    updateBuilder();
  }

  function patternSwatch(p) { return window.Space.patternSwatch(p, avatar.body, avatar.accent); }

  function updateBuilder() {
    $('preview').innerHTML = rocketSVG(avatar, 'thrust');
    $('pilotBig').innerHTML = engineerSVG(avatar.pilot, avatar.skin);
    const mark = (id, val) => [...$(id).children].forEach((c) => c.classList.toggle('sel', c.dataset.val === val));
    mark('optShape', avatar.shape); mark('optBody', avatar.body); mark('optAccent', avatar.accent); mark('optPattern', avatar.pattern); mark('optPilot', avatar.pilot); mark('optSkin', String(avatar.skin));
    const pn = PILOTS.find((x) => x[0] === avatar.pilot); $('pilotName').textContent = pn ? 'Pilot: ' + pn[1] : '';
    [...$('optPilot').children].forEach((c) => { c.innerHTML = engineerSVG(c.dataset.val, avatar.skin); });
    // Formen- und Muster-Vorschau in aktuellen Farben
    [...$('optShape').children].forEach((c) => { c.innerHTML = rocketSVG(Object.assign({}, avatar, { shape: c.dataset.val })); });
    [...$('optPattern').children].forEach((c) => { c.innerHTML = patternSwatch(c.dataset.val); });
  }

  $('randomBtn').onclick = () => { avatar = randomAvatar(); updateBuilder(); };
  $('boardBtn').onclick = () => {
    const name = $('nameInput').value.trim();
    $('boardBtn').disabled = true;
    if (joined) {
      socket.emit('player:update', { name, avatar });
      $('boardBtn').disabled = false;
      showWait();
      return;
    }
    socket.emit('player:join', { name, avatar }, (st) => {
      $('boardBtn').disabled = false;
      joined = true; applyState(st);
      if (st.phase === 'playing') showLaunch();
    });
  };
  $('editBtn').onclick = () => { buildBuilder(); show('build'); };

  function showWait() {
    if (!me) return;
    $('waitRocket').innerHTML = rocketSVG(me.avatar);
    $('waitName').textContent = me.name;
    show('wait');
  }

  // ------------------------------------------------------------ Verlassen
  function askLeave() { $('leaveDlg').classList.remove('hidden'); }
  ['hudLeave', 'waitLeave', 'finLeave'].forEach((id) => { $(id).onclick = askLeave; });
  $('leaveNo').onclick = () => $('leaveDlg').classList.add('hidden');
  $('leaveYes').onclick = () => {
    $('leaveDlg').classList.add('hidden');
    socket.emit('player:leave');
    clearLater(); clearInterval(qTick);
    joined = false; me = null; place = null; currentQ = null;
    localStorage.removeItem(LS);
    $('kickedTitle').textContent = 'Du hast das Spiel verlassen 👋';
    $('kickedMsg').textContent = 'Danke fürs Mitfliegen! Du kannst jederzeit wieder einsteigen.';
    show('kicked');
  };

  // Tastatur (PC): 1-4 bzw. W/F
  document.addEventListener('keydown', (e) => {
    if ($('v-question').classList.contains('hidden') || !currentQ) return;
    let i = ['1', '2', '3', '4'].indexOf(e.key);
    if (currentQ.type === 'tf') { if (e.key.toLowerCase() === 'w') i = 0; if (e.key.toLowerCase() === 'f') i = 1; }
    const b = document.querySelector(`.ans[data-i="${i}"]`);
    if (b) b.click();
  });

  // ------------------------------------------------------------ Countdown
  socket.on('game:countdown', ({ ms, launchMs }) => {
    if (!joined) return;
    clearLater(); place = null;
    if (me) { me.score = 0; me.progress = 0; setHud(); }
    show('countdown');
    $('cdRocket').className = 'cd-rocket';
    $('cdRocket').innerHTML = rocketSVG(me.avatar);
    let n = Math.round(ms / 1000);
    const tick = () => {
      const el = $('cdNum');
      el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
      if (n > 0) {
        el.textContent = n;
        if (n === 1) $('cdRocket').classList.add('thrust');
        if (navigator.vibrate) navigator.vibrate(40);
        n--; later(tick, 1000);
      } else {
        el.textContent = '🚀';
        showLaunchAnim(launchMs);
      }
    };
    tick();
  });

  function showLaunchAnim(launchMs) {
    $('cdRocket').classList.add('go', 'thrust');
    const t0 = performance.now();
    const accel = (t) => { const k = (t - t0) / launchMs; sky.boost = 1 + Math.min(1, k) * 20; if (k < 1) requestAnimationFrame(accel); else sky.boost = 1; };
    requestAnimationFrame(accel);
  }

  function showLaunch() {
    show('countdown'); $('cdNum').textContent = '🚀';
    $('cdRocket').className = 'cd-rocket'; $('cdRocket').innerHTML = rocketSVG(me.avatar);
    showLaunchAnim(2400);
  }

  // ------------------------------------------------------------ Fragen
  socket.on('question', (q) => {
    if (!joined) return;
    clearLater();
    currentQ = q;
    if (me) me.progress = q.progress;
    show('question');
    $('qLabel').textContent = q.repeat ? `🔧 Reparatur · noch ${q.remainingRepeat}` : `Frage ${q.number} / ${q.total}`;
    const qt = $('qText');
    qt.textContent = q.question;
    qt.classList.toggle('repeat', q.repeat);
    qt.style.animation = 'none'; void qt.offsetWidth; qt.style.animation = '';
    $('qWait').classList.add('hidden');
    const box = $('answers');
    box.className = 'answers' + (q.type === 'tf' ? ' tf' : '') + (q.type !== 'tf' && q.answers.some((a) => a.length > 38) ? ' long' : '');
    box.innerHTML = q.answers.map((a, i) => {
      const icon = q.type === 'tf' ? (i === 0 ? '✔' : '✘') : SHAPE_ICONS[i];
      const cls = q.type === 'tf' ? (i === 0 ? 'c3' : 'c0') : 'c' + i;
      return `<button class="ans ${cls}" data-i="${i}"><span class="sh">${icon}</span><span>${esc(a)}</span></button>`;
    }).join('');
    box.querySelectorAll('.ans').forEach((b) => { b.onclick = () => answer(Number(b.dataset.i), b); });
    // Timer
    const bar = $('timerBar');
    const frac = q.remainingMs / q.durationMs;
    bar.style.transition = 'none'; bar.style.transform = `scaleX(${frac})`; void bar.offsetWidth;
    bar.style.transition = `transform ${q.remainingMs}ms linear`; bar.style.transform = 'scaleX(0)';
    const end = Date.now() + q.remainingMs;
    clearInterval(qTick);
    const secs = $('qSecs');
    const upd = () => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      secs.textContent = s; secs.classList.toggle('low', s <= 5 && s > 0);
      if (s <= 0) { clearInterval(qTick); lock(null); $('qWait').textContent = '⏳ Zeit abgelaufen …'; $('qWait').classList.remove('hidden'); }
    };
    upd(); qTick = setInterval(upd, 200);
  });

  function lock(btn) {
    const box = $('answers');
    if (box.classList.contains('locked')) return false;
    box.classList.add('locked');
    if (btn) btn.classList.add('picked');
    return true;
  }

  function answer(i, btn) {
    if (!currentQ || !lock(btn)) return;
    if (navigator.vibrate) navigator.vibrate(25);
    socket.emit('player:answer', { qIdx: currentQ.qIdx, choice: i });
    $('qWait').textContent = 'Antwort gefunkt … 📡';
    $('qWait').classList.remove('hidden');
  }

  // ------------------------------------------------------------ Ergebnis & Animationen
  socket.on('answer:result', (r) => {
    if (!joined) return;
    clearInterval(qTick); clearLater();
    const bar = $('timerBar'); bar.style.transition = 'none';
    if (me) { me.score = r.score; me.progress = r.progress; setHud(); }
    const from = r.correct ? r.progress - 1 : r.progress;
    show('feedback');
    setupScene(from);
    const title = $('fbTitle'), sub = $('fbSub'), pts = $('fbPoints'), rev = $('fbReveal');
    title.className = r.correct ? 'good' : 'bad';
    pts.textContent = ''; pts.style.animation = 'none';
    rev.classList.add('hidden');
    const dest = planet(from + 1).name;
    let wait;
    if (r.correct) {
      title.textContent = r.repeat ? 'Repariert! 🔧✅' : 'Richtig! 🎉';
      sub.textContent = `Kurs auf ${dest} …`;
      flyTo(() => {
        sub.textContent = `🚩 Kolonie auf ${dest} gegründet!`;
        if (!r.repeat) { pts.textContent = '+' + r.points; void pts.offsetWidth; pts.style.animation = ''; }
      });
      if (r.explanation) { rev.innerHTML = '💡 ' + esc(r.explanation); later(() => rev.classList.remove('hidden'), 2300); }
      wait = r.explanation ? 5200 : 3800;
    } else {
      const asteroid = !r.timeout && Math.random() < 0.55;
      title.textContent = r.timeout ? 'Zeit abgelaufen! ⛽' : asteroid ? 'Asteroiden-Treffer! ☄️' : 'Triebwerksschaden! 💥';
      sub.textContent = r.repeat ? 'Nochmal reparieren, die Frage kommt wieder.' : 'Keine Punkte. Die Frage kommt in der Reparatur-Runde wieder.';
      if (navigator.vibrate) navigator.vibrate([80, 60, 160]);
      if (asteroid) asteroidHit(); else engineFail(r.timeout);
      if (r.correctAnswer) {
        rev.innerHTML = `Richtige Antwort: <b>${esc(r.correctAnswer)}</b>${r.explanation ? '<br>💡 ' + esc(r.explanation) : ''}`;
        later(() => rev.classList.remove('hidden'), 1800);
        wait = 7000;
      } else wait = 3600;
    }
    later(() => socket.emit('player:ready'), wait);
  });

  let geo = null;
  function setupScene(from) {
    const scene = $('scene');
    scene.querySelectorAll('.sc-flag,.asteroid,.particle,.smoke').forEach((e) => e.remove());
    const sw = scene.clientWidth;
    const sa = Math.round(Math.min(130, sw * 0.32)), sb = Math.round(Math.min(105, sw * 0.26));
    $('plA').innerHTML = planetHTML(from, sa, 'spin');
    $('plB').innerHTML = planetHTML(from + 1, sb, 'spin');
    const rk = $('scRocket');
    rk.innerHTML = rocketSVG(me.avatar);
    rk.getAnimations().forEach((a) => a.cancel());
    const sr = scene.getBoundingClientRect();
    const a = $('plA').getBoundingClientRect(), b = $('plB').getBoundingClientRect();
    const rw = rk.offsetWidth, rh = rw * 1.68;
    const ax = a.left - sr.left + a.width / 2 - rw / 2, ay = a.top - sr.top - rh * 0.86;
    const bx = b.left - sr.left + b.width / 2 - rw / 2, by = b.top - sr.top - rh * 0.86;
    geo = { ax, ay, bx, by, rw, rh, scene, sr, b, bTop: b.top - sr.top, bCx: b.left - sr.left + b.width / 2 };
    rk.style.transform = `translate(${ax}px, ${ay}px)`;
  }

  const T = (x, y, r = 0, s = 1) => `translate(${x}px, ${y}px) rotate(${r}deg) scale(${s})`;

  function flyTo(onLand) {
    const { ax, ay, bx, by } = geo;
    const rk = $('scRocket');
    rk.classList.add('thrust');
    const dx = bx - ax, dy = by - ay;
    const anim = rk.animate([
      { transform: T(ax, ay, 0) },
      { transform: T(ax + 1, ay - 12, 0), offset: 0.12 },
      { transform: T(ax + dx * 0.15, ay - 70, 18), offset: 0.3 },
      { transform: T(ax + dx * 0.55, ay + dy * 0.75 - 70, 58), offset: 0.6 },
      { transform: T(bx - 10, by - 40, 20), offset: 0.85 },
      { transform: T(bx, by, 0) },
    ], { duration: 2100, easing: 'ease-in-out', fill: 'forwards' });
    sky.boost = 4; later(() => { sky.boost = 1; }, 1600);
    anim.onfinish = () => {
      rk.classList.remove('thrust');
      const flag = document.createElement('div');
      flag.className = 'sc-flag'; flag.textContent = '🚩';
      flag.style.left = geo.bCx + geo.rw * 0.35 + 'px'; flag.style.top = geo.bTop - 28 + 'px';
      geo.scene.appendChild(flag);
      burst(geo.bCx, geo.bTop, ['#ffd54a', '#3ef0a0', '#4de1ff', '#ffffff'], 26, 90);
      if (onLand) onLand();
    };
  }

  function asteroidHit() {
    const { ax, ay, scene } = geo;
    const rk = $('scRocket');
    rk.classList.add('thrust');
    const hitX = ax + 20, hitY = ay - 90;
    rk.animate([
      { transform: T(ax, ay) },
      { transform: T(ax + 6, ay - 50, 8), offset: 0.55 },
      { transform: T(hitX, hitY, 14) },
    ], { duration: 950, easing: 'ease-in', fill: 'forwards' }).onfinish = () => {
      rk.classList.remove('thrust');
      flash('rgba(255,80,60,.8)');
      $('v-feedback').classList.add('shake'); later(() => $('v-feedback').classList.remove('shake'), 500);
      burst(hitX + geo.rw / 2, hitY + geo.rh * 0.4, ['#ff5468', '#ff9f1c', '#ffd54a', '#ffffff'], 34, 120);
      rk.animate([
        { transform: T(hitX, hitY, 14) },
        { transform: T(hitX - 30, hitY - 20, 200), offset: 0.3 },
        { transform: T(ax - 8, ay - 10, 520), offset: 0.85 },
        { transform: T(ax, ay, 540) },
      ], { duration: 1500, easing: 'ease-in', fill: 'forwards' }).onfinish = () => {
        rk.animate([{ transform: T(ax, ay, 540) }, { transform: T(ax, ay, 520) }, { transform: T(ax, ay, 540) }], { duration: 400, fill: 'forwards' });
        smokeTrail(ax + geo.rw / 2, ay + geo.rh * 0.6, 8);
      };
      smokeTrail(hitX + geo.rw / 2, hitY + geo.rh * 0.5, 6);
    };
    // Asteroid
    const as = document.createElement('div'); as.className = 'asteroid'; scene.appendChild(as);
    const sx = scene.clientWidth + 40, sy = -80;
    as.animate([
      { transform: `translate(${sx}px, ${sy}px) rotate(0deg)` },
      { transform: `translate(${hitX + 30}px, ${hitY + 10}px) rotate(260deg)` },
    ], { duration: 950, easing: 'linear', fill: 'forwards' }).onfinish = () => {
      as.animate([
        { transform: `translate(${hitX + 30}px, ${hitY + 10}px) rotate(260deg)`, opacity: 1 },
        { transform: `translate(${-120}px, ${hitY + 160}px) rotate(500deg)`, opacity: 0 },
      ], { duration: 900, easing: 'ease-out', fill: 'forwards' });
    };
  }

  function engineFail(timeout) {
    const { ax, ay } = geo;
    const rk = $('scRocket');
    rk.classList.add('thrust');
    const top = ay - 85;
    rk.animate([
      { transform: T(ax, ay) },
      { transform: T(ax + 3, ay - 40, 4), offset: 0.5 },
      { transform: T(ax, top, -3) },
    ], { duration: 1000, easing: 'ease-out', fill: 'forwards' }).onfinish = () => {
      // Stottern
      let k = 0;
      const sput = setInterval(() => { rk.classList.toggle('thrust'); if (++k > 6) { clearInterval(sput); rk.classList.remove('thrust'); } }, 110);
      smokeTrail(ax + geo.rw / 2, top + geo.rh * 0.9, timeout ? 5 : 9, timeout ? '#c9ced9' : '#555');
      if (!timeout) { burst(ax + geo.rw / 2, top + geo.rh * 0.95, ['#ff9f1c', '#ff5468', '#ffd54a'], 16, 60); flash('rgba(255,120,40,.5)'); }
      rk.animate([
        { transform: T(ax, top, -3) },
        { transform: T(ax + 6, top - 8, 12), offset: 0.25 },
        { transform: T(ax - 6, top + 30, -22), offset: 0.6 },
        { transform: T(ax, ay, 8), offset: 0.88 },
        { transform: T(ax, ay, 0) },
      ], { duration: 1500, delay: 700, easing: 'ease-in', fill: 'forwards' }).onfinish = () => {
        $('v-feedback').classList.add('shake'); later(() => $('v-feedback').classList.remove('shake'), 500);
        smokeTrail(ax + geo.rw / 2, ay + geo.rh * 0.85, 6);
      };
    };
  }

  function burst(x, y, colors, n, dist) {
    for (let i = 0; i < n; i++) {
      const p = document.createElement('div'); p.className = 'particle';
      const c = colors[i % colors.length];
      p.style.background = c; p.style.boxShadow = `0 0 8px ${c}`;
      p.style.left = x + 'px'; p.style.top = y + 'px';
      geo.scene.appendChild(p);
      const ang = Math.random() * Math.PI * 2, d = dist * (0.4 + Math.random() * 0.8);
      p.animate([
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
        { transform: `translate(${Math.cos(ang) * d - 4}px, ${Math.sin(ang) * d - 4}px) scale(.2)`, opacity: 0 },
      ], { duration: 700 + Math.random() * 500, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'forwards' }).onfinish = () => p.remove();
    }
  }

  function smokeTrail(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      later(() => {
        const s = document.createElement('div'); s.className = 'smoke';
        if (color) s.style.background = `radial-gradient(circle, ${color}, transparent 70%)`;
        s.style.left = x - 13 + (Math.random() * 16 - 8) + 'px'; s.style.top = y - 13 + 'px';
        geo.scene.appendChild(s);
        s.animate([
          { transform: 'scale(.4)', opacity: .9 },
          { transform: `translate(${Math.random() * 40 - 20}px, ${-60 - Math.random() * 40}px) scale(2.4)`, opacity: 0 },
        ], { duration: 1400, easing: 'ease-out', fill: 'forwards' }).onfinish = () => s.remove();
      }, i * 120);
    }
  }

  function flash(color) {
    const f = document.createElement('div'); f.className = 'flash'; f.style.background = color;
    document.body.appendChild(f); setTimeout(() => f.remove(), 600);
  }

  // ------------------------------------------------------------ Reparatur / Ende
  socket.on('repeat:intro', ({ count }) => {
    clearLater();
    $('repeatCount').textContent = count;
    show('repeat');
    later(() => socket.emit('player:ready'), 4200);
  });

  socket.on('player:finished', (info) => showFinished(info));

  function showFinished({ score, correctMain }) {
    clearLater(); clearInterval(qTick);
    show('finished');
    const total = settings.total || 0;
    $('finScore').textContent = score;
    if (place) $('finPlace').textContent = place + '.';
    $('finFirst').textContent = correctMain !== undefined ? `${correctMain}/${total}` : '–';
    $('finPlanet').innerHTML = planetHTML(total, 140, 'spin');
    $('finRocket').innerHTML = rocketSVG(me.avatar);
  }

  socket.on('game:podium', ({ ranking }) => showPodium(ranking));
  function showPodium(ranking) {
    clearLater(); clearInterval(qTick);
    const idx = ranking.findIndex((p) => me && p.id === me.id);
    const pl = idx + 1;
    const p = ranking[idx];
    $('podIcon').textContent = pl === 1 ? '🏆' : pl === 2 ? '🥈' : pl === 3 ? '🥉' : '🌟';
    $('podTitle').textContent = pl > 0 ? `Platz ${pl}!` : 'Spiel beendet';
    $('podSub').textContent = p ? `${p.score} Punkte · ${ranking.length} Crews` : '';
    $('podRocket').innerHTML = me ? rocketSVG(me.avatar, pl && pl <= 3 ? 'thrust bob' : 'bob') : '';
    show('podium');
  }
})();
