alter table public.delivery_areas
  add column has_captain_exception boolean not null default false,
  add column exception_captain_id uuid references public.captains(id) on delete set null,
  add constraint delivery_area_exception_selected
    check (has_captain_exception or exception_captain_id is null);

create index delivery_areas_exception_captain_idx on public.delivery_areas (exception_captain_id)
  where exception_captain_id is not null;

-- A removed captain leaves the exception configured and unavailable. Only
-- explicitly clearing the exception restores the governorate's routing.
create function public.delivery_area_route_details(p_area public.delivery_areas) returns jsonb
language sql stable set search_path = '' as $$
  select case when p_area.has_captain_exception then jsonb_build_object(
    'captain_id', case when public.has_perm('pick_captain') then p_area.exception_captain_id else null end,
    'available', c.id is not null,
    'delivery_fee', coalesce(c.delivery_fee, 0)
  ) end
  from (select 1) as selected
  left join public.captains c on c.id = p_area.exception_captain_id and c.active and c.warehouse_id is not null
$$;
revoke all on function public.delivery_area_route_details(public.delivery_areas)
  from public, anon, authenticated, service_role;

create or replace function public.delivery_coverage_options() returns jsonb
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
      select jsonb_agg(
        jsonb_build_object('governorate', a.governorate, 'name', a.name)
        || case when a.has_captain_exception then jsonb_build_object('captain_override', public.delivery_area_route_details(a))
                else '{}'::jsonb end
        order by a.governorate, a.name)
      from public.delivery_areas a
    ), '[]'::jsonb)
  );
end
$$;

