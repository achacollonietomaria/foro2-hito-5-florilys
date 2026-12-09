import assert from 'node:assert/strict'
import test from 'node:test'
import { fromProduct, toProduct } from './adminProduct.js'

test('converts products with nullable category and tags for editing and saving', () => {
  const form = fromProduct({
    id: 'ramo-1',
    name: 'Ramo',
    type: 'Rosas',
    category: null,
    price: 120,
    stock: null,
    color: 'Rojo',
    image: '/ramo.jpg',
    description: '',
    tags: null,
    featured: false,
  })

  assert.equal(form.category, '')
  assert.equal(form.tags, '')
  assert.equal(form.stock, '')

  const product = toProduct({ ...form, category: null })
  assert.equal(product.category, null)
  assert.deepEqual(product.tags, [])
  assert.equal(product.stock, null)
})
