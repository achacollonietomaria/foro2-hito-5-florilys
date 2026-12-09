import { useCallback, useEffect, useRef, useState } from 'react'
import Main from '../components/layout/Main.jsx'
import Button from '../components/ui/Button.jsx'
import Field from '../components/ui/Field.jsx'
import PageIntro from '../components/ui/PageIntro.jsx'
import {
  ADMIN_USER_ID,
  deleteOrder,
  deleteProduct,
  insertProduct,
  listOrders,
  signInAdmin,
  signOutAdmin,
  updateProduct,
} from '../services/store.js'
import { fromProduct, toProduct } from '../utils/adminProduct.js'
import { money } from '../utils/money.js'

const emptyProduct = {
  id: '',
  name: '',
  type: '',
  category: '',
  price: '',
  stock: '',
  color: '',
  image: '',
  description: '',
  tags: '',
  featured: false,
}

export default function AdminPage({ user, products, refreshStore, showToast }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [form, setForm] = useState(emptyProduct)
  const [saving, setSaving] = useState(false)
  const [orders, setOrders] = useState([])
  const [ordersError, setOrdersError] = useState('')
  const productFormRef = useRef(null)
  const isAdmin = user?.id === ADMIN_USER_ID

  const loadOrders = useCallback(async () => {
    if (!isAdmin) return
    try {
      const currentOrders = await listOrders()
      setOrders(currentOrders)
      setOrdersError('')
    } catch (error) {
      setOrdersError(error.message)
    }
  }, [isAdmin])

  useEffect(() => {
    if (!isAdmin) return undefined
    let active = true
    listOrders()
      .then((currentOrders) => { if (active) setOrders(currentOrders) })
      .catch((error) => { if (active) setOrdersError(error.message) })
    return () => { active = false }
  }, [isAdmin])

  const updateForm = (field, value) => setForm((current) => ({ ...current, [field]: value }))

  const editProduct = (product) => {
    setForm({ ...fromProduct(product), originalId: product.id })
    productFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const login = async (event) => {
    event.preventDefault()
    setAuthBusy(true)
    try {
      await signInAdmin(email.trim(), password)
      setPassword('')
      showToast('Sesión de administración iniciada.')
    } catch (error) {
      showToast(error.message)
    } finally {
      setAuthBusy(false)
    }
  }

  const logout = async () => {
    try {
      await signOutAdmin()
      showToast('Sesión de administración cerrada.')
    } catch (error) {
      showToast(error.message)
    }
  }

  const saveProduct = async (event) => {
    event.preventDefault()
    setSaving(true)
    try {
      const product = toProduct(form)
      if (!product.id || !product.name || !product.type || !product.color || !product.image || !Number.isFinite(product.price) || product.price < 0) {
        showToast('Completa los campos obligatorios con valores válidos.')
        return
      }
      if (product.stock !== null && (!Number.isInteger(product.stock) || product.stock < 0)) {
        showToast('El inventario debe ser un entero no negativo o quedar vacío si aún no se conoce.')
        return
      }

      if (form.originalId) {
        const changes = { ...product }
        delete changes.id
        await updateProduct(form.originalId, changes)
      } else {
        await insertProduct(product)
      }
      setForm(emptyProduct)
      showToast('Producto guardado.')
      try {
        await refreshStore()
      } catch (error) {
        showToast(`Producto guardado, pero no se pudo actualizar la vista: ${error.message}`)
      }
    } catch (error) {
      showToast(error.message)
    } finally {
      setSaving(false)
    }
  }

  const removeProduct = async (product) => {
    if (!window.confirm(`¿Eliminar "${product.name}"? No se puede borrar si está asociado a un carrito o pedido.`)) return
    try {
      await deleteProduct(product.id)
      showToast('Producto eliminado.')
      try {
        await refreshStore()
      } catch (error) {
        showToast(`Producto eliminado, pero no se pudo actualizar la vista: ${error.message}`)
      }
    } catch (error) {
      showToast(error.message)
    }
  }

  const removeOrder = async (order) => {
    if (!window.confirm(`¿Eliminar el pedido ${order.id}? Esta acción no se puede deshacer.`)) return
    try {
      await deleteOrder(order.id)
      showToast('Pedido eliminado.')
      await loadOrders()
    } catch (error) {
      showToast(error.message)
    }
  }

  if (!isAdmin) {
    return <Main className="container">
      <PageIntro container={false} eyebrow="Acceso restringido" title="Administración." titleClassName="page-title" description="Solo puede acceder la cuenta administrativa autorizada." />
      <form className="form-panel admin-login" onSubmit={login}>
        <Field id="admin-email" label="Correo"><input id="admin-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
        <Field id="admin-password" label="Contraseña"><input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></Field>
        <Button type="submit" disabled={authBusy}>{authBusy ? 'Validando…' : 'Iniciar sesión'}</Button>
      </form>
    </Main>
  }

  return <Main className="container">
    <PageIntro container={false} eyebrow="Cuenta autorizada" title="Administración." titleClassName="page-title" description="Gestiona el catálogo y revisa los pedidos. El acceso a los datos se vuelve a validar mediante RLS en Supabase." />
    <p>UID autorizado: <code>{ADMIN_USER_ID}</code></p>
    <Button variant="outline" onClick={logout}>Cerrar sesión</Button>
    <section className="admin-section" ref={productFormRef}>
      <h2>{form.originalId ? 'Editar producto' : 'Crear producto'}</h2>
      <p>Un inventario vacío significa que la existencia no está confirmada; el servidor no aceptará pedidos hasta que registres una cantidad real.</p>
      <form className="form-panel" onSubmit={saveProduct}>
        <div className="form-grid"><Field id="product-id" label="ID único"><input id="product-id" required readOnly={Boolean(form.originalId)} value={form.id} onChange={(event) => updateForm('id', event.target.value)} /></Field><Field id="product-name" label="Nombre"><input id="product-name" required maxLength="120" value={form.name} onChange={(event) => updateForm('name', event.target.value)} /></Field></div>
        <div className="form-grid"><Field id="product-type" label="Tipo"><input id="product-type" required maxLength="120" value={form.type} onChange={(event) => updateForm('type', event.target.value)} /></Field><Field id="product-category" label="Categoría (opcional)"><input id="product-category" value={form.category || ''} onChange={(event) => updateForm('category', event.target.value)} /></Field></div>
        <div className="form-grid"><Field id="product-price" label="Precio (Bs.)"><input id="product-price" type="number" min="0" step="0.01" required value={form.price} onChange={(event) => updateForm('price', event.target.value)} /></Field><Field id="product-stock" label="Stock (vacío = no confirmado)"><input id="product-stock" type="number" min="0" step="1" value={form.stock} onChange={(event) => updateForm('stock', event.target.value)} /></Field></div>
        <div className="form-grid"><Field id="product-color" label="Color"><input id="product-color" required maxLength="40" value={form.color} onChange={(event) => updateForm('color', event.target.value)} /></Field><Field id="product-image" label="Ruta de imagen"><input id="product-image" required maxLength="500" value={form.image} onChange={(event) => updateForm('image', event.target.value)} /></Field></div>
        <Field id="product-description" label="Descripción"><textarea id="product-description" rows="3" value={form.description} onChange={(event) => updateForm('description', event.target.value)} /></Field>
        <Field id="product-tags" label="Etiquetas separadas por coma"><input id="product-tags" value={form.tags} onChange={(event) => updateForm('tags', event.target.value)} /></Field>
        <label className="admin-featured"><input type="checkbox" checked={Boolean(form.featured)} onChange={(event) => updateForm('featured', event.target.checked)} /> Mostrar en destacados</label>
        <div className="admin-actions"><Button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar producto'}</Button>{form.originalId && <Button type="button" variant="outline" onClick={() => setForm(emptyProduct)}>Cancelar edición</Button>}</div>
      </form>
    </section>
    <section className="admin-section">
      <h2>Catálogo ({products.length})</h2>
      <div className="admin-list">{products.map((product) => <article className="admin-row" key={product.id}><div><strong>{product.name}</strong><p>{product.id} · {money(product.price)} · {product.stock == null ? 'Stock no confirmado' : `${product.stock} en stock`}</p></div><div className="admin-actions"><Button variant="outline" onClick={() => editProduct(product)}>Editar</Button><Button variant="outline" onClick={() => removeProduct(product)}>Eliminar</Button></div></article>)}</div>
    </section>
    <section className="admin-section">
      <h2>Pedidos ({orders.length})</h2>
      {ordersError && <p className="field-error" role="alert">{ordersError}</p>}
      {orders.length === 0 ? <p>No hay pedidos disponibles.</p> : <div className="admin-list">{orders.map((order) => <article className="admin-row" key={order.id}><div><strong>{order.customer_name} · {money(order.total)}</strong><p>{order.id} · {order.status} · {new Date(order.created_at).toLocaleString('es-BO')}</p><p>{order.order_items.map((item) => `${item.quantity} × ${item.product_name}`).join(', ')}</p></div><Button variant="outline" onClick={() => removeOrder(order)}>Eliminar pedido</Button></article>)}</div>}
    </section>
  </Main>
}
