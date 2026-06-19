import { NextRequest, NextResponse } from 'next/server'
import { getWallets } from '@/lib/supabase'
import { getWalletBalance, getTokenBalances } from '@/lib/onchain'

interface TokenBalance {
  contractAddress?: string
  symbol: string
  balance: string
  usdValue?: number
}

interface WalletPortfolio {
  address: string
  chain: string
  ethBalance: string
  ethBalanceUsd: number
  tokens: TokenBalance[]
  totalTokensUsd: number
}

// ETH/USD цена через DeFi Llama coins API (без ключа, надёжнее чем coingecko).
async function getEthUsdPrice(): Promise<number> {
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 5000)
    const res = await fetch('https://api.llama.fi/coins/coingecko:ethereum', {
      signal: controller.signal,
    })
    clearTimeout(timeout)
    if (!res.ok) return 0
    const data = await res.json()
    const price = data?.coins?.['coingecko:ethereum']?.price
    return typeof price === 'number' ? price : 0
  } catch {
    return 0
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const userId = searchParams.get('userId') || '00000000-0000-0000-0000-000000000001'

  try {
    const wallets = await getWallets(userId)
    const ethPrice = await getEthUsdPrice()

    // Балансы тянем параллельно, каждый со своим таймаутом внутри onchain.ts.
    const portfolios = await Promise.all(
      wallets.map(async (w: any): Promise<WalletPortfolio> => {
        const chain = w.chain || 'ethereum'
        try {
          const [ethBalanceRaw, tokens] = await Promise.all([
            getWalletBalance(w.address, chain),
            getTokenBalances(w.address, chain),
          ])

          const ethBalance = parseFloat(ethBalanceRaw) || 0
          const ethBalanceUsd = ethBalance * ethPrice

          return {
            address: w.address,
            chain,
            ethBalance: ethBalance.toFixed(6),
            ethBalanceUsd,
            tokens,
            totalTokensUsd: tokens.reduce((sum, t) => sum + (t.usdValue || 0), 0),
          }
        } catch {
          // Один битый кошелёк не должен валить весь портфель.
          return {
            address: w.address,
            chain,
            ethBalance: '0',
            ethBalanceUsd: 0,
            tokens: [],
            totalTokensUsd: 0,
          }
        }
      })
    )

    const totalEth = portfolios.reduce((sum, p) => sum + parseFloat(p.ethBalance), 0)
    const totalUsd = portfolios.reduce((sum, p) => sum + p.ethBalanceUsd + p.totalTokensUsd, 0)

    return NextResponse.json({
      wallets: portfolios,
      totals: {
        eth: totalEth.toFixed(6),
        usd: totalUsd.toFixed(2),
        eth_price: ethPrice,
      },
      updated_at: new Date().toISOString(),
    })
  } catch (error) {
    console.error('Portfolio error:', error)
    return NextResponse.json({
      wallets: [],
      totals: { eth: '0', usd: '0', eth_price: 0 },
      updated_at: new Date().toISOString(),
    })
  }
}
