import { expect, it } from 'vitest';
import { initialState, starterCatalog, withBundledCatalog } from '@/data/catalog';
import { project } from './index';
import {
  communityDirectSeedChance,
  plotCycleDefaults,
  resolveCycleDraft,
  schedulePlantedPlots,
} from './defaults';

const bathtub = starterCatalog.find((item) => item.name === 'Bathtub')!;
const pepper = starterCatalog.find((item) => item.name === 'Pepper Tree')!;

it('schedules planted plots individually and leaves unknown growth unscheduled', () => {
  const plantedAt = '2026-12-12T04:00:00.000Z';
  const known = { id: 'known', name: 'Known', rsp: false, rarity: 10, growSeconds: 3600 };
  const estimated = { id: 'estimated', name: 'Estimated', rsp: false, rarity: 10 };
  const unknown = { id: 'unknown', name: 'Unknown', rsp: false, rarity: 100 };
  const items = new Map([known, estimated, unknown].map((item) => [item.id, item]));
  const plot = { worldId: 'world', itemId: known.id, trees: 20, seeds: 0, blocks: 0, notes: '' };
  const schedules = schedulePlantedPlots(
    [
      { ...plot, id: 'known' },
      { ...plot, id: 'estimated', itemId: estimated.id },
      { ...plot, id: 'unknown', itemId: unknown.id, readyAt: plantedAt },
      { ...plot, id: 'empty', trees: 0 },
    ],
    items,
    plantedAt,
  );
  expect([...schedules]).toEqual([
    ['known', { plantedAt, readyAt: '2026-12-12T05:00:00.000Z' }],
    ['estimated', { plantedAt, readyAt: '2026-12-12T04:21:40.000Z' }],
    ['unknown', { plantedAt, readyAt: undefined }],
  ]);
});

it('projects items repaired by the rarity and block catalog joins', () => {
  const item = starterCatalog.find((entry) => entry.name === 'Transmatter Field')!;
  const current = resolveCycleDraft(
    { trees: 2600, harvester: 'sorrows', fuel: true, dcs: true, tool: 'pickaxe' },
    { item, community: true },
  ).input;
  expect(current).toMatchObject({ rarity: 55, hits: 5, growSeconds: 168025, seed: 0.25 });
  expect(project(current)).toMatchObject({ fuelUsed: 260, harvested: 7202 });
  expect(project(current).retention).toBeGreaterThan(0);

  for (const [name, rarity, hits] of [
    ['Achievement Block', 68, 10],
    ['Art Wall', 66, 10],
    ['Audio Rack', 87, 5],
  ] as const) {
    const other = starterCatalog.find((entry) => entry.name === name)!;
    const resolved = resolveCycleDraft({ trees: 2600 }, { item: other, community: true });
    expect(other.raritySource).toContain('oldid=250059');
    expect(resolved.usesBlockSource).toBe(true);
    expect(resolved.input).toMatchObject({ rarity, hits, seed: 0.25 });
    expect(project(resolved.input).retention).toBeGreaterThan(0);
  }
});

it('uses the catalog fallback broadly while preserving unsupported and explicitly excluded break outcomes', () => {
  const supported = starterCatalog.filter(
    (item) => resolveCycleDraft({ trees: 100 }, { item, community: true }).usesBlockSource,
  );
  expect(supported.length).toBeGreaterThan(50);
  const withoutHardness = supported.find((item) => item.hits === undefined)!;
  expect(withoutHardness).toBeDefined();
  const result = project(resolveCycleDraft({ trees: 100 }, { item: withoutHardness, community: true }).input);
  expect(result.retention).toBeGreaterThan(0);
  expect(result.active).toBeUndefined();
  const excluded = resolveCycleDraft(
    { trees: 100, dcs: true },
    { item: { ...withoutHardness, ordinaryBreakEstimate: false }, community: true },
  );
  expect(excluded.input.seed).toBeUndefined();
  expect(project(excluded.input)).toMatchObject({ harvestExtra: 2, retention: undefined });
});

