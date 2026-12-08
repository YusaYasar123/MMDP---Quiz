(function () {
  'use strict';
  const { esc, starfield, rocketSVG, planet, planetHTML } = window.Space;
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
    if (phase === 'lobby') { show('lobby'); setupLobby(); }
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
    $('maxPts').textContent = st.maxPoints;
    $('qr').src = '/qr.svg?d=' + encodeURIComponent(playURL);
    $('joinUrl').textContent = playURL.replace(/^https?:\/\//, '');
    document.querySelector('.brand-rocket').innerHTML = rocketSVG({ body: '#ff4fa3', accent: '#ffffff', pattern: 'stars', shape: 'retro', pilot: '👩‍🚀' }, 'thrust bob');
    let route = '';
    for (let i = 0; i <= st.total; i++) {
      const p = planet(i);
      route += (i ? '<div class="dash"></div>' : '') + `<div class="stop">${planetHTML(i, 30, 'spin')}<span>${esc(p.name)}</span></div>`;
    }
    $('route').innerHTML = route;
  }

  let lastCrewKey = '';
  function renderLobby() {
    const ps = state.players;
    $('crewCount').textContent = ps.length;
    $('startBtn').disabled = ps.length === 0;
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

  $('startBtn').onclick = () => { $('startBtn').disabled = true; socket.emit('host:start'); };
  $('fsBtn').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}));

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

  // ------------------------------------------------------------ Podium
  function renderPodium() {
    const r = state.players;
    const order = [1, 0, 2];
    $('podium').innerHTML = order.map((i) => {
      const p = r[i];
      if (!p) return `<div class="pod p${i + 1}"><div class="block" style="opacity:.25">${i + 1}</div></div>`;
      return `<div class="pod p${i + 1}"><div class="who">${rocketSVG(p.avatar, 'thrust')}<div class="nm">${esc(p.name)}</div><div class="sc">${p.score} Pkt.</div></div><div class="block">${i + 1}</div></div>`;
    }).join('');
    // Flamme nach Landung ausschalten
    setTimeout(() => document.querySelectorAll('#podium .rocket').forEach((s) => s.classList.remove('thrust')), 4800);
    $('fullRank').innerHTML = r.map((p, i) => `<div class="fr ${i < 3 ? 'top' : ''}" style="animation-delay:${0.2 + i * 0.05}s"><span class="pl">${i + 1}.</span><span>${rocketSVG(p.avatar)}</span><span class="nm">${esc(p.name)}</span><span class="sc">${p.score}</span></div>`).join('');
    setTimeout(confetti, 3400);
  }

  function confetti() {
    const colors = ['#ffd54a', '#4de1ff', '#ff4fa3', '#3ef0a0', '#b18cff', '#fff'];
    for (let i = 0; i < 140; i++) {
      const c = document.createElement('div');
      c.className = 'confetti';
      const star = Math.random() < 0.3;
      c.textContent = star ? '★' : '';
      c.style.left = Math.random() * 100 + 'vw';
      c.style.color = colors[i % colors.length];
      if (!star) { c.style.width = '8px'; c.style.height = '14px'; c.style.background = colors[i % colors.length]; c.style.borderRadius = '2px'; }
      else c.style.fontSize = 14 + Math.random() * 16 + 'px';
      c.style.animationDuration = 3 + Math.random() * 4 + 's';
      c.style.animationDelay = Math.random() * 2 + 's';
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 9000);
    }
  }

  $('resetBtn').onclick = () => socket.emit('host:reset');
})();
