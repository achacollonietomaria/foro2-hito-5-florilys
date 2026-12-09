import { useState } from 'react'
import AppLink from '../navigation/AppLink.jsx'
import Button from '../ui/Button.jsx'
import Icon from '../ui/Icon.jsx'
import Image from '../ui/Image.jsx'
import { money } from '../../utils/money.js'

export default function ProductCard({ product, navigate, addToCart }) {
  const [added, setAdded] = useState(false)
  const handleAdd = async () => {
    if (await addToCart(product) === false) return
    setAdded(true)
    window.setTimeout(() => setAdded(false), 2200)
  }

  return <article className="product-card" data-color={product.color} data-price={product.price}>
    <AppLink className="product-image" href={`/detalle?id=${product.id}`} navigate={navigate}><Image src={product.image} alt={`Ramo ${product.name}`} width="600" height="650" /></AppLink>
    <div className="type">{product.type}</div>
    <h3><AppLink href={`/detalle?id=${product.id}`} navigate={navigate}>{product.name}</AppLink></h3>
    <div className="price">{money(product.price)}</div>
    <small className="product-availability">{product.stock == null ? 'Disponibilidad por confirmar' : product.stock === 0 ? 'Agotado' : `${product.stock} disponibles`}</small>
    <Button variant="outline" className={added ? 'added' : ''} onClick={handleAdd} disabled={product.stock === 0} aria-label={added ? `${product.name} agregado al carrito` : `Añadir ${product.name} al carrito`}>{added ? <>Agregado <Icon name="check" /></> : <>Añadir <Icon name="arrow" /></>}</Button>
  </article>
}