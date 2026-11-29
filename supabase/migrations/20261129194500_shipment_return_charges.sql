begin;
set local lock_timeout='5s';

-- The policy applies when the shipment is returned. Existing returns keep their recorded company cost.
insert into public.settings(key,value) values ('shipment_return_payer','administration')
on conflict (key) do nothing;
alter table public.settings add constraint settings_shipment_return_payer
  check (key <> 'shipment_return_payer' or (value is not null and value in ('administration','marketer')));
alter policy settings_read on public.settings using (
  (select public.is_admin()) or (key not in ('usd_exchange_rate','shipment_return_payer') and (
    (select public.my_captain_id()) is not null or (select public.my_access()->>'role') <> 'none'
  ))
);

alter table public.orders
  add column shipping_return_cost numeric,
  add column shipping_return_payer text,
  add constraint orders_shipping_return_charge check (
    (shipping_return_cost is null and shipping_return_payer is null)
    or (fulfillment='shipping' and ship_status is not distinct from 'returned' and status='returned'
      and shipping_return_cost is not null and shipping_return_cost>=0 and shipping_return_cost<'Infinity'::numeric
      and shipping_return_payer is not null and (shipping_return_payer='administration'
        or (shipping_return_payer='marketer' and marketer_id is not null and delivered_at is null)))
  );

create function public.guard_shipment_return_charge()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if old.fulfillment='shipping' and old.ship_status='returned' and (
    row(new.ship_status,new.shipping_return_cost,new.shipping_return_payer)
      is distinct from row(old.ship_status,old.shipping_return_cost,old.shipping_return_payer)
    or (old.shipping_return_payer='marketer' and new.marketer_id is distinct from old.marketer_id)
  ) then
    raise exception 'لا يمكن تعديل أجرة مرتجع شحن مسجّل أو نقلها إلى حساب آخر';
  end if;
  if new.fulfillment='shipping' and new.ship_status='returned' and old.ship_status is distinct from 'returned'
     and (new.shipping_return_payer is null or current_user in ('authenticated','anon')) then
    raise exception 'استخدم تسجيل مرتجع الشحن لحفظ أجرة المرتجع';
  end if;
  return new;
end $$;
create trigger guard_shipment_return_charge before update on public.orders
for each row execute function public.guard_shipment_return_charge();
revoke all on function public.guard_shipment_return_charge() from public,anon,authenticated,service_role;

create or replace view public.marketer_balances with (security_invoker=true) as
select m.id as marketer_id, m.name, p.delivered_count, p.earned, x.paid,
       p.earned - x.paid - r.return_charges as balance, p.pending, r.return_charges
from public.marketers m
cross join lateral (
  select count(*) filter (where status='delivered') as delivered_count,
         coalesce(sum(profit) filter (where status='delivered'),0) as earned,
         coalesce(sum(profit) filter (where status in ('new','assigned','in_delivery','no_answer','closed','other')),0) as pending
  from public.order_profits where marketer_id=m.id
) p
cross join lateral (
  select coalesce(sum(amount),0) as paid from public.marketer_payments where marketer_id=m.id
) x
cross join lateral (
  select coalesce(sum(shipping_return_cost),0) as return_charges from public.orders
  where marketer_id=m.id and shipping_return_payer='marketer'
) r;

create function public.apply_shipment_status(
  p_order uuid, p_status text, p_note text, p_restock boolean,
  p_return_cost numeric, p_expected_payer text, p_allow_shortfall boolean
)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public,pg_temp
AS $function$
declare
  o orders; wh uuid; r record; n text := nullif(trim(coalesce(p_note,'')),'');
  owed numeric; cn text; lbl text; lv text := 'info';
  return_cost numeric; return_payer text; marketer_balance numeric;
