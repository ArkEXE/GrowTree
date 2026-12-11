import { expect, it } from 'vitest';
import { initialState, starterCatalog } from '@/data/catalog';
import { farmProjections } from './portfolio';

it('calculates 500 farm projections deterministically', () => {
  const itemId = starterCatalog[0].id;
  const state = {
    ...initialState,
    worlds: Array.from({ length: 500 }, (_, i) => ({
      id: String(i),
      name: 'World ' + i,
      capacity: 100,
      tags: '',
      notes: '',
    })),
    profiles: [
      { id: 'profile', name: 'Synthetic', inputs: { fruit: 1, direct: 0, seed: 0.25, returnRate: 0.2 } },
    ],
  };
  state.plots = state.worlds.map((w) => ({
    id: w.id,
    worldId: w.id,
    itemId,
    trees: 100,
    seeds: 0,
    blocks: 0,
    notes: '',
    profileId: 'profile',
  }));
  const projections = farmProjections(state);
  expect(projections).toEqual(farmProjections(state));
  expect(projections.at(-1)?.result?.total).toBe(125);
});
