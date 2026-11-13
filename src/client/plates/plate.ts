import type {
  AnomalyView,
  Discovery,
  DynamicsObservation,
  Observation,
  ProjectionObservation,
  SpatialObservation,
} from '../../shared/protocol';
import { verseFor } from './verse';

// A field-guide plate drawn entirely from data the player earned: observations and, once
// the rules classify the contact, the revealed discovery. No artwork is stored anywhere;
// two different objects can never produce the same plate.

export interface PlateInput {
  designation: string;
  sectorName: string;
  rulesVersion: number;
  anomaly?: AnomalyView;
  observations: Observation[];
  discovery?: Discovery;
  /** Stamped across the plate (the force lab's hidden truth: never to pass for an earned plate). */
  stamp?: string;
}

const W = 1000, H = 1300;
const INK = '#1c2944';
const GOLD = '#b0873a';
const SOFT = '#6b5a37';
const FAINT = '#b9ab8a';
const SERIF = "Georgia, 'Iowan Old Style', 'Palatino Linotype', 'Times New Roman', serif";

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const f = (x: number, d = 1) => x.toFixed(d);

function text(x: number, y: number, s: string, size: number, opts: { fill?: string; italic?: boolean; anchor?: string; weight?: string; spacing?: number; caps?: boolean } = {}): string {
  const style = [
    `font-family:${SERIF}`,
    `font-size:${size}px`,
    opts.italic ? 'font-style:italic' : '',
    opts.weight ? `font-weight:${opts.weight}` : '',
    opts.spacing ? `letter-spacing:${opts.spacing}px` : '',
    opts.caps ? 'font-variant:small-caps' : '',
  ].filter(Boolean).join(';');
  return `<text x="${f(x)}" y="${f(y)}" fill="${opts.fill ?? INK}" text-anchor="${opts.anchor ?? 'start'}" style="${style}">${esc(s)}</text>`;
}

function wrap(s: string, max: number): string[] {
  const words = s.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}

function pick<T extends Observation>(obs: Observation[], instrument: T['instrument'], preferId?: string): T | undefined {
  const all = obs.filter((o) => o.instrument === instrument) as T[];
  return all.find((o) => o.id === preferId) ?? all[all.length - 1];
}

// ------------------------------------------------------------------ figure

