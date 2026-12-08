// Gemeinsame Bausteine: Sternenhimmel, Raketen, Planeten
(function () {
  'use strict';

  // ------------------------------------------------------------ Helfer
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let uidCounter = 0;
  const uid = () => 'u' + (++uidCounter) + Math.random().toString(36).slice(2, 6);

  // ------------------------------------------------------------ Sternenhimmel
  function starfield(canvas, opts = {}) {
    const ctx = canvas.getContext('2d');
    const density = opts.density || 1;
    let w, h, dpr, stars = [], shooters = [], speed = opts.speed || 0.02;
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round((w * h) / 2600 * density);
      stars = Array.from({ length: n }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        z: Math.random() * 0.9 + 0.1,
        tw: Math.random() * Math.PI * 2, ts: 0.5 + Math.random() * 2,
        hue: Math.random() < 0.15 ? (Math.random() < 0.5 ? 210 : 30) : 0,
      }));
    }
    resize();
    window.addEventListener('resize', resize);
    let last = performance.now();
    function frame(t) {
      const dt = Math.min(50, t - last); last = t;
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        s.y += s.z * speed * dt * (api.boost || 1);
        if (s.y > h) { s.y = -2; s.x = Math.random() * w; }
        s.tw += s.ts * dt / 1000;
        const a = 0.35 + 0.65 * Math.abs(Math.sin(s.tw)) * s.z;
        const r = s.z * 1.6;
        ctx.fillStyle = s.hue ? `hsla(${s.hue},90%,80%,${a})` : `rgba(255,255,255,${a})`;
        if ((api.boost || 1) > 3) {
          ctx.fillRect(s.x, s.y, r, r * (api.boost / 2));
        } else {
          ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, 6.283); ctx.fill();
        }
      }
      if (opts.shooting !== false && Math.random() < 0.004) {
        shooters.push({ x: Math.random() * w * 0.8 + w * 0.2, y: Math.random() * h * 0.4, vx: -(6 + Math.random() * 6), vy: 3 + Math.random() * 3, life: 1 });
      }
      shooters = shooters.filter((s) => s.life > 0);
      for (const s of shooters) {
        const g = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 12, s.y - s.vy * 12);
        g.addColorStop(0, `rgba(255,255,255,${s.life})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.beginPath();
        ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 12, s.y - s.vy * 12); ctx.stroke();
        s.x += s.vx * dt / 16; s.y += s.vy * dt / 16; s.life -= 0.012 * dt / 16;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    const api = { boost: 1 };
    return api;
  }


  // ------------------------------------------------------------ Ingenieur-Charaktere (gezeichnet, keine Emojis)
  const SKINS = ['#f6d3b3', '#e3ad80', '#b97a4c', '#7a4a2a'];
  const PILOTS = [
    ['hardhat', 'Bauingenieurin'], ['welder', 'Schweißtechniker'], ['goggles', 'Mechatronikerin'], ['cap', 'Instandhalter'],
    ['scientist', 'Prozessingenieur'], ['headset', 'Leitstand'], ['vr', 'Digital-Twin-Engineer'], ['robot', 'Cobot'],
  ];
  // Kopf im lokalen Koordinatensystem: Mittelpunkt (0,0), passt in einen Kreis mit Radius 12
  function engineerParts(type, skinIdx) {
    const skin = SKINS[skinIdx] || SKINS[0];
    const dark = shade(skin, -60);
    const face = `<circle cx="0" cy="2" r="7.6" fill="${skin}"/><circle cx="-7.4" cy="2.6" r="1.6" fill="${skin}"/><circle cx="7.4" cy="2.6" r="1.6" fill="${skin}"/>`;
    const eyes = `<circle cx="-2.7" cy="1.6" r="1" fill="#1b1b2b"/><circle cx="2.7" cy="1.6" r="1" fill="#1b1b2b"/>`;
    const smile = `<path d="M-2.6 5 Q0 7.2 2.6 5" stroke="${dark}" stroke-width=".9" fill="none" stroke-linecap="round"/>`;
    const body = (c) => `<path d="M-10 14 Q-9 8.6 0 8.6 Q9 8.6 10 14 Z" fill="${c}"/>`;
    switch (type) {
      case 'welder': return body('#5d4037') + face + `<path d="M-8.4 -1.5 Q-8.6 -9 0 -9.4 Q8.6 -9 8.4 -1.5 L8 7.5 Q0 10.5 -8 7.5 Z" fill="#37474f" stroke="#263238" stroke-width=".8"/><rect x="-5.6" y="-1" width="11.2" height="4.4" rx="1" fill="#1de9b6" opacity=".85"/><rect x="-5.6" y="-1" width="11.2" height="1.4" rx=".7" fill="#e0fff7" opacity=".7"/><circle cx="-8.2" cy="0" r="1.3" fill="#78909c"/><circle cx="8.2" cy="0" r="1.3" fill="#78909c"/>`;
      case 'goggles': return body('#ff7043') + `<circle cx="0" cy="-4.5" r="4" fill="#4e342e"/><circle cx="0" cy="-9.4" r="2.8" fill="#4e342e"/>` + face + `<path d="M-7.6 -2.6 Q0 -9.5 7.6 -2.6 L7.6 -1 Q0 -6 -7.6 -1 Z" fill="#4e342e"/><rect x="-8.4" y=".2" width="16.8" height="1.6" fill="#ff9800"/><circle cx="-3.1" cy="1.2" r="2.7" fill="#4fc3f7" stroke="#ff9800" stroke-width="1.1"/><circle cx="3.1" cy="1.2" r="2.7" fill="#4fc3f7" stroke="#ff9800" stroke-width="1.1"/><circle cx="-3.9" cy=".4" r=".8" fill="#fff" opacity=".8"/><circle cx="2.3" cy=".4" r=".8" fill="#fff" opacity=".8"/>` + smile;
      case 'cap': return body('#1e88e5') + face + eyes + `<path d="M-2.8 4.6 Q0 3.4 2.8 4.6 Q0 5.6 -2.8 4.6 Z" fill="#5d4037"/>` + smile + `<path d="M-7.8 -1 Q-7.8 -8.6 0 -8.6 Q7.8 -8.6 7.8 -1 Z" fill="#1565c0"/><path d="M-1 -1.4 L10.5 -1.4 Q10.5 .6 7.8 .6 L-1 .6 Z" fill="#0d47a1"/><circle cx="0" cy="-8.6" r="1" fill="#0d47a1"/><rect x="-3" y="-5.6" width="6" height="2.4" rx=".6" fill="#ffd54a"/>`;
      case 'scientist': return body('#eceff1') + `<path d="M-1.6 8.6 L0 12.5 L1.6 8.6" fill="#90a4ae"/>` + face + `<path d="M-8.8 -.2 Q-11 -5 -7.4 -6.6 Q-7.6 -10.6 -3 -9.6 Q-1 -12.4 2.6 -9.8 Q7 -11 7.6 -6.6 Q11 -5 8.8 -.2 Q7.2 -4.4 4 -5 Q0 -3.2 -4 -5 Q-7.2 -4.4 -8.8 -.2 Z" fill="#eeeeee" stroke="#bdbdbd" stroke-width=".5"/>` + eyes + `<circle cx="-2.7" cy="1.6" r="2.3" fill="none" stroke="#263238" stroke-width=".8"/><circle cx="2.7" cy="1.6" r="2.3" fill="none" stroke="#263238" stroke-width=".8"/><path d="M-.4 1.4 L.4 1.4" stroke="#263238" stroke-width=".8"/>` + smile;
      case 'headset': return body('#7e57c2') + `<path d="M-8 1 Q-9 -9 0 -9 Q9 -9 8 1 L8 6 Q6 -3 0 -4.6 Q-6 -3 -8 6 Z" fill="#212121"/>` + face + `<path d="M-6.4 -1.6 Q0 -6.8 6.4 -1.6 Q3 -4.4 0 -4.2 Q-4 -4.4 -6.4 -1.6 Z" fill="#212121"/>` + eyes + smile + `<path d="M-8.6 1 Q-8.6 -10.4 0 -10.4 Q8.6 -10.4 8.6 1" stroke="#37474f" stroke-width="1.4" fill="none"/><rect x="-10.2" y="-.6" width="3.2" height="5" rx="1.4" fill="#455a64"/><rect x="7" y="-.6" width="3.2" height="5" rx="1.4" fill="#455a64"/><path d="M8.4 4 Q7.6 7.4 3.2 6.6" stroke="#37474f" stroke-width=".9" fill="none"/><circle cx="3" cy="6.6" r="1" fill="#e53935"/>`;
      case 'vr': return body('#263238') + `<path d="M-7.8 -1 Q-8 -9 0 -9 Q8 -9 7.8 -1 Q4 -5.4 0 -5.4 Q-4 -5.4 -7.8 -1 Z" fill="#3e2723"/>` + face + `<rect x="-8.8" y="-1.8" width="17.6" height="6.4" rx="2.6" fill="#1a1a2e" stroke="#4de1ff" stroke-width=".7"/><rect x="-7" y=".6" width="14" height="1.3" rx=".6" fill="#4de1ff"/><circle cx="5.4" cy="-.3" r=".6" fill="#ff4fa3"/>` + smile;
      case 'robot': return `<rect x="-6" y="9" width="12" height="5" rx="1.5" fill="#90a4ae"/><rect x="-1.2" y="-12" width="2.4" height="4" fill="#90a4ae"/><circle cx="0" cy="-12.4" r="1.7" fill="#ff5468"/><rect x="-8.6" y="-8.4" width="17.2" height="17" rx="4" fill="#cfd8dc" stroke="#78909c" stroke-width=".9"/><rect x="-6.6" y="-4.6" width="13.2" height="7" rx="2.6" fill="#102027"/><rect x="-5" y="-2.6" width="3.6" height="2.8" rx="1.2" fill="#4de1ff"/><rect x="1.4" y="-2.6" width="3.6" height="2.8" rx="1.2" fill="#4de1ff"/><rect x="-3.6" y="4.4" width="7.2" height="1.8" rx=".9" fill="#78909c"/><rect x="-10.4" y="-2" width="2" height="6" rx="1" fill="#78909c"/><rect x="8.4" y="-2" width="2" height="6" rx="1" fill="#78909c"/>`;
      case 'hardhat':
      default: return body('#ff9800') + `<path d="M-10 12 L-6 9.6 M10 12 L6 9.6" stroke="#e0e0e0" stroke-width="1.2"/>` + face + eyes + smile + `<path d="M-8.4 -1.4 Q-8.4 -10.4 0 -10.4 Q8.4 -10.4 8.4 -1.4 Z" fill="#ffd600" stroke="#c7a500" stroke-width=".6"/><rect x="-10.2" y="-2.2" width="20.4" height="2.2" rx="1.1" fill="#ffca28" stroke="#c7a500" stroke-width=".5"/><rect x="-1.2" y="-10.2" width="2.4" height="8" fill="#ffca28"/>`;
    }
  }

  // Einzelnes Porträt (für Auswahl-Chips usw.)
  function engineerSVG(type, skinIdx, bg = 'url(#none)') {
    const id = uid();
    return `<svg viewBox="-13 -13 26 26" width="100%" height="100%" aria-hidden="true"><defs><clipPath id="e${id}"><circle r="12.6"/></clipPath><radialGradient id="b${id}" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#d9f4ff"/><stop offset=".7" stop-color="#6cc6ff"/><stop offset="1" stop-color="#1d5d9b"/></radialGradient></defs><circle r="12.6" fill="url(#b${id})"/><g clip-path="url(#e${id})">${engineerParts(type, skinIdx)}</g></svg>`;
  }

  // ------------------------------------------------------------ Raketen
  const SHAPES = {
    classic: {
      body: 'M50 6 C70 26 74 58 70 112 L30 112 C26 58 30 26 50 6 Z',
      fins: ['M31 78 L12 112 L13 132 L31 114 Z', 'M69 78 L88 112 L87 132 L69 114 Z'],
      nose: 36, win: [50, 62, 13], nozzle: [38, 112, 24, 9], flameY: 121,
    },
    shuttle: {
      body: 'M50 10 C64 18 70 38 70 116 L30 116 C30 38 36 18 50 10 Z',
      fins: ['M31 66 L6 116 L6 126 L31 120 Z', 'M69 66 L94 116 L94 126 L69 120 Z'],
      nose: 30, win: [50, 52, 12], nozzle: [36, 116, 28, 8], flameY: 124,
    },
    retro: {
      body: 'M50 2 C63 28 66 62 62 112 L38 112 C34 62 37 28 50 2 Z',
      fins: ['M38 70 L16 120 L20 150 L39 116 Z', 'M62 70 L84 120 L80 150 L61 116 Z', 'M48 96 L48 146 L52 146 L52 96 Z'],
      nose: 30, win: [50, 58, 10.5], nozzle: [40, 112, 20, 8], flameY: 120,
    },
  };

  function patternDef(id, pattern, color) {
    switch (pattern) {
      case 'stripes': return `<pattern id="${id}" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="6" height="14" fill="${color}"/></pattern>`;
      case 'dots': return `<pattern id="${id}" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="3" fill="${color}"/></pattern>`;
      case 'checker': return `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="${color}"/><rect x="8" y="8" width="8" height="8" fill="${color}"/></pattern>`;
      case 'zigzag': return `<pattern id="${id}" width="16" height="12" patternUnits="userSpaceOnUse"><path d="M0 9 L4 3 L8 9 L12 3 L16 9" stroke="${color}" stroke-width="3" fill="none"/></pattern>`;
      case 'stars': return `<pattern id="${id}" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M9 2 L11 7 L16 7 L12 10.5 L13.5 16 L9 12.6 L4.5 16 L6 10.5 L2 7 L7 7 Z" fill="${color}"/></pattern>`;
      case 'rings': return `<pattern id="${id}" width="10" height="20" patternUnits="userSpaceOnUse"><rect y="0" width="10" height="6" fill="${color}"/></pattern>`;
      default: return '';
    }
  }

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.max(0, Math.min(255, r + amt)); g = Math.max(0, Math.min(255, g + amt)); b = Math.max(0, Math.min(255, b + amt));
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }

  function rocketSVG(av = {}, cls = '') {
    const a = Object.assign({ body: '#e94560', accent: '#f5f5f5', pattern: 'plain', shape: 'classic', pilot: 'hardhat', skin: 0 }, av);
    const s = SHAPES[a.shape] || SHAPES.classic;
    const id = uid();
    const pat = patternDef('p' + id, a.pattern, a.accent);
    const [wx, wy, wr] = s.win;
    const [nx, ny, nw, nh] = s.nozzle;
    return `<svg class="rocket ${cls}" viewBox="0 -4 100 168" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <clipPath id="c${id}"><path d="${s.body}"/></clipPath>
    <linearGradient id="g${id}" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset=".35" stop-color="#fff" stop-opacity=".22"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></linearGradient>
    <clipPath id="k${id}"><circle cx="${wx}" cy="${wy}" r="${wr}"/></clipPath>
    <radialGradient id="w${id}" cx=".35" cy=".35" r=".8"><stop offset="0" stop-color="#d9f4ff"/><stop offset=".6" stop-color="#6cc6ff"/><stop offset="1" stop-color="#1d5d9b"/></radialGradient>
    ${pat}
  </defs>
  <g class="flame"><path d="M${50 - nw / 2 + 3} ${s.flameY} Q50 ${s.flameY + 46} ${50 + nw / 2 - 3} ${s.flameY} Z" fill="#ff7a18"/><path d="M${50 - nw / 4} ${s.flameY} Q50 ${s.flameY + 30} ${50 + nw / 4} ${s.flameY} Z" fill="#ffd23f"/><path d="M${50 - nw / 8} ${s.flameY} Q50 ${s.flameY + 16} ${50 + nw / 8} ${s.flameY} Z" fill="#fff8d6"/></g>
  ${s.fins.map((f) => `<path d="${f}" fill="${a.accent}" stroke="${shade(a.accent, -70)}" stroke-width="1.5"/>`).join('')}
  <rect x="${nx}" y="${ny - 2}" width="${nw}" height="${nh}" rx="2" fill="#5b6378" stroke="#2c3142" stroke-width="1.5"/>
  <path d="${s.body}" fill="${a.body}"/>
  <g clip-path="url(#c${id})">
    ${pat ? `<rect x="0" y="0" width="100" height="160" fill="url(#p${id})" opacity=".55"/>` : ''}
    <rect x="0" y="0" width="100" height="${s.nose}" fill="${a.accent}"/>
    <rect x="0" y="${s.nose}" width="100" height="3" fill="${shade(a.accent, -60)}" opacity=".6"/>
    <rect x="0" y="0" width="100" height="160" fill="url(#g${id})"/>
  </g>
  <path d="${s.body}" fill="none" stroke="${shade(a.body, -80)}" stroke-width="2"/>
  <circle cx="${wx}" cy="${wy}" r="${wr + 3}" fill="#c9ced9" stroke="#59607a" stroke-width="1.5"/>
  <circle cx="${wx}" cy="${wy}" r="${wr}" fill="url(#w${id})"/>
  ${a.pilot ? `<g clip-path="url(#k${id})"><g transform="translate(${wx} ${wy + wr * 0.05}) scale(${wr / 12})">${engineerParts(a.pilot, a.skin)}</g></g>` : ''}
  <ellipse cx="${wx - wr * 0.35}" cy="${wy - wr * 0.4}" rx="${wr * 0.35}" ry="${wr * 0.18}" fill="#fff" opacity=".55" transform="rotate(-30 ${wx} ${wy})"/>
</svg>`;
  }

  // ------------------------------------------------------------ Planeten
  const PLANETS = [
    { key: 'earth', name: 'Erde', glow: '#4fb3ff', bg: 'radial-gradient(circle at 30% 35%, #3ca55c 0 12%, transparent 13%), radial-gradient(circle at 62% 55%, #4caf50 0 15%, transparent 16%), radial-gradient(circle at 45% 78%, #8bc34a 0 8%, transparent 9%), radial-gradient(circle at 75% 25%, #e8f4ff 0 6%, transparent 7%), radial-gradient(circle at 40% 40%, #3fa7ff, #1565c0 60%, #0a2d6b)' },
    { key: 'moon', name: 'Mond', glow: '#cfd8dc', bg: 'radial-gradient(circle at 30% 30%, #9e9e9e 0 7%, transparent 8%), radial-gradient(circle at 65% 60%, #8d8d8d 0 10%, transparent 11%), radial-gradient(circle at 42% 72%, #a5a5a5 0 5%, transparent 6%), radial-gradient(circle at 70% 30%, #9a9a9a 0 4%, transparent 5%), radial-gradient(circle at 40% 40%, #eceff1, #b0bec5 60%, #607d8b)' },
    { key: 'mars', name: 'Mars', glow: '#ff7043', bg: 'radial-gradient(ellipse at 50% 8%, #fff3e0 0 10%, transparent 11%), radial-gradient(circle at 60% 55%, #b2401c 0 14%, transparent 15%), radial-gradient(circle at 30% 65%, #c1501f 0 9%, transparent 10%), radial-gradient(circle at 40% 40%, #ff8a50, #d84315 60%, #6d1b06)' },
    { key: 'ceres', name: 'Ceres', glow: '#bcaaa4', bg: 'radial-gradient(circle at 55% 40%, #fff 0 4%, transparent 5%), radial-gradient(circle at 35% 62%, #8d7b72 0 9%, transparent 10%), radial-gradient(circle at 40% 40%, #bcaaa4, #795548 65%, #3e2723)' },
    { key: 'jupiter', name: 'Jupiter', glow: '#ffcc80', bg: 'radial-gradient(ellipse at 66% 62%, #c1440e 0 8%, transparent 9%), repeating-linear-gradient(180deg, #f3d9b1 0 9%, #d39c62 9% 16%, #f7e7cf 16% 23%, #b9743c 23% 28%)' },
    { key: 'saturn', name: 'Saturn', glow: '#ffe082', ring: '#e8d49a', bg: 'repeating-linear-gradient(180deg, #f6e3a8 0 12%, #e2c27a 12% 20%, #f8ecc3 20% 30%)' },
    { key: 'uranus', name: 'Uranus', glow: '#80deea', ring: '#b2ebf2', ringTilt: 80, bg: 'radial-gradient(circle at 40% 40%, #c8f7f9, #4dd0e1 55%, #00838f)' },
    { key: 'neptune', name: 'Neptun', glow: '#5c6bff', bg: 'radial-gradient(ellipse at 60% 45%, #1a237e 0 9%, transparent 10%), repeating-linear-gradient(170deg, transparent 0 18%, rgba(255,255,255,.12) 18% 21%), radial-gradient(circle at 40% 40%, #7b8cff, #3949ab 55%, #0d1257)' },
    { key: 'pluto', name: 'Pluto', glow: '#ffccbc', bg: 'radial-gradient(circle at 60% 62%, #fff4e8 0 14%, transparent 15%), radial-gradient(circle at 40% 40%, #e6c3a8, #a1735b 60%, #4e342e)' },
    { key: 'kepler', name: 'Kepler-22b', glow: '#69f0ae', bg: 'radial-gradient(circle at 35% 60%, #00c853 0 14%, transparent 15%), radial-gradient(circle at 65% 35%, #1de9b6 0 10%, transparent 11%), radial-gradient(circle at 40% 40%, #64ffda, #00897b 55%, #003d33)' },
    { key: 'proxima', name: 'Proxima b', glow: '#ff80ab', bg: 'radial-gradient(circle at 60% 50%, #ad1457 0 12%, transparent 13%), radial-gradient(circle at 40% 40%, #ffb3d1, #c2185b 55%, #4a0026)' },
    { key: 'trappist', name: 'Trappist-1e', glow: '#b388ff', ring: '#d1c4e9', bg: 'radial-gradient(circle at 40% 40%, #e1bee7, #7e57c2 55%, #311b92)' },
    { key: 'nova', name: 'Nova Prime', glow: '#ffd740', bg: 'radial-gradient(circle at 40% 40%, #fff59d, #ffb300 55%, #e65100)' },
  ];

  function planet(i) {
    if (i < PLANETS.length) return PLANETS[i];
    const base = PLANETS[3 + (i % (PLANETS.length - 3))];
    return Object.assign({}, base, { name: base.name + ' ' + (Math.floor(i / PLANETS.length) + 1) });
  }

  function planetHTML(i, size, extraCls = '') {
    const p = planet(i);
    const ring = p.ring ? `<span class="ring" style="--ring:${p.ring};--tilt:${p.ringTilt || 18}deg"></span>` : '';
    return `<div class="planet ${extraCls} pl-${p.key}" style="--size:${size}px;--glow:${p.glow}"><span class="surface" style="background:${p.bg}"></span>${ring}</div>`;
  }

  function patternSwatch(pattern, body, accent) {
    const id = 's' + uid();
    const def = patternDef(id, pattern, accent);
    return `<svg viewBox="0 0 36 36" width="100%" height="100%"><defs>${def}</defs><rect width="36" height="36" fill="${body}"/>${def ? `<rect width="36" height="36" fill="url(#${id})" opacity=".75"/>` : ''}</svg>`;
  }


  // ------------------------------------------------------------ Feuerwerk
  function fireworks(canvas, opts = {}) {
    const ctx = canvas.getContext('2d');
    const colors = opts.colors || ['#ffd54a', '#4de1ff', '#ff4fa3', '#3ef0a0', '#b18cff', '#ffffff', '#ff7a18'];
    let parts = [], shells = [], running = true, w, h, nextShell = 0;
    function resize() { const d = Math.min(devicePixelRatio || 1, 2); w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = w * d; canvas.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0); }
    resize(); window.addEventListener('resize', resize);
    function explode(x, y, big) {
      const c = colors[Math.floor(Math.random() * colors.length)], c2 = colors[Math.floor(Math.random() * colors.length)];
      const n = big ? 140 : 70;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, sp = (big ? 3 : 2) + Math.random() * (big ? 5 : 3.5);
        parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, decay: .008 + Math.random() * .012, c: i % 3 ? c : c2, px: x, py: y });
      }
    }
    let last = performance.now();
    function frame(t) {
      if (!running) { ctx.clearRect(0, 0, w, h); return; }
      const k = Math.min(3, (t - last) / 16.7); last = t;
      ctx.clearRect(0, 0, w, h);
      if (t > nextShell) {
        shells.push({ x: w * (.15 + Math.random() * .7), y: h, vy: -(h / 60) * (0.9 + Math.random() * .4), ty: h * (.12 + Math.random() * .35) });
        nextShell = t + (opts.interval || 450) * (0.5 + Math.random());
      }
      shells = shells.filter((s) => {
        s.y += s.vy * k; s.vy *= 0.985;
        ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(s.x, s.y, 2.4, 0, 6.283); ctx.fill();
        if (s.y <= s.ty || s.vy > -1) { explode(s.x, s.y, Math.random() < .25); return false; }
        return true;
      });
      ctx.globalCompositeOperation = 'lighter';
      parts = parts.filter((p) => {
        p.px = p.x; p.py = p.y;
        p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.05 * k; p.x += p.vx * k; p.y += p.vy * k; p.life -= p.decay * k;
        ctx.strokeStyle = p.c; ctx.globalAlpha = Math.max(0, p.life); ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(p.px - p.vx * 2, p.py - p.vy * 2); ctx.lineTo(p.x, p.y); ctx.stroke();
        return p.life > 0;
      });
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return { stop() { running = false; }, burst(x, y) { explode(x, y, true); } };
  }

  window.Space = { fireworks, engineerSVG, SKINS, PILOTS, patternSwatch, esc, starfield, rocketSVG, planet, planetHTML, PLANETS, shade };
})();
