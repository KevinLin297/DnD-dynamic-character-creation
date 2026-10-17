begin;

alter table public.items
  add column description text not null default '';

alter table public.items
  add constraint items_description_bounds check (char_length(description) <= 500);

commit;
