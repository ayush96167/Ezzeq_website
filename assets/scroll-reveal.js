import './auto-scroll.js';

/* Authored scroll choreography for Ezzeq:
   - Never dims above-the-fold hero content (frame-1 LCP stays crisp).
   - Reveals each below-the-fold group once with section-specific motion (no clipPath slicing, no re-hide flicker).
   - Continuous GPU scroll-linked depth (progress hairline, hero recession, stereo screen parallax, dusk footer bloom).
   - Pauses offscreen caustic SVG animations for mobile GPU efficiency.
   - Respects prefers-reduced-motion and html.motion-off cleanly. */

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const enabled = () => !reduced.matches && !root.classList.contains('motion-off');
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';

// Per-section choreography: [selector, preset, staggerStepMs, maxDelayMs]
const choreography = {
  landing: [
    ['.platform', 'hero', 0, 0],
    ['#hero-h', 'hero', 40, 40],
    ['.intro p', 'hero', 80, 80],
    ['.listen', 'hero', 120, 120],
    ['.art', 'hero-art', 60, 60],
    ['.stagefoot', 'hero', 150, 150]
  ],
  stage: [
    ['.concert-head > div:first-child', 'headline', 0, 0],
    ['.stage-actions', 'quiet', 80, 80],
    ['#venue', 'aperture', 120, 120],
    ['.desk', 'deck', 180, 180],
    ['.ncs-deck', 'deck', 220, 220],
    ['.stage-note', 'quiet', 260, 260]
  ],
  console: [
    ['.section-head h2', 'headline', 0, 0],
    ['.section-head p', 'quiet', 60, 60],
    ['.examples button', 'signal-node', 60, 240],
    ['.ez-console', 'deck', 110, 110]
  ],
  features: [
    ['.tour h2', 'headline', 0, 0],
    ['.tour button', 'row', 65, 260],
    ['.screens', 'glide-right', 90, 90]
  ],
  profiles: [
    ['.section-head h2', 'headline', 0, 0],
    ['.section-head p', 'quiet', 60, 60],
    ['.grid > div:first-child', 'glide-left', 90, 90],
    ['.ez-detail-card', 'glide-right', 150, 150]
  ],
  pipeline: [
    ['.section-head h2', 'headline', 0, 0],
    ['#signal-waves', 'aperture', 60, 60],
    ['.signal-steps button', 'signal-node', 75, 360],
    ['#signal-copy', 'quiet', 280, 280],
    ['.ez-stat-item', 'stat-rise', 60, 240]
  ],
  install: [
    ['.section-head h2', 'headline', 0, 0],
    ['.get-app', 'quiet', 70, 70],
    ['.grid > div:first-child', 'glide-left', 100, 100],
    ['.ez-faq__item', 'row', 65, 280]
  ],
  contact: [
    ['#close-h', 'headline', 0, 0],
    ['.closing__cta .t-lead', 'quiet', 65, 65],
    ['.closing__cta .btn', 'signal-node', 120, 120],
    ['.closing__links', 'quiet', 160, 160]
  ]
};

// Top hairline scroll progress indicator (pure compositor transform).
const rail = document.createElement('div');
rail.id = 'scroll-rail';
rail.setAttribute('aria-hidden', 'true');
rail.innerHTML = '<span></span>';
document.body.prepend(rail);

const entries = new Map();
const active = new Map();
const waiting = new Set();

function makeFrames(kind) {
  // Individual CSS properties (`translate`, `scale`) compose cleanly with
  // scroll-linked `transform` parallax — zero handoff snap on finish.
  switch (kind) {
    case 'hero':
      // Frame-1 crisp LCP: never dip opacity below 1 on hero text.
      return {
        frames: [
          { opacity: 1, translate: '0 10px' },
          { opacity: 1, translate: '0 0' }
        ],
        duration: 460
      };
    case 'hero-art':
      return {
        frames: [
          { opacity: 1, scale: '0.975' },
          { opacity: 1, scale: '1' }
        ],
        duration: 620
      };
    case 'aperture':
      return {
        frames: [
          { opacity: 0, translate: '0 22px', scale: '0.96' },
          { opacity: 1, translate: '0 0', scale: '1' }
        ],
        duration: 600
      };
    case 'deck':
      return {
        frames: [
          { opacity: 0, translate: '0 20px', scale: '0.985' },
          { opacity: 1, translate: '0 0', scale: '1' }
        ],
        duration: 490
      };
    case 'glide-left':
      return {
        frames: [
          { opacity: 0, translate: '-24px 8px' },
          { opacity: 1, translate: '0 0' }
        ],
        duration: 500
      };
    case 'glide-right':
      return {
        frames: [
          { opacity: 0, translate: '24px 8px' },
          { opacity: 1, translate: '0 0' }
        ],
        duration: 520
      };
    case 'signal-node':
      return {
        frames: [
          { opacity: 0, translate: '0 14px', scale: '0.88' },
          { opacity: 1, translate: '0 0', scale: '1' }
        ],
        duration: 420
      };
    case 'stat-rise':
      return {
        frames: [
          { opacity: 0, translate: '0 16px' },
          { opacity: 1, translate: '0 0' }
        ],
        duration: 400
      };
    case 'row':
      return {
        frames: [
          { opacity: 0, translate: '0 12px' },
          { opacity: 1, translate: '0 0' }
        ],
        duration: 380
      };
    case 'headline':
      return {
        frames: [
          { opacity: 0, translate: '0 20px' },
          { opacity: 1, translate: '0 0' }
        ],
        duration: 480
      };
    default:
      return {
        frames: [
          { opacity: 0, translate: '0 12px' },
          { opacity: 1, translate: '0 0' }
        ],
        duration: 420
      };
  }
}

