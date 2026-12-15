import { numberWord } from '../client/plates/verse';
import { upperFirst } from '../shared/words';
import { KIND_NAME } from '../sim/kinds';

// The companion's script. Lines may only use data the player has earned (observations,
// discoveries, events) — the same citation gate the future LLM director will honor.

export const COMPANION_NAME = 'Lens';

export const LINES = {
  // The fleet counted from the player's own view, so the line holds in any world.
  intro: (hulls: number) => [
    `${upperFirst(numberWord(hulls))} ${hulls === 1 ? 'hull' : 'hulls'} and one sector. Nothing out here is decoration, and little of it lasts: if something looks strange, measure it before you name it.`,
    '{Mouse:orbit} or {key:turnLeft} and {key:turnRight} turn the view; {key:rise} and {key:sink} lift and lower it. The wheel takes you from a single hull out to the sector map. {key:topDown} looks down on it, {key:sideOn} looks across it; press either again to come back.',
    'Space here has height. To move: select ships, press {key:moveMode}, aim on the disc, and roll the wheel to rise or sink. {Mouse:select} to commit. {Mouse:order} is a quick move at the same height; hold {pmod:movePreview} to see where you would go, drag with the {button:heightMove} to choose the height, and click it to send them.',
  ],
  // Whichever ship heard it: the Witness Frame, or a listening buoy (build order step 11c, Part 4).
  firstSignal: (who: string) =>
    `${who} feels a distortion it cannot resolve. The dashed ray is a bearing, not a position — fly along it until something resolves.`,
  detected: (designation: string) =>
    `${designation} resolved. Perception proposes; it does not decide. Three kinds of evidence settle what a thing is: how many directions it spans, the shape of its shadow, and how it moves.`,
  detectedTip:
    'Select the contact to open its evidence panel — or select ships and {mouse:order} it. Each ship deploys its own instrument; the scouts always work as a pair.',
  spatial: (k: number) =>
    k > 3
      ? `The Analyzer finds variance in ${numberWord(k)} independent directions. Our space has three. Everything you will see of this is a shadow.`
      : `The Analyzer finds variance in ${numberWord(k)} directions. Nothing beyond our three — yet.`,
  projectionDiscrete: (v: number, e: number, regular: boolean, stacked: boolean) =>
    stacked
      ? `The scouts counted ${v} points — but some of them sat on top of each other from that angle. A shadow can hide parts of a thing. A new survey looks from other views.`
      : `The scouts caught a clean shadow: ${v} points and ${e} edges${regular ? ', all of one length' : ''}. From another view the shadow changes. The counts will not.`,
  surveyMissed:
    'The scouts found no clear view this time, so they kept the clearest they saw, and the reading says why it is weak. The shape keeps turning: a deep survey tries more views, and a second one starts from the best view so far.',
  projectionCloud: (parts: number, apart: boolean, fill: number | null) =>
    apart
      ? `Not corners, not a path: a cloud of points in ${numberWord(parts)} parts, standing apart, each a smaller copy of the whole. Copies of copies, all the way down. Counted and measured, they say it fills ${fill?.toFixed(2)} dimensions — between the whole numbers.`
      : 'A cloud of points, and its parts run together from this angle. Parts that meet can’t be counted. Another view may stand them apart.',
  projectionContinuous: (nonRepeating: boolean) =>
    nonRepeating
      ? 'Not a solid — a path. In this shadow, no stretch of it came back to repeat itself.'
      : 'Not a solid — a path, and in this shadow it came back around on itself. A shadow can fold strands together; a clear view says whether it truly closes.',
  probeChaotic: (lambda: number) =>
    `Two copies of this, started a hair apart, separate at λ ≈ ${lambda.toFixed(2)}. Bounded, but never the same twice.`,
  probeNeutral: (rigidity: number) =>
    `Nothing diverges, and the distances between its parts held to within ${rigidity}. It moves without changing.`,
  probeAmbiguous: 'The probe could not separate drift from noise. Bring it closer and try again.',
  probeSwing: (swing: number) =>
    `Its motion surges and ebbs: the energy of its moving swung ×${swing.toFixed(1)} while the probe watched. What it weighs holds steady all the same, for weight follows how a thing moves over the long run, not moment to moment.`,
  progress: (designation: string, n: number, missing: string[]) =>
    `${designation}: ${numberWord(n)} of three kinds of evidence. Still missing: ${missing.join(', ')}.`,
  classified: (designation: string, title: string) => `Proof decides. ${designation} is a ${title}.`,
  provisional: (designation: string, plain: string, why?: string) =>
    `${designation} looks like ${plain}. Perception proposes — this is not proof yet.` + (why ? ` What could mislead: ${why}.` : ''),
  revised: (designation: string, earlier: string) =>
    `The better evidence overturned the first reading: ${designation} only looked like ${earlier}. That is what provisional means.`,
  reveal: (label: string) =>
    `Its identity: ${label}. The plate is in the logbook ({key:logbook}) — drawn from your measurements, not from a picture.`,
  inconsistent: 'These readings contradict each other: they cannot all be true of one thing. Measure again before deciding anything.',
  firstOfKind: (title: string) => `${title}: the first of its kind confirmed in this sector. Nothing any reading can tell apart from it was found before.`,
  allClassified:
    'Every contact you have found is classified. That loop is the whole game in miniature: perceive, measure, let the rules decide.',
  linked:
    'Linked. The logbook now pools what these sightings have shown you; a confirmed verdict still has to be earned on one of them.',
  contradicted: 'Those readings cannot both be true of one thing. One of your links is wrong — unlinking costs nothing.',
  autoLinked:
    'Two confirmations of one thing. A confirmed reading cannot be wrong, so the logbook files those sightings as one entry by itself. Links are for your guesses before that.',
  autoSplit: 'A confirmation settled one of your guesses: those sightings were never one thing, so the logbook pulled them apart.',
  fieldNote: (title: string) => `A new note in your field guide: “${title}”. {key:logbook} opens it.`,
  familiar:
    'Not everything out here is new. If a contact behaves like one you have met, link it in the logbook ({key:logbook}): their readings will pool.',
  resumed: (tick: number) => `World restored at tick ${tick}. The instruments remember what they measured.`,
  fed: (designation: string) =>
    `${designation}'s clock has slowed: something circles it. A sighting that holds others in orbit drains more slowly, and with enough of them its clock runs back up. What circles it may be something we haven't found.`,
  firstClock:
    `Contacts out here don’t last. The ring round each one is the time it has left, emptying as it goes. Ships at work on it slow the clock; the ${KIND_NAME.anchor} holds one steady for a while.`,
  fading: (designation: string) => `${designation} is fading: its ring is nearly empty.`,
  faded: (designation: string) => `${designation} has faded. What you learned there stays in the logbook.`,
  firstPull:
    "A ship's engines are working hard against a pull: the bar under its card. Everything with mass pulls here, sightings most of all, and nothing slows for free. A ship pulled harder than its engines can give slides off its station, and its readings say so.",
  tractor:
    `The ${KIND_NAME.anchor} holds a sighting in place the only way gravity allows: it hovers on the side the sighting should go and lets its own mass pull. Once the sighting is at rest it circles far out, because a pull that keeps turning mostly cancels. It can only pull, so it keeps a sighting slow, not perfectly still.`,
  beam:
    `The ${KIND_NAME.tender} is beaming power. Your ships' drives push harder with it (hover a strain bar to see by how much), and they draw only what they need beyond their own engines.`,
  weighed: (designation: string, orbit: boolean, pushes = false) =>
    `${designation} has been weighed${orbit ? ' by one orbit, as astronomers weigh a planet by its moon' : pushes ? ` by its fall alone, and it weighs below zero: it pushed the ${KIND_NAME.gravimeter} away, and nothing orbits a push` : ' by its fall alone: too light, or too crowded, for an orbit'}.` +
    ' Weighing isn\'t needed to classify; it tells you what it would do to your ships.',
  changed: (designation: string) =>
    `${designation} changed while we watched. Whatever the change touched that we measured before is kept, marked as from before the change, and the rules no longer lean on it. Measure it again to know it as it is now.`,
  slowClock: (ship: string, slow: number) =>
    `${ship}'s clock runs ${slow}% slow here. Deep in a heavy pull, or moving fast, time itself passes slower, so its work takes that much longer. Its status says so while it works.`,
  firstUnexplained: (ship: string) =>
    `${ship} found a pull nothing you know accounts for: the amber arrow where it drifted. Whatever gives it lies along that line, ahead if it pulls, behind if it pushes. Sense from another side, and where the lines cross is where it is.`,
  firstFix:
    'Two soundings cross. The sphere on the map is where they put it, as big as the error, and the logbook\'s Unseen tab says how sure. Another sounding from a third side would confirm it.',
  nullspaceFound:
    'Confirmed: something pushes from where nothing can be seen. Either a body in Nullspace, the layer beside ours, which no instrument reaches, or, rarely, a sighting of negative weight nobody has found. Send a ship there: if nothing turns up, it is in Nullspace.',
  belowZero:
    `Below zero: it pushes everything away, while everything still pulls on it, so it falls toward whatever it pushes. Most ships are too light to draw it. The ${KIND_NAME.anchor} is built heavy: left idle beside a heavy one, it is chased off, the two speeding up together. Holding its place, the ${KIND_NAME.anchor} keeps it still.`,
  fastClock: (ship: string, fast: number) =>
    `${ship}'s clock runs ${fast}% fast here, so its work ends that much sooner. A clock runs slow deep in a pull and fast where something pushes it away: something here pushes rather than pulls. Its status says so while it works.`,
  edge: (designation: string) =>
    `${designation} turned back sharply, far out, as if something beyond pulled it in. In a vacuum nothing slows a moving thing on its own: something out there does.`,
  left: (designation: string) => `${designation} has left the galaxy: it coasted out too fast for whatever turns things back out there. It won't come back. What you learned stays in the logbook.`,
  cantHold:
    "One of our ships can't go on: something drags it harder than its engines can push. Out far, something holds everything in; nothing we fly can climb it. Deep in a heavy pull, or beside a push, a ship can be overpowered too.",
};

export const MISSING_LABELS = {
  spatial_analyzer: `dimension (${KIND_NAME.witness_frame} scan)`,
  projection: 'shadow (parallax pair)',
  dynamics_probe: `dynamics (${KIND_NAME.flow_probe})`,
} as const;
