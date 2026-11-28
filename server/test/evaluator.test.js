import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHALLENGES_CATALOG,
  evaluateSubmission,
  generateCCode,
  getChallengeDefinitionBySlug,
} from '../services/evaluator.js';

function makeBlocks(slug, overrides = {}) {
  const def = getChallengeDefinitionBySlug(slug);
  const blocks = JSON.parse(JSON.stringify(def.initialBlocks));
  for (const block of blocks) {
    const patch = overrides[block.id];
    if (patch && block.fields) {
      for (const [k, v] of Object.entries(patch)) {
        if (block.fields[k]) block.fields[k].value = v;
      }
    }
  }
  return blocks;
}

describe('Evaluador Reto 1: El Guardia del Acceso (= vs ==)', () => {
  it('detecta asignación (=) en if evaluando siempre como verdadero en C', () => {
    const blocks = makeBlocks('guardia-acceso');
    const res = evaluateSubmission('guardia-acceso', blocks);

    assert.equal(res.passed, false);
    assert.equal(res.errorTag, 'assignment_in_if');
    assert.equal(res.passedCount, 1); // Solo 1234 coincide por accidente
    assert.equal(res.totalCount, 4);
    assert.equal(res.testResults[1].actual, '"ACCESO CONCEDIDO"'); // codigo = 0 entra por if
    assert.equal(res.testResults[3].actual, '"ACCESO CONCEDIDO"'); // codigo = -1234 entra por if
  });

  it('aprueba con op == y mensajes correctos en los 4 casos (normales y límite)', () => {
    const blocks = makeBlocks('guardia-acceso', { b1: { op: '==' } });
    const res = evaluateSubmission('guardia-acceso', blocks);

    assert.equal(res.passed, true);
    assert.equal(res.score, 100);
    assert.equal(res.errorTag, null);
    assert.equal(res.passedCount, 4);
  });

  it('detecta comparador incorrecto (>= y !=)', () => {
    const resGte = evaluateSubmission(
      'guardia-acceso',
      makeBlocks('guardia-acceso', { b1: { op: '>=' } })
    );
    assert.equal(resGte.passed, false);
    assert.equal(resGte.errorTag, 'wrong_comparator');
    assert.equal(resGte.testResults[2].passed, false); // 9999 falla con >=

    const resNeq = evaluateSubmission(
      'guardia-acceso',
      makeBlocks('guardia-acceso', { b1: { op: '!=' } })
    );
    assert.equal(resNeq.passed, false);
    assert.equal(resNeq.errorTag, 'wrong_comparator');
  });

  it('detecta ramas if/else invertidas cuando op == es correcto', () => {
    const blocks = makeBlocks('guardia-acceso', {
      b1: { op: '==' },
      b2: { grantedMsg: '"ACCESO DENEGADO"' },
      b4: { deniedMsg: '"ACCESO CONCEDIDO"' },
    });
    const res = evaluateSubmission('guardia-acceso', blocks);
    assert.equal(res.passed, false);
    assert.equal(res.errorTag, 'inverted_branches');
  });

  it('detecta orden estructural inválido al reordenar bloques', () => {
    const blocks = makeBlocks('guardia-acceso', { b1: { op: '==' } });
    const reordered = [blocks[2], blocks[0], blocks[1], blocks[3], blocks[4]];
    const res = evaluateSubmission('guardia-acceso', reordered);
    assert.equal(res.passed, false);
    assert.equal(res.errorTag, 'block_order');
    assert.equal(res.score, 0);
  });
});

