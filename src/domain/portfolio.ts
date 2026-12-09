import { project } from '@/domain/cycle';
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
    const result = () => {
      if (!inputs || !item || !world) return;
      try {
        return project({
          rarity: item.rarity,
          hits:
            inputs.tool === 'pickaxe'
              ? item.pickaxeHits
              : !inputs.tool || inputs.tool === 'fist'
                ? item.hits
                : undefined,
          growSeconds: item.growSeconds,
          seedBid: prices(p.itemId, 'seed', 'bid')?.wl,
          seedAsk: prices(p.itemId, 'seed', 'ask')?.wl,
          blockBid: prices(p.itemId, 'block', 'bid')?.wl,
          fuelAsk: prices('fuel', 'consumable', 'ask')?.wl,
          foodAsk: typeof inputs.food === 'string' ? prices(inputs.food, 'consumable', 'ask')?.wl : undefined,
          ...inputs,
          trees: p.trees,
          target: p.trees,
          capacity: world.capacity - (used.get(p.worldId) ?? 0) + p.trees,
        });
      } catch {
        return;
      }
    };
    return { plot: p, world, item, result: result() };
  });
}
