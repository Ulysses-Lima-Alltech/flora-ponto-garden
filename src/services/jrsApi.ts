import type { Product, ProductCategory } from '../types/catalog'

import {
  getLegacyProductMetadata,
  rememberJrsProduct,
} from '../data/products'

import {
  loadEnrichmentCatalog,
  getCloudProductEnrichment,
  getEnrichmentStatus,
} from './enrichmentApi'

const baseUrl = (
  import.meta.env.VITE_FLORA_API_URL ||
  'http://127.0.0.1:3001'
).replace(/\/+$/, '')

export class ProductApiError extends Error {
  public readonly status: number
  public readonly code: string

  constructor(status: number, message: string, code = 'API_UNAVAILABLE') {
    super(message)
    this.status = status
    this.code = code
  }
}

interface JrsProduct {
  id: number | null
  codRef: string
  codPro: string | null
  description: string
  technicalDescription?: string | null
  unit?: string | null
  salePrice?: number | null
  currentStock: number | null
  active: boolean | null
  available: boolean
  groupId: number | null
  groupDescription: string
  familyId: number | null
  familyDescription: string
  barcodes: string[]
  primaryImageUrl?: string | null
  fetchedAt: string | null
  availabilityConfirmed?: boolean
  cacheStatus?: 'fresh' | 'stale'
}

function categoryFor(p: JrsProduct): ProductCategory {
  if (p.groupId === 22 || p.familyId === 13) {
    return 'herbs-spices'
  }

  if (p.groupId === 19) {
    return 'fertilizers'
  }

  if (p.groupId !== null && [2, 3, 14, 35].includes(p.groupId)) {
    return 'flowers-plants'
  }

  return 'other'
}

const PRODUCT_CACHE_TTL_MS = 30_000
const PRODUCT_CACHE_MAX_SIZE = 256

const productCache = new Map<
  string,
  {
    product: JrsProduct
    expiresAt: number
  }
>()

function getCachedProduct(path: string): JrsProduct | undefined {
  const cached = productCache.get(path)

  if (!cached) return undefined

  if (Date.now() >= cached.expiresAt) {
    productCache.delete(path)
    return undefined
  }

  return cached.product
}

function cacheProduct(path: string, product: JrsProduct) {
  const entry = {
    product,
    expiresAt: product.cacheStatus === 'stale' ? Date.now() + 3_000 : Math.min(Date.now() + PRODUCT_CACHE_TTL_MS, product.fetchedAt ? Date.parse(product.fetchedAt) + 300_000 : Date.now() + PRODUCT_CACHE_TTL_MS),
  }

  productCache.set(path, entry)

  // Permitir que a pagina de detalhes reutilize
  // o produto consultado pelo scanner.
  productCache.set(
    `reference/${encodeURIComponent(product.codRef)}`,
    entry
  )

  while (productCache.size > PRODUCT_CACHE_MAX_SIZE) {
    const oldest = productCache.keys().next()

    if (oldest.done) break

    productCache.delete(oldest.value)
  }
}