describe('Evaluador Reto 2: La Suma Incompleta (off-by-one en for)', () => {
  it('detecta off-by-one en el estado inicial (i < n)', () => {
    const res = evaluateSubmission('suma-incompleta', makeBlocks('suma-incompleta'));
    assert.equal(res.passed, false);
    assert.equal(res.errorTag, 'off_by_one');
    assert.equal(res.testResults[0].actual, '10'); // n=5 -> 1+2+3+4 = 10 en vez de 15
    assert.equal(res.testResults[3].passed, true); // n=0 -> 0 pasa
  });

  it('aprueba con i <= n desde i = 1 (y también desde i = 0)', () => {
    const res1 = evaluateSubmission(
      'suma-incompleta',
      makeBlocks('suma-incompleta', { b2: { start: '1', cond: '<=', step: 'i++' } })
    );
    assert.equal(res1.passed, true);
    assert.equal(res1.score, 100);
    assert.equal(res1.errorTag, null);

    const res0 = evaluateSubmission(
      'suma-incompleta',
      makeBlocks('suma-incompleta', { b2: { start: '0', cond: '<=', step: 'i++' } })
    );
    assert.equal(res0.passed, true);
    assert.equal(res0.score, 100);
  });

  it('detecta y protege contra bucle infinito con guardia de 10.000 iteraciones', () => {
    const blocks = makeBlocks('suma-incompleta', {
      b2: { start: '1', cond: '<=', step: 'i--' },
    });
    const res = evaluateSubmission('suma-incompleta', blocks);
    assert.equal(res.passed, false);
    assert.equal(res.errorTag, 'infinite_loop');
    assert.match(res.testResults[0].actual, /Bucle infinito/i);
  });

  it('detecta inicialización incorrecta del acumulador y operador incorrecto', () => {
    const resInit = evaluateSubmission(
      'suma-incompleta',
      makeBlocks('suma-incompleta', { b1: { initSuma: '1' }, b2: { cond: '<=' } })
    );
    assert.equal(resInit.passed, false);
    assert.equal(resInit.errorTag, 'wrong_init');

    const resAccum = evaluateSubmission(
      'suma-incompleta',
      makeBlocks('suma-incompleta', { b2: { cond: '<=' }, b3: { accum: '=' } })
    );
    assert.equal(resAccum.passed, false);
    assert.equal(resAccum.errorTag, 'wrong_accumulator');
  });

  it('detecta desorden de bloques estructurales', () => {
    const blocks = makeBlocks('suma-incompleta', { b2: { cond: '<=' } });
    const reordered = [blocks[1], blocks[0], blocks[2], blocks[3], blocks[4]];
    const res = evaluateSubmission('suma-incompleta', reordered);
    assert.equal(res.passed, false);
    assert.equal(res.errorTag, 'block_order');
  });
});

describe('Evaluador Reto 3: El Valor Fantasma (basura de memoria y array bounds)', () => {
  it('detecta variable sin inicializar en el estado inicial', () => {
    const res = evaluateSubmission('valor-fantasma', makeBlocks('valor-fantasma'));
    assert.equal(res.passed, false);
    assert.equal(res.errorTag, 'uninitialized_var');
  });

  it('detecta desbordamiento de array (i <= 5 y limit = 6)', () => {
    const resLe5 = evaluateSubmission(
      'valor-fantasma',
      makeBlocks('valor-fantasma', {
        b1: { maxInit: 'int maximo = notas[0];' },
        b2: { start: '0', cond: '<=', limit: '5' },
      })
    );
    assert.equal(resLe5.passed, false);
    assert.equal(resLe5.errorTag, 'array_bounds');
    assert.match(resLe5.testResults[0].actual, /notas\[5\]/);

    const resLt6 = evaluateSubmission(
      'valor-fantasma',
      makeBlocks('valor-fantasma', {
        b1: { maxInit: 'int maximo = notas[0];' },
        b2: { start: '0', cond: '<', limit: '6' },
      })
    );
    assert.equal(resLt6.passed, false);
    assert.equal(resLt6.errorTag, 'array_bounds');
  });

  it('detecta que maximo = 0 falla en el caso límite de notas todas negativas', () => {
    const res = evaluateSubmission(
      'valor-fantasma',
      makeBlocks('valor-fantasma', {
        b1: { maxInit: 'int maximo = 0;' },
        b2: { start: '0', cond: '<', limit: '5' },
      })
    );
    assert.equal(res.passed, false);
    assert.equal(res.errorTag, 'zero_init_negatives');
    assert.equal(res.testResults[0].passed, true); // positivas pasan
    assert.equal(res.testResults[1].passed, false); // [-5,-2,-9,-1,-4] devuelve 0
    assert.equal(res.testResults[1].actual, '0');
  });

  it('detecta off-by-one cuando el bucle para en i < 4 y se pierde el último índice', () => {
    const res = evaluateSubmission(
      'valor-fantasma',
      makeBlocks('valor-fantasma', {
        b1: { maxInit: 'int maximo = notas[0];' },
        b2: { start: '0', cond: '<', limit: '4' },
      })
    );
    assert.equal(res.passed, false);
    assert.equal(res.errorTag, 'off_by_one');
    assert.equal(res.testResults[2].passed, false); // [1,2,3,4,10] devuelve 4
  });

  it('detecta comparador incorrecto (< en lugar de >)', () => {
    const res = evaluateSubmission(
      'valor-fantasma',
      makeBlocks('valor-fantasma', {
        b1: { maxInit: 'int maximo = notas[0];' },
        b2: { start: '1', cond: '<', limit: '5' },
        b3: { cmp: '<' },
      })
    );
    assert.equal(res.passed, false);
    assert.equal(res.errorTag, 'wrong_comparator');
  });

  it('aprueba con maximo = notas[0] y límites válidos (i < 5 o i <= 4)', () => {
    const resLt5 = evaluateSubmission(
      'valor-fantasma',
      makeBlocks('valor-fantasma', {
        b1: { maxInit: 'int maximo = notas[0];' },
        b2: { start: '1', cond: '<', limit: '5' },
        b3: { cmp: '>' },
      })
    );
    assert.equal(resLt5.passed, true);
    assert.equal(resLt5.score, 100);
    assert.equal(resLt5.errorTag, null);

    const resLe4 = evaluateSubmission(
      'valor-fantasma',
      makeBlocks('valor-fantasma', {
        b1: { maxInit: 'int maximo = notas[0];' },
        b2: { start: '0', cond: '<=', limit: '4' },
        b3: { cmp: '>' },
      })
    );
    assert.equal(resLe4.passed, true);
    assert.equal(resLe4.score, 100);
  });
});

