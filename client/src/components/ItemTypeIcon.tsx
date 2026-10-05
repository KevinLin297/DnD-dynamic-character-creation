import type { IconType } from 'react-icons';
import { GiBoots, GiBroadsword, GiChestArmor, GiGemPendant, GiHammerNails, GiHealthPotion, GiHelmetHeadShot, GiKnapsack, GiScrollQuill, GiShield } from 'react-icons/gi';
import type { ItemType } from './player_info';

const icons: Record<ItemType, IconType> = {
  Weapon: GiBroadsword,
  Armor: GiChestArmor,
  Shield: GiShield,
  Headwear: GiHelmetHeadShot,
  Footwear: GiBoots,
  Accessory: GiGemPendant,
  Tool: GiHammerNails,
  Consumable: GiHealthPotion,
  'Quest Item': GiScrollQuill,
  Miscellaneous: GiKnapsack,
};

export default function ItemTypeIcon({ type, className = '' }: { type: ItemType; className?: string }) {
  const Icon = icons[type];
  return <Icon className={className} aria-hidden="true" />;
}
