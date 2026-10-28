/** How many ships one control group can hold — the one place to change it. */
export const MAX_GROUP_SIZE = 10;
export const GROUP_COUNT = 9;

const STORAGE_KEY = 'geometrica.groups';

export interface GroupResult {
  ok: boolean;
  message: string;
}

const ships = (n: number) => `${n} ship${n === 1 ? '' : 's'}`;

/**
 * Control groups: numbered sets of ships recalled with one key. Interface state only —
 * groups never enter the simulation, saves, or replays. Kept in the browser per sector
 * so they survive reloads; a new world starts with none.
 */
export class ControlGroups {
  private readonly groups = new Map<number, string[]>();
  private sectorId = '';

  /** Pick up the groups saved for this sector (a reload, or a loaded save). */
  load(sectorId: string): void {
    this.sectorId = sectorId;
    this.groups.clear();
    const saved = readAll()[sectorId] ?? {};
    for (const [n, ids] of Object.entries(saved)) {
      if (Array.isArray(ids)) this.groups.set(Number(n), ids.filter((id): id is string => typeof id === 'string'));
    }
  }

  /** A new world: no groups, and forget the ones saved for this sector. */
  clear(sectorId: string): void {
    this.sectorId = sectorId;
    this.groups.clear();
    this.save();
  }

  /** The group's ships that still exist (all of them when `live` is omitted). */
  members(n: number, live?: ReadonlySet<string>): string[] {
    const ids = this.groups.get(n) ?? [];
    return live ? ids.filter((id) => live.has(id)) : [...ids];
  }

  /** Every group a ship belongs to, in order. */
  groupsOf(unitId: string): number[] {
    const out: number[] = [];
    for (const [n, ids] of this.groups) if (ids.includes(unitId)) out.push(n);
    return out.sort((a, b) => a - b);
  }

  /** Make group `n` exactly these ships. */
  set(n: number, ids: string[]): GroupResult {
    if (ids.length === 0) return { ok: false, message: `Select ships first, then set group ${n}.` };
    if (ids.length > MAX_GROUP_SIZE) return { ok: false, message: `Group ${n} holds up to ${MAX_GROUP_SIZE} ships; ${ids.length} selected.` };
    this.groups.set(n, [...ids]);
    this.save();
    return { ok: true, message: `Group ${n}: ${ships(ids.length)}.` };
  }

  /** Add these ships to group `n`. */
  add(n: number, ids: string[]): GroupResult {
    const current = this.groups.get(n) ?? [];
    const fresh = ids.filter((id) => !current.includes(id));
    if (ids.length === 0) return { ok: false, message: `Select ships first, then add them to group ${n}.` };
    if (fresh.length === 0) return { ok: true, message: `Already in group ${n}.` };
    const total = current.length + fresh.length;
    if (total > MAX_GROUP_SIZE) return { ok: false, message: `Group ${n} holds up to ${MAX_GROUP_SIZE} ships; adding these would make ${total}.` };
    this.groups.set(n, [...current, ...fresh]);
    this.save();
    return { ok: true, message: `Added ${ships(fresh.length)} to group ${n} (${total} now).` };
  }

  /** Take these ships out of group `n`. */
  remove(n: number, ids: string[]): GroupResult {
    if (ids.length === 0) return { ok: false, message: `Select ships first, then remove them from group ${n}.` };
    const current = this.groups.get(n) ?? [];
    const left = current.filter((id) => !ids.includes(id));
    const removed = current.length - left.length;
    if (removed === 0) return { ok: true, message: `None of the selection is in group ${n}.` };
    if (left.length > 0) this.groups.set(n, left);
    else this.groups.delete(n);
    this.save();
    return { ok: true, message: left.length > 0 ? `Removed ${ships(removed)} from group ${n} (${left.length} left).` : `Removed ${ships(removed)}; group ${n} is empty.` };
  }

  private save(): void {
    if (!this.sectorId) return;
    const all = readAll();
    all[this.sectorId] = Object.fromEntries(this.groups);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    } catch {
      /* best-effort: groups still work for this session */
    }
  }
}

function readAll(): Record<string, Record<string, unknown>> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, Record<string, unknown>>;
  } catch {
    return {};
  }
}
