// DeFi Llama API клиент — бесплатный, без ключа
// https://defillama.com/docs/api

const DEFILLAMA_BASE = 'https://api.llama.fi'
// Yields API живёт на отдельном домене: api.llama.fi/pools отдаёт 404,
// актуальный endpoint — yields.llama.fi/pools (формат { status, data }).
const YIELDS_BASE = 'https://yields.llama.fi'

export interface DeFiLlamaProtocol {
  id: string
  name: string
  slug: string
  description: string | null
  chain: string
  category: string
  tvl: number
  change_1d: number | null
  change_7d: number | null
  mcap: number | null
  fdv: number | null
  url: string | null
  twitter: string | null
  github: string | null
  token_symbol: string | null
  token_address: string | null
  listed_at: number | null
}

export interface DeFiLlamaPool {
  pool: string
  chain: string
  project: string
  symbol: string
  tvlUsd: number
  apy: number | null
  apyBase: number | null
  apyReward: number | null
  rewardTokens: string[] | null
  stablecoin: boolean
  ilRisk: string
  exposure: string
  poolMeta: string | null
}

export interface DeFiLlamaTvlHistory {
  date: number
  totalLiquidityUSD: number
}

// Получить все протоколы с TVL
let _protocolsCache: DeFiLlamaProtocol[] | null = null
let _protocolsCacheTime = 0

export async function fetchAllProtocols(): Promise<DeFiLlamaProtocol[]> {
  // Кэш на 30 минут
  if (_protocolsCache && Date.now() - _protocolsCacheTime < 30 * 60 * 1000) {
    return _protocolsCache
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12000)
  const res = await fetch(`${DEFILLAMA_BASE}/protocols`, { signal: controller.signal })
  clearTimeout(timeout)
  
  if (!res.ok) {
    throw new Error(`DeFi Llama API error: ${res.status}`)
  }
  
  const data = await res.json()
  
  const result = data.map((p: any) => ({
    id: p.id || p.slug,
    name: p.name,
    slug: p.slug,
    description: p.description || null,
    chain: p.chain || 'multi',
    category: p.category || 'Other',
    tvl: p.tvl || 0,
    change_1d: p.change_1d || null,
    change_7d: p.change_7d || null,
    mcap: p.mcap || null,
    fdv: p.fdv || null,
    url: p.url || p.website || null,
    twitter: p.twitter || null,
    github: p.github || null,
    token_symbol: p.symbol || null,
    token_address: p.address || null,
    listed_at: p.listed_at || null,
  }))

  _protocolsCache = result
  _protocolsCacheTime = Date.now()

  return result
}

const NON_USER_FACING_CATEGORIES = [
  'Bridge',
  'Oracle',
  'Indexer',
  'Analytics',
  'Infrastructure',
  'Liquid Staking',
  'Restaking',
  'NFT Lending',
  'Insurance',
  'Yield Aggregator',
  'Yield',
  'CDP',
  'Synthetic Issuance',
  'RWA',
  'Repricer',
]

const NON_USER_FACING_NAME_PATTERNS = [
  /staking/i,
  /restak/i,
  /oracle/i,
  /indexer/i,
  /analytics/i,
  /relayer/i,
  /vault/i,
  /aggregat/i,
  /wrap/i,
  /liquid/i,
  /rely/i,
  /rpc/i,
  /node/i,
  /infra/i,
  /feed/i,
  /data/i,
  /monitor/i,
  /explorer/i,
  /keeper/i,
  /automat/i,
  /gas/i,
]

export function isUserFacingProtocol(p: DeFiLlamaProtocol): boolean {
  const cat = (p.category || '').trim()
  if (NON_USER_FACING_CATEGORIES.some(bl => cat.toLowerCase() === bl.toLowerCase())) {
    return false
  }
  if (!p.url && !p.slug) {
    return false
  }
  const name = p.name || ''
  if (NON_USER_FACING_NAME_PATTERNS.some(pat => pat.test(name))) {
    return false
  }
  return true
}

