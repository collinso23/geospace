// The sim's own maths functions (build order step 10a, decision 35). JavaScript's Math.sin, cos,
// atan2, log, pow and the rest are "implementation-approximated": each browser engine may round
// the last digit its own way, and a chaotic world grows a last digit into a different world. These
// are built only from + − × ÷ and √, which IEEE 754 fixes exactly (JavaScript never fuses them),
// and from reading a number's bits, so every machine computes the same world to the last digit.
// The sim never calls the approximated Math functions or `**` (tests/strictMath.test.ts checks).
//
// sin, cos, atan, atan2, asin, acos, exp, log and cbrt follow fdlibm, as Java's StrictMath does
// (the FreeBSD versions of the kernels, rem_pio2's medium path and cbrt). For angles of a million
// radians or more, the reduction by π/2 is done exactly in integers instead of fdlibm's
// __kernel_rem_pio2, with the same bits of 2/π. pow is exp(y·log x), with whole powers multiplied.
//
// Their origin, as its licence asks:
//
// ====================================================
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//
// Developed at SunPro, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.
// ====================================================

// ---- a number's bits (one shared scratch word, little-endian set explicitly)

const scratch = new DataView(new ArrayBuffer(8));

/** The high 32 bits of a double (sign, exponent, top of the fraction), signed. */
function hi(x: number): number {
  scratch.setFloat64(0, x, true);
  return scratch.getInt32(4, true);
}

/** The low 32 bits of a double, unsigned. */
function lo(x: number): number {
  scratch.setFloat64(0, x, true);
  return scratch.getUint32(0, true);
}

/** The double with these two words. */
function fromWords(h: number, l: number): number {
  scratch.setInt32(4, h | 0, true);
  scratch.setUint32(0, l >>> 0, true);
  return scratch.getFloat64(0, true);
}

/** x with its low word cleared. */
const withLowZero = (x: number): number => fromWords(hi(x), 0);

/** 2^k exactly, for whole k from −1022 to 1023. */
export function pow2(k: number): number {
  return fromWords((k + 1023) << 20, 0);
}

/** 10^k exactly, for whole k from 0 to 22 (the powers of ten a double holds exactly). */
export const POW10: readonly number[] = [
  1, 10, 100, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16, 1e17, 1e18, 1e19, 1e20, 1e21, 1e22,
];

// ---- small exact helpers

/** x². */
export const sq = (x: number): number => x * x;

/** x^n for a whole n, by repeated squaring (n may be negative). */
export function powInt(x: number, n: number): number {
  let e = n < 0 ? -n : n;
  let base = x;
  let out = 1;
  while (e > 0) {
    if (e & 1) out *= base;
    base *= base;
    e >>>= 1;
  }
  return n < 0 ? 1 / out : out;
}

/** The length of a vector of any size, from its parts (in place of Math.hypot). */
export function hypot(...xs: number[]): number {
  let s = 0;
  for (const x of xs) s += x * x;
  return Math.sqrt(s);
}

// ---- sin and cos

const S1 = -1.66666666666666324348e-1;
const S2 = 8.33333333332248946124e-3;
const S3 = -1.98412698298579493134e-4;
const S4 = 2.75573137070700676789e-6;
const S5 = -2.50507602534068634195e-8;
const S6 = 1.58969099521155010221e-10;

/** sin on [−π/4, π/4]; y is the tail of x, iy 0 when there is none. */
function kernelSin(x: number, y: number, iy: number): number {
  const z = x * x;
  const w = z * z;
  const r = S2 + z * (S3 + z * S4) + z * w * (S5 + z * S6);
  const v = z * x;
  if (iy === 0) return x + v * (S1 + z * r);
  return x - (z * (0.5 * y - v * r) - y - v * S1);
}

const C1 = 4.16666666666666019037e-2;
const C2 = -1.38888888888741095749e-3;
const C3 = 2.48015872894767294178e-5;
const C4 = -2.75573143513906633035e-7;
const C5 = 2.08757232129817482790e-9;
const C6 = -1.13596475577881948265e-11;

