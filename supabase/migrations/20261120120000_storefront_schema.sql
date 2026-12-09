create table public.products (
  id text primary key check (length(btrim(id)) between 1 and 80),
  name text not null check (length(btrim(name)) between 1 and 120),
  type text not null check (length(btrim(type)) between 1 and 120),
  category text,
  price numeric(10, 2) not null check (price >= 0),
  stock integer check (stock is null or stock >= 0),
  color text not null check (length(btrim(color)) between 1 and 40),
  image text not null check (length(btrim(image)) between 1 and 500),
  description text not null default '',
  tags text[] not null default '{}',
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_id text not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity between 1 and 10),
  delivery_date date not null,
  time_slot text not null check (time_slot in ('mañana', 'tarde')),
  dedication text not null default '' check (char_length(dedication) <= 150),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, product_id, delivery_date, time_slot)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  customer_name text not null check (char_length(btrim(customer_name)) between 3 and 120),
  customer_email text not null check (char_length(customer_email) between 5 and 254),
  customer_phone text not null check (char_length(btrim(customer_phone)) between 7 and 20),
  delivery_method text not null check (delivery_method in ('pickup', 'delivery', 'cod')),
  payment_method text not null check (payment_method in ('qr', 'cash', 'transfer')),
  address text,
  order_dedication text not null default '' check (char_length(order_dedication) <= 200),
  status text not null default 'draft' check (status in ('draft', 'received', 'cancelled')),
  subtotal numeric(12, 2) not null check (subtotal >= 0),
  delivery_fee numeric(10, 2) not null check (delivery_fee >= 0),
  total numeric(12, 2) not null check (total = subtotal + delivery_fee),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (delivery_method <> 'delivery' or (address is not null and char_length(btrim(address)) between 8 and 200))
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id text not null references public.products(id) on delete restrict,
  product_name text not null,
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  quantity integer not null check (quantity between 1 and 10),
  delivery_date date not null,
  time_slot text not null check (time_slot in ('mañana', 'tarde')),
  dedication text not null default '' check (char_length(dedication) <= 150),
  line_total numeric(12, 2) generated always as (unit_price * quantity) stored,
  created_at timestamptz not null default now()
);

