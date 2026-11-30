---
sessionId: session-261129-094354-1kq8
---

# Requirements

### Objetivo
Evitar falsos positivos en el estado de los alumnos y distinguir entre falta de actividad registrada, evidencia insuficiente y bloqueo confirmado. La valoración debe basarse en acciones y progreso observables, no en un único intento o en la última fila de un reto.

### Alcance
- Recalibrar el clasificador usando señales actuales: envíos, errores repetidos, rapidez, consulta del código C, chat, aprobaciones y cambios de bloques que consten en envíos.
- Unificar la interpretación en el panel en vivo, el listado general del profesor y el asesor de clase.
- Mostrar un estado neutral cuando aún no haya evidencia suficiente y explicar brevemente qué señales justifican un bloqueo confirmado.
- No incorporar clasificación generativa ni llamadas a varios proveedores de IA en tiempo de ejecución; el estado debe ser reproducible y explicable.

### Criterios de aceptación
- Cero registros se muestra como «Sin actividad registrada»; una o pocas señales, como «Evidencia insuficiente»; ninguno de esos casos cuenta como alumno atascado o a voleo.
- Un error repetido aislado o pocos intentos fallidos no bastan para diagnosticar un atasco.
- El estado de alumno considera el conjunto pertinente de retos asignados y el progreso, no solo el reto más reciente.
- Las métricas y recomendaciones de apoyo del asesor excluyen los estados sin evidencia suficiente.
- Los mismos datos producen el mismo estado en ambas pantallas docentes.

# Technical Design

### Implementación actual
- `server/services/analytics.js` implementa `classifyBehavior()` con umbrales fijos: dos errores repetidos pueden marcar `stuck` y cinco envíos fallidos pueden hacerlo aunque no se valore la evolución; también mantiene `reasoning` como estado por defecto.
- `recordSubmissionAnalytics()`, `recordCodeToggle()` y `recordChatActivity()` persisten señales en `analytics`. `client/src/pages/student/ActivityWorkspace.jsx` registra `changedBlocksCount` al enviar, no las ediciones mientras ocurren.
- `server/routes/dashboard.js` escoge la primera fila no aprobada (o la primera fila disponible) para representar a cada alumno y usa `reasoning` si no hay fila. `server/routes/teacher.js` toma el último `behavior_status` y devuelve `null` cuando no encuentra analítica.
- `server/services/classAdvisor.js` construye grupos y métricas directamente desde esos estados. `StudentList.jsx`, `StudentsPage.jsx` y `client/src/utils/formatters.js` presentan las etiquetas docentes.

### Comparación de enfoques
- **Umbrales actuales:** simples, pero reaccionan demasiado pronto a errores repetidos y a la actividad de un único reto.
- **Clasificación por IA generativa:** permitiría interpretar contexto textual, pero sería menos determinista, más difícil de auditar y podría añadir latencia/coste sin resolver la falta de eventos.
- **Reglas explícitas con evidencia mínima (recomendado):** conservar el clasificador determinista, exigir señales corroboradas para `stuck`/`guessing` y reservar estados neutrales para muestras pequeñas. Se puede explicar cada decisión al profesor.

### Decisiones y cambios propuestos
- En `server/services/analytics.js`, separar «sin actividad registrada» y «evidencia insuficiente» de `reasoning`, `stuck` y `guessing`; exigir varias señales consistentes antes de diagnosticar bloqueo, y usar progreso, aprobaciones, errores y acciones de ayuda como evidencia favorable o contradictoria.
- Corregir la condición de ráfaga rápida: actualmente el segundo `if (rapidBurstCount >= 2)` hace que la comprobación previa de uso de ayuda no evite el estado `guessing`.
- Centralizar la agregación por alumno dentro del servicio de analítica o un helper próximo, y reutilizarla desde `server/routes/dashboard.js` y `server/routes/teacher.js`. Los resultados deben ser coherentes con los retos asignados y exponer evidencia explicativa mínima (por ejemplo, error persistente o envíos rápidos sin ayuda).
- Actualizar el consumo de esos estados en `server/services/classAdvisor.js`; los casos sin datos o con muestra pequeña no deben entrar en `needsSupport` ni en los contadores de bloqueos.
- Adaptar `client/src/utils/formatters.js`, `client/src/components/dashboard/StudentList.jsx` y `client/src/pages/teacher/StudentsPage.jsx` para presentar los nuevos estados neutrales y, cuando corresponda, el motivo resumido.

