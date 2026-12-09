grant usage on schema public to anon, authenticated;

grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;

grant select on public.cart_items to authenticated;

grant select, delete on public.orders to authenticated;
grant update (
  customer_name,
  customer_email,
  customer_phone,
  delivery_method,
  payment_method,
  address,
  order_dedication
) on public.orders to authenticated;

grant select on public.order_items to authenticated;

grant execute on function public.is_florilys_admin() to authenticated;
grant execute on function public.add_cart_item(text, integer, date, text, text) to authenticated;
grant execute on function public.set_cart_item_quantity(uuid, integer) to authenticated;
grant execute on function public.remove_cart_item(uuid) to authenticated;
grant execute on function public.create_order_from_cart(text, text, text, text, text, text, text) to authenticated;
