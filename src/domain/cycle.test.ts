import { describe, expect, it } from 'vitest';
import {
  cappedFuel,
  cycleSchema,
  foodUnits,
  project,
  punchEvents,
  reinvest,
  type CycleInput,
} from '@/domain/cycle';
import { plotActual, stateSchema } from '@/domain/model';
import { initialState, starterCatalog } from '@/data/catalog';
import { parsePrice, quoteIndex, valuePortfolio } from '@/domain/prices';
import { planMass } from '@/domain/massing';
import { farmProjections } from '@/domain/portfolio';
import {
  bricksScreenshotBenchmark,
  referenceCalibration,
  referenceCycle,
  referencePlan,
} from './reference-cycle';

const base: CycleInput = {
  trees: 100,
  target: 100,
  capacity: 100,
  fruit: 1,
  direct: 0,
  seed: 0.25,
  returnRate: 0,
};
describe('cycle accounting', () => {
  it('reproduces every shown Asteroid and Chandelier screenshot row', () => {
    const rows = (name: string, trees: number) =>
      referencePlan(
        referenceCycle(
          starterCatalog.find((item) => item.name === name),
          trees,
        )!,
      )
        .slice(5)
        .map((step) => [step.trees, step.blocks, step.direct, step.broken, step.total]);
    expect(rows('Asteroid', 2400)).toEqual([
      [4682, 13109, 281, 5070, 5351],
      [5351, 14983, 321, 5795, 6116],
      [6116, 17125, 367, 6624, 6991],
      [6991, 19573, 419, 7571, 7990],
      [7990, 22372, 479, 8653, 9132],
    ]);
    expect(rows('Chandelier', 2600)).toEqual([
      [37380, 156994, 1495, 62209, 63704],
      [63704, 267556, 2548, 106019, 108567],
      [108567, 455981, 4343, 180682, 185025],
      [185025, 777104, 7401, 307927, 315328],
      [315328, 1324376, 12613, 524782, 537395],
    ]);
  });

  it('selects reference rates by harvest tier and rarity for other catalog items', () => {
    const bathtub = starterCatalog.find((item) => item.name === 'Bathtub')!;
    const pepper = starterCatalog.find((item) => item.name === 'Pepper Tree')!;
    expect(referenceCycle(bathtub, 1000)).toMatchObject({
      baseFruit: 2.5,
      direct: 0.16,
      breakYield: 0.386777214,
    });
    expect(referenceCycle(pepper, 1500)).toMatchObject({
      baseFruit: 3.75,
      direct: 0.07,
      breakYield: 0.3962488405,
    });
    expect(referenceCycle({ ...pepper, maxFruit: 12 }, 1000)).toMatchObject({
      baseFruit: 5,
      breakYield: 0.3962488405,
    });
    expect(referenceCycle({ ...bathtub, rarity: undefined }, 1000)).toBeUndefined();
    expect(referenceCycle({ ...bathtub, seedDrop: 'never' }, 1000)).toBeUndefined();
    expect(referenceCycle({ ...bathtub, fruitConflict: true }, 1000)).toBeUndefined();
  });

  it('runs finite, name-independent reference projections across the supported catalog', () => {
    const supported = starterCatalog.flatMap((item) => {
      const reference = referenceCycle(item, 2400);
      return reference ? [{ item, reference }] : [];
    });
    expect(supported.length).toBeGreaterThan(100);
    for (const { item, reference } of supported) {
      expect(referenceCycle({ ...item, name: 'Imported catalog item' }, 2400)).toEqual(reference);
      expect(
        referencePlan(reference).every(
          ({ total, retention }) => Number.isSafeInteger(total) && Number.isFinite(retention),
        ),
      ).toBe(true);
    }
  });

  it('matches the Bricks benchmark with Galaxy Skin without changing other 12-fruit estimates', () => {
    const bricks = starterCatalog.find((item) => item.name === 'Bricks')!;
    const cycles = referencePlan(bricksScreenshotBenchmark);
    expect(cycles.map((step) => [step.trees, step.blocks, step.direct, step.broken, step.total])).toEqual([
      [2600, 10920, 858, 4399, 5257],
      [5257, 22079, 1735, 8894, 10629],
      [10629, 44640, 3507, 17982, 21490],
      [21490, 90257, 7092, 36358, 43449],
      [43449, 182487, 14338, 73510, 87849],
      [87849, 368964, 28990, 148628, 177618],
      [177618, 745996, 58614, 300506, 359120],
      [359120, 1508303, 118510, 607582, 726092],
      [726092, 3049586, 239610, 1228450, 1468060],
      [1468060, 6165854, 484460, 2483761, 2968221],
    ]);
    expect((cycles[9].retention * 100).toFixed(2)).toBe('202.19');
    expect(referenceCycle(bricks, 2600)).toMatchObject({
      baseFruit: 5,
      breakYield: 0.3962488405,
    });
    expect(referenceCycle(bricks, 2600)).toEqual(referenceCycle({ ...bricks, name: 'Other block' }, 2600));
  });

  it('uses screenshot-fitted rates only for the matching loadout and keeps timed coverage', () => {
    const equipped = {
      ...base,
      rarity: 54,
      trees: 2400,
      capacity: 2400,
      target: 2400,
      communityEquipment: true,
      returnRate: 1 / 12,
      bpm: 60,
      harvester: 'sorrows',
      fuel: true,
      dcs: true,
      ances: 5,
      builder: 10,
      bbh: true,
      wws: true,
      food: 'clover',
      guild: true,
    } as const;
    const reference = referenceCycle(
      starterCatalog.find((item) => item.name === 'Asteroid'),
      2400,
    )!;
    const calibration = referenceCalibration(reference, equipped)!;
    const full = project({ ...equipped, ...calibration });
    expect(full.retention).toBeCloseTo(1.143, 4);
    expect(project({ ...equipped, ...calibration, foodCap: 1 }).retention!).toBeLessThan(full.retention!);
    expect(referenceCalibration(reference, { ...equipped, ances: 6 })).toBeUndefined();
    expect(referenceCalibration(reference, { ...equipped, fuelCap: 1 })).toBeUndefined();
    expect(referenceCalibration(reference, { ...equipped, rarity: 55 })).toBeUndefined();
  });
  it('reproduces the explicitly synthetic fixture', () => {
    const r = project({ ...base, trees: 2450, target: 2450, capacity: 2450, fruit: 2.7, direct: 0.1 });
    expect(r.recovered).toBe(1898.75);
    expect(r.net).toBe(-551.25);
    expect(r.retention).toBe(0.775);
    expect(r.buy).toBe(552);
  });
  it('handles empty work, missing mechanics and invalid inputs', () => {
    expect(project({ trees: 0, target: 0, capacity: 0 }).profit).toBe(0);
    expect(project({ trees: 1, target: 1, capacity: 1 }).net).toBeUndefined();
    expect(() => project({ ...base, trees: -1 })).toThrow();
    expect(() => project({ ...base, target: 101 })).toThrow();
    expect(() => project({ ...base, returnRate: 1 })).toThrow();
    expect(project({ ...base, fruit: 5 }).net).toBe(25);
  });
  it('accounts for stationary re-breaks and reserves', () => {
    expect(project(base).total).toBe(100);
    expect(project({ ...base, returnRate: 0.2 }).total).toBe(125);
    const r = project({ ...base, returnRate: 0.2, sell: 15, keep: 5, initialBreakLimit: 40, blockBid: 1 });
    expect(r.total).toBe(50);
    expect(r.left).toBe(45);
    expect(r.gross).toBe(15);
  });
  it('caps reinvestment at capacity and carries surplus as loose seeds', () => {
    const r = reinvest({ ...base, fruit: 5 }, 2);
    expect(r.steps.map((s) => [s.next, s.seedsRemaining])).toEqual([
      [100, 25],
      [100, 50],
    ]);
    expect(reinvest(base, 2).steps.map((s) => s.next)).toEqual([25, 6]);
  });
  it('tracks fuel proc use and strict rarity eligibility', () => {
    expect(cappedFuel(2, 0.1, 1)).toBeCloseTo(0.19);
    expect(cappedFuel(100, 0.1, 0)).toBe(0);
    expect(cappedFuel(100, 0.1, 100)).toBe(10);
    expect(project({ ...base, rarity: 99, harvester: 'sorrows' }).fuelUsed).toBe(0);
    expect(project({ ...base, rarity: 99, harvester: 'sorrows', fuel: true }).fuelUsed).toBe(10);
    expect(project({ ...base, rarity: 100, harvester: 'sorrows', fuel: true }).fuelUsed).toBe(0);
    expect(project({ ...base, rarity: 99, dcs: true, dcsQuantity: 1 }).harvestExtra).toBe(2);
    expect(project({ ...base, rarity: 100, dcs: true }).harvestExtra).toBe(0);
    expect(
      project({ ...base, rarity: 99, harvester: 'sorrows', fuel: true, dcs: true, dcsQuantity: 1 }).total,
    ).toBeUndefined();
  });
  it('validates phases, bounded levels and conflicts', () => {
    expect(
      cycleSchema.safeParse({ ...base, farmer: 10, builder: 10, ances: 6, dcs: true, tool: 'rayman' })
        .success,
    ).toBe(true);
    for (const input of [
      { farmer: 11 },
      { builder: 11 },
      { ances: 7 },
      { group: 3, tool: 'fist' },
      { food: 'song', rabbit: true },
      { food: ['song', 'clover'] },
    ])
      expect(cycleSchema.safeParse({ ...base, ...input }).success).toBe(false);
    expect(project({ ...base, bbh: true }).total).toBeUndefined();
    expect(project({ ...base, bbh: true, breakOverride: 0.2 }).total).toBe(125);
  });
  it('uses effective hits, calibrated time and partial grouping', () => {
    expect(project({ ...base, hits: 4, pps: 2 }).active).toBe(200);
    expect(project({ ...base, hits: 8, pps: 4 }).active).toBe(200);
    expect(project({ ...base, hits: 8, pps: 2 }).active).toBe(400);
    expect(project({ ...base, hits: 8, pps: 2, bpm: 60, overhead: 50 }).active).toBe(100);
    expect(project({ ...base, tool: 'rayman', group: 3, hits: 6, pps: 2 }).active).toBe(100);
    expect(punchEvents(4, 3, 6)).toBe(12);
    expect(project(base).active).toBeUndefined();
  });
  it('rolls guild recovery separately and applies Builder to all recovered blocks', () => {
    const equipped = {
      ...base,
      communityEquipment: true,
      returnRate: 0.2,
      ances: 6,
      bbh: true,
      wws: true,
      bpm: 60,
      food: 'song' as const,
    };
    const recovery = (overrides: Partial<CycleInput>) =>
      1 - 100 / project({ ...equipped, ...overrides }).total!;
    const withoutGuild = recovery({});
    const withGuild = recovery({ guild: true });
    expect(withoutGuild - recovery({ food: 'none' })).toBeCloseTo(0.8 * 0.1);
    expect(withGuild - withoutGuild).toBeCloseTo(0.8 * 0.01);
    expect(recovery({ guild: true, builder: 10 })).toBeCloseTo(withGuild * 1.03);
    expect(recovery({ guild: true, guildSeconds: 0, builder: 10 })).toBeCloseTo(withoutGuild * 1.03);
    expect(recovery({ guild: true, guildReturn: 0.3, guildFoodReturn: 0.4, builder: 10 })).toBeCloseTo(0.4);
  });
  it('sizes exact food boundaries and uses existing coverage across pauses', () => {
    expect([0, 1800, 1801].map((n) => foodUnits(n))).toEqual([0, 1, 2]);
    expect(foodUnits(1900, 100)).toBe(1);
    const r = project({
      ...base,
      bpm: 60,
      food: 'song',
      foodReturn: 0.2,
      foodCap: 0,
      foodRemaining: 100,
      pauseAfter: 20,
      pause: 80,
    });
    expect(r.total).toBeCloseTo(104);
    expect(r.covered).toBe(20);
    expect(r.food).toBe(0);
    expect(r.session).toBeUndefined();
    expect(r.schedule).toEqual([]);
  });
  it('couples limited food with break workload, stock and costs', () => {
    const inputs = {
      ...base,
      trees: 2000,
      target: 2000,
      capacity: 2000,
      bpm: 60,
      food: 'song' as const,
      foodReturn: 0.2,
      seedAsk: 1,
    };
    const limited = project({ ...inputs, foodCap: 1, foodOwned: 1, foodAsk: 5 });
    const full = project({ ...inputs, foodAsk: 5 });
    expect(project({ ...inputs, foodAsk: 5, partialProjection: true })).toMatchObject({
      partial: false,
      total: 2500,
      food: 2,
    });
    expect(project({ ...inputs, bpm: undefined, partialProjection: true })).toMatchObject({
      partial: true,
      total: 2000,
      food: undefined,
      foodCost: undefined,
      active: undefined,
    });
    expect(limited.total).toBeCloseTo(2360);
    expect(full.total).toBe(2500);
    expect(limited.foodBuy).toBe(0);
    expect(limited.foodCost).toBe(5);
    expect(full.food).toBe(2);
    expect(project({ ...inputs, foodCap: 1 }).profit).toBeUndefined();
    expect(project({ ...inputs, foodAsk: 0 }).foodCost).toBe(0);
    expect(project({ ...inputs, food: 'none' }).foodCost).toBe(0);
    expect(
      project({ ...base, rarity: 99, harvester: 'sorrows', fuel: true, seedAsk: 1 }).profit,
    ).toBeUndefined();
  });
  it('ages guild coverage during pauses and applies the remaining workload at the baseline rate', () => {
    const r = project({
      ...base,
      bpm: 60,
      guild: true,
      guildSeconds: 50,
      guildReturn: 0.2,
      guildCost: 0,
      pauseAfter: 20,
      pause: 40,
    });
    expect(r.total).toBeCloseTo(104);
    expect(r.guildExpense).toBe(0);
    expect(project({ ...base, guild: true, guildCost: 0 }).total).toBeUndefined();
  });
});
describe('market and portfolio', () => {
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
describe('recursive massing', () => {
  const [a, b, c, d] = starterCatalog;
  const items = [
    { ...a, recipe: [b.id, c.id] as [string, string] },
    { ...b, recipe: [d.id, d.id] as [string, string], growSeconds: 30 },
    c,
    d,
  ];
  const options = {
    owned: { [d.id]: 3 },
    recovery: { [b.id]: 0.5, [a.id]: 0.5 },
    buy: new Set<string>(),
    ask: () => 1,
  };
  it('allocates shared stock once, grows intermediates and distinguishes outputs', () => {
    const p = planMass(items, a.id, 2, 'tree', options);
    expect(p.purchases.get(d.id)).toBe(5);
    expect(p.purchases.get(c.id)).toBe(2);
    expect(p.seconds).toBe(30);
    expect(planMass(items, a.id, 2, 'seed', options).node.trees).toBe(4);
  });
  it('rejects cyclic recipes', () => {
    expect(() => planMass([{ ...a, recipe: [a.id, b.id] }, b], a.id, 2, 'tree', options)).toThrow(/cycle/i);
  });
});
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
  expect(farmProjections(state)).toEqual(farmProjections(state));
  expect(farmProjections(state).at(-1)?.result?.total).toBe(125);
});
