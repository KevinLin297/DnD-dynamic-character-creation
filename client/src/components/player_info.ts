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
  hp: number;
  level: number;
  alignment: string;
  classes: string[];
  titles: string[];
  races: string[];
  locations: InfoLocation[];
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

export type PlayerField =
  | "name"
  | "gender"
  | "physical_description"
  | "background"
  | "image_url"
  | "image_path"
  | "hp"
  | "level"
  | "alignment";

export type NpcField = PlayerField | "type";

type SharedAction =
  | { type: "SET_ABILITY"; ability: AbilityName; value: number }
  | { type: "ADD_LIST_ITEM"; field: "classes" | "races" | "titles"; value: string }
  | { type: "REMOVE_LIST_ITEM"; field: "classes" | "races" | "titles"; index: number }
  | { type: "ADD_LOCATION"; location: InfoLocation }
  | { type: "UPDATE_LOCATION"; location: InfoLocation }
  | { type: "REMOVE_LOCATION"; clientId: string }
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
  hp: 0,
  level: 0,
  alignment: "",
  classes: [],
  titles: [],
  races: [],
  locations: [],
};

export function createEmptyPlayer(): PlayerInfo {
  return { ...emptySharedInfo, classes: [], titles: [], races: [], locations: [] };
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