function finish(element) {
  const anim = active.get(element);
  if (anim) {
    anim.cancel();
    active.delete(element);
  }
  element.classList.remove('sr-wait');
  waiting.delete(element);
}

function reveal(element, entry, delay = 0) {
  if (entry.entered) return;
  entry.entered = true;
  element.classList.remove('sr-wait');
  waiting.delete(element);
  if (!enabled() || !element.animate || element.contains(document.activeElement)) return;
  const spec = makeFrames(entry.kind);
  const anim = element.animate(spec.frames, {
    duration: spec.duration,
    delay,
    easing: EASE,
    fill: 'backwards'
  });
  active.set(element, anim);
  anim.onfinish = () => {
    if (active.get(element) === anim) active.delete(element);
  };
}

for (const [id, groups] of Object.entries(choreography)) {
  const section = document.getElementById(id);
  if (!section) continue;
  for (const [selector, kind, step, maxDelay] of groups) {
    let idx = 0;
    for (const element of section.querySelectorAll(selector)) {
      if (entries.has(element)) continue;
      const delay = step ? Math.min(idx * step, maxDelay) : maxDelay;
      entries.set(element, { kind, delay, entered: false });
      idx++;
    }
  }
}

// Parallax targets (pure GPU transform/opacity; never move #venue hit coordinates).
const landingEl = document.getElementById('landing');
const landingIntro = landingEl?.querySelector('.intro');
const landingArt = landingEl?.querySelector('.art');
const stageEl = document.getElementById('stage');
const stageHead = stageEl?.querySelector('.concert-head');
const consoleEl = document.getElementById('console');
const consoleDeck = consoleEl?.querySelector('.ez-console');
const featuresEl = document.getElementById('features');
const featuresScreens = featuresEl?.querySelector('.screens');
const profilesEl = document.getElementById('profiles');
const profilesCard = profilesEl?.querySelector('.ez-detail-card');
const contactEl = document.getElementById('contact');

const bounds = new Map();
let maxScroll = 1;

function measure() {
  const sy = window.scrollY;
  maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  for (const el of [landingEl, stageEl, consoleEl, featuresEl, profilesEl, contactEl]) {
    if (!el) continue;
    const r = el.getBoundingClientRect();
    bounds.set(el, { top: r.top + sy, height: Math.max(1, r.height) });
  }
}

function clearParallax() {
  for (const el of [landingIntro, landingArt, stageHead, consoleDeck, featuresScreens, profilesCard]) {
    if (!el) continue;
    el.style.transform = '';
    el.style.opacity = '';
  }
  root.style.setProperty('--contact-p', '1');
}

function sectionProgress(el, sy, vh) {
  const b = bounds.get(el);
  if (!b) return 0.5;
  return clamp((sy + vh - b.top) / (vh + b.height), 0, 1);
}

