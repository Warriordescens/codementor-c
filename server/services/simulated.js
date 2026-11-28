import { CHALLENGES_CATALOG, evaluateSubmission } from './evaluator.js';

function cloneBlocksWithOverrides(challengeSlug, overrides = {}) {
  const def = CHALLENGES_CATALOG.find((c) => c.slug === challengeSlug);
  const blocks = JSON.parse(JSON.stringify(def.initialBlocks));
  for (const block of blocks) {
    const blockOverrides = overrides[block.id];
    if (blockOverrides && block.fields) {
      for (const [key, val] of Object.entries(blockOverrides)) {
        if (block.fields[key]) {
          block.fields[key].value = val;
        }
      }
    }
  }
  return blocks;
}

function minutesAgoIso(minutes) {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString();
}

function secondsAgoIso(seconds) {
  return new Date(Date.now() - seconds * 1000).toISOString();
}

/**
 * Siembra entregas, analíticas y conversaciones realistas para los 6 alumnos simulados:
 * - 2 🟢 Razonando (sim_maria, sim_ana)
 * - 2 🟡 Atascados (sim_carlos, sim_lucia)
 * - 2 🔴 A voleo (sim_pedro, sim_jorge)
 */
export function seedSimulatedActivity(db) {
  // Evita duplicar si ya existen envíos simulados
  const existing = db
    .prepare(
      `SELECT COUNT(*) as cnt
       FROM submissions s
       JOIN users u ON u.id = s.user_id
       WHERE u.is_simulated = 1`
    )
    .get();

  if (Number(existing?.cnt || 0) > 0) {
    return;
  }

  const usersByUsername = {};
  for (const row of db.prepare('SELECT id, username, name FROM users').all()) {
    usersByUsername[row.username] = row;
  }

  const challengesBySlug = {};
  for (const row of db.prepare('SELECT id, slug FROM challenges').all()) {
    challengesBySlug[row.slug] = row;
  }

  const insertSubmission = db.prepare(
    `INSERT INTO submissions (
       user_id, challenge_id, blocks_json, generated_c_code, passed, score,
       error_tag, error_summary, test_results_json, viewed_c_code, changed_blocks_count, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const upsertAnalytics = db.prepare(
    `INSERT INTO analytics (
       user_id, challenge_id, attempts, passed, behavior_status,
       last_error_tag, repeated_error_count, rapid_burst_count,
       c_code_toggles, viewed_c_code, chat_count, last_submission_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, challenge_id) DO UPDATE SET
       attempts = excluded.attempts,
       passed = excluded.passed,
       behavior_status = excluded.behavior_status,
       last_error_tag = excluded.last_error_tag,
       repeated_error_count = excluded.repeated_error_count,
       rapid_burst_count = excluded.rapid_burst_count,
       c_code_toggles = excluded.c_code_toggles,
       viewed_c_code = excluded.viewed_c_code,
       chat_count = excluded.chat_count,
       last_submission_at = excluded.last_submission_at,
       updated_at = excluded.updated_at`
  );

  const insertChat = db.prepare(
    `INSERT INTO chat_logs (
       user_id, challenge_id, sender, sender_name, message, pedagogy_mode, diagnosis_json, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const addSub = (username, slug, overrides, { viewedCCode, changedBlocksCount, createdAt }) => {
    const user = usersByUsername[username];
    const challenge = challengesBySlug[slug];
    if (!user || !challenge) return null;
    const blocks = cloneBlocksWithOverrides(slug, overrides);
    const evaluation = evaluateSubmission(slug, blocks);
    insertSubmission.run(
      user.id,
      challenge.id,
      JSON.stringify(blocks),
      evaluation.generatedCCode,
      evaluation.passed ? 1 : 0,
      evaluation.score,
      evaluation.errorTag ?? null,
      evaluation.errorSummary ?? null,
      JSON.stringify(evaluation.testResults),
      viewedCCode ? 1 : 0,
      changedBlocksCount,
      createdAt
    );
    return evaluation;
  };

  // =========================================================================
  // 1. María López (sim_maria) — 🟢 RAZONANDO
  //    Reto 1 y Reto 2 aprobados; trabajando reflexivamente en Reto 3 (zero_init_negatives)
  // =========================================================================
  addSub('sim_maria', 'guardia-acceso', { b1: { op: '==' } }, {
    viewedCCode: true,
    changedBlocksCount: 1,
    createdAt: minutesAgoIso(42),
  });
  upsertAnalytics.run(
    usersByUsername.sim_maria.id,
    challengesBySlug['guardia-acceso'].id,
    1, 1, 'reasoning', null, 0, 0, 2, 1, 1, minutesAgoIso(42), minutesAgoIso(42)
  );

  addSub('sim_maria', 'suma-incompleta', { b2: { cond: '<=' } }, {
    viewedCCode: true,
    changedBlocksCount: 1,
    createdAt: minutesAgoIso(25),
  });
  upsertAnalytics.run(
    usersByUsername.sim_maria.id,
    challengesBySlug['suma-incompleta'].id,
    2, 1, 'reasoning', null, 0, 0, 3, 1, 1, minutesAgoIso(25), minutesAgoIso(25)
  );

  addSub(
    'sim_maria',
    'valor-fantasma',
    { b1: { maxInit: 'int maximo = 0;' }, b2: { cond: '<', limit: '5' } },
    { viewedCCode: true, changedBlocksCount: 2, createdAt: minutesAgoIso(6) }
  );
  upsertAnalytics.run(
    usersByUsername.sim_maria.id,
    challengesBySlug['valor-fantasma'].id,
    1, 0, 'reasoning', 'zero_init_negatives', 1, 0, 4, 1, 2, minutesAgoIso(6), minutesAgoIso(6)
  );

  insertChat.run(
    usersByUsername.sim_maria.id,
    challengesBySlug['valor-fantasma'].id,
    'student',
    'María López',
    'Ya corregí el límite del bucle y puse maximo = 0, pero falla el test con notas negativas. ¿Por qué devuelve 0?',
    'socratic',
    null,
    minutesAgoIso(5)
  );
  insertChat.run(
    usersByUsername.sim_maria.id,
    challengesBySlug['valor-fantasma'].id,
    'ai',
    'CodeMentor IA',
    '¡Muy buena observación! Imagina que todas las temperaturas de un día están bajo cero: {-5, -2, -9, -1, -4}. Si antes de mirar el termómetro anotas 0 como tu "máximo provisional", ¿existe algún número negativo que sea mayor que 0? ¿Qué valor que SÍ pertenece al array podrías usar como punto de partida?',
    'socratic',
    JSON.stringify({
      concept: 'Casos límite con números negativos',
      misconception: 'zero_init_negatives',
      confidence: 0.94,
      suggestedQuestion: '¿Qué valor inicial garantiza que siempre comparamos con una nota real del array?',
    }),
    minutesAgoIso(4.8)
  );

  // =========================================================================
  // 2. Ana Torres (sim_ana) — 🟢 RAZONANDO
  //    Reto 1 aprobado; trabajando con calma en Reto 2 (1 intento, consulta C)
  // =========================================================================
  addSub('sim_ana', 'guardia-acceso', { b1: { op: '==' } }, {
    viewedCCode: true,
    changedBlocksCount: 1,
    createdAt: minutesAgoIso(30),
  });
  upsertAnalytics.run(
    usersByUsername.sim_ana.id,
    challengesBySlug['guardia-acceso'].id,
    2, 1, 'reasoning', null, 0, 0, 2, 1, 1, minutesAgoIso(30), minutesAgoIso(30)
  );

  addSub('sim_ana', 'suma-incompleta', { b2: { start: '1', cond: '<', step: 'i++' } }, {
    viewedCCode: true,
    changedBlocksCount: 0,
    createdAt: minutesAgoIso(8),
  });
  upsertAnalytics.run(
    usersByUsername.sim_ana.id,
    challengesBySlug['suma-incompleta'].id,
    1, 0, 'reasoning', 'off_by_one', 1, 0, 2, 1, 1, minutesAgoIso(8), minutesAgoIso(8)
  );

  insertChat.run(
    usersByUsername.sim_ana.id,
    challengesBySlug['suma-incompleta'].id,
    'student',
    'Ana Torres',
    'Para n = 5 me da 10 en lugar de 15. He visto el código C pero no veo dónde se pierde el 5.',
    'socratic',
    null,
    minutesAgoIso(7)
  );
  insertChat.run(
    usersByUsername.sim_ana.id,
    challengesBySlug['suma-incompleta'].id,
    'ai',
    'CodeMentor IA',
    'Fíjate en la traza manual con n = 5: cuando i vale 4, ¿se cumple la condición del bucle? Ahora incrementa i a 5 y evalúa exactamente tu condición actual: ¿entra al cuerpo del bucle o se detiene justo antes?',
    'socratic',
    JSON.stringify({
      concept: 'Límites de bucles for',
      misconception: 'off_by_one',
      confidence: 0.92,
      suggestedQuestion: '¿Qué condición permite que el bucle también se ejecute cuando i es exactamente igual a n?',
    }),
    minutesAgoIso(6.8)
  );

  // =========================================================================
  // 3. Carlos Méndez (sim_carlos) — 🟡 ATASCADO
  //    Reto 1: 3 envíos repitiendo `assignment_in_if` (misma confusión = vs ==)
  // =========================================================================
  addSub('sim_carlos', 'guardia-acceso', { b1: { op: '=' } }, {
    viewedCCode: false,
    changedBlocksCount: 0,
    createdAt: minutesAgoIso(18),
  });
  addSub(
    'sim_carlos',
    'guardia-acceso',
    { b1: { op: '=' }, b2: { grantedMsg: '"ACCESO CONCEDIDO"' } },
    { viewedCCode: true, changedBlocksCount: 1, createdAt: minutesAgoIso(12) }
  );
  addSub(
    'sim_carlos',
    'guardia-acceso',
    { b1: { op: '=' }, b4: { deniedMsg: '"ACCESO DENEGADO"' } },
    { viewedCCode: true, changedBlocksCount: 1, createdAt: minutesAgoIso(4) }
  );
  upsertAnalytics.run(
    usersByUsername.sim_carlos.id,
    challengesBySlug['guardia-acceso'].id,
    3, 0, 'stuck', 'assignment_in_if', 3, 0, 2, 1, 2, minutesAgoIso(4), minutesAgoIso(4)
  );

  insertChat.run(
    usersByUsername.sim_carlos.id,
    challengesBySlug['guardia-acceso'].id,
    'student',
    'Carlos Méndez',
    'No entiendo por qué si pongo codigo = 1234 y pruebo con 0 me dice ACCESO CONCEDIDO. ¿No está comprobando si es 1234?',
    'socratic',
    null,
    minutesAgoIso(3.5)
  );
  insertChat.run(
    usersByUsername.sim_carlos.id,
    challengesBySlug['guardia-acceso'].id,
    'ai',
    'CodeMentor IA',
    '¡Esa es una de las trampas más famosas de C! En matemáticas el signo "=" pregunta o afirma igualdad, pero en C un solo "=" es una orden de guardar un valor en una caja. Si le ordenas a la caja "codigo" que guarde 1234, ¿qué valor queda dentro y qué decide el if al ver un número distinto de 0?',
    'socratic',
    JSON.stringify({
      concept: 'Operadores = vs ==',
      misconception: 'assignment_in_if',
      confidence: 0.96,
      suggestedQuestion: '¿Qué operador de dos símbolos usa C cuando queremos preguntar sin modificar la variable?',
    }),
    minutesAgoIso(3.2)
  );

  // =========================================================================
  // 4. Lucía Gómez (sim_lucia) — 🟡 ATASCADO
  //    Reto 1 aprobado; Reto 2 atascada 3 intentos repitiendo `off_by_one`
  // =========================================================================
  addSub('sim_lucia', 'guardia-acceso', { b1: { op: '==' } }, {
    viewedCCode: true,
    changedBlocksCount: 1,
    createdAt: minutesAgoIso(35),
  });
  upsertAnalytics.run(
    usersByUsername.sim_lucia.id,
    challengesBySlug['guardia-acceso'].id,
    1, 1, 'reasoning', null, 0, 0, 1, 1, 0, minutesAgoIso(35), minutesAgoIso(35)
  );

  addSub('sim_lucia', 'suma-incompleta', { b2: { start: '1', cond: '<', step: 'i++' } }, {
    viewedCCode: true,
    changedBlocksCount: 0,
    createdAt: minutesAgoIso(15),
  });
  addSub('sim_lucia', 'suma-incompleta', { b2: { start: '0', cond: '<', step: 'i++' } }, {
    viewedCCode: true,
    changedBlocksCount: 1,
    createdAt: minutesAgoIso(10),
  });
  addSub('sim_lucia', 'suma-incompleta', { b2: { start: '1', cond: '!=', step: 'i++' } }, {
    viewedCCode: true,
    changedBlocksCount: 1,
    createdAt: minutesAgoIso(3),
  });
  upsertAnalytics.run(
    usersByUsername.sim_lucia.id,
    challengesBySlug['suma-incompleta'].id,
    3, 0, 'stuck', 'off_by_one', 3, 0, 3, 1, 1, minutesAgoIso(3), minutesAgoIso(3)
  );

  insertChat.run(
    usersByUsername.sim_lucia.id,
    challengesBySlug['suma-incompleta'].id,
    'student',
    'Lucía Gómez',
    'Probé empezando en 0 y con != pero sigue faltándome sumar n. ¿Por qué no entra en la última vuelta?',
    'socratic',
    null,
    minutesAgoIso(2.5)
  );
  insertChat.run(
    usersByUsername.sim_lucia.id,
    challengesBySlug['suma-incompleta'].id,
    'ai',
    'CodeMentor IA',
    'Buena pista la que acabas de descubrir: tanto "<" como "!=" se vuelven falsas en el instante exacto en que i alcanza el valor n. Si quieres que el bucle dé UNA vuelta más cuando i vale n, ¿qué relación debe seguir siendo cierta en ese momento?',
    'socratic',
    JSON.stringify({
      concept: 'Límites de bucles for',
      misconception: 'off_by_one',
      confidence: 0.93,
      suggestedQuestion: 'Compara "<" con "<=" cuando i = 5 y n = 5: ¿en cuál de las dos entra el 5?',
    }),
    minutesAgoIso(2.2)
  );

  // =========================================================================
  // 5. Pedro Navarro (sim_pedro) — 🔴 A VOLEO (GUESSING)
  //    Reto 1: 4 envíos rápidos (< 5s entre ellos) sin abrir código C ni chat
  // =========================================================================
  addSub('sim_pedro', 'guardia-acceso', { b1: { op: '=' } }, {
    viewedCCode: false,
    changedBlocksCount: 1,
    createdAt: secondsAgoIso(95),
  });
  addSub('sim_pedro', 'guardia-acceso', { b1: { op: '>=' } }, {
    viewedCCode: false,
    changedBlocksCount: 1,
    createdAt: secondsAgoIso(90),
  });
  addSub('sim_pedro', 'guardia-acceso', { b1: { op: '!=' } }, {
    viewedCCode: false,
    changedBlocksCount: 1,
    createdAt: secondsAgoIso(86),
  });
  addSub(
    'sim_pedro',
    'guardia-acceso',
    { b1: { op: '>=' }, b2: { grantedMsg: '"ACCESO DENEGADO"' } },
    { viewedCCode: false, changedBlocksCount: 2, createdAt: secondsAgoIso(82) }
  );
  upsertAnalytics.run(
    usersByUsername.sim_pedro.id,
    challengesBySlug['guardia-acceso'].id,
    4, 0, 'guessing', 'wrong_comparator', 2, 3, 0, 0, 0, secondsAgoIso(82), secondsAgoIso(82)
  );

  // =========================================================================
  // 6. Jorge Ruiz (sim_jorge) — 🔴 A VOLEO (GUESSING)
  //    Reto 1 aprobado; Reto 3 en ráfaga rápida sin abrir C (uninitialized_var / array_bounds)
  // =========================================================================
  addSub('sim_jorge', 'guardia-acceso', { b1: { op: '==' } }, {
    viewedCCode: true,
    changedBlocksCount: 1,
    createdAt: minutesAgoIso(28),
  });
  upsertAnalytics.run(
    usersByUsername.sim_jorge.id,
    challengesBySlug['guardia-acceso'].id,
    1, 1, 'reasoning', null, 0, 0, 1, 1, 0, minutesAgoIso(28), minutesAgoIso(28)
  );

  addSub('sim_jorge', 'valor-fantasma', { b1: { maxInit: 'int maximo;' }, b2: { cond: '<=', limit: '5' } }, {
    viewedCCode: false,
    changedBlocksCount: 1,
    createdAt: secondsAgoIso(72),
  });
  addSub('sim_jorge', 'valor-fantasma', { b1: { maxInit: 'int maximo = 100;' }, b2: { cond: '<=', limit: '5' } }, {
    viewedCCode: false,
    changedBlocksCount: 1,
    createdAt: secondsAgoIso(67),
  });
  addSub('sim_jorge', 'valor-fantasma', { b1: { maxInit: 'int maximo = notas[0];' }, b2: { cond: '<=', limit: '6' } }, {
    viewedCCode: false,
    changedBlocksCount: 2,
    createdAt: secondsAgoIso(63),
  });
  upsertAnalytics.run(
    usersByUsername.sim_jorge.id,
    challengesBySlug['valor-fantasma'].id,
    3, 0, 'guessing', 'array_bounds', 2, 3, 0, 0, 0, secondsAgoIso(63), secondsAgoIso(63)
  );
}
