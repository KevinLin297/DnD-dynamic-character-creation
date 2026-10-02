export type AbilityName =
  | "str"
  | "dex"
  | "con"
  | "int"
  | "wis"
  | "cha";

export type InfoLocation = {
  id: string;
  clientId: string;
  name: string;
  relation: string;
  background: string;
};

export const spellLevels = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
export type SpellLevel = (typeof spellLevels)[number];
export type SpellSlots = Record<SpellLevel, number>;

export type InventoryItem = {
  id: string;
  clientId: string;
  name: string;
  item_type: string;
  str_modifier: number;
  dex_modifier: number;
  con_modifier: number;
  int_modifier: number;
  wis_modifier: number;
  cha_modifier: number;
  effectiveness: number;
};

export type Skill = {
  id: string;
  clientId: string;
  name: string;
  description: string;
};

type SharedInfo = {
  id: string;
  name: string;
  gender: string;
  physical_description: string;
  background: string;
  image_url: string;
  image_path: string;
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
  current_hp: number;
  max_hp: number;
  level: number;
  alignment: string;
  classes: string[];
  titles: string[];
  races: string[];
  statuses: string[];
  spell_slots: SpellSlots;
  locations: InfoLocation[];
  inventory: InventoryItem[];
  skills: Skill[];
};

export type PlayerInfo = SharedInfo;

export const npcTypeOptions = [
  "Non-Player Enemy",
  "Non-Player Neutral",
  "Non-Player Ally",
] as const;

export type NpcType = (typeof npcTypeOptions)[number];
export type NpcInfo = SharedInfo & { type: NpcType };
export type EditableInfo = PlayerInfo | NpcInfo;
export type PlayEntityKind = 'players' | 'npcs';

export type PlayAction =
  | { type: 'damage'; amount: number }
  | { type: 'heal'; amount: number }
  | { type: 'add_status'; status: string }
  | { type: 'remove_status'; status: string }
  | { type: 'use_spell_slot'; level: SpellLevel }
  | { type: 'restore_spell_slot'; level: SpellLevel }
  | { type: 'deal_damage'; targetKind: PlayEntityKind; targetId: string; amount: number };

export type PlayState = Pick<EditableInfo, 'id' | 'current_hp' | 'max_hp' | 'statuses' | 'spell_slots'> & {
  kind: PlayEntityKind;
};

export type PlayerField =
  | "name"
  | "gender"
  | "physical_description"
  | "background"
  | "image_url"
  | "image_path"
  | "current_hp"
  | "max_hp"
  | "level"
  | "alignment";

export type NpcField = PlayerField | "type";

type SharedAction =
  | { type: "SET_ABILITY"; ability: AbilityName; value: number }
  | { type: "ADD_LIST_ITEM"; field: "classes" | "races" | "titles" | "statuses"; value: string }
  | { type: "REMOVE_LIST_ITEM"; field: "classes" | "races" | "titles" | "statuses"; index: number }
  | { type: "SET_SPELL_SLOT"; level: SpellLevel; value: number }
  | { type: "ADD_LOCATION"; location: InfoLocation }
  | { type: "UPDATE_LOCATION"; location: InfoLocation }
  | { type: "REMOVE_LOCATION"; clientId: string }
  | { type: "ADD_ITEM"; item: InventoryItem }
  | { type: "UPDATE_ITEM"; item: InventoryItem }
  | { type: "REMOVE_ITEM"; clientId: string }
  | { type: "ADD_SKILL"; skill: Skill }
  | { type: "REMOVE_SKILL"; clientId: string }
  | { type: "RESET" };

export type PlayerAction =
  | SharedAction
  | { type: "SET_FIELD"; field: PlayerField; value: string | number }
  | { type: "REPLACE"; info: PlayerInfo };

export type NpcAction =
  | SharedAction
  | { type: "SET_FIELD"; field: NpcField; value: string | number }
  | { type: "REPLACE"; info: NpcInfo };

const emptySharedInfo: SharedInfo = {
  id: "0",
  name: "",
  gender: "",
  physical_description: "",
  background: "",
  image_url: "",
  image_path: "",
  str: 0,
  dex: 0,
  con: 0,
  int: 0,
  wis: 0,
  cha: 0,
  current_hp: 0,
  max_hp: 0,
  level: 0,
  alignment: "",
  classes: [],
  titles: [],
  races: [],
  statuses: [],
  spell_slots: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0, '7': 0, '8': 0, '9': 0 },
  locations: [],
  inventory: [],
  skills: [],
};

export function createEmptyPlayer(): PlayerInfo {
  return {
    ...emptySharedInfo,
    classes: [], titles: [], races: [], statuses: [], locations: [], inventory: [], skills: [],
    spell_slots: { ...emptySharedInfo.spell_slots },
  };
}

export function createEmptyNpc(): NpcInfo {
  return { ...createEmptyPlayer(), type: "Non-Player Neutral" };
}

export const classOptions = [
  { value: "Barbarian", label: "Barbarian" },
  { value: "Bard", label: "Bard" },
  { value: "Cleric", label: "Cleric" },
  { value: "Druid", label: "Druid" },
  { value: "Fighter", label: "Fighter" },
  { value: "Monk", label: "Monk" },
  { value: "Paladin", label: "Paladin" },
  { value: "Ranger", label: "Ranger" },
  { value: "Rogue", label: "Rogue" },
  { value: "Sorcerer", label: "Sorcerer" },
  { value: "Warlock", label: "Warlock" },
  { value: "Wizard", label: "Wizard" },
];