/** cos on [−π/4, π/4]; y is the tail of x. */
function kernelCos(x: number, y: number): number {
  const z = x * x;
  let w = z * z;
  const r = z * (C1 + z * (C2 + z * C3)) + w * w * (C4 + z * (C5 + z * C6));
  const hz = 0.5 * z;
  w = 1 - hz;
  return w + (1 - w - hz + (z * r - x * y));
}

const INV_PIO2 = 6.36619772367581382433e-1;
const PIO2_1 = 1.57079632673412561417;
const PIO2_1T = 6.07710050650619224932e-11;
const PIO2_2 = 6.07710050630396597660e-11;
const PIO2_2T = 2.02226624879595063154e-21;
const PIO2_3 = 2.02226624871116645580e-21;
const PIO2_3T = 8.47842766036889956997e-32;
/** 1.5 × 2^52: adding and taking it away rounds to the nearest whole number. */
const TO_INT = 6755399441055744;

/** x reduced by π/2: x − n·π/2 = y0 + y1, with |y0| ≤ π/4. */
let red0 = 0;
let red1 = 0;

/** Reduces x by π/2 into red0 + red1, returning n (only n mod 4 is used). */
function remPio2(x: number): number {
  const ix = hi(x) & 0x7fffffff;
  if (ix >= 0x413921fb) return remPio2Large(x); // |x| ≥ 2^20 · π/2
  const fn = x * INV_PIO2 + TO_INT - TO_INT;
  const n = fn | 0;
  let r = x - fn * PIO2_1;
  let w = fn * PIO2_1T; // first round, good to 85 bits
  const j = ix >> 20;
  red0 = r - w;
  let i = j - ((hi(red0) >> 20) & 0x7ff);
  if (i > 16) {
    // second round, good to 118 bits
    let t = r;
    w = fn * PIO2_2;
    r = t - w;
    w = fn * PIO2_2T - (t - r - w);
    red0 = r - w;
    i = j - ((hi(red0) >> 20) & 0x7ff);
    if (i > 49) {
      // third round, good to 151 bits: covers all cases
      t = r;
      w = fn * PIO2_3;
      r = t - w;
      w = fn * PIO2_3T - (t - r - w);
      red0 = r - w;
    }
  }
  red1 = r - red0 - w;
  return n;
}

/** floor(2/π · 2^1280): fdlibm's bits of 2/π (tests/strictMath.test.ts recomputes them by Machin's formula). */
export const TWO_OVER_PI = BigInt(
  '0xa2f9836e4e441529fc2757d1f534ddc0db6295993c439041fe5163abdebbc561b7246e3a424dd2e006492eea09d1921cfe1deb1cb129a73ee88235f52ebb4484e99c7026b45f7e413991d639835339f49c845f8bbdf9283b1ff897ffde05980fef2f118b5a0a6d1f6d367ecf27cb09b74f463f669e5fea2d7527bac7ebe5f17b3d0739f78a5292ea6bfb5fb11f8d5d0856033046fc7b6babf0cfbc209af4361d',
);
export const TWO_OVER_PI_BITS = 1280;
/** Bits of fraction kept past the binary point: 200 leaves over 130 after the worst cancellation a double can have (about 61). */
const FRACTION_BITS = 200;
const PIO2_HI = 1.5707963267948966;
const PIO2_LO = 6.123233995736766e-17;
const SPLIT = 134217729; // 2^27 + 1

/** a·b as p + e exactly (Dekker): no fused multiply-add, so the same everywhere. */
function twoProduct(a: number, b: number): [number, number] {
  const p = a * b;
  let t = SPLIT * a;
  const ah = t - (t - a);
  const al = a - ah;
  t = SPLIT * b;
  const bh = t - (t - b);
  const bl = b - bh;
  return [p, ah * bh - p + ah * bl + al * bh + al * bl];
}

