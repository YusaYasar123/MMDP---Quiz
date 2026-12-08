// MMDP Space Quiz – Echtzeit-Quizserver (Express + Socket.IO)
const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const QRCode = require('qrcode');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const HOST_PIN = (process.env.HOST_PIN || '').trim(); // optional: schützt den Host-Bildschirm
const QUESTIONS_FILE = path.join(__dirname, 'questions.json');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { pingInterval: 10000, pingTimeout: 25000 });

app.use(express.static(path.join(__dirname, 'public'), { index: false }));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'host.html')));
app.get(['/play', '/p'], (req, res) => res.sendFile(path.join(__dirname, 'public', 'play.html')));
app.get('/health', (req, res) => res.send('ok'));
app.get('/qr.svg', async (req, res) => {
  const text = String(req.query.d || '').slice(0, 300);
  if (!text) return res.status(400).end();
  try {
    const svg = await QRCode.toString(text, {
      type: 'svg', margin: 1, errorCorrectionLevel: 'M',
      color: { dark: '#0b1033', light: '#ffffff' },
    });
    res.type('image/svg+xml').send(svg);
  } catch (e) { res.status(500).end(); }
});

// ---------------------------------------------------------------- Fragen
function loadQuiz() {
  const raw = JSON.parse(fs.readFileSync(QUESTIONS_FILE, 'utf8'));
  const s = raw.settings || {};
  const settings = {
    title: s.title || 'MMDP Space Quiz',
    subtitle: s.subtitle || '',
    secondsPerQuestion: Number(s.secondsPerQuestion) || 20,
    maxPoints: Number(s.maxPoints) || 1000,
    minPoints: Number(s.minPoints) || 500,
    revealAnswerInMainRound: !!s.revealAnswerInMainRound,
  };
  const questions = (raw.questions || []).map((q, i) => {
    const type = q.type === 'tf' ? 'tf' : 'mc';
    const out = {
      type,
      question: String(q.question || `Frage ${i + 1}`),
      seconds: Number(q.seconds) || settings.secondsPerQuestion,
      explanation: q.explanation ? String(q.explanation) : '',
    };
    if (type === 'tf') {
      out.answers = ['Wahr', 'Falsch'];
      out.correct = q.correct === true || q.correct === 'wahr' || q.correct === 0 ? 0 : 1;
    } else {
      out.answers = (q.answers || []).map(String).slice(0, 4);
      out.correct = Number(q.correct) || 0;
      if (out.answers.length < 2 || out.correct >= out.answers.length) {
        throw new Error(`Frage ${i + 1}: braucht 2-4 Antworten und einen gültigen "correct"-Index (0 = erste Antwort).`);
      }
    }
    return out;
  });
  if (!questions.length) throw new Error('questions.json enthält keine Fragen.');
  return { settings, questions };
}

let quiz = loadQuiz();
console.log(`${quiz.questions.length} Fragen geladen.`);

// ---------------------------------------------------------------- Spielzustand
const players = new Map(); // id -> player
let phase = 'lobby'; // lobby | countdown | playing | podium
let podiumTimer = null;
const COUNTDOWN_MS = 4000;
const LAUNCH_MS = 2600;
const GRACE_MS = 1200;

const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const PATTERNS = ['plain', 'stripes', 'dots', 'checker', 'zigzag', 'stars', 'rings'];
const SHAPES = ['classic', 'shuttle', 'retro'];
const PILOTS = ['hardhat', 'welder', 'goggles', 'cap', 'scientist', 'headset', 'vr', 'robot'];

function cleanAvatar(a = {}) {
  return {
    body: COLOR_RE.test(a.body) ? a.body : '#e94560',
    accent: COLOR_RE.test(a.accent) ? a.accent : '#f5f5f5',
    pattern: PATTERNS.includes(a.pattern) ? a.pattern : 'plain',
    shape: SHAPES.includes(a.shape) ? a.shape : 'classic',
    pilot: PILOTS.includes(a.pilot) ? a.pilot : 'hardhat',
    skin: [0, 1, 2, 3].includes(a.skin) ? a.skin : 0,
  };
}

