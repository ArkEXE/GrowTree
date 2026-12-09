import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { catalogSchema, isBrowsableCatalogItem, stateSchema } from '@/domain/model';
import { bundledCatalogVersion, initialState, starterCatalog, withBundledCatalog } from '@/data/catalog';
import splicable from '@/data/splicable.json';
import { importFarms, exportFarms, importQuotes } from '@/storage/transfers';
import { ItemName } from '@/shared/ui';

const first = starterCatalog[0];
it('validates the catalog snapshot and duplicate records', () => {
  expect(starterCatalog.filter((i) => i.rsp)).toHaveLength(253);
  expect(catalogSchema.safeParse([...starterCatalog, first]).success).toBe(false);
});
it('loads game items from the source category and skips wiki index and user pages', () => {
  const items = new Map(starterCatalog.map((i) => [i.name.toLowerCase(), i]));
  expect(splicable.entries).toHaveLength(1175);
  const paths = new Map(starterCatalog.filter((i) => i.source).map((i) => [i.source, i]));
  for (const [name, path] of splicable.entries) {
    if (!isBrowsableCatalogItem('wiki-page:' + decodeURIComponent(path.slice(3)))) {
      expect(items.has(name.trim().toLowerCase())).toBe(false);
      continue;
    }
    const entry = items.get(name.trim().toLowerCase()) ?? paths.get('https://growtopiawiki.com' + path);
    expect(entry?.spliceSource, name).toBe(splicable.source);
  }
  expect(items.get('door')).toMatchObject({ rsp: false, recipeSource: expect.stringContaining('Recipe_T1') });
  const ids = new Map(starterCatalog.map((i) => [i.id, i.name]));
  expect(items.get('door')?.recipe?.map((id) => ids.get(id))).toEqual(['Dirt', 'Cave Background']);
  expect(items.get('dirt')).toMatchObject({ rsp: false, seedDrop: 'guide' });
  expect(items.get('card block - spade')?.seedDrop).toBe('documented');
  expect(starterCatalog.filter((i) => i.recipe).length).toBeGreaterThan(750);
});
it('adds bundled data to an old workspace and resolves recipes to existing IDs', () => {
  const oldDirt = { id: 'owned-dirt', name: 'Dirt', rsp: false, rarity: 1, hits: 4 };
  const legacy = stateSchema.parse({
    ...initialState,
    catalogVersion: undefined,
    items: [oldDirt],
    worlds: [{ id: 'w', name: 'Original', capacity: 100, tags: '', notes: '' }],
    plots: [{ id: 'p', worldId: 'w', itemId: oldDirt.id, trees: 13, seeds: 2, blocks: 5, notes: '' }],
  });
  const upgraded = withBundledCatalog(legacy);
  expect(upgraded.catalogVersion).toBe(bundledCatalogVersion);
  expect(upgraded.plots).toEqual(legacy.plots);
  expect(upgraded.items.filter((i) => i.name === 'Dirt')).toEqual([
    expect.objectContaining({ ...oldDirt, seedDrop: 'guide' }),
  ]);
  expect(upgraded.items.find((i) => i.name === 'Door')?.recipe).toContain(oldDirt.id);
  expect(withBundledCatalog(upgraded)).toBe(upgraded);
});
it('uses a parent block image and flags an unavailable item sprite', () => {
  const source = 'https://example.com';
  const seedIcon = { path: '/sprites/seed.png', source };
  const item = { ...first, seedIcon, itemIcon: { path: '/sprites/block.png', source } };
  const html = renderToStaticMarkup(createElement(ItemName, { item }));
  expect(html).toContain('/sprites/block.png');
  expect(html).not.toContain('/sprites/seed.png');
  expect(
    renderToStaticMarkup(
      createElement(ItemName, { item: { ...first, name: 'Unverified test item', seedIcon } }),
    ),
  ).toContain('Item sprite unavailable');
});
it('round-trips quoted farm notes and rejects a duplicate bulk import', () => {
  const input =
    'world,capacity,itemId,trees,seeds,blocks,notes\r\nA,100,' + first.id + ',42,2,1,"A plot, with notes"';
  const saved = stateSchema.parse(importFarms(initialState, input));
  expect(saved.plots[0].notes).toBe('A plot, with notes');
  const copied = stateSchema.parse(importFarms(initialState, exportFarms(saved)));
  expect(copied.plots[0]).toMatchObject({ trees: 42, seeds: 2, blocks: 1, notes: 'A plot, with notes' });
  expect(() => importFarms(saved, exportFarms(saved))).toThrow(/identical/);
});
it('de-duplicates identical dated CSV offers without merging their sides', () => {
  const header = 'itemId,kind,side,offer,at,source\n';
  const bid = first.id + ',seed,bid,200/WL,2026-12-01T00:00:00Z,Example';
  const state = importQuotes(initialState, header + [bid, bid, bid.replace(',bid,', ',ask,')].join('\n'));
  expect(state.quotes.map((q) => [q.side, q.wl])).toEqual([
    ['bid', 0.005],
    ['ask', 0.005],
  ]);
});

it('normalizes numeric CSV fields before identifying duplicate plot rows', () => {
  const header = 'world,capacity,itemId,trees,seeds,blocks\n';
  const firstRow = 'EXAMPLE,100,' + first.id + ',5,0,0';
  const equivalentRow = 'example,100,' + first.id + ',05,0,0';
  expect(() => importFarms(initialState, header + firstRow + '\n' + equivalentRow)).toThrow(/Duplicate plot/);
});
