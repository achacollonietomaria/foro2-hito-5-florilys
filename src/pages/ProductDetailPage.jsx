import { useState } from 'react'
import Main from '../components/layout/Main.jsx'
import Button from '../components/ui/Button.jsx'
import Field from '../components/ui/Field.jsx'
import Image from '../components/ui/Image.jsx'
import Icon from '../components/ui/Icon.jsx'
import { money } from '../utils/money.js'
import { isValidDateString, LIMITS, TIME_SLOTS } from '../utils/cartIntegrity.js'

export default function ProductDetailPage({ product, addToCart }) {
  const [dedication, setDedication] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [added, setAdded] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState({})
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const minDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const submit = async (event) => {
    event.preventDefault()
    const nextErrors = {}
    if (!isValidDateString(date, today)) nextErrors.date = 'Selecciona una fecha válida dentro del próximo año.'
    if (!TIME_SLOTS.includes(time)) nextErrors.time = 'Selecciona un horario disponible.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setSubmitting(true)
    try {
      if (await addToCart(product, { dedication, date, time }) === false) return
      setAdded(true)
      window.setTimeout(() => setAdded(false), 2200)
    } finally {
      setSubmitting(false)
    }
  }

  return <Main className="container"><div className="detail"><div><Image className="detail-main-image" src={product.image} alt={`Ramo ${product.name}`} width="900" height="1125" /></div><div className="detail-info"><div className="eyebrow">Colección Florilys</div><h1>{product.name}</h1><div className="price">{money(product.price)}</div><p className="description">{product.description}</p><p>{product.stock == null ? 'Disponibilidad por confirmar' : product.stock === 0 ? 'Agotado' : `${product.stock} disponibles`}</p><div className="tag-list">{product.tags.map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div><form onSubmit={submit} noValidate><Field id="detail-dedication" label="Dedicatoria (opcional)"><textarea id="detail-dedication" rows="3" maxLength={LIMITS.ITEM_DEDICATION} placeholder="Escribe un mensaje especial..." value={dedication} onChange={(event) => setDedication(event.target.value)} /><small>{dedication.length} / {LIMITS.ITEM_DEDICATION} caracteres</small></Field><div className="form-grid"><Field id="delivery-date" label="Fecha de entrega"><input id="delivery-date" type="date" min={minDate} required value={date} aria-invalid={Boolean(errors.date)} aria-describedby={errors.date ? 'delivery-date-error' : undefined} onChange={(event) => { setDate(event.target.value); setErrors((state) => ({ ...state, date: '' })) }} />{errors.date && <span className="field-error" id="delivery-date-error" role="alert">{errors.date}</span>}</Field><Field id="delivery-time" label="Horario"><select id="delivery-time" required value={time} aria-invalid={Boolean(errors.time)} aria-describedby={errors.time ? 'delivery-time-error' : undefined} onChange={(event) => { setTime(event.target.value); setErrors((state) => ({ ...state, time: '' })) }}><option value="">Seleccionar</option><option value="mañana">Mañana, 9:00 - 12:00</option><option value="tarde">Tarde, 14:00 - 18:00</option></select>{errors.time && <span className="field-error" id="delivery-time-error" role="alert">{errors.time}</span>}</Field></div><Button type="submit" className={added ? 'added' : ''} disabled={submitting || product.stock === 0}>{submitting ? 'Guardando…' : added ? <>Agregado al carrito <Icon name="check" /></> : <>Añadir al carrito <Icon name="arrow" /></>}</Button></form></div></div></Main>
}