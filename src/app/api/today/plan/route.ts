import { NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { CURATED_PROTOCOLS, fetchMultipleTvls, formatTvl } from '@/lib/defillama'
import { checkWalletEligibility } from '@/lib/airdropchecker'

function deterministicUuid(str: string): string {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash
  }
  const hex = Math.abs(hash).toString(16).padStart(8, '0')
  return `${hex.slice(0,8)}-${hex.slice(0,4)}-5${hex.slice(1,4)}-${hex.slice(0,4)}-${hex.slice(0,12).padEnd(12,'0')}`
}

interface Wallet {
  id: string
  address: string
  chain: string | null
  label: string | null
}

async function fetchWithTimeout(url: string, options: RequestInit, timeout = 5000) {
  const controller = new AbortController()
  const id = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch(url, { ...options, signal: controller.signal })
    clearTimeout(id)
    return response
  } catch {
    clearTimeout(id)
    throw new Error('Timeout')
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const walletAddress = searchParams.get('wallet')

  try {
    // 1. Получаем TVL для курированных протоколов (параллельно, <3с)
    const slugs = CURATED_PROTOCOLS.map(p => p.slug)
    const tvls = await fetchMultipleTvls(slugs)

    // 2. Строим данные протоколов с TVL
    const protocols = CURATED_PROTOCOLS
      .map(p => ({ ...p, tvl: tvls[p.slug] || 0 }))
      .filter(p => p.tvl > 0)
      .sort((a, b) => b.tvl - a.tvl)

    // 3. Получаем кошельки пользователя
    const { data: wallets } = await supabase
      .from('wallets')
      .select('*') as { data: Wallet[] | null }

    // 4. Проверяем элигибильность, если указан кошелёк (с таймаутом)
    let eligibility: any = null
    if (walletAddress) {
      try {
        eligibility = await Promise.race([
          checkWalletEligibility(walletAddress),
          new Promise<null>((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000)),
        ])
      } catch {}
    }

    // 5. Строим топ-5 действий из курированных протоколов
    const topActions = protocols.slice(0, 5).map((p) => {
      const category = p.category.toLowerCase()

      let title = ''
      let description = ''
      let type = 'quest'

      if (category.includes('dex') || category.includes('swap')) {
        title = `Сделай swap на ${p.name}`
        description = `${p.description}. TVL ${formatTvl(p.tvl)}.`
        type = 'swap'
      } else if (category.includes('lend') || category.includes('cdp')) {
        title = `Зайди на ${p.name} и посмотри ставки`
        description = `${p.description}. TVL ${formatTvl(p.tvl)}.`
        type = 'stake'
      } else if (category.includes('bridge') || category.includes('cross')) {
        title = `Попробуй бридж ${p.name}`
        description = `${p.description}. TVL ${formatTvl(p.tvl)}.`
        type = 'bridge'
      } else if (category.includes('perp')) {
        title = `Открой позицию на ${p.name}`
        description = `${p.description}. TVL ${formatTvl(p.tvl)}.`
        type = 'swap'
      } else {
        title = `Изучи ${p.name}`
        description = `${p.description}. TVL ${formatTvl(p.tvl)}.`
        type = 'quest'
      }

      return {
        id: deterministicUuid(`curated-${p.slug}`),
        title,
        description,
        project: p.name,
        type,
        difficulty: 2,
        reward_min: 20,
        reward_max: 200,
        deadline: null,
        url: p.url,
        tvl: p.tvl,
        chain: p.chain,
      }
    })

    // 6. Топ-3 проектов с наибольшим TVL
    const opportunities = protocols.slice(0, 8).map(p => ({
      name: p.name,
      probability: Math.min(95, Math.max(10, Math.round(p.tvl > 1_000_000_000 ? 80 : p.tvl > 100_000_000 ? 60 : 30))),
      reward_min: 50,
      reward_max: 500,
      category: p.category,
      token_status: 'no_token',
      tvl: formatTvl(p.tvl),
      chain: p.chain,
      url: p.url,
    }))

    // 7. Прогресс
    const completedTasks = 0
    const totalTasks = protocols.length
    const pendingTasks = totalTasks - completedTasks
    const activeWallets = wallets?.length || 0

    // 8. AI совет (с таймаутом 5с)
    let aiAdvice = ''
    try {
      const topProtocol = protocols[0]
      const topText = topProtocol
        ? `${topProtocol.name} (${topProtocol.category}, TVL ${formatTvl(topProtocol.tvl)})`
        : ''

      const advicePrompt = `Ты — крипто-охотник. Дай ОДИН конкретный совет на сегодня.

Главный протокол: ${topText}
Всего перспективных протоколов: ${protocols.length}
Кошельков: ${activeWallets}

Дай ОДИН короткий совет (1 предложение) на русском. Что сделать сегодня? Не более 120 символов.`

      const response = await fetchWithTimeout('https://integrate.api.nvidia.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.NVIDIA_API_KEY || ''}`,
        },
        body: JSON.stringify({
          model: 'meta/llama-3.1-8b-instruct',
          messages: [
            { role: 'system', content: 'Ты крипто-охотник. Даёшь короткие советы на основе данных DeFi Llama.' },
            { role: 'user', content: advicePrompt }
          ],
          temperature: 0.7,
          max_tokens: 80,
        }),
      })

      if (response.ok) {
        const data = await response.json()
        aiAdvice = data.choices?.[0]?.message?.content || ''
      }
    } catch {
      const top = protocols[0]
      aiAdvice = top
        ? `Начни с ${top.name}: ${top.description}. TVL ${formatTvl(top.tvl)}.`
        : 'Проверь перспективные протоколы сегодня.'
    }

    return NextResponse.json({
      top_actions: topActions,
      opportunities: opportunities.slice(0, 3),
      progress: {
        completed: completedTasks,
        pending: pendingTasks,
        total: totalTasks,
        active_wallets: activeWallets,
        candidates_found: protocols.length,
      },
      ai_advice: aiAdvice || 'Изучи перспективные протоколы без токена.',
      generated_at: new Date().toISOString(),
      source: 'defillama-curated',
      eligibility: eligibility ? {
        total_eligible: eligibility.summary?.total_eligible || 0,
        estimated_total_value: eligibility.summary?.estimated_total_value || 'N/A',
        items: (eligibility.eligibility || []).slice(0, 5).map((e: any) => ({
          project: e.projectName || e.name || 'Unknown',
          score: e.score || 0,
          status: e.status || 'unknown',
        })),
      } : null,
      new_listings: [],
      trending_pools: [],
    })
  } catch (error) {
    console.error('Today plan error:', error)
    return NextResponse.json({ error: 'Ошибка загрузки данных' }, { status: 500 })
  }
}