function cleanName(n) {
  let name = String(n || '').replace(/\s+/g, ' ').trim().slice(0, 20);
  if (!name) name = 'Crew ' + (players.size + 1);
  const taken = new Set([...players.values()].map((p) => p.name.toLowerCase()));
  let candidate = name, k = 2;
  while (taken.has(candidate.toLowerCase())) candidate = `${name} ${k++}`;
  return candidate;
}

function resetStats(p) {
  clearTimeout(p.qTimer); clearTimeout(p.readyTimer);
  Object.assign(p, {
    score: 0, progress: 0, correctMain: 0, queue: [], retry: [], inRepeat: false,
    current: null, finished: false, finishedAt: null, started: false, lastResult: null,
  });
}

function publicPlayer(p) {
  return {
    id: p.id, name: p.name, avatar: p.avatar, score: p.score, progress: p.progress,
    finished: p.finished, connected: p.connected, inRepeat: p.inRepeat,
  };
}

function ranking() {
  return [...players.values()]
    .sort((a, b) => b.score - a.score || b.progress - a.progress ||
      (a.finishedAt || Infinity) - (b.finishedAt || Infinity) || a.joinedAt - b.joinedAt)
    .map(publicPlayer);
}

function settingsForClient() {
  return {
    title: quiz.settings.title, subtitle: quiz.settings.subtitle,
    total: quiz.questions.length, secondsPerQuestion: quiz.settings.secondsPerQuestion,
    maxPoints: quiz.settings.maxPoints,
  };
}

function hostState() {
  return { phase, settings: settingsForClient(), players: ranking() };
}

let rankTimer = null;
function broadcastRanking() {
  if (rankTimer) return;
  rankTimer = setTimeout(() => {
    rankTimer = null;
    const r = ranking();
    io.to('hosts').emit('ranking', r);
    r.forEach((p, i) => {
      const pl = players.get(p.id);
      if (pl && pl.socketId) io.to(pl.socketId).emit('place', { place: i + 1, of: r.length, score: pl.score });
    });
  }, 250);
}

function emitTo(p, ev, data) { if (p.socketId) io.to(p.socketId).emit(ev, data); }

function playerState(p) {
  const r = ranking();
  return {
    id: p.id, name: p.name, avatar: p.avatar, phase, settings: settingsForClient(),
    score: p.score, progress: p.progress, finished: p.finished, inRepeat: p.inRepeat,
    place: r.findIndex((x) => x.id === p.id) + 1, of: r.length,
    podium: phase === 'podium' ? r : null,
  };
}

// ---------------------------------------------------------------- Ablauf
function startGame() {
  if (phase !== 'lobby' || players.size === 0) return;
  phase = 'countdown';
  for (const p of players.values()) resetStats(p);
  io.emit('game:countdown', { ms: COUNTDOWN_MS, launchMs: LAUNCH_MS });
  io.to('hosts').emit('host:state', hostState());
  setTimeout(() => {
    if (phase !== 'countdown') return;
    phase = 'playing';
    io.to('hosts').emit('host:state', hostState());
    for (const p of players.values()) beginPlayer(p);
  }, COUNTDOWN_MS + LAUNCH_MS);
}

function beginPlayer(p) {
  p.started = true;
  p.queue = quiz.questions.map((_, i) => i);
  if (p.connected) sendNext(p);
}

function sendNext(p) {
  clearTimeout(p.readyTimer);
  if (phase !== 'playing' || p.finished || p.current) return;
  if (p.queue.length === 0) {
    if (!p.inRepeat && p.retry.length) {
      p.inRepeat = true;
      p.queue = p.retry; p.retry = [];
      emitTo(p, 'repeat:intro', { count: p.queue.length });
      broadcastRanking();
      armReady(p, 7000);
      return;
    }
    return finishPlayer(p);
  }
  const qIdx = p.queue.shift();
  askQuestion(p, qIdx);
}

