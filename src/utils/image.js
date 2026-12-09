export function imageSource(name, baseUrl = '/') {
  if (/^(https?:)?\/\//i.test(name || '')) return name
  const filename = name?.replace(/^\/?assets\/images\//, '') || ''
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  return `${base}assets/images/${filename}`
}

export function imageAttributes({ width, height, loading = 'lazy', decoding = 'async' } = {}) {
  return { width, height, loading, decoding }
}