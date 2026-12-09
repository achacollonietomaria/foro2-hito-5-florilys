import test from 'node:test'
import assert from 'node:assert/strict'
import { imageSource } from './image.js'

test('resolves local image names from the site base path', () => {
  assert.equal(imageSource('pink-bouquet.jpg', '/'), '/assets/images/pink-bouquet.jpg')
  assert.equal(imageSource('pink-bouquet.jpg', '/hito-5-florilys-foro-1/'), '/hito-5-florilys-foro-1/assets/images/pink-bouquet.jpg')
})

test('normalizes existing local image paths and preserves external URLs', () => {
  assert.equal(imageSource('/assets/images/pink-bouquet.jpg', '/hito-5-florilys-foro-1/'), '/hito-5-florilys-foro-1/assets/images/pink-bouquet.jpg')
  assert.equal(imageSource('https://example.com/pink-bouquet.jpg', '/'), 'https://example.com/pink-bouquet.jpg')
})
