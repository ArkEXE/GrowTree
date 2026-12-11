import type { Item } from '@/domain/model';

export type PlanNode = { id: string; trees: number; fromStock: number; toBuy: number; children: PlanNode[] };

export type RecipeNode = {
  id: string;
  plan?: PlanNode;
  issue?: string;
  children: RecipeNode[];
};

export function recipeTree(items: ReadonlyMap<string, Item>, root: string, plan?: PlanNode): RecipeNode {
  const path = new Set<string>();
  let visits = 0;
  function expand(id: string, plan?: PlanNode): RecipeNode {
    const node: RecipeNode = { id, plan, children: [] };
    if (path.has(id)) return { ...node, issue: 'Recipe cycle' };
    if (++visits > 500 || path.size >= 40) return { ...node, issue: 'Expansion limit reached' };
    const recipe = items.get(id)?.recipe;
    if (!recipe) return node;
    path.add(id);
    node.children = recipe.map((ingredient, index) => expand(ingredient, plan?.children[index]));
    path.delete(id);
    return node;
  }
  return expand(root, plan);
}
export type CollectionMassingTarget = {
  itemId: string;
  trees: number;
  reservedSeeds: number;
};

export function massingCost(
  plan: { expense: number; unpriced: number },
  batchCosts: Iterable<number | undefined>,
) {
  let knownConsumables = 0;
  let unpricedBatches = 0;
  for (const cost of batchCosts) {
    if (cost === undefined) unpricedBatches++;
    else knownConsumables += cost;
  }
  return {
    knownConsumables,
    unpricedBatches,
    total: plan.unpriced || unpricedBatches ? undefined : plan.expense + knownConsumables,
  };
}

export function planMass(
  items: Item[],
  root: string,
  amount: number,
  output: 'seed' | 'tree',
  options: {
    owned: Record<string, number>;
    reservation?: Pick<CollectionMassingTarget, 'itemId' | 'reservedSeeds'>;
    buy: Set<string>;
    recovery: Record<string, number>;
    ask: (id: string) => number | undefined;
  },
) {
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > 1e6)
    throw new Error('Enter a whole target from 0 to 1,000,000.');
  const catalog = new Map(items.map((i) => [i.id, i]));
  const owned = { ...options.owned };
  if (options.reservation) {
    const { itemId, reservedSeeds } = options.reservation;
    owned[itemId] = Math.max(0, (owned[itemId] ?? 0) - reservedSeeds);
  }
  const purchases = new Map<string, number>(),
    plantings = new Map<string, number>();
  const seedBatches = new Map<string, { trees: number; requiredSeeds: number; growSeconds?: number }>();
  const dependencies = new Map<string, Set<string>>();
  const warnings = new Set<string>();
  let visits = 0;
  function visit(
    id: string,
    need: number,
    type: 'seed' | 'tree',
    path: Set<string>,
  ): { node: PlanNode; seconds: number | undefined } {
    if (path.has(id)) throw new Error('Recipe cycle detected at ' + (catalog.get(id)?.name ?? id));
    if (++visits > 10000 || path.size > 100 || need > 1e9)
      throw new Error('Recipe expansion exceeds the planning limit.');
    const item = catalog.get(id);
    const fromStock = Math.min(owned[id] ?? 0, need);
    owned[id] = (owned[id] ?? 0) - fromStock;
    const remaining = need - fromStock;
    const node: PlanNode = { id, trees: type === 'tree' ? need : 0, fromStock, toBuy: 0, children: [] };
    if (!remaining) return { node, seconds: 0 };
    const rate = options.recovery[id];
    if (options.buy.has(id) || !item?.recipe || (type === 'seed' && !(rate > 0))) {
      node.toBuy = remaining;
      purchases.set(id, (purchases.get(id) ?? 0) + remaining);
      if (!options.buy.has(id))
        warnings.add(
          (item?.name ?? id) + ': recipe or calibrated loose-seed yield unavailable. Purchase assumed.',
        );
      return { node, seconds: 0 };
    }
    const trees = type === 'tree' ? remaining : Math.ceil(remaining / rate);
    node.trees = type === 'tree' ? need : trees;
    plantings.set(id, (plantings.get(id) ?? 0) + trees);
    const visited = new Set(path).add(id);
    const steps = item.recipe.map((ingredient) => visit(ingredient, trees, 'seed', visited));
    node.children = steps.map((s) => s.node);
    const edges = dependencies.get(id) ?? new Set<string>();
    for (const child of node.children) if (child.children.length) edges.add(child.id);
    dependencies.set(id, edges);
    const grow = type === 'seed' ? item.growSeconds : 0;
    if (type === 'seed') {
      const batch = seedBatches.get(id);
      seedBatches.set(id, {
        trees: (batch?.trees ?? 0) + trees,
        requiredSeeds: (batch?.requiredSeeds ?? 0) + remaining,
        growSeconds: grow,
      });
    }
    if (grow === undefined) warnings.add(item.name + ': growth time unavailable.');
    return {
      node,
      seconds:
        grow === undefined || steps.some((s) => s.seconds === undefined)
          ? undefined
          : grow + Math.max(...steps.map((s) => s.seconds ?? 0)),
    };
  }
  const { node, seconds } = visit(root, amount, output, new Set());
  let expense = 0,
    unpriced = 0;
  for (const [id, n] of purchases) {
    const price = options.ask(id);
    if (price === undefined) unpriced += n;
    else expense += price * n;
  }
  const order = new Set<string>();
  function orderStep(id: string) {
    if (order.has(id)) return;
    for (const child of dependencies.get(id) ?? []) orderStep(child);
    order.add(id);
  }
  for (const id of plantings.keys()) orderStep(id);
  return {
    node,
    seconds,
    purchases,
    plantings: new Map([...order].map((id) => [id, plantings.get(id)!])),
    seedBatches,
    finalSeedsToPlant: output === 'tree' ? node.fromStock + node.toBuy : 0,
    warnings: [...warnings],
    expense,
    unpriced,
  };
}
