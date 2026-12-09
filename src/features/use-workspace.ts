'use client';

import { useEffect, useRef, useState } from 'react';
import { initialState } from '@/data/catalog';
import type { State } from '@/domain/model';
import { readWorkspace, saveWorkspace, WorkspaceConflict, type WorkspaceEdit } from '@/storage/browser-store';

type Actual = State['logs'][number];

export function useWorkspace() {
  const [state, setState] = useState(initialState);
  const [storage, setStorage] = useState<{ status: 'loading' | 'ready' | 'error'; message?: string }>({
    status: 'loading',
  });
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const pending = useRef(false);
  useEffect(() => {
    let cancelled = false;
    void readWorkspace().then(
      (saved) => {
        if (cancelled) return;
        setState(saved);
        setStorage({ status: 'ready' });
      },
      (error) => {
        if (cancelled) return;
        setStorage({
          status: 'error',
          message: error instanceof Error ? error.message : 'Browser storage could not be opened.',
        });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  async function update(operation: WorkspaceEdit, success: string) {
    if (storage.status !== 'ready') {
      setMessage({ text: 'GrowTree needs browser storage to save changes.', error: true });
      return false;
    }
    if (pending.current) return false;
    pending.current = true;
    try {
      const next = await saveWorkspace(state.revision, operation);
      setState(next);
      setMessage({ text: success });
      return true;
    } catch (error) {
      if (error instanceof WorkspaceConflict) setState(error.current);
      setMessage({
        text: error instanceof Error ? error.message : 'Unable to save workspace in this browser.',
        error: true,
      });
      return false;
    } finally {
      pending.current = false;
    }
  }
  const save = (next: State, success: string) => update({ action: 'save', state: next }, success);
  const actual = (entry: Actual, readyAt?: string) =>
    update({ action: 'actual', actual: entry, readyAt }, 'Cycle logged and inventory updated.');
  return { state, storage, message, setMessage, update, save, actual };
}