begin
  if not is_admin() then raise exception 'غير مسموح'; end if;
  select * into o from orders where id=p_order for update;
  if not found or o.fulfillment<>'shipping' then raise exception 'ليست شحنة'; end if;
  if p_status not in ('preparing','handed','in_transit','at_branch','delivered','returned','cancelled') then raise exception 'حالة غير صالحة'; end if;
  if o.status in ('cancelled','returned') then raise exception 'الشحنة مغلقة (ملغاة أو مرتجعة)'; end if;
  if o.ship_status = p_status then raise exception 'الشحنة بهذه الحالة بالفعل'; end if;
  if o.status='delivered' and p_status not in ('returned') then raise exception 'الشحنة مُسلَّمة، يمكن فقط تسجيلها مرتجعة'; end if;
  if p_status='returned' then
    if o.ship_status='preparing' then raise exception 'لم تُسلَّم الشحنة للشركة بعد، استخدم الإلغاء'; end if;
    return_cost := coalesce(p_return_cost,o.shipping_cost);
    if return_cost < 0 or return_cost >= 'Infinity'::numeric then raise exception 'أجرة المرتجع غير صالحة'; end if;
    return_payer := 'administration';
    if o.ship_status in ('handed','in_transit','at_branch') and o.status<>'delivered'
       and o.delivered_at is null and o.marketer_id is not null
       and (select value from settings where key='shipment_return_payer')='marketer' then
      return_payer := 'marketer';
    end if;
    if p_expected_payer is not null and p_expected_payer is distinct from return_payer then
      raise exception 'تغيّرت الجهة التي تتحمّل أجرة المرتجع. راجع الشحنة قبل المتابعة';
    end if;
    if return_payer='marketer' and return_cost>0 then
      -- Serialize simultaneous returns for this marketer before checking her balance.
      perform 1 from marketers where id=o.marketer_id for update;
      select balance into marketer_balance from marketer_balances where marketer_id=o.marketer_id;
      if marketer_balance<return_cost and p_allow_shortfall is not true then
        raise exception 'رصيد المسوّقة لا يكفي لأجرة المرتجع. أعد فتح نافذة المرتجع لمراجعة الرصيد والتأكيد';
      end if;
    end if;
  end if;
  wh := coalesce(o.ship_warehouse,(select id from warehouses where is_main limit 1));
  if o.stock_out then
    select coalesce((select warehouse_id from stock_movements
       where order_id=p_order and kind='sale' and qty<0 order by created_at,id limit 1),wh) into wh;
  end if;
  perform public.lock_stock(array[wh], array(select product_id from order_items where order_id=p_order));
  if p_status in ('handed','in_transit','at_branch','delivered') and not o.stock_out then
    if wh is null then raise exception 'حدّد المستودع المصدر للشحنة'; end if;
    for r in select p.name, need.qty as needed, coalesce(s.qty,0) as available
      from (select product_id, sum(qty) as qty from order_items where order_id=p_order group by product_id) need
      join products p on p.id=need.product_id left join stock s on s.warehouse_id=wh and s.product_id=need.product_id
      where coalesce(s.qty,0) < need.qty
    loop raise exception 'المنتج "%" غير متوفر بالكمية المطلوبة في المستودع (المطلوب %، المتوفر %)', r.name, r.needed, r.available; end loop;
    update stock st set qty=st.qty-need.qty from (select product_id, sum(qty) as qty from order_items where order_id=p_order group by product_id) need
      where st.warehouse_id=wh and st.product_id=need.product_id;
    insert into stock_movements(warehouse_id,product_id,qty,kind,order_id,note)
      select wh, product_id, -sum(qty), 'sale', p_order, 'شحنة #'||o.order_no from order_items where order_id=p_order group by product_id;
    update orders set stock_out=true, ship_warehouse=wh where id=p_order; o.stock_out := true;
  end if;
  if p_status in ('cancelled','returned') and o.stock_out and p_restock then
    insert into stock(warehouse_id,product_id,qty) select wh, product_id, sum(qty) from order_items where order_id=p_order group by product_id
      on conflict (warehouse_id,product_id) do update set qty=stock.qty+excluded.qty;
    insert into stock_movements(warehouse_id,product_id,qty,kind,order_id,note)
      select wh, product_id, sum(qty), 'return', p_order, 'مرتجع شحنة #'||o.order_no from order_items where order_id=p_order group by product_id;
    update orders set stock_out=false where id=p_order;
  end if;
  if p_status='cancelled' then update orders set status='cancelled', ship_status='cancelled' where id=p_order; lv:='danger';
  elsif p_status='returned' then
    update orders set status='returned', ship_status='returned',
      shipping_return_cost=return_cost, shipping_return_payer=return_payer
      where id=p_order; lv:='danger';
  elsif p_status='delivered' then
    owed := case when coalesce((select value from settings where key='price_mode'),'actual')='list' then o.list_total else o.items_total end;
    update orders set status='delivered', ship_status='delivered', delivered_at=now(), owed_amount=owed where id=p_order; lv:='success';
  elsif p_status='preparing' then
    if o.stock_out then raise exception 'خرجت البضاعة من المستودع، لا يمكن الرجوع لقيد التجهيز'; end if;
    update orders set status='new', ship_status='preparing' where id=p_order;
  else update orders set status='in_delivery', ship_status=p_status where id=p_order; end if;
  insert into shipment_events(order_id,ship_status,note) values (p_order,p_status,n);
  select name into cn from carriers where id=o.carrier_id;
  lbl := case p_status when 'preparing' then 'قيد التجهيز' when 'handed' then 'سُلِّمت لشركة الشحن' when 'in_transit' then 'في الطريق' when 'at_branch' then 'وصلت لفرع الشركة' when 'delivered' then 'سُلِّمت للزبون' when 'returned' then 'مرتجعة' else 'ملغاة' end;
  perform notify('admin', null, 'status', lv, '📦 شحنة #'||o.order_no||' — '||lbl,
    'الشركة: '||coalesce(cn,'—')||coalesce(E'\nرقم البوليصة: '||o.waybill,'')||E'\nالزبون: '||o.customer_name||coalesce(E'\nالمحافظة: '||o.governorate,'')||E'\nالمنتجات: '||order_lines(p_order)||E'\nالمطلوب من الزبون: '||fmt_money(o.total)||coalesce(E'\nملاحظة: '||n,''), p_order);
