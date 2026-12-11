import type { z } from 'zod';
import {
  catalogSchema,
  isBrowsableCatalogItem,
  itemSchema,
  stateSchema,
  type Item,
  type State,
} from '@/domain/model';
import rsp from './rsp.json';
import splicable from './splicable.json';
import farmable from './farmable.json';
import recipes from './splice-recipes.json';
import farmingFacts from './farming-facts.json';
import wikiRarity from './wiki-rarity.json';
import wikiBlocks from './wiki-blocks.json';

export const rspSource = 'https://growtopiawiki.com/index.php?title=Rare_Seed_Pack&oldid=250170';
export const bundledCatalogVersion = 'growtopia-wiki-2026-12-11';
export const raritySource = 'https://growtopiawiki.com/index.php?title=Items_By_Rarity&oldid=250059';
const blockSource = 'https://growtopiawiki.com/w/Category:Blocks';
const members = rsp.map(([name, rarity], index) => ({
  id: 'rsp-250170-' + (index + 1),
  name: String(name),
  rarity,
  rsp: true,
  source: rspSource,
}));
const facts = [
  {
    name: 'Bathtub',
    hits: 15,
    pickaxeHits: 12,
    regenerationSeconds: 5,
    growSeconds: 2587,
    ingredients: ['Toilet', 'White Block'],
  },
  {
    name: 'Toilet',
    hits: 10,
    pickaxeHits: 8,
    regenerationSeconds: 5,
    growSeconds: 553,
    ingredients: ['Crappy Sign', 'Brown Block'],
  },
  {
    name: 'White Block',
    hits: 8,
    pickaxeHits: 6,
    regenerationSeconds: 8,
    growSeconds: 396,
    ingredients: ['Bricks', 'Mushroom'],
  },
  {
    name: 'Black Block',
    hits: 8,
    pickaxeHits: 6,
    regenerationSeconds: 8,
    growSeconds: 184,
    ingredients: ['Bricks', 'Cave Background'],
  },
  {
    name: 'Bricks',
    hits: 5,
    pickaxeHits: 4,
    regenerationSeconds: 8,
    growSeconds: 117,
    ingredients: ['Rock', 'Grass'],
  },
  {
    name: 'Pepper Tree',
    hits: 4,
    pickaxeHits: 3,
    regenerationSeconds: 5,
    growSeconds: 105233,
    ingredients: ['Palm Tree', 'Apple'],
  },
];
const byName = new Map<string, z.input<typeof itemSchema>>(
  members.map((item) => [item.name, { ...item, rarity: Number(item.rarity) }]),
);
for (const fact of facts) {
  for (const name of [fact.name, ...fact.ingredients]) {
    if (!byName.has(name))
      byName.set(name, { id: 'wiki-' + name.toLowerCase().replaceAll(' ', '-'), name, rsp: false });
  }
  const { name, ingredients, ...mechanics } = fact;
  const [left, right] = ingredients.map((ingredient) => byName.get(ingredient)!.id);
  const source = 'https://growtopiawiki.com/w/' + name.replaceAll(' ', '_');
  byName.set(name, {
    ...byName.get(name)!,
    ...mechanics,
    mechanicsSource: source,
    itemPage: source,
    recipe: [left, right],
    recipeSource: source,
  });
}
const wikiOrigin = 'https://growtopiawiki.com';
const keys = new Map([...byName.keys()].map((name) => [name.toLowerCase(), name]));
const wikiPaths = new Map<string, z.input<typeof itemSchema>>();
function sourcedItem(name: string, path: string): z.input<typeof itemSchema> {
  name = name.trim();
  const key = keys.get(name.toLowerCase()) ?? name;
  const wikiPath = decodeURIComponent(path).split('#')[0];
  const itemPage = wikiOrigin + path.split('#')[0];
  const existing = byName.get(key) ?? wikiPaths.get(wikiPath);
  if (existing) {
    if (!existing.source) {
      existing.source = wikiOrigin + path;
    }
    keys.set(name.toLowerCase(), existing.name);
    wikiPaths.set(wikiPath, existing);
    existing.itemPage ??= itemPage;
    return existing;
  }
  const item = {
    id: 'wiki-page:' + wikiPath.slice(3),
    name,
    rsp: false,
    source: wikiOrigin + path,
    itemPage,
  };
  keys.set(name.toLowerCase(), name);
  byName.set(key, item);
  wikiPaths.set(wikiPath, item);
  return item;
}
for (const [name, path] of splicable.entries) {
  if (isBrowsableCatalogItem('wiki-page:' + decodeURIComponent(path.slice(3)))) {
    const itemName = name === "Stylin' Dress (disambiguation)" ? "Stylin' Dress" : name;
    sourcedItem(itemName, path).spliceSource = splicable.source;
  }
}
for (const [name, path] of farmable.entries) {
  const item = sourcedItem(name, path);
  item.farmabilitySource = farmable.source;
  item.seedDrop = 'guide';
  item.seedDropSource = farmable.source;
}
type PageLink = [string, string];
for (const [output, ingredients, guide] of recipes as [PageLink, [PageLink, PageLink], string][]) {
  const item = sourcedItem(...output);
  const source = wikiOrigin + guide;
  if (!item.recipe) {
    const [left, right] = ingredients.map((link) => sourcedItem(...link).id);
    item.recipe = [left, right];
    item.recipeSource = source;
  }
  item.spliceSource ??= source;
}
const basicSeedSource = wikiOrigin + '/w/Mass_Producing';
for (const name of [
  'Lava',
  'Dirt',
  'Cave Background',
  'Door',
  'Rock',
  'Bricks',
  'Grass',
  'Glass Pane',
  'Window',
  'Garbage',
  'Wood Block',
]) {
  const item = sourcedItem(name, '/w/' + name.replaceAll(' ', '_'));
  item.seedDrop ??= 'guide';
  item.seedDropSource ??= basicSeedSource;
}
const sharedSeedSource = wikiOrigin + '/w/Glitch_Seeds';
for (const name of ['Card Block - Spade', 'Tangram Block A']) {
  const item = sourcedItem(name, '/w/' + name.replaceAll(' ', '_'));
  item.seedDrop = 'documented';
  item.seedDropSource = sharedSeedSource;
}
const sourcedFarmingFacts: Readonly<Partial<Record<string, Partial<z.input<typeof itemSchema>>>>> =
  farmingFacts;
