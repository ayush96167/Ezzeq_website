// Ezzeq DSP Engine — direct port of BiquadMath.kt & HeadphoneInsight.kt
// Exact Audio EQ Cookbook biquad math, 127 standard AutoEq log frequencies,
// acoustic region zoning, and real headphone profile loader.

export const STD_127_FREQS = [
  20, 21, 22, 23, 24, 26, 27, 29, 30, 32,
  34, 36, 38, 40, 43, 45, 48, 50, 53, 56,
  59, 63, 66, 70, 74, 78, 83, 87, 92, 97,
  103, 109, 115, 121, 128, 136, 143, 151, 160, 169,
  178, 188, 199, 210, 222, 235, 248, 262, 277, 292,
  309, 326, 345, 364, 385, 406, 429, 453, 479, 506,
  534, 565, 596, 630, 665, 703, 743, 784, 829, 875,
  924, 977, 1032, 1090, 1151, 1216, 1284, 1357, 1433, 1514,
  1599, 1689, 1784, 1885, 1991, 2103, 2221, 2347, 2479, 2618,
  2766, 2921, 3086, 3260, 3443, 3637, 3842, 4058, 4287, 4528,
  4783, 5052, 5337, 5637, 5955, 6290, 6644, 7018, 7414, 7831,
  8272, 8738, 9230, 9749, 10298, 10878, 11490, 12137, 12821, 13543,
  14305, 15110, 15961, 16860, 17809, 18812, 19871
];

export const STAGE_INSTRUMENTS = [
  { id: 'sub_bass', label: 'Bass Stacks', shortLabel: 'Sub', range: '35–95 Hz', desc: 'Room-shaking sub weight & cabinet punch', q: 1.1, x: 0.14, y: 0.22, bands: [{ f: 46, w: 1.0, type: 'LSC' }, { f: 88, w: 0.55, type: 'PK' }] },
  { id: 'piano_keys', label: 'Piano & Keys', shortLabel: 'Keys', range: '380 Hz · 2.8 kHz · 8 kHz', desc: 'Harmonic fullness & hammer sparkle', q: 1.3, x: 0.30, y: 0.20, bands: [{ f: 380, w: 0.65, type: 'PK' }, { f: 2800, w: 0.8, type: 'PK' }, { f: 8000, w: 0.4, type: 'PK' }] },
  { id: 'drums', label: 'Drums', shortLabel: 'Drums', range: '68 Hz · 2.6 kHz', desc: 'Kick drum thump & snare snap', q: 1.6, x: 0.50, y: 0.18, bands: [{ f: 68, w: 1.0, type: 'PK' }, { f: 2600, w: 0.72, type: 'PK' }] },
  { id: 'cymbals', label: 'Cymbals & Air', shortLabel: 'Cymbals', range: '7.5–14 kHz', desc: 'Hi-hat crispness, shimmer & room decay', q: 1.3, x: 0.70, y: 0.20, bands: [{ f: 7500, w: 0.75, type: 'PK' }, { f: 13000, w: 1.0, type: 'HSC' }] },
  { id: 'bass_stacks_r', label: 'Bass Stacks (R)', shortLabel: 'Sub R', range: '35–95 Hz', desc: 'Stereo low-end cabinet balance', q: 1.1, mirrorOf: 'sub_bass', x: 0.86, y: 0.22, bands: [{ f: 46, w: 1.0, type: 'LSC' }, { f: 88, w: 0.55, type: 'PK' }] },
  { id: 'bass_guitar', label: 'Bass Guitar', shortLabel: 'Bass', range: '60 Hz · 900 Hz', desc: 'Warm low-end groove & string pluck', q: 1.3, x: 0.24, y: 0.47, bands: [{ f: 62, w: 0.9, type: 'PK' }, { f: 130, w: 0.45, type: 'PK' }, { f: 920, w: 0.65, type: 'PK' }] },
  { id: 'guitar', label: 'Guitar', shortLabel: 'Guitar', range: '260 Hz · 2.2 kHz · 4.8 kHz', desc: 'Chord body warmth, crunch & pick bite', q: 1.5, x: 0.76, y: 0.47, bands: [{ f: 260, w: 0.55, type: 'PK' }, { f: 2200, w: 1.0, type: 'PK' }, { f: 4800, w: 0.55, type: 'PK' }] },
  { id: 'male_vocal', label: 'Male Vocals', shortLabel: 'Male', range: '190 Hz · 1.8 kHz', desc: 'Chest warmth & vocal clarity', q: 1.4, x: 0.42, y: 0.58, bands: [{ f: 190, w: 0.58, type: 'PK' }, { f: 1800, w: 1.0, type: 'PK' }] },
  { id: 'female_vocal', label: 'Female Vocals', shortLabel: 'Female', range: '340 Hz · 3.2 kHz · 9.5 kHz', desc: 'Body, intimate presence & breath', q: 1.5, x: 0.58, y: 0.58, bands: [{ f: 340, w: 0.42, type: 'PK' }, { f: 3200, w: 1.0, type: 'PK' }, { f: 9500, w: 0.5, type: 'PK' }] },
  { id: 'brass', label: 'Sax & Trumpet', shortLabel: 'Brass', range: '450 Hz · 1.9 kHz · 3.8 kHz', desc: 'Horn richness & bold brass edge', q: 1.5, x: 0.28, y: 0.78, bands: [{ f: 450, w: 0.45, type: 'PK' }, { f: 1900, w: 0.85, type: 'PK' }, { f: 3800, w: 0.7, type: 'PK' }] },
  { id: 'strings', label: 'Strings', shortLabel: 'Strings', range: '300 Hz · 4.2 kHz · 12 kHz', desc: 'Violin/cello warmth & bow texture', q: 1.3, x: 0.72, y: 0.78, bands: [{ f: 300, w: 0.6, type: 'PK' }, { f: 4200, w: 0.75, type: 'PK' }, { f: 12000, w: 0.65, type: 'HSC' }] }
];