function figure(p: ProjectionObservation | undefined, cx: number, cy: number, R: number, classified: boolean): string {
  const parts: string[] = [];
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${R + 22}" fill="none" stroke="${GOLD}" stroke-width="0.8" stroke-dasharray="3 5" opacity="0.7"/>`);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${R + 30}" fill="none" stroke="${GOLD}" stroke-width="0.5" opacity="0.5"/>`);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2, r0 = R + 30, r1 = R + (i % 6 === 0 ? 44 : 36);
    parts.push(`<line x1="${f(cx + r0 * Math.cos(a))}" y1="${f(cy + r0 * Math.sin(a))}" x2="${f(cx + r1 * Math.cos(a))}" y2="${f(cy + r1 * Math.sin(a))}" stroke="${GOLD}" stroke-width="0.8" opacity="0.7"/>`);
  }
  parts.push(`<line x1="${cx - R - 50}" y1="${cy}" x2="${cx + R + 50}" y2="${cy}" stroke="${GOLD}" stroke-width="0.5" opacity="0.35"/>`);
  parts.push(`<line x1="${cx}" y1="${cy - R - 50}" x2="${cx}" y2="${cy + R + 50}" stroke="${GOLD}" stroke-width="0.5" opacity="0.35"/>`);
  if (!p) {
    parts.push(text(cx, cy - 6, 'awaiting projection', 22, { italic: true, anchor: 'middle', fill: SOFT }));
    parts.push(text(cx, cy + 22, 'send the parallax pair', 16, { italic: true, anchor: 'middle', fill: FAINT }));
    return parts.join('');
  }
  const yaw = 0.55, pitch = 0.32;
  const pts: { x: number; y: number; d: number }[] = [];
  for (let i = 0; i < p.points.length; i += 3) {
    const x = p.points[i], y = p.points[i + 1], z = p.points[i + 2];
    const x1 = x * Math.cos(yaw) + z * Math.sin(yaw);
    const z1 = -x * Math.sin(yaw) + z * Math.cos(yaw);
    const y1 = y * Math.cos(pitch) - z1 * Math.sin(pitch);
    const d = y * Math.sin(pitch) + z1 * Math.cos(pitch);
    pts.push({ x: cx + x1 * R * 0.95, y: cy - y1 * R * 0.95, d });
  }
  const accent = classified ? GOLD : '#7a8fb8';
  if (p.kind === 'discrete') {
    const e = p.edges ?? [];
    const edges: { a: number; b: number; d: number }[] = [];
    for (let k = 0; k < e.length; k += 2) edges.push({ a: e[k], b: e[k + 1], d: (pts[e[k]].d + pts[e[k + 1]].d) / 2 });
    edges.sort((u, v) => u.d - v.d);
    for (const ed of edges) {
      const o = 0.28 + 0.62 * ((ed.d + 1) / 2);
      parts.push(`<line x1="${f(pts[ed.a].x)}" y1="${f(pts[ed.a].y)}" x2="${f(pts[ed.b].x)}" y2="${f(pts[ed.b].y)}" stroke="${INK}" stroke-width="${f(0.9 + o, 2)}" opacity="${f(o, 2)}" stroke-linecap="round"/>`);
    }
    for (const q of [...pts].sort((u, v) => u.d - v.d)) {
      parts.push(`<circle cx="${f(q.x)}" cy="${f(q.y)}" r="${f(3.6 + 2 * ((q.d + 1) / 2))}" fill="${accent}" stroke="${INK}" stroke-width="1"/>`);
    }
  } else if (p.kind === 'cloud') {
    // A cloud: dots, thinned evenly to about 1,200, the nearer darker and larger.
    const step = Math.max(1, Math.ceil(pts.length / 1200));
    const dots = pts.filter((_, i) => i % step === 0).sort((u, v) => u.d - v.d);
    for (const q of dots) {
      const o = 0.25 + 0.6 * ((q.d + 1) / 2);
      parts.push(`<circle cx="${f(q.x)}" cy="${f(q.y)}" r="${f(1.2 + 1.1 * ((q.d + 1) / 2), 2)}" fill="${INK}" opacity="${f(o, 2)}"/>`);
    }
  } else {
    const chunk = 10;
    for (let i = 0; i < pts.length - 1; i += chunk) {
      const seg = pts.slice(i, Math.min(pts.length, i + chunk + 1));
      const o = 0.1 + 0.85 * (i / pts.length) ** 1.3;
      parts.push(`<polyline points="${seg.map((q) => `${f(q.x)},${f(q.y)}`).join(' ')}" fill="none" stroke="${INK}" stroke-width="${f(0.8 + o * 1.2, 2)}" opacity="${f(o, 2)}" stroke-linejoin="round" stroke-linecap="round"/>`);
    }
    const head = pts[pts.length - 1];
    parts.push(`<circle cx="${f(head.x)}" cy="${f(head.y)}" r="6" fill="${accent}" stroke="${INK}" stroke-width="1"/>`);
  }
  return parts.join('');
}

// ------------------------------------------------------------------ panels

function frame(x: number, y: number, w: number, h: number, title: string, done: boolean): string {
  return (
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${done ? 'rgba(255,255,255,0.18)' : 'none'}" stroke="${GOLD}" stroke-width="${done ? 1 : 0.8}" ${done ? '' : 'stroke-dasharray="4 4"'}/>` +
    text(x + 14, y + 24, title, 14, { spacing: 2, caps: true, fill: SOFT })
  );
}

