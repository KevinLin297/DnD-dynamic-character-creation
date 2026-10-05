begin;

alter table public.items
  add column quantity integer not null default 1;

update public.items
set item_type = case
  when lower(item_type) like '%weapon%' or lower(item_type) in ('sword', 'bow', 'staff', 'wand') then 'Weapon'
  when lower(item_type) like '%armor%' or lower(item_type) like '%armour%' then 'Armor'
  when lower(item_type) like '%shield%' then 'Shield'
  when lower(item_type) like '%head%' or lower(item_type) like '%helm%' then 'Headwear'
  when lower(item_type) like '%foot%' or lower(item_type) like '%boot%' then 'Footwear'
  when lower(item_type) like '%access%' or lower(item_type) like '%ring%' or lower(item_type) like '%amulet%' then 'Accessory'
  when lower(item_type) like '%consum%' or lower(item_type) like '%potion%' or lower(item_type) like '%food%' then 'Consumable'
  when lower(item_type) like '%quest%' then 'Quest Item'
  when lower(item_type) like '%tool%' or lower(item_type) like '%gear%' then 'Tool'
  else 'Miscellaneous'
end;

alter table public.items
  drop constraint items_text_bounds,
  add constraint items_text_bounds check (char_length(name) between 1 and 120),
  add constraint items_type_allowed check (item_type in ('Weapon', 'Armor', 'Shield', 'Headwear', 'Footwear', 'Accessory', 'Tool', 'Consumable', 'Quest Item', 'Miscellaneous')),
  add constraint items_quantity_bounds check (quantity between 1 and 99);

alter table public.skills
  add column str_modifier integer not null default 0,
  add column dex_modifier integer not null default 0,
  add column con_modifier integer not null default 0,
  add column int_modifier integer not null default 0,
  add column wis_modifier integer not null default 0,
  add column cha_modifier integer not null default 0,
  add constraint skills_modifier_bounds check (
    str_modifier between -20 and 20 and dex_modifier between -20 and 20
    and con_modifier between -20 and 20 and int_modifier between -20 and 20
    and wis_modifier between -20 and 20 and cha_modifier between -20 and 20
  );

alter table public.players add column statuses_v2 jsonb not null default '[]'::jsonb;
alter table public.npcs add column statuses_v2 jsonb not null default '[]'::jsonb;

update public.players as character
set statuses_v2 = coalesce((
  select jsonb_agg(jsonb_build_object(
    'name', status_name,
    'str_modifier', 0, 'dex_modifier', 0, 'con_modifier', 0,
    'int_modifier', 0, 'wis_modifier', 0, 'cha_modifier', 0
  )) from unnest(character.statuses) as status_name
), '[]'::jsonb);

update public.npcs as character
set statuses_v2 = coalesce((
  select jsonb_agg(jsonb_build_object(
    'name', status_name,
    'str_modifier', 0, 'dex_modifier', 0, 'con_modifier', 0,
    'int_modifier', 0, 'wis_modifier', 0, 'cha_modifier', 0
  )) from unnest(character.statuses) as status_name
), '[]'::jsonb);

alter table public.players drop constraint players_status_count, drop column statuses;
alter table public.npcs drop constraint npcs_status_count, drop column statuses;
alter table public.players rename column statuses_v2 to statuses;
alter table public.npcs rename column statuses_v2 to statuses;

alter table public.players
  add column equipped_items jsonb not null default '{"main_hand":null,"off_hand":null,"armor":null,"head":null,"feet":null,"accessory":null}'::jsonb,
  add constraint players_statuses_shape check (jsonb_typeof(statuses) = 'array' and jsonb_array_length(statuses) <= 50);
alter table public.npcs
  add column equipped_items jsonb not null default '{"main_hand":null,"off_hand":null,"armor":null,"head":null,"feet":null,"accessory":null}'::jsonb,
  add constraint npcs_statuses_shape check (jsonb_typeof(statuses) = 'array' and jsonb_array_length(statuses) <= 50);

alter table public.players add constraint players_equipped_items_shape check (
  jsonb_typeof(equipped_items) = 'object'
  and equipped_items = jsonb_build_object(
    'main_hand', equipped_items->'main_hand', 'off_hand', equipped_items->'off_hand',
    'armor', equipped_items->'armor', 'head', equipped_items->'head',
    'feet', equipped_items->'feet', 'accessory', equipped_items->'accessory'
  )
  and (jsonb_typeof(equipped_items->'main_hand') = 'null' or (equipped_items->>'main_hand') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'off_hand') = 'null' or (equipped_items->>'off_hand') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'armor') = 'null' or (equipped_items->>'armor') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'head') = 'null' or (equipped_items->>'head') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'feet') = 'null' or (equipped_items->>'feet') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'accessory') = 'null' or (equipped_items->>'accessory') ~ '^[0-9]+$')
);

alter table public.npcs add constraint npcs_equipped_items_shape check (
  jsonb_typeof(equipped_items) = 'object'
  and equipped_items = jsonb_build_object(
    'main_hand', equipped_items->'main_hand', 'off_hand', equipped_items->'off_hand',
    'armor', equipped_items->'armor', 'head', equipped_items->'head',
    'feet', equipped_items->'feet', 'accessory', equipped_items->'accessory'
  )
  and (jsonb_typeof(equipped_items->'main_hand') = 'null' or (equipped_items->>'main_hand') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'off_hand') = 'null' or (equipped_items->>'off_hand') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'armor') = 'null' or (equipped_items->>'armor') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'head') = 'null' or (equipped_items->>'head') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'feet') = 'null' or (equipped_items->>'feet') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'accessory') = 'null' or (equipped_items->>'accessory') ~ '^[0-9]+$')
);

commit;
