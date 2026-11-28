-- CodeMentor C — Datos iniciales PostgreSQL (usuarios reales, alumnos simulados y configuración)

INSERT INTO settings (key, value)
VALUES ('global_pedagogy_mode', 'socratic')
ON CONFLICT (key) DO NOTHING;

-- 4 usuarios reales (compatibles con Auth0 y Modo Demo)
INSERT INTO users (username, auth0_id, email, name, role, class_group, is_simulated, avatar_color) VALUES
  ('admin',   'demo|admin',   'admin@codementor.local',   'Admin Sistema',     'admin',   'Administración', 0, '#8b5cf6'),
  ('profe',   'demo|profe',   'profe@codementor.local',   'Prof. Elena Vance', 'teacher', '1º DAW',         0, '#0ea5e9'),
  ('alumno1', 'demo|alumno1', 'alumno1@codementor.local', 'Alex Rivera',       'student', '1º DAW',         0, '#6366f1'),
  ('alumno2', 'demo|alumno2', 'alumno2@codementor.local', 'Sofía Martín',      'student', '1º DAW',         0, '#ec4899')
ON CONFLICT (username) DO NOTHING;

-- 6 alumnos simulados para poblar el Aula en Tiempo Real
INSERT INTO users (username, auth0_id, email, name, role, class_group, is_simulated, avatar_color) VALUES
  ('sim_maria',  'sim|maria',  'maria.lopez@codementor.local',   'María López',   'student', '1º DAW', 1, '#10b981'),
  ('sim_carlos', 'sim|carlos', 'carlos.mendez@codementor.local', 'Carlos Méndez', 'student', '1º DAW', 1, '#f59e0b'),
  ('sim_lucia',  'sim|lucia',  'lucia.gomez@codementor.local',   'Lucía Gómez',   'student', '1º DAW', 1, '#eab308'),
  ('sim_pedro',  'sim|pedro',  'pedro.navarro@codementor.local', 'Pedro Navarro', 'student', '1º DAW', 1, '#ef4444'),
  ('sim_ana',    'sim|ana',    'ana.torres@codementor.local',    'Ana Torres',    'student', '1º DAW', 1, '#14b8a6'),
  ('sim_jorge',  'sim|jorge',  'jorge.ruiz@codementor.local',    'Jorge Ruiz',    'student', '1º DAW', 1, '#f97316')
ON CONFLICT (username) DO NOTHING;

-- Clases de demostración (se completan con miembros y tareas en seedClassroom)
INSERT INTO classrooms (code, name, description, teacher_id, join_code)
SELECT '1º DAW', '1º DAW', 'Desarrollo de Aplicaciones Web — Fundamentos de C', (SELECT id FROM users WHERE username = 'profe'), 'DAW2026'
ON CONFLICT (code) DO UPDATE SET
  teacher_id = COALESCE(classrooms.teacher_id, EXCLUDED.teacher_id),
  description = CASE WHEN classrooms.description = '' THEN EXCLUDED.description ELSE classrooms.description END,
  join_code = COALESCE(NULLIF(classrooms.join_code, ''), EXCLUDED.join_code);