end $function$;

revoke all on function public.apply_shipment_status(uuid,text,text,boolean,numeric,text,boolean) from public,anon,authenticated,service_role;

-- Older app sessions keep the same RPC and use the recorded shipping cost as the return charge.
create or replace function public.set_shipment_status(p_order uuid, p_status text, p_note text default null, p_restock boolean default true)
returns void language sql security definer set search_path=public,pg_temp as $$
  select public.apply_shipment_status(p_order,p_status,p_note,p_restock,null,null,false);
$$;

create function public.record_shipment_return(
  p_order uuid, p_note text, p_restock boolean, p_expected_status text, p_expected_stock_out boolean,
  p_expected_marketer uuid, p_cost numeric, p_expected_payer text, p_allow_shortfall boolean
) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare o orders;
begin
  if not is_admin() then raise exception 'غير مسموح'; end if;
  select * into o from orders where id=p_order and fulfillment='shipping' for update;
  if not found then raise exception 'ليست شحنة'; end if;
  if o.ship_status is distinct from p_expected_status or o.stock_out is distinct from p_expected_stock_out
     or o.marketer_id is distinct from p_expected_marketer then
    raise exception 'تغيّرت بيانات الشحنة. افتحها مجددًا قبل تسجيل المرتجع';
  end if;
  if p_expected_payer is null or p_expected_payer not in ('administration','marketer') then raise exception 'جهة تحمّل الأجرة غير صالحة'; end if;
  if p_cost is null then raise exception 'أدخل أجرة المرتجع'; end if;
  perform public.apply_shipment_status(p_order,'returned',p_note,p_restock,p_cost,p_expected_payer,p_allow_shortfall);
