import { actualSchema, plotActual, stamp, stateSchema, type State } from '@/domain/model';
import { initialState, withBundledCatalog } from '@/data/catalog';
import { siteBasePath } from '@/shared/site-path';

const storeName = 'workspace';
const recordKey = 'current';
const databaseName = 'growtree:' + (siteBasePath || '/');
type Actual = State['logs'][number];
export type SaveWorkspace = (state: State, message: string) => Promise<boolean>;

export type WorkspaceEdit =
  { action: 'save' | 'restore'; state: State } | { action: 'actual'; actual: Actual; readyAt?: string };

export class WorkspaceConflict extends Error {
  constructor(readonly current: State) {
    super('Another tab saved changes. GrowTree loaded that version. Review it before retrying.');
  }
}

function parseWorkspace(value: unknown) {
  return value === undefined ? initialState : withBundledCatalog(stateSchema.parse(value));
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Browser storage is unavailable. Open GrowTree in a browser that allows site data.'));
      return;
    }
    const request = indexedDB.open(databaseName, 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Browser storage is blocked by another GrowTree tab. Close it and reload.'));
    };
    request.onsuccess = () => {
      if (blocked) {
        request.result.close();
        return;
      }
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
  });
}

export function applyWorkspaceEdit(current: State, revision: number, edit: WorkspaceEdit): State {
  if (current.revision !== revision) throw new WorkspaceConflict(current);
  let next: State;
  if (edit.action === 'actual') {
    next = plotActual(current, actualSchema.parse(edit.actual), stamp.optional().parse(edit.readyAt));
  } else {
    next = edit.action === 'restore' ? edit.state : { ...edit.state, logs: current.logs };
  }
  return withBundledCatalog(stateSchema.parse({ ...next, revision: current.revision + 1 }));
}

async function transact(edit?: { revision: number; operation: WorkspaceEdit }): Promise<State> {
  const db = await openDatabase();
  try {
    return await new Promise<State>((resolve, reject) => {
      const transaction = db.transaction(storeName, edit ? 'readwrite' : 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.get(recordKey);
      let result: State;
      let failure: unknown;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () =>
        reject(failure ?? transaction.error ?? new Error('Browser storage transaction was interrupted.'));
      request.onsuccess = () => {
        try {
          const current = parseWorkspace(request.result);
          result = edit ? applyWorkspaceEdit(current, edit.revision, edit.operation) : current;
          if (edit) store.put(result, recordKey);
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
    });
  } finally {
    db.close();
  }
}

export function readWorkspace() {
  return transact();
}

export function saveWorkspace(revision: number, operation: WorkspaceEdit) {
  return transact({ revision, operation });
}
