create or replace function public.enforce_order_delivery_pricing()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.delivery_method = 'cod' then
    if tg_op = 'INSERT' then
      raise exception 'Choose pickup or delivery separately from payment method.' using errcode = '22023';
    end if;
    if old.delivery_method <> 'cod' then
      raise exception 'Choose pickup or delivery separately from payment method.' using errcode = '22023';
    end if;
    return new;
  end if;

  new.delivery_fee := case when new.delivery_method = 'delivery' then 20 else 0 end;
  new.total := new.subtotal + new.delivery_fee;
  return new;
end;
$$;

create trigger orders_enforce_delivery_pricing
before insert or update of delivery_method on public.orders
for each row execute function public.enforce_order_delivery_pricing();

revoke all on function public.enforce_order_delivery_pricing() from public, anon, authenticated;
