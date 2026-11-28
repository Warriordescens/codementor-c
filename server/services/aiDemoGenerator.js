/**
 * Generador local (Modo Demo IA) de ejercicios por bloques.
 * Se usa automáticamente cuando no hay OPENAI_API_KEY en `.env`,
 * seleccionando y adaptando plantillas pedagógicas según el título,
 * descripción, indicaciones y apuntes adjuntos del profesor.
 */

const TEMPLATES = [
  {
    id: 'loop_even_count',
    keywords: ['par', 'pares', 'impar', 'modulo', 'resto', '%', 'divisible', 'contar'],
    title: 'Contar valores pares en rango',
    subtitle: 'Bucle for con contador y condición',
    concept: 'Bucles for y operador módulo',
    goalSummary: 'Cuenta cuántos números pares hay desde 1 hasta n inclusive.',
    description:
      'Dada una cantidad límite n, recorre los valores desde 1 hasta n y cuenta cuántos son pares. Devuelve el total acumulado.',
    variants: {
      c: {
        functionSignature: 'int contar_pares(int n) {',
        blocks: [
          {
            category: 'init',
            indent: 0,
            code: 'int contador = {{ini}};',
            label: 'Inicializar contador en {{ini}}',
            fields: [
              {
                key: 'ini',
                correct: '0',
                options: ['0', '1', 'n'],
                hint: '¿Cuántos pares llevas contados antes de empezar el bucle?',
                explanation: 'Todo contador debe empezar en 0 antes de recorrer.',
              },
            ],
          },
          {
            category: 'loop',
            indent: 0,
            code: 'for (int i = 1; i {{cond}} n; i++) {',
            label: 'Para i desde 1 mientras i {{cond}} n',
            fields: [
              {
                key: 'cond',
                correct: '<=',
                options: ['<', '<=', '>'],
                hint: '¿El valor n también debe comprobarse o queda fuera?',
                explanation: '<= incluye el límite n en el recorrido.',
              },
            ],
          },
          {
            category: 'condition',
            indent: 1,
            code: 'if (i % 2 {{op}} 0) {',
            label: 'Si el resto de i entre 2 es {{op}} 0',
            fields: [
              {
                key: 'op',
                correct: '==',
                options: ['=', '==', '!='],
                hint: '¿Estás comparando el resto con 0 o asignando?',
                explanation: 'En C, == compara igualdad sin modificar nada.',
              },
            ],
          },
          {
            category: 'action',
            indent: 2,
            code: 'contador {{inc}} 1;',
            label: 'Actualizar contador ({{inc}} 1)',
            fields: [
              {
                key: 'inc',
                correct: '+=',
                options: ['+=', '-=', '='],
                hint: 'Queremos sumar 1 al valor que ya tenía contador.',
                explanation: '+= suma 1 al acumulador en cada coincidencia.',
              },
            ],
          },
          { category: 'output', indent: 0, code: 'return contador;', label: 'Devolver contador', fields: [] },
        ],
      },
      java: {
        functionSignature: 'public static int contarPares(int n) {',
        blocks: [
          {
            category: 'init',
            indent: 0,
            code: 'int contador = {{ini}};',
            label: 'Inicializar contador en {{ini}}',
            fields: [
              {
                key: 'ini',
                correct: '0',
                options: ['0', '1', 'n'],
                hint: '¿Cuántos pares llevas contados antes de empezar?',
                explanation: 'El contador parte de 0.',
              },
            ],
          },
          {
            category: 'loop',
            indent: 0,
            code: 'for (int i = 1; i {{cond}} n; i++) {',
            label: 'Para i desde 1 mientras i {{cond}} n',
            fields: [
              {
                key: 'cond',
                correct: '<=',
                options: ['<', '<=', '>'],
                hint: '¿Debe incluirse n en el bucle?',
                explanation: '<= incluye n.',
              },
            ],
          },
          {
            category: 'condition',
            indent: 1,
            code: 'if (i % 2 {{op}} 0) {',
            label: 'Si el resto de i entre 2 es {{op}} 0',
            fields: [
              {
                key: 'op',
                correct: '==',
                options: ['==', '!=', '>'],
                hint: 'Un número par tiene resto 0 al dividirlo entre 2.',
                explanation: '== 0 comprueba que sea divisible entre 2.',
              },
            ],
          },
          {
            category: 'action',
            indent: 2,
            code: 'contador {{inc}} 1;',
            label: 'Actualizar contador ({{inc}} 1)',
            fields: [
              {
                key: 'inc',
                correct: '+=',
                options: ['+=', '-=', '='],
                hint: 'Necesitas incrementar el contador, no sobrescribirlo.',
                explanation: '+= suma 1 al contador.',
              },
            ],
          },
          { category: 'output', indent: 0, code: 'return contador;', label: 'Devolver contador', fields: [] },
        ],
      },
      python: {
        functionSignature: 'def contar_pares(n):',
        blocks: [
          {
            category: 'init',
            indent: 0,
            code: 'contador = {{ini}}',
            label: 'Inicializar contador en {{ini}}',
            fields: [
              {
                key: 'ini',
                correct: '0',
                options: ['0', '1', 'n'],
                hint: '¿Cuánto vale el contador antes de empezar?',
                explanation: 'Empieza en 0.',
              },
            ],
          },
          {
            category: 'loop',
            indent: 0,
            code: 'for i in range(1, {{fin}}):',
            label: 'Para i desde 1 hasta {{fin}} (sin incluir)',
            fields: [
              {
                key: 'fin',
                correct: 'n + 1',
                options: ['n', 'n + 1', 'n - 1'],
                hint: 'En Python, range(1, limite) se detiene justo antes de limite.',
                explanation: 'n + 1 hace que n sí entre en el rango.',
              },
            ],
          },
          {
            category: 'condition',
            indent: 1,
            code: 'if i % 2 {{op}} 0:',
            label: 'Si el resto de i entre 2 es {{op}} 0',
            fields: [
              {
                key: 'op',
                correct: '==',
                options: ['==', '!=', '>'],
                hint: '¿Qué resto deja un número par al dividirlo entre 2?',
                explanation: '== 0 detecta los números pares.',
              },
            ],
          },
          {
            category: 'action',
            indent: 2,
            code: 'contador {{inc}} 1',
            label: 'Actualizar contador ({{inc}} 1)',
            fields: [
              {
                key: 'inc',
                correct: '+=',
                options: ['+=', '-=', '='],
                hint: 'Hay que acumular 1 al contador existente.',
                explanation: '+= incrementa contador en 1.',
              },
            ],
          },
          { category: 'output', indent: 0, code: 'return contador', label: 'Devolver contador', fields: [] },
        ],
      },
    },
  },
  {
    id: 'array_max',
    keywords: ['array', 'arrays', 'vector', 'vectores', 'lista', 'listas', 'maximo', 'mayor', 'recorrer', 'indice'],
    title: 'Máximo de una colección',
    subtitle: 'Recorrido de elementos y comparación',
    concept: 'Arrays y búsqueda del máximo',
    goalSummary: 'Encuentra y devuelve el valor más alto dentro del array.',
    description:
      'Recorre todos los elementos del conjunto desde el segundo índice hasta el final y actualiza el máximo encontrado cada vez que aparezca un valor mayor.',
    variants: {
      c: {
        functionSignature: 'int maximo_array(int v[], int n) {',
        blocks: [
          {
            category: 'init',
            indent: 0,
            code: 'int mayor = {{ini}};',
            label: 'Guardar como mayor inicial {{ini}}',
            fields: [
              {
                key: 'ini',
                correct: 'v[0]',
                options: ['v[0]', '0', 'n'],
                hint: 'Si todos los números fueran negativos, ¿valdría empezar en 0?',
                explanation: 'Empezar en v[0] funciona con positivos y negativos.',
              },
            ],
          },
          {
            category: 'loop',
            indent: 0,
            code: 'for (int i = {{start}}; i {{cond}} n; i++) {',
            label: 'Para i desde {{start}} mientras i {{cond}} n',
            fields: [
              {
                key: 'start',
                correct: '1',
                options: ['0', '1', 'n'],
                hint: 'Ya tomamos v[0] como referencia inicial.',
                explanation: 'Empezar en 1 evita comparar v[0] consigo mismo.',
              },
              {
                key: 'cond',
                correct: '<',
                options: ['<', '<=', '>'],
                hint: 'El último índice válido de un array de tamaño n es n - 1.',
                explanation: 'i < n evita salir fuera del array.',
              },
            ],
          },
          {
            category: 'condition',
            indent: 1,
            code: 'if (v[i] {{cmp}} mayor) {',
            label: 'Si v[i] es {{cmp}} mayor',
            fields: [
              {
                key: 'cmp',
                correct: '>',
                options: ['>', '<', '=='],
                hint: 'Queremos quedarnos con el valor más grande.',
                explanation: 'Si v[i] > mayor, actualizamos mayor.',
              },
            ],
          },
          { category: 'action', indent: 2, code: 'mayor = v[i];', label: 'Actualizar mayor con v[i]', fields: [] },
          { category: 'output', indent: 0, code: 'return mayor;', label: 'Devolver mayor', fields: [] },
        ],
      },
      java: {
        functionSignature: 'public static int maximoArray(int[] v) {',
        blocks: [
          {
            category: 'init',
            indent: 0,
            code: 'int mayor = {{ini}};',
            label: 'Guardar como mayor inicial {{ini}}',
            fields: [
              {
                key: 'ini',
                correct: 'v[0]',
                options: ['v[0]', '0', 'v.length'],
                hint: '¿Qué primer elemento del array sirve de referencia segura?',
                explanation: 'v[0] garantiza comparar con un elemento real.',
              },
            ],
          },
          {
            category: 'loop',
            indent: 0,
            code: 'for (int i = {{start}}; i {{cond}} v.length; i++) {',
            label: 'Para i desde {{start}} mientras i {{cond}} v.length',
            fields: [
              {
                key: 'start',
                correct: '1',
                options: ['0', '1', '2'],
                hint: 'v[0] ya está guardado en mayor.',
                explanation: 'Se continúa desde el índice 1.',
              },
              {
                key: 'cond',
                correct: '<',
                options: ['<', '<=', '!='],
                hint: '¿Qué pasa si accedes a v[v.length]?',
                explanation: 'i < v.length evita IndexOutOfBoundsException.',
              },
            ],
          },
          {
            category: 'condition',
            indent: 1,
            code: 'if (v[i] {{cmp}} mayor) {',
            label: 'Si v[i] es {{cmp}} mayor',
            fields: [
              {
                key: 'cmp',
                correct: '>',
                options: ['>', '<', '=='],
                hint: 'Buscamos el máximo, no el mínimo.',
                explanation: '> detecta valores mayores que el máximo actual.',
              },
            ],
          },
          { category: 'action', indent: 2, code: 'mayor = v[i];', label: 'Actualizar mayor con v[i]', fields: [] },
          { category: 'output', indent: 0, code: 'return mayor;', label: 'Devolver mayor', fields: [] },
        ],
      },
      python: {
        functionSignature: 'def maximo_lista(v):',
        blocks: [
          {
            category: 'init',
            indent: 0,
            code: 'mayor = {{ini}}',
            label: 'Guardar como mayor inicial {{ini}}',
            fields: [
              {
                key: 'ini',
                correct: 'v[0]',
                options: ['v[0]', '0', 'len(v)'],
                hint: 'Conviene empezar con el primer elemento real de la lista.',
                explanation: 'v[0] funciona incluso con números negativos.',
              },
            ],
          },
          {
            category: 'loop',
            indent: 0,
            code: 'for i in range({{start}}, {{fin}}):',
            label: 'Para i desde {{start}} hasta {{fin}}',
            fields: [
              {
                key: 'start',
                correct: '1',
                options: ['0', '1', '2'],
                hint: 'El índice 0 ya se usó para inicializar mayor.',
                explanation: 'Empezamos en el índice 1.',
              },
              {
                key: 'fin',
                correct: 'len(v)',
                options: ['len(v)', 'len(v) - 1', 'len(v) + 1'],
                hint: 'range llega hasta el índice anterior al límite.',
                explanation: 'len(v) recorre hasta el último índice válido.',
              },
            ],
          },
          {
            category: 'condition',
            indent: 1,
            code: 'if v[i] {{cmp}} mayor:',
            label: 'Si v[i] es {{cmp}} mayor',
            fields: [
              {
                key: 'cmp',
                correct: '>',
                options: ['>', '<', '=='],
                hint: 'Buscamos superar al mayor actual.',
                explanation: '> compara si v[i] es mayor.',
              },
            ],
          },
          { category: 'action', indent: 2, code: 'mayor = v[i]', label: 'Actualizar mayor con v[i]', fields: [] },
          { category: 'output', indent: 0, code: 'return mayor', label: 'Devolver mayor', fields: [] },
        ],
      },
    },
  },
  {
    id: 'conditional_grade',
    keywords: ['condicional', 'if', 'else', 'nota', 'notas', 'umbral', 'rango', 'edad', 'aprobado', 'clasificar'],
    title: 'Clasificación por umbral',
    subtitle: 'Condicionales if / else con límites',
    concept: 'Condicionales if / else',
    goalSummary: 'Evalúa un valor numérico y devuelve el código de categoría correspondiente.',
    description:
      'Comprueba si la puntuación alcanza el mínimo de aprobado (50) o de excelencia (85) respetando los límites exactos y devuelve 2, 1 o 0 según corresponda.',
    variants: {
      c: {
        functionSignature: 'int clasificar_nota(int nota) {',
        blocks: [
          {
            category: 'init',
            indent: 0,
            code: 'int nivel = {{ini}};',
            label: 'Inicializar nivel en {{ini}}',
            fields: [
              {
                key: 'ini',
                correct: '0',
                options: ['0', '1', '2'],
                hint: 'Valor por defecto si no supera ningún umbral.',
                explanation: '0 representa el nivel base antes de comprobar.',
              },
            ],
          },
          {
            category: 'condition',
            indent: 0,
            code: 'if (nota {{op1}} 85) {',
            label: 'Si nota es {{op1}} 85',
            fields: [
              {
                key: 'op1',
                correct: '>=',
                options: ['>=', '>', '<='],
                hint: 'Con 85 exactos también debe alcanzar el nivel máximo.',
                explanation: '>= incluye el límite 85.',
              },
            ],
          },
          {
            category: 'action',
            indent: 1,
            code: 'nivel = {{val1}};',
            label: 'Asignar nivel = {{val1}}',
            fields: [
              {
                key: 'val1',
                correct: '2',
                options: ['2', '1', '0'],
                hint: 'Es el nivel más alto (excelencia).',
                explanation: 'El nivel máximo corresponde a 2.',
              },
            ],
          },
          {
            category: 'condition',
            indent: 0,
            code: 'else if (nota {{op2}} 50) {',
            label: 'Si no, si nota es {{op2}} 50',
            fields: [
              {
                key: 'op2',
                correct: '>=',
                options: ['>=', '>', '=='],
                hint: 'Con 50 puntos justos ya está aprobado.',
                explanation: '>= incluye el 50 como aprobado.',
              },
            ],
          },
          { category: 'action', indent: 1, code: 'nivel = 1;', label: 'Asignar nivel = 1', fields: [] },
          { category: 'output', indent: 0, code: 'return nivel;', label: 'Devolver nivel', fields: [] },
        ],
      },
      java: {
        functionSignature: 'public static int clasificarNota(int nota) {',
        blocks: [
          {
            category: 'init',
            indent: 0,
            code: 'int nivel = {{ini}};',
            label: 'Inicializar nivel en {{ini}}',
            fields: [
              {
                key: 'ini',
                correct: '0',
                options: ['0', '1', '2'],
                hint: 'Valor base cuando la nota es menor que 50.',
                explanation: '0 es el nivel inicial por defecto.',
              },
            ],
          },
          {
            category: 'condition',
            indent: 0,
            code: 'if (nota {{op1}} 85) {',
            label: 'Si nota es {{op1}} 85',
            fields: [
              {
                key: 'op1',
                correct: '>=',
                options: ['>=', '>', '<='],
                hint: '¿Un 85 exacto cuenta como excelencia?',
                explanation: '>= incluye el valor 85.',
              },
            ],
          },
          {
            category: 'action',
            indent: 1,
            code: 'nivel = {{val1}};',
            label: 'Asignar nivel = {{val1}}',
            fields: [
              {
                key: 'val1',
                correct: '2',
                options: ['2', '1', '0'],
                hint: 'La categoría más alta devuelve 2.',
                explanation: '2 representa excelencia.',
              },
            ],
          },
          {
            category: 'condition',
            indent: 0,
            code: 'else if (nota {{op2}} 50) {',
            label: 'Si no, si nota es {{op2}} 50',
            fields: [
              {
                key: 'op2',
                correct: '>=',
                options: ['>=', '>', '=='],
                hint: 'El aprobado empieza en 50 inclusive.',
                explanation: '>= 50 cubre desde 50 hasta 84.',
              },
            ],
          },
          { category: 'action', indent: 1, code: 'nivel = 1;', label: 'Asignar nivel = 1', fields: [] },
          { category: 'output', indent: 0, code: 'return nivel;', label: 'Devolver nivel', fields: [] },
        ],
      },
      python: {
        functionSignature: 'def clasificar_nota(nota):',
        blocks: [
          {
            category: 'init',
            indent: 0,
            code: 'nivel = {{ini}}',
            label: 'Inicializar nivel en {{ini}}',
            fields: [
              {
                key: 'ini',
                correct: '0',
                options: ['0', '1', '2'],
                hint: 'Nivel por defecto por debajo de 50.',
                explanation: '0 es el valor base.',
              },
            ],
          },
          {
            category: 'condition',
            indent: 0,
            code: 'if nota {{op1}} 85:',
            label: 'Si nota es {{op1}} 85',
            fields: [
              {
                key: 'op1',
                correct: '>=',
                options: ['>=', '>', '<='],
                hint: '85 inclusive debe entrar aquí.',
                explanation: '>= incluye el 85.',
              },
            ],
          },
          {
            category: 'action',
            indent: 1,
            code: 'nivel = {{val1}}',
            label: 'Asignar nivel = {{val1}}',
            fields: [
              {
                key: 'val1',
                correct: '2',
                options: ['2', '1', '0'],
                hint: 'Categoría máxima.',
                explanation: '2 corresponde a excelencia.',
              },
            ],
          },
          {
            category: 'condition',
            indent: 0,
            code: 'elif nota {{op2}} 50:',
            label: 'Si no, si nota es {{op2}} 50',
            fields: [
              {
                key: 'op2',
                correct: '>=',
                options: ['>=', '>', '=='],
                hint: 'El aprobado incluye el 50.',
                explanation: '>= 50 evalúa el tramo aprobado.',
              },
            ],
          },
          { category: 'action', indent: 1, code: 'nivel = 1', label: 'Asignar nivel = 1', fields: [] },
          { category: 'output', indent: 0, code: 'return nivel', label: 'Devolver nivel', fields: [] },
        ],
      },
    },
  },
  {
    id: 'while_digits',
    keywords: ['while', 'mientras', 'digito', 'digitos', 'cifra', 'cifras', 'funcion', 'iterativo', 'bucle'],
    title: 'Suma con bucle while',
    subtitle: 'Acumulador iterativo hasta llegar a cero',
    concept: 'Bucles while y acumuladores',
    goalSummary: 'Suma todos los dígitos de un entero positivo usando un bucle while.',
    description:
      'Mientras el número sea mayor que 0, extrae su último dígito con el resto entre 10, súmalo al acumulador y reduce el número dividiendo entre 10.',
    variants: {
      c: {
        functionSignature: 'int sumar_digitos(int n) {',
        blocks: [
          {
            category: 'init',
            indent: 0,
            code: 'int suma = {{ini}};',
            label: 'Inicializar suma en {{ini}}',
            fields: [
              {
                key: 'ini',
                correct: '0',
                options: ['0', '1', 'n'],
                hint: '¿Cuánto vale un acumulador antes de empezar a sumar?',
                explanation: 'La suma empieza en 0.',
              },
            ],
          },
          {
            category: 'loop',
            indent: 0,
            code: 'while (n {{cond}} 0) {',
            label: 'Mientras n {{cond}} 0',
            fields: [
              {
                key: 'cond',
                correct: '>',
                options: ['>', '>=', '<'],
                hint: 'Si n llega a 0, el bucle debe terminar.',
                explanation: 'n > 0 procesa mientras queden dígitos.',
              },
            ],
          },
          {
            category: 'action',
            indent: 1,
            code: 'suma {{acc}} n % 10;',
            label: 'Acumular último dígito (suma {{acc}} n % 10)',
            fields: [
              {
                key: 'acc',
                correct: '+=',
                options: ['+=', '=', '-='],
                hint: 'Debes sumar cada dígito al total acumulado.',
                explanation: '+= añade n % 10 sin perder lo anterior.',
              },
            ],
          },
          {
            category: 'action',
            indent: 1,
            code: 'n = n {{div}} 10;',
            label: 'Reducir n (n = n {{div}} 10)',
            fields: [
              {
                key: 'div',
                correct: '/',
                options: ['/', '%', '*'],
                hint: '¿Qué operación elimina la última cifra decimal?',
                explanation: 'La división entera entre 10 descarta el último dígito.',
              },
            ],
          },
          { category: 'output', indent: 0, code: 'return suma;', label: 'Devolver suma', fields: [] },
        ],
      },
      java: {
        functionSignature: 'public static int sumarDigitos(int n) {',
        blocks: [
          {
            category: 'init',
            indent: 0,
            code: 'int suma = {{ini}};',
            label: 'Inicializar suma en {{ini}}',
            fields: [
              {
                key: 'ini',
                correct: '0',
                options: ['0', '1', 'n'],
                hint: 'El acumulador parte de 0.',
                explanation: 'Empieza en 0.',
              },
            ],
          },
          {
            category: 'loop',
            indent: 0,
            code: 'while (n {{cond}} 0) {',
            label: 'Mientras n {{cond}} 0',
            fields: [
              {
                key: 'cond',
                correct: '>',
                options: ['>', '>=', '=='],
                hint: 'Cuando n es 0 ya no quedan dígitos.',
                explanation: 'n > 0 evita un bucle infinito.',
              },
            ],
          },
          {
            category: 'action',
            indent: 1,
            code: 'suma {{acc}} n % 10;',
            label: 'Acumular último dígito (suma {{acc}} n % 10)',
            fields: [
              {
                key: 'acc',
                correct: '+=',
                options: ['+=', '=', '-='],
                hint: 'Queremos ir sumando cada cifra.',
                explanation: '+= acumula el último dígito.',
              },
            ],
          },
          {
            category: 'action',
            indent: 1,
            code: 'n = n {{div}} 10;',
            label: 'Reducir n (n = n {{div}} 10)',
            fields: [
              {
                key: 'div',
                correct: '/',
                options: ['/', '%', '*'],
                hint: 'Dividir entre 10 quita la última cifra.',
                explanation: '/ 10 reduce el número.',
              },
            ],
          },
          { category: 'output', indent: 0, code: 'return suma;', label: 'Devolver suma', fields: [] },
        ],
      },
      python: {
        functionSignature: 'def sumar_digitos(n):',
        blocks: [
          {
            category: 'init',
            indent: 0,
            code: 'suma = {{ini}}',
            label: 'Inicializar suma en {{ini}}',
            fields: [
              {
                key: 'ini',
                correct: '0',
                options: ['0', '1', 'n'],
                hint: 'El acumulador empieza vacío.',
                explanation: 'Empieza en 0.',
              },
            ],
          },
          {
            category: 'loop',
            indent: 0,
            code: 'while n {{cond}} 0:',
            label: 'Mientras n {{cond}} 0',
            fields: [
              {
                key: 'cond',
                correct: '>',
                options: ['>', '>=', '=='],
                hint: 'Si n vale 0 debe detenerse.',
                explanation: 'n > 0 evita bucle infinito.',
              },
            ],
          },
          {
            category: 'action',
            indent: 1,
            code: 'suma {{acc}} n % 10',
            label: 'Acumular último dígito (suma {{acc}} n % 10)',
            fields: [
              {
                key: 'acc',
                correct: '+=',
                options: ['+=', '=', '-='],
                hint: 'Debes acumular en suma.',
                explanation: '+= suma el dígito.',
              },
            ],
          },
          {
            category: 'action',
            indent: 1,
            code: 'n = n {{div}} 10',
            label: 'Reducir n (n = n {{div}} 10)',
            fields: [
              {
                key: 'div',
                correct: '//',
                options: ['//', '%', '*'],
                hint: 'En Python, ¿qué operador hace división entera?',
                explanation: '// realiza división entera.',
              },
            ],
          },
          { category: 'output', indent: 0, code: 'return suma', label: 'Devolver suma', fields: [] },
        ],
      },
    },
  },
];

