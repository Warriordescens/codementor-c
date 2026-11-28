-- Migration 007: foto de perfil y varias clases por profesor / por alumno

-- Perfil: foto (data URL comprimida en el cliente) con versión para invalidar la caché
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_data TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_version INTEGER NOT NULL DEFAULT 0;

-- Clases: descripción y código para que los alumnos se unan
ALTER TABLE classrooms ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
ALTER TABLE classrooms ADD COLUMN IF NOT EXISTS join_code TEXT;
UPDATE classrooms
SET join_code = upper(substr(md5(random()::text || id::text), 1, 6))
WHERE join_code IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_classrooms_join_code ON classrooms(join_code);

-- Alumnos en varias clases a la vez
CREATE TABLE IF NOT EXISTS classroom_members (
  classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (classroom_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_classroom_members_user ON classroom_members(user_id);

-- Los alumnos de la clase única anterior pasan a ser miembros de esa clase
INSERT INTO classroom_members (classroom_id, user_id)
SELECT c.id, u.id FROM users u JOIN classrooms c ON c.code = u.class_group
WHERE u.role = 'student'
ON CONFLICT DO NOTHING;

-- Tareas y temas pertenecen a una clase
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS classroom_id INTEGER REFERENCES classrooms(id) ON DELETE CASCADE;
UPDATE assignments a
SET classroom_id = (SELECT c.id FROM classrooms c WHERE c.code = a.audience_class)
WHERE a.classroom_id IS NULL AND a.audience_class IS NOT NULL;
UPDATE assignments SET classroom_id = (SELECT id FROM classrooms ORDER BY id LIMIT 1) WHERE classroom_id IS NULL;
UPDATE assignments SET audience_type = 'class' WHERE audience_type = 'all';
CREATE INDEX IF NOT EXISTS idx_assignments_classroom ON assignments(classroom_id);

ALTER TABLE topics ADD COLUMN IF NOT EXISTS classroom_id INTEGER REFERENCES classrooms(id) ON DELETE CASCADE;
UPDATE topics SET classroom_id = (SELECT id FROM classrooms ORDER BY id LIMIT 1) WHERE classroom_id IS NULL;
