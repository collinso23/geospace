// How often is a random view "clear"? Samples views of every catalogue object at many
// moments and reports the clarity distribution. Run: npx tsx scripts/clarity-survey.ts
import { CATALOG_P2 } from '../src/content/catalog';
import { createModel } from '../src/sim/anomalies/create';
import { castShadow, shadowClarity, viewBasis } from '../src/sim/instruments/projection';
import { forkRng } from '../src/sim/rng';

const rng = forkRng('clarity-survey', 'views');
for (const entry of CATALOG_P2) {
  const model = createModel({ id: 'x', designation: 'x', name: 'x', generator: entry.generator, params: entry.params, position: [0, 0, 0], radius: entry.radius } as never);
  model.advance(60);
  const values: number[] = [];
  for (let moment = 0; moment < 20; moment++) {
    model.advance(3.7);
    const s = model.structure();
    for (let v = 0; v < 25; v++) {
      const view = { azimuth: (rng.next() * 2 - 1) * Math.PI, elevation: (rng.next() * 2 - 1) * 1.4, roll: 0 };
      const shadow = castShadow(model, viewBasis(model.n, view));
      values.push(shadowClarity(shadow, s.kind === 'continuous' ? s.trail : undefined, model.scale).clarity);
    }
  }
  values.sort((a, b) => a - b);
  const share = (x: number) => `${Math.round((values.filter((c) => c >= x).length / values.length) * 100)}%`;
  const label = `${entry.generator}${entry.params.N ? ` N=${entry.params.N}` : ''}${entry.params.faint ? ' faint' : ''}`;
  console.log(
    `${label.padEnd(22)} n=${model.n}  ≥100%: ${share(1).padStart(4)}  ≥80%: ${share(0.8).padStart(4)}  ≥50%: ${share(0.5).padStart(4)}  median ${values[Math.floor(values.length / 2)].toFixed(2)}  worst ${values[0].toFixed(2)}`,
  );
}
