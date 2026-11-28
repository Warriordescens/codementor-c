export async function findByUserAndChallenge(db, userId, challengeId) {
  return db.get(
    'SELECT * FROM analytics WHERE user_id = $1 AND challenge_id = $2',
    [userId, challengeId]
  );
}

export async function listAllOrdered(db) {
  return db.all('SELECT * FROM analytics ORDER BY updated_at DESC, id DESC');
}
