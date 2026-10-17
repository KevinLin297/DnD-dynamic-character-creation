import api from '../../api';
import type { InfoLocation, InventoryItem, PlayEntityKind } from '../components/player_info';
import { copyItemResponse, copyLocationResponse } from '../validation/character';

export async function fetchItemCopy(itemId: string): Promise<InventoryItem> {
  const response = await api.get(`/api/copy/items/${itemId}`);
  return copyItemResponse(response.data);
}

export async function fetchLocationCopy(ownerKind: PlayEntityKind, locationId: string): Promise<InfoLocation> {
  const response = await api.get(`/api/copy/locations/${ownerKind}/${locationId}`);
  return copyLocationResponse(response.data);
}
