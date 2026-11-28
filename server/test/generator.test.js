import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateExercise, buildSolutionBlocks, EXERCISE_BANK_SIZE } from '../services/exerciseGenerator.js';
import { evaluateSubmission } from '../services/evaluator.js';

describe('Generador de ejercicios (aprendizaje y corrección)', () => {
  for (const templateType of ['condition_guard', 'loop_accumulator']) {
    for (const mode of ['learning', 'correction']) {
      for (const difficulty of ['Básico', 'Intermedio', 'Avanzado']) {
        it(`${templateType} · ${mode} · ${difficulty}: inicial falla y la solución aprueba en todo el banco`, async () => {
          for (let seed = 1; seed <= EXERCISE_BANK_SIZE[templateType] * 6; seed++) {
            const def = await generateExercise({ mode, templateType, difficulty, seed, useAi: false });
            assert.equal(def.mode, mode);
            const initial = evaluateSubmission(def, def.initialBlocks);
            assert.equal(initial.passed, false, `inicial no debería aprobar: ${def.title} seed=${seed}`);
            const solved = evaluateSubmission(def, buildSolutionBlocks(def));
            assert.equal(solved.passed, true, `solución debería aprobar: ${def.title} seed=${seed} ${solved.errorSummary}`);
            assert.ok(solved.generatedCCode.includes(def.evalSpec.templateType === 'condition_guard' ? 'if (' : 'for ('));
          }
        });
      }
    }
  }
});