function awaiting(x: number, y: number, w: number, h: number, what: string): string {
  return text(x + w / 2, y + h / 2 + 6, `awaiting ${what}`, 16, { italic: true, anchor: 'middle', fill: FAINT });
}

function eigenPanel(x: number, y: number, w: number, h: number, s?: SpatialObservation): string {
  let out = frame(x, y, w, h, `Eigen-spectrum · ℝ${s ? superscript(s.sensorDim) : '⁸'}`, !!s);
  if (!s) return out + awaiting(x, y, w, h, 'a spatial scan');
  const px = x + 46, pw = w - 62, py = y + 44, ph = h - 82;
  const yOf = (v: number) => py + ph - ((Math.log10(Math.max(v, 1e-6)) + 6) / 6) * ph;
  for (const [lv, label] of [[0, '1'], [-2, '10⁻²'], [-4, '10⁻⁴'], [-6, '10⁻⁶']] as const) {
    const yy = py + ph - ((lv + 6) / 6) * ph;
    out += `<line x1="${px}" y1="${f(yy)}" x2="${px + pw}" y2="${f(yy)}" stroke="${FAINT}" stroke-width="0.5" opacity="0.6"/>`;
    out += text(px - 6, yy + 4, label, 10, { anchor: 'end', fill: SOFT });
  }
  const bw = pw / s.eigenvalues.length;
  s.eigenvalues.forEach((v, i) => {
    const top = yOf(v);
    out += `<rect x="${f(px + i * bw + bw * 0.18)}" y="${f(top)}" width="${f(bw * 0.64)}" height="${f(py + ph - top)}" fill="${v > s.threshold ? INK : FAINT}"/>`;
  });
  const ty = yOf(s.threshold);
  out += `<line x1="${px}" y1="${f(ty)}" x2="${px + pw}" y2="${f(ty)}" stroke="${GOLD}" stroke-width="1.2" stroke-dasharray="5 3"/>`;
  out += text(x + w / 2, y + h - 14, `k = ${s.dimension} of ${s.sensorDim} directions occupied`, 13, { anchor: 'middle', italic: true });
  return out;
}

function divergencePanel(x: number, y: number, w: number, h: number, d?: DynamicsObservation): string {
  let out = frame(x, y, w, h, 'Divergence of twins', !!d);
  if (!d) return out + awaiting(x, y, w, h, 'a dynamics probe');
  const px = x + 40, pw = w - 56, py = y + 44, ph = h - 82;
  const ys = d.divergence.logDelta;
  const lo = Math.min(-1, ...ys), hi = Math.max(3, ...ys);
  const tMax = d.divergence.t[d.divergence.t.length - 1];
  const X = (t: number) => px + (t / tMax) * pw;
  const Y = (v: number) => py + ph - ((v - lo) / (hi - lo)) * ph;
  out += `<line x1="${px}" y1="${f(Y(0))}" x2="${px + pw}" y2="${f(Y(0))}" stroke="${FAINT}" stroke-width="0.6"/>`;
  out += `<line x1="${px}" y1="${py}" x2="${px}" y2="${py + ph}" stroke="${FAINT}" stroke-width="0.6"/>`;
  out += text(px - 6, py + 10, 'ln δ', 10, { anchor: 'end', fill: SOFT, italic: true });
  out += text(px + pw, py + ph + 14, 't', 10, { anchor: 'end', fill: SOFT, italic: true });
  out += `<polyline points="${ys.map((v, i) => `${f(X(d.divergence.t[i]))},${f(Y(v))}`).join(' ')}" fill="none" stroke="${INK}" stroke-width="1.6"/>`;
  out += text(x + w / 2, y + h - 14, `λ̂ = ${d.lambda.toFixed(3)} ± ${d.lambdaSigma.toFixed(3)} · ${d.regime}`, 13, { anchor: 'middle', italic: true });
  return out;
}

