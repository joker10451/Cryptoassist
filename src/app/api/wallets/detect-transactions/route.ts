import { NextRequest, NextResponse } from 'next/server'
import { supabase, ensureDefaultUser } from '@/lib/supabase'

const ETHERSCAN_KEY = process.env.ETHERSCAN_API_KEY || ''

const CHAINS: Record<string, { name: string; chainId: number }> = {
  ethereum: { name: 'Ethereum', chainId: 1 },
  arbitrum: { name: 'Arbitrum', chainId: 42161 },
  optimism: { name: 'Optimism', chainId: 10 },
  polygon: { name: 'Polygon', chainId: 137 },
  base: { name: 'Base', chainId: 8453 },
}

const KNOWN_CONTRACTS: Record<string, Record<string, { name: string; type: string }>> = {
  ethereum: {
    '0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad': { name: 'Uniswap', type: 'swap' },
    '0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45': { name: 'Uniswap', type: 'swap' },
    '0x2626664c2603336e57b271c5c0b26f421741e481': { name: 'Uniswap', type: 'swap' },
    '0x1111111254eeb25477b68fb85ed929f73a960582': { name: '1inch', type: 'swap' },
    '0x111111125421ca6dc452d289314280a0f8842a65': { name: '1inch', type: 'swap' },
    '0x7d2768de32b0b80b7a3454c06bdac94a69ddc7a9': { name: 'Aave', type: 'stake' },
    '0x00000000219ab540356cbb839cbe05303d7705fa': { name: 'ETH2 Staking', type: 'stake' },
    '0xae7ab96520de3a18e5e111b5eaab095312d7fe84': { name: 'Lido', type: 'stake' },
  },
  arbitrum: {
    '0x1f98431c8ad98523631ae4a59f267346ea31f984': { name: 'Uniswap', type: 'swap' },
    '0x111111125421ca6dc452d289314280a0f8842a65': { name: '1inch', type: 'swap' },
    '0x794a61358d6845594f94dc1db02a252b5b4814ad': { name: 'GMX', type: 'swap' },
  },
  optimism: {
    '0x1f98431c8ad98523631ae4a59f267346ea31f984': { name: 'Uniswap', type: 'swap' },
    '0x111111125421ca6dc452d289314280a0f8842a65': { name: '1inch', type: 'swap' },
    '0x8c6f28f2f1a3c87f0f938b96d27520d9751ec8d9': { name: 'Velodrome', type: 'swap' },
  },
  polygon: {
    '0x1f98431c8ad98523631ae4a59f267346ea31f984': { name: 'Uniswap', type: 'swap' },
    '0x111111125421ca6dc452d289314280a0f8842a65': { name: '1inch', type: 'swap' },
    '0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270': { name: 'QuickSwap', type: 'swap' },
  },
  base: {
    '0x1f98431c8ad98523631ae4a59f267346ea31f984': { name: 'Uniswap', type: 'swap' },
    '0x111111125421ca6dc452d289314280a0f8842a65': { name: '1inch', type: 'swap' },
    '0x1153db34637a7552482b17c87da2d40384e6b43b': { name: 'Aerodrome', type: 'swap' },
  },
}

const MINT_SELECTORS = new Set(['0x40c10f19', '0x1249c58b'])

function classifyTx(tx: any, chain: string): { type: string; project: string | null } {
  const to = (tx.to || '').toLowerCase()
  const input = (tx.input || '').toLowerCase()
  const value = BigInt(tx.value || '0')

  if (MINT_SELECTORS.has(input.slice(0, 10))) {
    return { type: 'mint', project: null }
  }

  const chainContracts = KNOWN_CONTRACTS[chain] || {}
  const known = chainContracts[to]
  if (known) {
    return { type: known.type, project: known.name }
  }

  if (to === '0x0000000000000000000000000000000000000000') {
    return { type: 'burn', project: null }
  }

  if (input.length > 10 && value === BigInt(0)) {
    return { type: 'swap', project: null }
  }

  if (input.length <= 2 && value > BigInt(0)) {
    return { type: 'transfer', project: null }
  }

  return { type: 'unknown', project: null }
}

function matchTaskType(txType: string): string | null {
  const map: Record<string, string> = {
    bridge: 'bridge',
    swap: 'swap',
    mint: 'mint',
    stake: 'stake',
  }
  return map[txType] || null
}

