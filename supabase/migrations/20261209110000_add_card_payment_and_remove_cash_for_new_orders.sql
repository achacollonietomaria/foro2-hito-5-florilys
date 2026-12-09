alter table public.orders
  drop constraint if exists orders_payment_method_check;

alter table public.orders
  add constraint orders_payment_method_check
  check (payment_method in ('qr', 'card', 'transfer', 'cash'));

create or replace function public.enforce_new_order_payment_method()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.payment_method = 'cash' then
    if tg_op = 'INSERT' then
      raise exception 'Cash payment is no longer available for new orders.' using errcode = '22023';
    end if;
    if old.payment_method <> 'cash' then
      raise exception 'Cash payment is no longer available for new orders.' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;

create trigger orders_enforce_new_payment_method
before insert or update of payment_method on public.orders
for each row execute function public.enforce_new_order_payment_method();

revoke all on function public.enforce_new_order_payment_method() from public, anon, authenticated;

create or replace function public.create_order_from_cart(
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_delivery_method text,
  p_payment_method text,
  p_address text default '',
  p_order_dedication text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_order_id uuid;
  v_subtotal numeric(12, 2);
  v_delivery_fee numeric(10, 2);
  v_address text := nullif(btrim(coalesce(p_address, '')), '');
begin
  if v_user_id is null then
    raise exception 'An authenticated session is required.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_customer_name, ''))) not between 3 and 120
    or length(btrim(coalesce(p_customer_email, ''))) not between 5 and 254
    or length(btrim(coalesce(p_customer_phone, ''))) not between 7 and 20 then
    raise exception 'Customer details are invalid.' using errcode = '22023';
  end if;
  if p_customer_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' then
    raise exception 'Customer email is invalid.' using errcode = '22023';
  end if;
  if coalesce(p_delivery_method, '') not in ('pickup', 'delivery')
    or coalesce(p_payment_method, '') not in ('qr', 'card', 'transfer') then
    raise exception 'Delivery or payment method is invalid.' using errcode = '22023';
  end if;
  if p_delivery_method = 'delivery' and length(btrim(coalesce(v_address, ''))) not between 8 and 200 then
    raise exception 'Delivery address is invalid.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_order_dedication, '')) > 200 then
    raise exception 'Order dedication is too long.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  perform ci.id
  from public.cart_items as ci
  where ci.user_id = v_user_id
  order by ci.id
  for update;

  if not exists (select 1 from public.cart_items where user_id = v_user_id) then
    raise exception 'The cart is empty.' using errcode = '22023';
  end if;

  perform p.id
  from public.products as p
  where p.id in (
    select distinct ci.product_id
    from public.cart_items as ci
    where ci.user_id = v_user_id
  )
  order by p.id
  for update;

  if exists (
    select 1
    from (
      select ci.product_id, sum(ci.quantity)::integer as quantity
      from public.cart_items as ci
      where ci.user_id = v_user_id
      group by ci.product_id
    ) as requested
    join public.products as p on p.id = requested.product_id
    where p.stock is null or p.stock < requested.quantity
  ) then
    raise exception 'Inventory is unconfirmed or insufficient for one or more products.' using errcode = '22023';
  end if;

  select coalesce(sum(ci.quantity * p.price), 0)
  into v_subtotal
  from public.cart_items as ci
  join public.products as p on p.id = ci.product_id
  where ci.user_id = v_user_id;

  v_delivery_fee := case when p_delivery_method = 'pickup' then 0 else 20 end;

  insert into public.orders (
    user_id, customer_name, customer_email, customer_phone, delivery_method,
    payment_method, address, order_dedication, status, subtotal, delivery_fee, total
  )
  values (
    v_user_id, btrim(p_customer_name), lower(btrim(p_customer_email)), btrim(p_customer_phone),
    p_delivery_method, p_payment_method, v_address, left(btrim(coalesce(p_order_dedication, '')), 200),
    'draft', v_subtotal, v_delivery_fee, v_subtotal + v_delivery_fee
  )
  returning id into v_order_id;

  insert into public.order_items (
    order_id, product_id, product_name, unit_price, quantity, delivery_date, time_slot, dedication
  )
  select v_order_id, p.id, p.name, p.price, ci.quantity, ci.delivery_date, ci.time_slot, ci.dedication
  from public.cart_items as ci
  join public.products as p on p.id = ci.product_id
  where ci.user_id = v_user_id;

  update public.products as p
  set stock = p.stock - requested.quantity
  from (
    select ci.product_id, sum(ci.quantity)::integer as quantity
    from public.cart_items as ci
    where ci.user_id = v_user_id
    group by ci.product_id
  ) as requested
  where p.id = requested.product_id;

  delete from public.cart_items where user_id = v_user_id;
  return jsonb_build_object(
    'id', v_order_id,
    'subtotal', v_subtotal,
    'delivery_fee', v_delivery_fee,
    'total', v_subtotal + v_delivery_fee
  );
end;
$$;
