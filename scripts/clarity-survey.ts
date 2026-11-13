// How often is a random view clear, and how often does a view mislead? For every object in the
// sector's recipe, samples random views at many moments, advancing one tick at a time as in play, and
// reads each one with the game's own instrument. Run: npx tsx scripts/clarity-survey.ts
//   clear      share of views at or above the bar (the target is about one in three)
//   misled     flows and clouds: share of crowded views whose reading is wrong (a cloud's parts miscounted)
//   close      flows only: share of clear views too close to call (graded weak)
//   good-wrong views that would grade good yet read wrong (must always be 0)
import { SECTOR_01_RECIPE } from '../src/content/recipes';
import { settingOf } from '../src/sim/recipe';
import { createModel } from '../src/sim/anomalies/create';
import { CLEAR, REPEAT_LINE, castShadow, periodicityResidual, readShadow, viewBasis } from '../src/sim/instruments/projection';
import { forkRng } from '../src/sim/rng';
import { TICK_DT } from '../src/shared/version';

const MOMENTS = Number(process.env.MOMENTS ?? 20);
const VIEWS = Number(process.env.VIEWS ?? 30);
const rng = forkRng('clarity-survey', 'views');
const pct = (k: number, n: number) => `${n ? Math.round((k / n) * 100) : 0}%`.padStart(4);

for (const entry of SECTOR_01_RECIPE) {
  const model = createModel({ id: 'x', ...settingOf(entry), pos: [0, 0, 0] });
  let clear = 0, total = 0, crowded = 0, misled = 0, close = 0, goodWrong = 0;
  for (let m = 0; m < MOMENTS; m++) {
    for (let t = 0; t < 37; t++) model.advance(TICK_DT);
    const s = model.structure();
    // What a full watch of this path truly shows: does it return?
    const truth = s.kind === 'continuous' ? periodicityResidual(s.trail, 2 * model.scale) > REPEAT_LINE : undefined;
    for (let v = 0; v < VIEWS; v++) {
      const view = { azimuth: (rng.next() * 2 - 1) * Math.PI, elevation: (rng.next() * 2 - 1) * 1.4, roll: rng.next() * 2 * Math.PI };
      const r = readShadow(model, castShadow(model, viewBasis(model.n, view)), 1, rng);
      total++;
      const isClear = r.clarity >= CLEAR && r.merged.length === 0;
      if (isClear) clear++;
      if (r.reading.kind === 'discrete') continue;
      // A cloud: its parts and their size, against what it is made of.
      const wrong =
        r.reading.kind === 'cloud'
          ? s.kind === 'cloud' && (r.reading.parts !== s.parts || (r.reading.apart && r.reading.partSize !== s.ratio))
          : r.reading.nonRepeating !== truth;
      if (!isClear) {
        crowded++;
        if (wrong) misled++;
      } else if (r.closeCall) close++;
      else if (wrong) goodWrong++;
    }
  }
  const kind = model.structure().kind;
  console.log(
    `${entry.label.padEnd(30)} n=${model.n}  clear ${pct(clear, total)}` +
      (kind === 'continuous' ? `  misled ${pct(misled, crowded)}  close ${pct(close, clear)}  good-wrong ${goodWrong}` : kind === 'cloud' ? `  misled ${pct(misled, crowded)}  good-wrong ${goodWrong}` : ''),
  );
}
