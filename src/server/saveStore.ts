import type { SaveSlot } from '../shared/protocol';
import type { SaveStore, SnapshotSave } from '../sim/saves';

/**
 * Snapshot saves in IndexedDB (build order step 10c, Part 6): the browser's larger storage, opened by
 * the worker (the stand-in server), so a save's hidden facts never reach the page. One database per
 * origin, as localStorage was: the test server's saves are its own.
 */
export function idbSaveStore(name = 'geometrica'): SaveStore {
  let db: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> =>
    (db ??= new Promise((resolve, reject) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('saves');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    }));
  const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const store = (await open()).transaction('saves', mode).objectStore('saves');
    return new Promise((resolve, reject) => {
      const r = fn(store);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  };
  return {
    get: (slot) => run<SnapshotSave | undefined>('readonly', (s) => s.get(slot)),
    put: async (slot, save) => void (await run('readwrite', (s) => s.put(save, slot))),
    list: async () => {
      const out: Partial<Record<SaveSlot, { tick: number; savedAt: string }>> = {};
      for (const slot of ['browser', 'auto'] as const) {
        const s = await run<SnapshotSave | undefined>('readonly', (st) => st.get(slot));
        if (s) out[slot] = { tick: s.tick, savedAt: s.savedAt ?? '' };
      }
      return out;
    },
  };
}
