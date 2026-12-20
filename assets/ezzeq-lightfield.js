// Continuous full-viewport Ezzeq consoleLight() + harmonic audio wavefield.
// Combines:
// - Ezzeq's Glass.kt LIGHT + BACKDROP waves (Obsidian Night & Daylight Glass palettes)
// - Interactive Lusion-style pointer lens refraction distorting the background field
// - Up to 4 live concentric acoustic click ripple refractions (shockwaves bending waves & strands)
// - Layered multi-strand harmonic sine-mesh audio waveform across the viewport
// - Subtle drifting acoustic particle motes (zero clutter, crisp 60fps shader math)
// - Canvas2D fallback, pause sync, visibility pause, and prefers-reduced-motion support.

const VS = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uDark;
uniform float uPhase;
uniform float uAspect;
uniform vec2 uPointer;      // smoothed viewport UV (0..1, Y bottom->top)
uniform vec2 uPointerVel;   // damped velocity
uniform vec4 uRipples[4];   // xy=uv, z=radius, w=strength
out vec4 fragColor;

float band(float d, float w) {
  return 1.0 - smoothstep(0.0, w, abs(d));
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  // Interactive refractive UV warp from pointer wake + concentric click acoustic ripples
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 ptrTop = vec2(uPointer.x, 1.0 - uPointer.y);
  vec2 toPtr = vec2((uv.x - ptrTop.x) * uAspect, uv.y - ptrTop.y);
  float ptrDist = length(toPtr);
  float ptrWell = exp(-ptrDist * ptrDist * 14.0);
  vec2 ptrDir = toPtr / max(ptrDist, 1e-4);
  vec2 warp = -ptrDir * ptrWell * 0.014 - vec2(uPointerVel.x, -uPointerVel.y) * ptrWell * 0.008;

  float rippleCaustic = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 r = uRipples[i];
    if (r.w > 0.002) {
      vec2 rTop = vec2(r.x, 1.0 - r.y);
      vec2 d = vec2((uv.x - rTop.x) * uAspect, uv.y - rTop.y);
      float dist = length(d);
      float bandD = dist - r.z;
      float env = exp(-bandD * bandD * 105.0) * r.w;
      float osc = sin(bandD * 110.0) * env;
      vec2 dir = d / max(dist, 1e-4);
      warp += dir * osc * 0.018;
      rippleCaustic += env * (0.55 + 0.45 * abs(sin(bandD * 110.0)));
    }
  }

  vec2 wuv = clamp(uv + warp, vec2(0.0), vec2(1.0));
  float x = wuv.x;
  float y = wuv.y;

  // Glass.kt wave ribbon geometry
  float driftA = sin(uPhase) * 0.022;
  float driftB = cos(uPhase * 0.85 + 1.1) * 0.026;
  float a = y - (0.235 + driftA - 0.105 * x + 0.085 * sin(4.9 * x + 0.43 + uPhase * 0.35));
  float b = y - (0.765 + driftB - 0.145 * x + 0.120 * sin(5.1 * x + 0.40 - uPhase * 0.28));
  float e = y - (0.965 - driftA * 0.7 - 0.095 * x + 0.065 * sin(6.9 * x - 1.0 + uPhase * 0.42));
  float blur = 0.008;

  // Daylight glass base
  vec3 c = mix(vec3(0.956, 0.976, 0.996), vec3(0.72, 0.875, 0.985), smoothstep(0.04, 0.97, y));
  c = mix(c, vec3(0.36, 0.63, 0.90), band(a + 0.035, 0.285) * (0.26 + 0.38 * x));
  c = mix(c, vec3(0.80, 0.955, 0.995), 0.72 * smoothstep(-blur, blur, a) * band(a, 0.23));
  c += vec3(0.14, 0.17, 0.16) * band(a, 0.014 + blur) * 0.76;
  c = mix(c, vec3(0.22, 0.56, 0.86), 0.58 * band(b + 0.014, 0.24));
  c = mix(c, vec3(0.36, 0.90, 0.96), 0.76 * smoothstep(-blur, blur, b) * band(b, 0.23));
  c += vec3(0.16, 0.20, 0.18) * band(b, 0.022 + blur) * 0.76;
  c = mix(c, vec3(0.34, 0.61, 0.85), 0.62 * band(e - 0.052, 0.16));
  c = mix(c, vec3(0.87, 0.97, 1.0), 0.78 * smoothstep(-blur, blur, e) * band(e, 0.18));
  c += vec3(0.12, 0.16, 0.15) * band(e, 0.016 + blur) * 0.76;

  // Obsidian night base
  vec3 d = mix(vec3(0.043, 0.075, 0.129), vec3(0.055, 0.118, 0.188), smoothstep(0.04, 0.97, y));
  d = mix(d, vec3(0.040, 0.220, 0.345), band(a + 0.035, 0.285) * (0.28 + 0.36 * x));
  d = mix(d, vec3(0.070, 0.330, 0.460), 0.46 * smoothstep(-blur, blur, a) * band(a, 0.22));
  d += vec3(0.038, 0.112, 0.158) * band(a, 0.015 + blur) * 0.92;
  d = mix(d, vec3(0.025, 0.200, 0.340), 0.50 * band(b + 0.014, 0.25));
  d = mix(d, vec3(0.055, 0.420, 0.560), 0.44 * smoothstep(-blur, blur, b) * band(b, 0.22));
  d += vec3(0.042, 0.126, 0.172) * band(b, 0.022 + blur) * 0.92;
  d = mix(d, vec3(0.045, 0.190, 0.305), 0.54 * band(e - 0.052, 0.17));
  d = mix(d, vec3(0.090, 0.310, 0.440), 0.38 * smoothstep(-blur, blur, e) * band(e, 0.18));

  // Subtle multi-strand harmonic sine-mesh audio waveform weaving behind content
  float meshGlow = 0.0;
  float meshCoral = 0.0;
  float meshAmber = 0.0;
  float ptrAmp = 1.0 + ptrWell * 0.55;
  for (int i = 0; i < 9; i++) {
    float fi = float(i);
    float off = (fi - 4.0) * 0.014;
    float ph = uPhase * (0.72 + fi * 0.06) + fi * 0.46;
    float wy = 0.56 + off
      + sin(x * (5.2 + fi * 0.32) + ph) * (0.048 * (0.55 + 0.45 * sin(x * 3.14159))) * ptrAmp
      + cos(x * 11.4 - ph * 0.68) * 0.018;
    float line = band(y - wy, 0.0022 + fi * 0.00025);
    float fade = 0.55 + 0.45 * sin(x * 3.14159);
    if (i == 1 || i == 2) meshCoral += line * fade * 0.38;
    else if (i == 7) meshAmber += line * fade * 0.28;
    else meshGlow += line * fade * 0.28;
  }

  // Atmospheric acoustic dust / bokeh particles floating gently (99Grit + wave image)
  float spk = 0.0;
  vec2 g1 = wuv * vec2(26.0 * uAspect, 26.0) + vec2(uPhase * 0.18, -uPhase * 0.09);
  vec2 id1 = floor(g1);
  vec2 f1 = fract(g1) - 0.5;
  float rnd1 = hash21(id1);
  vec2 jit1 = (vec2(hash21(id1 + 7.1), hash21(id1 + 19.3)) - 0.5) * 0.55;
  float pDist = length(f1 - jit1);
  float twinkle = 0.45 + 0.55 * sin(uPhase * 1.9 + rnd1 * 18.0);
  float dotMask = smoothstep(0.085, 0.018, pDist) * step(0.68, rnd1) * twinkle;
  // Slightly brighter particles near the harmonic wave ridge & cursor
  float ridgeFocus = smoothstep(0.38, 0.04, abs(y - 0.56)) * 0.72 + 0.28 + ptrWell * 0.55;
  spk = dotMask * ridgeFocus;

  // Apply harmonic mesh & particles cleanly in Ezzeq hues
  c += vec3(0.04, 0.38, 0.76) * meshGlow * 0.26;
  c += vec3(0.72, 0.17, 0.30) * meshCoral * 0.22;
  c += vec3(0.78, 0.42, 0.08) * meshAmber * 0.18;
  c += vec3(0.28, 0.62, 0.90) * spk * 0.22;
  c += vec3(0.95, 0.99, 1.00) * rippleCaustic * 0.18;

  d += vec3(0.18, 0.64, 0.98) * meshGlow * 0.42;
  d += vec3(0.98, 0.42, 0.54) * meshCoral * 0.36;
  d += vec3(0.96, 0.68, 0.30) * meshAmber * 0.28;
  d += vec3(0.46, 0.84, 1.00) * spk * 0.52;
  d += vec3(0.28, 0.72, 0.98) * rippleCaustic * 0.28;
  // Soft ambient pointer backlight glow
  d += vec3(0.06, 0.22, 0.38) * ptrWell * 0.38;
  c += vec3(0.84, 0.95, 1.00) * ptrWell * 0.20;

  // Subtle anti-banding dither
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  vec3 col = mix(c, d, uDark) + n * (1.0 / 255.0);
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