// Получить протоколы с фильтрацией по TVL и сортировкой по росту
export async function fetchTopProtocols(options: {
  minTvl?: number
  maxResults?: number
  sortBy?: 'tvl' | 'change_7d' | 'change_1d'
  category?: string
  chain?: string
} = {}): Promise<DeFiLlamaProtocol[]> {
  const {
    minTvl = 1_000_000, // $1M по умолчанию
    maxResults = 50,
    sortBy = 'change_7d',
    category,
    chain
  } = options
  
  let protocols = await fetchAllProtocols()
  
  protocols = protocols.filter(isUserFacingProtocol)
  
  // Фильтрация
  protocols = protocols.filter(p => p.tvl >= minTvl)
  
  if (category) {
    protocols = protocols.filter(p => 
      p.category.toLowerCase().includes(category.toLowerCase())
    )
  }
  
  if (chain) {
    protocols = protocols.filter(p => 
      p.chain.toLowerCase().includes(chain.toLowerCase())
    )
  }
  
  // Сортировка
  switch (sortBy) {
    case 'change_7d':
      protocols.sort((a, b) => (b.change_7d || 0) - (a.change_7d || 0))
      break
    case 'change_1d':
      protocols.sort((a, b) => (b.change_1d || 0) - (a.change_1d || 0))
      break
    case 'tvl':
    default:
      protocols.sort((a, b) => b.tvl - a.tvl)
      break
  }
  
  return protocols.slice(0, maxResults)
}

// Получить свежие листинги (новые протоколы)
export async function fetchNewListings(days: number = 30): Promise<DeFiLlamaProtocol[]> {
  const protocols = await fetchAllProtocols()
  const cutoff = Math.floor(Date.now() / 1000) - (days * 24 * 60 * 60)
  
  return protocols
    .filter(p => p.listed_at && p.listed_at > cutoff)
    .sort((a, b) => (b.listed_at || 0) - (a.listed_at || 0))
}

// Получить TVL историю протокола
export async function fetchProtocolTvlHistory(slug: string): Promise<DeFiLlamaTvlHistory[]> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  const res = await fetch(`${DEFILLAMA_BASE}/protocol/${slug}`, { signal: controller.signal })
  clearTimeout(timeout)
  
  if (!res.ok) {
    throw new Error(`DeFi Llama protocol API error: ${res.status}`)
  }
  
  const data = await res.json()
  return data.tvl || []
}

// Получить топ пулов по APY
let _poolsCache: DeFiLlamaPool[] | null = null
let _poolsCacheTime = 0

export async function fetchTopPools(options: {
  minTvl?: number
  maxApy?: number
  maxResults?: number
  chain?: string
  stablecoin?: boolean
} = {}): Promise<DeFiLlamaPool[]> {
  const {
    minTvl = 100_000, // $100K
    maxApy = 100, // 100% APY
    maxResults = 50,
    chain,
    stablecoin
  } = options

  // Кэш на 30 минут
  if (_poolsCache && Date.now() - _poolsCacheTime < 30 * 60 * 1000) {
    let filtered = _poolsCache
    if (chain) filtered = filtered.filter(p => p.chain.toLowerCase().includes(chain.toLowerCase()))
    if (typeof stablecoin === 'boolean') filtered = filtered.filter(p => p.stablecoin === stablecoin)
    return filtered.filter(p => p.tvlUsd >= minTvl && (p.apy || 0) <= maxApy && (p.apy || 0) > 0).slice(0, maxResults)
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12000)
  const res = await fetch(`${YIELDS_BASE}/pools`, { signal: controller.signal })
  clearTimeout(timeout)

  if (!res.ok) {
    throw new Error(`DeFi Llama pools API error: ${res.status}`)
  }

  const data = await res.json()
  // yields.llama.fi возвращает { status, data: [...] }; api.llama.fi отдавал { data: [...] }.
  const rows: any[] = Array.isArray(data) ? data : (data.data || [])

  // Фильтрация
  let pools = rows.filter((p: any) =>
    p.tvlUsd >= minTvl &&
    (p.apy || 0) <= maxApy &&
    (p.apy || 0) > 0
  )

  if (chain) {
    pools = pools.filter((p: any) =>
      String(p.chain || '').toLowerCase().includes(chain.toLowerCase())
    )
  }

  if (typeof stablecoin === 'boolean') {
    pools = pools.filter((p: any) => p.stablecoin === stablecoin)
  }

  // Сортировка по APY
  pools.sort((a: any, b: any) => (b.apy || 0) - (a.apy || 0))

  const result = pools.slice(0, maxResults).map((p: any) => ({
    pool: p.pool,
    chain: p.chain,
    project: p.project,
    symbol: p.symbol,
    tvlUsd: p.tvlUsd,
    apy: p.apy || null,
    apyBase: p.apyBase || null,
    apyReward: p.apyReward || null,
    rewardTokens: p.rewardTokens || null,
    stablecoin: p.stablecoin || false,
    ilRisk: p.ilRisk || 'unknown',
    exposure: p.exposure || 'multi',
    poolMeta: p.poolMeta || null,
  }))

  _poolsCache = result
  _poolsCacheTime = Date.now()

  return result
}

