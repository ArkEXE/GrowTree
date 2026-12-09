import { expect, it } from 'vitest';
import { initialState, starterCatalog, withBundledCatalog } from '@/data/catalog';
import { project } from './cycle';
import { plotCycleDefaults, resolveCycleDraft } from './cycle-defaults';

const bathtub = starterCatalog.find((item) => item.name === 'Bathtub')!;
const pepper = starterCatalog.find((item) => item.name === 'Pepper Tree')!;

it('projects the Asteroid loadout with no allocation, calibration or timing inputs', () => {
  const item = starterCatalog.find((entry) => entry.name === 'Asteroid')!;
  const draft = {
    trees: 2500,
    harvester: 'sorrows',
    tool: 'rayman',
    food: 'song',
    ances: 6,
    fuel: true,
    dcs: true,
    bbh: true,
    wws: true,
    guild: true,
    farmer: 10,
    builder: 10,
  } as const;
  const result = project(resolveCycleDraft(draft, { item, community: true }).input);
  expect(result).toMatchObject({
    partial: true,
    harvested: 6875,
    initial: 6875,
    total: 7500,
    breakSeeds: 1875,
    fuelUsed: 250,
    active: undefined,
    food: undefined,
    profit: undefined,
  });
  expect(result.net).toBeCloseTo(-473.48);
  expect(result.retention).toBeCloseTo(0.8106);
  expect(project(resolveCycleDraft(draft, { item }).input).total).toBeUndefined();
});

it('keeps the selected item page and mechanics separate from recipe harvest evidence', () => {
  const asteroid = starterCatalog.find((item) => item.name === 'Asteroid')!;
  const seagull = starterCatalog.find((item) => item.name === 'Seagull')!;
  expect(asteroid).toMatchObject({
    itemPage: 'https://growtopiawiki.com/w/Asteroid',
    fruitSource: 'https://growtopiawiki.com/w/Seagull',
  });
  expect(seagull.itemPage).toBe('https://growtopiawiki.com/w/Seagull');
  expect(resolveCycleDraft({ trees: 2400 }, { item: asteroid }).input).toMatchObject({
    rarity: 54,
    hits: 4,
    growSeconds: 159084,
  });
  expect(resolveCycleDraft({ trees: 2400 }, { item: seagull }).input).toMatchObject({
    rarity: 44,
    hits: 3,
  });
});

it('fills growth, hardness and different harvest tiers from the selected item', () => {
  const first = resolveCycleDraft({ trees: 100, tool: 'pickaxe' }, { item: bathtub, community: true });
  const second = resolveCycleDraft({ trees: 100 }, { item: pepper, community: true });
  expect(first).toMatchObject({
    maxFruit: 4,
    tier: 'Unfarmable',
    input: {
      capacity: 100,
      target: 100,
      rarity: 13,
      growSeconds: 2587,
      hits: 12,
      fruit: 2.5,
      seed: 0.25,
    },
  });
  expect(second).toMatchObject({
    maxFruit: 8,
    tier: 'Farmable tier',
    input: {
      capacity: 100,
      target: 100,
      rarity: 47,
      growSeconds: 105233,
      hits: 4,
      fruit: 3.75,
    },
  });
  expect(project(first.input).harvested).toBe(250);
  expect(project(second.input).harvested).toBe(375);
  expect(first.estimatedFields).toContain('break seed chance');
});

it('keeps unknown and conflicting mechanics separate from zero and prefers explicit overrides', () => {
  const strict = resolveCycleDraft({ trees: 100 }, { item: bathtub, community: false });
  expect(strict.input.fruit).toBeUndefined();
  expect(strict.input).toMatchObject({ growSeconds: 2587, hits: 15 });
  expect(project({ ...strict.input, fruit: 2 }).harvested).toBe(200);
  expect(project({ ...strict.input, fruit: 2 }).direct).toBeUndefined();
  const overridden = resolveCycleDraft(
    { trees: 100, fruit: 3, seedAsk: 0 },
    { item: bathtub, quotes: { seedAsk: 1 }, community: true },
  );
  expect(overridden.input).toMatchObject({ fruit: 3, seedAsk: 0 });
  expect(overridden.estimatedFields).not.toContain('mean fruit');
  const conflicted = starterCatalog.find((item) => item.name === 'Pencil')!;
  expect(resolveCycleDraft({ trees: 100 }, { item: conflicted, community: true })).toMatchObject({
    tier: 'Conflicting farmability sources',
  });
});

it('estimates gems for each stage and counts re-breaks but excludes blocks set aside', () => {
  const { input } = resolveCycleDraft({ trees: 10, sell: 5, keep: 4 }, { item: bathtub, community: true });
  const result = project(input);
  const rate = 13 / 13.5;
  expect(result.harvestGems).toBeCloseTo(10 * rate);
  expect(result.breakGems).toBeCloseTo((16 / (1 - 1 / 12)) * rate);
  expect(result.gems).toBeCloseTo((10 + 16 / (1 - 1 / 12)) * rate);
  const partial = project({ ...input, breakGems: undefined });
  expect(partial.harvestGems).toBeCloseTo(10 * rate);
  expect(partial.gems).toBeUndefined();
});

it('uses plot capacity once per world, remaining room, and existing loose blocks', () => {
  const state = {
    ...initialState,
    worlds: [{ id: 'w', name: 'Farm', capacity: 200, notes: '', tags: '' }],
    plots: [
      { id: 'a', worldId: 'w', itemId: bathtub.id, trees: 45, seeds: 0, blocks: 2, notes: '' },
      { id: 'b', worldId: 'w', itemId: bathtub.id, trees: 55, seeds: 0, blocks: 3, notes: '' },
      { id: 'c', worldId: 'w', itemId: pepper.id, trees: 30, seeds: 0, blocks: 9, notes: '' },
    ],
  };
  const plots = plotCycleDefaults(state, ['a', 'b', 'c'])!;
  expect(plots).toMatchObject({ ids: ['a', 'b'], trees: 100, capacity: 170, loose: 5 });
  expect(resolveCycleDraft({ trees: plots.trees }, { plots }).input).toMatchObject({
    trees: 100,
    target: 100,
    capacity: 170,
    loose: 5,
  });
});

it('updates a previous catalog without overwriting saved calibration', () => {
  const legacy = { ...bathtub, hits: 22 };
  delete legacy.maxFruit;
  delete legacy.itemPage;
  const refreshed = withBundledCatalog({ ...initialState, catalogVersion: 'old', items: [legacy] });
  expect(refreshed.items.find((item) => item.id === legacy.id)).toMatchObject({
    hits: 22,
    maxFruit: 4,
    itemPage: 'https://growtopiawiki.com/w/Bathtub',
  });
});
