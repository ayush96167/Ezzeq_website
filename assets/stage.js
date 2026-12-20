import { concert } from './concert.js';
import { sculpture } from './ezzeq-hero3d.js';
import { glassTrail } from './ezzeq-fluid-cursor.js';
import { NCS_PLAYLIST } from './ncs-playlist.js';

const byId = id => document.getElementById(id);

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// Build the live Ezzeq DSP chain (Soundstage matrix -> Instrument Biquads -> Tone -> Reverb -> Limiter -> Analyser).
function buildChain(ctx, instruments) {
  const rate = ctx.sampleRate;
  const input = ctx.createGain();
  const split = ctx.createChannelSplitter(2);
  const merge = ctx.createChannelMerger(2);
  input.connect(split);

  const matrix = [];
  for (let i = 0; i < 4; i++) {
    const level = ctx.createGain();
    split.connect(level, i >> 1);
    level.connect(merge, 0, i % 2);
    matrix.push(level.gain);
  }

  let tail = merge;
  const filters = instruments.filter(i => !i.mirrorOf).flatMap(inst =>
    inst.bands.map(b => {
      const node = ctx.createBiquadFilter();
      node.type = b.type === 'LSC' ? 'lowshelf' : b.type === 'HSC' ? 'highshelf' : 'peaking';
      node.frequency.value = b.f;
      node.Q.value = inst.q;
      tail.connect(node);
      tail = node;
      return { id: inst.id, gain: node.gain, q: node.Q, weight: b.w };
    })
  );

  const tone = ctx.createBiquadFilter();
  tone.type = 'highshelf';
  tone.frequency.value = 900;

  const wet = ctx.createGain();
  const room = ctx.createConvolver();
  const impulse = ctx.createBuffer(2, Math.round(rate * 1.6), rate);
  for (let c = 0; c < 2; c++) {
    const data = impulse.getChannelData(c);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
    }
  }
  room.buffer = impulse;

  const master = ctx.createGain();
  master.gain.value = 0.72;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3;
  limiter.knee.value = 6;
  limiter.ratio.value = 8;

  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  analyser.smoothingTimeConstant = 0.78;
  const bins = new Uint8Array(analyser.frequencyBinCount);

  tail.connect(tone).connect(master);
  tone.connect(room).connect(wet).connect(master);
  master.connect(limiter).connect(analyser).connect(ctx.destination);

  function update(state) {
    const adjust = (param, value) => param.setTargetAtTime(value, ctx.currentTime, 0.025);
    filters.forEach(f => {
      const part = state.controls[f.id];
      const gain = part.enabled ? Math.max(-10, Math.min(10, state.gains[f.id] + part.trim)) : 0;
      adjust(f.gain, gain * f.weight);
      adjust(f.q, part.q);
    });
    adjust(tone.gain, state.tilt * 7);
    adjust(wet.gain, state.reverb * 0.72);
    matrix.forEach((param, i) =>
      adjust(param, 0.5 + (i === 0 || i === 3 ? 1 : -1) * state.soundstage * 0.8)
    );
  }

  function getBeat() {
    analyser.getByteFrequencyData(bins);
    // Low-end energy (sub-bass & kick ~30-160 Hz) drives stage/sculpture pulse.
    let sum = 0;
    for (let i = 1; i <= 5; i++) sum += bins[i];
    const norm = sum / (5 * 255);
    return Math.min(1, Math.max(0, (norm - 0.18) * 1.45));
  }

  return { input, update, getBeat };
}

// Offline synth fallback if an MP3 cannot be reached at all.
function startSynthFallback(ctx, input) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(2, rate * 8, rate);
  const tau = 2 * Math.PI;
  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    for (let i = 0; i < out.length; i++) {
      const t = i / rate, u = t % 0.5, step = Math.floor(t * 4);
      const root = [55, 43.6535, 65.4064, 48.9994][Math.floor(t / 2)];
      const phase = tau * root * (t % 2);
      const pluck = t % 0.25, attack = Math.min(1, pluck * 150);
      const note = [4, 6, 8, 12, 9, 8, 6, 8][(step + ch * 3) % 8];
      const keys = Math.sin(tau * root * note * pluck) * Math.exp(-12 * pluck) * attack;
      const chord = (Math.sin(phase * 4) + Math.sin(phase * 6.006) + Math.sin(phase * (ch ? 9 : 8))) * Math.sin(Math.PI * (t % 2) / 2);
      const kick = Math.sin(tau * (48 * u + 1.8 * (1 - Math.exp(-42 * u)))) * Math.exp(-15 * u);
      const bass = Math.sin(phase) * Math.sin(Math.PI * u * 2);
      const hats = (Math.random() - 0.5) * Math.exp(-55 * pluck) * (step % 2 ? 0.16 : 0.04);
      out[i] = 0.25 * kick + 0.16 * bass + 0.085 * keys + 0.036 * chord + hats;
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.connect(input);
  src.start();
  return src;
}

