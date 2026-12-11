import { planningPunchesPerSecond, type CycleInput } from '@/domain/cycle';
import type { Item, State } from '@/domain/model';

export type CycleDraft = Omit<CycleInput, 'target' | 'capacity'> &
  Partial<Pick<CycleInput, 'target' | 'capacity'>>;

export const communityRatesSource =
  'https://github.com/Balmy6803/growtopia-farming-calculator#calculation-mechanics';
export const farmingGuide = 'https://growtopiawiki.com/w/Farmability_Guide';

export function catalogGrowthSeconds(item?: Item, rarity = item?.rarity) {
  return (
    item?.growSeconds ??
    (rarity !== undefined && rarity >= 1 && rarity <= 99 ? rarity * (rarity ** 2 + 30) : undefined)
  );
}

export function harvestReadyAt(plantedAt: string, growth?: number) {
  if (growth !== undefined) return new Date(Date.parse(plantedAt) + growth * 1000).toISOString();
}

export function schedulePlantedPlots(
  plots: readonly State['plots'][number][],
  items: ReadonlyMap<string, Item>,
  plantedAt: string,
) {
  return new Map(
    plots
      .filter((plot) => plot.trees > 0)
      .map((plot) => [
        plot.id,
        { plantedAt, readyAt: harvestReadyAt(plantedAt, catalogGrowthSeconds(items.get(plot.itemId))) },
      ]),
  );
}

export function communityHarvestMean(cap?: number) {
  return cap === 4 ? 2.5 : cap === 8 ? 3.75 : cap === 12 ? 5 : undefined;
}

export function communityDirectSeedChance(rarity?: number) {
  if (rarity === undefined || !Number.isInteger(rarity) || rarity < 1 || rarity > 99) return;
  return 4 / (rarity + 12);
}

export function harvestTier(item?: Item) {
  const max = item?.maxFruit;
  if (item?.fruitConflict || (max === 4 && item?.farmabilitySource)) return 'Conflicting farmability sources';
  if (max !== undefined) return `${max}-fruit tier`;
  if (item?.farmabilitySource) return 'Listed farmable';
  return 'Farmability unknown';
}

export function plotCycleDefaults(state: State, plotIds: readonly string[]) {
  const selected = new Set(plotIds);
  const plots = state.plots.filter((plot) => selected.has(plot.id));
  const lead = plots[0];
  if (!lead) return;
  const matching = plots.filter((plot) => plot.itemId === lead.itemId);
  const ids = new Set(matching.map((plot) => plot.id));
  const worlds = new Set(matching.map((plot) => plot.worldId));
  let capacity = state.worlds.reduce((n, world) => n + (worlds.has(world.id) ? world.capacity : 0), 0);
  for (const plot of state.plots) {
    if (worlds.has(plot.worldId) && !ids.has(plot.id)) capacity -= plot.trees;
  }
  return {
    lead,
    ids: [...ids],
    capacity,
    trees: matching.reduce((sum, plot) => sum + plot.trees, 0),
    loose: matching.reduce((sum, plot) => sum + plot.blocks, 0),
    mixedProfiles: matching.some((plot) => plot.profileId !== lead.profileId),
  };
}

export function resolveCycleDraft(
  draft: CycleDraft,
  options: {
    item?: Item;
    plots?: ReturnType<typeof plotCycleDefaults>;
    quotes?: Pick<CycleInput, 'seedBid' | 'seedAsk' | 'blockBid' | 'fuelAsk' | 'foodAsk'>;
    community?: boolean;
  } = {},
) {
  const { item, plots, quotes, community = false } = options;
  const rarity = draft.rarity ?? item?.rarity;
  const maxFruit = item?.maxFruit;
  const tier = harvestTier(item);
  const estimate = community && tier !== 'Conflicting farmability sources';
  const fruit = estimate ? communityHarvestMean(maxFruit) : undefined;
  const standardRarity = rarity !== undefined && rarity >= 1 && rarity <= 99;
  const catalogBlockEstimate = Boolean(item?.blockSource && item.spliceSource && fruit !== undefined);
  const ordinaryBreakEstimate = item?.ordinaryBreakEstimate ?? catalogBlockEstimate;
  const seededBreaks =
    item?.seedDrop !== 'never' &&
    (item?.seedDrop === 'guide' ||
      item?.seedDrop === 'documented' ||
      (ordinaryBreakEstimate && maxFruit !== undefined && standardRarity));
  const direct =
    item?.seedDrop === 'never'
      ? 0
      : estimate && maxFruit !== undefined
        ? communityDirectSeedChance(rarity)
        : undefined;
  const seed = item?.seedDrop === 'never' ? 0 : estimate && seededBreaks ? 0.25 : undefined;
  const returnRate = estimate && seededBreaks ? 1 / 12 : undefined;
  const gems = estimate && seededBreaks && standardRarity ? rarity / (rarity > 30 ? 9 : 13.5) : undefined;
  const hits =
    draft.hits ??
    (draft.tool === 'pickaxe'
      ? item?.pickaxeHits
      : !draft.tool || draft.tool === 'fist' || draft.tool === 'rayman'
        ? item?.hits
        : undefined);
  const assumedPunchRate = hits !== undefined && draft.bpm === undefined && draft.pps === undefined;
  const estimatedFields = [
    draft.fruit === undefined && fruit !== undefined ? 'mean fruit' : '',
    draft.direct === undefined && direct !== undefined && direct > 0 ? 'rarity-based direct seed chance' : '',
    draft.seed === undefined && seed !== undefined && seed > 0 ? 'break seed chance' : '',
    draft.returnRate === undefined && returnRate !== undefined ? 'baseline block return' : '',
    draft.harvestGems === undefined && gems !== undefined ? 'base gems per tree' : '',
    draft.breakGems === undefined && gems !== undefined ? 'base gems per break' : '',
  ].filter(Boolean);

  const input: CycleInput = {
    ...draft,
    partialProjection: estimate,
    communityEquipment: estimate && seededBreaks,
    capacity: draft.capacity ?? plots?.capacity ?? draft.trees,
    target: draft.target ?? draft.trees,
    loose: draft.loose ?? plots?.loose ?? 0,
    rarity,
    growSeconds: draft.growSeconds ?? catalogGrowthSeconds(item, rarity),
    hits,
    pps: draft.pps ?? (assumedPunchRate ? planningPunchesPerSecond : undefined),
    fruit: draft.fruit ?? fruit,
    direct: draft.direct ?? direct,
    seed: draft.seed ?? seed,
    returnRate: draft.returnRate ?? returnRate,
    harvestGems: draft.harvestGems ?? gems,
    breakGems: draft.breakGems ?? gems,
    seedBid: draft.seedBid ?? quotes?.seedBid,
    seedAsk: draft.seedAsk ?? quotes?.seedAsk,
    blockBid: draft.blockBid ?? quotes?.blockBid,
    fuelAsk: draft.fuelAsk ?? quotes?.fuelAsk,
    foodAsk: draft.foodAsk ?? quotes?.foodAsk,
  };
  const usesBlockSource =
    estimate &&
    seededBreaks &&
    item?.ordinaryBreakEstimate === undefined &&
    item?.seedDrop === undefined &&
    catalogBlockEstimate &&
    (draft.seed === undefined || draft.returnRate === undefined);
  return { input, estimatedFields, maxFruit, tier, assumedPunchRate, usesBlockSource };
}