/**
 * Reduction of a huge angle (|x| ≥ 2^20 · π/2), exactly: x = m · 2^e with m a 53-bit whole
 * number, so x · 2/π = m · T / 2^200 with T the bits of 2/π from 2^-(e+200) up. Its whole part
 * gives n, and its fraction, carried as two doubles, times π/2 gives the remainder.
 */
function remPio2Large(x: number): number {
  const hx = hi(x);
  const lx = lo(x);
  const e = ((hx >> 20) & 0x7ff) - 1075;
  const m = (BigInt((hx & 0xfffff) | 0x100000) << 32n) | BigInt(lx);
  const k = e + FRACTION_BITS;
  const product = m * (TWO_OVER_PI >> BigInt(TWO_OVER_PI_BITS - k));
  const bits = BigInt(FRACTION_BITS);
  let n = product >> bits;
  let frac = product & ((1n << bits) - 1n);
  if (frac >= 1n << (bits - 1n)) {
    n += 1n;
    frac -= 1n << bits;
  }
  let f0 = 0;
  let f1 = 0;
  if (frac !== 0n) {
    const negative = frac < 0n;
    const size = negative ? -frac : frac;
    const length = size.toString(2).length;
    const shift = length > 110 ? length - 110 : 0;
    const top = size >> BigInt(shift);
    const head = Number(top); // rounded to 53 bits
    const tail = Number(top - BigInt(head));
    const scale = pow2(shift - FRACTION_BITS);
    f0 = (negative ? -head : head) * scale;
    f1 = (negative ? -tail : tail) * scale;
  }
  // (f0 + f1) · π/2 as two doubles.
  const [p, err] = twoProduct(f0, PIO2_HI);
  const e2 = err + (f0 * PIO2_LO + f1 * PIO2_HI);
  let y0 = p + e2;
  let y1 = e2 - (y0 - p);
  let q = n;
  if (hx < 0) {
    y0 = -y0;
    y1 = -y1;
    q = -q;
  }
  red0 = y0;
  red1 = y1;
  return Number(q & 3n);
}

/** sin x. */
export function sin(x: number): number {
  const ix = hi(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) {
    if (ix < 0x3e500000) return x; // |x| < 2^-26
    return kernelSin(x, 0, 0);
  }
  if (ix >= 0x7ff00000) return x - x; // NaN or ±∞
  switch (remPio2(x) & 3) {
    case 0:
      return kernelSin(red0, red1, 1);
    case 1:
      return kernelCos(red0, red1);
    case 2:
      return -kernelSin(red0, red1, 1);
    default:
      return -kernelCos(red0, red1);
  }
}

/** cos x. */
export function cos(x: number): number {
  const ix = hi(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) {
    if (ix < 0x3e46a09e) return 1; // |x| < 2^-27 · √2
    return kernelCos(x, 0);
  }
  if (ix >= 0x7ff00000) return x - x;
  switch (remPio2(x) & 3) {
    case 0:
      return kernelCos(red0, red1);
    case 1:
      return -kernelSin(red0, red1, 1);
    case 2:
      return -kernelCos(red0, red1);
    default:
      return kernelSin(red0, red1, 1);
  }
}

// ---- atan and atan2

const ATAN_HI = [4.63647609000806093515e-1, 7.85398163397448278999e-1, 9.82793723247329054082e-1, 1.57079632679489655800];
const ATAN_LO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const AT = [
  3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1, -1.11111104054623557880e-1,
  9.09088713343650656196e-2, -7.69187620504482999495e-2, 6.66107313738753120669e-2, -5.83357013379057348645e-2,
  4.97687799461593236017e-2, -3.65315727442169155270e-2, 1.62858201153657823623e-2,
];

