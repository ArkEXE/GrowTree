import { z } from 'zod';

export const count = z.number().int().min(0).max(1_000_000);
const id = z.string().trim().min(1).max(200);
const text = z.string().max(4000);
export const quantity = z.number().min(0).max(1e9);
export const stamp = z.iso.datetime();
const asset = z.object({ path: z.string().regex(/^\/sprites\/[\w.-]+\.(png|webp|gif)$/i), source: z.url() });
export const itemSchema = z
  .object({
    id,
    name: id,
    parentId: count.optional(),
    seedId: count.optional(),
    itemIcon: asset.optional(),
    seedIcon: asset.optional(),
    rarity: count.optional(),
    raritySource: z.url().optional(),
    growSeconds: count.optional(),
    maxFruit: count.optional(),
    fruitSource: z.url().optional(),
    fruitConflict: z.boolean().optional(),
    ordinaryBreakEstimate: z.boolean().optional(),
    blockSource: z.url().optional(),
    hits: count.positive().optional(),
    pickaxeHits: count.positive().optional(),
    regenerationSeconds: count.optional(),
    mechanicsSource: z.url().optional(),
    rsp: z.boolean(),
    source: z.url().optional(),
    itemPage: z.url().optional(),
    recipe: z.tuple([id, id]).optional(),
    spliceSource: z.url().optional(),
    recipeSource: z.url().optional(),
    farmabilitySource: z.url().optional(),
    seedDrop: z.enum(['documented', 'guide', 'never']).optional(),
    seedDropSource: z.url().optional(),
  })
  .refine((item) => !item.rsp || !!item.source, 'RSP membership needs a source')
  .refine((item) => !item.seedDrop || !!item.seedDropSource, 'Seed drop status needs a source');
export const catalogSchema = z
  .array(itemSchema)
  .max(10000)
  .superRefine((items, ctx) => {
    for (const values of [
      items.map((x) => x.id),
      items.map((x) => x.name.toLowerCase()),
      items.flatMap((x) => (x.parentId === undefined ? [] : [x.parentId])),
      items.flatMap((x) => (x.seedId === undefined ? [] : [x.seedId])),
    ]) {
      const seen = new Set<string | number>();
      for (const value of values) {
        if (seen.has(value))
          ctx.addIssue({ code: 'custom', message: 'Duplicate catalog identity: ' + value });
        seen.add(value);
      }
    }
  });
export const worldSchema = z.object({ id, name: id, capacity: count, notes: text, tags: text });
export const plotSchema = z.object({
  id,
  worldId: id,
  itemId: id,
  trees: count,
  seeds: count,
  blocks: count,
  plantedAt: stamp.optional(),
  readyAt: stamp.optional(),
  notes: text,
  profileId: id.optional(),
});
export const quoteSchema = z.object({
  id,
  itemId: id,
  kind: z.enum(['seed', 'block', 'gear', 'consumable']),
  side: z.enum(['bid', 'ask']),
  wl: quantity,
  at: stamp,
  source: id,
  samples: count.optional(),
  confidence: z.enum(['manual', 'low', 'medium', 'high']).default('manual'),
});
export const profileSchema = z.object({
  id,
  name: id,
  calibrationItemId: id.optional(),
  inputs: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
});
export const actualSchema = z.object({
  id,
  plotId: id,
  at: stamp,
  harvestBlocks: count,
  harvestSeeds: count,
  totalBreaks: count,
  breakSeeds: count,
  recoveredBlocks: count,
  replanted: count,
  fuel: count,
  food: count,
  seedAdjustment: z.number().int().min(-1_000_000).max(1_000_000).optional(),
  blockAdjustment: z.number().int().min(-1_000_000).max(1_000_000).optional(),
  actualRevenueWl: quantity.optional(),
  actualExpenseWl: quantity.optional(),
  snapshot: z.string().max(100000),
  itemId: id,
  worldName: id,
});
export const targetSchema = z.object({
  itemId: id,
  farms: count,
  trees: count.optional(),
  skip: z.boolean(),
});
const scenarioSchema = z.object({
  id,
  name: id,
  at: stamp,
  snapshot: z.string().max(150000),
  profit: z.number().optional(),
  retention: z.number().optional(),
  activeTotal: z.number().optional(),
});
export const stateSchema = z
  .object({
    version: z.literal(1),
    revision: count,
    items: catalogSchema,
    worlds: z.array(worldSchema),
    plots: z.array(plotSchema),
    quotes: z.array(quoteSchema),
    profiles: z.array(profileSchema),
    logs: z.array(actualSchema),
    targets: z.array(targetSchema),
    scenarios: z.array(scenarioSchema).max(1000).default([]),
    catalogVersion: id.optional(),
  })
  .superRefine((state, ctx) => {
    const worlds = new Map(state.worlds.map((w) => [w.id, w]));
    const items = new Set(state.items.map((i) => i.id));
    const profiles = new Set(state.profiles.map((p) => p.id));
    const planted = new Map<string, number>();
    function issue(message: string) {
      ctx.addIssue({ code: 'custom', message });
    }
    for (const group of [
      state.worlds,
      state.plots,
      state.quotes,
      state.profiles,
      state.logs,
      state.scenarios,
    ]) {
      if (new Set(group.map((x) => x.id)).size !== group.length) issue('Duplicate record ID');
    }
    if (new Set(state.targets.map((x) => x.itemId)).size !== state.targets.length)
      issue('Duplicate collection target');
    if (new Set(state.worlds.map((w) => w.name.toLowerCase())).size !== worlds.size)
      issue('World names must be unique');
    for (const p of state.plots) {
      if (!worlds.has(p.worldId) || !items.has(p.itemId) || (p.profileId && !profiles.has(p.profileId)))
        issue('Unknown plot reference');
      planted.set(p.worldId, (planted.get(p.worldId) ?? 0) + p.trees);
    }
    for (const [key, total] of planted)
      if (total > (worlds.get(key)?.capacity ?? 0)) issue('Planted trees exceed world capacity');
    for (const q of state.quotes)
      if (['seed', 'block'].includes(q.kind) && !items.has(q.itemId)) issue('Unknown quote item');
    for (const t of state.targets) if (!items.has(t.itemId)) issue('Unknown target item');
    for (const item of state.items)
      if (item.recipe?.some((ingredient) => !items.has(ingredient))) issue('Unknown recipe ingredient');
  });
