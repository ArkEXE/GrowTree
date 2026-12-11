import { z } from 'zod';
import { count, quantity } from '@/domain/model';

const probability = z.number().min(0).max(1);
const recovery = z.number().min(0).lt(1);
export const mechanicsVersion = 'cycle-2026-12-10.5';
export const planningPunchesPerSecond = 2;
const wiki = 'https://growtopiawiki.com/w/';
export const builderRates = [0, 0, 0.005, 0.005, 0.01, 0.01, 0.015, 0.015, 0.02, 0.02, 0.03] as const;
export const ancestralRates = [0.05, 0.05, 0.06, 0.07, 0.08, 0.09, 0.1] as const;
export const effects = [
  {
    id: 'harvester',
    label: 'Harvester',
    stage: 'harvest',
    slot: 'feet',
    probability: 0.1,
    rarityBelow: 100,
    outcome: 'double fruit',
    dependency: 'fuel',
    fuel: 1,
    status: 'conditional',
    source: wiki + 'Harvester',
  },
  {
    id: 'sorrows',
    label: 'Harvester Of Sorrows',
    stage: 'harvest',
    slot: 'feet',
    probability: 0.1,
    rarityBelow: 100,
    outcome: 'double fruit',
    dependency: 'fuel',
    fuel: 1,
    status: 'conditional',
    source: wiki + 'Harvester_Of_Sorrows',
  },
  {
    id: 'dcs',
    label: 'Dreamcatcher Staff',
    stage: 'harvest',
    slot: 'hand',
    probability: 0.02,
    rarityBelow: 100,
    outcome: 'extra blocks',
    status: 'conditional',
    source: wiki + 'Dreamcatcher_Staff',
  },
  {
    id: 'bbh',
    label: 'Buddy’s Block Head',
    stage: 'break',
    slot: 'hair',
    probability: 0.02,
    outcome: 'extra block',
    status: 'calibration',
    source: wiki + "Buddy's_Block_Head",
  },
  {
    id: 'wws',
    label: 'Winter Wishing Star',
    stage: 'break',
    slot: 'hat',
    probability: 0.02,
    outcome: 'extra block',
    status: 'calibration',
    source: wiki + 'Winter_Wishing_Star',
  },
  {
    id: 'ances',
    label: 'Ancestral Tesseract of Dimensions',
    stage: 'break',
    slot: 'ancestral',
    status: 'calibration',
    source: wiki + 'Ancestral_Tesseract_of_Dimensions',
  },
  {
    id: 'guild',
    label: 'Guild Potion – Blocks',
    stage: 'break',
    slot: 'buff',
    duration: 43200,
    probability: 0.01,
    outcome: 'extra block',
    status: 'calibration',
    source: wiki + 'Guild_Potion_-_Blocks',
  },
  {
    id: 'song',
    label: 'Songpyeon',
    stage: 'break',
    slot: 'buff',
    duration: 1800,
    probability: 0.1,
    outcome: 'extra block',
    stackingGroup: 'lucky',
    status: 'calibration',
    source: wiki + 'Songpyeon',
  },
  {
    id: 'clover',
    label: 'Lucky Clover',
    stage: 'break',
    slot: 'buff',
    duration: 1800,
    probability: 0.1,
    outcome: 'extra block',
    stackingGroup: 'lucky',
    status: 'calibration',
    source: wiki + 'Lucky_Clover',
  },
  {
    id: 'farmer',
    label: 'Farmer Role · Green Thumb',
    stage: 'harvest',
    slot: 'role',
    status: 'gem and special-drop chance',
    source: wiki + 'Update:Role_Up!/Farmer',
  },
  {
    id: 'builder',
    label: 'Builder Role · Frugal Framework',
    stage: 'break',
    slot: 'role',
    status: 'double-block chance',
    source: wiki + 'Update:Role_Up!/Builder',
  },
] as const;
const positive = quantity.positive();
export const cycleSchema = z
  .object({
    trees: count,
    capacity: count,
    target: count,
    rarity: count.optional(),
    fruit: quantity.optional(),
    direct: probability.optional(),
    seed: probability.optional(),
    returnRate: recovery.optional(),
    partialProjection: z.boolean().default(false),
    communityEquipment: z.boolean().default(false),
    loose: count.default(0),
    sell: count.default(0),
    keep: count.default(0),
    initialBreakLimit: count.optional(),
    harvester: z.enum(['none', 'harvester', 'sorrows']).default('none'),
    fuel: z.boolean().default(false),
    fuelCap: count.optional(),
    fuelOwned: count.default(0),
    fuelAsk: quantity.optional(),
    dcs: z.boolean().default(false),
    dcsQuantity: quantity.optional(),
    harvestCombined: quantity.optional(),
    farmer: count.max(10).default(0),
    builder: count.max(10).default(0),
    ances: count.max(6).optional(),
    bbh: z.boolean().default(false),
    wws: z.boolean().default(false),
    guild: z.boolean().default(false),
    breakOverride: recovery.optional(),
    eligibleBreakShare: probability.optional(),
    food: z.enum(['none', 'song', 'clover']).default('none'),
    rabbit: z.boolean().default(false),
    foodReturn: recovery.optional(),
    foodCap: count.optional(),
    foodOwned: count.default(0),
    foodRemaining: quantity.max(1800).default(0),
    foodAsk: quantity.optional(),
    guildCost: quantity.optional(),
    guildSeconds: quantity.max(43200).optional(),
    guildReturn: recovery.optional(),
    guildFoodReturn: recovery.optional(),
    otherCost: quantity.default(0),
    tool: z.enum(['fist', 'pickaxe', 'rayman', 'other']).default('fist'),
    bpm: positive.optional(),
    hits: count.positive().optional(),
    pps: positive.optional(),
    group: count.min(1).max(3).default(1),
    occupancy: probability.positive().default(1),
    overhead: quantity.default(0),
    pause: quantity.default(0),
    pauseAfter: quantity.default(0),
    travel: quantity.default(0),
    harvestBpm: positive.optional(),
    plantBpm: positive.optional(),
    growSeconds: count.optional(),
    seedBid: quantity.optional(),
    seedAsk: quantity.optional(),
    blockBid: quantity.optional(),
    harvestGems: quantity.optional(),
    breakGems: quantity.optional(),
    gemBid: quantity.optional(),
  })
  .superRefine((i, c) => {
    function issue(message: string) {
      c.addIssue({ code: 'custom', message });
    }
    if (i.target > i.capacity || i.trees > i.capacity) issue('Trees and replant target must fit capacity');
    if (i.fuel && i.harvester === 'none') issue('Fuel requires a harvester');
    if (i.group > 1 && i.tool !== 'rayman') issue('Multi-block grouping requires Rayman’s Fist');
    if (i.food !== 'none' && i.rabbit) issue('Rabbit’s Foot conflicts with Lucky! consumables');
  });
