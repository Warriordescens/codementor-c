# CodeMentor C

> **Aprende lógica en C sin miedo a la sintaxis — Bloques visuales sincronizados con código C real, tutor de IA socrática y panel de aula en tiempo real.**

CodeMentor C es una plataforma educativa diseñada para enseñar los fundamentos críticos de programación en **C** (asignación frente a comparación, bucles *off-by-one*, variables sin inicializar, desbordamiento de arrays y punteros `*` / `&`) combinando edición visual por bloques, correspondencia bidireccional con código C real, tutoría con IA socrática que **nunca regala la solución**, y un panel de aula en tiempo real para el profesorado.

---

## Características principales

- **Editor de bloques visuales arrastrables (`@dnd-kit`)**: los estudiantes manipulan lógica en C mediante bloques claros codificados por categoría (`init`, `condition`, `loop`, `action`, `output`) y selectores guiados, sin bloquearse por puntos y comas ni errores tipográficos.
- **Visor de código C sincronizado bidireccionalmente**: al activar **"Mostrar código C"**, cada bloque se traduce en tiempo real a código C con resaltado de sintaxis (`highlight.js`). Pasar el cursor por un bloque ilumina su línea exacta en C y viceversa.
- **Evaluación bajo demanda con casos normales y límite**: el alumno decide cuándo pulsar **"Enviar solución"**, recibiendo diagnóstico conceptual y resultados por caso de prueba sin desvelar la respuesta.
- **Tutor de IA Socrática adaptable**: responde en función de los bloques actuales del alumno y del **modo pedagógico** activo en el aula o asignado individualmente:
  - **Analogías visuales** (`analogies`)
  - **Socrático paso a paso** (`socratic`)
  - **Enfoque memoria C** (`c_memory`)
- **Panel de aula en tiempo real (WebSockets / Socket.IO)**:
  - Semáforo conductual automático por estudiante:
    - 🟢 **Razonando**: avance reflexivo, consulta el código C o el tutor, o resuelve sin ráfagas impulsivas.
    - 🟡 **Atascado**: repite el mismo error conceptual varias veces y necesita orientación.
    - 🔴 **A voleo**: envíos rápidos consecutivos (< 10 s) sin inspeccionar el código ni consultar ayuda.
  - **Radar de errores del aula**: ranking en directo de los fallos conceptuales más frecuentes.
  - **Pistas directas del profesor**: el docente puede enviar una pista instantánea al chat de un alumno concreto (resaltada en dorado) o cambiarle el modo pedagógico al vuelo.
- **Control de acceso por roles (RBAC) con Auth0 + Modo Demo automático**: funciona con **cero configuración** en Modo Demo y soporta autenticación real con **Auth0 Universal Login + JWT** rellenando `.env`.
- **Visualizador interactivo de memoria (Stack & Pointers)**: muestra en tiempo real direcciones de memoria, valores de variables y flechas de punteros (`*` / `&`) para comprender visualmente cómo opera C en memoria.
- **Constructor de retos sin código (No-Code Challenge Builder)**: permite a profesores y administradores crear y gestionar retos personalizados con bloques, opciones guiadas y casos de prueba sin editar código fuente.

---

## Inicio rápido en Modo Demo (0 configuración)

No necesitas cuenta de Auth0 ni clave de OpenAI para ejecutar y demostrar la plataforma completa. Si no existe `.env` (o las claves están vacías), CodeMentor C arranca automáticamente en **Modo Demo** con 6 alumnos simulados pre-cargados en el panel de profesor para que el aula se vea viva desde el primer segundo.

### Requisitos previos

