// Airdrop Checker API клиент — бесплатный open source
// https://airdrop-checker-ten.vercel.app
// https://github.com/lif3time-secr3t-c0de/Airdrop-Checker

const AIRDROP_CHECKER_BASE = 'https://airdrop-checker-api.onrender.com'

export interface Airdrop {
  id: string
  name: string
  protocol: string
  chain: string
  status: 'active' | 'upcoming' | 'ended'
  estimated_value: string | null
  requirements: string[]
  website: string | null
  twitter: string | null
  description: string | null
}

export interface EligibilityResult {
  wallet: string
  chain: string
  airdrops: AirdropEligibility[]
  summary: {
    total_eligible: number
    estimated_total_value: string
    confidence_score: number
  }
}

export interface AirdropEligibility {
  airdrop: Airdrop
  eligible: boolean
  probability: number
  estimated_value: string | null
  requirements_met: string[]
  requirements_missing: string[]
  recommendation: string
}

export interface PortfolioScan {
  wallets: string[]
  results: EligibilityResult[]
  summary: {
    total_wallets: number
    total_eligible: number
    total_estimated_value: string
  }
}

// Получить список всех аирдропов
export async function fetchAllAirdrops(): Promise<Airdrop[]> {
  const res = await fetch(`${AIRDROP_CHECKER_BASE}/api/airdrops`)
  
  if (!res.ok) {
    throw new Error(`Airdrop Checker API error: ${res.status}`)
  }
  
  const data = await res.json()
  return data.airdrops || data || []
}

// Получить поддерживаемые сети
export async function fetchSupportedChains(): Promise<string[]> {
  const res = await fetch(`${AIRDROP_CHECKER_BASE}/api/airdrops/chains`)
  
  if (!res.ok) {
    throw new Error(`Airdrop Checker chains API error: ${res.status}`)
  }
  
  const data = await res.json()
  return data.chains || data || []
}

// Проверить элигибильность кошелька
export async function checkWalletEligibility(
  walletAddress: string,
  chains?: string[]
): Promise<EligibilityResult> {
  const body: any = { address: walletAddress }
  if (chains && chains.length > 0) {
    body.chains = chains
  }
  
  const res = await fetch(`${AIRDROP_CHECKER_BASE}/api/airdrops/check`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  
  if (!res.ok) {
    throw new Error(`Airdrop Checker check API error: ${res.status}`)
  }
  
  return res.json()
}

// Сканировать портфель из нескольких кошельков
export async function scanPortfolio(
  wallets: string[],
  chains?: string[]
): Promise<PortfolioScan> {
  const body: any = { wallets }
  if (chains && chains.length > 0) {
    body.chains = chains
  }
  
  const res = await fetch(`${AIRDROP_CHECKER_BASE}/api/portfolio/scan`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  
  if (!res.ok) {
    throw new Error(`Airdrop Checker scan API error: ${res.status}`)
  }
  
  return res.json()
}

// Получить предсказания элигибильности
export async function getEligibilityPredictions(
  walletAddress: string
): Promise<any> {
  const res = await fetch(`${AIRDROP_CHECKER_BASE}/api/predictions/eligibility`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ address: walletAddress }),
  })
  
  if (!res.ok) {
    throw new Error(`Airdrop Checker predictions API error: ${res.status}`)
  }
  
  return res.json()
}

// Проверить здоровье API
export async function checkApiHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${AIRDROP_CHECKER_BASE}/api/health`)
    return res.ok
  } catch {
    return false
  }
}

// Утилита для форматирования вероятности
export function formatProbability(probability: number): string {
  return `${Math.round(probability * 100)}%`
}

// Утилита для форматирования стоимости
export function formatValue(value: string | null): string {
  if (!value) return 'N/A'
  return value
}

// Утилита для определения статуса аирдропа
export function getAirdropStatusColor(status: string): string {
  switch (status) {
    case 'active':
      return 'text-green-400'
    case 'upcoming':
      return 'text-yellow-400'
    case 'ended':
      return 'text-red-400'
    default:
      return 'text-gray-400'
  }
}

// Утилита для определения статуса элигибильности
export function getEligibilityColor(eligible: boolean, probability: number): string {
  if (eligible && probability > 0.7) return 'text-green-400'
  if (eligible && probability > 0.4) return 'text-yellow-400'
  if (eligible) return 'text-orange-400'
  return 'text-gray-400'
}