create index cart_items_user_id_idx on public.cart_items(user_id);
create index orders_user_created_at_idx on public.orders(user_id, created_at desc);
create index order_items_order_id_idx on public.order_items(order_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger products_set_updated_at
before update on public.products
for each row execute function public.set_updated_at();

create trigger cart_items_set_updated_at
before update on public.cart_items
for each row execute function public.set_updated_at();

create trigger orders_set_updated_at
before update on public.orders
for each row execute function public.set_updated_at();

create or replace function public.is_florilys_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select (select auth.uid()) = '67bcb45e-69d5-4053-95c9-7fc6a67c4c01'::uuid;
$$;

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

create or replace function public.set_cart_item_quantity(
  p_item_id uuid,
  p_quantity integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'An authenticated session is required.' using errcode = '42501';
  end if;
  if p_quantity < 1 or p_quantity > 10 then
    raise exception 'Quantity must be between 1 and 10.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));

  update public.cart_items
  set quantity = p_quantity
  where id = p_item_id and user_id = auth.uid();

  if not found then
    raise exception 'Cart item not found.' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.remove_cart_item(p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'An authenticated session is required.' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));

  delete from public.cart_items
  where id = p_item_id and user_id = auth.uid();

  if not found then
    raise exception 'Cart item not found.' using errcode = 'P0002';
  end if;
end;
$$;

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
  if coalesce(p_delivery_method, '') not in ('pickup', 'delivery', 'cod')
    or coalesce(p_payment_method, '') not in ('qr', 'cash', 'transfer') then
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

alter table public.products enable row level security;
alter table public.cart_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

create policy "Products are readable by everyone"
on public.products for select
to anon, authenticated
using (true);

create policy "Only the fixed administrator can manage products"
on public.products for all
to authenticated
using ((select public.is_florilys_admin()))
with check ((select public.is_florilys_admin()));

create policy "Cart owners can read their items"
on public.cart_items for select
to authenticated
using (user_id = (select auth.uid()));

create policy "Cart owners can create their items"
on public.cart_items for insert
to authenticated
with check (user_id = (select auth.uid()));

create policy "Cart owners can update their items"
on public.cart_items for update
to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "Cart owners can delete their items"
on public.cart_items for delete
to authenticated
using (user_id = (select auth.uid()));

create policy "Order owners and administrator can read orders"
on public.orders for select
to authenticated
using (user_id = (select auth.uid()) or (select public.is_florilys_admin()));

create policy "Order owners can update drafts"
on public.orders for update
to authenticated
using (user_id = (select auth.uid()) and status = 'draft')
with check (user_id = (select auth.uid()) and status = 'draft');

create policy "Only the fixed administrator can delete orders"
on public.orders for delete
to authenticated
using ((select public.is_florilys_admin()));

create policy "Order owners and administrator can read order items"
on public.order_items for select
to authenticated
using (
  exists (
    select 1
    from public.orders as o
    where o.id = order_id
      and (o.user_id = (select auth.uid()) or (select public.is_florilys_admin()))
  )
);

grant usage on schema public to anon, authenticated;
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant select on public.cart_items to authenticated;
grant select, delete on public.orders to authenticated;
grant update (
  customer_name, customer_email, customer_phone, delivery_method,
  payment_method, address, order_dedication
) on public.orders to authenticated;
grant select on public.order_items to authenticated;
revoke all on table public.products, public.cart_items, public.orders, public.order_items from anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.is_florilys_admin() from public, anon;
revoke all on function public.add_cart_item(text, integer, date, text, text) from public, anon;
revoke all on function public.set_cart_item_quantity(uuid, integer) from public, anon;
revoke all on function public.remove_cart_item(uuid) from public, anon;
revoke all on function public.create_order_from_cart(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.is_florilys_admin() to authenticated;
grant execute on function public.add_cart_item(text, integer, date, text, text) to authenticated;
grant execute on function public.set_cart_item_quantity(uuid, integer) to authenticated;
grant execute on function public.remove_cart_item(uuid) to authenticated;
grant execute on function public.create_order_from_cart(text, text, text, text, text, text, text) to authenticated;

insert into public.products (
  id, name, type, price, stock, color, image, description, tags, featured
)
values
  ('mini-bouquet', 'Mini Bouquet', 'Arreglo pequeño', 35, null, 'lavender', 'bouquet-of-lilies.jpg', 'Un detalle delicado y espontáneo para alegrar cualquier rincón.', array['Flores silvestres', 'Lavanda'], false),
  ('campo', 'Campo', 'Flores silvestres', 60, null, 'yellow', 'descargar-74.jpg', 'La frescura de un paseo por el campo, reunida en un ramo luminoso.', array['Margaritas', 'Follaje'], false),
  ('amanecer', 'Amanecer', 'Tonos cálidos', 85, null, 'pink', 'pink-bouquet.jpg', 'Un despertar de colores suaves y texturas delicadas para celebrar nuevos comienzos.', array['Rosas peach', 'Lisianthus', 'Eucalipto'], true),
  ('jardin', 'Jardín', 'Abundancia verde', 110, null, 'green', 'descargar-75.jpg', 'Una composición exuberante, fresca y llena de movimiento.', array['Verdes', 'Texturas'], false),
  ('romance', 'Romance', 'Clásico elegante', 150, null, 'red', 'descargar-76.jpg', 'La expresión atemporal de un sentimiento que merece flores.', array['Rosas', 'Peonías'], true),
  ('primavera', 'Primavera', 'Colores vibrantes', 180, null, 'multicolor', 'flower-4.jpg', 'Una explosión de color para celebrar la vida en grande.', array['Color', 'Flores de temporada'], false),
  ('elegancia', 'Elegancia', 'Diseño exclusivo', 220, null, 'white', 'bridal-pink.jpg', 'Diseño refinado y sereno para ocasiones verdaderamente especiales.', array['Lisianthus', 'Rosas blancas'], true),
  ('gran-bouquet', 'Gran Bouquet', 'Impacto total', 250, null, 'pink', 'bridal-callas.jpg', 'Nuestro arreglo más abundante: presencia, textura y emoción.', array['Mix floral', 'Follaje'], true)
on conflict (id) do nothing;
