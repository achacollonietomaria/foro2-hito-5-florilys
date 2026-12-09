function normalizedBasePath(baseUrl) {
  return baseUrl.replace(/\/+$/, '')
}

export function resolveAppHref(href, baseUrl = '/') {
  if (!href?.startsWith('/') || href.startsWith('//')) return href
  return `${normalizedBasePath(baseUrl)}${href}`
}

export function normalizeAppPath(pathname, baseUrl = '/') {
  const basePath = normalizedBasePath(baseUrl)
  if (!basePath) return pathname
  if (pathname === basePath || pathname === `${basePath}/`) return '/'
  return pathname.startsWith(`${basePath}/`) ? pathname.slice(basePath.length) : pathname
}
