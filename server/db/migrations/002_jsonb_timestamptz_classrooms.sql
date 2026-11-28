-- Migration 002: Native JSONB, TIMESTAMPTZ, custom challenges eval_spec_json & classrooms

DO $$
BEGIN
  -- Upgrade TEXT JSON columns to JSONB if still TEXT
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'challenges' AND column_name = 'initial_blocks_json' AND data_type = 'text') THEN
    ALTER TABLE challenges ALTER COLUMN initial_blocks_json TYPE JSONB USING initial_blocks_json::jsonb;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'challenges' AND column_name = 'test_cases_json' AND data_type = 'text') THEN
    ALTER TABLE challenges ALTER COLUMN test_cases_json TYPE JSONB USING test_cases_json::jsonb;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'submissions' AND column_name = 'blocks_json' AND data_type = 'text') THEN
    ALTER TABLE submissions ALTER COLUMN blocks_json TYPE JSONB USING blocks_json::jsonb;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'submissions' AND column_name = 'test_results_json' AND data_type = 'text') THEN
    ALTER TABLE submissions ALTER COLUMN test_results_json TYPE JSONB USING test_results_json::jsonb;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'chat_logs' AND column_name = 'diagnosis_json' AND data_type = 'text') THEN
    ALTER TABLE chat_logs ALTER COLUMN diagnosis_json TYPE JSONB USING NULLIF(diagnosis_json, '')::jsonb;
  END IF;

  -- Upgrade TEXT timestamp columns to TIMESTAMPTZ if still TEXT
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'created_at' AND data_type = 'text') THEN
    ALTER TABLE users ALTER COLUMN created_at DROP DEFAULT;
    ALTER TABLE users ALTER COLUMN created_at TYPE TIMESTAMPTZ USING created_at::timestamptz;
    ALTER TABLE users ALTER COLUMN created_at SET DEFAULT NOW();
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'submissions' AND column_name = 'created_at' AND data_type = 'text') THEN
    ALTER TABLE submissions ALTER COLUMN created_at DROP DEFAULT;
    ALTER TABLE submissions ALTER COLUMN created_at TYPE TIMESTAMPTZ USING created_at::timestamptz;
    ALTER TABLE submissions ALTER COLUMN created_at SET DEFAULT NOW();
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'analytics' AND column_name = 'last_submission_at' AND data_type = 'text') THEN
    ALTER TABLE analytics ALTER COLUMN last_submission_at TYPE TIMESTAMPTZ USING NULLIF(last_submission_at, '')::timestamptz;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'analytics' AND column_name = 'updated_at' AND data_type = 'text') THEN
    ALTER TABLE analytics ALTER COLUMN updated_at DROP DEFAULT;
    ALTER TABLE analytics ALTER COLUMN updated_at TYPE TIMESTAMPTZ USING updated_at::timestamptz;
    ALTER TABLE analytics ALTER COLUMN updated_at SET DEFAULT NOW();
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'chat_logs' AND column_name = 'created_at' AND data_type = 'text') THEN
    ALTER TABLE chat_logs ALTER COLUMN created_at DROP DEFAULT;
    ALTER TABLE chat_logs ALTER COLUMN created_at TYPE TIMESTAMPTZ USING created_at::timestamptz;
    ALTER TABLE chat_logs ALTER COLUMN created_at SET DEFAULT NOW();
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'settings' AND column_name = 'updated_at' AND data_type = 'text') THEN
    ALTER TABLE settings ALTER COLUMN updated_at DROP DEFAULT;
    ALTER TABLE settings ALTER COLUMN updated_at TYPE TIMESTAMPTZ USING updated_at::timestamptz;
    ALTER TABLE settings ALTER COLUMN updated_at SET DEFAULT NOW();
  END IF;
END $$;

-- Add declarative custom challenge columns
ALTER TABLE challenges ADD COLUMN IF NOT EXISTS eval_spec_json JSONB DEFAULT NULL;
ALTER TABLE challenges ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL;

-- Create classrooms table and seed default classroom
CREATE TABLE IF NOT EXISTS classrooms (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  teacher_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO classrooms (code, name)
VALUES ('1º DAW', '1º DAW')
ON CONFLICT (code) DO NOTHING;
