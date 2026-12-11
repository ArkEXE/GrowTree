import { expect, it } from 'vitest';
import { initialState, starterCatalog } from '@/data/catalog';
import { collectionProgress, farmProjections, rankFarms } from './portfolio';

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
  expect(collectionProgress(projections, 60_000)).toMatchObject({
    worlds: 500,
    planted: 50_000,
    toPlant: 10_000,
    seedsToAcquire: 10_000,
    retention: 0.3125,
  });
});

it('pools same-item loose seeds and weights recovery by the replant targets of planted plots', () => {
  const itemId = starterCatalog[0].id;
  const plot = { worldId: 'world', itemId, seeds: 0, blocks: 0, notes: '' };
  const projections = farmProjections({
    ...initialState,
    worlds: [{ id: 'world', name: 'World', capacity: 200, tags: '', notes: '' }],
    profiles: [
      { id: 'light', name: 'Light', inputs: { fruit: 1, direct: 0, seed: 1, returnRate: 0, target: 20 } },
      { id: 'heavy', name: 'Heavy', inputs: { fruit: 1, direct: 0, seed: 0.5, returnRate: 0 } },
    ],
    plots: [
      { ...plot, id: 'light', trees: 10, profileId: 'light' },
      { ...plot, id: 'heavy', trees: 90, profileId: 'heavy' },
      { ...plot, id: 'stock', trees: 0, seeds: 15 },
    ],
  });
  expect(collectionProgress(projections, 120)).toEqual({
    worlds: 1,
    planted: 100,
    looseSeeds: 15,
    toPlant: 20,
    seedsToAcquire: 5,
    retention: 0.5,
  });
  expect(collectionProgress(projections, 110).seedsToAcquire).toBe(0);
  expect(collectionProgress(projections).seedsToAcquire).toBeUndefined();
  expect(collectionProgress(projections.slice(2)).retention).toBeUndefined();
  const [light, heavy] = projections;
  expect(collectionProgress([light, { ...heavy, result: undefined }]).retention).toBeUndefined();
  expect(heavy.inputs).toMatchObject({ trees: 90, target: 90, capacity: 190 });
  expect(rankFarms([heavy, { ...light, result: undefined }, light], 'net')).toEqual([
    light,
    heavy,
    { ...light, result: undefined },
  ]);
});
