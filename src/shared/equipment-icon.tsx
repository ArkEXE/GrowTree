import icons from '@/data/equipment-icons.json';
import { Sprite } from './ui';

export type EquipmentId = keyof typeof icons;

export function EquipmentIcon({ id, decorative = false }: { id: EquipmentId; decorative?: boolean }) {
  return <Sprite item={icons[id]} decorative={decorative} />;
}