export const ACOUSTIC_REGIONS = [
  { id: 'sub', label: 'Sub', min: 20, max: 60 },
  { id: 'bass', label: 'Bass', min: 60, max: 200 },
  { id: 'lowmid', label: 'Low mid', min: 200, max: 550 },
  { id: 'mid', label: 'Mid', min: 550, max: 2000 },
  { id: 'pres', label: 'Pres', min: 2000, max: 6000 },
  { id: 'air', label: 'Air', min: 6000, max: 20000 }
];

export const DEFAULT_PARAMETRIC_BANDS = [
  { id: 1, freq: 67, gain: 3.2, q: 0.85, type: 'LSC', enabled: true },
  { id: 2, freq: 240, gain: -2.0, q: 1.35, type: 'PK', enabled: true },
  { id: 3, freq: 1120, gain: 0.4, q: 1.41, type: 'PK', enabled: true },
  { id: 4, freq: 3380, gain: 2.8, q: 1.41, type: 'PK', enabled: true },
  { id: 5, freq: 10500, gain: 1.2, q: 0.72, type: 'HSC', enabled: true }
];

const DEFAULT_SR = 48000;

export function formatEqFreq(hz) {
  if (hz >= 1000) {
    const k = hz / 1000;
    return k >= 10 ? `${Math.round(k)} kHz` : `${k.toFixed(k % 1 === 0 ? 0 : 1)} kHz`;
  }
  return `${Math.round(hz)} Hz`;
}