### Flujo relevante
```mermaid
graph LR
  A[Envios y acciones registradas] --> B[Clasificador explicable]
  B --> C[Agregacion por alumno]
  C --> D[API dashboard]
  C --> E[API estudiantes]
  C --> F[Asesor de clase]
  D --> G[StudentList]
  E --> H[StudentsPage]
```

### Riesgos y límites
- El sistema no registra ediciones de bloques no enviadas; en esos casos el estado debe comunicar falta de evidencia, no inferir que el alumno no trabajó. Añadir seguimiento de ediciones en vivo queda fuera de esta propuesta.
- Los umbrales deben quedar cubiertos con casos de prueba para evitar trasladar falsos positivos entre retos o estados.

# Testing

### Validación
- Ampliar `server/test/analytics.test.js` para ausencia de señales, muestra pequeña, errores repetidos, progreso/aprobación, uso de ayuda y ráfagas rápidas con y sin ayuda.
- Añadir o extender pruebas de API en `server/test/teacher.test.js` y `server/test/api.test.js` para comprobar que `/api/teacher/students` y `/api/dashboard/overview` devuelven categorías coherentes ante cero, poca y suficiente actividad.
- Extender `server/test/class-advisor.test.js` para verificar que estados neutrales no generan grupos de intervención ni métricas de atasco.
- Ejecutar la suite de pruebas del servidor y las pruebas/build del cliente; comprobar que `StudentList` y `StudentsPage` renderizan los estados neutrales sin contarlos como razonamiento, atasco o respuestas al azar.

# Delivery Steps

###   Step 1: Recalibrar el clasificador pedagógico
El clasificador deja de inferir bloqueo a partir de muestras pequeñas y distingue la falta de evidencia de los estados conductuales.

- Modificar `server/services/analytics.js` para separar ausencia de actividad registrada y evidencia insuficiente de `reasoning`, `stuck` y `guessing`.
- Endurecer `stuck` para requerir errores persistentes o varios intentos fallidos corroborados, considerando señales de progreso, aprobación, consulta de código y chat.
- Corregir la rama de ráfagas rápidas para que la ayuda consultada afecte realmente a la clasificación.
- Ampliar `server/test/analytics.test.js` con escenarios de baja evidencia, errores repetidos, progreso y ayuda.

###   Step 2: Unificar estado por alumno en las vistas docentes
Ambos endpoints y el asesor de aula aplican la misma valoración agregada de la actividad relevante del alumno.

- Centralizar en `server/services/analytics.js` (o helper próximo) la agregación por alumno sobre sus retos asignados, sin depender únicamente de la última fila.
- Adaptar `server/routes/dashboard.js` y `server/routes/teacher.js` para devolver estados y evidencia resumida consistentes; no asignar `reasoning` si faltan registros.
- Actualizar `server/services/classAdvisor.js` para excluir los casos neutrales de los grupos de apoyo y contadores de bloqueo.
- Añadir casos de API y asesoría en `server/test/teacher.test.js`, `server/test/api.test.js` y `server/test/class-advisor.test.js`.

###   Step 3: Mostrar estados neutrales y motivos en la interfaz docente
El profesor puede diferenciar falta de actividad registrada, datos insuficientes y bloqueo con señales que explican el estado.

- Adaptar `client/src/utils/formatters.js` para las nuevas etiquetas y metadatos de estado.
- Actualizar `client/src/components/dashboard/StudentList.jsx` y `client/src/pages/teacher/StudentsPage.jsx` para representar esos estados sin contarlos en los filtros existentes de conducta.
- Mostrar el motivo resumido cuando exista evidencia suficiente para un estado de riesgo.
- Verificar las pruebas del cliente y ejecutar el build para confirmar que ambos recorridos docentes siguen funcionando.