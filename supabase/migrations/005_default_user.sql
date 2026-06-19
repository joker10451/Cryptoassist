-- Создаём дефолтного пользователя для однопользовательского режима
INSERT INTO users (id, username, email, level, xp, created_at)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'hunter',
  'hunter@localhost',
  1,
  0,
  NOW()
)
ON CONFLICT (id) DO NOTHING;
