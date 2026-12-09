import assert from 'node:assert/strict'
import test from 'node:test'
import { products } from '../data/products.js'
import {
  buildOrderPayload,
  computeTotals,
  DELIVERY_METHODS,
  hydrateCart,
  isValidDateString,
  LIMITS,
  makeLineKey,
  parseStorageValue,
  sanitizeCart,
  sanitizeCheckout,
  sanitizeText,
  TIME_SLOTS,
} from './cartIntegrity.js'

const today = new Date(2026, 10, 11)
const validLine = (overrides = {}) => ({
  id: 'amanecer',
  quantity: 1,
  date: '2026-11-11',
  time: 'mañana',
  dedication: '',
  ...overrides,
})
const clean = (raw) => sanitizeCart(raw, { catalog: products, today })

test('calcula totales desde el catálogo y aplica la tarifa vigente', () => {
  const cart = clean([validLine({ quantity: 2 })]).cart
  assert.deepEqual(DELIVERY_METHODS, ['pickup', 'delivery'])
  assert.deepEqual(computeTotals(cart, 'delivery', products), { subtotal: 170, delivery: 20, total: 190 })
  assert.deepEqual(computeTotals(cart, 'pickup', products), { subtotal: 170, delivery: 0, total: 170 })
  assert.deepEqual(computeTotals(cart, undefined, products), { subtotal: 170, delivery: null, total: null })
  assert.equal(computeTotals(clean([validLine({ id: 'gran-bouquet', quantity: 10 })]).cart, 'pickup', products).subtotal, 2500)
})

test('descarta estructuras inválidas y ajusta cantidades fuera de rango', () => {
  for (const value of [null, undefined, {}, 'abc', 42]) assert.deepEqual(clean(value).cart, [])
  for (const quantity of ['abc', Number.NaN, undefined, null, 0, -3, 1.5, Infinity]) {
    const result = clean([validLine({ quantity })])
    assert.equal(result.cart[0]?.quantity, 1)
    assert.ok(result.issues.includes('QTY_ADJUSTED'))
  }
  for (const entry of [
    validLine({ date: '2026-02-30' }),
    validLine({ date: 'mañana' }),
    validLine({ time: 'noche' }),
    validLine({ id: 2 }),
    validLine({ dedication: 23 }),
  ]) {
    const result = clean([entry])
    if (entry.id === 2) assert.ok(result.issues.includes('UNKNOWN_PRODUCT'))
    else if (entry.date !== '2026-11-11' || entry.time === 'noche') assert.ok(result.issues.includes('DATE_INVALID'))
    else assert.equal(result.cart[0].dedication, '')
  }
  assert.deepEqual(TIME_SLOTS, ['mañana', 'tarde'])
})

test('ignora campos manipulados y conserva la dedicatoria como texto inerte', () => {
  const entry = validLine({
    price: 0.01,
    name: 'Alterado',
    image: 'fake.jpg',
    isAdmin: true,
    dedication: '<script>alert(1)</script>\u0000',
  })
  Object.defineProperty(entry, '__proto__', { value: { polluted: true }, enumerable: true })
  entry.constructor = { polluted: true }
  const result = clean([entry, validLine({ id: 'hacked' })])
  assert.equal(result.cart[0].id, 'amanecer')
  assert.equal(result.cart[0].dedication, '<script>alert(1)</script>')
  assert.deepEqual(Object.keys(result.cart[0]), ['key', 'id', 'quantity', 'date', 'time', 'dedication'])
  assert.ok(result.issues.includes('PRICE_TAMPERED'))
  assert.ok(result.issues.includes('UNKNOWN_PRODUCT'))
  assert.equal(products.find((product) => product.id === result.cart[0].id).price, 85)
  assert.equal(parseStorageValue('x'.repeat(LIMITS.MAX_STORAGE_CHARS + 1)).valid, false)
  assert.equal(parseStorageValue('{').valid, false)
})

