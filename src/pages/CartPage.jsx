import { useState } from 'react'
import Main from '../components/layout/Main.jsx'
import Button from '../components/ui/Button.jsx'
import Field from '../components/ui/Field.jsx'
import Image from '../components/ui/Image.jsx'
import PageIntro from '../components/ui/PageIntro.jsx'
import { money } from '../utils/money.js'
import {
  computeTotals,
  DELIVERY_METHODS,
  hydrateCart,
  LIMITS,
  PAYMENT_METHODS,
  sanitizeCart,
} from '../utils/cartIntegrity.js'

const deliveryOptions = [
  ['pickup', 'Retiro en el local', 'Sin costo de envío. Recoge tu pedido en nuestro local.'],
  ['delivery', 'Delivery', 'Costo de envío: Bs. 20. Recibe tu pedido en la dirección indicada.'],
]
const paymentMethods = [['qr', 'Pago QR'], ['card', 'Tarjeta'], ['transfer', 'Transferencia']]

function isFinderPixel(row, column, top, left) {
  const y = row - top
  const x = column - left
  if (x < 0 || x > 6 || y < 0 || y > 6) return null
  return x === 0 || x === 6 || y === 0 || y === 6 || (x >= 2 && x <= 4 && y >= 2 && y <= 4)
}

function SimulatedQrPayment({ total }) {
  const cells = []
  for (let row = 0; row < 21; row += 1) {
    for (let column = 0; column < 21; column += 1) {
      const finder = isFinderPixel(row, column, 0, 0)
        ?? isFinderPixel(row, column, 0, 14)
        ?? isFinderPixel(row, column, 14, 0)
      const filled = finder ?? ((row === 6 || column === 6)
        ? (row + column) % 2 === 0
        : (row * 17 + column * 31 + row * column * 7) % 11 < 5)
      if (filled) cells.push(<rect key={`${row}-${column}`} x={column} y={row} width="1" height="1" />)
    }
  }

  return <section className="payment-preview" aria-live="polite">
    <svg className="payment-preview-code" viewBox="-1 -1 23 23" role="img" aria-label="Código QR simulado, no escaneable">
      <rect x="-1" y="-1" width="23" height="23" fill="white" />
      <g fill="currentColor">{cells}</g>
    </svg>
    <div>
      <h4>Simulación de pago QR</h4>
      <p>{total === null ? 'Selecciona retiro o delivery para calcular el monto.' : `Monto del pedido: ${money(total)}`}</p>
      <small>Este QR es solo una demostración visual: no se puede escanear ni procesa pagos.</small>
    </div>
  </section>
}

