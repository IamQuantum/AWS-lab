import { activate, type createLabStore } from "./labStore";
import { SANDBOX, findLab, isLabRecord, type LabRecord } from "./records";

// Progress lives in the browser's IndexedDB, under "guest:" until people can sign in (spec 4.8).
// shortcut: two tabs share one record and the last write wins; upgrade if people play in several tabs
const PREFIX = "guest:";
const GIVE_UP_MS = 2000;
type Store = ReturnType<typeof createLabStore>;

const done = <T,>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function inStore<T>(mode: IDBTransactionMode, use: (records: IDBObjectStore) => Promise<T>): Promise<T> {
  const opening = indexedDB.open("aws-lab", 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore("records");
  const db = await done(opening);
  try {
    return await use(db.transaction("records", mode).objectStore("records"));
  } finally {
    db.close();
  }
}

// Usable means the app can actually show it: damage deep inside a record surfaces here, not as a broken screen.
function isUsable(id: string, value: unknown): value is LabRecord {
  if ((id !== SANDBOX && !findLab(id)) || !isLabRecord(value)) return false;
  try {
    activate(id, value);
    return true;
  } catch {
    return false;
  }
}

// Never fails and never hangs. null means storage was blocked, broken or silent, so there may be work we could not see.
export async function loadRecords(): Promise<Record<string, LabRecord> | null> {
  const read = inStore("readonly", (records) => Promise.all([done(records.getAllKeys()), done(records.getAll())]))
    .then(([keys, values]) => {
      const out: Record<string, LabRecord> = {};
      keys.forEach((key, i) => {
        const id = String(key).startsWith(PREFIX) ? String(key).slice(PREFIX.length) : "";
        const value: unknown = values[i];
        if (isUsable(id, value)) out[id] = value;
      });
      return out;
    })
    .catch(() => null);
  return Promise.race([read, new Promise<null>((resolve) => setTimeout(() => resolve(null), GIVE_UP_MS))]);
}

// Did it save? If not, the lab plays on and simply is not remembered.
export async function saveRecord(id: string, record: LabRecord): Promise<boolean> {
  try {
    await inStore("readwrite", (records) => done(records.put(record, PREFIX + id)));
    return true;
  } catch {
    return false;
  }
}

// Puts what was loaded into the app and keeps it saved from here on. After a failed load nothing is saved this visit:
// a save would overwrite the work that could not be read.
export function startSaving(store: Store, loaded: Record<string, LabRecord> | null): void {
  if (!loaded) return store.setState({ saveProblem: true });
  const { [SANDBOX]: sandbox, ...records } = loaded;
  store.setState({ ...(sandbox && activate(SANDBOX, sandbox)), records });
  keepSaved(store);
}

// Saves the active lab when its work changes. Not for the clock alone (a write every second), nor for opening a lab:
// nothing has changed yet, and another tab may have newer work.
export function keepSaved(store: Store): () => void {
  return store.subscribe((now, before) => {
    if (now.activeId !== before.activeId) return;
    if (now.state.resources === before.state.resources && now.hints === before.hints && now.completed === before.completed) return;
    void saveRecord(now.activeId, { state: now.state, hints: now.hints, completed: now.completed })
      .then((ok) => store.setState({ saveProblem: !ok }));
  });
}