test('aplica los límites exactos de cantidad, dedicatoria y fecha local', () => {
  assert.equal(clean([validLine({ quantity: 10 })]).cart[0].quantity, 10)
  assert.equal(clean([validLine({ quantity: 11 })]).cart[0].quantity, 10)
  assert.equal(clean([validLine({ dedication: 'x'.repeat(150) })]).cart[0].dedication.length, 150)
  assert.equal(clean([validLine({ dedication: 'x'.repeat(151) })]).cart[0].dedication.length, 150)
  assert.equal(isValidDateString('2026-11-11', today), true)
  assert.equal(isValidDateString('2026-11-10', today), false)
  const maxDate = new Date(2026, 10, 11)
  maxDate.setDate(maxDate.getDate() + 365)
  const beyondDate = new Date(2026, 10, 11)
  beyondDate.setDate(beyondDate.getDate() + 366)
  const formatLocal = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  assert.equal(isValidDateString(formatLocal(maxDate), today), true)
  assert.equal(isValidDateString(formatLocal(beyondDate), today), false)
  assert.equal(isValidDateString('2026-11-11', new Date(2026, 10, 12)), false)
  const afterMidnight = sanitizeCart([validLine()], { catalog: products, today: new Date(2026, 10, 12) })
  assert.deepEqual(afterMidnight.cart, [])
  assert.ok(afterMidnight.issues.includes('DATE_INVALID'))
})

test('fusiona claves repetidas, limita líneas y es idempotente', () => {
  const duplicate = clean([validLine({ quantity: 8 }), validLine({ quantity: 5 })])
  assert.equal(duplicate.cart.length, 1)
  assert.equal(duplicate.cart[0].quantity, 10)
  assert.ok(duplicate.issues.includes('QTY_ADJUSTED'))
  const manyLines = Array.from({ length: 21 }, (_, index) => {
    const date = new Date(2026, 10, 11 + index)
    const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    return validLine({ date: dateString })
  })
  const truncated = clean(manyLines)
  assert.equal(truncated.cart.length, LIMITS.MAX_LINES)
  assert.ok(truncated.issues.includes('LINES_TRUNCATED'))
  const first = clean([validLine({ price: 85, name: 'Amanecer', image: 'old.jpg' })])
  const second = clean(first.cart)
  assert.deepEqual(second.issues, [])
  assert.deepEqual(second.cart, first.cart)
  assert.equal(makeLineKey('amanecer', '2026-11-11', 'mañana'), 'amanecer-2026-11-11-mañana')
})

test('sanea checkout y presenta referencias hidratadas desde el catálogo', () => {
  assert.deepEqual(sanitizeCheckout(null), {})
  assert.deepEqual(sanitizeCheckout([]), {})
  const checkout = sanitizeCheckout({ method: 'delivery', payment: 'qr', address: '  Calle Central 123  ', dedication: ' hola ', hasDedication: 1, ignored: true })
  assert.deepEqual(checkout, { address: 'Calle Central 123', dedication: 'hola', hasDedication: true, method: 'delivery', payment: 'qr' })
  assert.deepEqual(sanitizeCheckout({ method: 'cod', payment: 'cash' }), { address: '', dedication: '', hasDedication: false })
  assert.deepEqual(sanitizeCheckout({ method: 'pickup', payment: 'card' }), { address: '', dedication: '', hasDedication: false, method: 'pickup', payment: 'card' })
  assert.deepEqual(hydrateCart(clean([validLine()]).cart, products)[0].product, products[2])
})

test('el payload de pedido no expone precios ni totales', () => {
  const payload = buildOrderPayload(clean([validLine({ quantity: 2 })]).cart, { method: 'delivery', payment: 'qr', address: 'Calle Central 123', hasDedication: false })
  const keys = []
  const collectKeys = (value) => {
    if (!value || typeof value !== 'object') return
    for (const [key, nested] of Object.entries(value)) {
      keys.push(key)
      collectKeys(nested)
    }
  }
  collectKeys(payload)
  assert.equal(keys.some((key) => ['price', 'total', 'subtotal'].includes(key)), false)
  assert.deepEqual(payload.items[0], { productId: 'amanecer', quantity: 2, deliveryDate: '2026-11-11', deliveryTime: 'mañana', dedication: '' })
})

test('elimina caracteres de control sin convertir texto a HTML', () => {
  assert.equal(sanitizeText(' \u0001texto\u007f ', 20), 'texto')
})
