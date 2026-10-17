import type { IconType } from 'react-icons';
import { GiBoots, GiBroadsword, GiChestArmor, GiGauntlet, GiGemPendant, GiHammerNails, GiHealthPotion, GiHelmetHeadShot, GiKnapsack, GiLegArmor, GiScrollQuill, GiShield } from 'react-icons/gi';
import type { ItemType } from './player_info';

const icons: Record<ItemType, IconType> = {
  Weapon: GiBroadsword,
  Chestplate: GiChestArmor,
  Gauntlets: GiGauntlet,
  Leggings: GiLegArmor,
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
