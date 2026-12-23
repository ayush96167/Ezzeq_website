// Ezzeq interactive web console, GlassTabs droplet physics, 3D Concert Stage,
// AutoEq real-database explorer, dual-theme switcher, and SHA-256 copy tool.

import {
  STD_127_FREQS,
  STAGE_INSTRUMENTS,
  DEFAULT_PARAMETRIC_BANDS,
  formatEqFreq,
  formatDb,
  prepareCoeffs,
  evalPreparedDb,
  sampleParametric127,
  freqToX,
  xToFreq,
  computePreamp,
  computeRegionEnergies,
  loadProfiles
} from './ezzeq-dsp.js';
import { mountStage } from './stage.js';

const APK_SHA256 = '642E9FC6CAA2D2493DACB3D861DF26DB10A91FDEC65EE4EFE5FFAC9F3B83A88F';

function announce(msg) {
  const live = document.getElementById('ez-live');
  if (!live) return;
  live.textContent = '';
  window.setTimeout(() => { live.textContent = msg; }, 16);
}

function syncRangeFill(input) {
  if (!input) return;
  const min = parseFloat(input.min);
  const max = parseFloat(input.max);
  const val = parseFloat(input.value);
  const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 50;
  input.style.setProperty('--range-pct', `${pct.toFixed(1)}%`);
}

function getTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

function getPalette() {
  const light = getTheme() === 'light';
  return {
    light,
    bg: light ? '#DFE9F3' : '#0D1727',
    surface: light ? '#F8FBFF' : '#132136',
    grid: light ? 'rgba(20,37,61,0.10)' : 'rgba(158,180,207,0.14)',
    zero: light ? 'rgba(20,37,61,0.34)' : 'rgba(158,180,207,0.40)',
    ink: light ? '#14253D' : '#EAF2FC',
    muted: light ? '#354962' : '#9EB4CF',
    signal: light ? '#1444B8' : '#5EB4FF',
    cyan: light ? '#0284C7' : '#38BDF8',
    endBlue: light ? '#0C4A6E' : '#0EA5E9',
    ref: light ? '#B92C49' : '#FF758F',
    amber: light ? '#8A3F09' : '#F5B257',
    ok: light ? '#106032' : '#4ADE80',
    fillTop: light ? 'rgba(2,132,199,0.28)' : 'rgba(56,189,248,0.34)',
    fillMid: light ? 'rgba(20,68,184,0.08)' : 'rgba(94,180,255,0.09)'
  };
}

// ---------- GlassTabs sliding wet-droplet capsule ----------
function syncDroplet(group) {
  const drop = group.querySelector('.ez-gtab__drop');
  const active = group.querySelector('[aria-selected="true"]');
  if (!drop || !active) return;
  const gRect = group.getBoundingClientRect();
  const aRect = active.getBoundingClientRect();
  const x = aRect.left - gRect.left;
  const w = aRect.width;
  drop.style.width = `${w}px`;
  drop.style.transform = `translate3d(${x}px, 0, 0)`;
}

function initGlassTabs(onChange) {
  document.querySelectorAll('[data-gtabs]').forEach(group => {
    const buttons = [...group.querySelectorAll('[role="tab"]')];
    const setActive = (btn, emit = true, moveFocus = false) => {
      const prev = group.querySelector('[aria-selected="true"]');
      const prevIdx = buttons.indexOf(prev);
      const nextIdx = buttons.indexOf(btn);
      buttons.forEach(b => {
        const sel = b === btn;
        b.setAttribute('aria-selected', sel ? 'true' : 'false');
        b.tabIndex = sel ? 0 : -1;
      });
      // Direction-aware viscous wet-droplet stretch while sliding
      const drop = group.querySelector('.ez-gtab__drop');
      if (drop && prevIdx !== -1 && prevIdx !== nextIdx) {
        drop.dataset.dir = nextIdx > prevIdx ? '1' : '-1';
        drop.classList.add('is-flowing');
        window.clearTimeout(drop._flowT);
        drop._flowT = window.setTimeout(() => drop.classList.remove('is-flowing'), 260);
      }
      syncDroplet(group);
      if (moveFocus) btn.focus();
      if (emit) onChange?.(group.dataset.gtabs, btn.dataset.value);
    };
    buttons.forEach((btn, idx) => {
      btn.tabIndex = btn.getAttribute('aria-selected') === 'true' ? 0 : -1;
      btn.addEventListener('click', () => setActive(btn, true, false));
      btn.addEventListener('keydown', e => {
        let targetIdx = -1;
        if (e.key === 'ArrowRight') targetIdx = (idx + 1) % buttons.length;
        else if (e.key === 'ArrowLeft') targetIdx = (idx - 1 + buttons.length) % buttons.length;
        else if (e.key === 'Home') targetIdx = 0;
        else if (e.key === 'End') targetIdx = buttons.length - 1;
        if (targetIdx !== -1) {
          e.preventDefault();
          setActive(buttons[targetIdx], true, true);
        }
      });
    });
    syncDroplet(group);
    new ResizeObserver(() => syncDroplet(group)).observe(group);
  });
}