it('adds bundled Transmatter Field data to older workspaces without replacing saved overrides', () => {
  const item = starterCatalog.find((entry) => entry.name === 'Transmatter Field')!;
  const legacy = { id: item.id, name: item.name, rsp: false, hits: 9 };
  const updated = withBundledCatalog({ ...initialState, catalogVersion: 'old', items: [legacy] });
  expect(updated.items.find((entry) => entry.id === legacy.id)).toMatchObject({
    rarity: 55,
    hits: 9,
    pickaxeHits: 5,
    growSeconds: 168025,
  });
});

it('lets rarity change sustainability within the same harvest tier', () => {
  const draft = { trees: 100, seed: 0.28 };
  const low = resolveCycleDraft(draft, { item: { ...bathtub, rarity: 1 }, community: true });
  const high = resolveCycleDraft(draft, { item: { ...bathtub, rarity: 99 }, community: true });
  expect(low.tier).toBe(high.tier);
  expect(low.input.fruit).toBe(high.input.fruit);
  expect(project(low.input).net!).toBeGreaterThan(0);
  expect(project(high.input).net!).toBeLessThan(0);
  expect(communityDirectSeedChance(100)).toBeUndefined();
  expect(communityDirectSeedChance()).toBeUndefined();
  expect(communityDirectSeedChance(1.5)).toBeUndefined();
  expect(communityDirectSeedChance(54)).toBeCloseTo(0.06060606);
});

it('honors a documented no-seed item when harvest and break workload are unknown', () => {
  const { input } = resolveCycleDraft(
    { trees: 10 },
    { item: { ...bathtub, seedDrop: 'never', seedDropSource: 'https://example.com' }, community: true },
  );
  expect(project(input)).toMatchObject({ recovered: 0, net: -10, retention: 0 });
});

it('projects the Asteroid loadout with no allocation, calibration or timing inputs', () => {
  const item = starterCatalog.find((entry) => entry.name === 'Asteroid')!;
  const draft = {
    trees: 2400,
    harvester: 'sorrows',
    tool: 'fist',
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
  const resolved = resolveCycleDraft(draft, { item, community: true });
  const result = project(resolved.input);
  expect(result).toMatchObject({
    partial: false,
    modeledEquipment: true,
    harvested: 6648,
    initial: 6648,
    fuelUsed: 240,
    food: 11,
    profit: undefined,
    missingPrices: ['seed bid', 'Fuel Pack ask', 'Lucky! item ask', 'allocated guild potion cost'],
  });
  expect(resolved.assumedPunchRate).toBe(true);
  expect(result.net).toBeCloseTo(181.54);
  expect(result.active).toBeCloseTo(result.total! * 2);
  expect(result.retention).toBeCloseTo(1.07564);
  const priced = project({ ...resolved.input, seedBid: 2, fuelAsk: 0.25, foodAsk: 1, guildCost: 0 });
  expect(priced.profit).toBeCloseTo(292.08);
  const faster = resolveCycleDraft({ ...draft, bpm: 120 }, { item, community: true });
  expect(faster.assumedPunchRate).toBe(false);
  expect(project(faster.input).food).toBe(3);
  expect(project({ ...resolved.input, foodCap: 1 }).net!).toBeLessThan(result.net!);
  expect(project(resolveCycleDraft(draft, { item }).input).total).toBeUndefined();
});

it('models the level 5 Clover loadout and accepts an observed-return calibration', () => {
  const item = starterCatalog.find((entry) => entry.name === 'Asteroid')!;
  const { input } = resolveCycleDraft(
    {
      trees: 2600,
      harvester: 'sorrows',
      fuel: true,
      dcs: true,
      ances: 5,
      builder: 10,
      wws: true,
      bbh: true,
      food: 'clover',
    },
    { item, community: true },
  );
  const expected = project(input);
  expect(expected.retention).toBeCloseTo(1.04883);
  expect(project({ ...input, food: 'song' }).retention).toBe(expected.retention);
  expect(project({ ...input, foodCap: 1 }).retention!).toBeLessThan(expected.retention!);
  expect(project({ ...input, foodReturn: 0.35843627 }).retention).toBeCloseTo(1.14);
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
    tier: '4-fruit tier',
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
    tier: '8-fruit tier',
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
