// Ezzeq Whole-Page Water Wave Ripple Engine (WebGL2 2D Shallow-Water Wave Equation).
// - Zero dye tubes, zero sausages: solves d2h/dt2 = c^2 * laplacian(h) - damping * dh/dt
//   in a ping-pong heightfield (prev/curr packed into RG16F/RGBA16F).
// - Speed & shake-intensity threshold:
//     * Slow mouse movement -> calm mirror water (barely noticeable)
//     * Medium glide        -> soft, wide capillary ripples radiating outward
//     * Heavy shake / flick -> strong layered circular wave trains across the whole viewport
//     * Click / tap         -> clean stone-in-water concentric ring expanding across the page
// - Strictly on the bottom layer (z-index: 0, behind all text/UI/sculpture/cards).
// - Automatic half-float FBO check + silky Canvas2D ring fallback.
// - Exports both glassTrail() (for stage.js) and mountFluidCursor() (for subpages).

const BASE_VS = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

// Discrete 2D wave solver: R = current height h(t), G = previous height h(t-1)
const WAVE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uState;
uniform vec2 uTexel;
uniform float uDamping;
uniform vec4 uDrop;    // xy = uv, z = radius, w = signed impulse strength
uniform vec4 uClick;   // xy = uv, z = radius, w = impulse strength
uniform float uAspect;
out vec4 fragColor;

