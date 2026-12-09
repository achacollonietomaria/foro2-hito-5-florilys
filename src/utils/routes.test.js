import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeAppPath, resolveAppHref } from './routes.js'

test('preserves the repository base in GitHub Pages links', () => {
  const baseUrl = '/hito-5-florilys-foro-1/'
  assert.equal(resolveAppHref('/productos', baseUrl), '/hito-5-florilys-foro-1/productos')
  assert.equal(resolveAppHref('/detalle?id=amanecer', baseUrl), '/hito-5-florilys-foro-1/detalle?id=amanecer')
  assert.equal(resolveAppHref('/', baseUrl), '/hito-5-florilys-foro-1/')
})

test('normalizes GitHub Pages paths for client-side route matching', () => {
  const baseUrl = '/hito-5-florilys-foro-1/'
  assert.equal(normalizeAppPath('/hito-5-florilys-foro-1/productos', baseUrl), '/productos')
  assert.equal(normalizeAppPath('/hito-5-florilys-foro-1/', baseUrl), '/')
})

test('keeps root-host routes and external links unchanged', () => {
  assert.equal(resolveAppHref('/productos', '/'), '/productos')
  assert.equal(normalizeAppPath('/productos', '/'), '/productos')
  assert.equal(resolveAppHref('https://example.com', '/hito-5-florilys-foro-1/'), 'https://example.com')
})
