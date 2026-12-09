import { useEffect, useState } from 'react'
import Header from './components/layout/Header.jsx'
import Footer from './components/layout/Footer.jsx'
import Toast from './components/ui/Toast.jsx'
import AboutPage from './pages/AboutPage.jsx'
import AdminPage from './pages/AdminPage.jsx'
import CartPage from './pages/CartPage.jsx'
import ContactPage from './pages/ContactPage.jsx'
import HomePage from './pages/HomePage.jsx'
import MyOrdersPage from './pages/MyOrdersPage.jsx'
import ProductDetailPage from './pages/ProductDetailPage.jsx'
import ProductsPage from './pages/ProductsPage.jsx'
import { supabase } from './lib/supabase.js'
import {
  ADMIN_USER_ID,
  addCartItem,
  createOrder,
  ensureSession,
  listCartItems,
  listProducts,
  removeCartItem,
  setCartItemQuantity,
} from './services/store.js'
import { LIMITS, makeLineKey, parseStorageValue, sanitizeCart, sanitizeCheckout, sanitizeText, TIME_SLOTS } from './utils/cartIntegrity.js'
import { normalizeAppPath, resolveAppHref } from './utils/routes.js'
import './legacy.css'
import './florilys.css'

const CART_KEY = 'florilys_cart'
const CHECKOUT_KEY = 'florilys_checkout'

function localTodayString() {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
}

function localToday() {
  const today = new Date()
  return new Date(today.getFullYear(), today.getMonth(), today.getDate())
}

function readStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key)
    if (raw === null) return { value: fallback, valid: true }
    const parsed = parseStorageValue(raw)
    return parsed.valid ? { value: parsed.value, valid: true } : { value: fallback, valid: false }
  } catch {
    return { value: fallback, valid: false }
  }
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export default function AppRoot() {
  const [location, setLocation] = useState(() => `${window.location.pathname}${window.location.search}`)
  const [checkout, setCheckout] = useState(() => sanitizeCheckout(readStorage(CHECKOUT_KEY, {}).value))
  const [products, setProducts] = useState([])
  const [cart, setCart] = useState([])
  const [user, setUser] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [dataReady, setDataReady] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [toast, setToast] = useState('')
  const userId = user?.id

  useEffect(() => {
    if (!supabase) return undefined

    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      setUser(session?.user || null)
      setDataReady(false)
    })

    ensureSession()
      .then((session) => { if (active) setUser(session.user) })
      .catch((sessionError) => { if (active) setError(sessionError.message) })
      .finally(() => { if (active) setAuthReady(true) })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [retry])

  useEffect(() => {
    if (!authReady || !userId) return undefined
    let active = true

    const loadStore = async () => {
      try {
        const [catalog, remoteCart] = await Promise.all([listProducts(), listCartItems()])
        const migrationKey = `florilys_remote_cart_migrated_${userId}`
        let migrated = false
        try {
          migrated = window.localStorage.getItem(migrationKey) === '1'
        } catch {
          migrated = true
        }

        if (!migrated) {
          if (remoteCart.length === 0) {
            const legacy = readStorage(CART_KEY, [])
            const sanitized = sanitizeCart(legacy.value, { catalog, today: localToday() })
            for (const item of sanitized.cart) {
              await addCartItem({
                id: item.id,
                quantity: item.quantity,
                date: item.date,
                time: item.time,
                dedication: item.dedication,
              })
            }
            if (!legacy.valid || sanitized.issues.length) {
              setToast('Se descartaron datos locales inválidos del carrito.')
            }
          }
          try {
            window.localStorage.setItem(migrationKey, '1')
          } catch {
            setToast('El carrito remoto está activo, pero el navegador no pudo registrar su importación local.')
          }
        }

        const savedCart = await listCartItems()
        if (!active) return
        setProducts(catalog)
        setCart(savedCart)
      } catch (loadError) {
        if (active) setError(loadError.message)
      } finally {
        if (active) setDataReady(true)
      }
    }

    loadStore()
    return () => { active = false }
  }, [authReady, userId, retry])

  useEffect(() => {
    const sync = () => setLocation(`${window.location.pathname}${window.location.search}`)
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])
  useEffect(() => { writeStorage(CHECKOUT_KEY, checkout) }, [checkout])
  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(''), 3500)
    return () => window.clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    const path = normalizeAppPath(window.location.pathname, import.meta.env.BASE_URL)
    document.title = path === '/productos' || path === '/ramos' ? 'Ramos | Florilys' : path === '/carrito' ? 'Tu pedido | Florilys' : path === '/pedidos' ? 'Mis pedidos | Florilys' : path === '/admin' ? 'Administración | Florilys' : path === '/contacto' ? 'Contacto | Florilys' : path === '/nosotros' || path === '/quienes-somos' ? 'Quiénes somos | Florilys' : path.startsWith('/detalle') ? 'Detalle | Florilys' : 'Florilys | Flores para almas libres'
  }, [location])

  const navigate = (href) => {
    window.history.pushState({}, '', resolveAppHref(href, import.meta.env.BASE_URL))
    setLocation(`${window.location.pathname}${window.location.search}`)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const refreshStore = async () => {
    const [catalog, savedCart] = await Promise.all([listProducts(), listCartItems()])
    setProducts(catalog)
    setCart(savedCart)
  }

  const addToCart = async (product, options = {}) => {
    const date = options.date || localTodayString()
    const time = TIME_SLOTS.includes(options.time) ? options.time : TIME_SLOTS[0]
    const key = makeLineKey(product.id, date, time)
    const existing = cart.find((item) => item.key === key)
    const productQuantity = cart.filter((item) => item.id === product.id).reduce((sum, item) => sum + item.quantity, 0)
    if (existing?.quantity >= LIMITS.MAX_QTY) {
      setToast('Máximo 10 unidades por ramo')
      return false
    }
    if (product.stock != null && productQuantity >= product.stock) {
      setToast(product.stock === 0 ? 'Este ramo está agotado.' : 'No hay unidades suficientes en inventario.')
      return false
    }
    if (!existing && cart.length >= LIMITS.MAX_LINES) {
      setToast('Tu carrito alcanzó el máximo de ramos')
      return false
    }

    try {
      await addCartItem({
        id: product.id,
        quantity: 1,
        date,
        time,
        dedication: sanitizeText(options.dedication, LIMITS.ITEM_DEDICATION),
      })
      setCart(await listCartItems())
      setToast(`${product.name} añadido al carrito`)
      return true
    } catch (addError) {
      setToast(addError.message)
      return false
    }
  }

  const changeCartQuantity = async (item, amount) => {
    if (amount > 0) {
      const product = products.find((entry) => entry.id === item.id)
      const totalForProduct = cart.filter((entry) => entry.id === item.id).reduce((sum, entry) => sum + entry.quantity, 0)
      if (product?.stock != null && totalForProduct + amount > product.stock) {
        setToast('No hay unidades suficientes en inventario.')
        return
      }
    }
    await setCartItemQuantity(item.remoteId, item.quantity + amount)
    setCart(await listCartItems())
  }

  const deleteCartItem = async (item) => {
    await removeCartItem(item.remoteId)
    setCart(await listCartItems())
  }

  const submitOrder = async (details) => {
    const order = await createOrder(details)
    setCart(await listCartItems())
    try {
      setProducts(await listProducts())
    } catch (refreshError) {
      setToast(`Pedido registrado; no se pudo actualizar el catálogo: ${refreshError.message}`)
    }
    return order
  }
  const retryConnection = () => {
    setAuthReady(false)
    setDataReady(false)
    setError('')
    setRetry((value) => value + 1)
  }

  const pathname = normalizeAppPath(window.location.pathname, import.meta.env.BASE_URL).replace(/\/$/, '') || '/'
  const page = pathname === '/ramos' ? '/productos' : pathname === '/quienes-somos' ? '/nosotros' : pathname
  const cartCount = cart.reduce((sum, item) => sum + Number(item.quantity || 1), 0)
  const product = products.find((item) => item.id === new URLSearchParams(window.location.search).get('id'))
  let content

  if (!supabase) {
    content = <main className="container empty"><h1>No pudimos conectar con Supabase.</h1><p role="alert">Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY en el entorno de esta publicación. Añádelas en la configuración del hosting y vuelve a desplegar.</p></main>
  } else if (!authReady || !dataReady) {
    content = <main className="container empty"><h1>{error ? 'No pudimos conectar con Supabase.' : 'Preparando tu tienda…'}</h1>{error && <><p role="alert">{error}</p><button className="btn" type="button" onClick={retryConnection}>Reintentar</button></>}</main>
  } else if (error) {
    content = <main className="container empty"><h1>No pudimos cargar la tienda.</h1><p role="alert">{error}</p><button className="btn" type="button" onClick={retryConnection}>Reintentar</button></main>
  } else if (page === '/productos') content = <ProductsPage products={products} navigate={navigate} addToCart={addToCart} />
  else if (page === '/detalle') content = product ? <ProductDetailPage key={product.id} product={product} addToCart={addToCart} /> : <main className="container empty"><h1>Ramo no encontrado</h1><a className="btn" href={resolveAppHref('/productos', import.meta.env.BASE_URL)} onClick={(event) => { event.preventDefault(); navigate('/productos') }}>Ver ramos</a></main>
  else if (page === '/carrito') content = <CartPage cart={cart} products={products} checkout={checkout} setCheckout={setCheckout} navigate={navigate} showToast={setToast} changeQuantity={changeCartQuantity} removeItem={deleteCartItem} submitOrder={submitOrder} />
  else if (page === '/pedidos') content = <MyOrdersPage user={user} products={products} showToast={setToast} />
  else if (page === '/admin') content = <AdminPage user={user} products={products} refreshStore={refreshStore} showToast={setToast} />
  else if (page === '/nosotros') content = <AboutPage navigate={navigate} />
  else if (page === '/contacto') content = <ContactPage showToast={setToast} />
  else content = <HomePage products={products} navigate={navigate} addToCart={addToCart} />

  return <><a className="skip-link" href="#main-content">Saltar al contenido principal</a><Header page={page} cartCount={cartCount} navigate={navigate} isAdmin={user?.id === ADMIN_USER_ID} />{content}<Footer navigate={navigate} /><Toast message={toast} /><div className="petals" data-page={page} aria-hidden="true">{Array.from({ length: 5 }, (_, index) => <span className="petal" key={index} style={{ left: `${12 + index * 19}%`, '--size': `${7 + (index % 3) * 3}px`, '--duration': `${13 + (index % 4) * 2}s`, '--delay': `${index * -1.7}s` }} />)}</div></>
}
