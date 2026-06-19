import { NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { fetchAllProtocols, fetchTopPools } from '@/lib/defillama'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')

  // Проверяем Vercel cron secret
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const results: Record<string, { count: number; duration: number }> = {}
  const startTime = Date.now()

  // 1. Кэшируем топ пулов ( основной источник данных)
  try {
    const t0 = Date.now()
    const pools = await fetchTopPools({
      minTvl: 10_000,
      maxApy: 500,
      maxResults: 50,
    })
      await supabase
        .from('defillama_cache')
        .upsert({ key: 'pools_top50', data: pools as any, updated_at: new Date().toISOString() }, { onConflict: 'key' })
    results.pools = { count: pools.length, duration: Date.now() - t0 }
  } catch (e: any) {
    results.pools = { count: 0, duration: 0 }
    console.error('Pools cache error:', e.message)
  }

  // 2. Кэшируем протоколы (только если pools сработал)
  if (results.pools?.count > 0) {
    try {
      const t0 = Date.now()
      const protocols = await fetchAllProtocols()
      await supabase
        .from('defillama_cache')
        .upsert({ key: 'protocols_all', data: protocols as any, updated_at: new Date().toISOString() }, { onConflict: 'key' })
      results.protocols = { count: protocols.length, duration: Date.now() - t0 }
    } catch (e: any) {
      results.protocols = { count: 0, duration: 0 }
      console.error('Protocols cache error:', e.message)
    }
  }

  const totalDuration = Date.now() - startTime

  return NextResponse.json({
    success: true,
    results,
    totalDuration,
    cachedAt: new Date().toISOString(),
  })
}
