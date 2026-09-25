import type { EditableInfo, InfoLocation, NpcInfo, PlayerInfo } from '../components/player_info';

type PlaceholderKind = 'players' | 'npcs';

const placeholderCharacter: NpcInfo = {
  id: '0',
  name: 'Mara Stonepath',
  type: 'Non-Player Neutral',
  gender: 'non-binary',
  physical_description: 'A practical traveler in a weathered green cloak, carrying a well-used pack and a sturdy walking staff.',
  background: 'Mara is a dependable caravan guide who learned to protect travelers and map safe roads between distant settlements.',
  image_url: '',
  image_path: '',
  str: 14,
  dex: 12,
  con: 14,
  int: 10,
  wis: 13,
  cha: 10,
  hp: 12,
  level: 1,
  alignment: 'true neutral',
  classes: ['Fighter'],
  titles: ['Caravan Guide'],
  races: ['Human'],
  locations: [{
    id: '',
    clientId: 'placeholder-stonebridge',
    name: 'Stonebridge',
    relation: 'Home',
    background: 'A busy river crossing where Mara organizes caravans and helps stranded travelers.',
  }],
};

function copyLocations(locations: InfoLocation[]): InfoLocation[] {
  return locations.map((location) => ({ ...location }));
}

export function copyCharacterInfo<T extends EditableInfo>(info: T): T {
  return {
    ...info,
    classes: [...info.classes],
    titles: [...info.titles],
    races: [...info.races],
    locations: copyLocations(info.locations),
  };
}

function hasValue(value: unknown): boolean {
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number') return value !== 0;
  if (Array.isArray(value)) return value.length > 0;
  return value !== undefined && value !== null;
}

export function createPlaceholderCharacter(info: PlayerInfo, kind: 'players'): PlayerInfo;
export function createPlaceholderCharacter(info: NpcInfo, kind: 'npcs'): NpcInfo;
export function createPlaceholderCharacter(info: EditableInfo, kind: PlaceholderKind): EditableInfo;
export function createPlaceholderCharacter(info: EditableInfo, kind: PlaceholderKind): EditableInfo {
  const fallback = copyCharacterInfo(placeholderCharacter) as EditableInfo & { type?: NpcInfo['type'] };
  if (kind === 'players') delete fallback.type;

  const supplied = copyCharacterInfo(info) as EditableInfo & { type?: NpcInfo['type'] };
  for (const key of Object.keys(supplied) as (keyof typeof supplied)[]) {
    if (hasValue(supplied[key])) {
      Object.assign(fallback, { [key]: supplied[key] });
    }
  }

  return copyCharacterInfo(fallback);
}
