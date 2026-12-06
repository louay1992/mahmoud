create table public.delivery_governorates (
  name text primary key check (char_length(name) between 1 and 80 and name = btrim(name))
);

create table public.delivery_areas (
  governorate text not null references public.delivery_governorates(name),
  name text not null check (char_length(name) between 1 and 80 and name = btrim(name)),
  primary key (governorate, name)
);

create unique index delivery_governorates_name_ci on public.delivery_governorates (lower(name));
create unique index delivery_areas_name_ci on public.delivery_areas (governorate, lower(name));

alter table public.delivery_governorates enable row level security;
alter table public.delivery_areas enable row level security;
revoke all on public.delivery_governorates, public.delivery_areas from public, anon, authenticated;
create policy subscription_required on public.delivery_governorates as restrictive for all to authenticated
  using ((select public.subscription_is_current())) with check ((select public.subscription_is_current()));
create policy owner_runtime_required on public.delivery_governorates as restrictive for all to authenticated
  using ((select public.owner_runtime_available())) with check ((select public.owner_runtime_available()));
create policy subscription_required on public.delivery_areas as restrictive for all to authenticated
  using ((select public.subscription_is_current())) with check ((select public.subscription_is_current()));
create policy owner_runtime_required on public.delivery_areas as restrictive for all to authenticated
  using ((select public.owner_runtime_available())) with check ((select public.owner_runtime_available()));

insert into public.delivery_governorates (name) values
  ('دمشق'), ('ريف دمشق'), ('حلب'), ('حمص'), ('حماة'), ('اللاذقية'), ('طرطوس'),
  ('إدلب'), ('درعا'), ('السويداء'), ('القنيطرة'), ('دير الزور'), ('الرقة'), ('الحسكة');

create function public.delivery_coverage_options() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_perm('create_orders') then
    raise exception 'غير مسموح بقراءة المحافظات والمناطق' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'governorates', coalesce((
      select jsonb_agg(name order by name) from public.delivery_governorates
    ), '[]'::jsonb),
    'areas', coalesce((
      select jsonb_agg(jsonb_build_object('governorate', governorate, 'name', name)
                       order by governorate, name)
      from public.delivery_areas
    ), '[]'::jsonb)
  );
end
$$;

create function public.add_delivery_location(p_name text, p_governorate text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  location_name text := btrim(regexp_replace(coalesce(p_name, ''), '[[:space:]]+', ' ', 'g'));
begin
  if not public.is_admin() then
    raise exception 'إضافة المحافظات والمناطق متاحة للإداري الكامل' using errcode = '42501';
  end if;
  if char_length(location_name) not between 1 and 80 or location_name ~ '[[:cntrl:]]' then
    raise exception 'أدخل اسمًا صالحًا لا يتجاوز 80 حرفًا';
  end if;

  if p_governorate is null then
    insert into public.delivery_governorates (name) values (location_name);
  else
    insert into public.delivery_areas (governorate, name) values (p_governorate, location_name);
  end if;
  return location_name;
exception
  when unique_violation then
    if p_governorate is null then
      raise exception 'هذه المحافظة موجودة بالفعل' using errcode = '23505';
    end if;
    raise exception 'هذه المنطقة موجودة ضمن المحافظة المختارة' using errcode = '23505';
  when foreign_key_violation then
    raise exception 'اختر محافظة موجودة لإضافة المنطقة إليها' using errcode = '23503';
end
$$;

revoke all on function public.delivery_coverage_options(), public.add_delivery_location(text, text)
from public, anon, authenticated;
grant execute on function public.delivery_coverage_options(), public.add_delivery_location(text, text)
to authenticated;

create or replace function public.delivery_schema_release() returns text
language sql immutable set search_path = pg_catalog as $$
  select '20261206103000'::text
$$;

notify pgrst, 'reload schema';