function tracePanel(x: number, y: number, w: number, h: number, d?: DynamicsObservation): string {
  let out = frame(x, y, w, h, 'Probe trace', !!d);
  if (!d) return out + awaiting(x, y, w, h, 'a dynamics probe');
  const px = x + 20, pw = w - 36, py = y + 44, ph = h - 82;
  const s = d.series;
  const m = Math.max(1e-6, ...s.map(Math.abs));
  const X = (i: number) => px + (i / Math.max(1, s.length - 1)) * pw;
  const Y = (v: number) => py + ph / 2 - (v / m) * (ph / 2) * 0.92;
  out += `<line x1="${px}" y1="${f(py + ph / 2)}" x2="${px + pw}" y2="${f(py + ph / 2)}" stroke="${FAINT}" stroke-width="0.6"/>`;
  out += `<polyline points="${s.map((v, i) => `${f(X(i))},${f(Y(v))}`).join(' ')}" fill="none" stroke="${INK}" stroke-width="1.4"/>`;
  const secs = s.length * d.seriesDt;
  out += text(x + w / 2, y + h - 14, `x₁(t) over ${f(secs, 0)} s · rigidity ${d.rigidity}`, 13, { anchor: 'middle', italic: true });
  return out;
}

function identityPanel(x: number, y: number, w: number, h: number, input: PlateInput): string {
  const d = input.discovery;
  let out = frame(x, y, w, h, 'Identity', !!d);
  let yy = y + 60;
  if (!d) {
    out += text(x + 16, yy, 'Revealed only when the rules', 15, { italic: true, fill: SOFT });
    out += text(x + 16, yy + 22, 'classify this contact.', 15, { italic: true, fill: SOFT });
    yy += 70;
    const ev = input.anomaly?.evidence;
    const rows: [string, boolean][] = [
      ['Dimension', ev?.dimension?.grade === 'good'],
      ['Shadow', ev?.structure?.grade === 'good'],
      ['Dynamics', ev?.dynamics?.grade === 'good'],
    ];
    for (const [label, ok] of rows) {
      out += `<circle cx="${x + 26}" cy="${yy - 5}" r="7" fill="${ok ? INK : 'none'}" stroke="${INK}" stroke-width="1"/>`;
      out += text(x + 42, yy, label, 16, { fill: ok ? INK : SOFT });
      yy += 30;
    }
    return out;
  }
  if (!d.reveal) {
    // Provisional: name what was seen, in plain words, and say what could mislead.
    out += text(x + 16, yy, 'PROVISIONAL', 14, { spacing: 4, fill: '#a5552a' });
    yy += 28;
    for (const line of wrap(`Looks like ${d.plainName}.`, 26)) {
      out += text(x + 16, yy, line, 17, { weight: 'bold' });
      yy += 22;
    }
    yy += 8;
    out += text(x + 16, yy, 'What could mislead:', 13, { fill: SOFT, italic: true });
    yy += 20;
    for (const reason of d.weakReasons.slice(0, 3)) {
      for (const line of wrap(`· ${reason}`, 34)) {
        out += text(x + 16, yy, line, 12, { fill: '#a5552a' });
        yy += 16;
      }
      yy += 4;
    }
  } else {
    for (const line of wrap(d.reveal.label, 24)) {
      out += text(x + 16, yy, line, 20, { weight: 'bold' });
      yy += 26;
    }
    yy += 6;
    for (const line of wrap(d.reveal.equation, 32)) {
      out += text(x + 16, yy, line, 13, { italic: true, fill: SOFT });
      yy += 18;
    }
    const params = Object.entries(d.reveal.params).map(([k, v]) => `${k} = ${Number(v.toFixed(4))}`).join(' · ');
    if (params) {
      yy += 6;
      for (const line of wrap(params, 32)) {
        out += text(x + 16, yy, line, 13, { fill: SOFT });
        yy += 18;
      }
    }
  }
  yy += 16;
  out += `<line x1="${x + 16}" y1="${yy - 12}" x2="${x + w - 16}" y2="${yy - 12}" stroke="${GOLD}" stroke-width="0.6"/>`;
  for (const [k, v] of Object.entries(d.facts)) {
    out += text(x + 16, yy + 6, k, 13, { fill: SOFT });
    out += text(x + w - 16, yy + 6, String(v), 15, { anchor: 'end' });
    yy += 26;
  }
  yy += 10;
  out += text(x + 16, yy, `rule · ${d.ruleId}`, 12, { italic: true, fill: SOFT });
  out += text(x + 16, yy + 18, `classified at tick ${d.tick} · rules v${d.rulesVersion}`, 12, { italic: true, fill: SOFT });
  return out;
}

