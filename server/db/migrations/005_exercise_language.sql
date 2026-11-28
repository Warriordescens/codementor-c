-- Migration 005: lenguaje de programación de cada ejercicio (C, Java o Python)

ALTER TABLE challenges ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT 'c';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'challenges_language_check') THEN
    ALTER TABLE challenges ADD CONSTRAINT challenges_language_check CHECK (language IN ('c', 'java', 'python'));
  END IF;
END $$;