async function requestProduct(
  path: string,
  signal?: AbortSignal
): Promise<JrsProduct> {
  try {
    if (signal?.aborted) {
      throw new DOMException('Consulta cancelada.', 'AbortError')
    }

    const cached = getCachedProduct(path)

    if (cached) {
      console.info('[Flora] Produto recuperado do cache.')
      return cached
    }

    const timeout = AbortSignal.timeout(35000)

    const response = await fetch(
      `${baseUrl}/api/products/${path}`,
      {
        signal: signal
          ? AbortSignal.any([signal, timeout])
          : timeout,

        cache: 'no-store',
      }
    )

    if (!response.ok) {
      const errorPayload = await response.json().catch(() => undefined) as {
        code?: unknown
        message?: unknown
      } | undefined
      const code = typeof errorPayload?.code === 'string'
        ? errorPayload.code
        : response.status === 404
          ? 'PRODUCT_NOT_FOUND'
          : response.status === 400
            ? 'INVALID_PRODUCT_IDENTIFIER'
            : response.status === 504
              ? 'API_TIMEOUT'
              : response.status >= 500
                ? 'API_UNAVAILABLE'
                : 'INTERNAL_ERROR'
      throw new ProductApiError(
        response.status,
        typeof errorPayload?.message === 'string'
          ? errorPayload.message
          : code === 'PRODUCT_NOT_FOUND'
            ? 'Produto não encontrado.'
            : code === 'INVALID_PRODUCT_IDENTIFIER'
              ? 'Identificador do produto inválido.'
              : code === 'API_TIMEOUT'
                ? 'A consulta comercial excedeu o tempo limite.'
                : 'As informações comerciais estão temporariamente indisponíveis.',
        code
      )
    }

    let payload: { success: boolean; data: JrsProduct }
    try {
      payload = await response.json() as { success: boolean; data: JrsProduct }
    } catch {
      throw new ProductApiError(502, 'O serviço retornou uma resposta inválida.', 'API_UNAVAILABLE')
    }

    const product = payload.data

    if (
      !payload.success ||
      !product ||
      typeof product.codRef !== 'string' ||
      !product.codRef ||
      typeof product.description !== 'string'
    ) {
      throw new ProductApiError(
        502,
        'O serviço retornou dados inválidos para o produto.',
        'API_UNAVAILABLE'
      )
    }

    cacheProduct(path, product)
    return product

  } catch (error) {

    if (signal?.aborted || error instanceof ProductApiError) {
      throw error
    }

    throw new ProductApiError(
      503,
      'As informações comerciais estão temporariamente indisponíveis.',
      'API_UNAVAILABLE'
    )
  }
}

async function lookup(
  path: string,
  signal?: AbortSignal
): Promise<Product> {

  // Consultar as duas fontes simultaneamente.
  const enrichmentLoad = loadEnrichmentCatalog()

  const p = await requestProduct(path, signal)

  // Aguardar somente quando ainda nao existe cache.
  if (!getEnrichmentStatus().loaded) {
    await enrichmentLoad
  }

  if (signal?.aborted) {
    throw new DOMException('Consulta cancelada.', 'AbortError')
  }

  // Conhecimento atualizado pelo backend.
  const enrichment = getCloudProductEnrichment(p.codRef)

  // Base local de contingencia.
  const metadata = getLegacyProductMetadata(p.codRef)

  const category = categoryFor(p)

  // Preservar as descricoes oficiais e complementares.
  const complementaryDescription = enrichment
    ? enrichment.complementaryDescription
    : metadata?.description

  const descriptions = [
    p.technicalDescription?.trim(),
    complementaryDescription?.trim(),
  ].filter((value): value is string =>
    Boolean(value && value !== p.description.trim())
  )

  const description =
    [...new Set(descriptions)].join('\n\n') ||
    p.description

  const product: Product = {
    id: p.codRef,
    code: p.codRef,
    jrsId: p.id ?? undefined,
    codPro: p.codPro ?? undefined,

    name: p.description,
    description,

    category,
    categoryLabel: p.groupDescription || 'Outros',

    image:
      enrichment?.imageUrl ||
      metadata?.image ||
      p.primaryImageUrl ||
      '/products/product-placeholder.svg',

    plantProfileId: enrichment
      ? enrichment.plantProfileId ?? undefined
      : metadata?.plantProfileId,

    searchText: [
      p.codRef,
      p.codPro,
      p.description,
      p.groupDescription,
      p.familyDescription,
      complementaryDescription || '',
    ].join(' '),

    salePrice: typeof p.salePrice === 'number' && p.salePrice > 0 ? p.salePrice : null,
    unit: p.unit?.trim() || undefined,
    currentStock: p.currentStock,
    active: p.active ?? undefined,
    available: p.availabilityConfirmed !== false && p.available,
    availabilityConfirmed: p.availabilityConfirmed ?? true,

    groupId: p.groupId ?? undefined,
    familyId: p.familyId ?? undefined,

    barcodes: p.barcodes,
    fetchedAt: p.fetchedAt ?? undefined,
  }

  rememberJrsProduct(product)

  return product
}

export const fetchProductByReference = (
  code: string,
  signal?: AbortSignal
) => lookup(
  `reference/${encodeURIComponent(code)}`,
  signal
)

export const fetchProductByBarcode = (
  code: string,
  signal?: AbortSignal
) => lookup(
  `barcode/${encodeURIComponent(code)}`,
  signal
)

export const fetchProductByCode = (
  code: string,
  signal?: AbortSignal
) => lookup(
  `code/${encodeURIComponent(code)}`,
  signal
)