const rarityByPath: Readonly<Partial<Record<string, number>>> = wikiRarity;
const blockPaths = new Set(wikiBlocks);
export const starterCatalog = catalogSchema.parse(
  [...byName.values()].map((item) => {
    const facts = sourcedFarmingFacts[item.name.toLowerCase()];
    const combined = { ...facts, ...item };
    const path = item.itemPage && decodeURIComponent(item.itemPage.slice(wikiOrigin.length));
    const rarity = path && Object.hasOwn(rarityByPath, path) ? rarityByPath[path] : undefined;
    if (path && blockPaths.has(path)) combined.blockSource = blockSource;
    if (combined.rarity === undefined && rarity !== undefined) {
      combined.rarity = rarity;
      combined.raritySource = raritySource;
    }
    return combined;
  }),
);

export function withBundledCatalog(state: State): State {
  if (state.catalogVersion === bundledCatalogVersion) return state;
  const items = new Map(state.items.map((item) => [item.id, item]));
  const byName = new Map(state.items.map((item) => [item.name.toLowerCase(), item]));
  const byParentId = new Map(
    state.items.filter((item) => item.parentId !== undefined).map((item) => [item.parentId, item]),
  );
  const ids = new Map(
    starterCatalog.map((item) => [
      item.id,
      (items.get(item.id) ?? byName.get(item.name.toLowerCase()) ?? byParentId.get(item.parentId))?.id ??
        item.id,
    ]),
  );
  for (const entry of starterCatalog) {
    const id = ids.get(entry.id)!;
    const saved = items.get(id);
    const recipe = entry.recipe?.map((ingredient) => ids.get(ingredient) ?? ingredient) as Item['recipe'];
    items.set(id, {
      ...entry,
      recipe,
      ...saved,
      id,
      rsp: entry.rsp || !!saved?.rsp,
      source: entry.rsp ? entry.source : (saved?.source ?? entry.source),
    });
  }
  return stateSchema.parse({ ...state, items: [...items.values()], catalogVersion: bundledCatalogVersion });
}
export const initialState: State = {
  version: 1,
  revision: 0,
  items: starterCatalog,
  worlds: [],
  plots: [],
  quotes: [],
  profiles: [],
  logs: [],
  targets: [],
  scenarios: [],
  catalogVersion: bundledCatalogVersion,
};