export type State = z.infer<typeof stateSchema>;
export type Item = z.infer<typeof itemSchema>;
export type Quote = z.infer<typeof quoteSchema>;

export function realizedCycleNet(row: Pick<State['logs'][number], 'actualRevenueWl' | 'actualExpenseWl'>) {
  if (row.actualRevenueWl !== undefined && row.actualExpenseWl !== undefined) {
    return row.actualRevenueWl - row.actualExpenseWl;
  }
}

const wikiIndexPages = new Set([
  'wiki-page:Card_Block_(disambiguation)',
  'wiki-page:Chemsynth_Tool',
  'wiki-page:List_of_Color_Blocks',
  'wiki-page:Paint_Bucket_(disambiguation)',
  'wiki-page:Super_Villains_(Update)/Items',
  'wiki-page:Superhero_Uniform',
  'wiki-page:Superpower_Card',
]);

export function isBrowsableCatalogItem(id: string) {
  return !/^wiki-page:(User|Guide|Template):/.test(id) && !wikiIndexPages.has(id);
}
export function profileInputs(profile: State['profiles'][number] | undefined, itemId: string) {
  if (!profile) return;
  const { rabbit, ...inputs } = profile.inputs;
  // Historical snapshots retain their inputs. Active loadouts no longer use Rabbit's Foot.
  if (rabbit === true) {
    delete inputs.breakOverride;
    delete inputs.guildReturn;
    delete inputs.guildFoodReturn;
  }
  if (!profile.calibrationItemId || profile.calibrationItemId === itemId) return inputs;
  const calibrated = new Set([
    'fruit',
    'direct',
    'seed',
    'returnRate',
    'hits',
    'bpm',
    'eligibleBreakShare',
    'breakOverride',
    'foodReturn',
    'guildReturn',
    'guildFoodReturn',
    'dcsQuantity',
    'harvestCombined',
    'harvestGems',
    'breakGems',
    'seedBid',
    'seedAsk',
    'blockBid',
  ]);
  return Object.fromEntries(Object.entries(inputs).filter(([key]) => !calibrated.has(key)));
}
export function inventoryAfterCycle(
  plot: Pick<State['plots'][number], 'seeds' | 'blocks'>,
  row: Pick<
    State['logs'][number],
    | 'replanted'
    | 'harvestSeeds'
    | 'breakSeeds'
    | 'harvestBlocks'
    | 'recoveredBlocks'
    | 'totalBreaks'
    | 'seedAdjustment'
    | 'blockAdjustment'
  >,
) {
  return {
    trees: row.replanted,
    seeds: plot.seeds + row.harvestSeeds + row.breakSeeds - row.replanted + (row.seedAdjustment ?? 0),
    blocks:
      plot.blocks + row.harvestBlocks + row.recoveredBlocks - row.totalBreaks + (row.blockAdjustment ?? 0),
  };
}

export function plotActual(state: State, row: State['logs'][number], readyAt?: string): State {
  const plot = state.plots.find((p) => p.id === row.plotId);
  if (!plot || plot.itemId !== row.itemId) throw new Error('Select an existing plot for the actuals.');
  const inventory = inventoryAfterCycle(plot, row);
  if (inventory.seeds < 0 || inventory.blocks < 0)
    throw new Error('This cycle would make loose inventory negative.');
  return stateSchema.parse({
    ...state,
    logs: [...state.logs, row],
    plots: state.plots.map((p) =>
      p.id !== plot.id
        ? p
        : {
            ...p,
            ...inventory,
            plantedAt: row.at,
            readyAt,
          },
    ),
  });
}
