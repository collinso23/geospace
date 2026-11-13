// The sweep's HTML report: a self-contained page of charts (no libraries), light and dark.
// Series colours are the reference data-viz palette's first four slots (validated for colour-blind
// separation as adjacent lines, in both modes; light-mode contrast is relieved by direct labels
// and the table view); magnitude uses one blue.

export interface SweepResult {
  name: string;
  seconds: number;
  seeds: string[];
  strengths: number[];
  arrivals: string[];
  /** The mass scale the game uses now (LAWS_01). */
  current: number;
  /** The game's light speed (LAWS_01), units a second. */
  lightSpeed: number;
  runs: {
    massScale: number;
    arrival: string;
    seed: string;
    sightings: number;
    ended: number;
    /** The share of sightings that reached the map's edge. */
    edgeShare: number;
    /** How far past the edge any sighting went, units. */
    deepest: number;
    /** Changes in the honest record per hour (tides: a sighting's motion 5% faster, or its weight 1% more, since its last), seen or not. */
    changesPerHour: number;
    medianSpeed: number;
    p95Speed: number;
    maxSpeed: number;
    /** The slowest any sighting's clock ran (1: never slow), sampled each second. */
    slowestClock: number;
    closePassesPerHour: number;
  }[];
  stations: { massScale: number; station: string; label: string; accel: number; overpowered: number; worst: number; kinds: string[] }[];
}

type Metric = 'edgeShare' | 'medianSpeed' | 'p95Speed' | 'closePassesPerHour';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);
const fmt = (x: number, d = 1) => (Math.abs(x) >= 100 ? x.toFixed(0) : x.toFixed(d));

function lineChart(r: SweepResult, metric: Metric, title: string, unit: string, scale = 1): string {
  const W = 380, H = 230, L = 48, R = 76, T = 18, B = 40;
  const xs = r.strengths;
  const lx = (x: number) => L + ((Math.log10(x) - Math.log10(xs[0])) / (Math.log10(xs.at(-1)!) - Math.log10(xs[0]))) * (W - L - R);
  const series = r.arrivals.map((a, i) => ({
    a, slot: i + 1,
    ys: xs.map((s) => mean(r.runs.filter((x) => x.massScale === s && x.arrival === a).map((x) => x[metric] * scale))),
  }));
  const top = Math.max(1e-9, ...series.flatMap((s) => s.ys));
  const nice = (() => {
    const p = 10 ** Math.floor(Math.log10(top));
    return [1, 2, 2.5, 5, 10].map((m) => m * p).find((v) => v >= top)!;
  })();
  const ly = (y: number) => T + (1 - y / nice) * (H - T - B);
  const grid = [0, 0.25, 0.5, 0.75, 1]
    .map((f) => `<line x1="${L}" x2="${W - R}" y1="${ly(f * nice)}" y2="${ly(f * nice)}" class="grid"/><text x="${L - 6}" y="${ly(f * nice) + 4}" class="tick" text-anchor="end">${fmt(f * nice)}</text>`)
    .join('');
  const xt = xs.map((s) => `<text x="${lx(s)}" y="${H - B + 16}" class="tick" text-anchor="middle">${s}</text>`).join('');
  const now = `<line x1="${lx(r.current)}" x2="${lx(r.current)}" y1="${T}" y2="${H - B}" class="now"/><text x="${lx(r.current) + 4}" y="${T + 10}" class="tick">now</text>`;
  // End labels sit by each line's last point, nudged apart so none overlap (a small key mark ties
  // each to its line when nudged).
  const ends = series.map((s, i) => ({ i, y: ly(s.ys.at(-1)!) + 4 })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) ends[k].y = Math.max(ends[k].y, ends[k - 1].y + 12);
  const over = ends.at(-1)!.y - (H - B + 4);
  if (over > 0) for (const e of ends) e.y -= over;
  const labelY = new Map(ends.map((e) => [e.i, e.y]));
  const lines = series
    .map((s, si) => {
      const pts = s.ys.map((y, i) => `${lx(xs[i])},${ly(y)}`).join(' ');
      const dots = s.ys
        .map((y, i) => `<circle cx="${lx(xs[i])}" cy="${ly(y)}" r="4" class="s${s.slot} dot"><title>arrival ${s.a} units/s · mass scale ${xs[i]}: ${fmt(y, 2)} ${unit}</title></circle>`)
        .join('');
      const y = labelY.get(si)!;
      const end = `<line x1="${W - R + 6}" x2="${W - R + 13}" y1="${y - 4}" y2="${y - 4}" class="s${s.slot} line"/><text x="${W - R + 16}" y="${y}" class="label">${s.a}</text>`;
      return `<polyline points="${pts}" class="s${s.slot} line"/>${dots}${end}`;
    })
    .join('');
  return `<figure><figcaption>${esc(title)} <span class="unit">${esc(unit)}</span></figcaption>
<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)} against mass scale, one line per arrival speed">${grid}${xt}${now}${lines}
<text x="${(L + W - R) / 2}" y="${H - 6}" class="axis" text-anchor="middle">mass scale (G = 1), log</text></svg></figure>`;
}

