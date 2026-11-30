# CodeMentor C

> **Aula virtual para aprender lógica en C: ejercicios con bloques visuales sincronizados con código C real, tutor de IA socrática, tareas, notas y mensajes entre alumnos y profesores.**

CodeMentor C enseña los fundamentos críticos de **C** (asignación frente a comparación, bucles *off-by-one*, variables sin inicializar, desbordamiento de arrays y punteros `*` / `&`) con edición visual por bloques, traducción en vivo a código C, un tutor de IA que **nunca regala la solución** y un aula organizada como Classroom o Moodle.

> ### 🔑 Acceso rápido
>
> **Crear cuenta (Create account)** — contraseña extra que pide el registro según el tipo de cuenta:
>
> | Tipo de cuenta | Contraseña de acceso |
> | :--- | :--- |
> | Profesor | `geiscode123` |
> | Administrador | `geishack123` |
> | Alumno | no necesita |
>
> **Entrar con las cuentas de demo (Log in)** — contraseña `demo1234` para `admin`, `profe`, `alumno1` y `alumno2`.
>
> Más detalle en [Usuarios y contraseñas](#usuarios-y-contraseñas).

---

## Qué incluye

### Cuentas y acceso
- **Página de inicio** con una breve descripción y los botones **Log in** y **Create account**.
- **Registro en dos pasos**: primero se elige el tipo de cuenta (alumno, profesor o administrador) y después usuario, nombre, clase y contraseña.
  - **Profesor** necesita la contraseña de acceso `geiscode123`.
  - **Administrador** necesita la contraseña de acceso `geishack123`.
  - **Alumno** no necesita contraseña extra.
  - Se pueden cambiar con `TEACHER_SIGNUP_CODE` y `ADMIN_SIGNUP_CODE` en `.env`.
- **Inicio de sesión** con usuario y contraseña. Las contraseñas se guardan cifradas (scrypt) y las sesiones usan un token firmado (HMAC-SHA256) válido durante 7 días.

### Alumno (`#/alumno`)
- **Actividades**, divididas en tres modos y en *por hacer* y *hechas*:
  - **Modo aprendizaje**: problemas en C, Java o Python que el alumno **construye desde cero**: el plano empieza con Inicio y Fin y una **paleta de bloques** (Declaración, Condición, Bucle, Acción, Salida, con contador de los que quedan) saca al plano cada bloque del ejercicio; con ✕ se devuelve a la paleta.
  - **Modo corrección**: programas en bloques con errores conceptuales que hay que depurar con el **Inspector de Memoria RAM/Stack** y el **código real sincronizado** (aquí no hay paleta: todos los bloques ya están en el plano).
  - **Modo juego**: minijuegos lógicos con diagramas de flujo (SproutFlow) para practicar condicionales, bucles y variables, con **clasificación por clase** (dinero y prestigio). La partida se guarda en el navegador y el resumen del ranking en la tabla `game_scores` (migración `009_game_scores.sql`).
- **Diagrama de flujo interactivo** con el estilo del editor de SproutFlow: papel cuadriculado, nodos pastel con puertos de entrada/salida (SÍ/NO, HAZ/FIN), cables curvos que se pueden recolocar arrastrándolos, zoom, mover el plano con clic derecho y selección de un bloque para **preguntar al mentor sobre él** en el chat.
- **Mapa de conceptos (memoria entre sesiones)**: muestra los conceptos dominados y en progreso del alumno, y el tutor IA socrático los recuerda al guiarle en nuevos retos.
- **Notas**, **Compañeros** y **Mensajes** en tiempo real con el profesor.

### Profesor (`#/profesor`)
- **Aula en vivo**: semáforo cognitivo (🟢 razonando, 🟡 atascado, 🔴 a voleo), radar de errores de clase, pistas doradas por WebSocket y modo pedagógico adaptable (Socrático, Analogías, Memoria C).
- **Copiloto "Plan para la clase de mañana"**: analiza los errores reales del grupo (`X-Classroom-Id`), genera un diagnóstico con % de afectados, un guión de repaso de 10 minutos, agrupación de alumnos (refuerzo vs. reto extra) y crea en **1 clic** un borrador de micro-refuerzo.
- **Temas, Tareas y Notas**: generación de ejercicios con IA desde apuntes (PDF/DOCX/TXT) o banco local, publicación por clase/alumnos y ajuste manual de notas.

### Multi-clase, Perfiles e Idiomas
- **Multi-clase**: aulas independientes (`1º DAW`, `1º DAM`) con códigos de unión (`DAW2026`, `DAM2026`) y selector de clase activa.
- **Perfiles personalizados**: foto de perfil, banner, bio e intereses.
- **4 idiomas de interfaz**: Castellano, Català, English y Srpski.

### Administrador (`#/admin`)
- **Cuentas**: crear cuentas de alumnos, profesores y administradores. Modificar o borrar alumnos y profesores (nombre, rol, clase y contraseña) y la propia cuenta. **Las cuentas de otros administradores no se pueden modificar.**
- **Mantenimiento**: estado del servidor, de la base de datos y de la IA, volumen de datos, gestión de clases, limpieza (chats con la IA, mensajes, entregas) y reinicio de la demo.
- Acceso a la **vista de profesor**.

---

## Inicio rápido

### Requisitos
- **Node.js** 22.5+ y **npm**
- **PostgreSQL** en [Supabase](https://supabase.com/) (el plan gratuito es suficiente)

```bash
# 1. Crear el archivo de entorno (solo la primera vez)
cp .env.example .env
#    → Edita .env y pega tu DATABASE_URL de Supabase

# 2. Instalar dependencias de la raíz, del servidor y del cliente
npm run install:all

# 3. Arrancar API (puerto 3001) y frontend (puerto 5173)
npm run dev
```

Abre **[http://localhost:5173](http://localhost:5173)**. Al arrancar, el servidor aplica las migraciones y carga los datos de demo automáticamente.

### Para el equipo: abrir el proyecto en tu ordenador

El archivo `.env` **no está en git** (contiene la contraseña de Supabase), así que `git pull` no basta.

```bash
# Primera vez
git clone https://github.com/Warriordescens/codementor-c.git
cd codementor-c
# (si ya lo tienes clonado: git pull)

npm run install:all
cp .env.example .env
```

1. Pide la `DATABASE_URL` de Supabase **por mensaje privado** y pégala en la línea `DATABASE_URL=` del `.env`. Nunca la subas al repo ni la compartas en canales públicos.
2. Comprueba la conexión con `npm run check:env` (debe salir `Supabase … [ACCESIBLE]`).
3. Arranca con `npm run dev` y abre http://localhost:5173.

No hace falta Docker para usar la app.

> **La base de datos de Supabase es compartida.** Lo que haga uno (entregas, chats, cuentas) lo ven todos, y "Reiniciar datos de demo" (Admin → Mantenimiento) reinicia los datos de todo el equipo.

### Usuarios y contraseñas

#### Cuentas con acceso

| Rol | Usuario | Contraseña | Nombre | Clase | Qué ve |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Administrador | `admin` | `demo1234` | Admin Sistema | — | Cuentas, mantenimiento y vista de profesor |
| Profesor | `profe` | `demo1234` | Prof. Elena Vance | 1º DAW | Aula en vivo, alumnos, temas, tareas, notas y mensajes |
| Alumno | `alumno1` | `demo1234` | Alex Rivera | 1º DAW | Actividades, práctica con IA, notas, compañeros y mensajes |
| Alumno | `alumno2` | `demo1234` | Sofía Martín | 1º DAW | Igual; útil para probar en una segunda ventana |

#### Alumnos simulados (sin acceso)

No tienen contraseña, así que no se puede entrar con ellos. Solo sirven para que el aula del profesor tenga actividad:

| Usuario | Nombre | Clase |
| :--- | :--- | :--- |
| `sim_maria` | María López | 1º DAW |
| `sim_carlos` | Carlos Méndez | 1º DAW |
| `sim_lucia` | Lucía Gómez | 1º DAW |
| `sim_pedro` | Pedro Navarro | 1º DAW |
| `sim_ana` | Ana Torres | 1º DAW |
| `sim_jorge` | Jorge Ruiz | 1º DAW |

#### Contraseñas de acceso para crear cuentas (Create account)

| Tipo de cuenta | Contraseña extra | Variable para cambiarla |
| :--- | :--- | :--- |
| Administrador | `geishack123` | `ADMIN_SIGNUP_CODE` |
| Profesor | `geiscode123` | `TEACHER_SIGNUP_CODE` |
| Alumno | No necesita | — |

Las cuentas que se crean desde *Create account* o desde Admin → Cuentas usan la contraseña que elija quien las crea. Se guardan cifradas, así que no se pueden consultar: si alguien la olvida, un admin puede ponerle una nueva en Admin → Cuentas.

> "Reiniciar datos de demo" (Admin → Mantenimiento) borra las cuentas creadas y deja solo las de esta tabla.

> **Demo en directo**: abre una ventana normal con **profe** y otra de incógnito con **alumno1**. Publica una tarea desde *Tareas* y verás cómo aparece al momento en las actividades del alumno. Los mensajes y el semáforo también se actualizan en vivo.

> **Antes de desplegar en público**, cambia las contraseñas de las cuentas de demo (Admin → Cuentas) y define `SESSION_SECRET`, `ADMIN_SIGNUP_CODE` y `TEACHER_SIGNUP_CODE` en el entorno.

---

## Variables de entorno

| Variable | Obligatoria | Descripción |
| :--- | :--- | :--- |
| `DATABASE_URL` | Sí | URI de PostgreSQL (Supabase → **Connect** → *Session pooler*) |
| `SESSION_SECRET` | En producción | Secreto para firmar las sesiones |
| `ADMIN_SIGNUP_CODE` / `TEACHER_SIGNUP_CODE` | No | Contraseñas extra del registro (por defecto `geishack123` / `geiscode123`) |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | No | Activan el tutor y el generador de ejercicios con OpenAI |
| `PORT` / `CLIENT_URL` | No | Puerto de la API y origen permitido para CORS |

### OpenAI (opcional)

Sin `OPENAI_API_KEY`, el tutor funciona en **Modo Demo IA** (reglas pedagógicas según el error detectado) y el generador usa el **banco local** de ejercicios. Con la clave, el tutor responde con OpenAI sin dar la solución y el generador inventa contextos nuevos. Todos los ejercicios generados se comprueban automáticamente: el estado inicial falla y la solución aprueba.

---

## Scripts

| Comando | Descripción |
| :--- | :--- |
| `npm run install:all` | Instala dependencias en raíz, `server/` y `client/` |
| `npm run dev` | Lanza backend y frontend a la vez |
| `npm run build` | Compila el frontend de producción en `client/dist/` |
| `npm run lint` | ESLint sobre `server/`, `client/src/` y `scripts/` |
| `npm test` | Todos los tests: backend (`test:server`) y cliente (`test:client`), con `node --test` |
| `npm run check:env` | Comprueba Node, `.env`, conexión a la base de datos y OpenAI sin mostrar secretos |

### Pruebas automatizadas

> Los tests del backend **borran y vuelven a crear sus datos**, así que **nunca** deben apuntar a la base de Supabase compartida. Se conectan a `TEST_DATABASE_URL` (por defecto `postgresql://codementor:codementor_hack_2026@localhost:5433/codementor_c_test`): define esa variable con un PostgreSQL de pruebas desechable. En GitHub Actions la CI levanta su propio PostgreSQL y los ejecuta en cada push.

- `auth.test.js`: contraseñas, tokens, registro con códigos de rol y login.
- `classroom.test.js`: actividades visibles por alumno, notas, compañeros y mensajes.
- `teacher.test.js`: generación, edición y publicación de tareas por público y notas.
- `admin.test.js`: reglas de cuentas, clases, limpieza y reinicio.
- `ai.test.js`: generador de ejercicios con IA (temas, apuntes, práctica del alumno) con respuestas simuladas.
- `profile-classrooms.test.js`: perfiles, avatares y varias clases por usuario.
- `security-isolation.test.js`: ranking del juego, acceso de alumnos solo a retos asignados (IDOR), aislamiento de ejercicios entre profesores, reinicio de la demo y plan de clase.
- `websocket.test.js` (sin BD): CORS del WebSocket alineado con la API.
- `client/test/flowchartModel.test.js`: modelo del diagrama de flujo (decisiones, bucles, ramas y programas a medio construir).
- `client/test/i18n.test.js`: comprueba que todos los textos de la interfaz están traducidos en català, English y Srpski.
- `evaluator.test.js`, `analytics.test.js`, `api.test.js`, `p0-p2.test.js`, `ai-coach.test.js`: evaluador de C, semáforo, RBAC y tutor.

### Despliegue

- **Healthchecks**: `/api/health/live` y `/api/health/ready` (comprueba PostgreSQL).
- **Producción**: `npm run build` y luego `NODE_ENV=production npm --prefix server start`. La API sirve también el frontend compilado (`client/dist`). En producción exige `DATABASE_URL` y `SESSION_SECRET`, y los errores internos (5xx) no se muestran al usuario.
- **Límites de uso**: chat con la IA, envíos, login/registro, generación con IA (temas, práctica, editor del profesor y plan de clase) y puntuaciones del juego tienen límite por minuto (`RATE_LIMIT_CHAT_MAX`, `RATE_LIMIT_SUBMISSIONS_MAX`, `RATE_LIMIT_AUTH_MAX`, `RATE_LIMIT_AI_GENERATION_MAX`, `RATE_LIMIT_GAME_SCORE_MAX`).
- **Aislamiento**: un alumno solo puede abrir, enviar o chatear sobre retos que le han asignado; cada profesor ve el catálogo y sus propios ejercicios; los eventos en tiempo real solo llegan a la clase a la que pertenecen.
- **CI** (`.github/workflows/ci.yml`): lint, tests con PostgreSQL 16 y build en cada push o pull request a `main`.

> Guía de presentación de 3 minutos en [`PITCH_DEMO_GUIDE.md`](PITCH_DEMO_GUIDE.md).

---

## Arquitectura

```text
codementor-c/
├── .env.example            # Plantilla de variables de entorno
├── scripts/check-env.js    # Diagnóstico de entorno
├── server/                 # Express + Socket.IO + PostgreSQL (pg) + OpenAI
│   ├── db/                 # Migraciones (db/migrations), seed y pool PostgreSQL
│   ├── middleware/         # Sesiones (token firmado) y validación con zod
│   ├── routes/             # auth, classroom, messages, teacher, admin, challenges, submissions, chat, dashboard
│   ├── repositories/       # Consultas (aula, retos, entregas, usuarios)
│   ├── services/           # accounts, exerciseGenerator, evaluator, analytics, ai-coach, simulated
│   └── test/               # node --test
└── client/                 # React 19 + Vite 6 + Tailwind 4
    └── src/
        ├── pages/          # Landing, Login, Register, student/, teacher/, admin/, shared/
        ├── components/     # Diagrama de flujo (blocks/), visor de código, memoria, chat, dashboard, UI
        ├── context/        # Auth, Classroom, Preferences y Socket (tiempo real)
        ├── i18n/           # Traducciones: castellano (claves), català, English y Srpski
        └── hooks/          # useHashRoute (rutas #/...) y useUnreadMessages
```

### Retos del catálogo (modo corrección)

1. **El Guardia del Acceso**: asignación (`=`) frente a comparación (`==`) dentro de un `if`.
2. **La Suma Incompleta**: errores *off-by-one* (`<` frente a `<=`) e inicialización de acumuladores.
3. **El Valor Fantasma**: variables sin inicializar y lectura fuera de los límites de un array.
4. **El Intercambio Fallido**: punteros (`*` y `&`) y paso por valor frente a paso por referencia.

---

## Proceso de Desarrollo Agéntico (Human-in-the-Loop)

CodeMentor C se construyó combinando **agentes de ingeniería en paralelo** (Gemini y Claude Code, trabajando desde IntelliJ IDEA Ultimate) con **revisión y dirección humana continua**. El detalle completo, con el reparto entre agentes, las reglas que les pusimos, un registro de decisiones con casos reales y las pruebas de verificación, está en **[docs/agentic-process.md](docs/agentic-process.md)**.

- **Orquestación por dominio:** Se dividió el trabajo entre backend/IA (`classAdvisor.js`, `ai-coach.js`, `analytics.js`), frontend interactivo (`FlowchartCanvas`, `TomorrowPlanModal`, `TeacherDashboard`), i18n (`es/ca/en/sr`) y QA/testing.
- **Revisión humana de decisiones clave:**
  - **Seguridad y aislamiento:** Se añadió scoping estricto por `X-Classroom-Id` en rutas de profesor y una guardia (`assertSafeTestDatabaseUrl`) para impedir que los tests borren la base de datos compartida de Supabase.
  - **Resiliencia en demo:** Cada capacidad de IA (tutor socrático, generador desde apuntes y copiloto *"Plan para la clase de mañana"*) dispone de un motor determinista local cuando no hay `OPENAI_API_KEY`.
  - **Bugs reales cazados en verificación:** Corrección de renderizado de objetos en `ErrorRadar.jsx` bajo React 19, ajuste responsive de `Navbar.jsx` a 800 px para demos en pantalla partida, y limpieza de lint a 0 errores y 0 warnings.
