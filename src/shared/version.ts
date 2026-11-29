/** Bump whenever a simulation rule changes in a way that alters outcomes. Saves and discoveries record it. */
export const RULES_VERSION = 45;
export const PROTOCOL_VERSION = 1;

/** The authoritative simulation advances in fixed ticks. */
export const TICK_HZ = 10;
export const TICK_DT = 1 / TICK_HZ;
