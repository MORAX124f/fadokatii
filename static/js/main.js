/* main.js — the opening, the sky, the bouquet stage, the vinyl player and the letter. */
(function () {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const body = document.body;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;

  // ------------------------------------------------------------------ music
  const audio = $('#music');
  const player = $('#player');
  const toggle = $('#playToggle');
  const disc = $('#disc');
  let userPaused = false;
  let fadeTimer = 0;

  function setState(state) {
    player.dataset.state = state;
    const playing = state === 'playing';
    toggle.setAttribute('aria-pressed', String(playing));
    toggle.setAttribute('aria-label', playing ? 'Pause music' : 'Play music');
  }

  function fadeIn() {
    clearInterval(fadeTimer);
    audio.volume = 0;
    fadeTimer = setInterval(() => {
      audio.volume = Math.min(0.9, audio.volume + 0.05); // iOS ignores volume; harmless there
      if (audio.volume >= 0.9) clearInterval(fadeTimer);
    }, 80);
  }

  function play() {
    if (audio.readyState < 3) setState('loading');
    const attempt = audio.play();
    fadeIn();
    if (attempt && attempt.catch) {
      attempt.catch((err) => {
        clearInterval(fadeTimer);
        audio.volume = 0.9;
        setState(err && err.name === 'NotAllowedError' ? 'blocked' : 'paused');
      });
    }
  }

  audio.addEventListener('playing', () => setState('playing'));
  audio.addEventListener('pause', () => { if (player.dataset.state !== 'blocked') setState('paused'); });
  audio.addEventListener('waiting', () => { if (!audio.paused) setState('loading'); });
  audio.addEventListener('error', () => setState('paused'));

  toggle.addEventListener('click', () => {
    if (audio.paused) { userPaused = false; play(); }
    else { userPaused = true; audio.pause(); }
  });

  if ('mediaSession' in navigator && window.MediaMetadata) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: audio.dataset.title, artist: audio.dataset.artist, album: 'فدوكاتيي ♡' });
  }

  // Try to start right away; browsers that block autoplay leave the record waiting for a tap.
  play();

  // The record spins up and slows down smoothly with the music.
  let discAngle = 0, discSpeed = 0;
  function spinDisc(dt) {
    const target = player.dataset.state === 'playing' ? 1 : 0;
    discSpeed += (target - discSpeed) * Math.min(1, dt * (target ? 1.6 : 2.4));
    if (discSpeed < 0.002 && !target) discSpeed = 0;
    discAngle = (discAngle + discSpeed * 160 * dt) % 360;
    disc.style.transform = `rotate(${discAngle.toFixed(2)}deg)`;
  }

  // ------------------------------------------------------------------ sky
  const sky = $('#sky');
  const sctx = sky.getContext('2d');
  let stars = [], motes = [], skyW = 0, skyH = 0;
  const moteSprite = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,220,232,1)'); grad.addColorStop(0.25, 'rgba(255,170,200,.55)'); grad.addColorStop(1, 'rgba(255,150,190,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64); return c;
  })();

  function sizeSky() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    skyW = window.innerWidth; skyH = window.innerHeight;
    sky.width = Math.round(skyW * dpr); sky.height = Math.round(skyH * dpr);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(170, Math.round(skyW * skyH / 8000));
    stars = Array.from({ length: n }, () => ({
      x: Math.random() * skyW, y: Math.random() * skyH, r: 0.3 + Math.random() ** 3 * 1.3,
      tw: 0.6 + Math.random() * 2.2, ph: Math.random() * 6.28, warm: Math.random() < 0.3,
    }));
    motes = Array.from({ length: coarse ? 16 : 28 }, () => newMote(true));
  }
  function newMote(anywhere) {
    return { x: Math.random() * skyW, y: anywhere ? Math.random() * skyH : skyH + 20, s: 4 + Math.random() * 12,
      v: 6 + Math.random() * 14, sway: 10 + Math.random() * 30, ph: Math.random() * 6.28, a: 0.15 + Math.random() * 0.4 };
  }
  function drawSky(time, dt) {
    sctx.clearRect(0, 0, skyW, skyH);
    for (const s of stars) {
      const a = reduceMotion ? 0.6 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * s.tw + s.ph));
      sctx.fillStyle = s.warm ? `rgba(255,214,196,${a * 0.8})` : `rgba(255,240,246,${a * 0.75})`;
      sctx.beginPath(); sctx.arc(s.x, s.y, s.r, 0, 6.283); sctx.fill();
    }
    for (const m of motes) {
      if (!reduceMotion) { m.y -= m.v * dt; m.ph += dt * 0.4; }
      if (m.y < -30) Object.assign(m, newMote(false));
      sctx.globalAlpha = m.a * (0.6 + 0.4 * Math.sin(m.ph * 2));
      sctx.drawImage(moteSprite, m.x + Math.sin(m.ph) * m.sway - m.s, m.y - m.s, m.s * 2, m.s * 2);
    }
    sctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ bouquet stage
  const stage = $('#bouquet');
  const ctx = stage.getContext('2d');
  const tier = coarse || Math.min(screen.width, screen.height) < 700 ? 300 : 360;
  let renderer = null;
  const rect = { x: 0, y: 0, w: 0, h: 0 };
  let dpr = 1;
  const glow = document.createElement('canvas'), gctx = glow.getContext('2d');
  const haze = document.createElement('canvas'), hctx = haze.getContext('2d');

  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth, H = window.innerHeight;
    stage.width = Math.round(W * dpr); stage.height = Math.round(H * dpr);
    const top = $('.masthead').getBoundingClientRect().bottom + 2;
    const bottom = $('.cta').getBoundingClientRect().top - 4;
    const aspect = window.BouquetRenderer.ASPECT;
    let h = Math.max(200, bottom - top), w = h * aspect;
    if (w > W * 1.02) { w = W * 1.02; h = w / aspect; }
    rect.w = w; rect.h = h; rect.x = (W - w) / 2; rect.y = top + (bottom - top - h) / 2;
    const root = document.documentElement.style;
    root.setProperty('--halo-x', `${rect.x + w / 2}px`);
    root.setProperty('--halo-y', `${rect.y + h * 0.36}px`);
    root.setProperty('--halo-w', `${w * 1.05}px`);
  }

  function buildRenderer() {
    renderer = new window.BouquetRenderer(tier);
    glow.width = Math.ceil(renderer.bw / 3); glow.height = Math.ceil(renderer.bh / 3);
    haze.width = Math.ceil(renderer.bw / 9); haze.height = Math.ceil(renderer.bh / 9);
  }

  // Drag to turn the bouquet; it keeps a little momentum.
  let yawOffset = 0, yawVel = 0, dragging = false, lastX = 0;
  stage.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; yawVel = 0; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX; lastX = e.clientX;
    const turn = dx / Math.max(rect.w, 1) * 3.2;
    yawOffset += turn; yawVel = turn * 60;
  });
  const endDrag = () => { dragging = false; };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  let bouquetStart = -1, wantStart = false, slowFrames = 0, skip = false;
  function drawBouquet(now, dt) {
    if (!renderer || !wantStart) return;
    if (bouquetStart < 0) bouquetStart = now; // the intro starts once the bouquet is built
    if (!dragging) { yawOffset += yawVel * dt; yawVel *= Math.exp(-dt * 2.5); }
    // On slow devices draw the bouquet every other frame instead of stuttering.
    if (skip) { skip = false; return; }
    const t0 = performance.now();
    const time = reduceMotion ? Math.max((now - bouquetStart) / 1000, 7) : (now - bouquetStart) / 1000;
    const img = renderer.render(time, yawOffset);
    const x = rect.x * dpr, y = rect.y * dpr, w = rect.w * dpr, h = rect.h * dpr;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, stage.width, stage.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x, y, w, h);
    gctx.clearRect(0, 0, glow.width, glow.height);
    gctx.drawImage(img, 0, 0, glow.width, glow.height);
    hctx.clearRect(0, 0, haze.width, haze.height);
    hctx.drawImage(glow, 0, 0, haze.width, haze.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.32;
    ctx.drawImage(glow, x, y, w, h);
    ctx.globalAlpha = 0.28;
    ctx.drawImage(haze, x - w * 0.03, y - h * 0.03, w * 1.06, h * 1.06);
    const cost = performance.now() - t0;
    slowFrames = cost > 26 ? Math.min(slowFrames + 1, 60) : Math.max(slowFrames - 1, 0);
    if (slowFrames > 20) skip = true;
  }

  function startBouquet() {
    wantStart = true;
    stage.classList.add('is-live');
    body.classList.add('is-live');
  }

  // ------------------------------------------------------------------ opening
  const veil = $('#veil');
  $('#enter').addEventListener('click', () => {
    if (audio.paused && !userPaused) play();
    veil.classList.add('is-gone');
    body.classList.remove('is-veiled');
    startBouquet();
    setTimeout(() => veil.remove(), 1800);
  });

  // ------------------------------------------------------------------ letter
  const layer = $('#letterLayer');
  const opener = $('#openLetter');
  const message = $('#letterMessage');
  const sign = $('.letter-sign');
  const timers = [];
  // Reveal word by word: whole words keep Arabic letters joined.
  const words = message.textContent.trim().split(/\s+/);
  message.textContent = '';
  words.forEach((word, i) => {
    const span = document.createElement('span');
    span.className = 'w'; span.textContent = word;
    span.style.transitionDelay = `${(0.5 + i * 0.11).toFixed(2)}s`;
    message.append(span, i < words.length - 1 ? ' ' : '');
  });
  sign.style.setProperty('--sign-delay', `${(0.9 + words.length * 0.11).toFixed(2)}s`);

  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function openLetter() {
    timers.splice(0).forEach(clearTimeout);
    layer.classList.remove('is-open', 'is-flap', 'is-read');
    layer.style.opacity = '';
    layer.hidden = false;
    void layer.offsetWidth;
    layer.classList.add('is-open');
    later(() => layer.classList.add('is-flap'), 750);
    later(() => { layer.classList.add('is-read'); $('.letter-close').focus({ preventScroll: true }); }, 1900);
  }
  function closeLetter() {
    if (layer.hidden) return;
    timers.splice(0).forEach(clearTimeout);
    layer.style.transition = 'opacity .6s ease';
    layer.style.opacity = '0';
    later(() => {
      layer.hidden = true;
      layer.classList.remove('is-open', 'is-flap', 'is-read');
      layer.style.transition = ''; layer.style.opacity = '';
      opener.focus({ preventScroll: true });
    }, 620);
  }
  opener.addEventListener('click', (e) => {
    const r = opener.getBoundingClientRect(), size = Math.max(r.width, r.height) * 2.2;
    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    Object.assign(ripple.style, { width: `${size}px`, height: `${size}px`, left: `${(e.clientX || r.left + r.width / 2) - r.left}px`, top: `${(e.clientY || r.top + r.height / 2) - r.top}px` });
    opener.appendChild(ripple);
    setTimeout(() => ripple.remove(), 900);
    openLetter();
  });
  layer.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeLetter(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLetter(); });

  // ------------------------------------------------------------------ loop
  function resize() { sizeSky(); layout(); }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    drawSky(now / 1000, dt);
    spinDisc(dt);
    drawBouquet(now, dt);
    requestAnimationFrame(frame);
  }

  resize();
  // Build the bouquet after the opening has painted, so the title fades in smoothly.
  setTimeout(() => { buildRenderer(); }, 60);
  requestAnimationFrame(frame);

  // Small debug hook for testing: window.__fadak.state()
  window.__fadak = { state: () => ({ music: player.dataset.state, paused: audio.paused, time: audio.currentTime, points: renderer && renderer.pointCount }) };
})();