/** atan x. */
export function atan(x: number): number {
  const hx = hi(x);
  const ix = hx & 0x7fffffff;
  if (ix >= 0x44100000) {
    // |x| ≥ 2^66
    if (ix > 0x7ff00000 || (ix === 0x7ff00000 && lo(x) !== 0)) return x + x; // NaN
    return hx > 0 ? ATAN_HI[3] + ATAN_LO[3] : -ATAN_HI[3] - ATAN_LO[3];
  }
  let id: number;
  if (ix < 0x3fdc0000) {
    // |x| < 0.4375
    if (ix < 0x3e400000) return x; // |x| < 2^-27
    id = -1;
  } else {
    x = Math.abs(x);
    if (ix < 0x3ff30000) {
      // |x| < 1.1875
      if (ix < 0x3fe60000) {
        id = 0; // 7/16 ≤ |x| < 11/16
        x = (2 * x - 1) / (2 + x);
      } else {
        id = 1; // 11/16 ≤ |x| < 19/16
        x = (x - 1) / (x + 1);
      }
    } else if (ix < 0x40038000) {
      id = 2; // |x| < 2.4375
      x = (x - 1.5) / (1 + 1.5 * x);
    } else {
      id = 3; // 2.4375 ≤ |x| < 2^66
      x = -1 / x;
    }
  }
  const z = x * x;
  const w = z * z;
  const s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))));
  const s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))));
  if (id < 0) return x - x * (s1 + s2);
  const r = ATAN_HI[id] - (x * (s1 + s2) - ATAN_LO[id] - x);
  return hx < 0 ? -r : r;
}

const PI = 3.14159265358979311600;
const PI_O_2 = 1.57079632679489655800;
const PI_O_4 = 7.85398163397448278999e-1;
const PI_LO = 1.22464679914735317720e-16;

/** atan2(y, x): the angle of the point (x, y). */
export function atan2(y: number, x: number): number {
  if (x !== x || y !== y) return x + y; // NaN
  const hx = hi(x);
  const ix = hx & 0x7fffffff;
  const lx = lo(x);
  const hy = hi(y);
  const iy = hy & 0x7fffffff;
  const ly = lo(y);
  if (((hx - 0x3ff00000) | lx) === 0) return atan(y); // x = 1
  let m = ((hy >>> 31) & 1) | ((hx >>> 30) & 2); // 2·sign(x) + sign(y)
  if ((iy | ly) === 0) {
    // y = 0
    if (m <= 1) return y;
    return m === 2 ? PI : -PI;
  }
  if ((ix | lx) === 0) return hy < 0 ? -PI_O_2 : PI_O_2; // x = 0
  if (ix === 0x7ff00000) {
    // x = ±∞
    if (iy === 0x7ff00000) return [PI_O_4, -PI_O_4, 3 * PI_O_4, -3 * PI_O_4][m];
    return [0, -0, PI, -PI][m];
  }
  if (iy === 0x7ff00000) return hy < 0 ? -PI_O_2 : PI_O_2; // y = ±∞
  const k = (iy - ix) >> 20;
  let z: number;
  if (k > 60) {
    // |y/x| > 2^60
    z = PI_O_2 + 0.5 * PI_LO;
    m &= 1;
  } else if (hx < 0 && k < -60) z = 0; // |y|/x < −2^-60
  else z = atan(Math.abs(y / x));
  switch (m) {
    case 0:
      return z;
    case 1:
      return -z;
    case 2:
      return PI - (z - PI_LO);
    default:
      return z - PI_LO - PI;
  }
}

// ---- asin and acos

const PIO2_HI_A = 1.57079632679489655800;
const PIO2_LO_A = 6.12323399573676603587e-17;
const PIO4_HI = 7.85398163397448278999e-1;
const PS0 = 1.66666666666666657415e-1;
const PS1 = -3.25565818622400915405e-1;
const PS2 = 2.01212532134862925881e-1;
const PS3 = -4.00555345006794114027e-2;
const PS4 = 7.91534994289814532176e-4;
const PS5 = 3.47933107596021167570e-5;
const QS1 = -2.40339491173441421878;
const QS2 = 2.02094576023350569471;
const QS3 = -6.88283971605453293030e-1;
const QS4 = 7.70381505559019352791e-2;

