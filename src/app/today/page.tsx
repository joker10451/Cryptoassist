'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  CheckCircle,
  ExternalLink,
  RefreshCw,
  Wallet,
  Zap,
  Search,
  Loader2,
} from 'lucide-react'
import { GlassCard } from '@/components/ui/GlassCard'

interface WalletData {
  id: string
  address: string
  label?: string | null
  chain?: string | null
}

interface Action {
  id: string
  title: string
  project: string
  type: string
  difficulty: number
  reward_min: number
  reward_max: number
  deadline: string | null
  url?: string
  description?: string
}

interface Opportunity {
  name: string
  tvl?: string
  change_7d?: string
  category: string
  chain?: string
  url?: string | null
}

interface EligibilityItem {
  project: string
  score: number
  status: string
}

interface NewListing {
  name: string
  slug: string
  category: string
  chain: string
  tvl: string
  url: string
  listed_at: number | null
}

interface TrendingPool {
  project: string
  symbol: string
  chain: string
  tvl: string
  apy: string
  stablecoin: boolean
}

interface TodayPlan {
  top_actions: Action[]
  opportunities: Opportunity[]
  progress: { completed: number; pending: number; total: number; candidates_found: number }
  ai_advice: string
  source: string
  eligibility?: {
    total_eligible: number
    estimated_total_value: string
    items: EligibilityItem[]
  } | null
  new_listings?: NewListing[]
  trending_pools?: TrendingPool[]
}

function SkeletonCard({ lines = 2 }: { lines?: number }) {
  return (
    <div className="animate-pulse space-y-2 p-4 rounded-xl border border-white/5 bg-bg-tertiary">
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="h-3 bg-white/5 rounded-full" style={{ width: `${60 + Math.random() * 30}%` }} />
      ))}
    </div>
  )
}

function SkeletonAction() {
  return (
    <div className="animate-pulse flex items-start gap-3 p-3 rounded-lg border border-white/10 bg-bg-tertiary">
      <div className="w-5 h-5 rounded-full bg-white/5 shrink-0" />
      <div className="flex-1 space-y-2">
        <div className="h-3 bg-white/5 rounded-full w-3/4" />
        <div className="h-2 bg-white/5 rounded-full w-1/2" />
      </div>
    </div>
  )
}

function SkeletonPage() {
  return (
    <div className="space-y-4 max-w-2xl mx-auto p-4">
      <SkeletonCard lines={1} />
      <SkeletonCard lines={2} />
      <SkeletonCard lines={1} />
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <SkeletonAction key={i} />
        ))}
      </div>
    </div>
  )
}

