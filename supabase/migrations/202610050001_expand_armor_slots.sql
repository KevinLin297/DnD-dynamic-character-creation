begin;

alter table public.items drop constraint items_type_allowed;

update public.items
set item_type = 'Chestplate'
where item_type = 'Armor';

alter table public.items
  add constraint items_type_allowed check (item_type in (
    'Weapon', 'Chestplate', 'Gauntlets', 'Leggings', 'Shield', 'Headwear',
    'Footwear', 'Accessory', 'Tool', 'Consumable', 'Quest Item', 'Miscellaneous'
  ));

alter table public.players drop constraint players_equipped_items_shape;
alter table public.npcs drop constraint npcs_equipped_items_shape;

update public.players
set equipped_items = jsonb_build_object(
  'main_hand', equipped_items->'main_hand',
  'off_hand', equipped_items->'off_hand',
  'chestplate', equipped_items->'armor',
  'head', equipped_items->'head',
  'gauntlets', null,
  'leggings', null,
  'feet', equipped_items->'feet',
  'accessory', equipped_items->'accessory'
);

update public.npcs
set equipped_items = jsonb_build_object(
  'main_hand', equipped_items->'main_hand',
  'off_hand', equipped_items->'off_hand',
  'chestplate', equipped_items->'armor',
  'head', equipped_items->'head',
  'gauntlets', null,
  'leggings', null,
  'feet', equipped_items->'feet',
  'accessory', equipped_items->'accessory'
);

alter table public.players
  alter column equipped_items set default '{"main_hand":null,"off_hand":null,"chestplate":null,"head":null,"gauntlets":null,"leggings":null,"feet":null,"accessory":null}'::jsonb;
alter table public.npcs
  alter column equipped_items set default '{"main_hand":null,"off_hand":null,"chestplate":null,"head":null,"gauntlets":null,"leggings":null,"feet":null,"accessory":null}'::jsonb;

alter table public.players add constraint players_equipped_items_shape check (
  jsonb_typeof(equipped_items) = 'object'
  and equipped_items = jsonb_build_object(
    'main_hand', equipped_items->'main_hand', 'off_hand', equipped_items->'off_hand',
    'chestplate', equipped_items->'chestplate', 'head', equipped_items->'head',
    'gauntlets', equipped_items->'gauntlets', 'leggings', equipped_items->'leggings',
    'feet', equipped_items->'feet', 'accessory', equipped_items->'accessory'
  )
  and (jsonb_typeof(equipped_items->'main_hand') = 'null' or (equipped_items->>'main_hand') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'off_hand') = 'null' or (equipped_items->>'off_hand') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'chestplate') = 'null' or (equipped_items->>'chestplate') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'head') = 'null' or (equipped_items->>'head') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'gauntlets') = 'null' or (equipped_items->>'gauntlets') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'leggings') = 'null' or (equipped_items->>'leggings') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'feet') = 'null' or (equipped_items->>'feet') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'accessory') = 'null' or (equipped_items->>'accessory') ~ '^[0-9]+$')
);

alter table public.npcs add constraint npcs_equipped_items_shape check (
  jsonb_typeof(equipped_items) = 'object'
  and equipped_items = jsonb_build_object(
    'main_hand', equipped_items->'main_hand', 'off_hand', equipped_items->'off_hand',
    'chestplate', equipped_items->'chestplate', 'head', equipped_items->'head',
    'gauntlets', equipped_items->'gauntlets', 'leggings', equipped_items->'leggings',
    'feet', equipped_items->'feet', 'accessory', equipped_items->'accessory'
  )
  and (jsonb_typeof(equipped_items->'main_hand') = 'null' or (equipped_items->>'main_hand') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'off_hand') = 'null' or (equipped_items->>'off_hand') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'chestplate') = 'null' or (equipped_items->>'chestplate') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'head') = 'null' or (equipped_items->>'head') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'gauntlets') = 'null' or (equipped_items->>'gauntlets') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'leggings') = 'null' or (equipped_items->>'leggings') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'feet') = 'null' or (equipped_items->>'feet') ~ '^[0-9]+$')
  and (jsonb_typeof(equipped_items->'accessory') = 'null' or (equipped_items->>'accessory') ~ '^[0-9]+$')
);

commit;
