import { describe, expect, it } from 'vitest';
import { starterCatalog } from '@/data/catalog';
import { communityRoutes } from '@/data/community-massing';
import { massingCost, planMass, recipeTree, type RecipeNode } from './massing';

it('adds batch consumables to seed purchases while preserving missing and free prices', () => {
  expect(massingCost({ expense: 5, unpriced: 0 }, [2, 0]).total).toBe(7);
  expect(massingCost({ expense: 0, unpriced: 0 }, []).total).toBe(0);
  expect(massingCost({ expense: 0, unpriced: 1 }, [0]).total).toBeUndefined();
  expect(massingCost({ expense: 5, unpriced: 0 }, [2, undefined])).toEqual({
    knownConsumables: 2,
    unpricedBatches: 1,
    total: undefined,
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
    expect([...p.plantings]).toEqual([
      [b.id, 4],
      [a.id, 2],
    ]);
    expect([...p.seedBatches]).toEqual([[b.id, { trees: 4, requiredSeeds: 2, growSeconds: 30 }]]);
    const seedPlan = planMass(items, a.id, 2, 'seed', options);
    expect(seedPlan.node.trees).toBe(4);
    expect(seedPlan.seedBatches.get(a.id)).toMatchObject({ trees: 4, requiredSeeds: 2 });
    expect(seedPlan.finalSeedsToPlant).toBe(0);
  });
  it('rejects cyclic recipes', () => {
    expect(() => planMass([{ ...a, recipe: [a.id, b.id] }, b], a.id, 2, 'tree', options)).toThrow(/cycle/i);
    const tree = recipeTree(new Map([[a.id, { ...a, recipe: [a.id, b.id] }]]), a.id);
    expect(tree.children[0].issue).toBe('Recipe cycle');
  });
  it('shows the ingredients behind an uncalibrated purchase without assigning quantities to them', () => {
    const plan = planMass(items, a.id, 2, 'tree', { ...options, recovery: {} });
    const tree = recipeTree(new Map(items.map((item) => [item.id, item])), a.id, plan.node);
    expect(tree.children[0].plan?.toBuy).toBe(2);
    expect(tree.children[0].children.map((node) => [node.id, node.plan])).toEqual([
      [d.id, undefined],
      [d.id, undefined],
    ]);
  });
  it.each(Object.entries(communityRoutes))(
    'connects %s community purchases to catalog recipes',
    (name, route) => {
      const target = starterCatalog.find((item) => item.name === name);
      expect(target).toBeDefined();
      const byId = new Map(starterCatalog.map((item) => [item.id, item]));
      const tree = recipeTree(byId, target!.id);
      function names(node: RecipeNode): (string | undefined)[] {
        return [byId.get(node.id)?.name, ...node.children.flatMap(names)];
      }
      expect(names(tree)).toEqual(expect.arrayContaining(route.buy));
    },
  );
  it('plans the remaining planted trees without spending seeds already counted by Collection', () => {
    const owned = { [a.id]: 8, [b.id]: 3 };
    const reservation = { itemId: a.id, reservedSeeds: 8 };
    const plan = planMass(items, a.id, 3, 'tree', { ...options, owned, reservation });
    expect(plan.node.fromStock).toBe(0);
    expect(plan.plantings.get(a.id)).toBe(3);
    expect(plan.node.children[0].fromStock).toBe(3);
    expect(owned).toEqual({ [a.id]: 8, [b.id]: 3 });

    const purchase = planMass(items, a.id, 3, 'tree', {
      ...options,
      owned,
      reservation,
      buy: new Set([a.id]),
    });
    expect(purchase.purchases.get(a.id)).toBe(3);
    expect(purchase.finalSeedsToPlant).toBe(3);
    expect(purchase.seedBatches.size).toBe(0);

    const mixed = planMass(items, a.id, 9, 'tree', { ...options, owned });
    expect(mixed.plantings.get(a.id)).toBe(1);
    expect(mixed.finalSeedsToPlant).toBe(8);
  });
});