export type CycleInput = z.input<typeof cycleSchema>;
export type ValidCycle = z.output<typeof cycleSchema>;

// Normalize probability weights around the mode to avoid underflow for large farms.
export function cappedFuel(n: number, p: number, cap = n) {
  if (!cap || !n || !p) return 0;
  if (p === 1 || cap >= n) return p === 1 ? Math.min(n, cap) : n * p;
  const mode = Math.floor((n + 1) * p);
  let total = 1,
    weighted = Math.min(mode, cap),
    weight = 1;
  for (let k = mode; k > 0; k--) {
    weight *= ((k / (n - k + 1)) * (1 - p)) / p;
    total += weight;
    weighted += weight * Math.min(k - 1, cap);
    if (weight < 1e-16) break;
  }
  weight = 1;
  for (let k = mode; k < n; k++) {
    weight *= (((n - k) / (k + 1)) * p) / (1 - p);
    total += weight;
    weighted += weight * Math.min(k + 1, cap);
    if (weight < 1e-16) break;
  }
  return weighted / total;
}
export function foodUnits(seconds: number, existing = 0) {
  const remaining = Math.max(0, seconds - existing);
  const units = remaining / 1800;
  return Math.abs(units - Math.round(units)) < 1e-12 ? Math.round(units) : Math.ceil(units);
}
export function punchEvents(blocks: number, group: number, hits: number) {
  return Math.ceil(blocks / group) * hits;
}
function breakSeconds(i: ValidCycle) {
  if (i.bpm !== undefined) return 60 / i.bpm;
  if (i.hits !== undefined && i.pps !== undefined)
    return i.hits / (i.pps * Math.max(1, i.group * i.occupancy)) + i.overhead;
}
export function workload(
  initial: number,
  base: number,
  buffed: number,
  seconds: number,
  i: Pick<ValidCycle, 'food' | 'foodCap' | 'foodRemaining' | 'pause' | 'pauseAfter'>,
  guild?: { seconds: number; returnRate: number; withFood: number },
) {
  let pending = initial,
    total = 0,
    active = 0,
    covered = 0,
    charged = 0;
  let stock = i.foodCap ?? Infinity,
    remaining = i.food === 'none' ? 0 : i.foodRemaining;
  let pauseDone = i.pause === 0;
  const schedule: { activeAt: number; elapsedAt: number; units: number }[] = [];
  while (pending > 1e-9) {
    if (!pauseDone && active >= i.pauseAfter - 1e-9) {
      pauseDone = true;
      remaining = Math.max(0, remaining - i.pause);
    }
    const mayActivate = i.food !== 'none' && stock > 0;
    const isBuffed = i.food !== 'none' && (remaining > 0 || mayActivate);
    const elapsed = active + (pauseDone ? i.pause : 0);
    const guildRemaining = Math.max(0, (guild?.seconds ?? 0) - elapsed);
    const rate =
      guild && guildRemaining > 1e-9
        ? isBuffed
          ? guild.withFood
          : guild.returnRate
        : isBuffed
          ? buffed
          : base;
    const endOfWork = (pending / (1 - rate)) * seconds;
    const endOfPhase = Math.min(
      endOfWork,
      pauseDone ? Infinity : Math.max(0, i.pauseAfter - active),
      guildRemaining > 1e-9 ? guildRemaining : Infinity,
    );
    let segment = endOfPhase;
    if (isBuffed) {
      const available = remaining + stock * 1800;
      segment = Math.min(endOfPhase, available);
      const units = foodUnits(segment, remaining);
      if (units) {
        schedule.push({
          activeAt: active + remaining,
          elapsedAt: active + remaining + (pauseDone ? i.pause : 0),
          units,
        });
        charged += units;
        stock -= units;
      }
      remaining = Math.max(0, remaining + units * 1800 - segment);
      covered += segment;
    }
    const breaks = segment / seconds;
    total += breaks;
    active += segment;
    pending = Math.max(0, pending - breaks * (1 - rate));
  }
  return { total, active, elapsed: active + (pauseDone ? i.pause : 0), covered, charged, schedule };
}
const charge = (units: number, price?: number) =>
  units === 0 ? 0 : price === undefined ? undefined : units * price;
