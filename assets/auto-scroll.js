/* Automatic smooth section-to-section page transitions.
   - One deliberate wheel flick, swipe, arrow/Page key, or #pages click glides
     cleanly to the next or previous section with an eased rAF transition.
   - Swallows trackpad inertia so one gesture never skips multiple sections.
   - Lets inner scroll containers (AutoEq list), form controls, canvas drawing,
     and tall sections scroll naturally before handing off at their edge.
   - Steps aside completely under prefers-reduced-motion or html.motion-off. */

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const isEnabled = () => !reduced.matches && !root.classList.contains('motion-off');

const DURATION_MS = 740;
const LOCK_TAIL_MS = 480;
const GESTURE_GAP_MS = 200;
const WHEEL_THRESHOLD = 18;
const SWIPE_THRESHOLD = 52;
const EDGE_TOLERANCE = 6;

const sections = [...document.querySelectorAll('main > section, #contact')];

if (sections.length > 1) {
  let animRaf = 0;
  let animating = false;
  let lockUntil = 0;
  let lockedDir = 0;
  let wheelSum = 0;
  let wheelResetTimer = 0;
  let lastWheelDir = 0;
  let lastWheelTime = 0;
  let swallowInertia = false;

  // Smooth editorial ease (gentle launch, long silky glide to rest).
  const easeInOutQuart = t =>
    t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;

  function maxScrollY() {
    return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  }

  function sectionBounds(el) {
    const r = el.getBoundingClientRect();
    const top = Math.round(r.top + window.scrollY);
    const height = Math.round(r.height);
    return { top, bottom: top + height, height };
  }

  function currentIndex() {
    const vh = window.innerHeight;
    const sy = window.scrollY;
    if (sy >= maxScrollY() - EDGE_TOLERANCE) return sections.length - 1;
    // Pick the section whose top is closest to the upper-mid viewport anchor.
    const anchor = sy + vh * 0.42;
    let idx = 0;
    for (let i = 0; i < sections.length; i++) {
      if (sectionBounds(sections[i]).top <= anchor) idx = i;
    }
    return idx;
  }

  function targetScrollTop(index) {
    const el = sections[index];
    if (!el) return window.scrollY;
    const b = sectionBounds(el);
    const maxY = maxScrollY();
    if (index === sections.length - 1) return Math.min(maxY, Math.max(0, b.top));
    return Math.max(0, Math.min(maxY, b.top));
  }

  function cancelTransition() {
    if (animRaf) {
      cancelAnimationFrame(animRaf);
      animRaf = 0;
    }
    animating = false;
    root.style.scrollBehavior = '';
    if (root.classList.contains('is-auto-scrolling')) {
      root.classList.remove('is-auto-scrolling');
    }
  }

  function goToIndex(index, { instant = false } = {}) {
    const clamped = Math.max(0, Math.min(sections.length - 1, index));
    const dest = targetScrollTop(clamped);
    const start = window.scrollY;
    const delta = dest - start;

    if (Math.abs(delta) < 2) {
      lockUntil = performance.now() + 180;
      return;
    }

    cancelTransition();

    if (instant || !isEnabled()) {
      window.scrollTo({ top: dest, behavior: 'instant' });
      lockUntil = performance.now() + 120;
      return;
    }

    // Scale duration slightly by distance so short footer hops feel snappy
    // while multi-section jumps stay calm and readable.
    const distRatio = Math.min(1.35, Math.max(0.72, Math.abs(delta) / window.innerHeight));
    const duration = Math.round(DURATION_MS * Math.pow(distRatio, 0.35));
    const t0 = performance.now();
    animating = true;
    lockedDir = Math.sign(delta);
    swallowInertia = true;
    lockUntil = t0 + duration + LOCK_TAIL_MS;
    root.classList.add('is-auto-scrolling');

    // Temporarily override smooth scroll-behavior so window.scrollTo applies
    // our exact rAF easing without fighting CSS smooth scrolling.
    const prevBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';

    function step(now) {
      const p = Math.min(1, (now - t0) / duration);
      const y = start + delta * easeInOutQuart(p);
      window.scrollTo(0, y);
      if (p < 1) {
        animRaf = requestAnimationFrame(step);
      } else {
        window.scrollTo(0, dest);
        animRaf = 0;
        animating = false;
        root.style.scrollBehavior = prevBehavior;
        root.classList.remove('is-auto-scrolling');
      }
    }
    animRaf = requestAnimationFrame(step);
  }

  function goToElement(el) {
    const idx = sections.indexOf(el);
    if (idx !== -1) {
      goToIndex(idx);
      return true;
    }
    return false;
  }

  function canInnerScroll(target, dir) {
    let node = target instanceof Element ? target : null;
    while (node && node !== document.body && node !== root) {
      const cs = getComputedStyle(node);
      const oy = cs.overflowY;
      if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 2) {
        if (dir > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 2) return true;
        if (dir < 0 && node.scrollTop > 2) return true;
      }
      node = node.parentElement;
    }
    return false;
  }

  function isWheelBlockedZone(target) {
    if (!(target instanceof Element)) return false;
    return !!target.closest('input, textarea, select, [contenteditable="true"]');
  }

  function isTouchBlockedZone(target) {
    if (!(target instanceof Element)) return false;
    return !!target.closest(
      'input, textarea, select, [contenteditable="true"], #ez-eq-canvas, #ez-detail-canvas'
    );
  }

  function atSectionEdge(index, dir) {
    const el = sections[index];
    if (!el) return true;
    const b = sectionBounds(el);
    const vh = window.innerHeight;
    const sy = window.scrollY;
    // If section fits within the viewport (plus tiny tolerance), always transition.
    if (b.height <= vh + 24) return true;
    // Otherwise let the reader scroll inside the tall section until its edge.
    if (dir > 0) return sy + vh >= b.bottom - EDGE_TOLERANCE;
    return sy <= b.top + EDGE_TOLERANCE;
  }

  function normalizeDeltaY(e) {
    if (e.deltaMode === 1) return e.deltaY * 32; // lines -> px
    if (e.deltaMode === 2) return e.deltaY * window.innerHeight; // pages -> px
    return e.deltaY;
  }

  function handleWheel(e) {
    if (!isEnabled() || e.ctrlKey || e.metaKey || e.altKey) return;
    const dy = normalizeDeltaY(e);
    if (Math.abs(dy) < 1 || Math.abs(e.deltaX) > Math.abs(dy) * 1.15) return;
    const dir = dy > 0 ? 1 : -1;

    // Never interfere with scrollable inner lists (e.g., AutoEq headphone list)
    // or form inputs. EQ canvases use drag (not wheel), so wheel still glides cleanly.
    if (isWheelBlockedZone(e.target) || canInnerScroll(e.target, dir)) return;

    const now = performance.now();
    const gap = now - lastWheelTime;

    // During an active transition, always swallow events cleanly.
    if (animating) {
      e.preventDefault();
      lastWheelTime = now;
      return;
    }

    // After landing, keep swallowing same-direction inertia events until either
    // a brief gesture pause passes or the user reverses direction.
    if (swallowInertia) {
      if (dir === lockedDir && (now < lockUntil || gap < GESTURE_GAP_MS)) {
        e.preventDefault();
        lastWheelTime = now;
        return;
      }
      swallowInertia = false;
    }

    const idx = currentIndex();
    if (!atSectionEdge(idx, dir)) return; // Scroll naturally inside tall section.

    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= sections.length) return;

    e.preventDefault();

    // Reset accumulated delta if direction flipped or after a pause.
    if (dir !== lastWheelDir || gap > 220) {
      wheelSum = 0;
    }
    lastWheelDir = dir;
    lastWheelTime = now;
    wheelSum += dy;

    clearTimeout(wheelResetTimer);
    wheelResetTimer = setTimeout(() => { wheelSum = 0; }, 220);

    if (Math.abs(wheelSum) >= WHEEL_THRESHOLD) {
      wheelSum = 0;
      goToIndex(nextIdx);
    }
  }

  // Touch swipe handler for crisp single-swipe page transitions on phones/tablets.
  let touchStartY = 0;
  let touchStartX = 0;
  let touchTarget = null;
  let touchTrack = false;

  function handleTouchStart(e) {
    if (!isEnabled() || e.touches.length !== 1) { touchTrack = false; return; }
    touchTarget = e.target;
    if (isTouchBlockedZone(touchTarget)) { touchTrack = false; return; }
    touchStartY = e.touches[0].clientY;
    touchStartX = e.touches[0].clientX;
    touchTrack = true;
  }

  function handleTouchEnd(e) {
    if (!touchTrack || !isEnabled() || !e.changedTouches.length) return;
    touchTrack = false;
    const dy = touchStartY - e.changedTouches[0].clientY; // positive = swipe down (next)
    const dx = touchStartX - e.changedTouches[0].clientX;
    if (Math.abs(dy) < SWIPE_THRESHOLD || Math.abs(dx) > Math.abs(dy) * 0.85) return;
    const dir = dy > 0 ? 1 : -1;
    if (canInnerScroll(touchTarget, dir)) return;
    if (animating || performance.now() < lockUntil) return;
    const idx = currentIndex();
    if (!atSectionEdge(idx, dir)) return;
    const nextIdx = idx + dir;
    if (nextIdx >= 0 && nextIdx < sections.length) goToIndex(nextIdx);
  }

  // Keyboard navigation between scenes.
  function handleKeyDown(e) {
    if (!isEnabled() || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;

    let dir = 0;
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && tag !== 'BUTTON' && tag !== 'A' && tag !== 'SUMMARY')) {
      dir = 1;
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      dir = -1;
    } else if (e.key === 'Home') {
      e.preventDefault();
      goToIndex(0);
      return;
    } else if (e.key === 'End') {
      e.preventDefault();
      goToIndex(sections.length - 1);
      return;
    } else {
      return;
    }

    if (canInnerScroll(e.target, dir)) return;
    const idx = currentIndex();
    if (!atSectionEdge(idx, dir)) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= sections.length) return;
    e.preventDefault();
    goToIndex(nextIdx);
  }

  // Unify #pages buttons and same-page anchor links on the same silky glide.
  function handleClicks(e) {
    if (!isEnabled()) return;
    const btn = e.target instanceof Element ? e.target.closest('#back-page, #next-page') : null;
    if (btn) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const idx = currentIndex();
      goToIndex(idx + (btn.id === 'next-page' ? 1 : -1));
      return;
    }
    const link = e.target instanceof Element ? e.target.closest('a[href^="#"]') : null;
    if (!link) return;
    const hash = link.getAttribute('href');
    if (!hash || hash === '#') return;
    if (hash === '#top') {
      e.preventDefault();
      goToIndex(0);
      return;
    }
    const target = document.getElementById(hash.slice(1));
    if (target && goToElement(target)) {
      e.preventDefault();
    }
  }

  function syncDeckState() {
    const active = isEnabled();
    if (root.classList.contains('auto-deck') !== active) {
      root.classList.toggle('auto-deck', active);
    }
    if (!active) cancelTransition();
  }

  syncDeckState();
  reduced.addEventListener('change', syncDeckState);
  new MutationObserver(syncDeckState).observe(root, { attributeFilter: ['class'] });

  window.addEventListener('wheel', handleWheel, { passive: false });
  window.addEventListener('touchstart', handleTouchStart, { passive: true });
  window.addEventListener('touchend', handleTouchEnd, { passive: true });
  window.addEventListener('keydown', handleKeyDown);
  document.addEventListener('click', handleClicks, { capture: true });

  // Expose helper for programmatic jumps if needed.
  window.ezzeqGoTo = el => (typeof el === 'number' ? goToIndex(el) : goToElement(el));
}
