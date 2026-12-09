import icons from '@/data/equipment-icons.json';
import { Sprite } from './ui';

export type EquipmentId = keyof typeof icons;

const equipmentByName = new Map(
  (Object.keys(icons) as EquipmentId[]).flatMap<[string, EquipmentId]>((id) => [
    [id, id],
    [icons[id].name.toLowerCase(), id],
  ]),
);

export function equipmentId(nameOrId: string) {
  return equipmentByName.get(nameOrId.trim().toLowerCase().replaceAll('–', '-'));
}

export function EquipmentIcon({ id, decorative = false }: { id: EquipmentId; decorative?: boolean }) {
  return <Sprite item={icons[id]} decorative={decorative} />;
}