function heatmap(r: SweepResult): string {
  const stations = [...new Map(r.stations.map((s) => [s.station, s.label])).entries()];
  const head = stations.map(([, label]) => `<th>${esc(label)}</th>`).join('');
  const rows = r.strengths
    .map((m) => {
      const cells = stations
        .map(([id]) => {
          const s = r.stations.find((x) => x.massScale === m && x.station === id)!;
          const t = s.overpowered;
          const tip = `${s.label}, mass scale ${m}: ${Math.round(t * 100)}% of objects pull harder than its engines (${s.accel} units/s²); worst ${fmt(s.worst, 2)}× ${s.kinds.length ? '· ' + s.kinds.join(', ') : ''}`;
          return `<td style="--t:${(0.06 + 0.94 * t).toFixed(3)}" class="${t > 0.5 ? 'deep' : ''}" title="${esc(tip)}">${Math.round(t * 100)}%</td>`;
        })
        .join('');
      return `<tr${m === r.current ? ' class="current"' : ''}><th>${m}${m === r.current ? ' (now)' : ''}</th>${cells}</tr>`;
    })
    .join('');
  return `<table class="heat"><thead><tr><th>mass scale</th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

function table(r: SweepResult): string {
  const rows = r.strengths
    .flatMap((m) =>
      r.arrivals.map((a) => {
        const xs = r.runs.filter((x) => x.massScale === m && x.arrival === a);
        const avg = (k: Metric | 'maxSpeed') => mean(xs.map((x) => x[k]));
        return `<tr><td>${m}</td><td>${a}</td><td>${fmt(avg('edgeShare') * 100, 0)}%</td><td>${fmt(Math.max(...xs.map((x) => x.deepest)), 0)}</td><td>${fmt(avg('medianSpeed'), 2)}</td><td>${fmt(avg('p95Speed'), 2)}</td><td>${fmt(Math.max(...xs.map((x) => x.maxSpeed)), 1)} (${fmt(Math.max(...xs.map((x) => x.maxSpeed)) / r.lightSpeed, 2)} c)</td><td>${fmt(Math.min(...xs.map((x) => x.slowestClock)), 3)}</td><td>${fmt(avg('closePassesPerHour'), 1)}</td><td>${fmt(mean(xs.map((x) => x.changesPerHour)), 1)}</td></tr>`;
      }),
    )
    .join('');
  return `<table class="data"><thead><tr><th>mass scale</th><th>arrival</th><th>reached the edge</th><th>deepest past it</th><th>median speed</th><th>95th pct speed</th><th>fastest (share of light)</th><th>slowest clock</th><th>close passes / h</th><th>tidal changes / h</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function report(r: SweepResult): string {
  const legend = r.arrivals.map((a, i) => `<span class="key"><i class="s${i + 1}"></i>arrival ${a} units/s</span>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Gravity sweep</title>
<style>
:root { color-scheme: light; --surface: #fcfcfb; --ink: #0b0b0b; --ink-2: #52514e; --grid: #e4e3df;
  --s1: #2a78d6; --s2: #eb6834; --s3: #1baf7a; --s4: #eda100; --seq: #2a78d6; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { color-scheme: dark; --surface: #1a1a19; --ink: #f0efec; --ink-2: #c3c2b7; --grid: #383835;
  --s1: #3987e5; --s2: #d95926; --s3: #199e70; --s4: #c98500; --seq: #3987e5; } }
:root[data-theme="dark"] { color-scheme: dark; --surface: #1a1a19; --ink: #f0efec; --ink-2: #c3c2b7; --grid: #383835; --s1: #3987e5; --s2: #d95926; --s3: #199e70; --s4: #c98500; --seq: #3987e5; }
body { margin: 0; background: var(--surface); color: var(--ink); font: 14px/1.45 system-ui, sans-serif; }
main { max-width: 1180px; margin: 0 auto; padding: 24px 16px 48px; }
h1 { font-size: 22px; margin: 0 0 4px; } h2 { font-size: 16px; margin: 28px 0 6px; } p { color: var(--ink-2); margin: 4px 0 10px; max-width: 80ch; }
.charts { display: grid; grid-template-columns: repeat(auto-fit, minmax(330px, 1fr)); gap: 14px; }
figure { margin: 0; } figcaption { font-weight: 600; font-size: 13px; } .unit { color: var(--ink-2); font-weight: 400; }
svg { width: 100%; height: auto; display: block; }
.grid { stroke: var(--grid); stroke-width: 1; } .tick, .axis, .label { fill: var(--ink-2); font-size: 11px; } .label { fill: var(--ink); }
.now { stroke: var(--ink-2); stroke-dasharray: 3 3; }
.line { fill: none; stroke-width: 2; stroke-linejoin: round; } .dot { stroke: var(--surface); stroke-width: 2; }
.line.s1 { stroke: var(--s1); } .line.s2 { stroke: var(--s2); } .line.s3 { stroke: var(--s3); } .line.s4 { stroke: var(--s4); }
.dot.s1 { fill: var(--s1); } .dot.s2 { fill: var(--s2); } .dot.s3 { fill: var(--s3); } .dot.s4 { fill: var(--s4); }
.legend { display: flex; gap: 16px; flex-wrap: wrap; margin: 6px 0 10px; color: var(--ink-2); font-size: 13px; }
.key i { display: inline-block; width: 18px; height: 3px; border-radius: 2px; vertical-align: middle; margin-right: 6px; }
.key i.s1 { background: var(--s1); } .key i.s2 { background: var(--s2); } .key i.s3 { background: var(--s3); } .key i.s4 { background: var(--s4); }
table { border-collapse: separate; border-spacing: 2px; font-size: 12px; width: 100%; }
.heat th { font-weight: 500; color: var(--ink-2); text-align: left; padding: 4px 6px; }
.heat td { text-align: center; padding: 7px 4px; border-radius: 4px; font-variant-numeric: tabular-nums;
  background: color-mix(in srgb, var(--seq) calc(var(--t) * 100%), var(--surface)); color: var(--ink); }
.heat td.deep { color: #fff; } .heat tr.current th { color: var(--ink); font-weight: 700; }
.data th, .data td { padding: 4px 6px; text-align: right; border-bottom: 1px solid var(--grid); } .data th { color: var(--ink-2); font-weight: 500; }
details { margin-top: 18px; } summary { cursor: pointer; color: var(--ink-2); }
.wrap { overflow-x: auto; }
</style></head>
<body><main>
<h1>Gravity sweep · ${esc(r.name)}</h1>
<p>The real sector, headless, for ${r.seconds / 60} minutes per run, ${r.seeds.length} seed${r.seeds.length > 1 ? 's' : ''} each. Swept: the mass scale (with G = 1, only their product matters) and the speed sightings coast in at. "Now" marks the game's current laws (mass scale ${r.current}). Hover any point or cell for its value.</p>

<h2>Who can hold where</h2>
<p>For every object a world can hold (all nine kinds, each as it varies between worlds): the share whose pull at that station is stronger than the ship's engines. 0% means every ship can hold everywhere; the last column is a Flow Probe trying to climb out from inside.</p>
<div class="wrap">${heatmap(r)}</div>

<h2>How sightings move</h2>
<div class="legend">${legend}</div>
<div class="charts">
${lineChart(r, 'edgeShare', 'Sightings that reached the edge', '% of all sightings', 100)}
${lineChart(r, 'medianSpeed', 'Typical sighting speed', 'median, units/s')}
${lineChart(r, 'p95Speed', 'Fast sighting speed', '95th percentile, units/s')}
${lineChart(r, 'closePassesPerHour', 'Close passes between sightings', 'per hour')}
</div>

<details><summary>Table view (means across seeds)</summary><div class="wrap">${table(r)}</div></details>
</main></body></html>
`;
}
