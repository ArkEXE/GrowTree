import { z } from 'zod';
import { count, quantity } from '@/domain/model';

const probability = z.number().min(0).max(1);
const recovery = z.number().min(0).lt(1);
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
