import { describe, expect, it } from 'vitest';
import { initialState, starterCatalog } from '@/data/catalog';
import { plotActual, stateSchema } from './model';
import { parsePrice, quoteIndex, valuePortfolio } from './prices';

describe('market valuation and workspace accounting', () => {
  it('normalizes lock units and rejects ambiguous quotes', () => {
    expect(['200/WL', '3/2 WL', '5 WL each', '1 DL', '1 BGL', '0 WL'].map(parsePrice)).toEqual([
      0.005,
      2 / 3,
      5,
      100,
      10000,
      0,
    ]);
    expect(['200/3', '2-3 WL', '0/WL', '200', '1/2/3 WL'].map(parsePrice)).toEqual(Array(5).fill(undefined));
  });
  it('retains stale prices, separates sides and avoids counting projected inventory', () => {
    const itemId = starterCatalog[0].id;
    const state = stateSchema.parse({
      ...initialState,
      worlds: [{ id: 'w', name: 'Field', notes: '', tags: '', capacity: 100 }],
      plots: [{ id: 'p', itemId, worldId: 'w', trees: 10, seeds: 2, blocks: 3, notes: '' }],
      quotes: [
        {
          id: 'a',
          itemId,
          kind: 'seed',
          side: 'bid',
          wl: 2,
          source: 'manual',
          at: '2025-01-01T00:00:00.000Z',
        },
      ],
    });
    expect(quoteIndex(state.quotes)(itemId, 'seed', 'bid')?.stale).toBe(true);
    expect(valuePortfolio(state)).toMatchObject({
      liquid: 24,
      liquidUnits: 12,
      replacement: undefined,
      units: 15,
    });
    const log = {
      id: 'l',
      plotId: 'p',
      itemId,
      worldName: 'Field',
      at: '2025-01-01T00:00:00.000Z',
      harvestBlocks: 5,
      harvestSeeds: 1,
      totalBreaks: 3,
      breakSeeds: 2,
      recoveredBlocks: 0,
      replanted: 4,
      fuel: 0,
      food: 0,
      snapshot: '{}',
    };
    const next = plotActual(state, log);
    expect(next.plots[0]).toMatchObject({ trees: 4, seeds: 1, blocks: 5 });
    expect(next.logs).toEqual([log]);
    expect(() => plotActual(state, { ...log, replanted: 20 })).toThrow();
    expect(() =>
      stateSchema.parse({
        ...state,
        worlds: [...state.worlds, { ...state.worlds[0], id: 'n', name: 'FIELD' }],
      }),
    ).toThrow();
  });
});
