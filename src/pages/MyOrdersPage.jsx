import { useEffect, useState } from 'react'
import Main from '../components/layout/Main.jsx'
import Button from '../components/ui/Button.jsx'
import Field from '../components/ui/Field.jsx'
import Image from '../components/ui/Image.jsx'
import PageIntro from '../components/ui/PageIntro.jsx'
import { listOrders, updateDraftOrder } from '../services/store.js'
import { money } from '../utils/money.js'

const deliveryMethods = [['pickup', 'Retiro en el local'], ['delivery', 'Delivery']]
const paymentMethods = [['qr', 'Pago QR'], ['card', 'Tarjeta'], ['transfer', 'Transferencia']]

function OrderCard({ order, productsById, showToast, onUpdated }) {
  const [form, setForm] = useState({
    customer_name: order.customer_name,
    customer_email: order.customer_email,
    customer_phone: order.customer_phone,
    delivery_method: order.delivery_method,
    payment_method: order.payment_method,
    address: order.address || '',
    order_dedication: order.order_dedication || '',
  })
  const [saving, setSaving] = useState(false)

  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }))
  const save = async (event) => {
    event.preventDefault()
    if (form.customer_name.trim().length < 3 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.customer_email.trim()) || form.customer_phone.trim().length < 7) {
      showToast('Revisa el nombre, correo y teléfono.')
      return
    }
    if (form.delivery_method === 'delivery' && form.address.trim().length < 8) {
      showToast('La dirección debe tener al menos 8 caracteres.')
      return
    }
    setSaving(true)
    try {
      await updateDraftOrder(order.id, {
        ...form,
        customer_name: form.customer_name.trim(),
        customer_email: form.customer_email.trim(),
        customer_phone: form.customer_phone.trim(),
        address: form.address.trim() || null,
        order_dedication: form.order_dedication.slice(0, 200),
      })
      showToast('Borrador actualizado.')
      await onUpdated()
    } catch (error) {
      showToast(error.message)
    } finally {
      setSaving(false)
    }
  }

  return <article className="order-card">
    <header><div><h2>Pedido {order.id}</h2><p>{new Date(order.created_at).toLocaleString('es-BO')} · {order.status}</p></div><strong>{money(order.total)}</strong></header>
    <ul className="order-items">{order.order_items.map((item) => {
      const product = productsById.get(item.product_id)
      return <li className="order-item" key={item.id}>
        {product?.image
          ? <Image className="order-item-image" src={product.image} alt={`Ramo ${item.product_name}`} width="600" height="650" loading="lazy" />
          : <div className="order-item-image-placeholder" role="img" aria-label={`Imagen no disponible para ${item.product_name}`}>Imagen no disponible</div>}
        <div className="order-item-copy">
          <div className="order-item-type">{product?.type || 'Ramo'}</div>
          <h3>{item.product_name}</h3>
          <div className="order-item-price">{money(item.unit_price)}</div>
          <p>Cantidad: {item.quantity}</p>
          <p>Entrega: {item.delivery_date} · {item.time_slot}</p>
          {item.dedication && <p>Dedicatoria: {item.dedication}</p>}
          <strong>Subtotal: {money(item.line_total)}</strong>
        </div>
      </li>
    })}</ul>
    {order.status === 'draft' ? <form className="form-panel" onSubmit={save}>
      <h3>Editar datos del borrador</h3>
      <div className="form-grid"><Field id={`order-name-${order.id}`} label="Nombre"><input id={`order-name-${order.id}`} value={form.customer_name} onChange={(event) => update('customer_name', event.target.value)} required /></Field><Field id={`order-email-${order.id}`} label="Correo"><input id={`order-email-${order.id}`} type="email" value={form.customer_email} onChange={(event) => update('customer_email', event.target.value)} required /></Field></div>
      <div className="form-grid"><Field id={`order-phone-${order.id}`} label="Teléfono"><input id={`order-phone-${order.id}`} value={form.customer_phone} onChange={(event) => update('customer_phone', event.target.value)} required /></Field><Field id={`order-method-${order.id}`} label="Entrega">{form.delivery_method === 'cod' && <small>Este pedido conserva su modalidad histórica si no eliges una nueva.</small>}<select id={`order-method-${order.id}`} value={deliveryMethods.some(([value]) => value === form.delivery_method) ? form.delivery_method : ''} onChange={(event) => update('delivery_method', event.target.value)}>{form.delivery_method === 'cod' && <option value="" disabled>Selecciona una modalidad</option>}{deliveryMethods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field></div>
      {form.delivery_method === 'delivery' && <Field id={`order-address-${order.id}`} label="Dirección"><textarea id={`order-address-${order.id}`} rows="2" maxLength="200" value={form.address} onChange={(event) => update('address', event.target.value)} required /></Field>}
      <Field id={`order-payment-${order.id}`} label="Pago">{!paymentMethods.some(([value]) => value === form.payment_method) && <small>Este pedido conserva un método de pago anterior. Elige una opción disponible para cambiarlo.</small>}<select id={`order-payment-${order.id}`} value={paymentMethods.some(([value]) => value === form.payment_method) ? form.payment_method : ''} onChange={(event) => update('payment_method', event.target.value)}>{!paymentMethods.some(([value]) => value === form.payment_method) && <option value="" disabled>Método anterior</option>}{paymentMethods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
      <Field id={`order-dedication-${order.id}`} label="Dedicatoria"><textarea id={`order-dedication-${order.id}`} rows="2" maxLength="200" value={form.order_dedication} onChange={(event) => update('order_dedication', event.target.value)} /></Field>
      <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar cambios'}</Button>
    </form> : <p>Este pedido ya no se puede modificar.</p>}
  </article>
}

export default function MyOrdersPage({ showToast, products = [] }) {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const productsById = new Map(products.map((product) => [product.id, product]))

  const loadOrders = async () => {
    try {
      const currentOrders = await listOrders()
      setOrders(currentOrders)
      setError('')
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    listOrders()
      .then((currentOrders) => { if (active) setOrders(currentOrders) })
      .catch((loadError) => { if (active) setError(loadError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  return <Main className="container">
    <PageIntro container={false} eyebrow="Tu historial" title="Mis pedidos." titleClassName="page-title" description="Los pedidos están asociados a esta sesión del navegador." />
    {loading ? <p role="status">Cargando pedidos…</p> : error ? <p className="field-error" role="alert">{error}</p> : orders.length === 0 ? <div className="empty"><h2>Aún no tienes pedidos.</h2><p>Cuando confirmes un pedido, aparecerá aquí.</p></div> : <div className="orders-list">{orders.map((order) => <OrderCard key={order.id} order={order} productsById={productsById} showToast={showToast} onUpdated={loadOrders} />)}</div>}
  </Main>
}