- **Node.js** 22.5+ (recomendado Node 22/24/26) y **npm**
- **Base de datos PostgreSQL** en [Supabase](https://supabase.com/) (plan gratuito suficiente). Copia la URI de conexión (Session Pooler) y pégala en `DATABASE_URL` del archivo `.env`.

### Instalación y arranque

```bash
# 1. Crear el archivo de entorno (solo la primera vez)
cp .env.example .env
#    → Edita .env y pega tu DATABASE_URL de Supabase

# 2. Instalar dependencias de la raíz, del servidor y del cliente
npm run install:all

# 3. Arrancar API (puerto 3001) y Frontend (puerto 5173) en paralelo
npm run dev
```

Abre **[http://localhost:5173](http://localhost:5173)** en tu navegador.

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

Requisitos: **Node.js 22.5+** (`node -v`). No hace falta Docker para usar la app.

> **La base de datos de Supabase es compartida.** Lo que haga uno (entregas, chats, usuarios) lo ven todos, y "Reiniciar datos de demo" en la consola de admin reinicia los datos de todo el equipo.

### Usuarios disponibles (Modo Demo y referencia para Auth0)

En la pantalla de inicio en Modo Demo podrás entrar con un solo clic usando cualquiera de estos 4 perfiles:

| Rol | Usuario | Email | Contraseña (referencia Auth0) | Vista principal |
| :--- | :--- | :--- | :--- | :--- |
| **Administrador** (`admin`) | `admin` | `admin@codementor.local` | `Admin2024!` | Panel de Administración (+ acceso a Profesor y Alumno) |
| **Profesor** (`teacher`) | `profe` | `profe@codementor.local` | `Profe2024!` | Panel de Aula en Tiempo Real |
| **Alumno 1** (`student`) | `alumno1` | `alumno1@codementor.local` | `Alumno2024!` | Entorno de Retos en C + Tutor IA |
| **Alumno 2** (`student`) | `alumno2` | `alumno2@codementor.local` | `Alumno2024!` | Entorno de Retos en C + Tutor IA |

> **Consejo para demo en directo**: abre dos ventanas (por ejemplo, una normal y una en incógnito), inicia sesión como **Profesor** en una y como **Alumno 1** en la otra. Verás en vivo cómo cambian el semáforo (🟢/🟡/🔴), el radar de errores, las pistas del profesor y el modo pedagógico mediante Socket.IO. Si necesitas dejar la demo limpia de nuevo, entra como **Admin** y pulsa **"Reiniciar datos de demo"**.

---

## Guía paso a paso: Configurar Auth0 real

Si deseas activar la autenticación real con **Auth0 Universal Login** y validación de tokens JWT (RS256) en el backend, sigue estos 6 pasos:

### 1. Crear la aplicación SPA (Frontend)

1. Entra en tu [Auth0 Dashboard](https://manage.auth0.com/) → **Applications** → **Applications** → **Create Application**.
2. Ponle nombre (ej. `CodeMentor C Web`) y selecciona **Single Page Web Applications**.
3. En la pestaña **Settings**, configura exactamente estos campos:
   - **Allowed Callback URLs**: `http://localhost:5173`
   - **Allowed Logout URLs**: `http://localhost:5173`
   - **Allowed Web Origins**: `http://localhost:5173`
4. Pulsa **Save Changes** y anota el **Domain** y el **Client ID**.

### 2. Crear la API (Backend)

1. Ve a **Applications** → **APIs** → **Create API**.
2. Rellena:
   - **Name**: `CodeMentor C API`
   - **Identifier (Audience)**: `https://api.codementor.local`
   - **Signing Algorithm**: `RS256`
3. Pulsa **Create**.

### 3. Crear los roles RBAC

Ve a **User Management** → **Roles** → **Create Role** y crea estos 3 roles exactos (en minúsculas):

- `admin`
- `teacher`
- `student`

### 4. Crear los 4 usuarios y asignar sus roles

Ve a **User Management** → **Users** → **Create User** (conexión `Username-Password-Authentication`), crea los 4 usuarios de la tabla anterior y, dentro de cada usuario, abre su pestaña **Roles** → **Assign Roles**:

| Email | Contraseña | Rol asignado en Auth0 |
| :--- | :--- | :--- |
| `admin@codementor.local` | `Admin2024!` | `admin` |
| `profe@codementor.local` | `Profe2024!` | `teacher` |
| `alumno1@codementor.local` | `Alumno2024!` | `student` |
| `alumno2@codementor.local` | `Alumno2024!` | `student` |

### 5. Crear la Post-Login Action para inyectar el rol en los tokens

Para que tanto el frontend (ID Token) como el backend (Access Token) reciban el rol en el claim `https://codementor.local/role`:

1. Ve a **Actions** → **Triggers** → **post-login**.
2. Haz clic en el botón **`+`** (esquina superior derecha) → **Create Custom Action**.
3. Nombre: `Inject CodeMentor Role` · Trigger: `Login / Post Login` · Runtime: `Node 22` (o el recomendado).
4. Reemplaza el editor con este código exacto:

```javascript
/**
 * Auth0 Post-Login Action: Inyectar rol de CodeMentor C en ID Token y Access Token
 * Claim: https://codementor.local/role
 */
exports.onExecutePostLogin = async (event, api) => {
  const namespace = 'https://codementor.local/role';

  // Prioridad: 1) Auth0 RBAC Roles, 2) app_metadata.role, 3) 'student' por defecto
  const assignedRoles = event.authorization?.roles || [];
  let role = 'student';

  if (assignedRoles.includes('admin')) {
    role = 'admin';
  } else if (assignedRoles.includes('teacher')) {
    role = 'teacher';
  } else if (assignedRoles.includes('student')) {
    role = 'student';
  } else if (event.user.app_metadata?.role) {
    role = event.user.app_metadata.role;
  }

  // Inyectar el rol tanto en el ID Token (cliente) como en el Access Token (API)
  api.idToken.setCustomClaim(namespace, role);
  api.accessToken.setCustomClaim(namespace, role);

  // Inyectar email y nombre en el Access Token para vincular cuentas pre-cargadas en el backend
  if (event.user.email) api.accessToken.setCustomClaim('https://codementor.local/email', event.user.email);
  if (event.user.name) api.accessToken.setCustomClaim('https://codementor.local/name', event.user.name);
};
```

5. Pulsa **Deploy** (también tienes este código listo para copiar en [`scripts/auth0-post-login-action.js`](scripts/auth0-post-login-action.js)).
6. Vuelve a **Actions** → **Triggers** → **post-login**, arrastra `Inject CodeMentor Role` desde el panel derecho al centro del flujo (`Start` → `Inject CodeMentor Role` → `Complete`) y pulsa **Apply**.

### 6. Configurar `.env` en la raíz del proyecto

Copia `.env.example` a `.env` en la raíz del repositorio y completa tus valores de Auth0:

```bash
cp .env.example .env
```

```env
PORT=3001
CLIENT_URL=http://localhost:5173

AUTH0_DOMAIN=tu-tenant.eu.auth0.com
AUTH0_AUDIENCE=https://api.codementor.local
AUTH0_ROLE_CLAIM=https://codementor.local/role

VITE_AUTH0_DOMAIN=tu-tenant.eu.auth0.com
VITE_AUTH0_CLIENT_ID=tu_client_id_spa
VITE_AUTH0_AUDIENCE=https://api.codementor.local
VITE_AUTH0_ROLE_CLAIM=https://codementor.local/role
```

Tanto el servidor (`dotenv`) como Vite (`envDir: '..'`) leen automáticamente este único archivo `.env` de la raíz. Reinicia `npm run dev` y el botón **"Iniciar sesión con Auth0"** aparecerá activo.

---

## Configuración de OpenAI (Tutor IA Socrática)

Por defecto, si `OPENAI_API_KEY` está vacía, el tutor utiliza el **Modo Demo IA**: un motor pedagógico contextual que analiza el estado real de los bloques del alumno y genera preguntas guiadas según el error detectado y el modo pedagógico activo (`analogies`, `socratic` o `c_memory`).

Para activar respuestas generadas por la API real de OpenAI, añade tu clave en el `.env` raíz:

```env
OPENAI_API_KEY=sk-tu-clave-de-openai
OPENAI_MODEL=gpt-4o-mini
```

El prompt del sistema prohíbe explícitamente dar la solución directa o indicar qué opción exacta seleccionar, manteniendo un enfoque socrático y estructurado en JSON.

---

## Scripts disponibles y tests

Ejecuta cualquiera de estos comandos desde la raíz del proyecto:

| Comando | Descripción |
| :--- | :--- |
| `npm run install:all` | Instala dependencias en raíz, `server/` y `client/` |
| `npm run dev` | Lanza simultáneamente el backend (`API`) y el frontend (`WEB`) |
| `npm run dev:server` | Lanza solo el servidor backend en modo watch (`http://localhost:3001`) |
| `npm run dev:client` | Lanza solo el cliente Vite (`http://localhost:5173`) |
| `npm run build` | Compila el frontend de producción en `client/dist/` |
| `npm run lint` | Ejecuta ESLint 9 sobre `server/`, `client/src/` y `scripts/` |
| `npm test` | Ejecuta la batería de pruebas automatizadas del backend (`node --test`) |
| `npm run check:env` | Verifica versión de Node, estado de `.env` (Auth0/OpenAI) sin imprimir secretos y URLs de Auth0 |

### Despliegue en producción (Docker, Healthchecks y CI)

- **Healthchecks**: el servidor expone `/api/health/live` (liveness) y `/api/health/ready` (readiness con verificación de PostgreSQL).
- **Docker multi-stage (`Dockerfile`)**: construye `client/dist` en la etapa 1 y ejecuta el servidor de producción (`NODE_ENV=production`, `SERVE_STATIC=true`, puerto `3001`) con `HEALTHCHECK` automático en la etapa 2:
  ```bash
  docker build -t codementor-c .
  docker run -p 3001:3001 --env-file .env codementor-c
  ```
- **GitHub Actions CI (`.github/workflows/ci.yml`)**: en cada `push` y `pull_request` a `main`, levanta PostgreSQL 16 y ejecuta `npm run install:all`, `npm run lint`, `npm test` y `npm run build`.

> **¿Vas a presentar en un hackathon o demo en vivo?** Consulta la guía cronometrada de 3 minutos, setup de pantalla dividida, Plan B offline y Q&A del jurado en [`PITCH_DEMO_GUIDE.md`](PITCH_DEMO_GUIDE.md).

### Pruebas automatizadas (`npm test`)

> Los tests **nunca usan Supabase**: se conectan a `TEST_DATABASE_URL` o, por defecto, al PostgreSQL local de Docker (`localhost:5433/codementor_c_test`), y reinician sus datos. Para ejecutarlos levanta antes la base local con `npm run db:up` (requiere Docker Desktop).

Los tests del servidor (`server/test/`) verifican de forma determinista:

- **`evaluator.test.js`**: evaluación de los 3 retos en C (soluciones correctas, estados iniciales con bug, asignación en `if`, errores *off-by-one*, bucles infinitos con guarda de seguridad, basura en memoria por variable sin inicializar, números negativos, desbordamiento de array y reordenamiento incorrecto de bloques).
- **`analytics.test.js`**: clasificación conductual del semáforo (🟢 `reasoning`, 🟡 `stuck`, 🔴 `guessing`) y sus casos límite.
- **`api.test.js`**: pruebas de integración HTTP y control de acceso por roles (RBAC) sobre los endpoints de la API.

---

## Arquitectura del proyecto

```text
codementor-c/
├── .env.example            # Plantilla única de variables de entorno (Auth0 + OpenAI)
├── .gitignore              # Reglas de exclusión Git (node_modules, .env, *.db, dist)
├── package.json            # Scripts raíz con concurrently
├── PITCH_DEMO_GUIDE.md     # Guion de pitch (3 min), pantalla dividida, Plan B offline y Q&A
├── README.md               # Esta documentación
├── scripts/                # Utilidades CLI (check-env.js y auth0-post-login-action.js)
├── server/                 # Backend: Express + Socket.IO + PostgreSQL (pg · Supabase) + Auth0 + OpenAI
│   ├── index.js            # Punto de entrada HTTP + Express + Socket.IO
│   ├── websocket.js        # Autenticación y salas de Socket.IO en tiempo real
│   ├── db/                 # Esquema SQL, migraciones, datos iniciales (seed) y pool PostgreSQL (pg)
│   ├── middleware/         # Validación JWT de Auth0 + fallback automático Modo Demo
│   ├── routes/             # Endpoints REST (/api/challenges, /submissions, /chat, /dashboard, /admin)
│   ├── services/           # Evaluador de retos C, analítica conductual, IA socrática y aula simulada
│   └── test/               # Tests automatizados (node --test)
└── client/                 # Frontend: React 19 + Vite 6 + TailwindCSS 4
    ├── vite.config.js      # Proxy /api y /socket.io -> :3001 y lectura de ../.env
    └── src/
        ├── api/            # Cliente HTTP con inyección automática de Bearer Token
        ├── context/        # AuthContext (Auth0 / Demo) y SocketContext en tiempo real
        ├── pages/          # LandingLoginPage, StudentPage, TeacherDashboard, AdminPage
        └── components/     # BlockEditor (@dnd-kit), CodeViewer (highlight.js), ChatPanel, Dashboard
```

### Los 4 retos progresivos de C incluidos

1. **El Guardia del Acceso (`guardia-acceso`)**: distingue asignación (`=`) frente a comparación (`==`) dentro de un `if` en C y comprende por qué una asignación distinta de cero evalúa siempre como verdadera.
2. **La Suma Incompleta (`suma-incompleta`)**: corrige errores *off-by-one* (`<` vs `<=`), inicialización de acumuladores y condiciones de parada en bucles `for`.
3. **El Valor Fantasma (`valor-fantasma`)**: identifica valores basura en variables locales sin inicializar (`int maximo;`), el fallo de inicializar en `0` con números negativos y la lectura fuera de límites de un array (`notas[5]`).
4. **El Intercambio Fallido (`intercambio-fallido`)**: domina los punteros en C (`*` y `&`), comprendiendo por qué el paso por valor no modifica las variables originales y cómo desreferenciar direcciones de memoria correctamente para intercambiar dos valores.
