export function toProduct(form) {
  return {
    id: form.id.trim(),
    name: form.name.trim(),
    type: form.type.trim(),
    category: (form.category ?? '').trim() || null,
    price: Number(form.price),
    stock: form.stock === '' ? null : Number(form.stock),
    color: form.color.trim(),
    image: form.image.trim(),
    description: form.description.trim(),
    tags: (form.tags ?? '').split(',').map((tag) => tag.trim()).filter(Boolean),
    featured: Boolean(form.featured),
  }
}

export function fromProduct(product) {
  return {
    ...product,
    category: product.category ?? '',
    price: String(product.price),
    stock: product.stock == null ? '' : String(product.stock),
    tags: (product.tags ?? []).join(', '),
  }
}
