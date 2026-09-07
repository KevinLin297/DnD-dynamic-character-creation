export type AbilityName =
  | "str"
  | "dex"
  | "con"
  | "int"
  | "wis"
  | "cha";

export type CharacterLocation = {
  id: string;
  clientId: string;
  name: string;
  relation: string;
  background: string;
};

export type CharacterInfo = {
  id: string;
  name: string;
  gender: string;
  type: string;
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
  locations: CharacterLocation[];
};

export type characterInfo = CharacterInfo;

export type CharacterField =
  | "name"
  | "gender"
  | "type"
  | "physical_description"
  | "background"
  | "image_url"
  | "image_path"
  | "hp"
  | "level"
  | "alignment";

export type CharacterAction =
  | {
      type: "SET_FIELD";
      field: CharacterField;
      value: string | number;
    }
  | {
      type: "SET_ABILITY";
      ability: AbilityName;
      value: number;
    }
  | {
      type: "ADD_LIST_ITEM";
      field: "classes" | "races" | "titles";
      value: string;
    }
  | {
      type: "REMOVE_LIST_ITEM";
      field: "classes" | "races" | "titles";
      index: number;
    }
  | {
      type: "ADD_LOCATION";
      location: CharacterLocation;
    }
  | {
      type: "UPDATE_LOCATION";
      location: CharacterLocation;
    }
  | {
      type: "REMOVE_LOCATION";
      clientId: string;
    }
  | {
      type: "REPLACE";
      character: CharacterInfo;
    }
  | {
      type: "RESET";
    };

export function createEmptyChar(): CharacterInfo {
  return {
    id: "0",
    name: "",
    gender: "",
    type: "Player",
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