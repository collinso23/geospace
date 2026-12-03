/**
 * The universe's numbers (build order step 10c): galaxies sit `gap` apart rim to rim (Part 0: a
 * trip of about 11 minutes for a Mothership of 1,500 with a light partner). A departure reaches
 * another galaxy if it is within `cone` degrees of the line to it, where it gets as far out as that
 * galaxy (a world rule, as the journey is: from 30,000 away its rim spans about 7°). A crossing ride
 * plans to meet the rim `margin` u/s faster than the speed that just leaves there (Part 0: at that
 * speed itself the Mothership bounced and the pair parted), by a rim sounding within `sounded`
 * degrees of its way out. Apart from `universe.ts` so the client's path ahead can read them.
 */
export const UNIVERSE = { gap: 30000, cone: 30, margin: 5, sounded: 10 } as const;
