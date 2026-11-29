-- Migration 009: puntuaciones del modo juego (clasificación por clase)
-- Una fila por alumno, clase y juego: dinero actual y récord histórico.

CREATE TABLE IF NOT EXISTS game_scores (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL,
  score BIGINT NOT NULL DEFAULT 0,
  best_score BIGINT NOT NULL DEFAULT 0,
  petals INTEGER NOT NULL DEFAULT 0,
  cycles INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, classroom_id, game_id)
);

CREATE INDEX IF NOT EXISTS idx_game_scores_board
  ON game_scores (classroom_id, game_id, best_score DESC);