function scoreTemplate(tpl, corpus) {
  let score = 0;
  for (const kw of tpl.keywords) {
    if (corpus.includes(kw)) score += 1;
  }
  return score;
}

function buildInitialValues(blocks, mode) {
  const initialValues = [];
  blocks.forEach((b, idx) => {
    for (const f of b.fields || []) {
      const wrong = f.options.find((o) => o !== f.correct);
      if (!wrong) continue;
      if (mode === 'learning' || initialValues.length < 2) {
        initialValues.push({ block: idx, key: f.key, value: wrong });
      }
    }
  });
  return initialValues;
}

/**
 * Construye un ejercicio válido en formato JSON de salida estructurada
 * a partir del tema, apuntes y parámetros elegidos por el profesor.
 */
export function buildDemoAiExercise({
  topic = {},
  files = [],
  mode = 'learning',
  difficulty = 'Básico',
  instructions = '',
  avoidTitles = [],
  language = 'c',
  preferTopicTitle = false,
}) {
  const langId = ['c', 'java', 'python'].includes(language) ? language : 'c';
  const notesText = files.map((f) => `${f.filename || ''} ${f.text_content || f.text || ''}`).join('\n');
  const corpus = `${topic.title || ''} ${topic.description || ''} ${instructions || ''} ${notesText}`.toLowerCase();

  const avoidSet = new Set((avoidTitles || []).map((t) => String(t).trim().toLowerCase()));
  const ranked = [...TEMPLATES].sort((a, b) => scoreTemplate(b, corpus) - scoreTemplate(a, corpus));
  const chosen = ranked.find((t) => !avoidSet.has(t.title.toLowerCase())) || ranked[0];
  const variant = chosen.variants[langId] || chosen.variants.c;

  // Construimos título y enunciado contextualizados con lo que escribió el profesor y los apuntes
  const cleanTopicTitle = String(topic.title || '').trim();
  const cleanTopicDesc = String(topic.description || instructions || '').trim();
  let finalTitle = preferTopicTitle && cleanTopicTitle.length >= 3 ? cleanTopicTitle.slice(0, 80) : chosen.title;
  if (avoidSet.has(finalTitle.toLowerCase())) {
    finalTitle = `${finalTitle.slice(0, 68)} (${avoidTitles.length + 1})`;
  }

  const fileNames = files.map((f) => f.filename).filter(Boolean);
  const contextParts = [];
  if (cleanTopicDesc) contextParts.push(cleanTopicDesc);
  if (fileNames.length) contextParts.push(`Basado en: ${fileNames.join(', ')}.`);
  contextParts.push(chosen.description);
  if (mode === 'correction') {
    contextParts.push('El programa inicial contiene errores típicos que debes localizar y corregir.');
  }

  const blocks = variant.blocks;
  const initialOrder = blocks.map((_, i) => i);
  const initialValues = buildInitialValues(blocks, mode);

  return {
    plan: `Ejercicio generado en Modo Demo IA (${difficulty}) para ${langId.toUpperCase()} basado en "${cleanTopicTitle || chosen.title}".`,
    title: finalTitle,
    subtitle: cleanTopicTitle ? `${chosen.subtitle} · ${cleanTopicTitle}`.slice(0, 120) : chosen.subtitle,
    concept: chosen.concept,
    description: contextParts.join(' ').slice(0, 1500),
    goalSummary: chosen.goalSummary,
    functionSignature: variant.functionSignature,
    blocks,
    initialOrder,
    initialValues,
  };
}