// ---------- Main Init ----------
async function init() {
  const profiles = await loadProfiles();

  // State shared across Console & Profiles Explorer
  const eqState = {
    mode: 'parametric', // 'parametric' | 'graphic127'
    enabled: true,
    bands: DEFAULT_PARAMETRIC_BANDS.map(b => ({ ...b })),
    selectedIdx: 3, // Band 4 (3380 Hz)
    graphic127: sampleParametric127(DEFAULT_PARAMETRIC_BANDS),
    activeProfileIdx: 0, // Sennheiser HD 600
    showPreEq: true,
    draggingBand: -1,
    drawing127: false
  };

  const detailState = {
    selectedIdx: 0,
    compareIdx: 1, // Sony WH-1000XM5 amber overlay
    viewMode: 'correction', // 'native' | 'correction'
    category: 'all'
  };

  const stageState = {
    selectedId: 'male_vocal',
    soundstage: 0.38,
    reverb: 0.28,
    tilt: 0.10,
    gains: {
      sub_bass: 2.0,
      piano_keys: 0.8,
      drums: 1.5,
      cymbals: 1.2,
      bass_guitar: 1.0,
      guitar: -0.4,
      male_vocal: 2.8,
      female_vocal: 2.4,
      brass: 0.0,
      strings: 1.4
    }
  };


  const stage = mountStage(stageState, STAGE_INSTRUMENTS);

  const views = [...document.querySelectorAll('[data-screen]')];
  const screens = [...document.querySelectorAll('.screens img')];
  views.forEach((button, index) => {
    button.onclick = () => {
      views.forEach(b => b.setAttribute('aria-pressed', b === button));
      screens.forEach((image, i) => image.classList.toggle('selected', index === i));
    };
  });
  views[0].click();

  // Theme Toggle (obsidian night <-> daylight glass)
  const themeBtn = document.getElementById('theme-toggle');
  const applyTheme = (theme, announceChange = false) => {
    const next = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'light' ? '#e3eaf2' : '#0b1320');
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', next === 'light' ? 'true' : 'false');

    }
    try { localStorage.setItem('ezzeq-theme', next); } catch { /* ignore */ }
    renderAll();
    if (announceChange) announce(`Switched to ${next === 'light' ? 'Daylight glass' : 'Obsidian night'} theme`);
  };
  themeBtn.setAttribute('aria-pressed', getTheme() === 'light');
  document.getElementById('jump-127').onclick = () => document.querySelector('[data-value=graphic127]').click();
  document.getElementById('jump-param').onclick = () => document.querySelector('[data-value=parametric]').click();
  themeBtn?.addEventListener('click', () => applyTheme(getTheme() === 'light' ? 'dark' : 'light', true));

  // Init GlassTabs droplet controls
  initGlassTabs((group, val) => {
    if (group === 'eq-mode') {
      eqState.mode = val;
      document.getElementById('ez-param-controls').hidden = val !== 'parametric';
      document.getElementById('ez-127-controls').hidden = val !== 'graphic127';
      renderEqConsole();
    } else if (group === 'detail-mode') {
      detailState.viewMode = val;
      renderDetailPanel();
    }
  });

  const examples = {warm:[5,2.2,0,-1,-2.5],bright:[-2,-1,0,2.5,4],flat:[0,0,0,0,0]};
  document.querySelectorAll('[data-curve]').forEach(button => {
    button.onclick = () => {
      const bands = DEFAULT_PARAMETRIC_BANDS.map((b,i) => ({...b,gain:examples[button.dataset.curve][i]}));
      if(eqState.mode==='parametric') eqState.bands=bands;
      else eqState.graphic127=sampleParametric127(bands);
      eqState.enabled=true;
      renderEqConsole();
      announce(button.textContent+' curve applied');
    };
  });
  const eqCanvas = document.getElementById('ez-eq-canvas');
  const eqTooltip = document.getElementById('ez-eq-tooltip');
  const preampEl = document.getElementById('ez-preamp-readout');
  const powerBtn = document.getElementById('ez-power-btn');
  const autoEqChip = document.getElementById('ez-autoeq-chip');
  const bandStrip = document.getElementById('ez-band-strip');
  const freqRead = document.getElementById('ez-band-freq');
  const gainRead = document.getElementById('ez-band-gain');
  const qRead = document.getElementById('ez-band-q');
  const gainSlider = document.getElementById('ez-gain-slider');
  const qSlider = document.getElementById('ez-q-slider');
  const typeButtons = [...document.querySelectorAll('[data-filter-type]')];

  function getActiveEq127() {
    return eqState.mode === 'parametric'
      ? sampleParametric127(eqState.bands)
      : eqState.graphic127;
  }

  function renderBandControls() {
    if (!bandStrip) return;
    bandStrip.innerHTML = '';
    eqState.bands.forEach((b, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ez-band-pill' + (idx === eqState.selectedIdx ? ' is-selected' : '');
      btn.textContent = String(idx + 1);
      btn.setAttribute('aria-label', `Select band ${idx + 1}: ${formatEqFreq(b.freq)}, ${formatDb(b.gain)}`);
      btn.addEventListener('click', () => {
        eqState.selectedIdx = idx;
        renderEqConsole();
      });
      bandStrip.appendChild(btn);
    });
    const cur = eqState.bands[eqState.selectedIdx] || eqState.bands[0];
    if (cur) {
      freqRead.textContent = formatEqFreq(cur.freq);
      gainRead.textContent = formatDb(cur.gain);
      qRead.textContent = cur.q.toFixed(2);
      gainSlider.value = cur.gain;
      qSlider.value = cur.q;
      syncRangeFill(gainSlider);
      syncRangeFill(qSlider);
      typeButtons.forEach(tb => {
        tb.setAttribute('aria-pressed', tb.dataset.filterType === cur.type ? 'true' : 'false');
      });
    }
  }

  function renderEqConsole() {
    if (!eqCanvas) return;
    const prof = profiles[eqState.activeProfileIdx] || profiles[0];
    const eq127 = getActiveEq127();
    const preamp = eqState.enabled ? computePreamp(eq127) : 0;
    if (preampEl) preampEl.textContent = `Preamp ${formatDb(preamp)}`;

    if (powerBtn) {
      powerBtn.classList.toggle('is-off', !eqState.enabled);
      powerBtn.setAttribute('aria-pressed', eqState.enabled ? 'true' : 'false');
      powerBtn.querySelector('span').textContent = eqState.enabled ? 'EQ on' : 'Bypassed';
    }
    if (autoEqChip) {
      autoEqChip.textContent = eqState.enabled
        ? `AutoEQ: ${prof.name}`
        : `Paused · ${prof.name}`;
      autoEqChip.classList.toggle('is-paused', !eqState.enabled);
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = eqCanvas.getBoundingClientRect();
    const w = Math.max(300, Math.round(rect.width * dpr));
    const h = Math.max(200, Math.round(rect.height * dpr));
    if (eqCanvas.width !== w || eqCanvas.height !== h) {
      eqCanvas.width = w; eqCanvas.height = h;
    }
    const ctx = eqCanvas.getContext('2d');
    const p = getPalette();

    const padL = 44 * dpr, padR = 20 * dpr, padT = 40 * dpr, padB = 34 * dpr;
    const gw = w - padL - padR;
    const gh = h - padT - padB;
    const midY = padT + gh * 0.5;
    const dbRange = 18;
    const dbToY = db => midY - Math.max(-dbRange, Math.min(dbRange, db)) * (gh / (dbRange * 2));

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = p.light ? 'rgba(223,233,243,0.18)' : 'rgba(9,17,29,0.22)';
    ctx.fillRect(0, 0, w, h);

    // Acoustic zone headers (cleanly clear of top legend)
    ctx.fillStyle = p.muted;
    ctx.font = `600 ${Math.round(11 * dpr)}px Manrope, system-ui, sans-serif`;
    const zones = [
      { lbl: 'SUB', f: 34 }, { lbl: 'BASS', f: 115 },
      { lbl: 'MIDS', f: 650 }, { lbl: 'PRES', f: 3400 }, { lbl: 'AIR', f: 12000 }
    ];
    ctx.textAlign = 'center';
    zones.forEach(z => ctx.fillText(z.lbl, padL + freqToX(z.f, gw), padT - 14 * dpr));

    // Vertical log grid lines
    const xTicks = [20, 100, 500, 1000, 4000, 16000];
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = Math.max(1, dpr);
    xTicks.forEach(f => {
      const xx = padL + freqToX(f, gw);
      ctx.beginPath(); ctx.moveTo(xx, padT); ctx.lineTo(xx, padT + gh); ctx.stroke();
    });

    // Horizontal dB grid
    ctx.textAlign = 'right';
    ctx.font = `500 ${Math.round(11 * dpr)}px "JetBrains Mono", monospace`;
    [-12, -6, 0, 6, 12].forEach(db => {
      const yy = dbToY(db);
      ctx.strokeStyle = db === 0 ? p.zero : p.grid;
      ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL + gw, yy); ctx.stroke();
      ctx.fillStyle = p.muted;
      ctx.fillText(db > 0 ? `+${db}` : String(db), padL - 10 * dpr, yy + 4 * dpr);
    });

    // Frequency labels
    ctx.textAlign = 'center';
    xTicks.forEach(f => {
      const lbl = f >= 1000 ? `${f / 1000}k` : String(f);
      ctx.fillText(lbl, padL + freqToX(f, gw), padT + gh + 22 * dpr);
    });

    ctx.save();
    ctx.globalAlpha = eqState.enabled ? 1 : 0.36;

    // AutoEq dashed cranberry reference curve
    if (eqState.showPreEq && prof.gains) {
      ctx.save();
      ctx.setLineDash([6 * dpr, 5 * dpr]);
      ctx.strokeStyle = p.ref;
      ctx.lineWidth = 2.2 * dpr;
      ctx.beginPath();
      prof.gains.forEach((g, i) => {
        const x = padL + (i / 126) * gw;
        const y = dbToY(g);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    }

    // 127-band bars behind curve in 127-band mode
    if (eqState.mode === 'graphic127') {
      const step = gw / 127;
      for (let i = 0; i < 127; i++) {
        const g = eq127[i];
        const y = dbToY(g);
        const x = padL + i * step;
        ctx.fillStyle = g >= 0 ? p.fillTop : 'rgba(255,117,143,0.20)';
        ctx.fillRect(x, Math.min(y, midY), Math.max(1, step - 0.5), Math.abs(y - midY));
      }
    }

    // Gradient fill under active curve
    const fg = ctx.createLinearGradient(0, padT, 0, padT + gh);
    fg.addColorStop(0, p.fillTop);
    fg.addColorStop(0.5, p.fillTop);
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.beginPath();
    eq127.forEach((g, i) => {
      const x = padL + (i / 126) * gw;
      const y = dbToY(g);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.lineTo(padL + gw, padT + gh);
    ctx.lineTo(padL, padT + gh);
    ctx.closePath();
    ctx.fillStyle = fg;
    ctx.fill();

    // Primary curve stroke (cyan -> cobalt -> deep blue, zero purple)
    const lg = ctx.createLinearGradient(padL, 0, padL + gw, 0);
    lg.addColorStop(0, p.cyan);
    lg.addColorStop(0.5, p.signal);
    lg.addColorStop(1, p.endBlue);
    ctx.beginPath();
    eq127.forEach((g, i) => {
      const x = padL + (i / 126) * gw;
      const y = dbToY(g);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = lg;
    ctx.lineWidth = 3.2 * dpr;
    ctx.stroke();

    // Parametric draggable nodes + active dashed vertical guide
    if (eqState.mode === 'parametric') {
      const sel = eqState.bands[eqState.selectedIdx];
      if (sel) {
        const sx = padL + freqToX(sel.freq, gw);
        ctx.save();
        ctx.setLineDash([4 * dpr, 4 * dpr]);
        ctx.strokeStyle = p.signal;
        ctx.lineWidth = 1.4 * dpr;
        ctx.beginPath(); ctx.moveTo(sx, padT); ctx.lineTo(sx, padT + gh); ctx.stroke();
        ctx.restore();
      }
      const cList = prepareCoeffs(eqState.bands);
      eqState.bands.forEach((b, idx) => {
        const nx = padL + freqToX(b.freq, gw);
        const ny = dbToY(evalPreparedDb(cList, b.freq));
        const isSel = idx === eqState.selectedIdx;
        if (isSel) {
          ctx.fillStyle = p.light ? 'rgba(23,72,188,0.16)' : 'rgba(94,180,255,0.22)';
          ctx.beginPath(); ctx.arc(nx, ny, 15 * dpr, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = p.bg;
        ctx.beginPath(); ctx.arc(nx, ny, (isSel ? 8.5 : 6) * dpr, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = isSel ? p.signal : p.ink;
        ctx.lineWidth = (isSel ? 3 : 2) * dpr;
        ctx.stroke();
        if (isSel) {
          ctx.fillStyle = p.signal;
          ctx.beginPath(); ctx.arc(nx, ny, 3.2 * dpr, 0, Math.PI * 2); ctx.fill();
        }
      });
    }

    ctx.restore();
    renderBandControls();
  }

  function pointerToEq(e) {
    const rect = eqCanvas.getBoundingClientRect();
    const padL = 44, padR = 20, padT = 40, padB = 34;
    const x = e.clientX - rect.left - padL;
    const y = e.clientY - rect.top - padT;
    const gw = rect.width - padL - padR;
    const gh = rect.height - padT - padB;
    const freq = xToFreq(x, gw);
    const db = Math.max(-14, Math.min(14, (0.5 - y / gh) * 36));
    return { x, y, gw, gh, freq, db };
  }

  function showTooltip(text, x, y) {
    if (!eqTooltip) return;
    eqTooltip.textContent = text;
    eqTooltip.hidden = false;
    eqTooltip.style.left = `${Math.max(48, Math.min(eqCanvas.clientWidth - 96, x + 44))}px`;
    eqTooltip.style.top = `${Math.max(10, y + 6)}px`;
  }

  eqCanvas?.addEventListener('pointerdown', e => {
    eqCanvas.setPointerCapture(e.pointerId);
    const pt = pointerToEq(e);
    if (eqState.mode === 'parametric') {
      const cList = prepareCoeffs(eqState.bands);
      let best = -1, bestD = 36;
      eqState.bands.forEach((b, idx) => {
        const bx = freqToX(b.freq, pt.gw);
        const by = (0.5 - evalPreparedDb(cList, b.freq) / 36) * pt.gh;
        const d = Math.hypot(pt.x - bx, pt.y - by);
        if (d < bestD) { bestD = d; best = idx; }
      });
      if (best >= 0) {
        eqState.draggingBand = best;
        eqState.selectedIdx = best;
        renderEqConsole();
        showTooltip(`${formatEqFreq(eqState.bands[best].freq)} · ${formatDb(eqState.bands[best].gain)}`, pt.x, pt.y);
      }
    } else {
      eqState.drawing127 = true;
      const idx = Math.round(Math.min(Math.max(pt.x / pt.gw, 0), 1) * 126);
      eqState.graphic127[idx] = pt.db;
      showTooltip(`${formatEqFreq(STD_127_FREQS[idx])} · ${formatDb(pt.db)}`, pt.x, pt.y);
      renderEqConsole();
    }
  });

  eqCanvas?.addEventListener('pointermove', e => {
    const pt = pointerToEq(e);
    if (eqState.draggingBand >= 0 && eqState.mode === 'parametric') {
      const b = eqState.bands[eqState.draggingBand];
      b.freq = Math.round(Math.min(Math.max(pt.freq, 20), 19000));
      b.gain = Number(pt.db.toFixed(1));
      showTooltip(`${formatEqFreq(b.freq)} · ${formatDb(b.gain)}`, pt.x, pt.y);
      renderEqConsole();
    } else if (eqState.drawing127 && eqState.mode === 'graphic127') {
      const idx = Math.round(Math.min(Math.max(pt.x / pt.gw, 0), 1) * 126);
      for (let k = -2; k <= 2; k++) {
        const j = idx + k;
        if (j >= 0 && j < 127) {
          const w = 1 - Math.abs(k) / 3;
          eqState.graphic127[j] = eqState.graphic127[j] * (1 - w) + pt.db * w;
        }
      }
      showTooltip(`${formatEqFreq(STD_127_FREQS[idx])} · ${formatDb(pt.db)}`, pt.x, pt.y);
      renderEqConsole();
    }
  });

  const endEqDrag = () => {
    eqState.draggingBand = -1;
    eqState.drawing127 = false;
    if (eqTooltip) eqTooltip.hidden = true;
  };
  eqCanvas?.addEventListener('pointerup', endEqDrag);
  eqCanvas?.addEventListener('pointercancel', endEqDrag);

  powerBtn?.addEventListener('click', () => {
    eqState.enabled = !eqState.enabled;
    renderEqConsole();
  });

  autoEqChip?.addEventListener('click', () => {
    eqState.activeProfileIdx = (eqState.activeProfileIdx + 1) % profiles.length;
    renderEqConsole();
  });

  gainSlider?.addEventListener('input', e => {
    const b = eqState.bands[eqState.selectedIdx];
    if (b) { b.gain = parseFloat(e.target.value); renderEqConsole(); }
  });
  qSlider?.addEventListener('input', e => {
    const b = eqState.bands[eqState.selectedIdx];
    if (b) { b.q = parseFloat(e.target.value); renderEqConsole(); }
  });
  typeButtons.forEach(tb => {
    tb.addEventListener('click', () => {
      const b = eqState.bands[eqState.selectedIdx];
      if (b) { b.type = tb.dataset.filterType; renderEqConsole(); }
    });
  });

  document.getElementById('ez-smooth-btn')?.addEventListener('click', () => {
    const arr = eqState.graphic127.slice();
    for (let i = 1; i < 126; i++) {
      eqState.graphic127[i] = arr[i - 1] * 0.25 + arr[i] * 0.5 + arr[i + 1] * 0.25;
    }
    renderEqConsole();
  });
  document.getElementById('ez-copypeq-btn')?.addEventListener('click', () => {
    eqState.graphic127 = sampleParametric127(eqState.bands);
    renderEqConsole();
  });
  document.getElementById('ez-flatten-btn')?.addEventListener('click', () => {
    eqState.graphic127 = new Array(127).fill(0);
    renderEqConsole();
  });

  // ---------- Stage mixer ----------
  const stageSpreadInput = document.getElementById('ez-stage-spread');
  const stageReverbInput = document.getElementById('ez-stage-reverb');
  const stageTiltInput = document.getElementById('ez-stage-tilt');
  const goalButtons = [...document.querySelectorAll('[data-stage-goal]')];
  function renderStage() {
    [stageSpreadInput,stageReverbInput,stageTiltInput].forEach(syncRangeFill);
    stage.update();
  }
  stageSpreadInput?.addEventListener('input', e => { stageState.soundstage = parseFloat(e.target.value); renderStage(); });
  stageReverbInput?.addEventListener('input', e => { stageState.reverb = parseFloat(e.target.value); renderStage(); });
  stageTiltInput?.addEventListener('input', e => { stageState.tilt = parseFloat(e.target.value); renderStage(); });
  goalButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const g = btn.dataset.stageGoal;
      stage.resetControls();
      goalButtons.forEach(b => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      if (g === 'neutral') {
        Object.keys(stageState.gains).forEach(k => stageState.gains[k] = 0);
        stageState.soundstage = 0.25; stageState.reverb = 0.12; stageState.tilt = 0;
      } else if (g === 'bassy') {
        Object.keys(stageState.gains).forEach(k => stageState.gains[k] = 0);
        stageState.gains.sub_bass = 4.6; stageState.gains.bass_guitar = 3.2; stageState.gains.drums = 2.6;
        stageState.soundstage = 0.55; stageState.reverb = 0.30; stageState.tilt = -0.35;
      } else if (g === 'vocal') {
        Object.keys(stageState.gains).forEach(k => stageState.gains[k] = 0);
        stageState.gains.male_vocal = 4.0; stageState.gains.female_vocal = 4.2; stageState.gains.strings = 1.5;
        stageState.soundstage = 0.42; stageState.reverb = 0.22; stageState.tilt = 0.25;
      }
      if (stageSpreadInput) stageSpreadInput.value = stageState.soundstage;
      if (stageReverbInput) stageReverbInput.value = stageState.reverb;
      if (stageTiltInput) stageTiltInput.value = stageState.tilt;
      renderStage();
    });
  });

  // ---------- AutoEq Profiles Explorer (#profiles) ----------
  const listEl = document.getElementById('ez-profile-list');
  const filterBtns = [...document.querySelectorAll('[data-cat-filter]')];
  const detailCanvas = document.getElementById('ez-detail-canvas');
  const detailName = document.getElementById('ez-detail-name');
  const detailMeta = document.getElementById('ez-detail-meta');
  const detailRegions = document.getElementById('ez-detail-regions');
  const compareChip = document.getElementById('ez-compare-name');
  const sendEqBtn = document.getElementById('ez-send-eq-btn');

  const search = document.getElementById('model-search');
  search.oninput = renderProfileList;
  function renderProfileList() {
    if (!listEl) return;
    const filtered = profiles
      .map((p, idx) => ({ p, idx }))
      .filter(({ p }) => detailState.category === 'all' || p.category === detailState.category)
      .filter(({p}) => p.name.toLowerCase().includes(search.value.trim().toLowerCase()));
    listEl.textContent = filtered.length ? '' : 'No sample matches. Try another model or type.';
    filtered.forEach(({ p, idx }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSel = idx === detailState.selectedIdx;
      const isCmp = idx === detailState.compareIdx;
      btn.className = 'ez-prof-row' + (isSel ? ' is-selected' : '');
      btn.setAttribute('aria-pressed', isSel ? 'true' : 'false');
      const tag = isSel ? 'Active' : isCmp ? 'Compare' : (p.sig || p.category);
      btn.innerHTML = `<span class="ez-prof-main"><strong>${p.name}</strong><small>${p.source} · ${p.type || p.category}</small></span><span class="ez-prof-tag ${isCmp ? 'is-amber' : ''}">${tag}</span>`;
      btn.addEventListener('click', () => {
        if (detailState.selectedIdx !== idx) {
          detailState.compareIdx = detailState.selectedIdx;
          detailState.selectedIdx = idx;
          renderProfileList();
          listEl.querySelector('.is-selected')?.focus({preventScroll:true});
          renderDetailPanel();
        }
      });
      listEl.appendChild(btn);
    });
  }

  function renderDetailPanel() {
    const prof = profiles[detailState.selectedIdx] || profiles[0];
    const cmp = profiles[detailState.compareIdx];
    if (!prof || !detailCanvas) return;

    if (detailName) detailName.textContent = prof.name;
    if (detailMeta) detailMeta.textContent = `${prof.source} · ${prof.sig || prof.category} · 127 bands`;
    if (compareChip) compareChip.textContent = cmp && cmp !== prof ? `Comparing: ${cmp.name}` : 'No comparison';

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = detailCanvas.getBoundingClientRect();
    const w = Math.max(280, Math.round(rect.width * dpr));
    const h = Math.max(160, Math.round(rect.height * dpr));
    if (detailCanvas.width !== w || detailCanvas.height !== h) {
      detailCanvas.width = w; detailCanvas.height = h;
    }
    const ctx = detailCanvas.getContext('2d');
    const pal = getPalette();

    const padL = 44 * dpr, padR = 18 * dpr, padT = 18 * dpr, padB = 26 * dpr;
    const curveH = Math.round(h * 0.56);
    const gw = w - padL - padR, gh = curveH - padT - padB;
    const midY = padT + gh * 0.5;
    const sign = detailState.viewMode === 'native' ? -1 : 1;
    const dbToY = db => midY - Math.max(-12, Math.min(12, db)) * (gh / 24);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = pal.light ? 'rgba(223,234,246,0.18)' : 'rgba(9,17,29,0.22)';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = Math.max(1, dpr);
    [20, 100, 500, 1000, 4000, 16000].forEach(f => {
      const x = padL + freqToX(f, gw);
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + gh); ctx.stroke();
    });
    [-6, 0, 6].forEach(db => {
      const y = dbToY(db);
      ctx.strokeStyle = db === 0 ? pal.zero : pal.grid;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + gw, y); ctx.stroke();
      ctx.fillStyle = pal.muted;
      ctx.font = `500 ${Math.round(10 * dpr)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'right';
      ctx.fillText(db > 0 ? `+${db}` : String(db), padL - 8 * dpr, y + 3.5 * dpr);
    });

    // Amber comparison curve
    if (cmp && cmp !== prof) {
      ctx.beginPath();
      cmp.gains.forEach((g, i) => {
        const x = padL + (i / 126) * gw;
        const y = dbToY(g * sign);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = pal.amber;
      ctx.lineWidth = 2.0 * dpr;
      ctx.stroke();
    }

    // Active headphone curve
    ctx.beginPath();
    prof.gains.forEach((g, i) => {
      const x = padL + (i / 126) * gw;
      const y = dbToY(g * sign);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = detailState.viewMode === 'native' ? pal.ref : pal.signal;
    ctx.lineWidth = 2.8 * dpr;
    ctx.stroke();

    // Axis ticks
    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'center';
    [20, 100, 500, 1000, 4000, 16000].forEach(f => {
      ctx.fillText(f >= 1000 ? `${f / 1000}k` : String(f), padL + freqToX(f, gw), padT + gh + 18 * dpr);
    });

    // 6 real acoustic region energy bars rendered crisply inside the analyzer canvas
    const regs = computeRegionEnergies(prof.gains.map(g => g * sign));
    const barTop = curveH + 14 * dpr;
    const barAreaH = h - barTop - 14 * dpr;
    const rowH = barAreaH / regs.length;
    const labelX = 18 * dpr;
    const labelW = 68 * dpr;
    const valW = 58 * dpr;
    const trackX = labelX + labelW;
    const trackW = Math.max(60, w - trackX - padR - valW);
    regs.forEach((reg, idx) => {
      const cy = barTop + idx * rowH + rowH * 0.5;
      ctx.fillStyle = pal.muted;
      ctx.font = `500 ${Math.round(11 * dpr)}px Manrope, system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(reg.label, labelX, cy);

      const th = Math.max(6 * dpr, Math.min(9 * dpr, rowH * 0.34));
      ctx.fillStyle = pal.light ? 'rgba(25,44,70,0.10)' : 'rgba(234,242,252,0.10)';
      ctx.beginPath(); ctx.roundRect(trackX, cy - th / 2, trackW, th, th / 2); ctx.fill();

      const pct = Math.min(1, Math.max(0.08, 0.5 + reg.avgDb * 0.052));
      ctx.fillStyle = reg.avgDb < -0.15 ? pal.signal : pal.cyan;
      ctx.beginPath(); ctx.roundRect(trackX, cy - th / 2, trackW * pct, th, th / 2); ctx.fill();

      ctx.fillStyle = pal.ink;
      ctx.font = `500 ${Math.round(11 * dpr)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'right';
      ctx.fillText(formatDb(reg.avgDb), w - padR, cy);
    });
    if (detailRegions) detailRegions.innerHTML = '';
  }

  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      detailState.category = btn.dataset.catFilter;
      filterBtns.forEach(b => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      renderProfileList();
    });
  });

  sendEqBtn?.addEventListener('click', () => {
    eqState.activeProfileIdx = detailState.selectedIdx;
    renderEqConsole();
    const prof = profiles[detailState.selectedIdx];
    if (prof) announce(`Loaded ${prof.name} in equalizer console`);
    document.getElementById('console')?.scrollIntoView({ behavior: 'smooth' });
  });

  // SHA-256 Copy button
  const shaBtn = document.getElementById('ez-copy-sha');
  shaBtn?.addEventListener('click', async () => {
    const label = shaBtn.querySelector('[data-sha-label]');
    try {
      await navigator.clipboard.writeText(APK_SHA256);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = APK_SHA256;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    shaBtn.classList.add('is-copied');
    if (label) label.textContent = 'SHA-256 copied';
    announce('APK SHA-256 checksum copied to clipboard');
    window.setTimeout(() => {
      shaBtn.classList.remove('is-copied');
      if (label) label.textContent = 'Copy SHA-256';
    }, 1800);
  });

  function renderAll() {
    renderEqConsole();
    renderStage();
    renderProfileList();
    renderDetailPanel();
  }

  goalButtons.find(b => b.dataset.stageGoal === "vocal").click();
  renderAll();
  const ro = new ResizeObserver(() => {
    renderEqConsole();
    renderDetailPanel();
  });
  ro.observe(document.body);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
