const BOT_TOKEN = () => process.env.TELEGRAM_BOT_TOKEN || ''
const CHAT_ID = () => process.env.TELEGRAM_CHAT_ID || ''

export interface TelegramAlert {
  text: string
  html?: boolean
  disablePreview?: boolean
}

export async function sendTelegramAlert(alert: TelegramAlert): Promise<boolean> {
  const token = BOT_TOKEN()
  const chatId = CHAT_ID()
  if (!token || !chatId) return false

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        chat_id: chatId,
        text: alert.text,
        parse_mode: alert.html ? 'HTML' : undefined,
        disable_web_page_preview: alert.disablePreview ?? true,
      }),
    })
    if (!res.ok) {
      const err = await res.text().catch(() => '')
      console.warn('[telegram] send failed:', res.status, err.slice(0, 200))
      return false
    }
    return true
  } catch (err) {
    console.warn('[telegram] exception:', err)
    return false
  }
}

// Формат: новый протокол из DeFi Llama
export function formatNewProtocolAlert(protocols: { name: string; tvl: string; change_7d: string; chain: string; url: string | null }[]): string {
  const lines = protocols.map(
    (p) => `• <b>${p.name}</b>\n  TVL: ${p.tvl} | Рост: ${p.change_7d} | Сеть: ${p.chain}\n  ${p.url || 'Нет сайта'}`
  )
  return `🆕 <b>Новые перспективные протоколы</b>\n\n${lines.join('\n\n')}\n\nПроверь на defillama.com`
}

// Формат: аирдроп найден
export function formatAirdropFoundAlert(airdrops: { name: string; value: string; probability: number; chain: string }[]): string {
  const lines = airdrops.map(
    (a) => `• <b>${a.name}</b>\n  Сеть: ${a.chain} | Вероятность: ${Math.round(a.probability * 100)}% | Оценка: ${a.value}`
  )
  return `🎁 <b>Найдены аирдропы!</b>\n\n${lines.join('\n\n')}\n\nПроверь eligibility в приложении.`
}

// Формат: транзакция обнаружена
export function formatTransactionAlert(tx: { hash: string; type: string; chain: string; project: string }): string {
  return `✅ <b>Транзакция обнаружена</b>\n\nТип: ${tx.type}\nСеть: ${tx.chain}\nПроект: ${tx.project}\n\nhttps://etherscan.io/tx/${tx.hash}`
}

// Формат: что делать сегодня
export function formatDailyDigest(digest: {
  topProject: { name: string; tvl: string; change_7d: string }
  candidatesCount: number
  walletCount: number
  totalValue: string
}): string {
  return `🌅 <b>Доброе утро, фармер!</b>\n\n` +
    `Главный протокол: <b>${digest.topProject.name}</b>\n` +
    `TVL: ${digest.topProject.tvl} | Рост: ${digest.topProject.change_7d}\n\n` +
    `📊 Кандидатов: ${digest.candidatesCount}\n` +
    `👛 Кошельков: ${digest.walletCount}\n` +
    `💰 Потенциал: ${digest.totalValue}\n\n` +
    `Открой /today для списка задач.`
}

// Формат: ежедневная сводка
export function formatDailySummary(completed: number, pending: number, eligible: number, value: string): string {
  return `📋 <b>Сводка за день</b>\n\n` +
    `✅ Выполнено: ${completed}\n` +
    `⏳ Осталось: ${pending}\n` +
    `🎁 Элигибильных аирдропов: ${eligible}\n` +
    `💰 Общая оценка: ${value}\n\n` +
    `Продолжай в том же духе! 🚀`
}