export function mountStage(state, instruments) {
  const panel = byId('stage'), play = byId('play'), preview = byId('preview');
  const menu = byId('menu');
  menu.onclick = () => menu.setAttribute('aria-expanded', menu.getAttribute('aria-expanded') !== 'true');
  document.querySelector('.mast nav').onclick = () => menu.setAttribute('aria-expanded', false);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') menu.setAttribute('aria-expanded', false); });

  let ctx = null;
  let chain = null;
  let mediaSrc = null;
  let fallbackSrc = null;
  let playing = false;
  let trackIdx = 0;
  let usingFallback = false;
  let playVisible = true, previewVisible = false;

  const liveBeat = () => (playing && chain ? chain.getBeat() : 0);
  const show = concert(state, instruments, () => update(), liveBeat);

  byId('mix').onclick = () => show.enter();
  document.querySelectorAll('.pin').forEach(pin => pin.onclick = () => show.enter(pin.dataset.part));
  const goals = [...panel.querySelectorAll('[data-stage-goal]')];
  const current = () => goals.findIndex(b => b.getAttribute('aria-pressed') === 'true');
  byId('next').onclick = () => goals[(current() + 1) % goals.length].click();
  byId('prev').onclick = () => goals[(Math.max(0, current()) + goals.length - 1) % goals.length].click();
  panel.addEventListener('input', e => {
    if (e.target.type !== 'range' || e.target.id === 'ncs-seek') return;
    goals.forEach(g => g.setAttribute('aria-pressed', 'false'));
    byId('preset').textContent = 'Custom';
  });

  // NCS Playlist Audio Element (same-origin local files enable real-time Web Audio EQ).
  const audio = new Audio();
  audio.preload = 'metadata';
  audio.crossOrigin = 'anonymous';
  audio.src = NCS_PLAYLIST[0].src;

  const trackTitle = byId('ncs-title');
  const trackArtist = byId('ncs-artist');
  const trackLink = byId('ncs-link');
  const seekBar = byId('ncs-seek');
  const timeEl = byId('ncs-time');
  const statusEl = byId('ncs-status');
  const chipsWrap = byId('ncs-chips');
  const prevBtn = byId('ncs-prev');
  const nextBtn = byId('ncs-next');

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function syncPlayButtons() {
    const t = NCS_PLAYLIST[trackIdx];
    stop.hidden = playVisible || previewVisible || !playing;
    play.setAttribute('aria-pressed', playing);
    play.querySelector('span').textContent = playing ? 'Pause Stage' : `Play ${t.title}`;
    play.querySelector('path').setAttribute('d', playing ? 'M4 3h4v14H4zM12 3h4v14h-4z' : 'M5 2l13 8-13 8Z');
    preview.textContent = playing ? `Pause · ${t.title}` : `Play · ${t.title}`;
    show.playing(playing);
  }

  function renderTrackUI() {
    const t = NCS_PLAYLIST[trackIdx];
    if (trackTitle) trackTitle.textContent = t.title;
    if (trackArtist) trackArtist.textContent = t.artist;
    if (trackLink) {
      trackLink.href = t.page;
      trackLink.setAttribute('aria-label', `${t.title} on NoCopyrightSounds`);
    }
    if (chipsWrap) {
      [...chipsWrap.querySelectorAll('button')].forEach((b, i) => {
        b.setAttribute('aria-pressed', i === trackIdx ? 'true' : 'false');
      });
    }
    if (seekBar) {
      seekBar.value = '0';
      seekBar.style.setProperty('--range-pct', '0%');
    }
    if (timeEl) timeEl.textContent = '0:00 / 0:00';
    syncPlayButtons();
  }

  if (chipsWrap) {
    chipsWrap.innerHTML = '';
    NCS_PLAYLIST.forEach((t, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = t.title;
      btn.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
      btn.onclick = () => loadTrack(i, true);
      chipsWrap.append(btn);
    });
  }

  async function ensureAudioGraph() {
    if (!ctx) {
      ctx = new AudioContext();
      chain = buildChain(ctx, instruments);
      mediaSrc = ctx.createMediaElementSource(audio);
      mediaSrc.connect(chain.input);
      chain.update(state);
    }
    if (ctx.state === 'suspended') await ctx.resume();
  }

  async function loadTrack(index, autoplay = true) {
    trackIdx = (index + NCS_PLAYLIST.length) % NCS_PLAYLIST.length;
    const t = NCS_PLAYLIST[trackIdx];
    if (fallbackSrc) {
      try { fallbackSrc.stop(); } catch {}
      fallbackSrc.disconnect();
      fallbackSrc = null;
    }
    usingFallback = false;
    audio.src = t.src;
    audio.currentTime = 0;
    setStatus('Live EQ');
    renderTrackUI();
    if (autoplay) await startPlayback();
  }

  async function startPlayback() {
    try {
      await ensureAudioGraph();
      await audio.play();
      playing = true;
      setStatus(usingFallback ? 'Synth backup' : 'Live EQ');
      syncPlayButtons();
    } catch (err) {
      console.warn('NCS track playback fallback:', err);
      try {
        await ensureAudioGraph();
        if (!fallbackSrc) fallbackSrc = startSynthFallback(ctx, chain.input);
        usingFallback = true;
        playing = true;
        setStatus('Synth backup');
        syncPlayButtons();
      } catch (inner) {
        console.error(inner);
        setStatus('Audio unavailable');
      }
    }
  }

  async function pausePlayback() {
    audio.pause();
    if (ctx && ctx.state === 'running') await ctx.suspend();
    playing = false;
    syncPlayButtons();
  }

  audio.addEventListener('loadedmetadata', () => {
    if (timeEl) timeEl.textContent = `${fmtTime(audio.currentTime)} / ${fmtTime(audio.duration)}`;
  });
  audio.addEventListener('timeupdate', () => {
    if (!seekBar || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    if (document.activeElement !== seekBar) {
      const pct = (audio.currentTime / audio.duration) * 100;
      seekBar.value = pct.toFixed(2);
      seekBar.style.setProperty('--range-pct', `${pct.toFixed(1)}%`);
    }
    if (timeEl) timeEl.textContent = `${fmtTime(audio.currentTime)} / ${fmtTime(audio.duration)}`;
  });
  audio.addEventListener('ended', () => loadTrack(trackIdx + 1, true));
  audio.addEventListener('error', () => {
    // Graceful fallback if local MP3 isn't present.
    const t = NCS_PLAYLIST[trackIdx];
    if (audio.src.includes(t.src) && t.stream) {
      audio.src = t.stream;
      setStatus('NCS stream');
      if (playing) audio.play().catch(() => {});
    }
  });

  if (seekBar) {
    seekBar.addEventListener('input', () => {
      const pct = parseFloat(seekBar.value) || 0;
      seekBar.style.setProperty('--range-pct', `${pct.toFixed(1)}%`);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = (pct / 100) * audio.duration;
      }
    });
  }
  if (prevBtn) prevBtn.onclick = () => loadTrack(trackIdx - 1, playing);
  if (nextBtn) nextBtn.onclick = () => loadTrack(trackIdx + 1, playing);

  const stop = byId('stop-demo');
  stop.onclick = () => play.click();
  new IntersectionObserver(([entry]) => {
    playVisible = entry.isIntersecting;
    stop.hidden = playVisible || previewVisible || !playing;
  }).observe(play);
  new IntersectionObserver(([entry]) => {
    previewVisible = entry.isIntersecting;
    stop.hidden = playVisible || previewVisible || !playing;
  }).observe(preview);

  play.onclick = preview.onclick = async event => {
    if (event.currentTarget === play && !playing) show.enter();
    if (playing) await pausePlayback();
    else await startPlayback();
  };

  renderTrackUI();

  const canvas = byId('sculpture'), motion = byId('motion');
  let draw;
  try { draw = sculpture(canvas); } catch (err) { console.warn(err); }
  if (!draw) {
    canvas.classList.add('still');
    canvas.setAttribute('aria-label', 'Stage sound wave');
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches, visible = true, frame = 0, prev = 0, clock = 0, drag = null, angle = 0, x = 0, y = 0, yaw = 0, pitch = 0;
  const trail = glassTrail();
  const smooth = { ...state };
  function render(now) {
    frame = 0;
    if (!visible || document.hidden || !draw) return;
    const dt = Math.min(50, now - prev);
    prev = now;
    if (!paused) clock += dt * 0.00048;
    const ease = paused ? 1 : 1 - Math.exp(-dt / 190);
    for (const key of ['soundstage', 'reverb', 'tilt']) smooth[key] += (state[key] - smooth[key]) * ease;
    yaw += (angle + (paused ? 0 : x * 0.24 + Math.sin(clock) * 0.14) - yaw) * ease;
    pitch += ((paused ? 0 : y * 0.2) - pitch) * ease;
    const beat = playing && !paused ? liveBeat() : 0;
    draw(clock, yaw, pitch, beat, smooth);
    if (!paused) request();
  }
  function request() { if (!frame) frame = requestAnimationFrame(render); }
  function setPaused(value) {
    paused = value;
    motion.textContent = paused ? '▷' : 'Ⅱ';
    motion.setAttribute('aria-label', paused ? 'Resume animation' : 'Pause animation');
    trail(paused);
    show.pause(paused);
    request();
  }
  setPaused(paused);
  reduced.onchange = e => setPaused(e.matches);
  motion.onclick = byId('pause-show').onclick = () => setPaused(!paused);
  window.addEventListener('pointermove', e => {
    x = e.clientX / innerWidth - 0.5; y = e.clientY / innerHeight - 0.5;
    if (drag !== null) { angle += (e.clientX - drag) * 0.009; drag = e.clientX; request(); }
  });
  canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); drag = e.clientX; };
  canvas.onlostpointercapture = () => drag = null;
  new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio, 1.65, 1450 / canvas.clientWidth);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    request();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; request(); }).observe(canvas);
  document.addEventListener('visibilitychange', request);

  function update() {
    show.update();
    byId('preset').textContent = goals[current()]?.textContent || 'Custom';
    chain?.update(state);
    request();
  }
  return { update, resetControls: show.resetControls };
}