describe('Evaluador Reto 4: El Intercambio Fallido (punteros * y &)', () => {
  it('detecta pointer_no_deref en el estado inicial sin desreferenciar', () => {
    const res = evaluateSubmission('intercambio-fallido', makeBlocks('intercambio-fallido'));
    assert.equal(res.passed, false);
    assert.equal(res.errorTag, 'pointer_no_deref');
    assert.equal(res.testResults[0].actual, 'x=10, y=25');
    assert.equal(res.testResults[3].passed, true); // x=8, y=8 coincide
  });

  it('aprueba intercambio clásico (b1 -> b2 -> b3: temp=*a, *a=*b, *b=temp)', () => {
    const blocks = makeBlocks('intercambio-fallido', {
      b1: { tempSrc: '*a' },
      b2: { lhsA: '*a', rhsA: '*b' },
      b3: { lhsB: '*b', rhsB: 'temp' },
    });
    const res = evaluateSubmission('intercambio-fallido', blocks);
    assert.equal(res.passed, true);
    assert.equal(res.score, 100);
    assert.equal(res.errorTag, null);
    assert.equal(res.passedCount, 4);
  });

  it('aprueba intercambio simétrico (b1 -> b3 -> b2: temp=*b, *b=*a, *a=temp)', () => {
    const blocks = makeBlocks('intercambio-fallido', {
      b1: { tempSrc: '*b' },
      b2: { lhsA: '*a', rhsA: 'temp' },
      b3: { lhsB: '*b', rhsB: '*a' },
    });
    const reordered = [blocks[0], blocks[2], blocks[1]];
    const res = evaluateSubmission('intercambio-fallido', reordered);
    assert.equal(res.passed, true);
    assert.equal(res.score, 100);
    assert.equal(res.errorTag, null);
  });

  it('detecta swap_overwrite cuando se sobrescribe *a y luego *b = *a', () => {
    const blocks = makeBlocks('intercambio-fallido', {
      b1: { tempSrc: '*a' },
      b2: { lhsA: '*a', rhsA: '*b' },
      b3: { lhsB: '*b', rhsB: '*a' },
    });
    const res = evaluateSubmission('intercambio-fallido', blocks);
    assert.equal(res.passed, false);
    assert.equal(res.errorTag, 'swap_overwrite');
    assert.equal(res.testResults[0].actual, 'x=25, y=25');
  });

  it('detecta wrong_init cuando temp se inicializa a 0', () => {
    const blocks = makeBlocks('intercambio-fallido', {
      b1: { tempSrc: '0' },
      b2: { lhsA: '*a', rhsA: '*b' },
      b3: { lhsB: '*b', rhsB: 'temp' },
    });
    const res = evaluateSubmission('intercambio-fallido', blocks);
    assert.equal(res.passed, false);
    assert.equal(res.errorTag, 'wrong_init');
    assert.equal(res.testResults[0].actual, 'x=25, y=0');
  });

  it('detecta block_order si b1 no es el primer bloque', () => {
    const blocks = makeBlocks('intercambio-fallido', {
      b1: { tempSrc: '*a' },
      b2: { lhsA: '*a', rhsA: '*b' },
      b3: { lhsB: '*b', rhsB: 'temp' },
    });
    const reordered = [blocks[1], blocks[0], blocks[2]];
    const res = evaluateSubmission('intercambio-fallido', reordered);
    assert.equal(res.passed, false);
    assert.equal(res.errorTag, 'block_order');
  });
});

describe('Generación sincronizada de código C (generateCCode)', () => {
  it('mapea cada bloque a su número de línea exacto y envuelve con cWrapperTop/Bottom', () => {
    const challenge = CHALLENGES_CATALOG[0];
    const blocks = makeBlocks('guardia-acceso', { b1: { op: '==' } });
    const { fullCode, lines } = generateCCode(challenge, blocks);

    assert.match(fullCode, /if \(codigo == 1234\) \{/);
    assert.equal(lines[0].blockId, null);
    const b1Line = lines.find((l) => l.blockId === 'b1');
    assert.ok(b1Line);
    assert.match(b1Line.code, /if \(codigo == 1234\) \{/);
    assert.equal(lines[lines.length - 1].blockId, null);
  });
});
