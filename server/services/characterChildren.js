import { supabase } from '../supabaseAdmin.ts';

export async function fetchLocations(config, infoId) {
  return supabase.from(config.locationTable).select('id::text,name,relation,background').eq(config.foreignKey, infoId);
}

const childFields = ['id','name','relation','background','item_type','description','quantity','effectiveness',
  'str_modifier','dex_modifier','con_modifier','int_modifier','wis_modifier','cha_modifier'];

export function publicChild(item) {
  return Object.fromEntries(childFields.filter(field => field in item).map(field => [field,item[field]]));
}
