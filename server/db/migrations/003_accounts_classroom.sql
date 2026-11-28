-- Migration 003: Cuentas con contraseña propia + aula (tareas publicadas, notas y mensajes)

-- Cuentas: contraseña cifrada (scrypt) y email opcional
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;

-- Modo de la actividad: aprendizaje (construir) o corrección (arreglar código con errores)
ALTER TABLE challenges ADD COLUMN IF NOT EXISTS mode TEXT NOT NULL DEFAULT 'correction';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'challenges_mode_check') THEN
    ALTER TABLE challenges ADD CONSTRAINT challenges_mode_check CHECK (mode IN ('learning', 'correction'));
  END IF;
END $$;
ALTER TABLE challenges ADD COLUMN IF NOT EXISTS ai_generated INTEGER NOT NULL DEFAULT 0;

-- Tareas: un reto publicado por un profesor para un público concreto
CREATE TABLE IF NOT EXISTS assignments (
  id SERIAL PRIMARY KEY,
  challenge_id INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  teacher_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  audience_type TEXT NOT NULL CHECK (audience_type IN ('all', 'class', 'students')),
  audience_class TEXT,
  due_at TIMESTAMPTZ,
  grades_published INTEGER NOT NULL DEFAULT 0,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS assignment_students (
  assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (assignment_id, user_id)
);

-- Notas: automáticas (0-10) con posibilidad de ajuste manual del profesor
CREATE TABLE IF NOT EXISTS grades (
  assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score NUMERIC(4,2) NOT NULL CHECK (score >= 0 AND score <= 10),
  feedback TEXT,
  graded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (assignment_id, user_id)
);

-- Mensajes directos alumno <-> profesor
CREATE TABLE IF NOT EXISTS direct_messages (
  id SERIAL PRIMARY KEY,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assignments_challenge ON assignments(challenge_id);
CREATE INDEX IF NOT EXISTS idx_dm_pair ON direct_messages(sender_id, recipient_id, created_at);
CREATE INDEX IF NOT EXISTS idx_dm_recipient_unread ON direct_messages(recipient_id) WHERE read_at IS NULL;
