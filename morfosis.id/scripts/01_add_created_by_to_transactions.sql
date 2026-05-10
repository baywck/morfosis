-- Migration: Add created_by to transactions table
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id);

-- Optional: Backfill existing transactions with a default user if needed, or leave NULL.
-- UPDATE transactions SET created_by = (SELECT id FROM users LIMIT 1) WHERE created_by IS NULL;