export default function CartPage({ cart, products, checkout, setCheckout, navigate, showToast, changeQuantity, removeItem, submitOrder }) {
  const [buyer, setBuyer] = useState({ name: '', email: '', phone: '' })
  const [errors, setErrors] = useState({})
  const [confirmation, setConfirmation] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const currentStep = confirmation ? 2 : cart.length ? 1 : 0
  const items = hydrateCart(cart, products)
  const totals = computeTotals(cart, checkout.method, products)

  const updateBuyer = (field, value) => {
    setBuyer((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: '' }))
  }
  const updateCheckout = (field, value) => {
    setCheckout((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: '' }))
  }
  const changeLine = async (item, amount) => {
    try {
      await changeQuantity(item, amount)
    } catch (error) {
      showToast(error.message)
    }
  }
  const removeLine = async (item) => {
    try {
      await removeItem(item)
    } catch (error) {
      showToast(error.message)
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const cartWithoutRemoteIds = cart.map((item) => ({
      key: item.key,
      id: item.id,
      quantity: item.quantity,
      date: item.date,
      time: item.time,
      dedication: item.dedication,
    }))
    const sanitized = sanitizeCart(cartWithoutRemoteIds, { catalog: products, today })
    if (!cart.length || sanitized.issues.length || sanitized.cart.length !== cart.length) {
      showToast('El carrito tiene datos inválidos o desactualizados. Revisa sus artículos antes de continuar.')
      return
    }

    const name = buyer.name.trim()
    const email = buyer.email.trim()
    const phone = buyer.phone.trim()
    const nextErrors = {}
    if (name.length < 3) nextErrors.name = 'Escribe al menos 3 caracteres.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) nextErrors.email = 'Escribe un correo electrónico válido.'
    if (!/^(?=.*\d)\+?[\d\s-]{7,20}$/.test(phone)) nextErrors.phone = 'Escribe un teléfono válido (7 a 20 caracteres).'
    if (!DELIVERY_METHODS.includes(checkout.method)) nextErrors.method = 'Selecciona cómo recibirás tu pedido.'
    if (!PAYMENT_METHODS.includes(checkout.payment)) nextErrors.payment = 'Selecciona un método de pago.'
    if (checkout.method === 'delivery' && (checkout.address || '').trim().length < 8) nextErrors.address = 'Escribe una dirección de al menos 8 caracteres.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return

    setSubmitting(true)
    try {
      const order = await submitOrder({
        buyer: { name, email, phone },
        checkout,
      })
      setConfirmation({
        id: order.id,
        quantity: sanitized.cart.reduce((sum, item) => sum + item.quantity, 0),
        total: order.total,
      })
      setBuyer({ name: '', email: '', phone: '' })
      setCheckout({})
    } catch (error) {
      showToast(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  return <Main className="container">
    <PageIntro container={false} style={{ textAlign: 'left' }} eyebrow="Tu selección" title="Tu pedido." titleClassName="page-title" description="Revisa los detalles antes de coordinar la entrega." />
    <ol className="checkout-steps" aria-label="Progreso del pedido">{['Pedido', 'Datos', 'Confirmación'].map((step, index) => <li className={index === currentStep ? 'current' : index < currentStep ? 'complete' : ''} data-step={index + 1} aria-current={index === currentStep ? 'step' : undefined} key={step}>{step}</li>)}</ol>
    {confirmation ? <section className="order-confirmation" role="status"><span className="eyebrow">Confirmación</span><h2>Tu pedido ha sido recibido.</h2><p>Registramos {confirmation.quantity} {confirmation.quantity === 1 ? 'ramo' : 'ramos'} como borrador. Total confirmado por el servidor: {money(confirmation.total)}.</p><p>Número de pedido: <code>{confirmation.id}</code></p><Button href="/pedidos" navigate={navigate}>Ver mis pedidos</Button></section> : cart.length === 0 ? <div className="empty"><h2>Tu carrito está esperando flores.</h2><p>Descubre nuestra colección y encuentra el detalle perfecto.</p><Button href="/productos" navigate={navigate}>Ver ramos</Button><p><a href="/pedidos" onClick={(event) => { event.preventDefault(); navigate('/pedidos') }}>Consultar mis pedidos</a></p></div> : <>
      <section className="cart-layout"><div className="cart-list">{items.map((item) => {
        const { product } = item
        return <article className="cart-item" key={item.key}><Image src={product.image} alt={`Ramo ${product.name}`} width="95" height="110" /><div><h3>{product.name}</h3><div className="text-muted">{product.type} · {money(product.price)}</div>{(item.date || item.time || item.dedication) && <small className="cart-detail">{[item.date, item.time, item.dedication].filter(Boolean).join(' · ')}</small>}<div className="qty"><button type="button" disabled={item.quantity <= 1} onClick={() => changeLine(item, -1)} aria-label={`Disminuir cantidad de ${product.name}`}>−</button><span>{item.quantity}</span><button type="button" disabled={item.quantity >= LIMITS.MAX_QTY} onClick={() => changeLine(item, 1)} aria-label={`Aumentar cantidad de ${product.name}`}>+</button></div></div><div><strong>{money(product.price * item.quantity)}</strong><br /><button className="remove" type="button" onClick={() => removeLine(item)}>Eliminar</button></div></article>
      })}</div><aside className="summary"><h2>Resumen estimado</h2><div className="total-line"><span>Subtotal</span><strong>{money(totals.subtotal)}</strong></div><div className="total-line"><span>Envío</span><strong>{totals.delivery === null ? 'Pendiente de modalidad' : totals.delivery === 0 ? 'Sin costo' : money(totals.delivery)}</strong></div><div className="total-line final"><span>Total estimado</span><strong>{totals.total === null ? 'Pendiente' : money(totals.total)}</strong></div><p>Elige retiro o delivery para calcular el total. El servidor volverá a confirmar precios, disponibilidad y total al registrar el pedido.</p><a className="btn" href="#checkout" style={{ width: '100%', marginTop: 22 }}>Continuar</a></aside></section>
      <section id="checkout" className="checkout-layout"><div><span className="eyebrow">Último paso</span><h2 className="page-title">Datos de entrega.</h2></div><form className="form-panel" onSubmit={submit} noValidate>
        <Field id="buyer-name" label="Nombre completo"><input id="buyer-name" name="name" autoComplete="name" required value={buyer.name} onChange={(event) => updateBuyer('name', event.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'buyer-name-error' : undefined} />{errors.name && <span className="field-error" id="buyer-name-error" role="alert">{errors.name}</span>}</Field>
        <div className="form-grid"><Field id="buyer-email" label="Correo electrónico"><input id="buyer-email" name="email" type="email" autoComplete="email" required value={buyer.email} onChange={(event) => updateBuyer('email', event.target.value)} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'buyer-email-error' : undefined} />{errors.email && <span className="field-error" id="buyer-email-error" role="alert">{errors.email}</span>}</Field><Field id="buyer-phone" label="Teléfono"><input id="buyer-phone" name="phone" type="tel" autoComplete="tel" required value={buyer.phone} onChange={(event) => updateBuyer('phone', event.target.value)} aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? 'buyer-phone-error' : undefined} />{errors.phone && <span className="field-error" id="buyer-phone-error" role="alert">{errors.phone}</span>}</Field></div>
        <section className="checkout-options"><h3>¿Cómo deseas recibir tu pedido?</h3><p className="checkout-hint">Elige una modalidad. El envío solo se cobra para delivery; el pago se selecciona por separado.</p><div className="delivery-options">{deliveryOptions.map(([value, label, description]) => <label className="delivery-option" key={value}><input type="radio" name="delivery_method" value={value} checked={checkout.method === value} onChange={() => updateCheckout('method', value)} /><strong>{label}</strong><small>{description}</small></label>)}</div>{errors.method && <span className="field-error" role="alert">{errors.method}</span>}<p className="checkout-note">{checkout.method === 'pickup' ? 'Tu pedido estará listo para recogerlo en nuestro local.' : checkout.method === 'delivery' ? 'El delivery se coordinará con la dirección indicada.' : 'Selecciona una opción para continuar.'}</p>{checkout.method === 'delivery' && <Field id="delivery-address" label="Dirección de entrega" className="conditional-visible"><textarea id="delivery-address" name="delivery_address" rows="2" maxLength={LIMITS.ADDRESS} required value={checkout.address || ''} onChange={(event) => updateCheckout('address', event.target.value)} placeholder="Escribe la dirección completa" aria-invalid={Boolean(errors.address)} aria-describedby={errors.address ? 'delivery-address-error' : undefined} />{errors.address && <span className="field-error" id="delivery-address-error" role="alert">{errors.address}</span>}</Field>}</section>
        <section className="checkout-subsection"><h3>¿Quieres agregar una dedicatoria?</h3><label className="dedication-toggle"><input type="checkbox" checked={Boolean(checkout.hasDedication)} onChange={(event) => updateCheckout('hasDedication', event.target.checked)} /> Sí, quiero agregar una dedicatoria</label>{checkout.hasDedication && <Field id="checkout-dedication" label="Escribe tu dedicatoria" className="conditional-visible"><textarea id="checkout-dedication" name="dedication" maxLength={LIMITS.ORDER_DEDICATION} rows="3" value={checkout.dedication || ''} onChange={(event) => updateCheckout('dedication', event.target.value)} placeholder="Ej.: Para alguien muy especial, con mucho cariño..." /><small id="dedication-counter">{(checkout.dedication || '').length} / {LIMITS.ORDER_DEDICATION} caracteres</small></Field>}</section>
        <section className="checkout-subsection"><h3>¿Cómo deseas pagar?</h3><p className="checkout-hint">El método de pago es independiente de la modalidad de recepción.</p><div className="payment-options">{paymentMethods.map(([value, label]) => <label className="payment-option" key={value}><input type="radio" name="payment_method" value={value} checked={checkout.payment === value} onChange={() => updateCheckout('payment', value)} />{label}</label>)}</div>{errors.payment && <span className="field-error" role="alert">{errors.payment}</span>}{checkout.payment === 'qr' && <SimulatedQrPayment total={totals.total} />}{checkout.payment === 'card' && <p className="payment-note">El pago con tarjeta aún no se procesa en esta página; no ingreses datos de tarjeta.</p>}</section><Button type="submit" disabled={submitting}>{submitting ? 'Registrando…' : <>Confirmar pedido <span>→</span></>}</Button>
      </form></section>
    </>}
  </Main>
}
