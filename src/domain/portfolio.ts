import { project } from '@/domain/cycle';
import { resolveCycleDraft } from '@/domain/cycle/defaults';
import { profileInputs, type State } from '@/domain/model';
import { quoteIndex } from '@/domain/prices';

export function farmProjections(state: State) {
  const prices = quoteIndex(state.quotes);
  const items = new Map(state.items.map((i) => [i.id, i]));
  const worlds = new Map(state.worlds.map((w) => [w.id, w]));
  const profiles = new Map(state.profiles.map((p) => [p.id, p]));
  const used = new Map<string, number>();
  for (const p of state.plots) used.set(p.worldId, (used.get(p.worldId) ?? 0) + p.trees);
  return state.plots.map((p) => {
    const item = items.get(p.itemId),
      world = worlds.get(p.worldId);
    const inputs = profileInputs(p.profileId ? profiles.get(p.profileId) : undefined, p.itemId);
    const projection = () => {
      if (!item || !world) return;
      try {
        const resolved = resolveCycleDraft(
          {
            ...inputs,
            trees: p.trees,
            capacity: world.capacity - (used.get(p.worldId) ?? 0) + p.trees,
          },
          {
            item,
            community: true,
            quotes: {
              seedBid: prices(p.itemId, 'seed', 'bid')?.wl,
              seedAsk: prices(p.itemId, 'seed', 'ask')?.wl,
              blockBid: prices(p.itemId, 'block', 'bid')?.wl,
              fuelAsk: prices('fuel', 'consumable', 'ask')?.wl,
              foodAsk:
                typeof inputs?.food === 'string' ? prices(inputs.food, 'consumable', 'ask')?.wl : undefined,
            },
          },
        );
        return {
          result: project(resolved.input),
          inputs: resolved.input,
          estimatedFields: resolved.estimatedFields,
          replantTarget: resolved.input.target,
        };
      } catch {
        return;
      }
    };
    return { plot: p, world, item, ...projection() };
  });
}

export const farmRankings = {
  profit: 'Net WL per cycle',
  day: 'Net WL per day',
  hour: 'Net WL per active hour',
  net: 'Net seeds',
  retention: 'Replant coverage',
  activeTotal: 'Longest active time',
} as const;

export function rankFarms(farms: ReturnType<typeof farmProjections>, key: keyof typeof farmRankings) {
  return [...farms].sort((a, b) => {
    const score = (b.result?.[key] ?? -Infinity) - (a.result?.[key] ?? -Infinity);
    return (
      score ||
      (a.world?.name ?? '').localeCompare(b.world?.name ?? '') ||
      (a.item?.name ?? '').localeCompare(b.item?.name ?? '') ||
      a.plot.id.localeCompare(b.plot.id)
    );
  });
}

export function collectionProgress(farms: ReturnType<typeof farmProjections>, treeTarget?: number) {
  const plantedFarms = farms.filter(({ plot }) => plot.trees > 0);
  const worlds = new Set(plantedFarms.map(({ plot }) => plot.worldId)).size;
  const planted = plantedFarms.reduce((total, { plot }) => total + plot.trees, 0);
  const looseSeeds = farms.reduce((total, { plot }) => total + plot.seeds, 0);
  const toPlant = treeTarget === undefined ? undefined : Math.max(0, treeTarget - planted);
  let replantTarget = 0;
  let recovered = 0;
  let coverageKnown = true;
  for (const farm of plantedFarms) {
    if (farm.replantTarget === undefined || farm.result?.recovered === undefined) {
      coverageKnown = false;
      break;
    }
    replantTarget += farm.replantTarget;
    recovered += farm.result.recovered;
  }
  return {
    worlds,
    planted,
    looseSeeds,
    toPlant,
    seedsToAcquire: toPlant === undefined ? undefined : Math.max(0, toPlant - looseSeeds),
    retention: coverageKnown && replantTarget > 0 ? recovered / replantTarget : undefined,
  };
}