function askQuestion(p, qIdx) {
  const q = quiz.questions[qIdx];
  const durationMs = q.seconds * 1000;
  p.current = { qIdx, askedAt: Date.now(), durationMs, repeat: p.inRepeat };
  sendQuestion(p);
  clearTimeout(p.qTimer);
  p.qTimer = setTimeout(() => resolveAnswer(p, null), durationMs + GRACE_MS);
}

function sendQuestion(p) {
  const c = p.current; if (!c) return;
  const q = quiz.questions[c.qIdx];
  emitTo(p, 'question', {
    qIdx: c.qIdx, number: c.qIdx + 1, total: quiz.questions.length,
    type: q.type, question: q.question, answers: q.answers,
    durationMs: c.durationMs, remainingMs: Math.max(0, c.durationMs - (Date.now() - c.askedAt)),
    repeat: c.repeat, remainingRepeat: c.repeat ? p.queue.length + 1 : 0,
    progress: p.progress,
  });
}

function resolveAnswer(p, choice) {
  const c = p.current; if (!c) return;
  clearTimeout(p.qTimer);
  p.current = null;
  const q = quiz.questions[c.qIdx];
  const elapsed = Date.now() - c.askedAt;
  const timeout = choice === null || elapsed > c.durationMs + GRACE_MS;
  const correct = !timeout && choice === q.correct;
  let points = 0;
  if (correct) {
    if (!c.repeat) {
      const frac = Math.min(1, Math.max(0, (elapsed - 300) / c.durationMs));
      const { maxPoints, minPoints } = quiz.settings;
      points = Math.round(maxPoints - (maxPoints - minPoints) * frac);
      p.score += points;
      p.correctMain++;
    }
    p.progress++;
  } else if (c.repeat) {
    p.queue.push(c.qIdx);
  } else {
    p.retry.push(c.qIdx);
  }
  const reveal = !correct && (c.repeat || quiz.settings.revealAnswerInMainRound);
  p.lastResult = {
    correct, timeout, points, score: p.score, progress: p.progress, repeat: c.repeat,
    correctAnswer: reveal ? q.answers[q.correct] : null,
    explanation: reveal || correct ? q.explanation : '',
    total: quiz.questions.length,
  };
  emitTo(p, 'answer:result', p.lastResult);
  io.to('hosts').emit('fx', { id: p.id, correct, timeout });
  broadcastRanking();
  if (p.connected) armReady(p, reveal ? 12000 : 8000);
}

function armReady(p, ms) {
  clearTimeout(p.readyTimer);
  p.readyTimer = setTimeout(() => {
    if (p.connected) sendNext(p);
  }, ms);
}

function finishPlayer(p) {
  p.finished = true;
  p.finishedAt = Date.now();
  emitTo(p, 'player:finished', { score: p.score, correctMain: p.correctMain, total: quiz.questions.length });
  broadcastRanking();
  checkAllFinished();
}

function checkAllFinished() {
  if (phase !== 'playing') return;
  const list = [...players.values()];
  const done = list.length > 0 && list.every((p) => p.finished || !p.connected) && list.some((p) => p.finished);
  clearTimeout(podiumTimer);
  if (done) {
    podiumTimer = setTimeout(() => {
      const still = [...players.values()].every((p) => p.finished || !p.connected);
      if (still) showPodium();
    }, 3000);
  }
}

function showPodium() {
  if (phase !== 'playing' && phase !== 'countdown') return;
  phase = 'podium';
  clearTimeout(podiumTimer);
  for (const p of players.values()) { clearTimeout(p.qTimer); clearTimeout(p.readyTimer); p.current = null; }
  const r = ranking();
  io.emit('game:podium', { ranking: r });
  io.to('hosts').emit('host:state', hostState());
}