create function public.set_delivery_area_captain(p_governorate text, p_area text, p_captain uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  area public.delivery_areas;
begin
  if not public.is_admin() then
    raise exception 'إدارة استثناء الإسناد متاحة للإداري الكامل' using errcode = '42501';
  end if;
  if p_captain is not null and not exists (
    select 1 from public.captains c where c.id = p_captain and c.active and c.warehouse_id is not null
  ) then
    raise exception 'اختر كابتنًا فعّالًا مرتبطًا بمستودع';
  end if;
  update public.delivery_areas
    set has_captain_exception = p_captain is not null, exception_captain_id = p_captain
    where governorate = p_governorate and name = p_area returning * into area;
  if not found then raise exception 'المنطقة غير موجودة ضمن المحافظة المختارة'; end if;
  return public.delivery_area_route_details(area);
end
$$;
revoke all on function public.set_delivery_area_captain(text, text, uuid) from public, anon, authenticated;
grant execute on function public.set_delivery_area_captain(text, text, uuid) to authenticated;

-- Only the existing permission-checked RPC and the server-resolved area route
-- can call the writer. Clients cannot supply a captain through this function.
create function public.create_order_with_resolved_captain(
  p_name text, p_phone text, p_note text, p_captain uuid, p_items jsonb,
  p_address text, p_map text, p_marketer uuid, p_governorate text
) returns uuid language plpgsql set search_path = public, pg_temp as $$
declare oid uuid; it jsonb; pr numeric; up numeric; sub numeric := 0; fee numeric := 0; staff boolean;
begin
  staff := not is_admin();
  if staff and p_marketer is not null and not has_perm('pick_marketer') then raise exception 'غير مسموح باختيار المسوّقة'; end if;
  if jsonb_array_length(coalesce(p_items,'[]'::jsonb)) = 0 then raise exception 'أضف منتجاً واحداً على الأقل'; end if;
  if p_captain is not null then select delivery_fee into fee from captains where id = p_captain; end if;
  insert into orders(customer_name, customer_phone, note, captain_id, status, delivery_fee, customer_address, map_url, marketer_id, governorate)
  values (p_name, p_phone, p_note, p_captain, case when p_captain is null then 'new' else 'assigned' end, coalesce(fee,0),
          nullif(trim(coalesce(p_address,'')),''), nullif(trim(coalesce(p_map,'')),''), p_marketer, nullif(trim(coalesce(p_governorate,'')),'')) returning id into oid;
  for it in select * from jsonb_array_elements(p_items) loop
    select price into pr from products where id = (it->>'product_id')::uuid;
    if staff and nullif(it->>'unit_price','') is null then raise exception 'اكتب سعر البيع لكل منتج'; end if;
    up := coalesce(nullif(it->>'unit_price','')::numeric, pr);
    if up is null or not (up >= 0 and up < 'Infinity'::numeric) then raise exception 'السعر غير صالح'; end if;
    -- Sum the same currency precision that is stored on each invoice line.
    up := round(up, 2);
    if staff and up < coalesce(pr,0) then raise exception 'سعر البيع أقل من الحد الأدنى المسموح لأحد المنتجات'; end if;
    insert into order_items(order_id, product_id, qty, unit_price, list_price)
    values (oid, (it->>'product_id')::uuid, (it->>'qty')::int, up, up);
    sub := sub + up * (it->>'qty')::int;
  end loop;
  update orders set items_total = sub, list_total = sub, total = sub + coalesce(fee,0) where id = oid;
  return oid;
end
$$;
revoke all on function public.create_order_with_resolved_captain(text,text,text,uuid,jsonb,text,text,uuid,text)
  from public, anon, authenticated, service_role;

create or replace function public.create_order(
  p_name text, p_phone text, p_note text, p_captain uuid, p_items jsonb,
  p_address text default null, p_map text default null, p_marketer uuid default null, p_governorate text default null
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.has_perm('create_orders') then raise exception 'غير مسموح'; end if;
  if p_captain is not null and not public.has_perm('pick_captain') then
    raise exception 'غير مسموح بإسناد الكابتن';
  end if;
  return public.create_order_with_resolved_captain(
    p_name,p_phone,p_note,p_captain,p_items,p_address,p_map,p_marketer,p_governorate);
end
$$;

create or replace function public.submit_order(p_request_id uuid,p_kind text,p_details jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare
  actor uuid := auth.uid();
  submitted order_submissions;
  request_hash bytea;
  details record;
  area public.delivery_areas;
  route jsonb;
  resolved_captain uuid;
  created uuid;
begin
  if p_kind is null or p_kind not in ('delivery','shipping') or p_request_id is null
      or jsonb_typeof(p_details) is distinct from 'object' then
    raise exception 'بيانات إرسال الطلب غير صالحة';
  end if;
  if actor is null or not has_perm('create_orders') or (p_kind='shipping' and not is_admin()) then
    raise exception 'غير مسموح';
  end if;
  request_hash := sha256(convert_to(p_kind || ':' || p_details::text,'UTF8'));
  insert into order_submissions(actor_id,request_id,fingerprint) values (actor,p_request_id,request_hash)
  on conflict (actor_id,request_id) do nothing returning * into submitted;
  if not found then
    select * into submitted from order_submissions where actor_id=actor and request_id=p_request_id;
    if not found then raise exception 'تعذّر تأكيد الطلب. أعد المحاولة'; end if;
    if submitted.fingerprint is distinct from request_hash then
      raise exception 'تغيّرت بيانات عملية إرسال سابقة. ابدأ طلبًا جديدًا';
    end if;
    if submitted.order_id is null then raise exception 'لم يعد الطلب السابق متاحًا'; end if;
    return submitted.order_id;
  end if;

  select * into details from jsonb_to_record(p_details) as d(
    p_name text,p_phone text,p_note text,p_captain uuid,p_items jsonb,p_address text,p_map text,
    p_marketer uuid,p_governorate text,p_carrier uuid,p_waybill text,p_cost numeric,p_fee numeric,p_wh uuid,
    p_area_name text,p_area_route jsonb);
  if coalesce(btrim(details.p_name),'')='' or coalesce(btrim(details.p_phone),'')='' then
    raise exception 'اسم الزبون ورقمه مطلوبان';
  end if;
  if p_kind = 'delivery' and nullif(btrim(details.p_area_name),'') is not null then
    select a.* into area from public.delivery_areas a
      where a.governorate=btrim(details.p_governorate) and a.name=btrim(details.p_area_name) for share;
    if not found then raise exception 'المنطقة المختارة غير موجودة ضمن المحافظة'; end if;
    -- Keep eligibility and the quoted fee stable until this order is saved.
    if area.exception_captain_id is not null then
      perform 1 from public.captains c where c.id=area.exception_captain_id for share;
    end if;
    route := public.delivery_area_route_details(area);
    if p_details ? 'p_area_route' and details.p_area_route is distinct from route then
      raise exception 'تغيّر إسناد المنطقة. راجع الكابتن وأجور التوصيل وأعد الحفظ' using errcode = 'P0015';
    end if;
    if (route->>'available')::boolean then resolved_captain := area.exception_captain_id; end if;
  end if;

  perform set_config('app.order_submission',p_request_id::text,true);
  if p_kind='shipping' then
    if coalesce(btrim(details.p_governorate),'')='' then raise exception 'المحافظة مطلوبة للشحن'; end if;
    created := create_shipment(details.p_name,details.p_phone,details.p_note,details.p_items,
      details.p_address,details.p_map,details.p_marketer,details.p_governorate,
      details.p_carrier,details.p_waybill,details.p_cost,details.p_fee,details.p_wh);
  elsif area.has_captain_exception then
    created := public.create_order_with_resolved_captain(details.p_name,details.p_phone,details.p_note,resolved_captain,
      details.p_items,details.p_address,details.p_map,details.p_marketer,details.p_governorate);
  else
    created := create_order(details.p_name,details.p_phone,details.p_note,details.p_captain,details.p_items,
      details.p_address,details.p_map,details.p_marketer,details.p_governorate);
  end if;
  perform set_config('app.order_submission','',true);
  update order_submissions set order_id=created where actor_id=actor and request_id=p_request_id;
  return created;
end $$;

create or replace function public.delivery_schema_release() returns text
language sql immutable set search_path = pg_catalog as $$
  select '20261206121500'::text
$$;

notify pgrst, 'reload schema';
