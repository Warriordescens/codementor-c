import { parseJsonCol } from '../db/database.js';

export async function createSubmission(
  db,
  {
    userId,
    challengeId,
    blocks,
    generatedCCode,
    passed,
    score,
    errorTag,
    errorSummary,
    testResults,
    viewedCCode,
    changedBlocksCount,
    createdAt,
  }
) {
  const res = await db.run(
    `INSERT INTO submissions (
       user_id, challenge_id, blocks_json, generated_c_code, passed, score,
       error_tag, error_summary, test_results_json, viewed_c_code, changed_blocks_count, created_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING id`,
    [
      userId,
      challengeId,
      JSON.stringify(blocks),
      generatedCCode,
      passed ? 1 : 0,
      score,
      errorTag ?? null,
      errorSummary ?? null,
      JSON.stringify(testResults),
      viewedCCode ? 1 : 0,
      Number(changedBlocksCount) || 0,
      createdAt,
    ]
  );
  return Number(res.lastInsertRowid);
}

export async function findLatestForUserChallenge(db, userId, challengeId) {
  const row = await db.get(
    `SELECT * FROM submissions
     WHERE user_id = $1 AND challenge_id = $2
     ORDER BY id DESC LIMIT 1`,
    [userId, challengeId]
  );
  if (!row) return null;
  const blocks = parseJsonCol(row.blocks_json, []);
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    challengeId: Number(row.challenge_id),
    blocks,
    generatedCCode: row.generated_c_code,
    passed: Boolean(row.passed),
    score: Number(row.score),
    errorTag: row.error_tag || null,
    errorSummary: row.error_summary || null,
    testResults: parseJsonCol(row.test_results_json, []),
    viewedCCode: Boolean(row.viewed_c_code),
    changedBlocksCount: Number(row.changed_blocks_count || 0),
    createdAt: row.created_at,
  };
}
