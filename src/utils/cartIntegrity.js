export const LIMITS = {
  MAX_QTY: 10,
  MAX_LINES: 20,
  ITEM_DEDICATION: 150,
  ORDER_DEDICATION: 200,
  ADDRESS: 200,
  MAX_STORAGE_CHARS: 100000,
  MAX_DAYS_AHEAD: 365,
}

export const TIME_SLOTS = ['mañana', 'tarde']
export const DELIVERY_METHODS = ['pickup', 'delivery']
export const PAYMENT_METHODS = ['qr', 'card', 'transfer']
export const DELIVERY_FEE = 20

function localDateString(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function makeLineKey(id, date, time) {
  return `${id}-${date}-${time}`
}

export function isValidDateString(value, today) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !(today instanceof Date) || Number.isNaN(today.getTime())) return false

  const [year, month, day] = value.split('-').map(Number)
  const candidate = new Date(year, month - 1, day)
  if (candidate.getFullYear() !== year || candidate.getMonth() !== month - 1 || candidate.getDate() !== day) return false

  const earliest = localDateString(today)
  const latestDate = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  latestDate.setDate(latestDate.getDate() + LIMITS.MAX_DAYS_AHEAD)
  return value >= earliest && value <= localDateString(latestDate)
}

export function sanitizeText(value, max) {
  if (typeof value !== 'string') return ''
  return Array.from(value, (character) => character.codePointAt(0))
    .filter((codePoint) => codePoint > 0x1f && (codePoint < 0x7f || codePoint > 0x9f))
    .map((codePoint) => String.fromCodePoint(codePoint))
    .join('')
    .trim()
    .slice(0, max)
}

export function parseStorageValue(raw) {
  if (typeof raw !== 'string' || raw.length > LIMITS.MAX_STORAGE_CHARS) return { valid: false, value: null }
  try {
    return { valid: true, value: JSON.parse(raw) }
  } catch {
    return { valid: false, value: null }
  }
}

export function sanitizeCart(raw, { catalog, today }) {
  const issues = []
  const issue = (code) => { if (!issues.includes(code)) issues.push(code) }
  if (!Array.isArray(raw)) return { cart: [], issues: ['STORAGE_CORRUPT'] }

  const byId = new Map(catalog.map((product) => [product.id, product]))
  const cart = []

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) || typeof entry.id !== 'string') {
      issue('UNKNOWN_PRODUCT')
      continue
    }

    const product = byId.get(entry.id)
    if (!product) {
      issue('UNKNOWN_PRODUCT')
      continue
    }
    if (Object.hasOwn(entry, 'price') && Number(entry.price) !== product.price) issue('PRICE_TAMPERED')

    if (!isValidDateString(entry.date, today) || !TIME_SLOTS.includes(entry.time)) {
      issue('DATE_INVALID')
      continue
    }

    const quantityValue = Number(entry.quantity)
    const validQuantity = Number.isFinite(quantityValue) && Number.isInteger(quantityValue)
    const quantity = validQuantity
      ? Math.min(LIMITS.MAX_QTY, Math.max(1, quantityValue))
      : 1
    if (!validQuantity || quantity !== quantityValue) issue('QTY_ADJUSTED')

    const line = {
      key: makeLineKey(product.id, entry.date, entry.time),
      id: product.id,
      quantity,
      date: entry.date,
      time: entry.time,
      dedication: sanitizeText(entry.dedication, LIMITS.ITEM_DEDICATION),
    }
    const existing = cart.find((item) => item.key === line.key)
    if (existing) {
      const combined = existing.quantity + line.quantity
      existing.quantity = Math.min(LIMITS.MAX_QTY, combined)
      if (combined > LIMITS.MAX_QTY) issue('QTY_ADJUSTED')
    } else {
      cart.push(line)
    }
  }

  if (cart.length > LIMITS.MAX_LINES) {
    cart.length = LIMITS.MAX_LINES
    issue('LINES_TRUNCATED')
  }
  return { cart, issues }
}

export function sanitizeCheckout(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || ![Object.prototype, null].includes(Object.getPrototypeOf(raw))) return {}
  const checkout = {
    address: sanitizeText(raw.address, LIMITS.ADDRESS),
    dedication: sanitizeText(raw.dedication, LIMITS.ORDER_DEDICATION),
    hasDedication: Boolean(raw.hasDedication),
  }
  if (DELIVERY_METHODS.includes(raw.method)) checkout.method = raw.method
  if (PAYMENT_METHODS.includes(raw.payment)) checkout.payment = raw.payment
  return checkout
}

export function hydrateCart(cart, catalog) {
  const byId = new Map(catalog.map((product) => [product.id, product]))
  return cart.flatMap((line) => {
    const product = byId.get(line.id)
    return product ? [{ ...line, product }] : []
  })
}

export function computeTotals(cart, method, catalog) {
  const prices = new Map(catalog.map((product) => [product.id, product.price]))
  const subtotal = cart.reduce((sum, line) => sum + (prices.get(line.id) ?? 0) * line.quantity, 0)
  const delivery = method === 'pickup' ? 0 : method === 'delivery' ? DELIVERY_FEE : null
  return { subtotal, delivery, total: delivery === null ? null : subtotal + delivery }
}

// El servidor vuelve a calcular los precios y totales desde su catálogo autorizado.
export function buildOrderPayload(cart, checkout) {
  const cleanCheckout = sanitizeCheckout(checkout)
  return {
    items: cart.map((line) => ({
      productId: line.id,
      quantity: line.quantity,
      deliveryDate: line.date,
      deliveryTime: line.time,
      dedication: line.dedication,
    })),
    deliveryMethod: cleanCheckout.method,
    paymentMethod: cleanCheckout.payment,
    address: cleanCheckout.address,
    orderDedication: cleanCheckout.hasDedication ? cleanCheckout.dedication : '',
  }
}
