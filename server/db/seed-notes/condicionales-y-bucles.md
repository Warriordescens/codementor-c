# Tema 2 · Condicionales y bucles en C

## 1. Operadores relacionales y lógicos
En C las comparaciones devuelven 1 (verdadero) o 0 (falso).
- `==` igual a, `!=` distinto de, `<`, `<=`, `>`, `>=`.
- `&&` (y), `||` (o), `!` (no).
- Error típico: escribir `=` (asignación) en lugar de `==` (comparación). `if (x = 5)` asigna 5 a x y siempre es verdadero.

## 2. La sentencia if / else
```c
int es_aprobado(int nota) {
    if (nota >= 5) {
        return 1;
    } else {
        return 0;
    }
}
```
- Las llaves agrupan las instrucciones de cada rama.
- `else if` permite encadenar varias condiciones; se evalúan en orden y solo se ejecuta la primera que se cumple.

## 3. Bucle for
Estructura: `for (inicialización; condición; actualización) { ... }`
```c
int suma_hasta(int n) {
    int suma = 0;
    for (int i = 1; i <= n; i++) {
        suma += i;
    }
    return suma;
}
```
- Error off-by-one: usar `i < n` cuando hay que incluir n (o al revés).
- Un acumulador debe inicializarse antes del bucle (normalmente a 0 para sumas y a 1 para productos).

## 4. Bucle while
Se repite mientras la condición sea verdadera. Hay que actualizar la variable de control dentro del bucle o se produce un bucle infinito.
```c
int cuenta_digitos(int n) {
    int digitos = 0;
    while (n > 0) {
        n = n / 10;
        digitos++;
    }
    return digitos;
}
```

## 5. Contadores y acumuladores
- Contador: `contador++` cada vez que se cumple una condición (p. ej. contar números pares con `if (i % 2 == 0)`).
- Acumulador: `total += valor` para ir sumando.
- El operador `%` devuelve el resto de la división entera: `7 % 2` vale 1.