// Получить стейблкоины
export async function fetchStablecoins(): Promise<any[]> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  const res = await fetch(`${DEFILLAMA_BASE}/stablecoins`, { signal: controller.signal })
  clearTimeout(timeout)
  
  if (!res.ok) {
    throw new Error(`DeFi Llama stablecoins API error: ${res.status}`)
  }
  
  const data = await res.json()
  return data.peggedAssets || []
}

// Получить DEX объемы
export async function fetchDexVolumes(): Promise<any[]> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  const res = await fetch(`${DEFILLAMA_BASE}/overview/dexs`, { signal: controller.signal })
  clearTimeout(timeout)
  
  if (!res.ok) {
    throw new Error(`DeFi Llama DEX volumes API error: ${res.status}`)
  }
  
  const data = await res.json()
  return data.protocols || []
}

// Утилита для форматирования TVL
export function formatTvl(tvl: number): string {
  if (tvl >= 1e9) {
    return `$${(tvl / 1e9).toFixed(2)}B`
  }
  if (tvl >= 1e6) {
    return `$${(tvl / 1e6).toFixed(2)}M`
  }
  if (tvl >= 1e3) {
    return `$${(tvl / 1e3).toFixed(2)}K`
  }
  return `$${tvl.toFixed(2)}`
}

// Утилита для форматирования изменения
export function formatChange(change: number | null): string {
  if (change === null) return 'N/A'
  const sign = change >= 0 ? '+' : ''
  return `${sign}${change.toFixed(2)}%`
}

// ========== LIGHTWEIGHT CURATED PROTOCOLS ==========

export interface CuratedProtocol {
  slug: string
  name: string
  category: string
  chain: string
  url: string
  description: string
}

// Топ DeFi протоколов без токена — кандидаты на аирдроп
// Отобраны вручную по TVL, активности и вероятности аирдропа
export const CURATED_PROTOCOLS: CuratedProtocol[] = [
  { slug: 'hyperliquid', name: 'Hyperliquid', category: 'Perps DEX', chain: 'Hyperliquid', url: 'https://hyperliquid.xyz', description: 'Перспективная перп DEX, возможно аирдроп токена' },
  { slug: 'eigenlayer', name: 'EigenLayer', category: 'Restaking', chain: 'Ethereum', url: 'https://eigenlayer.xyz', description: 'Restaking протокол,_POINTS программа' },
  { slug: 'jupiter', name: 'Jupiter', category: 'DEX Aggregator', chain: 'Solana', url: 'https://jup.ag', description: 'Лучший DEX агрегатор на Solana' },
  { slug: 'scroll', name: 'Scroll', category: 'L2', chain: 'Scroll', url: 'https://scroll.io', description: 'ZK rollup, активная эко-система' },
  { slug: 'linea', name: 'Linea', category: 'L2', chain: 'Linea', url: 'https://linea.build', description: 'L2 от ConsenSys,灵 points система' },
  { slug: 'zksync', name: 'zkSync Era', category: 'L2', chain: 'zkSync Era', url: 'https://zksync.io', description: 'ZK rollup, возможен аирдроп токена' },
  { slug: 'pendle', name: 'Pendle', category: 'Yield', chain: 'Multi', url: 'https://pendle.finance', description: 'Yield trading протокол' },
  { slug: 'blast', name: 'Blast', category: 'L2', chain: 'Blast', url: 'https://blast.io', description: 'L2 с native yield' },
  { slug: 'taiko', name: 'Taiko', category: 'L2', chain: 'Taiko', url: 'https://taiko.xyz', description: 'ZK rollup, возможен аирдроп' },
  { slug: 'Berachain', name: 'Berachain', category: 'L1', chain: 'Berachain', url: 'https://berachain.com', description: 'PoL блокчейн, очень перспективный' },
]

// Быстрое получение TVL протокола (один запрос)
export async function fetchProtocolTvl(slug: string): Promise<number> {
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 3000)
    const res = await fetch(`${DEFILLAMA_BASE}/tvl/${slug}`, { signal: controller.signal })
    clearTimeout(timeout)
    if (!res.ok) return 0
    const data = await res.json()
    return typeof data === 'number' ? data : 0
  } catch {
    return 0
  }
}

// Получить TVL для списка протоколов параллельно
export async function fetchMultipleTvls(slugs: string[]): Promise<Record<string, number>> {
  const results: Record<string, number> = {}
  const promises = slugs.map(async (slug) => {
    const tvl = await fetchProtocolTvl(slug)
    results[slug] = tvl
  })
  await Promise.allSettled(promises)
  return results
}
