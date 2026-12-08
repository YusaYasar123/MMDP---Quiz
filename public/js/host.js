(function () {
  'use strict';
  const { esc, starfield, rocketSVG, planet, planetHTML, fireworks } = window.Space;
  const $ = (id) => document.getElementById(id);
  const sky = starfield($('stars'), { density: 1.2 });
  const socket = io({ transports: ['websocket', 'polling'] });

  let state = { phase: null, settings: {}, players: [] };
  let gameStartedAt = 0;
  const playURL = location.origin + '/play';

  // ------------------------------------------------------------ Verbindung
  const pin = () => sessionStorage.getItem('hostPin') || '';
  socket.on('connect', () => { $('conn').classList.add('hidden'); socket.emit('host:hello', { pin: pin() }); });
  socket.on('disconnect', () => $('conn').classList.remove('hidden'));
  socket.on('host:denied', () => show('pin'));
  $('pinForm').addEventListener('submit', (e) => {
    e.preventDefault(); sessionStorage.setItem('hostPin', $('pinInput').value); socket.emit('host:hello', { pin: pin() });
  });

  socket.on('host:state', (s) => {
    const prev = state.phase;
    state = s;
    if (s.phase !== prev) enterPhase(s.phase, prev);
    render();
  });
  socket.on('ranking', (r) => { state.players = r; if (state.phase === 'playing') renderGame(); });
  socket.on('fx', (fx) => effect(fx));
  socket.on('game:countdown', ({ ms, launchMs }) => runCountdown(ms, launchMs));
  socket.on('game:podium', ({ ranking }) => { state.players = ranking; });

  // ------------------------------------------------------------ Ansichten
  function show(name) {
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('hidden', v.id !== 'v-' + name));
    $('decor').classList.toggle('hidden', name === 'countdown');
    $('decor').classList.toggle('dim', name === 'game' || name === 'podium');
  }

  function enterPhase(phase) {
    if (phase !== 'lobby') stopFactory();
    if (phase !== 'podium') stopPodium();
    if (phase === 'lobby') { show('lobby'); setupLobby(); startFactory(); }
    else if (phase === 'countdown') show('countdown');
    else if (phase === 'playing') { if (!gameStartedAt) gameStartedAt = Date.now(); show('game'); buildTrack(); }
    else if (phase === 'podium') { show('podium'); renderPodium(); }
  }

  function render() {
    if (state.phase === 'lobby') renderLobby();
    else if (state.phase === 'playing') renderGame();
  }

  // ------------------------------------------------------------ Lobby
  function setupLobby() {
    gameStartedAt = 0;
    const st = state.settings;
    $('title').textContent = st.title || 'MMDP Space Quiz';
    $('subtitle').textContent = st.subtitle || '';
    $('missionInfo').textContent = `🪐 ${st.total} Fragen · ⏱️ ${st.secondsPerQuestion} s pro Frage`;
    $('qr').src = '/qr.svg?d=' + encodeURIComponent(playURL);
    $('joinUrl').textContent = playURL.replace(/^https?:\/\//, '');
    document.querySelector('.brand-rocket').innerHTML = rocketSVG({ body: '#ff4fa3', accent: '#ffffff', pattern: 'stars', shape: 'retro', pilot: 'hardhat', skin: 1 }, 'thrust bob');
    const b = $('startBtn'); b.textContent = '🚀 Start'; startPending = false;
  }

  let lastCrewKey = '';
  function renderLobby() {
    const ps = state.players;
    $('crewCount').textContent = ps.length;
    if (!startPending) $('startBtn').disabled = ps.length === 0;
    $('startHint').textContent = ps.length === 0 ? 'Warte auf die erste Crew …' : `${ps.length} Crew${ps.length > 1 ? 's' : ''} bereit`;
    $('crewEmpty').classList.toggle('hidden', ps.length > 0);
    const key = ps.map((p) => p.id + p.name + JSON.stringify(p.avatar) + p.connected).join('|');
    if (key === lastCrewKey) return;
    lastCrewKey = key;
    const list = $('crewList');
    const existing = new Map([...list.children].map((el) => [el.dataset.id, el]));
    const sorted = [...ps].sort((a, b) => (a.joinOrder || 0) - (b.joinOrder || 0));
    const frag = document.createDocumentFragment();
    for (const p of sorted) {
      let el = existing.get(p.id);
      const sig = p.name + JSON.stringify(p.avatar);
      if (!el || el.dataset.sig !== sig) {
        el = document.createElement('div');
        el.className = 'crew-member'; el.dataset.id = p.id; el.dataset.sig = sig;
        el.innerHTML = `${rocketSVG(p.avatar)}<div class="nm">${esc(p.name)}</div><button class="kick" title="Entfernen">✕</button>`;
        el.querySelector('.kick').onclick = () => socket.emit('host:kick', p.id);
      }
      el.classList.toggle('off', !p.connected);
      frag.appendChild(el);
    }
    list.innerHTML = ''; list.appendChild(frag);
  }

  let startPending = false;
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.add('hidden'), 4000); }
  function doStart(e) {
    if (e) e.preventDefault();
    const b = $('startBtn');
    if (b.disabled || startPending) return;
    if (!socket.connected) return toast('Keine Verbindung zum Server. Bitte Seite neu laden.');
    startPending = true; b.disabled = true; b.textContent = '⏳ Starte …';
    socket.emit('host:start');
    setTimeout(() => {
      if (state.phase === 'lobby' && startPending) {
        startPending = false; b.textContent = '🚀 Start'; b.disabled = state.players.length === 0;
        toast('Start hat nicht geklappt. Bitte nochmal drücken.');
      }
    }, 4000);
  }
  $('startBtn').addEventListener('click', doStart);
  $('startBtn').addEventListener('touchend', doStart, { passive: false });
  const de = document.documentElement;
  const canFs = !!(de.requestFullscreen || de.webkitRequestFullscreen);
  if (!canFs) $('fsBtn').classList.add('hidden');
  $('fsBtn').onclick = () => {
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else { const r = (de.requestFullscreen || de.webkitRequestFullscreen).call(de); if (r && r.catch) r.catch(() => {}); }
  };

  // ------------------------------------------------------------ Countdown & Start
  function runCountdown(ms, launchMs) {
    show('countdown');
    const pad = $('padRockets');
    pad.classList.remove('launch');
    pad.innerHTML = state.players.map((p, i) => `<div class="pr" style="animation-delay:${(i % 7) * 0.06}s">${rocketSVG(p.avatar)}<span>${esc(p.name)}</span></div>`).join('');
    let n = Math.round(ms / 1000);
    const tick = () => {
      const el = $('cdNum');
      if (n > 0) {
        el.textContent = n; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
        if (n === 1) pad.classList.add('thrust');
        n--; setTimeout(tick, 1000);
      } else {
        el.textContent = 'START!'; el.style.fontSize = 'min(16vw, 20vh)';
        el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
        pad.classList.add('launch', 'thrust');
        sky.boost = 1;
        const t0 = performance.now();
        const accel = (t) => { const k = (t - t0) / launchMs; sky.boost = 1 + Math.min(1, k) * 25; if (k < 1) requestAnimationFrame(accel); else { sky.boost = 1; el.style.fontSize = ''; } };
        requestAnimationFrame(accel);
      }
    };
    tick();
  }

  // ------------------------------------------------------------ Sternenkarte
  let stops = [];
  const rocketEls = new Map();
  function buildTrack() {
    const track = $('track');
    track.innerHTML = ''; rocketEls.clear();
    const total = state.settings.total;
    const W = track.clientWidth, H = track.clientHeight;
    const padX = Math.max(60, W * 0.06);
    const size = Math.max(34, Math.min(120, (W - 2 * padX) / (total + 1) * 0.7, H * 0.18));
    stops = [];
    for (let i = 0; i <= total; i++) {
      const x = padX + (W - 2 * padX) * (i / total);
      const y = H * 0.66 + Math.sin(i * 1.15) * H * 0.12;
      stops.push({ x, y, size });
    }
    let d = `M${stops[0].x} ${stops[0].y}`;
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1], b = stops[i];
      const mx = (a.x + b.x) / 2;
      d += ` C${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}`;
    }
    track.insertAdjacentHTML('beforeend', `<svg class="path" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="trk" x1="0" x2="1"><stop offset="0" stop-color="#4de1ff"/><stop offset="1" stop-color="#ffd54a"/></linearGradient></defs><path d="${d}" fill="none" stroke="url(#trk)" stroke-width="3" stroke-dasharray="2 12" stroke-linecap="round" opacity=".7"/></svg>`);
    stops.forEach((s, i) => {
      const goal = i === total;
      track.insertAdjacentHTML('beforeend', `<div class="stop ${goal ? 'goal' : ''}" style="left:${s.x}px;top:${s.y}px">${planetHTML(i, s.size, 'spin')}<span class="lbl">${goal ? '🏁 ' : ''}${esc(planet(i).name)}</span><span class="flags" id="flags${i}"></span></div>`);
    });
    renderGame();
  }
  window.addEventListener('resize', () => { if (state.phase === 'playing') buildTrack(); });

  function renderGame() {
    if (!stops.length) return;
    const ps = state.players;
    $('playerCount').textContent = ps.length;
    $('finishedCount').textContent = ps.filter((p) => p.finished).length;
    $('repairCount').textContent = ps.filter((p) => p.inRepeat && !p.finished).length;
    // Raketen gruppieren
    const groups = new Map();
    ps.forEach((p) => { const k = Math.min(p.progress, stops.length - 1); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); });
    const track = $('track');
    const H = track.clientHeight;
    const rw = Math.max(22, Math.min(46, stops[0].size * 0.55));
    const seen = new Set();
    for (const [k, arr] of groups) {
      const s = stops[k];
      const top0 = s.y - s.size * 0.45;
      const step = Math.min(rw * 1.25, (top0 - 10) / Math.max(1, arr.length));
      arr.forEach((p, idx) => {
        seen.add(p.id);
        let el = rocketEls.get(p.id);
        if (!el) {
          el = document.createElement('div');
          el.className = 'rk';
          el.innerHTML = rocketSVG(p.avatar) + `<span class="nm">${esc(p.name)}</span>`;
          track.appendChild(el); rocketEls.set(p.id, el);
          el.style.left = stops[0].x + 'px'; el.style.top = (stops[0].y - stops[0].size * 0.45) + 'px';
          void el.offsetWidth;
        }
        el.style.setProperty('--rw', rw + 'px');
        const left = s.x + (idx % 2 ? 1 : -1) * Math.min(rw * 0.35, 12) * (arr.length > 1 ? 1 : 0);
        const top = top0 - idx * step;
        if (el.dataset.k !== String(k) && el.dataset.k !== undefined) {
          el.classList.add('moving', 'thrust');
          clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('moving', 'thrust'), 1700);
        }
        el.dataset.k = k;
        el.style.left = left + 'px'; el.style.top = top + 'px';
        el.style.zIndex = 5 + (arr.length - idx);
        el.classList.toggle('off', !p.connected);
        el.classList.toggle('flip', s.x > track.clientWidth * 0.82);
      });
    }
    for (const [id, el] of rocketEls) if (!seen.has(id)) { el.remove(); rocketEls.delete(id); }
    // Fahnen der Kolonien
    stops.forEach((_, i) => { const f = $('flags' + i); if (f) f.textContent = i > 0 && ps.some((p) => p.progress >= i) ? '🚩' : ''; });
    renderRanking();
  }

  function renderRanking() {
    const list = $('rankList');
    const ps = state.players;
    const maxScore = Math.max(1, ...ps.map((p) => p.score));
    const H = list.clientHeight;
    const rh = Math.max(26, Math.min(52, H / Math.max(ps.length, 1)));
    list.style.setProperty('--rh', rh - 4 + 'px');
    const existing = new Map([...list.children].map((el) => [el.dataset.id, el]));
    ps.forEach((p, i) => {
      let el = existing.get(p.id);
      if (!el) {
        el = document.createElement('div'); el.className = 'rank-item'; el.dataset.id = p.id;
        el.innerHTML = `<span class="bar"></span><span class="pl"></span><span class="mini">${rocketSVG(p.avatar, 'mini')}</span><span class="nm"></span><span class="sc"></span>`;
        el.style.transform = `translateY(${H}px)`;
        list.appendChild(el); void el.offsetWidth;
      }
      existing.delete(p.id);
      el.style.transform = `translateY(${i * rh}px)`;
      el.querySelector('.pl').textContent = i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1;
      el.querySelector('.nm').innerHTML = esc(p.name) + `<span class="st">${p.finished ? '🏁' : p.inRepeat ? '🔧' : ''}${p.connected ? '' : '📴'}</span>`;
      el.querySelector('.sc').textContent = p.score;
      el.querySelector('.bar').style.width = (8 + 92 * p.score / maxScore) + '%';
      el.classList.toggle('off', !p.connected);
    });
    for (const el of existing.values()) el.remove();
  }

  function effect({ id, correct }) {
    const el = rocketEls.get(id); if (!el) return;
    if (!correct) {
      el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
      const b = document.createElement('div');
      b.className = 'boom'; b.textContent = Math.random() < 0.5 ? '💥' : '☄️';
      b.style.left = el.style.left; b.style.top = (parseFloat(el.style.top) - 30) + 'px';
      $('track').appendChild(b); setTimeout(() => b.remove(), 1000);
    }
  }

  setInterval(() => {
    if (state.phase !== 'playing' || !gameStartedAt) return;
    const s = Math.floor((Date.now() - gameStartedAt) / 1000);
    $('elapsed').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }, 500);

  let endArmed = null;
  $('endBtn').onclick = () => {
    const b = $('endBtn');
    if (endArmed) { clearTimeout(endArmed); endArmed = null; b.textContent = 'Spiel beenden'; socket.emit('host:end'); return; }
    b.textContent = 'Wirklich beenden? Nochmal klicken';
    endArmed = setTimeout(() => { endArmed = null; b.textContent = 'Spiel beenden'; }, 3500);
  };

  // ------------------------------------------------------------ Podium (Siegerehrung)
  let podTimers = [], fw = null;
  const CROWN = '<svg class="crown" viewBox="0 0 64 44"><path d="M4 40 L8 12 L22 26 L32 4 L42 26 L56 12 L60 40 Z" fill="#ffd54a" stroke="#b8860b" stroke-width="2"/><rect x="4" y="36" width="56" height="7" rx="2" fill="#f4b400"/><circle cx="32" cy="22" r="4" fill="#ff4fa3"/><circle cx="18" cy="32" r="3" fill="#4de1ff"/><circle cx="46" cy="32" r="3" fill="#3ef0a0"/></svg>';

  function stopPodium() {
    podTimers.forEach(clearTimeout); podTimers = [];
    if (fw) { fw.stop(); fw = null; }
  }

  function renderPodium() {
    stopPodium();
    const v = $('v-podium');
    v.classList.remove('on', 'focus');
    const r = state.players;
    const title = $('podTitle');
    title.className = 'podium-title'; title.textContent = '🏆 Siegerehrung';
    $('drum').className = 'drum';
    $('podium').innerHTML = [1, 0, 2].map((i) => {
      const p = r[i];
      const who = p ? `<div class="who">${i === 0 ? CROWN : ''}${rocketSVG(p.avatar)}<div class="nm">${esc(p.name)}</div><div class="sc">0 Pkt.</div></div>` : '';
      return `<div class="pod p${i + 1}" data-i="${i}">${i === 0 ? '<div class="rays"></div>' : ''}${who}<div class="block">${i + 1}</div></div>`;
    }).join('');
    $('fullRank').innerHTML = r.map((p, i) => `<div class="fr ${i < 3 ? 'top' : ''}" style="animation-delay:${0.1 + i * 0.05}s"><span class="pl">${i + 1}.</span><span>${rocketSVG(p.avatar)}</span><span class="nm">${esc(p.name)}</span><span class="sc">${p.score}</span></div>`).join('');
    $('fullRankPanel').classList.remove('show');
    requestAnimationFrame(() => v.classList.add('on'));

    const T = (fn, ms) => podTimers.push(setTimeout(fn, ms));
    const pod = (i) => document.querySelector(`.pod[data-i="${i}"]`);
    T(() => pod(2).classList.add('rise'), 500);
    T(() => pod(1).classList.add('rise'), 750);
    T(() => pod(0).classList.add('rise'), 1000);
    let t = 1800;
    if (r[2]) { T(() => drum('Platz 3'), t); T(() => land(2), t + 600); t += 2400; }
    if (r[1]) { T(() => drum('Platz 2'), t); T(() => land(1), t + 600); t += 2400; }
    if (r[0]) {
      T(() => { drum('Und der Sieg geht an …', true); v.classList.add('focus'); }, t);
      T(() => { drum(''); land(0, true); }, t + 2600);
      T(() => { title.textContent = '🏆 Mission abgeschlossen!'; title.classList.add('win'); pod(0).classList.add('won'); fw = fireworks($('fireworks'), { interval: 380 }); confetti(); }, t + 3300);
      t += 3300;
    }
    T(() => $('fullRankPanel').classList.add('show'), t + 1500);
  }

  function drum(text, tense) {
    const d = $('drum');
    d.className = 'drum';
    if (!text) return;
    d.textContent = text; void d.offsetWidth;
    d.className = 'drum ' + (tense ? 'tense' : 'show');
  }

  function land(i, big) {
    const el = document.querySelector(`.pod[data-i="${i}"]`); if (!el) return;
    const who = el.querySelector('.who'); if (!who) return;
    const svg = who.querySelector('.rocket');
    svg.classList.add('thrust');
    const dur = big ? 1000 : 1500;
    const anim = who.animate([
      { transform: 'translateY(-85vh) scale(.5)', opacity: 0 },
      { opacity: 1, offset: 0.25 },
      { transform: 'translateY(12px) scale(1.04)', opacity: 1, offset: 0.85 },
      { transform: 'translateY(0) scale(1)', opacity: 1 },
    ], { duration: dur, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' });
    anim.onfinish = () => {
      setTimeout(() => svg.classList.remove('thrust'), 300);
      const y = who.offsetTop + who.offsetHeight - 8;
      const sh = document.createElement('div'); sh.className = 'shock'; sh.style.top = y + 'px'; el.appendChild(sh);
      sh.animate([{ transform: 'scale(.3)', opacity: 1 }, { transform: `scale(${big ? 9 : 5})`, opacity: 0 }], { duration: big ? 900 : 700, easing: 'ease-out', fill: 'forwards' }).onfinish = () => sh.remove();
      for (let k = 0; k < (big ? 26 : 14); k++) {
        const d = document.createElement('div'); d.className = 'dust';
        d.style.left = '50%'; d.style.top = y + 'px'; el.appendChild(d);
        const dir = k % 2 ? 1 : -1, dist = 40 + Math.random() * (big ? 160 : 90);
        d.animate([{ transform: 'translate(-50%,-50%) scale(.5)', opacity: .9 }, { transform: `translate(${dir * dist}px, ${-10 - Math.random() * 40}px) scale(${2 + Math.random() * 2})`, opacity: 0 }], { duration: 900 + Math.random() * 500, easing: 'ease-out', fill: 'forwards' }).onfinish = () => d.remove();
      }
      $('v-podium').animate([{ transform: 'translate(0,0)' }, { transform: `translate(${big ? 8 : 4}px, ${big ? 6 : 3}px)` }, { transform: `translate(-${big ? 8 : 4}px, -${big ? 4 : 2}px)` }, { transform: 'translate(0,0)' }], { duration: 350 });
      if (big) $('flashbang').animate([{ opacity: 0 }, { opacity: .9, offset: .15 }, { opacity: 0 }], { duration: 1100, easing: 'ease-out' });
      const sc = who.querySelector('.sc'); const target = state.players[i] ? state.players[i].score : 0;
      const t0 = performance.now();
      const step = (now) => { const k = Math.min(1, (now - t0) / 1100); sc.textContent = Math.round(target * (1 - Math.pow(1 - k, 3))) + ' Pkt.'; if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };
  }

  function confetti() {
    const colors = ['#ffd54a', '#4de1ff', '#ff4fa3', '#3ef0a0', '#b18cff', '#fff'];
    for (let i = 0; i < 160; i++) {
      const c = document.createElement('div');
      c.className = 'confetti';
      const star = Math.random() < 0.3;
      c.textContent = star ? '★' : '';
      c.style.left = Math.random() * 100 + 'vw';
      c.style.color = colors[i % colors.length];
      if (!star) { c.style.width = '8px'; c.style.height = '14px'; c.style.background = colors[i % colors.length]; c.style.borderRadius = '2px'; }
      else c.style.fontSize = 14 + Math.random() * 16 + 'px';
      c.style.animationDuration = 3 + Math.random() * 4 + 's';
      c.style.animationDelay = Math.random() * 2.5 + 's';
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 10000);
    }
  }

  // ------------------------------------------------------------ Raketenfabrik (Lobby-Animation, Zyklus 10 s)
  const FAC = { running: false, timers: [], idx: 0, count: 0, sparkIv: null };
  const ARM = `<svg viewBox="0 0 130 160" aria-hidden="true"><rect x="8" y="146" width="44" height="12" rx="3" fill="#3f4a78"/><rect x="17" y="130" width="26" height="18" rx="4" fill="#ff8f00" stroke="#e65100" stroke-width="2"/>
    <g class="shoulder"><rect x="23" y="60" width="14" height="70" rx="7" fill="#ffa726" stroke="#e65100" stroke-width="2"/><rect x="26" y="78" width="8" height="30" rx="3" fill="#ffcc80" opacity=".5"/>
      <g class="elbow"><rect x="28" y="57" width="78" height="14" rx="7" fill="#ffa726" stroke="#e65100" stroke-width="2"/><rect x="44" y="60" width="44" height="5" rx="2.5" fill="#ffcc80" opacity=".5"/>
        <rect x="99" y="62" width="12" height="20" rx="3" fill="#546e7a" stroke="#37474f" stroke-width="2"/><path d="M100 82 L110 82 L108 92 L102 92 Z" fill="#263238"/>
        <circle class="tip-glow" cx="105" cy="96" r="6" fill="#fff3c4" style="filter:drop-shadow(0 0 6px #ffd23f)"/><circle class="tip" cx="105" cy="95" r="1" fill="none"/>
        <circle cx="30" cy="64" r="8" fill="#37474f" stroke="#90a4ae" stroke-width="2"/></g>
      <circle cx="30" cy="128" r="9" fill="#37474f" stroke="#90a4ae" stroke-width="2"/></g></svg>`;
  const DEMO = [
    { body: '#2bb3ff', accent: '#f5f5f5', pattern: 'stripes', shape: 'classic', pilot: 'hardhat', skin: 0 },
    { body: '#ff8a00', accent: '#2d3436', pattern: 'checker', shape: 'shuttle', pilot: 'robot', skin: 0 },
    { body: '#8e44ff', accent: '#ffd23f', pattern: 'stars', shape: 'retro', pilot: 'goggles', skin: 2 },
    { body: '#3ef0a0', accent: '#3d5afe', pattern: 'dots', shape: 'classic', pilot: 'welder', skin: 1 },
  ];
  const STEPS = ['CAD-Konstruktion', 'Additive Fertigung', 'Lackierung', 'Qualitätsprüfung', 'Startfreigabe'];

  function startFactory() {
    if (FAC.running) return;
    FAC.running = true;
    $('armL').innerHTML = ARM; $('armR').innerHTML = ARM;
    factoryCycle();
  }
  function stopFactory() {
    FAC.running = false; FAC.timers.forEach(clearTimeout); FAC.timers = []; clearInterval(FAC.sparkIv);
  }
  function relPos(el, fx = 0.5, fy = 0.5) {
    const f = $('factory').getBoundingClientRect(), r = el.getBoundingClientRect();
    return { x: r.left - f.left + r.width * fx, y: r.top - f.top + r.height * fy };
  }
  function fxDot(cls, x, y, color, dx, dy, dur, size) {
    const d = document.createElement('div'); d.className = cls;
    d.style.left = x + 'px'; d.style.top = y + 'px';
    if (color) d.style.background = color;
    if (size) { d.style.width = size + 'px'; d.style.height = size + 'px'; }
    $('facFx').appendChild(d);
    d.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(.3)`, opacity: 0 }], { duration: dur, easing: 'cubic-bezier(.1,.7,.4,1)', fill: 'forwards' }).onfinish = () => d.remove();
  }
  function setStep(i) { $('facStep').textContent = `${i + 1}/5 ${STEPS[i]}`; }

  function factoryCycle() {
    if (!FAC.running) return;
    FAC.timers.forEach(clearTimeout); FAC.timers = []; clearInterval(FAC.sparkIv);
    const T = (fn, ms) => FAC.timers.push(setTimeout(() => FAC.running && fn(), ms));
    const f = $('factory'), rocket = $('facRocket'), raw = $('facRaw'), paint = $('facPaint'), bar = $('facBar');
    const ps = state.players;
    let av, who;
    if (ps.length) { const p = ps[FAC.idx % ps.length]; av = p.avatar; who = 'für ' + p.name; }
    else { av = DEMO[FAC.idx % DEMO.length]; who = 'Prototyp #' + (FAC.idx + 1); }
    FAC.idx++;
    $('facFor').textContent = 'Auftrag: Rakete ' + who;
    $('facBp').innerHTML = rocketSVG(av);
    raw.innerHTML = rocketSVG(Object.assign({}, av, { body: '#a9b1c2', accent: '#7d8597', pattern: 'plain', pilot: '' }));
    paint.innerHTML = rocketSVG(av);
    [raw, paint, rocket, bar].forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
    raw.style.clipPath = 'inset(100% 0 0 0)'; paint.style.clipPath = 'inset(0 100% 0 0)'; paint.style.opacity = 1;
    rocket.style.transform = 'translateX(-50%)'; rocket.style.opacity = 1;
    bar.style.opacity = 0; bar.style.bottom = '0%';
    f.className = 'factory'; void f.offsetWidth;
    f.className = 'factory ph-bp'; setStep(0);

    T(() => { // 3D-Druck
      f.className = 'factory ph-print'; setStep(1);
      bar.style.opacity = 1;
      bar.animate([{ bottom: '0%' }, { bottom: '88%' }], { duration: 2300, easing: 'linear', fill: 'forwards' });
      raw.animate([{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)' }], { duration: 2300, easing: 'linear', fill: 'forwards' });
      FAC.sparkIv = setInterval(() => {
        const p = relPos(bar, Math.random(), 1.6);
        fxDot('spark', p.x, p.y, null, (Math.random() - .5) * 60, 10 + Math.random() * 30, 500);
      }, 45);
    }, 1700);

    T(() => { // Lackieren
      clearInterval(FAC.sparkIv);
      bar.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' });
      f.className = 'factory ph-paint'; setStep(2);
      paint.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }], { duration: 2000, easing: 'ease-in-out', fill: 'forwards' });
      const tip = document.querySelector('#armL .tip');
      FAC.sparkIv = setInterval(() => {
        const p = relPos(tip); const rc = relPos(rocket);
        const c = Math.random() < .7 ? av.body : av.accent;
        fxDot('mist', p.x, p.y, c, (rc.x - p.x) * (.7 + Math.random() * .4), (rc.y - p.y) * .4 + (Math.random() - .5) * 80, 700, 10 + Math.random() * 10);
      }, 40);
    }, 4200);

    T(() => { // Qualitätsprüfung
      clearInterval(FAC.sparkIv);
      f.className = 'factory ph-qc'; setStep(3);
      const tip = document.querySelector('#armR .tip');
      FAC.sparkIv = setInterval(() => {
        const p = relPos(tip);
        for (let k = 0; k < 2; k++) fxDot('spark', p.x, p.y, null, (Math.random() - .5) * 70, -Math.random() * 50 + 20, 450);
      }, 50);
    }, 6300);

    T(() => { // Start
      clearInterval(FAC.sparkIv);
      f.className = 'factory ph-launch'; setStep(4);
      paint.querySelector('.rocket').classList.add('thrust');
      const pad = relPos(rocket, 0.5, 1);
      FAC.sparkIv = setInterval(() => fxDot('puff', pad.x + (Math.random() - .5) * 60, pad.y, null, (Math.random() - .5) * 160, -Math.random() * 30, 1100), 60);
      rocket.animate([
        { transform: 'translateX(-50%)' }, { transform: 'translateX(calc(-50% + 2px)) translateY(1px)', offset: .1 }, { transform: 'translateX(calc(-50% - 2px))', offset: .2 },
        { transform: 'translateX(-50%) translateY(-4%)', offset: .35 }, { transform: 'translateX(-50%) translateY(-260%)' },
      ], { duration: 1800, easing: 'cubic-bezier(.6,0,.9,.5)', fill: 'forwards' });
    }, 7400);

    T(() => { clearInterval(FAC.sparkIv); FAC.count++; $('facCount').textContent = FAC.count; f.className = 'factory'; $('facStep').textContent = 'Nächster Auftrag …'; }, 9300);
    T(factoryCycle, 10000);
  }

  $('resetBtn').onclick = () => socket.emit('host:reset');
})();