export function formatDb(db) {
  const val = Math.abs(db) < 0.05 ? 0 : db;
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)} dB`;
}

export function computeBiquadCoeffs(band, sampleRate = DEFAULT_SR) {
  if (!band || !band.enabled || Math.abs(band.gain) < 1e-4) return null;
  const freq = Math.min(Math.max(band.freq, 10), sampleRate * 0.49);
  const q = Math.min(Math.max(band.q || 1.41, 0.1), 20.0);
  const a = Math.pow(10, band.gain / 40.0);
  const omega = (2 * Math.PI * freq) / sampleRate;
  const sinW = Math.sin(omega);
  const cosW = Math.cos(omega);
  const alpha = sinW / (2 * q);
  const twoSqrtAAlpha = 2 * Math.sqrt(a) * alpha;

  if (band.type === 'LSC') {
    return {
      b0: a * ((a + 1) - (a - 1) * cosW + twoSqrtAAlpha),
      b1: 2 * a * ((a - 1) - (a + 1) * cosW),
      b2: a * ((a + 1) - (a - 1) * cosW - twoSqrtAAlpha),
      a0: (a + 1) + (a - 1) * cosW + twoSqrtAAlpha,
      a1: -2 * ((a - 1) + (a + 1) * cosW),
      a2: (a + 1) + (a - 1) * cosW - twoSqrtAAlpha
    };
  }
  if (band.type === 'HSC') {
    return {
      b0: a * ((a + 1) + (a - 1) * cosW + twoSqrtAAlpha),
      b1: -2 * a * ((a - 1) + (a + 1) * cosW),
      b2: a * ((a + 1) + (a - 1) * cosW - twoSqrtAAlpha),
      a0: (a + 1) - (a - 1) * cosW + twoSqrtAAlpha,
      a1: 2 * ((a - 1) - (a + 1) * cosW),
      a2: (a + 1) - (a - 1) * cosW - twoSqrtAAlpha
    };
  }
  // Peak (PK)
  return {
    b0: 1 + alpha * a,
    b1: -2 * cosW,
    b2: 1 - alpha * a,
    a0: 1 + alpha / a,
    a1: -2 * cosW,
    a2: 1 - alpha / a
  };
}

export function prepareCoeffs(bands) {
  return bands.map(b => computeBiquadCoeffs(b)).filter(Boolean);
}

export function evalPreparedDb(coeffs, freqHz, sampleRate = DEFAULT_SR) {
  if (!coeffs.length) return 0;
  const f = Math.min(Math.max(freqHz, 10), sampleRate * 0.49);
  const w = (2 * Math.PI * f) / sampleRate;
  const cos1 = Math.cos(w);
  const sin1 = Math.sin(w);
  const cos2 = Math.cos(2 * w);
  const sin2 = Math.sin(2 * w);
  let total = 0;
  for (let i = 0; i < coeffs.length; i++) {
    const c = coeffs[i];
    const nr = c.b0 + c.b1 * cos1 + c.b2 * cos2;
    const ni = -c.b1 * sin1 - c.b2 * sin2;
    const dr = c.a0 + c.a1 * cos1 + c.a2 * cos2;
    const di = -c.a1 * sin1 - c.a2 * sin2;
    const nSq = nr * nr + ni * ni;
    const dSq = dr * dr + di * di;
    if (dSq > 1e-30 && nSq > 1e-30) {
      total += 10 * Math.log10(nSq / dSq);
    }
  }
  return total;
}

export function sampleParametric127(bands) {
  const coeffs = prepareCoeffs(bands);
  return STD_127_FREQS.map(f => evalPreparedDb(coeffs, f));
}

export function freqToX(freq, width, minF = 20, maxF = 20000) {
  const t = (Math.log10(Math.min(Math.max(freq, minF), maxF)) - Math.log10(minF)) / (Math.log10(maxF) - Math.log10(minF));
  return t * width;
}

export function xToFreq(x, width, minF = 20, maxF = 20000) {
  const t = Math.min(Math.max(x / width, 0), 1);
  return Math.pow(10, Math.log10(minF) + t * (Math.log10(maxF) - Math.log10(minF)));
}

export function computePreamp(gainsArray) {
  let maxBoost = 0;
  for (let i = 0; i < gainsArray.length; i++) {
    if (gainsArray[i] > maxBoost) maxBoost = gainsArray[i];
  }
  return maxBoost > 0 ? -maxBoost : 0;
}

export function computeRegionEnergies(gains127) {
  return ACOUSTIC_REGIONS.map(r => {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < STD_127_FREQS.length; i++) {
      const f = STD_127_FREQS[i];
      if (f >= r.min && f < r.max) {
        sum += gains127[i] || 0;
        count++;
      }
    }
    const avg = count ? sum / count : 0;
    return { ...r, avgDb: avg };
  });
}

// Embedded lightweight fallback if JSON fetch fails on restrictive file:// environments
const FALLBACK_PROFILES = [
  {
    name: 'Sennheiser HD 600',
    source: 'Auriculares Argentina',
    type: 'over-ear',
    category: 'over-ear',
    sig: 'Bright Neutral',
    gains: STD_127_FREQS.map((f, i) => Number((3.6 * Math.exp(-Math.pow((Math.log10(f) - 1.45) / 0.35, 2)) - 2.1 * Math.exp(-Math.pow((Math.log10(f) - 3.55) / 0.22, 2))).toFixed(2)))
  },
  {
    name: 'Sony WH-1000XM5',
    source: 'Rtings',
    type: 'wireless ANC',
    category: 'tws',
    sig: 'L-Shaped',
    gains: STD_127_FREQS.map(f => Number((-4.8 * Math.exp(-Math.pow((Math.log10(f) - 2.1) / 0.38, 2)) + 3.2 * Math.exp(-Math.pow((Math.log10(f) - 3.65) / 0.26, 2)) - 1.8).toFixed(2)))
  },
  {
    name: 'Moondrop Blessing 2',
    source: 'HypetheSonics',
    type: 'GRAS RA0045 in-ear',
    category: 'iem',
    sig: 'Balanced',
    gains: STD_127_FREQS.map(f => Number((1.9 * Math.exp(-Math.pow((Math.log10(f) - 1.7) / 0.4, 2)) - 1.5 * Math.exp(-Math.pow((Math.log10(f) - 3.45) / 0.2, 2)) + 1.4 * Math.exp(-Math.pow((Math.log10(f) - 4.1) / 0.22, 2))).toFixed(2)))
  }
];

export async function loadProfiles() {
  try {
    const res = await fetch('assets/ezzeq-profiles.json');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (Array.isArray(data) && data.length >= 3) return data;
  } catch {
    // Graceful fallback
  }
  return FALLBACK_PROFILES;
}
