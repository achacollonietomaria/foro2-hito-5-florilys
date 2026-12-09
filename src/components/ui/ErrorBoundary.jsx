import { Component } from 'react'

export default class ErrorBoundary extends Component {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  resetCart = () => {
    try {
      window.localStorage.removeItem('florilys_cart')
      window.localStorage.removeItem('florilys_checkout')
    } catch {
      window.location.reload()
      return
    }
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      return <main className="error-fallback"><div><span className="eyebrow">Florilys</span><h1>Algo no salió como esperábamos.</h1><p>Tu selección puede haberse dañado. Puedes restablecerla para continuar.</p><button className="btn" type="button" onClick={this.resetCart}>Restablecer mi carrito</button></div></main>
    }
    return this.props.children
  }
}