function resetGame() {
  clearTimeout(podiumTimer);
  try { quiz = loadQuiz(); } catch (e) { console.error('Fragen konnten nicht neu geladen werden:', e.message); }
  for (const [id, p] of players) {
    if (!p.connected) { players.delete(id); continue; }
    resetStats(p);
  }
  phase = 'lobby';
  for (const p of players.values()) emitTo(p, 'state', playerState(p));
  io.to('hosts').emit('host:state', hostState());
}

// ---------------------------------------------------------------- Sockets
io.on('connection', (socket) => {
  let me = null; // player
  let isHost = false;

  socket.on('host:hello', ({ pin } = {}) => {
    if (HOST_PIN && String(pin || '') !== HOST_PIN) return socket.emit('host:denied');
    isHost = true;
    socket.join('hosts');
    socket.emit('host:state', hostState());
  });
  const hostOnly = (fn) => (...args) => { if (isHost) fn(...args); };
  socket.on('host:start', hostOnly(startGame));
  socket.on('host:end', hostOnly(showPodium));
  socket.on('host:reset', hostOnly(resetGame));
  socket.on('host:kick', hostOnly((id) => {
    const p = players.get(id); if (!p) return;
    emitTo(p, 'kicked'); clearTimeout(p.qTimer); clearTimeout(p.readyTimer);
    players.delete(id); io.to('hosts').emit('host:state', hostState()); checkAllFinished();
  }));

  function attach(p) {
    if (p.socketId && p.socketId !== socket.id) io.to(p.socketId).emit('kicked', { reason: 'other-device' });
    me = p; p.socketId = socket.id; p.connected = true;
  }

  socket.on('player:join', ({ name, avatar } = {}, ack) => {
    if (me) return;
    const id = crypto.randomUUID();
    const p = { id, name: cleanName(name), avatar: cleanAvatar(avatar), joinedAt: Date.now() };
    resetStats(p);
    players.set(id, p);
    attach(p);
    if (typeof ack === 'function') ack(playerState(p));
    io.to('hosts').emit('host:state', hostState());
    broadcastRanking();
    if (phase === 'playing') setTimeout(() => beginPlayer(p), LAUNCH_MS); // Nachzügler
  });

  socket.on('player:rejoin', ({ id } = {}, ack) => {
    const p = players.get(id);
    if (!p) return typeof ack === 'function' && ack(null);
    attach(p);
    if (typeof ack === 'function') ack(playerState(p));
    io.to('hosts').emit('host:state', hostState());
    if (phase === 'playing') {
      if (!p.started) beginPlayer(p);
      else if (p.current) sendQuestion(p);
      else if (p.finished) emitTo(p, 'player:finished', { score: p.score, correctMain: p.correctMain, total: quiz.questions.length });
      else sendNext(p);
    }
  });

  socket.on('player:update', ({ name, avatar } = {}) => {
    if (!me || phase !== 'lobby') return;
    if (avatar) me.avatar = cleanAvatar(avatar);
    if (name && name.trim() && name.trim() !== me.name) { const old = me.name; me.name = ''; me.name = cleanName(name) || old; }
    emitTo(me, 'state', playerState(me));
    io.to('hosts').emit('host:state', hostState());
  });

  socket.on('player:answer', ({ qIdx, choice } = {}) => {
    if (!me || !me.current || me.current.qIdx !== qIdx) return;
    const c = Number(choice);
    resolveAnswer(me, Number.isInteger(c) ? c : -1);
  });

  socket.on('player:ready', () => { if (me && !me.current) sendNext(me); });

  socket.on('player:leave', () => {
    if (!me) return;
    clearTimeout(me.qTimer); clearTimeout(me.readyTimer);
    players.delete(me.id); me = null;
    io.to('hosts').emit('host:state', hostState()); broadcastRanking(); checkAllFinished();
  });

  socket.on('disconnect', () => {
    if (me && me.socketId === socket.id) {
      me.connected = false; me.socketId = null;
      io.to('hosts').emit('host:state', hostState());
      checkAllFinished();
    }
  });
});

server.listen(PORT, () => console.log(`MMDP Space Quiz läuft auf http://localhost:${PORT}`));
