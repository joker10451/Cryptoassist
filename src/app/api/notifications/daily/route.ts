import { NextResponse } from 'next/server'
import { fetchTopProtocols, formatTvl, formatChange } from '@/lib/defillama'
import { sendTelegramAlert, formatDailyDigest, formatNewProtocolAlert, formatAirdropFoundAlert } from '@/lib/telegram'
import { supabase } from '@/lib/supabase'

export async function GET() {
  try {
    const protocols = await fetchTopProtocols({
      minTvl: 1_000_000,
      maxResults: 20,
      sortBy: 'change_7d',
    })

    const hasTokenTokens = ['ETH', 'USDC', 'USDT', 'DAI', 'WBTC', 'WETH', 'wstETH', 'stETH', 'LDO', 'UNI', 'AAVE', 'MKR', 'CRV', 'BAL', 'COMP', 'SUSHI', '1INCH', 'YFI', 'SNX', 'LINK', 'MATIC', 'SOL', 'AVAX', 'FTM', 'ATOM', 'DOT', 'NEAR', 'ARB', 'OP']

    const candidates = protocols.filter(p => {
      if (!p.token_symbol) return true
      return !hasTokenTokens.includes(p.token_symbol.toUpperCase())
    })

    const topProject = candidates[0]
    const { data: wallets } = await supabase.from('wallets').select('id')

    if (topProject) {
      await sendTelegramAlert({
        text: formatDailyDigest({
          topProject: {
            name: topProject.name,
            tvl: formatTvl(topProject.tvl),
            change_7d: formatChange(topProject.change_7d),
          },
          candidatesCount: candidates.length,
          walletCount: wallets?.length || 0,
          totalValue: `$50-${candidates.length * 200}`,
        }),
        html: true,
      })
    }

    // Новые протоколы с резким ростом
    const rocketProtocols = candidates
      .filter(p => p.change_7d && p.change_7d > 100)
      .slice(0, 5)

    if (rocketProtocols.length > 0) {
      await sendTelegramAlert({
        text: formatNewProtocolAlert(
          rocketProtocols.map(p => ({
            name: p.name,
            tvl: formatTvl(p.tvl),
            change_7d: formatChange(p.change_7d),
            chain: p.chain,
            url: p.url || `https://defillama.com/protocol/${p.slug}`,
          }))
        ),
        html: true,
      })
    }

    return NextResponse.json({
      success: true,
      digest_sent: true,
      candidates_count: candidates.length,
      rocket_protocols: rocketProtocols.length,
    })
  } catch (error) {
    console.error('Notifications error:', error)
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 })
  }
}