/** A name short enough for the plate's headings: a described shape goes by the head of its title. */
function shortName(d: Discovery): string {
  return d.name.length <= 24 ? d.name : d.title.split(' · ').slice(0, 2).join(' · ');
}

function invariantStrip(y: number, input: PlateInput, s?: SpatialObservation, p?: ProjectionObservation, d?: DynamicsObservation): string {
  const cells: [string, string][] = [
    ['Dimension', s ? String(s.dimension) : '—'],
    [
      'Shadow',
      !p
        ? '—'
        : p.structure.kind === 'discrete'
          ? `${p.structure.vertexCount} V · ${p.structure.edgeCount} E · ${p.structure.lengths.length} len`
          : p.structure.kind === 'cloud'
            ? p.structure.apart
              ? `${p.structure.parts} parts · ${(p.structure.partSize ?? 0).toFixed(2)}`
              : `${p.structure.parts} parts seen`
            : 'continuous',
    ],
    ['Divergence', d ? `λ ${d.lambda.toFixed(2)}` : '—'],
    ['Rigidity', d ? (d.rigid ? 'rigid' : 'flowing') : '—'],
    ['Class', input.discovery ? shortName(input.discovery) : 'unresolved'],
  ];
  const cw = 900 / cells.length;
  let out = text(W / 2, y - 14, 'INVARIANTS', 13, { anchor: 'middle', spacing: 5, fill: SOFT });
  cells.forEach(([label, value], i) => {
    const x = 50 + i * cw;
    out += `<rect x="${f(x + 4)}" y="${y}" width="${f(cw - 8)}" height="78" fill="none" stroke="${GOLD}" stroke-width="0.8"/>`;
    out += text(x + cw / 2, y + 24, label, 12, { anchor: 'middle', spacing: 2, caps: true, fill: SOFT });
    const lines = value.length > 14 ? wrap(value, 16) : [value];
    lines.slice(0, 2).forEach((line, k) => {
      out += text(x + cw / 2, y + (lines.length > 1 ? 48 + k * 18 : 56), line, lines.length > 1 ? 14 : 20, { anchor: 'middle' });
    });
  });
  return out;
}

function superscript(n: number): string {
  const map = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  return String(n).split('').map((c) => map[Number(c)] ?? c).join('');
}

// ------------------------------------------------------------------ plate

