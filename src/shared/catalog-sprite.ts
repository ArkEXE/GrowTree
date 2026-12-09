import type { Item } from '@/domain/model';
import manifest from '@/data/catalog-icons.json';

const records: Readonly<Partial<Record<string, readonly (number | string)[]>>> = manifest;

export function catalogSprite(item: Pick<Item, 'name' | 'parentId' | 'itemIcon'>) {
  if (item.itemIcon) return item.itemIcon;
  const storedName = item.name.trim().toLowerCase();
  const name = storedName === "stylin' dress (disambiguation)" ? "stylin' dress" : storedName;
  if (!Object.hasOwn(records, name)) return;
  const entry = records[name];
  if (!entry) return;
  const [parentId, source] = entry;
  if (typeof parentId !== 'number' || typeof source !== 'string') return;
  if (item.parentId !== undefined && item.parentId !== parentId) return;
  return { path: '/catalog-sprites/' + parentId + '.png', source };
}
