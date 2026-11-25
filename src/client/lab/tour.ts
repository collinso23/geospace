/**
 * The force lab's guided tour: each stop loads a scenario from lab/scenarios, sets the gravity
 * view, selects the body worth reading, and says in plain words what to watch. Seconds are real
 * seconds at the stop's game speed.
 */
export interface TourStop {
  scenario: string;
  title: string;
  caption: string;
  select?: string;
  field?: boolean;
  paths?: boolean;
  speed?: number;
  distance?: number;
  seconds: number;
}

export const TOUR: TourStop[] = [
  {
    scenario: 'sandbox', title: 'The sandbox', select: 'an-5', field: true, speed: 4, distance: 1700, seconds: 16,
    caption:
      'One of every object, at rest, with the fleet in the middle. The arrows are the pull across a flat slice (longer and redder is stronger). The two chaotic flows on the left are the heavyweights, about 100× the rest, and they begin to fall toward each other. The readout below shows the selected one\'s true mass and pull.',
  },
  {
    scenario: 'two-body-orbit', title: 'An orbit', select: 'an-s', paths: true, speed: 4, distance: 900, seconds: 18,
    caption:
      'A heavy tesseract and a simplex circle their shared centre. One turn takes about 94 s, as Kepler\'s third law says (about 24 s at this 4× speed). The white lines are where each would coast for the next minute.',
  },
  {
    scenario: 'tides', title: 'Tides', select: 'an-m', field: true, paths: true, speed: 2, distance: 900, seconds: 16,
    caption:
      'Four specks fall from rest toward a heavy 24-cell. The pair lined up with it stretches apart, since the nearer one is pulled harder; the pair side by side squeezes together. That is a tide: it needs no rule of its own, only gravity.',
  },
  {
    scenario: 'slingshot', title: 'A slingshot', select: 'an-s', paths: true, speed: 4, distance: 1100, seconds: 18,
    caption:
      'A speck flies past a heavy 24-cell too fast to be caught. Its path whips round the mass and it leaves on a new heading, about 80° turned. Nothing pushed it: gravity alone bent its path.',
  },
  {
    scenario: 'probe-holds', title: 'Holding station', select: 'fp-1', speed: 2, distance: 320, seconds: 16,
    caption:
      'The Flow Probe works a chaotic flow under the sector\'s own laws. Its engines spend about half their thrust holding station against the pull (readout: engines; and the bar on its fleet card). Its reading will come out good.',
  },
  {
    scenario: 'probe-slides', title: 'Pulled off station', select: 'fp-1', speed: 2, distance: 320, seconds: 20,
    caption:
      'The same flow, about three times heavier. At the station the pull beats the probe\'s engines (100%): it slides in while it works, and its reading says "pulled off station by gravity".',
  },
  {
    scenario: 'edge-bounce', title: 'The rim', select: 'an-h', paths: true, speed: 4, distance: 1500, seconds: 34,
    caption:
      'In a vacuum nothing slows a coasting body, but a galaxy has a rim: past its edge a steep hill, the same for every weight, turns back whatever coasts out slower than its escape speed. Two bodies, one 140 times heavier, head out at the same speed: both turn round in about half a second and come back as fast as they left. Nothing is lost. Faster than the escape speed, a body leaves for good (rim-escape).',
  },
  {
    scenario: 'clock-in-a-well', title: 'Clocks in a well (relativity preview)', select: 'an-near', speed: 1, distance: 900, seconds: 12,
    caption:
      'Light slowed to 60 units/s. Deep in the heavy mass\'s well, the near sighting\'s clock starts at about 0.90 (readout: clock rate) and slows further as it falls in, deeper and faster; the far one stays near 0.99. Clocks only: there is no light delay yet.',
  },
  {
    scenario: 'lense-thirring', title: 'Frame-dragging (Spin preview)', select: 'an-s', paths: true, speed: 4, distance: 520, seconds: 20,
    caption:
      'A heavy spinning tesseract drags the space round it. A speck\'s tilted orbit slowly turns about the spin, at the rate general relativity gives (2GJ/c²a³): only a couple of degrees a minute here. Real, and subtle.',
  },
  {
    scenario: 'falls-from-above', title: 'Gravity has no down', select: 'an-l', field: true, speed: 2, distance: 1000, seconds: 22,
    caption:
      'A light 5-cell starts at rest 300 straight above a heavy 24-cell, and falls toward its centre exactly as it would from the side: the arrows round it all point at the heavy one, from above, below and every side. Nothing is solid, so it slides through the middle and swings out as far below, then back, about 90 s a round trip (45 s at this 2× speed).',
  },
];
