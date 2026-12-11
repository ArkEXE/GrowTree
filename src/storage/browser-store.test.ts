import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { realizedCycleNet, type State } from '@/domain/model';
import { initialState } from '@/data/catalog';
import { readWorkspace, saveWorkspace, WorkspaceConflict } from '@/storage/browser-store';

const itemId = initialState.items[0].id;
function farm(state: State, name = 'EXAMPLE'): State {
  return {
    ...state,
    worlds: [{ id: 'world', name, capacity: 100, notes: '', tags: '' }],
    plots: [{ id: 'plot', worldId: 'world', itemId, trees: 10, seeds: 4, blocks: 2, notes: '' }],
  };
}

describe('browser workspace', () => {
  beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()));
  afterEach(() => vi.unstubAllGlobals());

  it('saves and reloads with a fresh database connection', async () => {
    const fresh = await readWorkspace();
    expect(fresh.items.length).toBeGreaterThan(1000);
    const next = await saveWorkspace(fresh.revision, { action: 'save', state: farm(fresh) });
    expect(next.revision).toBe(1);
    expect(await readWorkspace()).toEqual(next);
  });

  it('serializes concurrent saves and returns the winning revision to the other tab', async () => {
    const fresh = await readWorkspace();
    const results = await Promise.allSettled([
      saveWorkspace(fresh.revision, { action: 'save', state: farm(fresh, 'FIRST') }),
      saveWorkspace(fresh.revision, { action: 'save', state: farm(fresh, 'SECOND') }),
    ]);
    const saved = results.find((result) => result.status === 'fulfilled');
    const stale = results.find((result) => result.status === 'rejected');
    expect(stale?.reason).toBeInstanceOf(WorkspaceConflict);
    expect(stale?.reason.current).toEqual(saved?.value);
    expect(await readWorkspace()).toEqual(saved?.value);
  });

  it('restores an old backup and merges the bundled catalog', async () => {
    const fresh = await readWorkspace();
    const legacyItem = { ...fresh.items[0], recipe: undefined, recipeSource: undefined };
    const state = farm({ ...fresh, catalogVersion: undefined, items: [legacyItem], revision: 17 });
    const restored = await saveWorkspace(fresh.revision, { action: 'restore', state });
    expect(restored.revision).toBe(1);
    expect(restored.plots).toEqual(state.plots);
    expect(restored.items.length).toBe(fresh.items.length);
    expect(await readWorkspace()).toEqual(restored);
  });

  it('logs a cycle atomically and preserves it across ordinary saves', async () => {
    const saved = await saveWorkspace(0, { action: 'save', state: farm(initialState) });
    const actual = {
      id: 'cycle',
      at: '2026-12-09T00:00:00Z',
      plotId: 'plot',
      itemId,
      worldName: 'EXAMPLE',
      harvestBlocks: 12,
      harvestSeeds: 4,
      totalBreaks: 8,
      breakSeeds: 3,
      recoveredBlocks: 1,
      replanted: 8,
      fuel: 0,
      food: 0,
      snapshot: '{}',
    };
    const logged = await saveWorkspace(saved.revision, { action: 'actual', actual });
    expect(logged.plots[0]).toMatchObject({ trees: 8, seeds: 3, blocks: 7 });
    expect(logged.logs).toEqual([actual]);
    const preserved = await saveWorkspace(logged.revision, {
      action: 'save',
      state: { ...logged, logs: [] },
    });
    expect(preserved.logs).toEqual([actual]);
    await expect(
      saveWorkspace(preserved.revision, {
        action: 'actual',
        actual: { ...actual, id: 'bad', replanted: 100 },
      }),
    ).rejects.toThrow();
    expect(await readWorkspace()).toEqual(preserved);
    const adjusted = await saveWorkspace(preserved.revision, {
      action: 'actual',
      actual: {
        ...actual,
        id: 'adjusted',
        replanted: 12,
        seedAdjustment: 2,
        blockAdjustment: -10,
        actualRevenueWl: 0,
        actualExpenseWl: 2.5,
      },
    });
    expect(adjusted.plots[0]).toMatchObject({ trees: 12, seeds: 0, blocks: 2 });
    expect(adjusted.logs[0]).toEqual(actual);
    expect(adjusted.logs[1]).toMatchObject({ seedAdjustment: 2, blockAdjustment: -10 });
    expect(realizedCycleNet(adjusted.logs[0])).toBeUndefined();
    expect(realizedCycleNet(adjusted.logs[1])).toBe(-2.5);
    expect(realizedCycleNet({ actualRevenueWl: 0, actualExpenseWl: 0 })).toBe(0);
    await expect(
      saveWorkspace(adjusted.revision, {
        action: 'actual',
        actual: { ...actual, id: 'overdrawn', blockAdjustment: -10 },
      }),
    ).rejects.toThrow('loose inventory negative');
    expect(await readWorkspace()).toEqual(adjusted);
  });

  it('reports when browser storage is unavailable', async () => {
    vi.stubGlobal('indexedDB', undefined);
    await expect(readWorkspace()).rejects.toThrow('Browser storage is unavailable');
  });
});
