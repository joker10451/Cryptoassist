DELETE FROM user_tasks a
USING user_tasks b
WHERE a.ctid < b.ctid
  AND a.user_id = b.user_id
  AND a.task_id = b.task_id;

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_tasks_user_task_unique
  ON user_tasks(user_id, task_id);
