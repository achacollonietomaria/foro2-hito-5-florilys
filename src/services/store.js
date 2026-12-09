import { supabase } from '../lib/supabase.js'

export const ADMIN_USER_ID = '67bcb45e-69d5-4053-95c9-7fc6a67c4c01'

function unwrap(result) {
  if (result.error) throw new Error(result.error.message)
  return result.data
}

export async function ensureSession() {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(error.message)
  if (data.session) return data.session

  const { data: anonymous, error: signInError } = await supabase.auth.signInAnonymously()
  if (signInError) throw new Error(signInError.message)
  return anonymous.session
}

export async function signInAdmin(email, password) {
  const { error: signOutError } = await supabase.auth.signOut()
  if (signOutError) throw new Error(signOutError.message)

  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    await ensureSession()
    throw new Error(error.message)
  }
  if (data.user.id !== ADMIN_USER_ID) {
    await supabase.auth.signOut()
    await ensureSession()
    throw new Error('La cuenta no tiene permisos de administración.')
  }
  return data.user
}

export async function signOutAdmin() {
  const { error } = await supabase.auth.signOut()
  if (error) throw new Error(error.message)
  return ensureSession()
}

export async function listProducts({ featured = false } = {}) {
  let query = supabase.from('products').select('*').order('name')
  if (featured) query = query.eq('featured', true)
  return unwrap(await query)
}

export async function listCartItems() {
  const rows = unwrap(await supabase
    .from('cart_items')
    .select('id, product_id, quantity, delivery_date, time_slot, dedication')
    .order('created_at'))
  return rows.map((row) => ({
    key: `${row.product_id}-${row.delivery_date}-${row.time_slot}`,
    remoteId: row.id,
    id: row.product_id,
    quantity: row.quantity,
    date: row.delivery_date,
    time: row.time_slot,
    dedication: row.dedication,
  }))
}

export async function addCartItem(item) {
  return unwrap(await supabase.rpc('add_cart_item', {
    p_product_id: item.id,
    p_quantity: item.quantity || 1,
    p_delivery_date: item.date,
    p_time_slot: item.time,
    p_dedication: item.dedication,
  }))
}

export async function setCartItemQuantity(itemId, quantity) {
  return unwrap(await supabase.rpc('set_cart_item_quantity', {
    p_item_id: itemId,
    p_quantity: quantity,
  }))
}

export async function removeCartItem(itemId) {
  return unwrap(await supabase.rpc('remove_cart_item', { p_item_id: itemId }))
}

export async function createOrder({ buyer, checkout }) {
  return unwrap(await supabase.rpc('create_order_from_cart', {
    p_customer_name: buyer.name,
    p_customer_email: buyer.email,
    p_customer_phone: buyer.phone,
    p_delivery_method: checkout.method,
    p_payment_method: checkout.payment,
    p_address: checkout.address || '',
    p_order_dedication: checkout.hasDedication ? checkout.dedication || '' : '',
  }))
}

export async function listOrders() {
  return unwrap(await supabase
    .from('orders')
    .select('id, customer_name, customer_email, customer_phone, delivery_method, payment_method, address, order_dedication, status, subtotal, delivery_fee, total, created_at, updated_at, order_items(id, product_id, product_name, unit_price, quantity, delivery_date, time_slot, dedication, line_total)')
    .order('created_at', { ascending: false }))
}

export async function updateDraftOrder(orderId, changes) {
  const result = await supabase
    .from('orders')
    .update(changes)
    .eq('id', orderId)
    .eq('status', 'draft')
    .select('id')
    .maybeSingle()
  const row = unwrap(result)
  if (!row) throw new Error('No se actualizó el pedido. Puede que ya no sea un borrador o no tengas acceso.')
  return row
}

export async function insertProduct(product) {
  return unwrap(await supabase.from('products').insert(product).select().single())
}

export async function updateProduct(productId, changes) {
  const result = await supabase.from('products').update(changes).eq('id', productId).select().maybeSingle()
  const row = unwrap(result)
  if (!row) throw new Error('No se actualizó el producto. Comprueba el identificador y tus permisos.')
  return row
}

export async function deleteProduct(productId) {
  const result = await supabase.from('products').delete().eq('id', productId).select('id').maybeSingle()
  const row = unwrap(result)
  if (!row) throw new Error('No se eliminó el producto. Comprueba el identificador y tus permisos.')
  return row
}

export async function deleteOrder(orderId) {
  const result = await supabase.from('orders').delete().eq('id', orderId).select('id').maybeSingle()
  const row = unwrap(result)
  if (!row) throw new Error('No se eliminó el pedido. Comprueba el identificador y tus permisos.')
  return row
}
