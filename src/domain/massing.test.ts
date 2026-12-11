import { describe, expect, it } from 'vitest';
import { starterCatalog } from '@/data/catalog';
import { planMass } from './massing';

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
  });
});
