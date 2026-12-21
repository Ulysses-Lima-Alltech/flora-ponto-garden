import { ClipboardList, Info, Minus, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CatalogProductImage } from '../components/products/CatalogProductImage'
import { PageHeader } from '../components/ui/PageHeader'
import { TouchButton } from '../components/ui/TouchButton'
import { getProductById } from '../data/products'
import { fetchProductByReference } from '../services/jrsApi'
import { useKioskStore } from '../store/useKioskStore'
import { formatPrice, formatUnitPrice } from '../utils/formatters'

export function PedidoPage() {
  const orderItems = useKioskStore((state) => state.orderItems)
  const incrementOrderItem = useKioskStore((state) => state.incrementOrderItem)
  const decrementOrderItem = useKioskStore((state) => state.decrementOrderItem)
  const removeFromOrder = useKioskStore((state) => state.removeFromOrder)
  const clearOrder = useKioskStore((state) => state.clearOrder)
  // Bumped when a price arrives, so rows re-read the refreshed product.
  const [, setPricesLoaded] = useState(0)
  const missingPriceIds = orderItems
    .filter((item) => typeof getProductById(item.productId)?.salePrice !== 'number')
    .map((item) => item.productId)
    .join(',')

  // Saved lists survive a restart, but prices live only in memory: fetch them again.
  useEffect(() => {
    if (!missingPriceIds) return
    const controller = new AbortController()
    for (const id of missingPriceIds.split(',')) {
      fetchProductByReference(id, controller.signal)
        .then(() => { if (!controller.signal.aborted) setPricesLoaded((count) => count + 1) })
        .catch(() => undefined)
    }
    return () => controller.abort()
  }, [missingPriceIds])

  const rows = orderItems.flatMap((item) => {
    const product = getProductById(item.productId)
    return product ? [{ product, quantity: item.quantity }] : []
  })
  const pricedRows = rows.filter(({ product }) => typeof product.salePrice === 'number')
  const estimatedTotal = pricedRows.reduce((sum, { product, quantity }) => sum + (product.salePrice ?? 0) * quantity, 0)

  if (rows.length === 0) {
    return <section className="content-page">
      <PageHeader title="Minha lista" />
      <div className="state-panel">
        <ClipboardList aria-hidden="true" />
        <h2>Sua lista está vazia</h2>
        <p>Em qualquer produto, toque em "Adicionar à lista" para reunir aqui os itens que você quer levar até um vendedor.</p>
        <Link className="touch-button touch-button--primary" to="/categorias">Ver catálogo</Link>
      </div>
    </section>
  }

  return <section className="content-page order-page">
    <PageHeader title="Minha lista" subtitle={`${rows.length} produto${rows.length === 1 ? '' : 's'} selecionado${rows.length === 1 ? '' : 's'}`} />
    <div className="order-disclaimer">
      <Info aria-hidden="true" />
      <span>Esta lista é só para consulta. Mostre-a para um vendedor da loja — não é possível comprar pelo totem.</span>
    </div>
    <div className="order-list">
      {rows.map(({ product, quantity }) => (
        <article className="order-item" key={product.id}>
          <CatalogProductImage src={product.image} alt="" />
          <div><span>{product.categoryLabel}</span><strong>{product.name}</strong><small className="order-item-price">{typeof product.salePrice === 'number' ? formatUnitPrice(product.salePrice, product.unit) : 'Preço a confirmar com o vendedor'}</small></div>
          <div className="order-item-controls">
            <button type="button" aria-label="Diminuir quantidade" onClick={() => decrementOrderItem(product.id)} disabled={quantity <= 1}><Minus aria-hidden="true" /></button>
            <b>{quantity}</b>
            <button type="button" aria-label="Aumentar quantidade" onClick={() => incrementOrderItem(product.id)}><Plus aria-hidden="true" /></button>
          </div>
          <button type="button" className="order-item-remove" onClick={() => removeFromOrder(product.id)}><Trash2 aria-hidden="true" />Remover</button>
        </article>
      ))}
    </div>
    {pricedRows.length > 0 && <div className="order-total" role="status">
      <span>{pricedRows.length === rows.length ? 'Total estimado' : `Total estimado de ${pricedRows.length} de ${rows.length} produtos`}</span>
      <strong>{formatPrice(estimatedTotal)}</strong>
      <small>Valores de referência. O preço final é confirmado pelo vendedor.</small>
    </div>}
    <div className="page-section-actions">
      <TouchButton variant="ghost" onClick={clearOrder}><Trash2 aria-hidden="true" />Limpar lista</TouchButton>
    </div>
  </section>
}