async function getRecentTransactions(address: string, chain: string, hours: number): Promise<any[]> {
  if (!ETHERSCAN_KEY) return []
  const config = CHAINS[chain]
  if (!config) return []

  try {
    const cutoff = Math.floor(Date.now() / 1000) - hours * 3600
    const url = `https://api.etherscan.io/v2/api?chainid=${config.chainId}&module=account&action=txlist&address=${address}&startblock=0&endblock=99999999&page=1&offset=50&sort=desc&apikey=${ETHERSCAN_KEY}`
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) })
    if (!res.ok) return []
    const data = await res.json()
    if (!Array.isArray(data.result)) return []

    return data.result.filter((tx: any) => {
      const ts = parseInt(tx.timeStamp || '0')
      return ts >= cutoff && (tx.from || '').toLowerCase() === address.toLowerCase()
    })
  } catch {
    return []
  }
}

export async function POST(req: NextRequest) {
  try {
    const { address, hours = 24, chains: requestedChains } = await req.json()
    if (!address) {
      return NextResponse.json({ error: 'address required' }, { status: 400 })
    }

    await ensureDefaultUser()
    const chainsToScan = requestedChains || Object.keys(CHAINS)

    const allTxPromises = chainsToScan.map((chain: string) =>
      getRecentTransactions(address, chain, hours)
    )

    const chainTxs = await Promise.all(allTxPromises)

    const { data: tasks } = await supabase
      .from('tasks')
      .select('id, title, task_type, project_id, projects(id, name, slug)')

    const { data: userTasks } = await supabase
      .from('user_tasks')
      .select('task_id, status')
      .eq('status', 'pending')

    const pendingTaskIds = new Set((userTasks || []).map((ut: any) => ut.task_id))
    const taskList = tasks || []

    const detected: any[] = []
    let autoCompletedCount = 0

    for (let i = 0; i < chainsToScan.length; i++) {
      const chain = chainsToScan[i]
      const txs = chainTxs[i]

      for (const tx of txs) {
        const { type, project } = classifyTx(tx, chain)
        if (type === 'transfer' || type === 'burn' || type === 'unknown') continue

        const taskType = matchTaskType(type)
        let matchedTask: any = null

        if (taskType) {
          matchedTask = taskList.find(
            (t: any) => t.task_type === taskType && pendingTaskIds.has(t.id)
          ) || taskList.find((t: any) => t.task_type === taskType)
        }

        let autoCompleted = false
        if (matchedTask && pendingTaskIds.has(matchedTask.id)) {
          const { error } = await supabase
            .from('user_tasks')
            .update({
              status: 'completed',
              completed_at: new Date().toISOString(),
              proof_url: chain === 'ethereum' 
                ? `https://etherscan.io/tx/${tx.hash}`
                : `https://${CHAIN_EXPLORERS[chain] || 'etherscan.io'}/tx/${tx.hash}`,
            })
            .eq('task_id', matchedTask.id)
            .eq('status', 'pending')

          if (!error) {
            autoCompleted = true
            autoCompletedCount++
            pendingTaskIds.delete(matchedTask.id)
          }
        }

        detected.push({
          hash: tx.hash,
          type,
          project: project || matchedTask?.projects?.name || null,
          chain,
          chainName: CHAINS[chain]?.name || chain,
          timestamp: new Date(parseInt(tx.timeStamp) * 1000).toISOString(),
          matchedTaskId: matchedTask?.id || null,
          matchedTaskTitle: matchedTask?.title || null,
          autoCompleted,
        })
      }
    }

    return NextResponse.json({
      address,
      detected,
      autoCompletedCount,
      totalTransactions: chainTxs.reduce((sum, txs) => sum + txs.length, 0),
      checkedAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error('[detect-transactions]', error)
    return NextResponse.json({ error: 'Ошибка детекта транзакций' }, { status: 500 })
  }
}

const CHAIN_EXPLORERS: Record<string, string> = {
  ethereum: 'etherscan.io',
  arbitrum: 'arbiscan.io',
  optimism: 'optimistic.etherscan.io',
  polygon: 'polygonscan.com',
  base: 'basescan.org',
}
