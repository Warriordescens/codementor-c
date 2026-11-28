/**
 * Lenguajes admitidos en los ejercicios generados por IA y cómo se monta su código.
 *  - braces: el lenguaje usa llaves (el servidor genera las "}" de cierre por sangría).
 *  - opener: cómo termina una línea que abre un bloque.
 *  - bodyIndent: niveles de sangría del cuerpo de la función dentro del archivo.
 */
export const LANGUAGES = {
  c: {
    id: 'c',
    name: 'C',
    braces: true,
    opener: '{',
    bodyIndent: 1,
    wrapTop: (sig) => `#include <stdio.h>\n\n${sig || 'int ejercicio(int n) {'}`,
    wrapBottom: '}',
    defaultSignature: 'int ejercicio(int n) {',
    signatureHint: 'Primera línea de la función en C, p. ej. "int contar_pares(int n) {"',
    types: 'Usa solo tipos int (y arrays de int). Nada de cadenas, char con varias letras, printf, scanf ni librerías.',
    elseExample: '"else {" (o "else if (...) {")',
    openerExample: '"for (int i = 0; i < n; i++) {", "if (x > 0) {"',
  },
  java: {
    id: 'java',
    name: 'Java',
    braces: true,
    opener: '{',
    bodyIndent: 2,
    wrapTop: (sig) => `public class Ejercicio {\n    ${sig || 'public static int ejercicio(int n) {'}`,
    wrapBottom: '    }\n}',
    defaultSignature: 'public static int ejercicio(int n) {',
    signatureHint: 'Primera línea del método en Java, p. ej. "public static int contarPares(int n) {"',
    types:
      'Usa solo int, boolean y arrays int[] dentro de un método static. Nada de System.out, Scanner, String, listas ni librerías.',
    elseExample: '"else {" (o "else if (...) {")',
    openerExample: '"for (int i = 0; i < n; i++) {", "if (x > 0) {"',
  },
  python: {
    id: 'python',
    name: 'Python',
    braces: false,
    opener: ':',
    bodyIndent: 1,
    wrapTop: (sig) => sig || 'def ejercicio(n):',
    wrapBottom: '',
    defaultSignature: 'def ejercicio(n):',
    signatureHint: 'Primera línea de la función en Python, p. ej. "def contar_pares(n):"',
    types: 'Usa solo enteros, booleanos y listas de enteros. Nada de print, input, imports ni clases.',
    elseExample: '"else:" (o "elif condicion:")',
    openerExample: '"for i in range(1, n + 1):", "if x > 0:", "while n > 0:"',
  },
};

export const LANGUAGE_IDS = Object.keys(LANGUAGES);

export function getLanguage(id) {
  return LANGUAGES[id] || LANGUAGES.c;
}