void main() {
  vec2 s = texture(uState, vUv).rg;
  float h = s.r;
  float hPrev = s.g;

  float L = texture(uState, vUv - vec2(uTexel.x, 0.0)).r;
  float R = texture(uState, vUv + vec2(uTexel.x, 0.0)).r;
  float T = texture(uState, vUv + vec2(0.0, uTexel.y)).r;
  float B = texture(uState, vUv - vec2(0.0, uTexel.y)).r;

  // Soft absorbing edge fade so waves dissolve smoothly at screen edges instead of reflecting harshly
  float edgeX = smoothstep(0.0, 0.06, vUv.x) * smoothstep(0.0, 0.06, 1.0 - vUv.x);
  float edgeY = smoothstep(0.0, 0.06, vUv.y) * smoothstep(0.0, 0.06, 1.0 - vUv.y);
  float edge = mix(0.86, 1.0, edgeX * edgeY);

  float next = ((L + R + T + B) * 0.5 - hPrev) * uDamping * edge;

  // Speed/shake-gated pointer impulse (Gaussian displacement — always radial, never a tube!)
  if (abs(uDrop.w) > 0.0005) {
    vec2 d = vec2((vUv.x - uDrop.x) * uAspect, vUv.y - uDrop.y);
    float r2 = dot(d, d);
    next += uDrop.w * exp(-r2 / max(uDrop.z, 1e-5));
  }

  // Click stone-in-water impulse (crisp concentric splash)
  if (abs(uClick.w) > 0.0005) {
    vec2 d = vec2((vUv.x - uClick.x) * uAspect, vUv.y - uClick.y);
    float r2 = dot(d, d);
    next += uClick.w * exp(-r2 / max(uClick.z, 1e-5));
  }

  next = clamp(next, -1.35, 1.35);
  fragColor = vec4(next, h, 0.0, 1.0);
}`;

// Pure optical water surface shading (specular highlights + cool trough refraction — zero paint/tubes)
const RENDER_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uState;
uniform vec2 uTexel;
uniform float uDark;
out vec4 fragColor;

void main() {
  float hL = texture(uState, vUv - vec2(uTexel.x * 1.6, 0.0)).r;
  float hR = texture(uState, vUv + vec2(uTexel.x * 1.6, 0.0)).r;
  float hB = texture(uState, vUv - vec2(0.0, uTexel.y * 1.6)).r;
  float hT = texture(uState, vUv + vec2(0.0, uTexel.y * 1.6)).r;

  float dx = (hR - hL) * 1.65;
  float dy = (hT - hB) * 1.65;
  float slope = length(vec2(dx, dy));
  if (slope < 0.008) {
    fragColor = vec4(0.0);
    return;
  }

  vec3 N = normalize(vec3(-dx, -dy, 1.0));
  vec3 V = vec3(0.0, 0.0, 1.0);

  // Whisper-soft opposing skylight reflections
  vec3 L1 = normalize(vec3(-0.48, 0.76, 0.78));
  vec3 L2 = normalize(vec3(0.56, -0.58, 0.70));
  float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 42.0);
  float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 28.0);
  float facing = dot(N.xy, normalize(vec2(-0.52, 0.85)));

  // Light theme: delicate sunlit water shimmer
  vec3 crestLight = vec3(1.0, 1.0, 1.0);
  vec3 troughLight = vec3(0.18, 0.38, 0.90);
  vec3 colLight = mix(troughLight, crestLight, smoothstep(-0.25, 0.35, facing));
  float aLight = smoothstep(0.02, 0.48, slope) * 0.12 + spec1 * 0.22 + spec2 * 0.08;

  // Dark theme: soft subtle glacial shimmer (never harsh chrome/mercury)
  vec3 crestDark = vec3(0.76, 0.92, 1.0);
  vec3 troughDark = vec3(0.12, 0.36, 0.68);
  vec3 colDark = mix(troughDark, crestDark, smoothstep(-0.25, 0.35, facing));
  float aDark = smoothstep(0.02, 0.48, slope) * 0.10 + spec1 * 0.20 + spec2 * 0.07;

  vec3 col = mix(colLight, colDark, uDark);
  float alpha = clamp(mix(aLight, aDark, uDark), 0.0, mix(0.22, 0.19, uDark));

  // Premultiplied alpha for spotless optical blending
  fragColor = vec4(col * alpha, alpha);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { gl.deleteShader(s); return null; }
  return s;
}

function makeProg(gl, fsSrc) {
  const vs = compile(gl, gl.VERTEX_SHADER, BASE_VS);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const p = gl.createProgram();
  gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { gl.deleteProgram(p); return null; }
  return p;
}

function createFBO(gl, w, h, internalFormat, format, type) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (!ok) { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); return null; }
  return { fbo, tex, w, h, texelX: 1 / w, texelY: 1 / h };
}

export function mountFluidCursor({ getTheme, onPointerUpdate, onRipple } = {}) {
  const readTheme = () => getTheme ? getTheme() : (document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.getElementById('ez-fluid-cursor')?.remove();
  document.querySelectorAll('.ez-reticle').forEach(el => el.remove());

  const canvas = document.createElement('canvas');
  canvas.id = 'ez-fluid-cursor';
  canvas.className = 'ez-fluid-cursor';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);

  let paused = false;
  let rafId = 0;
  let lastT = performance.now();
  let darkMix = readTheme() === 'light' ? 0 : 1;
  let energy = 0;

  // Pointer velocity & shake acceleration tracker
  let prevX = 0.5, prevY = 0.5;
  let prevVx = 0, prevVy = 0;
  let hasMoved = false;
  let lastMoveT = 0;
  let dropQueued = { x: 0.5, y: 0.5, r: 0.0007, s: 0 };
  let clickQueued = { x: 0.5, y: 0.5, r: 0.0012, s: 0 };
  let stepAccum = 0;

  let gl = null;
  let useGL = false;
  let pWave = null, pRender = null, vao = null;
  let bufA = null, bufB = null;
  let uWave = null, uRender = null;

  try {
    gl = canvas.getContext('webgl2', {
      alpha: true, antialias: false, depth: false, stencil: false,
      premultipliedAlpha: true, powerPreference: 'high-performance'
    });
  } catch { gl = null; }

  if (gl && !reduced) {
    const extFloat = gl.getExtension('EXT_color_buffer_float');
    const extHalf = gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('OES_texture_float_linear');
    gl.getExtension('OES_texture_half_float_linear');
    if (extFloat || extHalf) {
      const simW = 240, simH = 144;
      bufA = createFBO(gl, simW, simH, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT);
      bufB = createFBO(gl, simW, simH, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT);
      pWave = makeProg(gl, WAVE_FS);
      pRender = makeProg(gl, RENDER_FS);
      if (bufA && bufB && pWave && pRender) {
        vao = gl.createVertexArray();
        uWave = {
          state: gl.getUniformLocation(pWave, 'uState'),
          texel: gl.getUniformLocation(pWave, 'uTexel'),
          damping: gl.getUniformLocation(pWave, 'uDamping'),
          drop: gl.getUniformLocation(pWave, 'uDrop'),
          click: gl.getUniformLocation(pWave, 'uClick'),
          aspect: gl.getUniformLocation(pWave, 'uAspect')
        };
        uRender = {
          state: gl.getUniformLocation(pRender, 'uState'),
          texel: gl.getUniformLocation(pRender, 'uTexel'),
          dark: gl.getUniformLocation(pRender, 'uDark')
        };
        useGL = true;
      }
    }
  }

  // Analytical Canvas2D concentric ripple ring fallback
  const rings2d = [];
  const ctx2d = !useGL ? canvas.getContext('2d') : null;

  function resize() {
    const scale = useGL ? Math.min(window.devicePixelRatio || 1, 1.0) : 1;
    const w = Math.max(2, Math.round(window.innerWidth * scale));
    const h = Math.max(2, Math.round(window.innerHeight * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h;
    }
  }

  function stepGL(dt) {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    gl.bindVertexArray(vao);
    gl.disable(gl.BLEND);

    // Fixed-timestep wave propagation keeps ripple speed silky & consistent on 60Hz/120Hz/SwiftShader
    stepAccum = Math.min(stepAccum + dt, 0.05);
    const fixed = 1 / 60;
    let first = true;
    while (stepAccum >= fixed || first) {
      stepAccum = Math.max(0, stepAccum - fixed);
      first = false;

      gl.bindFramebuffer(gl.FRAMEBUFFER, bufB.fbo);
      gl.viewport(0, 0, bufB.w, bufB.h);
      gl.useProgram(pWave);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, bufA.tex);
      gl.uniform1i(uWave.state, 0);
      gl.uniform2f(uWave.texel, bufA.texelX, bufA.texelY);
      gl.uniform1f(uWave.damping, 0.968);
      gl.uniform4f(uWave.drop, dropQueued.x, dropQueued.y, dropQueued.r, dropQueued.s);
      gl.uniform4f(uWave.click, clickQueued.x, clickQueued.y, clickQueued.r, clickQueued.s);
      gl.uniform1f(uWave.aspect, aspect);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const tmp = bufA; bufA = bufB; bufB = tmp;
      // Consume impulses once per event
      dropQueued.s = 0;
      clickQueued.s = 0;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(pRender);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, bufA.tex);
    gl.uniform1i(uRender.state, 0);
    gl.uniform2f(uRender.texel, bufA.texelX, bufA.texelY);
    gl.uniform1f(uRender.dark, darkMix);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function step2D(dt) {
    if (!ctx2d) return;
    const w = canvas.width, h = canvas.height;
    ctx2d.clearRect(0, 0, w, h);
    const dark = darkMix > 0.5;
    for (let i = rings2d.length - 1; i >= 0; i--) {
      const r = rings2d[i];
      r.rad += dt * r.speed;
      r.life -= dt * r.decay;
      if (r.life <= 0) { rings2d.splice(i, 1); continue; }
      ctx2d.strokeStyle = dark ? `rgba(160,224,255,${r.life * 0.42})` : `rgba(33,63,250,${r.life * 0.24})`;
      ctx2d.lineWidth = Math.max(0.8, 1.8 * r.life);
      ctx2d.beginPath();
      ctx2d.arc(r.x * w, (1 - r.y) * h, r.rad * h, 0, Math.PI * 2);
      ctx2d.stroke();
    }
  }

  function tick(now) {
    rafId = 0;
    const dt = Math.min((now - lastT) / 1000, 0.04);
    lastT = now;

    const targetDark = readTheme() === 'light' ? 0 : 1;
    darkMix += (targetDark - darkMix) * Math.min(1, dt * 8);
    energy *= Math.pow(0.28, dt);

    if (!paused && !reduced) {
      resize();
      if (useGL) stepGL(dt);
      else step2D(dt);
    }

    const keepRunning = !paused && !reduced && !document.hidden &&
      (energy > 0.008 || Math.abs(dropQueued.s) > 0 || Math.abs(clickQueued.s) > 0 || rings2d.length > 0);
    if (keepRunning) rafId = requestAnimationFrame(tick);
  }

  function kick() {
    if (!rafId && !paused && !reduced && !document.hidden) {
      lastT = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  const onPointerMove = e => {
    if (e.pointerType === 'touch' || reduced || paused || document.querySelector('dialog[open]')) return;
    const now = performance.now();
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const nx = e.clientX / vw;
    const ny = 1 - e.clientY / vh;

    if (!hasMoved) {
      hasMoved = true;
      prevX = nx; prevY = ny; prevVx = 0; prevVy = 0; lastMoveT = now;
      return;
    }

    const dt = Math.max(0.008, Math.min(0.1, (now - lastMoveT) / 1000));
    lastMoveT = now;
    const vx = (nx - prevX) / dt;
    const vy = (ny - prevY) / dt;
    const speed = Math.hypot(vx, vy); // viewport widths/heights per second
    const shake = Math.hypot(vx - prevVx, vy - prevVy) * 0.045; // spikes hard when shaken back-and-forth!

    prevX = nx; prevY = ny; prevVx = vx; prevVy = vy;
    onPointerUpdate?.(nx, ny, vx, vy);

    // Higher dead-zone + gentler impulse: slow glides stay still, heavy shakes whisper calmly across the water
    const raw = Math.max(0, speed - 0.35) * 0.20 + Math.max(0, shake - 0.14) * 0.48;
    if (raw > 0.025) {
      const strength = Math.min(0.32, Math.pow(raw, 1.65) * 0.34);
      dropQueued.x = nx;
      dropQueued.y = ny;
      dropQueued.r = 0.0008 + Math.min(0.0014, strength * 0.0014);
      dropQueued.s = -strength;
      if (!useGL) {
        rings2d.push({ x: nx, y: ny, rad: 0.01, speed: 0.26, decay: 1.05, life: Math.min(0.45, strength * 1.1) });
        if (rings2d.length > 16) rings2d.shift();
      }
      energy = Math.max(energy, Math.min(1.2, 0.30 + strength * 1.1));
      kick();
    }
  };

  const onPointerDown = e => {
    if (reduced || paused || document.querySelector('dialog[open]')) return;
    const nx = e.clientX / Math.max(1, window.innerWidth);
    const ny = 1 - e.clientY / Math.max(1, window.innerHeight);
    // Gentle stone-in-water concentric wave
    clickQueued.x = nx;
    clickQueued.y = ny;
    clickQueued.r = 0.0016;
    clickQueued.s = -0.38;
    if (!useGL) {
      rings2d.push({ x: nx, y: ny, rad: 0.012, speed: 0.30, decay: 0.85, life: 0.45 });
    }
    energy = Math.max(energy, 1.2);
    onRipple?.(nx, ny);
    kick();
  };

  const onResize = () => { resize(); };
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });

  const mo = new MutationObserver(() => kick());
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  resize();

  return {
    setTheme() { kick(); },
    pause() {
      paused = true;
      if (useGL) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      } else if (ctx2d) {
        ctx2d.clearRect(0, 0, canvas.width, canvas.height);
      }
    },
    resume() { paused = false; kick(); },
    emitRipple(nx, ny) {
      clickQueued.x = nx; clickQueued.y = ny; clickQueued.r = 0.0016; clickQueued.s = -0.38;
      energy = Math.max(energy, 1.2);
      kick();
    },
    destroy() {
      if (rafId) cancelAnimationFrame(rafId);
      mo.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onResize);
      canvas.remove();
    }
  };
}

// Adapter for stage.js: mounts the whole-page water wave ripple strictly on the bottom layer.
// (The RK4 N-body solar system now lives exclusively inside Concert Stage #stage!)
export function glassTrail() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return () => {};
  const ctrl = mountFluidCursor();
  return disabled => {
    if (disabled) ctrl.pause();
    else ctrl.resume();
  };
}