const asinP = (t: number) => t * (PS0 + t * (PS1 + t * (PS2 + t * (PS3 + t * (PS4 + t * PS5)))));
const asinQ = (t: number) => 1 + t * (QS1 + t * (QS2 + t * (QS3 + t * QS4)));

/** asin x, for x from −1 to 1 (NaN outside). */
export function asin(x: number): number {
  const hx = hi(x);
  const ix = hx & 0x7fffffff;
  if (ix >= 0x3ff00000) {
    // |x| ≥ 1
    if (((ix - 0x3ff00000) | lo(x)) === 0) return x * PIO2_HI_A + x * PIO2_LO_A; // ±1
    return NaN;
  }
  if (ix < 0x3fe00000) {
    // |x| < 0.5
    if (ix < 0x3e400000) return x; // |x| < 2^-27
    const t = x * x;
    return x + x * (asinP(t) / asinQ(t));
  }
  // 0.5 ≤ |x| < 1
  const w = 1 - Math.abs(x);
  const t = w * 0.5;
  const p = asinP(t);
  const q = asinQ(t);
  const s = Math.sqrt(t);
  let r: number;
  if (ix >= 0x3fef3333) {
    // |x| > 0.975
    r = PIO2_HI_A - (2 * (s + s * (p / q)) - PIO2_LO_A);
  } else {
    const wh = withLowZero(s);
    const c = (t - wh * wh) / (s + wh);
    const pp = 2 * s * (p / q) - (PIO2_LO_A - 2 * c);
    const qq = PIO4_HI - 2 * wh;
    r = PIO4_HI - (pp - qq);
  }
  return hx > 0 ? r : -r;
}

/** acos x, for x from −1 to 1 (NaN outside). */
export function acos(x: number): number {
  const hx = hi(x);
  const ix = hx & 0x7fffffff;
  if (ix >= 0x3ff00000) {
    // |x| ≥ 1
    if (((ix - 0x3ff00000) | lo(x)) === 0) return hx > 0 ? 0 : PI + 2 * PIO2_LO_A; // ±1
    return NaN;
  }
  if (ix < 0x3fe00000) {
    // |x| < 0.5
    if (ix <= 0x3c600000) return PIO2_HI_A + PIO2_LO_A; // |x| < 2^-57
    const z = x * x;
    const r = asinP(z) / asinQ(z);
    return PIO2_HI_A - (x - (PIO2_LO_A - x * r));
  }
  if (hx < 0) {
    // −1 < x ≤ −0.5
    const z = (1 + x) * 0.5;
    const s = Math.sqrt(z);
    const w = (asinP(z) / asinQ(z)) * s - PIO2_LO_A;
    return PI - 2 * (s + w);
  }
  // 0.5 ≤ x < 1
  const z = (1 - x) * 0.5;
  const s = Math.sqrt(z);
  const df = withLowZero(s);
  const c = (z - df * df) / (s + df);
  const w = (asinP(z) / asinQ(z)) * s + c;
  return 2 * (df + w);
}

// ---- exp and log

const LN2_HI = 6.93147180369123816490e-1;
const LN2_LO = 1.90821492927058770002e-10;
const INV_LN2 = 1.44269504088896338700;
const EXP_OVER = 7.09782712893383973096e2;
const EXP_UNDER = -7.45133219101941108420e2;
const P1 = 1.66666666666666019037e-1;
const P2 = -2.77777777770155933842e-3;
const P3 = 6.61375632143793436117e-5;
const P4 = -1.65339022054652515390e-6;
const P5 = 4.13813679705723846039e-8;