const sum = (...values: (number | undefined)[]) =>
  values.some((v) => v === undefined) ? undefined : values.reduce<number>((a, b) => a + (b ?? 0), 0);

function communityBreakRates(i: ValidCycle) {
  const ordinary = i.returnRate;
  if (!i.communityEquipment || ordinary === undefined || i.rabbit) return;

  // Conditional model: Lucky! and guild each roll separately from gear.
  // Builder can double recovered blocks from any layer.
  const eligible = i.eligibleBreakShare ?? 1 - ordinary;
  const noGearProc =
    (1 - (i.ances === undefined ? 0 : ancestralRates[i.ances])) * (i.bbh ? 0.98 : 1) * (i.wws ? 0.98 : 1);
  const builderMultiplier = 1 + builderRates[i.builder];
  const base = i.breakOverride ?? (ordinary + eligible * (1 - noGearProc)) * builderMultiplier;
  const luckyExtra = eligible * 0.1 * builderMultiplier;
  const guildExtra = eligible * 0.01 * builderMultiplier;
  return { base, food: base + luckyExtra, guild: base + guildExtra, both: base + luckyExtra + guildExtra };
}

export function project(input: CycleInput) {
  const i = cycleSchema.parse(input);
  const warnings: string[] = [];
  const eligible = i.rarity !== undefined && i.rarity < 100;
  const fuelUnknown = i.trees > 0 && i.fuel && i.fuelCap !== 0 && i.rarity === undefined;
  const communityDcs =
    (i.communityEquipment || i.partialProjection) && i.dcs && eligible && i.harvestCombined === undefined;
  const dcsUnresolved =
    i.dcs &&
    i.harvestCombined === undefined &&
    (i.rarity === undefined ||
      (eligible && !communityDcs && (i.dcsQuantity === undefined || (i.fuel && i.fuelCap !== 0))));
  const harvestUnknown =
    i.trees > 0 && (i.fruit === undefined || (!i.partialProjection && (fuelUnknown || dcsUnresolved)));
  const fuelUsed = i.fuel && eligible ? cappedFuel(i.trees, 0.1, i.fuelCap) : 0;
  const harvestExtra =
    i.trees === 0
      ? 0
      : i.harvestCombined !== undefined
        ? i.harvestCombined * i.trees
        : harvestUnknown
          ? undefined
          : fuelUsed * (i.fruit ?? 0) +
            (i.dcs && eligible && !dcsUnresolved ? 0.02 * i.trees * (i.dcsQuantity ?? 1) : 0);
  const harvested =
    i.trees === 0 ? 0 : harvestUnknown ? undefined : i.trees * (i.fruit ?? 0) + (harvestExtra ?? 0);
  const direct = i.trees === 0 ? 0 : i.direct === undefined ? undefined : i.direct * i.trees;
  if (harvestUnknown) warnings.push('Harvest mechanics or stacking need calibration.');
  if (!harvestUnknown && i.trees > 0) {
    if (dcsUnresolved)
      warnings.push(
        'Harvest estimate excludes Dreamcatcher Staff because its yield or stacking is unresolved.',
      );
    if (fuelUnknown && i.harvestCombined === undefined)
      warnings.push('Harvest estimate excludes Fuel Pack yield because item rarity is unknown.');
  }
  if (direct === undefined) warnings.push('Direct seed chance is unknown.');
  if (i.fuel && eligible)
    warnings.push('Fuel estimate assumes independent activations and baseline fruit on each proc.');
  if (communityDcs && i.trees > 0)
    warnings.push(
      'Dreamcatcher Staff uses a separate 2% roll. Each proc adds one block unless calibrated; Fuel doubles only baseline fruit.',
    );
  const pool = harvested === undefined ? undefined : harvested + i.loose;
  if (pool !== undefined && i.sell + i.keep > pool)
    throw new Error('Reserved blocks exceed the expected available pool.');
  const initial =
    pool === undefined ? undefined : Math.min(pool - i.sell - i.keep, i.initialBreakLimit ?? Infinity);
  const left = pool === undefined || initial === undefined ? undefined : pool - i.sell - initial;
  const effectsActive = [i.builder > 1, i.ances !== undefined, i.bbh, i.wws, i.rabbit].filter(Boolean).length;
  const singleExtra = i.bbh || i.wws ? 0.02 : i.ances !== undefined ? ancestralRates[i.ances] : undefined;
  const conditionalBase =
    effectsActive === 0
      ? i.returnRate
      : effectsActive === 1 &&
          singleExtra !== undefined &&
          i.returnRate !== undefined &&
          i.eligibleBreakShare !== undefined
        ? i.returnRate + singleExtra * i.eligibleBreakShare
        : undefined;
  const communityRates = communityBreakRates(i);
  const equippedBase = i.breakOverride ?? communityRates?.base ?? conditionalBase;
  const base = equippedBase ?? (i.partialProjection ? i.returnRate : undefined);
  if (!communityRates && i.breakOverride === undefined && effectsActive && equippedBase !== undefined)
    warnings.push(
      'Single extra-block gear assumes the calibrated eligible share and one additional block per proc.',
    );
  if (effectsActive && equippedBase === undefined && base !== undefined && initial !== 0)
    warnings.push(
      'Break estimate uses baseline recovery because the selected gear or role effects need calibration.',
    );
  if (i.farmer > 1)
    warnings.push(
      'Green Thumb can grant gems and special drops. Enter measured equipped gems per tree to value them.',
    );
  if (i.food !== 'none' && i.breakGems !== undefined)
    warnings.push(
      'Lucky! gem multipliers are excluded from automatic gem estimates. A measured gems-per-break override can include them.',
    );
  const buffed = i.food === 'none' ? base : (i.foodReturn ?? communityRates?.food);
  const guildSeconds = i.guildSeconds ?? (communityRates ? 43200 : undefined);
  const guildRate = i.guildReturn ?? communityRates?.guild;
  const guildFoodRate =
    i.guildFoodReturn ??
    (i.foodReturn === undefined && i.guildReturn === undefined ? communityRates?.both : undefined);
  const seconds = breakSeconds(i);
  let total: number | undefined,
    active: number | undefined,
    elapsed: number | undefined,
    food = 0,
    covered = 0;
  let schedule: ReturnType<typeof workload>['schedule'] = [];
  const needsFood = i.food !== 'none' && (i.foodCap !== 0 || i.foodRemaining > 0);
  const foodKnown =
    !needsFood || (buffed !== undefined && seconds !== undefined && equippedBase !== undefined);
  const guildNeeded = i.guild && guildSeconds !== 0;
  if (
    [
      base,
      needsFood ? buffed : undefined,
      guildNeeded ? guildRate : undefined,
      guildNeeded && needsFood ? guildFoodRate : undefined,
    ].some((rate) => rate !== undefined && rate >= 1)
  )
    throw new Error('Equipped block recovery must be below one block per break.');
  const modeledEquipment =
    communityRates !== undefined &&
    initial !== 0 &&
    ((effectsActive > 0 && i.breakOverride === undefined) ||
      (needsFood && i.foodReturn === undefined) ||
      (guildNeeded && i.guildReturn === undefined));
  if (modeledEquipment)
    warnings.push(
      'The community model gives Lucky! and Guild Potion separate 10% and 1% rolls on eligible breaks. Builder can double the blocks recovered from each layer. Exact stacking remains unverified.',
    );
  if (guildNeeded && guildSeconds === 43200 && i.guildSeconds === undefined && initial !== 0)
    warnings.push(
      'Guild coverage assumes a fresh 12-hour buff at the start of breaking. Enter time remaining for an already active buff.',
    );
  const guildKnown =
    !guildNeeded ||
    (guildSeconds !== undefined &&
      guildRate !== undefined &&
      (!needsFood || !foodKnown || guildFoodRate !== undefined) &&
      equippedBase !== undefined &&
      seconds !== undefined);
  const timedKnown = foodKnown && guildKnown;
  const applyFood = needsFood && foodKnown && guildKnown;
  const guild =
    guildNeeded && guildKnown
      ? {
          seconds: guildSeconds!,
          returnRate: guildRate!,
          withFood: guildFoodRate ?? guildRate!,
        }
      : undefined;
  if (initial === 0) {
    total = 0;
    active = 0;
    elapsed = 0;
  } else if (initial !== undefined && base !== undefined && (timedKnown || i.partialProjection)) {
    if (seconds !== undefined) {
      const breaking = workload(
        initial,
        base,
        applyFood ? buffed! : base,
        seconds,
        applyFood ? i : { ...i, food: 'none' },
        guild,
      );
      ({ total, active, elapsed, covered, schedule } = breaking);
      food = breaking.charged;
    } else total = initial / (1 - base);
  }
  if (total === undefined)
    warnings.push('Break recovery, equipment stacking or timed coverage is unresolved.');
  if (active === undefined)
    warnings.push('Enter measured throughput or effective hits and punches per second.');
  if (applyFood && initial !== 0) warnings.push('Timed coverage uses a continuous expected-workload model.');
  if (needsFood && !applyFood && total !== undefined && initial !== 0)
    warnings.push(
      'Break estimate excludes the Lucky! bonus. Usage and cost require breaking speed and calibrated buff recovery.',
    );
  if (guildNeeded && !guildKnown && initial !== 0)
    warnings.push(
      'Guild coverage requires remaining seconds, calibrated return rates and breaking throughput.',
    );
  const breakSeeds =
    total === 0 || i.seed === 0
      ? 0
      : total === undefined || i.seed === undefined
        ? undefined
        : total * i.seed;
  const recovered = sum(direct, breakSeeds);
  const net = recovered === undefined ? undefined : recovered - i.target;
  const buy = net === undefined ? undefined : Math.ceil(Math.max(0, -net));
  const fuelBuy = Math.max(0, Math.ceil(fuelUsed) - i.fuelOwned),
    foodBuy = Math.max(0, food - i.foodOwned);
  const foodUsageUnknown = needsFood && initial !== 0 && (!applyFood || total === undefined);
  const fuelCost = fuelUnknown ? undefined : charge(fuelUsed, i.fuelAsk);
  const foodCost = foodUsageUnknown ? undefined : charge(food, i.foodAsk);
  const replacement = net === undefined ? undefined : charge(Math.max(0, -net), i.seedAsk);
  const guildExpense = guildNeeded && initial !== 0 ? i.guildCost : 0;
  const consumables = sum(fuelCost, foodCost, guildExpense);
  const harvestGems = i.trees === 0 ? 0 : i.harvestGems === undefined ? undefined : i.trees * i.harvestGems;
  const breakGems =
    total === 0 ? 0 : total === undefined || i.breakGems === undefined ? undefined : total * i.breakGems;
  const gems = sum(harvestGems, breakGems);
  const gross = sum(
    net === undefined ? undefined : charge(Math.max(0, net), i.seedBid),
    charge(i.sell, i.blockBid),
    !i.gemBid ? 0 : gems === undefined ? undefined : charge(gems, i.gemBid),
  );
  const expenses = sum(replacement, consumables, i.otherCost);
  const profit = gross === undefined || expenses === undefined ? undefined : gross - expenses;
  const cashExpense = sum(
    buy === undefined ? undefined : charge(buy, i.seedAsk),
    fuelCost === undefined ? undefined : charge(fuelBuy, i.fuelAsk),
    foodCost === undefined ? undefined : charge(foodBuy, i.foodAsk),
    guildExpense,
    i.otherCost,
  );
  const harvestTime =
    i.trees === 0 ? 0 : i.harvestBpm === undefined ? undefined : (60 * i.trees) / i.harvestBpm;
  const plantTime = i.target === 0 ? 0 : i.plantBpm === undefined ? undefined : (60 * i.target) / i.plantBpm;
  const activeTotal = sum(active, harvestTime, plantTime);
  const session = sum(elapsed, harvestTime, plantTime, i.travel);
  const cycleTime = sum(session, i.growSeconds);
  return {
    harvested,
    modeledEquipment: Boolean(modeledEquipment || (communityDcs && i.trees > 0)),
    partial:
      i.partialProjection &&
      ((!harvestUnknown && i.trees > 0 && (dcsUnresolved || fuelUnknown)) ||
        (total !== undefined && initial !== 0 && (equippedBase === undefined || !timedKnown))),
    direct,
    harvestExtra,
    initial,
    left,
    total,
    rebreaks: total === undefined || initial === undefined ? undefined : total - initial,
    breakSeeds,
    recovered,
    net,
    retention: i.target && recovered !== undefined ? recovered / i.target : undefined,
    buy,
    fuelUsed: fuelUnknown ? undefined : fuelUsed,
    fuelBuy: fuelUnknown ? undefined : fuelBuy,
    food: foodUsageUnknown ? undefined : food,
    foodBuy: foodUsageUnknown ? undefined : foodBuy,
    covered: foodUsageUnknown ? undefined : covered,
    schedule,
    fuelCost,
    foodCost,
    replacement,
    guildExpense,
    consumables,
    gross,
    expenses,
    profit,
    cash: gross === undefined || cashExpense === undefined ? undefined : gross - cashExpense,
    harvestGems,
    breakGems,
    gems,
    active,
    breakElapsed: elapsed,
    harvestTime,
    plantTime,
    activeTotal,
    session,
    warnings,
    missingPrices: [
      net !== undefined && net > 0 && i.seedBid === undefined ? 'seed bid' : '',
      net !== undefined && net < 0 && i.seedAsk === undefined ? 'seed ask' : '',
      i.sell > 0 && i.blockBid === undefined ? 'block bid' : '',
      fuelUsed > 0 && i.fuelAsk === undefined ? 'Fuel Pack ask' : '',
      food > 0 && i.foodAsk === undefined ? 'Lucky! item ask' : '',
      guildNeeded && initial !== 0 && guildExpense === undefined ? 'allocated guild potion cost' : '',
    ].filter(Boolean),
    hour: profit !== undefined && activeTotal ? (profit * 3600) / activeTotal : undefined,
    day: profit !== undefined && cycleTime ? (profit * 86400) / cycleTime : undefined,
  };
}

export function reinvest(input: CycleInput, cycles: number) {
  const initial = cycleSchema.parse(input);
  const steps: { cycle: number; trees: number; next: number; seedsRemaining: number }[] = [];
  let trees = initial.trees;
  let looseSeeds = 0;
  for (let cycle = 1; cycle <= Math.max(1, Math.min(365, Math.floor(cycles))); cycle++) {
    const r = project({
      ...input,
      trees,
      target: 0,
      loose: cycle === 1 ? initial.loose : 0,
      sell: cycle === 1 ? initial.sell : 0,
      keep: cycle === 1 ? initial.keep : 0,
    });
    if (r.recovered === undefined) return { steps, incomplete: true };
    const available = looseSeeds + r.recovered;
    const next = Math.min(initial.capacity, Math.floor(available));
    looseSeeds = available - next;
    steps.push({ cycle, trees, next, seedsRemaining: looseSeeds });
    trees = next;
  }
  return { steps, incomplete: false };
}