export function mountLightField({ getTheme } = {}) {
  const existing = document.getElementById('ez-lightfield');
  if (existing) existing.remove();

  const wrap = document.createElement('div');
  wrap.id = 'ez-lightfield';
  wrap.className = 'ez-lightfield';
  wrap.setAttribute('aria-hidden', 'true');

  const canvas = document.createElement('canvas');
  canvas.className = 'ez-lightfield__canvas';
  wrap.appendChild(canvas);
  document.body.prepend(wrap);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let darkMix = getTheme?.() === 'light' ? 0 : 1;
  let phase = 0;
  let paused = false;
  let rafId = 0;
  let lastT = performance.now();

  let targetPX = 0.5, targetPY = 0.5;
  let smoothPX = 0.5, smoothPY = 0.5;
  let velX = 0, velY = 0;

  const ripples = [
    { x: 0, y: 0, r: 0, s: 0 },
    { x: 0, y: 0, r: 0, s: 0 },
    { x: 0, y: 0, r: 0, s: 0 },
    { x: 0, y: 0, r: 0, s: 0 }
  ];
  let rippleIdx = 0;
  const rippleUniform = new Float32Array(16);

  let gl = null;
  try {
    gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
      preserveDrawingBuffer: false
    });
  } catch {
    gl = null;
  }

  let prog = null;
  let vao = null;
  let u = null;
  let useGL = false;

  if (gl) {
    const vs = compile(gl, gl.VERTEX_SHADER, VS);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FS);
    if (vs && fs) {
      prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        vao = gl.createVertexArray();
        u = {
          dark: gl.getUniformLocation(prog, 'uDark'),
          phase: gl.getUniformLocation(prog, 'uPhase'),
          aspect: gl.getUniformLocation(prog, 'uAspect'),
          ptr: gl.getUniformLocation(prog, 'uPointer'),
          ptrVel: gl.getUniformLocation(prog, 'uPointerVel'),
          ripples: gl.getUniformLocation(prog, 'uRipples')
        };
        useGL = true;
      } else {
        gl.deleteProgram(prog);
        prog = null;
      }
    }
  }

  function resize() {
    const scale = useGL ? 0.62 : 0.75;
    const w = Math.max(2, Math.round(window.innerWidth * scale));
    const h = Math.max(2, Math.round(window.innerHeight * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function drawGL() {
    for (let i = 0; i < 4; i++) {
      const r = ripples[i];
      rippleUniform[i * 4] = r.x;
      rippleUniform[i * 4 + 1] = r.y;
      rippleUniform[i * 4 + 2] = r.r;
      rippleUniform[i * 4 + 3] = r.s;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(prog);
    gl.bindVertexArray(vao);
    gl.uniform1f(u.dark, darkMix);
    gl.uniform1f(u.phase, phase);
    gl.uniform1f(u.aspect, window.innerWidth / Math.max(1, window.innerHeight));
    gl.uniform2f(u.ptr, smoothPX, smoothPY);
    gl.uniform2f(u.ptrVel, velX, velY);
    gl.uniform4fv(u.ripples, rippleUniform);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function draw2D() {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    const light = darkMix < 0.5;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    if (light) {
      bg.addColorStop(0, '#f4f9fe');
      bg.addColorStop(0.55, '#d2e8fb');
      bg.addColorStop(1, '#b7defb');
    } else {
      bg.addColorStop(0, '#0b1321');
      bg.addColorStop(0.55, '#0c1c30');
      bg.addColorStop(1, '#0e1f33');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle multi-strand harmonic sine-mesh fallback
    for (let s = 0; s < 6; s++) {
      ctx.beginPath();
      for (let i = 0; i <= 52; i++) {
        const uu = i / 52;
        const yy = (0.56 + (s - 2.5) * 0.02 + Math.sin(uu * 5.6 + phase * (0.7 + s * 0.08) + s * 0.48) * 0.05) * h;
        if (i === 0) ctx.moveTo(0, yy);
        else ctx.lineTo(uu * w, yy);
      }
      ctx.strokeStyle = light
        ? (s === 1 ? 'rgba(185,44,73,0.16)' : 'rgba(20,68,184,0.14)')
        : (s === 1 ? 'rgba(255,117,143,0.22)' : 'rgba(56,189,248,0.20)');
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  function render() {
    if (useGL) drawGL();
    else draw2D();
  }

  function tick(now) {
    rafId = 0;
    const dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now;

    const targetDark = getTheme?.() === 'light' ? 0 : 1;
    const diff = targetDark - darkMix;
    darkMix += diff * (reduced ? 1 : Math.min(1, dt * 8.5));

    smoothPX += (targetPX - smoothPX) * Math.min(1, dt * 7);
    smoothPY += (targetPY - smoothPY) * Math.min(1, dt * 7);
    velX *= Math.pow(0.08, dt);
    velY *= Math.pow(0.08, dt);

    for (let i = 0; i < 4; i++) {
      const r = ripples[i];
      if (r.s > 0.002) {
        r.r += dt * 0.52;
        r.s *= Math.pow(0.08, dt);
      } else {
        r.s = 0;
      }
    }

    if (!paused && !reduced) {
      phase += dt * 0.44;
    }

    resize();
    render();

    const needsMoreTheme = Math.abs(targetDark - darkMix) > 0.004;
    if ((!reduced && !paused && !document.hidden) || needsMoreTheme) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function kick() {
    if (!rafId && !document.hidden) {
      lastT = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  const onResize = () => { resize(); render(); };
  const onVis = () => { if (!document.hidden) kick(); };
  window.addEventListener('resize', onResize, { passive: true });
  document.addEventListener('visibilitychange', onVis);

  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    useGL = false;
    resize();
    draw2D();
  });

  resize();
  render();
  if (!reduced) kick();

  return {
    setTheme() { kick(); },
    setPointer(nx, ny, vx = 0, vy = 0) {
      targetPX = nx;
      targetPY = ny;
      velX = Math.max(-2, Math.min(2, vx));
      velY = Math.max(-2, Math.min(2, vy));
    },
    emitRipple(nx, ny) {
      const slot = ripples[rippleIdx % 4];
      rippleIdx++;
      slot.x = nx;
      slot.y = ny;
      slot.r = 0.01;
      slot.s = 1.0;
    },
    pause() { paused = true; },
    resume() { paused = false; kick(); },
    destroy() {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
      wrap.remove();
    }
  };
}
