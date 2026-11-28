import { formatChallengeRow, parseJsonCol } from '../db/database.js';

export async function findByIdOrSlug(db, idOrSlug) {
  const numeric = Number(idOrSlug);
  const row =
    Number.isInteger(numeric) && String(numeric) === String(idOrSlug)
      ? await db.get('SELECT * FROM challenges WHERE id = $1', [numeric])
      : await db.get('SELECT * FROM challenges WHERE slug = $1', [String(idOrSlug)]);
  return formatChallengeRow(row);
}

export async function listForUser(db, userId) {
  const [rows, analyticsRows, latestSubs] = await Promise.all([
    db.all('SELECT * FROM challenges WHERE is_practice = 0 ORDER BY order_index ASC, id ASC'),
    db.all('SELECT * FROM analytics WHERE user_id = $1', [userId]),
    db.all(
      `SELECT DISTINCT ON (challenge_id) *
       FROM submissions
       WHERE user_id = $1
       ORDER BY challenge_id, id DESC`,
      [userId]
    ),
  ]);

  const analyticsByChallenge = new Map(
    analyticsRows.map((a) => [Number(a.challenge_id), a])
  );
  const latestSubByChallenge = new Map(
    latestSubs.map((s) => [Number(s.challenge_id), s])
  );

  return rows.map((row) => {
    const formatted = formatChallengeRow(row);
    const analytics = analyticsByChallenge.get(formatted.id);
    const latestSub = latestSubByChallenge.get(formatted.id);
    const latestBlocks = latestSub?.blocks_json
      ? parseJsonCol(latestSub.blocks_json, null)
      : null;

    return {
      ...formatted,
      completed: Boolean(analytics?.passed || latestSub?.passed),
      attempts: Number(analytics?.attempts || 0),
      behaviorStatus: analytics?.behavior_status || 'reasoning',
      latestBlocks,
    };
  });
}

export async function createCustomChallenge(db, challengeData) {
  const maxRow = await db.get('SELECT COALESCE(MAX(order_index), 0) AS max_order FROM challenges');
  const nextOrder = Number(maxRow?.max_order || 0) + 1;

  const insert = await db.run(
    `INSERT INTO challenges (
       slug, order_index, title, subtitle, concept, difficulty,
       description, goal_summary, c_wrapper_top, c_wrapper_bottom,
       initial_blocks_json, test_cases_json, eval_spec_json, created_by, mode, ai_generated,
       topic_id, is_practice, language
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
     RETURNING *`,
    [
      challengeData.slug,
      nextOrder,
      challengeData.title,
      challengeData.subtitle,
      challengeData.concept,
      challengeData.difficulty,
      challengeData.description,
      challengeData.goalSummary,
      challengeData.cWrapperTop,
      challengeData.cWrapperBottom,
      JSON.stringify(challengeData.initialBlocks),
      JSON.stringify(challengeData.testCases),
      JSON.stringify(challengeData.evalSpec),
      challengeData.createdBy ?? null,
      challengeData.mode === 'learning' ? 'learning' : 'correction',
      challengeData.aiGenerated ? 1 : 0,
      challengeData.topicId ?? null,
      challengeData.isPractice ? 1 : 0,
      ['c', 'java', 'python'].includes(challengeData.language) ? challengeData.language : 'c',
    ]
  );

  return formatChallengeRow(insert.rows[0]);
}