export function buildPlateSvg(input: PlateInput): string {
  const ev = input.anomaly?.evidence;
  const s = pick<SpatialObservation>(input.observations, 'spatial_analyzer', ev?.dimension?.observationId);
  const p = pick<ProjectionObservation>(input.observations, 'projection', ev?.structure?.observationId);
  const d = pick<DynamicsObservation>(input.observations, 'dynamics_probe', ev?.dynamics?.observationId);
  const disc = input.discovery;
  const title = disc ? (disc.tier === 'confirmed' ? shortName(disc).toUpperCase() : 'PROVISIONAL') : 'UNCLASSIFIED';
  const evidenceCount = [s, p, d].filter(Boolean).length;

  const body: string[] = [];
  body.push(`<rect width="${W}" height="${H}" fill="#efe5cf"/>`);
  body.push(`<rect width="${W}" height="${H}" filter="url(#paper)" opacity="0.5"/>`);
  body.push(`<rect x="18" y="18" width="${W - 36}" height="${H - 36}" fill="none" stroke="${GOLD}" stroke-width="2.5"/>`);
  body.push(`<rect x="30" y="30" width="${W - 60}" height="${H - 60}" fill="none" stroke="${GOLD}" stroke-width="0.8"/>`);

  body.push(text(60, 108, title, title.length > 22 ? 40 : 54, { spacing: 1.5, caps: true }));
  body.push(text(62, 146, disc ? (disc.tier === 'confirmed' ? disc.family : `Looks like ${disc.plainName}`) : 'Unclassified contact', 22, { italic: true, fill: SOFT }));
  body.push(text(62, 174, `Designation ${input.designation} · ${input.sectorName}`, 15, { fill: SOFT }));
  body.push(text(62, 196, `Evidence ${evidenceCount} of 3 · rules v${input.rulesVersion}`, 15, { fill: SOFT }));

  const verse = disc?.tier === 'confirmed' ? verseFor(disc) : [];
  verse.forEach((line, i) => body.push(text(62, 236 + i * 24, line, 17, { italic: true })));

  body.push(figure(p, 380, 545, 230, !!disc));
  if (p) {
    const seen = p.kind === 'cloud' ? (p.stackedSpots > 0 ? 'some parts overlapped' : 'parts seen apart') : p.stackedSpots > 0 ? 'some points overlapped' : 'every point distinct';
    body.push(text(380, 845, `shadow · clarity ${Math.round(p.clarity * 100)}% · ${seen} · baseline ${p.baseline.toFixed(0)} u · tick ${p.tick}`, 13, { anchor: 'middle', italic: true, fill: SOFT }));
  }

  body.push(identityPanel(700, 230, 262, 600, input));
  body.push(eigenPanel(45, 880, 295, 200, s));
  body.push(divergencePanel(352, 880, 295, 200, d));
  body.push(tracePanel(659, 880, 295, 200, d));
  body.push(invariantStrip(1130, input, s, p, d));

  const footer = `GEOMETRICA · ${disc ? disc.taxonomy : 'UNCLASSIFIED CONTACT'}`;
  body.push(`<line x1="120" y1="1252" x2="300" y2="1252" stroke="${GOLD}" stroke-width="0.8"/>`);
  body.push(`<line x1="700" y1="1252" x2="880" y2="1252" stroke="${GOLD}" stroke-width="0.8"/>`);
  body.push(text(W / 2, 1257, footer, 14, { anchor: 'middle', spacing: 5, fill: SOFT }));
  if (input.stamp) {
    const RED = '#a5552a';
    body.push(text(W / 2, 62, input.stamp, 16, { anchor: 'middle', spacing: 4, fill: RED, weight: 'bold' }));
    body.push(
      `<g transform="rotate(-24 ${W / 2} ${H / 2})" opacity="0.45">` +
        `<rect x="${W / 2 - 440}" y="${H / 2 - 48}" width="880" height="96" fill="none" stroke="${RED}" stroke-width="5"/>` +
        // Fitted inside its box, however long the words.
        `<text x="${W / 2}" y="${H / 2 + 13}" text-anchor="middle" textLength="820" lengthAdjust="spacingAndGlyphs" ` +
        `style="font-family:${SERIF};font-size:36px;font-weight:bold" fill="${RED}">${esc(input.stamp)}</text>` +
        `</g>`,
    );
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    `<defs><filter id="paper"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7"/>` +
    `<feColorMatrix values="0 0 0 0 0.45  0 0 0 0 0.38  0 0 0 0 0.25  0 0 0 0.35 0"/></filter></defs>` +
    body.join('') +
    `</svg>`
  );
}