end $$;
revoke all on function public.record_shipment_return(uuid,text,boolean,text,boolean,uuid,numeric,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.record_shipment_return(uuid,text,boolean,text,boolean,uuid,numeric,text,boolean) to authenticated;

create or replace function public.carrier_balances() returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
 if not is_admin() then raise exception 'غير مسموح'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('carrier_id',c.id,'col',x.col,'fees',x.fees,
  'paid',p.paid,'owed',x.col-x.fees-p.paid,'fly',x.fly,'pend',x.pend,'n',x.n,'dl',x.dl,'rt',x.rt) order by c.id),'[]'::jsonb)
 from carriers c cross join lateral (
  select coalesce(sum(total) filter(where status='delivered'),0) col,
   coalesce(sum(coalesce(shipping_return_cost,shipping_cost)) filter(where status in ('delivered','returned')),0) fees,
   count(*) filter(where ship_status in ('handed','in_transit','at_branch')) fly,
   coalesce(sum(total) filter(where ship_status in ('handed','in_transit','at_branch')),0) pend,
   count(*) n,count(*) filter(where status='delivered') dl,count(*) filter(where status='returned') rt
  from orders where carrier_id=c.id and fulfillment='shipping'
 )x cross join lateral (select coalesce(sum(amount),0) paid from carrier_payments where carrier_id=c.id)p);
end $$;
revoke all on function public.carrier_balances() from public,anon;
grant execute on function public.carrier_balances() to authenticated;

-- Detail and totals share one statement snapshot; no REST cap truncates the financial export.
create or replace function public.carrier_statement(p_carrier uuid) returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
 if not is_admin() then raise exception 'غير مسموح'; end if;
 return jsonb_build_object(
 'balance',(select x from jsonb_array_elements(carrier_balances())x where x->>'carrier_id'=p_carrier::text),
 'orders',(select coalesce(jsonb_agg(to_jsonb(o) order by o.status_at,o.id),'[]'::jsonb) from
  (select id,order_no,status_at,waybill,customer_name,status,total,
   coalesce(shipping_return_cost,shipping_cost) as shipping_cost from orders
   where carrier_id=p_carrier and fulfillment='shipping' and status in ('delivered','returned'))o),
 'payments',(select coalesce(jsonb_agg(to_jsonb(p) order by p.created_at desc,p.id desc),'[]'::jsonb)
  from carrier_payments p where p.carrier_id=p_carrier));
end $$;
revoke all on function public.carrier_statement(uuid) from public,anon;
grant execute on function public.carrier_statement(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_profit_items()
 RETURNS TABLE(item_id uuid, order_id uuid, order_no bigint, product_id uuid, product_name text, marketer_id uuid, captain_id uuid, status text, created_at timestamp with time zone, delivered_at timestamp with time zone, governorate text, delivery_fee numeric, first_item boolean, qty integer, unit_price numeric, capital numeric, cost numeric, fulfillment text, shipping_cost numeric, carrier_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select i.id, o.id, o.order_no::bigint, i.product_id, p.name, o.marketer_id, o.captain_id, o.status::text, o.created_at, o.delivered_at, o.governorate, o.delivery_fee,
    (row_number() over (partition by o.id order by i.id)=1), i.qty, i.unit_price, coalesce(c.capital,p.price), coalesce(c.cost,0), o.fulfillment,
    -- Profitability reports show only the returned-shipment charge borne by the administration.
    case when o.shipping_return_payer='marketer' then 0 else coalesce(o.shipping_return_cost,o.shipping_cost) end,
    o.carrier_id
  from orders o join order_items i on i.order_id=o.id join products p on p.id=i.product_id left join order_item_capital c on c.item_id=i.id
  where is_admin() order by o.created_at desc, o.id desc, i.id desc $function$;

notify pgrst,'reload schema';
commit;
