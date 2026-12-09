create or replace function public.add_cart_item(
  p_product_id text,
  p_quantity integer,
  p_delivery_date date,
  p_time_slot text,
  p_dedication text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_item_id uuid;
  v_dedication text := left(btrim(coalesce(p_dedication, '')), 150);
begin
  if v_user_id is null then
    raise exception 'An authenticated session is required.' using errcode = '42501';
  end if;
  if p_delivery_date < current_date or p_delivery_date > current_date + 365 then
    raise exception 'Delivery date is outside the allowed range.' using errcode = '22023';
  end if;
  if p_quantity < 1 or p_quantity > 10 then
    raise exception 'Quantity must be between 1 and 10.' using errcode = '22023';
  end if;
  if p_time_slot not in ('mañana', 'tarde') then
    raise exception 'Invalid delivery time slot.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  if not exists (
    select 1
    from public.cart_items
    where user_id = v_user_id
      and product_id = p_product_id
      and delivery_date = p_delivery_date
      and time_slot = p_time_slot
  ) and (select count(*) from public.cart_items where user_id = v_user_id) >= 20 then
    raise exception 'Maximum number of cart lines reached.' using errcode = '22023';
  end if;

  insert into public.cart_items (user_id, product_id, quantity, delivery_date, time_slot, dedication)
  values (v_user_id, p_product_id, p_quantity, p_delivery_date, p_time_slot, v_dedication)
  on conflict (user_id, product_id, delivery_date, time_slot)
  do update set
    quantity = public.cart_items.quantity + excluded.quantity,
    dedication = excluded.dedication
  where public.cart_items.quantity + excluded.quantity <= 10
  returning id into v_item_id;

  if v_item_id is null then
    raise exception 'Maximum quantity per product reached.' using errcode = '22023';
  end if;
  return v_item_id;
end;
$$;

revoke all on function public.add_cart_item(text, integer, date, text, text) from public, anon;
grant execute on function public.add_cart_item(text, integer, date, text, text) to authenticated;
