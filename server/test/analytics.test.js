import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyBehavior,
  computeUpdatedAnalyticsState,
  RAPID_SUBMISSION_THRESHOLD_MS,
} from '../services/analytics.js';

describe('Clasificación conductual pura (classifyBehavior)', () => {
  it('clasifica como reasoning (🟢) en el primer intento reflexivo', () => {
    const status = classifyBehavior({
      timeSinceLastMs: null,
      rapidBurstCount: 0,
      repeatedErrorCount: 1,
      viewedCCode: true,
      chatCount: 0,
      passed: false,
      totalSubmissions: 1,
    });
    assert.equal(status, 'reasoning');
  });

  it('clasifica como reasoning (🟢) cuando el estudiante aprueba sin ráfaga', () => {
    const status = classifyBehavior({
      timeSinceLastMs: 25000,
      rapidBurstCount: 0,
      repeatedErrorCount: 0,
      viewedCCode: true,
      chatCount: 1,
      passed: true,
      totalSubmissions: 3,
    });
    assert.equal(status, 'reasoning');
  });

  it('clasifica como stuck (🟡) cuando repite el mismo error >= 2 veces sin aprobar', () => {
    const status = classifyBehavior({
      timeSinceLastMs: 30000,
      rapidBurstCount: 0,
      repeatedErrorCount: 2,
      viewedCCode: true,
      chatCount: 1,
      passed: false,
      totalSubmissions: 2,
    });
    assert.equal(status, 'stuck');
  });

  it('clasifica como stuck (🟡) tras 5+ intentos fallidos acumulados aunque cambie el error', () => {
    const status = classifyBehavior({
      timeSinceLastMs: 20000,
      rapidBurstCount: 0,
      repeatedErrorCount: 1,
      viewedCCode: true,
      chatCount: 2,
      passed: false,
      totalSubmissions: 5,
    });
    assert.equal(status, 'stuck');
  });

  it('clasifica como guessing (🔴) ante ráfaga rápida >= 2 sin consultar código C ni chat', () => {
    const status = classifyBehavior({
      timeSinceLastMs: 4000,
      rapidBurstCount: 2,
      repeatedErrorCount: 1,
      viewedCCode: false,
      chatCount: 0,
      passed: false,
      totalSubmissions: 3,
    });
    assert.equal(status, 'guessing');
  });

  it('no marca guessing con una sola entrega rápida aislada (rapidBurstCount === 1)', () => {
    const status = classifyBehavior({
      timeSinceLastMs: 5000,
      rapidBurstCount: 1,
      repeatedErrorCount: 1,
      viewedCCode: false,
      chatCount: 0,
      passed: false,
      totalSubmissions: 2,
    });
    assert.equal(status, 'reasoning');
  });
});

describe('Transiciones de estado en computeUpdatedAnalyticsState', () => {
  it('detecta transición a guessing tras 2 envíos consecutivos < 10s sin ayuda', () => {
    const t0 = 1_700_000_000_000;
    const s1 = computeUpdatedAnalyticsState({
      previous: null,
      nowMs: t0,
      errorTag: 'assignment_in_if',
      passed: false,
      viewedCCode: false,
      chatCount: 0,
    });
    assert.equal(s1.behaviorStatus, 'reasoning');
    assert.equal(s1.rapidBurstCount, 0);

    const prevRow1 = {
      attempts: s1.attempts,
      passed: 0,
      last_error_tag: s1.lastErrorTag,
      repeated_error_count: s1.repeatedErrorCount,
      rapid_burst_count: s1.rapidBurstCount,
      viewed_c_code: 0,
      chat_count: 0,
      last_submission_at: new Date(t0).toISOString(),
    };

    const s2 = computeUpdatedAnalyticsState({
      previous: prevRow1,
      nowMs: t0 + 4000,
      errorTag: 'wrong_comparator',
      passed: false,
      viewedCCode: false,
      chatCount: 0,
    });
    assert.equal(s2.rapidBurstCount, 1);
    assert.equal(s2.behaviorStatus, 'reasoning');

    const prevRow2 = {
      attempts: s2.attempts,
      passed: 0,
      last_error_tag: s2.lastErrorTag,
      repeated_error_count: s2.repeatedErrorCount,
      rapid_burst_count: s2.rapidBurstCount,
      viewed_c_code: 0,
      chat_count: 0,
      last_submission_at: new Date(t0 + 4000).toISOString(),
    };

    const s3 = computeUpdatedAnalyticsState({
      previous: prevRow2,
      nowMs: t0 + 8000,
      errorTag: 'inverted_branches',
      passed: false,
      viewedCCode: false,
      chatCount: 0,
    });
    assert.equal(s3.rapidBurstCount, 2);
    assert.equal(s3.behaviorStatus, 'guessing');
  });

  it('detecta transición a stuck al repetir el mismo error con pausa reflexiva (>= 10s)', () => {
    const t0 = 1_700_000_000_000;
    const prevRow = {
      attempts: 1,
      passed: 0,
      last_error_tag: 'off_by_one',
      repeated_error_count: 1,
      rapid_burst_count: 0,
      viewed_c_code: 1,
      chat_count: 0,
      last_submission_at: new Date(t0).toISOString(),
    };

    const next = computeUpdatedAnalyticsState({
      previous: prevRow,
      nowMs: t0 + RAPID_SUBMISSION_THRESHOLD_MS + 15000,
      errorTag: 'off_by_one',
      passed: false,
      viewedCCode: true,
      chatCount: 0,
    });
    assert.equal(next.repeatedErrorCount, 2);
    assert.equal(next.rapidBurstCount, 0);
    assert.equal(next.behaviorStatus, 'stuck');
  });

  it('al aprobar limpia lastErrorTag y devuelve a reasoning', () => {
    const t0 = 1_700_000_000_000;
    const prevRow = {
      attempts: 3,
      passed: 0,
      last_error_tag: 'assignment_in_if',
      repeated_error_count: 3,
      rapid_burst_count: 0,
      viewed_c_code: 1,
      chat_count: 1,
      last_submission_at: new Date(t0).toISOString(),
    };

    const next = computeUpdatedAnalyticsState({
      previous: prevRow,
      nowMs: t0 + 25000,
      errorTag: null,
      passed: true,
      viewedCCode: true,
      chatCount: 1,
    });
    assert.equal(next.passed, true);
    assert.equal(next.lastErrorTag, null);
    assert.equal(next.behaviorStatus, 'reasoning');
  });
});