let scrollTick = 0;
function applyScroll() {
  scrollTick = 0;
  const sy = window.scrollY;
  const vh = window.innerHeight;

  // Always update the delicate top scroll-progress hairline (works under reduced motion too).
  root.style.setProperty('--scroll-p', clamp(sy / maxScroll, 0, 1).toFixed(4));

  // Failsafe sweep: never leave a scrolled-past element hidden on rapid jumps.
  if (waiting.size) {
    for (const el of waiting) {
      if (el.getBoundingClientRect().top < vh * 0.96) {
        const entry = entries.get(el);
        reveal(el, entry, Math.min(entry.delay, 120));
      }
    }
  }

  if (!enabled()) {
    clearParallax();
    return;
  }

  // Hero exit recession: intro gently lifts & fades while sculpture drifts back into #stage.
  if (landingEl) {
    const lb = bounds.get(landingEl);
    if (lb) {
      const p = clamp((sy - lb.top) / (lb.height * 0.85), 0, 1);
      if (landingIntro) {
        landingIntro.style.transform = p > 0 ? `translate3d(0, ${(-38 * p).toFixed(1)}px, 0)` : '';
        landingIntro.style.opacity = p > 0 ? (1 - 0.52 * p).toFixed(3) : '';
      }
      if (landingArt) {
        landingArt.style.transform = p > 0
          ? `translate3d(0, ${(52 * p).toFixed(1)}px, 0) scale(${(1 - 0.065 * p).toFixed(4)})`
          : '';
      }
    }
  }

  // Stage header gentle vertical settle (keeps #venue hit coordinates untouched).
  if (stageEl && stageHead) {
    const p = sectionProgress(stageEl, sy, vh);
    const offset = (0.5 - p) * -18;
    stageHead.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
  }

  // Console & AutoEq glass slabs subtly float over the bottom water ripple.
  if (consoleEl && consoleDeck) {
    const p = sectionProgress(consoleEl, sy, vh);
    const offset = (0.5 - p) * -20;
    consoleDeck.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
  }

  if (featuresEl && featuresScreens) {
    const p = sectionProgress(featuresEl, sy, vh);
    const dy = (0.5 - p) * -44;
    const rx = (0.5 - p) * 5;
    featuresScreens.style.transform = `perspective(1200px) translate3d(0, ${dy.toFixed(1)}px, 0) rotateX(${rx.toFixed(2)}deg)`;
  }

  if (profilesEl && profilesCard) {
    const p = sectionProgress(profilesEl, sy, vh);
    const offset = (0.5 - p) * -22;
    profilesCard.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
  }

  // Smooth dusk horizon bloom entering dark navy #contact footer.
  if (contactEl) {
    const cb = bounds.get(contactEl);
    if (cb) {
      const cp = clamp((sy + vh - cb.top) / (Math.min(cb.height, vh) * 0.72), 0, 1);
      root.style.setProperty('--contact-p', cp.toFixed(3));
    }
  }
}

function scheduleScroll() {
  if (!scrollTick) scrollTick = requestAnimationFrame(applyScroll);
}

if ('IntersectionObserver' in window) {
  root.classList.add('sr-js');

  // Once-only reveal observer: zero re-hide flicker when scrolling back up.
  const revealObserver = new IntersectionObserver(changes => {
    for (const change of changes) {
      if (!change.isIntersecting) continue;
      const el = change.target;
      const entry = entries.get(el);
      revealObserver.unobserve(el);
      reveal(el, entry, entry.delay);
    }
  }, { threshold: 0.04, rootMargin: '0px 0px -3% 0px' });

  const vh = window.innerHeight;
  for (const [el, entry] of entries) {
    const rect = el.getBoundingClientRect();
    const aboveOrVisible = rect.top < vh * 1.02;
    if (aboveOrVisible) {
      // Never dim elements already visible on load; hero gets a pure transform settle only.
      if (enabled() && entry.kind.startsWith('hero')) {
        reveal(el, entry, entry.delay);
      } else {
        entry.entered = true;
      }
      continue;
    }
    if (enabled()) {
      el.classList.add('sr-wait');
      waiting.add(el);
    }
    revealObserver.observe(el);
  }

  // Pause offscreen caustic SVG animations for lower GPU load on mobile & laptops.
  if (landingEl) landingEl.classList.add('is-onscreen');
  const sectionObserver = new IntersectionObserver(changes => {
    for (const change of changes) {
      change.target.classList.toggle('is-onscreen', change.isIntersecting);
    }
  }, { threshold: 0, rootMargin: '10% 0px' });
  document.querySelectorAll('main > section').forEach(sec => sectionObserver.observe(sec));

  // Sync motion toggle and prefers-reduced-motion cleanly.
  function syncMotion() {
    if (!enabled()) {
      for (const el of entries.keys()) finish(el);
      clearParallax();
    }
    scheduleScroll();
  }
  reduced.addEventListener('change', syncMotion);
  new MutationObserver(syncMotion).observe(root, { attributeFilter: ['class'] });

  // Focus or click completes any pending entrance immediately.
  function makeInteractive(event) {
    for (const el of waiting) {
      if (el.contains(event.target)) {
        const entry = entries.get(el);
        entry.entered = true;
        finish(el);
      }
    }
  }
  document.addEventListener('focusin', makeInteractive);
  document.addEventListener('pointerdown', makeInteractive, { capture: true, passive: true });
}

measure();
applyScroll();
window.addEventListener('scroll', scheduleScroll, { passive: true });
window.addEventListener('resize', () => { measure(); scheduleScroll(); }, { passive: true });
if ('ResizeObserver' in window) {
  new ResizeObserver(() => { measure(); scheduleScroll(); }).observe(document.body);
}
