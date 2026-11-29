import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildLocalClassPlan, generateTomorrowClassPlan } from '../services/classAdvisor.js';
import { assertSafeTestDatabaseUrl } from './helpers.js';

describe('ClassAdvisor & Test DB Safety Guard', () => {
  it('aborta si TEST_DATABASE_URL apunta a Supabase', () => {
    assert.throws(
      () => assertSafeTestDatabaseUrl('postgresql://postgres:pass@db.xyz.supabase.co:5432/postgres'),
      /Supabase/i
    );
    assert.doesNotThrow(() =>
      assertSafeTestDatabaseUrl('postgresql://codementor:pass@localhost:5433/codementor_c_test')
    );
  });

  it('buildLocalClassPlan genera bloqueos, guión de 10 min, grupos y micro-refuerzo', () => {
    const plan = buildLocalClassPlan({
      classroom: { id: 1, name: '1º DAW' },
      challenges: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }],
      students: [
        { id: 10, name: 'Alex', behaviorStatus: 'stuck', lastErrorTag: 'off_by_one', completedChallenges: 1 },
        { id: 11, name: 'Sofía', behaviorStatus: 'guessing', lastErrorTag: 'off_by_one', completedChallenges: 0 },
        { id: 12, name: 'Lucía', behaviorStatus: 'reasoning', lastErrorTag: null, completedChallenges: 3 },
      ],
      errorRadar: [
        { errorTag: 'off_by_one', label: 'Límite de bucle (off-by-one)', concept: 'Bucles for', count: 5, affectedStudents: 2 },
      ],
    });

    assert.equal(plan.metrics.totalStudents, 3);
    assert.equal(plan.metrics.stuck, 1);
    assert.equal(plan.metrics.guessing, 1);
    assert.equal(plan.metrics.reasoning, 1);
    assert.equal(plan.topBlockers.length, 1);
    assert.equal(plan.topBlockers[0].affectedPercent, 67);
    assert.equal(plan.tenMinuteWarmup.length, 3);
    assert.equal(plan.interventionGroups.needsSupport.length, 2);
    assert.equal(plan.interventionGroups.readyForExtension.length, 1);
    assert.ok(plan.suggestedDrill.title.includes('off-by-one') || plan.suggestedDrill.title.includes('bucles'));
    assert.deepEqual(plan.suggestedDrill.targetStudentIds, [11, 10]);
  });

  it('generateTomorrowClassPlan funciona de forma determinista en Modo Demo sin OPENAI_API_KEY', async () => {
    const prevKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    try {
      const res = await generateTomorrowClassPlan({
        classroom: { id: 2, name: '1º DAM' },
        students: [],
        errorRadar: [],
        challenges: [],
      });
      assert.equal(res.aiMode, 'demo');
      assert.ok(res.plan.summary.includes('1º DAM'));
      assert.equal(res.plan.tenMinuteWarmup.length, 3);
    } finally {
      if (prevKey !== undefined) process.env.OPENAI_API_KEY = prevKey;
    }
  });
});