/** e^x. */
export function exp(x: number): number {
  let hx = hi(x);
  const negative = hx < 0;
  hx &= 0x7fffffff;
  if (hx >= 0x40862e42) {
    // |x| ≥ 709.78
    if (hx >= 0x7ff00000) {
      if (((hx & 0xfffff) | lo(x)) !== 0) return x + x; // NaN
      return negative ? 0 : x; // e^−∞ = 0, e^+∞ = ∞
    }
    if (x > EXP_OVER) return Infinity;
    if (x < EXP_UNDER) return 0;
  }
  let high = 0;
  let low = 0;
  let k = 0;
  if (hx > 0x3fd62e42) {
    // |x| > ln2 / 2
    if (hx < 0x3ff0a2b2) {
      // |x| < 1.5 ln2
      high = negative ? x + LN2_HI : x - LN2_HI;
      low = negative ? -LN2_LO : LN2_LO;
      k = negative ? -1 : 1;
    } else {
      k = (INV_LN2 * x + (negative ? -0.5 : 0.5)) | 0;
      high = x - k * LN2_HI;
      low = k * LN2_LO;
    }
    x = high - low;
  } else if (hx < 0x3e300000) {
    return 1 + x; // |x| < 2^-28
  }
  const t = x * x;
  const c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  if (k === 0) return 1 - ((x * c) / (c - 2) - x);
  const y = 1 - (low - (x * c) / (2 - c) - high);
  if (k >= -1021) return fromWords(hi(y) + (k << 20), lo(y));
  return fromWords(hi(y) + ((k + 1000) << 20), lo(y)) * pow2(-1000);
}

const TWO54 = 1.80143985094819840000e16;
const LG1 = 6.666666666666735130e-1;
const LG2 = 3.999999999940941908e-1;
const LG3 = 2.857142874366239149e-1;
const LG4 = 2.222219843214978396e-1;
const LG5 = 1.818357216161805012e-1;
const LG6 = 1.531383769920937332e-1;
const LG7 = 1.479819860511658591e-1;

/** The natural logarithm. */
export function log(x: number): number {
  let hx = hi(x);
  const lx = lo(x);
  let k = 0;
  if (hx < 0x00100000) {
    // x < 2^-1022
    if (((hx & 0x7fffffff) | lx) === 0) return -Infinity; // log(±0)
    if (hx < 0) return NaN; // log(−x)
    k -= 54;
    x *= TWO54; // a subnormal x, scaled up
    hx = hi(x);
  }
  if (hx >= 0x7ff00000) return x + x; // +∞ or NaN
  k += (hx >> 20) - 1023;
  hx &= 0x000fffff;
  const i = (hx + 0x95f64) & 0x100000;
  x = fromWords(hx | (i ^ 0x3ff00000), lo(x)); // x or x/2, in [√2/2, √2)
  k += i >> 20;
  const f = x - 1;
  if ((0x000fffff & (2 + hx)) < 3) {
    // −2^-20 ≤ f < 2^-20
    if (f === 0) return k === 0 ? 0 : k * LN2_HI + k * LN2_LO;
    const r = f * f * (0.5 - 0.33333333333333333 * f);
    return k === 0 ? f - r : k * LN2_HI - (r - k * LN2_LO - f);
  }
  const s = f / (2 + f);
  const z = s * s;
  let j = hx - 0x6147a;
  const w = z * z;
  const jj = 0x6b851 - hx;
  const t1 = w * (LG2 + w * (LG4 + w * LG6));
  const t2 = z * (LG1 + w * (LG3 + w * (LG5 + w * LG7)));
  j |= jj;
  const r = t2 + t1;
  if (j > 0) {
    const hfsq = 0.5 * f * f;
    return k === 0 ? f - (hfsq - s * (hfsq + r)) : k * LN2_HI - (hfsq - (s * (hfsq + r) + k * LN2_LO) - f);
  }
  return k === 0 ? f - s * (f - r) : k * LN2_HI - (s * (f - r) - k * LN2_LO - f);
}

// ---- cbrt and pow

