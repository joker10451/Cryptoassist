'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  Wallet,
  Plus,
  Trash2,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  Plug,
  Edit2,
  Check,
  X,
} from 'lucide-react'
import { GlassCard } from '@/components/ui/GlassCard'
import { Badge } from '@/components/ui/Badge'
import { formatAddress } from '@/lib/utils'

type WalletData = {
  id: string
  address: string
  label: string | null
  tags: string[]
  chain: string
  created_at: string
}

interface PortfolioWallet {
  address: string
  chain: string
  ethBalance: string
  ethBalanceUsd: number
  tokens: any[]
  totalTokensUsd: number
}

interface Portfolio {
  wallets: PortfolioWallet[]
  totals: { eth: string; usd: string; eth_price: number }
  updated_at: string
}

export default function WalletsPage() {
  const [wallets, setWallets] = useState<WalletData[]>([])
  const [loading, setLoading] = useState(true)
  const [showAddForm, setShowAddForm] = useState(false)
  const [newAddress, setNewAddress] = useState('')
  const [newLabel, setNewLabel] = useState('')
  const [creating, setCreating] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editLabel, setEditLabel] = useState('')
  const [connectedAddress, setConnectedAddress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null)
  const [portfolioLoading, setPortfolioLoading] = useState(false)

  const fetchWallets = useCallback(async () => {
    try {
      const res = await fetch('/api/wallets?userId=00000000-0000-0000-0000-000000000001')
      const data = await res.json()
      if (Array.isArray(data)) setWallets(data)
    } catch {} finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => { fetchWallets() }, [])

  const fetchPortfolio = useCallback(async () => {
    if (wallets.length === 0) return
    setPortfolioLoading(true)
    try {
      const res = await fetch('/api/wallets/portfolio?userId=00000000-0000-0000-0000-000000000001')
      const data = await res.json()
      if (data.wallets) setPortfolio(data)
    } catch {} finally {
      setPortfolioLoading(false)
    }
  }, [wallets.length])

  useEffect(() => {
    if (wallets.length > 0) fetchPortfolio()
  }, [wallets.length])

  const connectMetaMask = async () => {
    const ethereum = (window as any).ethereum
    if (!ethereum) {
      setError('MetaMask или Rabby не найден. Установи расширение.')
      return
    }
    try {
      const accounts = await ethereum.request({ method: 'eth_requestAccounts' })
      const address = accounts?.[0]
      if (!address) return
      setConnectedAddress(address.toLowerCase())
      const exists = wallets.some(w => w.address.toLowerCase() === address.toLowerCase())
      if (!exists) {
        await fetch('/api/wallets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ address, label: 'MetaMask' }),
        })
        await fetchWallets()
        setSuccess('Кошелёк добавлен!')
        setTimeout(() => setSuccess(null), 3000)
      }
    } catch {
      setError('Не удалось подключить кошелёк')
    }
  }

  const addWallet = async () => {
    if (!newAddress.trim()) return
    setCreating(true)
    try {
      const res = await fetch('/api/wallets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: newAddress.trim(),
          label: newLabel.trim() || null,
        }),
      })
      const data = await res.json()
      if (data.success) {
        setNewAddress('')
        setNewLabel('')
        setShowAddForm(false)
        fetchWallets()
      }
    } catch {} finally {
      setCreating(false)
    }
  }

  const removeWallet = async (id: string) => {
    try {
      const res = await fetch(`/api/wallets?id=${id}&userId=00000000-0000-0000-0000-000000000001`, { method: 'DELETE' })
      const data = await res.json()
      if (data.success) fetchWallets()
    } catch {}
  }

  const saveEdit = async (id: string) => {
    try {
      const tags = editLabel.split(',').map(t => t.trim()).filter(Boolean)
      await fetch('/api/wallets', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, label: editLabel, tags }),
      })
      setEditingId(null)
      fetchWallets()
    } catch {}
  }

  const copyAddress = (address: string) => {
    navigator.clipboard.writeText(address)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 size={24} className="animate-spin text-cyan-400" />
      </div>
    )
  }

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

      {/* Кнопки */}
      <div className="flex items-center gap-2">
        <button
          onClick={connectMetaMask}
          className="flex items-center gap-2 px-4 py-2 bg-green-500/20 text-green-400 rounded-lg border border-green-500/30 hover:bg-green-500/30 transition-colors"
        >
          <Plug size={16} />
          MetaMask
        </button>
        <button
          onClick={() => setShowAddForm(true)}
          className="flex items-center gap-2 px-4 py-2 bg-cyan-500/20 text-cyan-400 rounded-lg border border-cyan-500/30 hover:bg-cyan-500/30 transition-colors"
        >
          <Plus size={16} />
          Вручную
        </button>
        <button
          onClick={() => { setRefreshing(true); fetchWallets(); fetchPortfolio() }}
          disabled={refreshing || portfolioLoading}
          className="p-2 text-text-muted hover:text-text-primary transition-colors"
        >
          <RefreshCw size={16} className={refreshing || portfolioLoading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Портфель */}
      {portfolio && (
        <GlassCard className="border-l-4 border-l-green-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-green-400 font-mono">ПОРТФЕЛЬ</p>
              <p className="text-2xl font-bold text-text-primary mt-1">${portfolio.totals.usd}</p>
              <p className="text-sm text-text-muted">{portfolio.totals.eth} ETH</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-text-muted">ETH</p>
              <p className="text-sm font-mono text-text-primary">${portfolio.totals.eth_price.toFixed(2)}</p>
            </div>
          </div>
        </GlassCard>
      )}

      {/* Форма добавления */}
      {showAddForm && (
        <GlassCard>
          <div className="space-y-3">
            <input
              type="text"
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value)}
              placeholder="0x..."
              className="w-full px-3 py-2 bg-bg-tertiary border border-white/10 rounded-lg text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-cyan-500/50"
            />
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Метка (необязательно)"
              className="w-full px-3 py-2 bg-bg-tertiary border border-white/10 rounded-lg text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-cyan-500/50"
            />
            <div className="flex items-center gap-2">
              <button
                onClick={addWallet}
                disabled={creating || !newAddress.trim()}
                className="px-4 py-2 bg-cyan-500 text-white rounded-lg hover:bg-cyan-400 transition-colors disabled:opacity-50 text-sm"
              >
                {creating ? '...' : 'Добавить'}
              </button>
              <button
                onClick={() => { setShowAddForm(false); setNewAddress(''); setNewLabel('') }}
                className="px-4 py-2 bg-bg-tertiary text-text-secondary rounded-lg hover:text-text-primary transition-colors text-sm"
              >
                Отмена
              </button>
            </div>
          </div>
        </GlassCard>
      )}

      {/* Список кошельков */}
      {wallets.length === 0 ? (
        <GlassCard>
          <div className="text-center py-8">
            <Wallet size={48} className="text-text-muted mx-auto mb-4 opacity-30" />
            <p className="text-text-primary font-semibold">Нет кошельков</p>
            <p className="text-sm text-text-muted mt-1">Добавь EVM-адрес или подключи MetaMask</p>
          </div>
        </GlassCard>
      ) : (
        <div className="space-y-2">
          {wallets.map((wallet) => {
            const walletPortfolio = portfolio?.wallets.find(w => w.address.toLowerCase() === wallet.address.toLowerCase())
            return (
              <GlassCard key={wallet.id}>
                <div className="flex items-center justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Wallet size={16} className="text-cyan-400 shrink-0" />
                      <span className="font-mono text-sm text-text-primary truncate">
                        {formatAddress(wallet.address)}
                      </span>
                      <button onClick={() => copyAddress(wallet.address)} className="text-text-muted hover:text-cyan-400">
                        <Copy size={14} />
                      </button>
                      <a href={`https://etherscan.io/address/${wallet.address}`} target="_blank" rel="noopener noreferrer" className="text-text-muted hover:text-cyan-400">
                        <ExternalLink size={14} />
                      </a>
                    </div>
                    {walletPortfolio && (
                      <div className="flex items-center gap-3 mt-1">
                        <span className="text-xs text-text-muted">{walletPortfolio.ethBalance} ETH</span>
                        <span className="text-xs text-green-400">${walletPortfolio.ethBalanceUsd.toFixed(2)}</span>
                      </div>
                    )}
                    {editingId === wallet.id ? (
                      <div className="flex items-center gap-2 mt-2">
                        <input
                          type="text"
                          value={editLabel}
                          onChange={(e) => setEditLabel(e.target.value)}
                          className="px-2 py-1 bg-bg-tertiary border border-white/10 rounded text-xs text-text-primary focus:outline-none focus:border-cyan-500/50"
                        />
                        <button onClick={() => saveEdit(wallet.id)} className="text-green-400"><Check size={14} /></button>
                        <button onClick={() => setEditingId(null)} className="text-red-400"><X size={14} /></button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 mt-1">
                        <Badge variant="cyan">{wallet.label || 'Без имени'}</Badge>
                        <button onClick={() => { setEditingId(wallet.id); setEditLabel(wallet.label || '') }} className="text-text-muted hover:text-cyan-400">
                          <Edit2 size={12} />
                        </button>
                      </div>
                    )}
                  </div>
                  <button onClick={() => removeWallet(wallet.id)} className="p-2 text-text-muted hover:text-red-400">
                    <Trash2 size={16} />
                  </button>
                </div>
              </GlassCard>
            )
          })}
        </div>
      )}
    </div>
  )
}
