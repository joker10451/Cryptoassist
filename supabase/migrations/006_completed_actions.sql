-- Таблица для хранения выполненных DeFi Llama действий
-- Действия виртуальные (не в tasks), поэтому храним отдельно
CREATE TABLE IF NOT EXISTS completed_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action_id TEXT NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, action_id)
);

-- Индекс для быстрого поиска
CREATE INDEX IF NOT EXISTS idx_completed_actions_user ON completed_actions(user_id);