export default function TodayPage() {
  const [plan, setPlan] = useState<TodayPlan | null>(null)
  const [wallets, setWallets] = useState<WalletData[]>([])
  const [selectedWallet, setSelectedWallet] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [completingId, setCompletingId] = useState<string | null>(null)
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set())
  const [success, setSuccess] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [detecting, setDetecting] = useState(false)
  const [detectionResult, setDetectionResult] = useState<{ detected: number; autoCompleted: number } | null>(null)
  const [portfolio, setPortfolio] = useState<{ eth: string; usd: string; eth_price: number } | null>(null)

  const fetchWallets = useCallback(async () => {
    try {
      const res = await fetch('/api/wallets?userId=00000000-0000-0000-0000-000000000001')
      const data = await res.json()
      if (Array.isArray(data)) {
        setWallets(data)
        if (data.length > 0 && !selectedWallet) {
          setSelectedWallet(data[0].id)
        }
      }
    } catch {}
  }, [selectedWallet])

  const fetchCompleted = useCallback(async () => {
    try {
      const res = await fetch('/api/actions/completed')
      const data = await res.json()
      if (Array.isArray(data)) {
        setCompletedIds(new Set(data))
      }
    } catch {}
  }, [])

  const fetchPortfolio = useCallback(async () => {
    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 5000)
      const res = await fetch('/api/wallets/portfolio?userId=00000000-0000-0000-0000-000000000001', { signal: controller.signal })
      clearTimeout(timeout)
      const data = await res.json()
      if (data.totals) setPortfolio(data.totals)
    } catch {}
  }, [])

  const fetchPlan = useCallback(async () => {
    try {
      const walletParam = selectedWallet
        ? `?wallet=${wallets.find(w => w.id === selectedWallet)?.address || ''}`
        : ''
      const res = await fetch(`/api/today/plan${walletParam}`)
      const data = await res.json()
      if (data.top_actions) setPlan(data)
    } catch {} finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [selectedWallet, wallets])

  useEffect(() => {
    fetchWallets()
    fetchCompleted()
    fetchPortfolio()
  }, [])

  useEffect(() => {
    if (!loading) fetchPlan()
  }, [selectedWallet])

  const handleComplete = async (actionId: string) => {
    setCompletingId(actionId)
    try {
      const res = await fetch('/api/actions/completed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actionId }),
      })
      if (res.ok) {
        setCompletedIds(prev => new Set(prev).add(actionId))
        setSuccess('Готово!')
        setTimeout(() => setSuccess(null), 2000)
      }
    } catch {} finally {
      setCompletingId(null)
    }
  }

  const handleDetect = async () => {
    if (!selectedWallet) {
      setError('Сначала выбери кошелёк')
      return
    }
    const wallet = wallets.find(w => w.id === selectedWallet)
    if (!wallet) return

    setDetecting(true)
    setDetectionResult(null)
    try {
      const res = await fetch('/api/wallets/detect-transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: wallet.address, hours: 72 }),
      })
      const data = await res.json()
      if (res.ok) {
        setDetectionResult({
          detected: data.detected?.length || 0,
          autoCompleted: data.autoCompletedCount || 0,
        })
        if (data.autoCompletedCount > 0) {
          setSuccess(`Авто-отмечено ${data.autoCompletedCount} задач!`)
          fetchCompleted()
          setTimeout(() => setSuccess(null), 3000)
        }
      }
    } catch {} finally {
      setDetecting(false)
    }
  }

  const handleUncomplete = async (actionId: string) => {
    try {
      const res = await fetch(`/api/actions/completed?actionId=${actionId}`, { method: 'DELETE' })
      if (res.ok) {
        setCompletedIds(prev => {
          const next = new Set(prev)
          next.delete(actionId)
          return next
        })
      }
    } catch {}
  }

  if (loading) {
    return <SkeletonPage />
  }

  const completedCount = completedIds.size
  const totalCount = plan?.progress.total || 0
  const progress = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0

  return (
    <div className="space-y-4 max-w-2xl mx-auto p-4">
      {error && (
        <div className="fixed top-4 right-4 z-50 px-3 py-2 bg-red-500/20 border border-red-500/30 rounded-lg text-red-400 text-xs">
          {error}
          <button onClick={() => setError(null)} className="ml-2 underline">закрыть</button>
        </div>
      )}
      {success && (
        <div className="fixed top-4 right-4 z-50 px-3 py-2 bg-green-500/20 border border-green-500/30 rounded-lg text-green-400 text-xs">
          {success}
        </div>
      )}

      {/* Выбор кошелька */}
      <GlassCard>
        <div className="flex items-center gap-3">
          <Wallet className="text-cyan-400 shrink-0" size={20} />
          <select
            value={selectedWallet}
            onChange={(e) => setSelectedWallet(e.target.value)}
            className="flex-1 rounded-lg bg-bg-tertiary border border-white/10 text-sm text-text-primary focus:outline-none focus:border-cyan-500/50"
          >
            <option value="">Все кошельки</option>
            {wallets.map(w => (
              <option key={w.id} value={w.id}>
                {w.label || w.address.slice(0, 6)}...{w.address.slice(-4)} · {w.chain || 'eth'}
              </option>
            ))}
          </select>
          {selectedWallet && (
            <button
              onClick={handleDetect}
              disabled={detecting}
              className="flex items-center gap-1 px-3 py-2 text-xs bg-yellow-500/20 text-yellow-400 rounded-lg border border-yellow-500/30 hover:bg-yellow-500/30 disabled:opacity-50"
            >
              {detecting ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
              Детект
            </button>
          )}
          <a href="/wallets" className="px-3 py-2 text-xs bg-cyan-500/20 text-cyan-400 rounded-lg border border-cyan-500/30 whitespace-nowrap">
            + Подключить
          </a>
        </div>
        {detectionResult && (
          <div className="mt-2 text-xs text-text-muted">
            Найдено транзакций: {detectionResult.detected}
            {detectionResult.autoCompleted > 0 && (
              <span className="text-green-400 ml-2">· Авто-отмечено: {detectionResult.autoCompleted}</span>
            )}
          </div>
        )}
      </GlassCard>

      {/* Портфель */}
      {portfolio && (
        <GlassCard className="border-l-4 border-l-green-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-green-400 font-mono">ПОРТФЕЛЬ</p>
              <p className="text-2xl font-bold text-text-primary mt-1">${portfolio.usd}</p>
              <p className="text-sm text-text-muted">{portfolio.eth} ETH</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-text-muted">ETH</p>
              <p className="text-sm font-mono text-text-primary">${portfolio.eth_price.toFixed(2)}</p>
            </div>
          </div>
        </GlassCard>
      )}

      {/* AI совет */}
      {plan?.ai_advice && (
        <GlassCard className="border-l-4 border-l-purple-500">
          <p className="text-xs text-purple-400 font-mono">СОВЕТ</p>
          <p className="text-sm text-text-primary mt-1">{plan.ai_advice}</p>
        </GlassCard>
      )}

      {/* Прогресс */}
      <GlassCard>
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-text-primary">Прогресс</span>
          <span className="text-xs text-text-muted">{completedCount}/{totalCount}</span>
        </div>
        <div className="h-2 bg-bg-tertiary rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-cyan-500 to-green-500 transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
      </GlassCard>

      {/* Задачи */}
      <GlassCard>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
            <Zap className="text-yellow-400" size={16} />
            Задачи на сегодня
          </h2>
          <button
            onClick={() => { setRefreshing(true); fetchPlan() }}
            disabled={refreshing}
            className="p-1.5 rounded-lg hover:bg-white/5"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>
        <div className="space-y-2">
          {(plan?.top_actions || []).map((action) => {
            const isDone = completedIds.has(action.id)
            return (
              <div
                key={action.id}
                className={`flex items-start gap-3 p-3 rounded-lg border transition-all ${
                  isDone ? 'border-green-500/30 bg-green-500/5' : 'border-white/10 bg-bg-tertiary'
                }`}
              >
                <button
                  onClick={() => isDone ? handleUncomplete(action.id) : handleComplete(action.id)}
                  disabled={completingId === action.id}
                  className="mt-0.5 shrink-0"
                >
                  <CheckCircle
                    size={20}
                    className={isDone ? 'text-green-400' : 'text-text-muted hover:text-green-400'}
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium ${isDone ? 'text-green-400 line-through' : 'text-text-primary'}`}>
                    {action.title}
                  </p>
                  {action.description && (
                    <p className="text-[11px] text-text-muted mt-1">{action.description}</p>
                  )}
                  <p className="text-[11px] text-text-muted mt-1">{action.project}</p>
                </div>
                {action.url && (
                  <a
                    href={action.url}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 p-1.5 rounded-lg border border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/10"
                  >
                    <ExternalLink size={14} />
                  </a>
                )}
              </div>
            )
          })}
          {(!plan?.top_actions || plan.top_actions.length === 0) && (
            <p className="text-sm text-text-muted text-center py-4">Нет задач</p>
          )}
        </div>
      </GlassCard>

      {/* Где деньги */}
      {plan?.opportunities && plan.opportunities.length > 0 && (
        <GlassCard>
          <h2 className="text-sm font-semibold text-text-primary mb-3">Где деньги</h2>
          <div className="space-y-2">
            {plan.opportunities.map((opp) => (
              <div key={opp.name} className="flex items-center justify-between p-2 rounded-lg bg-bg-tertiary">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-text-primary truncate">{opp.name}</p>
                  <p className="text-[11px] text-text-muted">{opp.category} · {opp.chain || 'multi'}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {opp.change_7d && (
                    <span className={`text-xs font-mono ${opp.change_7d.startsWith('+') ? 'text-green-400' : 'text-red-400'}`}>
                      {opp.change_7d}
                    </span>
                  )}
                  {opp.url && (
                    <a href={opp.url} target="_blank" rel="noreferrer" className="text-cyan-400 hover:text-cyan-300">
                      <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      {/* Eligibility */}
      {plan?.eligibility && plan.eligibility.items && plan.eligibility.items.length > 0 && (
        <GlassCard>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-text-primary">Eligibility</h2>
            <span className="text-xs text-text-muted">{plan.eligibility.total_eligible} доступно</span>
          </div>
          <div className="space-y-2">
            {plan.eligibility.items.map((item) => (
              <div key={item.project} className="flex items-center justify-between p-2 rounded-lg bg-bg-tertiary">
                <span className="text-sm text-text-primary">{item.project}</span>
                <div className="flex items-center gap-2">
                  <div className="w-20 h-1.5 bg-bg-secondary rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${item.score >= 70 ? 'bg-green-500' : item.score >= 40 ? 'bg-yellow-500' : 'bg-red-500'}`}
                      style={{ width: `${item.score}%` }}
                    />
                  </div>
                  <span className={`text-xs font-mono ${item.score >= 70 ? 'text-green-400' : item.score >= 40 ? 'text-yellow-400' : 'text-red-400'}`}>
                    {item.score}%
                  </span>
                </div>
              </div>
            ))}
          </div>
          {plan.eligibility.estimated_total_value !== 'N/A' && (
            <p className="text-xs text-text-muted mt-3 pt-2 border-t border-white/5">
              Оценка: {plan.eligibility.estimated_total_value}
            </p>
          )}
        </GlassCard>
      )}

      {/* Новые листинги */}
      {plan?.new_listings && plan.new_listings.length > 0 && (
        <GlassCard>
          <h2 className="text-sm font-semibold text-text-primary mb-3">Новые за 30 дней</h2>
          <div className="space-y-2">
            {plan.new_listings.map((listing) => (
              <div key={listing.slug} className="flex items-center justify-between p-2 rounded-lg bg-bg-tertiary">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-text-primary truncate">{listing.name}</p>
                  <p className="text-[11px] text-text-muted">{listing.category} · {listing.chain}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-text-muted">{listing.tvl}</span>
                  <a href={listing.url} target="_blank" rel="noreferrer" className="text-cyan-400 hover:text-cyan-300">
                    <ExternalLink size={12} />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      {/* Топ пулов */}
      {plan?.trending_pools && plan.trending_pools.length > 0 && (
        <GlassCard>
          <h2 className="text-sm font-semibold text-text-primary mb-3">Топ пулов по APY</h2>
          <div className="space-y-2">
            {plan.trending_pools.map((pool) => (
              <div key={`${pool.project}-${pool.symbol}`} className="flex items-center justify-between p-2 rounded-lg bg-bg-tertiary">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-text-primary truncate">{pool.project} · {pool.symbol}</p>
                  <p className="text-[11px] text-text-muted">{pool.chain} · {pool.tvl}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-mono text-green-400">{pool.apy}</span>
                  {pool.stablecoin && (
                    <span className="text-[10px] px-1.5 py-0.5 bg-blue-500/20 text-blue-400 rounded">STABLE</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      )}
    </div>
  )
}