const B1 = 715094163; // (1023 − 1023/3 − 0.03306235651) · 2^20
const B2 = 696219795; // (1023 − 1023/3 − 54/3 − 0.03306235651) · 2^20
const CP0 = 1.87595182427177009643;
const CP1 = -1.88497979543377169875;
const CP2 = 1.621429720105354466140;
const CP3 = -0.758397934778766047437;
const CP4 = 0.145996192886612446982;

/** The cube root. */
export function cbrt(x: number): number {
  const h = hi(x);
  const sign = h & 0x80000000;
  const hx = h & 0x7fffffff;
  if (hx >= 0x7ff00000) return x + x; // ±∞ or NaN
  let t: number;
  if (hx < 0x00100000) {
    // zero or subnormal
    if ((hx | lo(x)) === 0) return x;
    const scaled = x * pow2(54);
    t = fromWords(sign | (((hi(scaled) & 0x7fffffff) / 3) | 0) + B2, 0);
  } else t = fromWords(sign | (((hx / 3) | 0) + B1), 0);
  // A first guess good to 23 bits, then one Newton step to 53.
  let r = t * t * (t / x);
  t = t * (CP0 + r * (CP1 + r * CP2) + r * r * r * (CP3 + r * CP4));
  // Round t away from zero to 23 bits.
  let l = lo(t) + 0x80000000;
  let hh = hi(t);
  if (l >= 0x100000000) {
    l -= 0x100000000;
    hh += 1;
  }
  t = fromWords(hh, (l & 0xc0000000) >>> 0);
  const s = t * t;
  r = x / s;
  const w = t + t;
  r = (r - t) / (w + r);
  return t + t * r;
}

/** Whether y is a whole number. */
const isWhole = (y: number) => Number.isFinite(y) && Math.floor(y) === y;
/** Whether y is an odd whole number. */
const isOdd = (y: number) => isWhole(y) && Math.abs(y % 2) === 1;

/**
 * x^y for x > 0, as e^(y·log x) with log x carried in two parts: one Newton step on log x (its
 * error times |y·log x| would otherwise show in the last digits), and y·log x multiplied exactly.
 * Within about 5 ulps of the true value for the powers the sim uses (the settling points, 1.25 to 3);
 * about |y| ulps for a huge power.
 */
function powPositive(x: number, y: number): number {
  const l = log(x);
  const e = exp(l);
  // log x − l, to first order (left out where e^l is not a normal number)
  const c = e >= 2.2250738585072014e-308 && e < Infinity ? (x - e) / e : 0;
  const [p, pe] = twoProduct(y, l);
  if (!(Math.abs(p) < 746)) return p > 0 ? Infinity : 0; // far past what a double holds either way
  const tail = pe + y * c;
  const t = p + tail;
  const tl = tail - (t - p);
  return exp(t) * (1 + tl);
}

/** x^y, with Math.pow's special cases; whole powers up to 64 by multiplying, others as e^(y·log x). */
export function pow(x: number, y: number): number {
  if (y === 0) return 1;
  if (y !== y || x !== x) return NaN;
  if (Number.isFinite(y) && Math.abs(y) <= 64 && isWhole(y)) return powInt(x, y);
  if (!Number.isFinite(y)) {
    const ax = Math.abs(x);
    if (ax === 1) return NaN;
    return (ax > 1) === (y > 0) ? Infinity : 0;
  }
  if (x === 0 || !Number.isFinite(x)) {
    // ±0 or ±∞ (whole powers were done above, so y is not a whole number here unless it is huge)
    const big = !Number.isFinite(x);
    const positiveResult = big ? y > 0 : y < 0;
    const signNegative = (x < 0 || Object.is(x, -0)) && isOdd(y);
    const v = positiveResult ? Infinity : 0;
    return signNegative ? -v : v;
  }
  if (x < 0) {
    if (!isWhole(y)) return NaN;
    const v = powPositive(-x, y);
    return isOdd(y) ? -v : v;
  }
  return powPositive(x, y);
}
