import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeAiReply, askAiCoach } from '../services/ai-coach.js';
import { getChallengeDefinitionBySlug, evaluateSubmission } from '../services/evaluator.js';

describe('AI Coach: Anti-Spoiler Sanitizer & Reto 4 Coaching', () => {
  it('bloquea spoilers literales de los 4 retos cuando el alumno aún no aprueba', () => {
    const ch1 = getChallengeDefinitionBySlug('guardia-acceso');
    const ev1 = evaluateSubmission(ch1, ch1.initialBlocks);
    const s1 = sanitizeAiReply('Cambia la condición a codigo == 1234 y listo.', ch1, ev1, 'socratic');
    assert.doesNotMatch(s1, /codigo\s*==\s*1234/i);

    const ch2 = getChallengeDefinitionBySlug('suma-incompleta');
    const ev2 = evaluateSubmission(ch2, ch2.initialBlocks);
    const s2 = sanitizeAiReply('Pon i <= n en el for.', ch2, ev2, 'socratic');
    assert.doesNotMatch(s2, /\bi\s*<=\s*n\b/i);

    const ch3 = getChallengeDefinitionBySlug('valor-fantasma');
    const ev3 = evaluateSubmission(ch3, ch3.initialBlocks);
    const s3 = sanitizeAiReply('Inicializa con maximo = notas[0]; para arreglarlo.', ch3, ev3, 'socratic');
    assert.doesNotMatch(s3, /maximo\s*=\s*notas\s*\[\s*0\s*\]/i);

    const ch4 = getChallengeDefinitionBySlug('intercambio-fallido');
    const ev4 = evaluateSubmission(ch4, ch4.initialBlocks);
    const s4 = sanitizeAiReply('Escribe *a = *b; y luego *b = temp; para intercambiar.', ch4, ev4, 'socratic');
    assert.doesNotMatch(s4, /\*a\s*=\s*\*b/i);
  });

  it('permite respuestas socráticas limpias sin alterarlas', () => {
    const ch4 = getChallengeDefinitionBySlug('intercambio-fallido');
    const ev4 = evaluateSubmission(ch4, ch4.initialBlocks);
    const clean = '¿Qué diferencia hay entre modificar la dirección local y el valor apuntado?';
    assert.equal(sanitizeAiReply(clean, ch4, ev4, 'socratic'), clean);
  });

  it('genera coaching local en los 3 modos para pointer_no_deref en Reto 4', async () => {
    delete process.env.OPENAI_API_KEY;
    const ch4 = getChallengeDefinitionBySlug('intercambio-fallido');
    for (const mode of ['analogies', 'socratic', 'c_memory']) {
      const res = await askAiCoach({
        challenge: ch4,
        blocks: ch4.initialBlocks,
        message: '¿Por qué no cambian x e y?',
        pedagogyMode: mode,
      });
      assert.equal(res.pedagogyModeUsed, mode);
      assert.equal(res.diagnosis.misconception, 'pointer_no_deref');
      assert.ok(res.reply.length > 20);
    }
  });
});
