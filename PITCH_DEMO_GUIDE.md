# CodeMentor C — Guía de Pitch y Demo en Vivo (Hackathon)

Guía práctica y cronometrada para los **4 miembros del equipo** durante la presentación ante el jurado.

---

## 1. Setup de Pantalla Dividida (Antes de subir al escenario)

1. Verifica el entorno con `npm run check:env` (confirma Node 22.5+ y estado de Auth0/OpenAI).
2. Arranca la plataforma con `npm run dev` y comprueba que responde en `http://localhost:5173`.
3. Coloca **dos ventanas del navegador en pantalla dividida (50% / 50%)**:
   - **Izquierda (Ventana normal)**: inicia sesión como **Alumno (`alumno1`)** en `http://localhost:5173`.
   - **Derecha (Ventana incógnito)**: inicia sesión como **Profesor (`profe`)** en `http://localhost:5173`.
4. **Reset limpio previo**: si hiciste pruebas antes, entra un segundo como `admin` → **"Reiniciar datos de demo"** para que el aula arranque limpia y los 6 alumnos simulados estén visibles en el radar.

---

## 2. Guion Cronometrado de 3 Minutos (4 Miembros)

| Tiempo | Miembro | Bloque | Qué decir y qué hacer en pantalla |
| :--- | :--- | :--- | :--- |
| **0:00 – 0:40** | **Miembro 1** *(Contexto & Problema)* | **El muro de C en 1º de carrera** | Presenta el dolor real: en C, un `=` por `==`, un *off-by-one* o un puntero mal usado frustran al alumno, mientras los LLMs genéricos le escupen la solución y matan el aprendizaje. Presenta **CodeMentor C**: bloques visuales + código C real sincronizado + IA socrática sin spoilers + telemetría de aula en vivo. |
| **0:40 – 1:30** | **Miembro 2** *(Demo Alumno + Código C)* | **Bloques ↔ Código C iluminado** | *(Ventana Izquierda — `alumno1`)* Abre **Reto 1 (El Guardia del Acceso)**. Activa **"Mostrar código C"**. Pasa el cursor sobre un bloque para mostrar el **resaltado bidireccional** entre bloque y línea de C real (`highlight.js`). Muestra cómo el alumno entiende la lógica sin pelearse con puntos y comas. |
| **1:30 – 2:15** | **Miembro 3** *(🔴 A voleo + IA Socrática)* | **Detección conductual + Tutor sin spoilers** | *(Ventana Izquierda)* Pulsa **"Enviar solución"** varias veces seguidas (< 10 s) con el bug sin arreglar. Señala cómo en la **Ventana Derecha (`profe`)** el semáforo de `alumno1` salta al instante a **🔴 A voleo** vía Socket.IO. Luego abre el **Tutor IA** y pídele *"dame la respuesta exacta"*: demuestra que la IA (OpenAI / Motor Socrático) **rechaza dar spoilers** y devuelve una pregunta guiada sobre `=` vs `==`. |
| **2:15 – 3:00** | **Miembro 4** *(Panel Profesor + Auth0 + Reto 4)* | **Intervención en vivo + Arquitectura** | *(Ventana Derecha — `profe`)* Cambia al vuelo la **Pedagogía** de `alumno1` (ej. a *Enfoque memoria C*) y envíale una **Pista dorada** directa: aparece al instante en el chat de la izquierda. Cierra mostrando el **Reto 4 (El Intercambio Fallido — Punteros `*` y `&`)** y destaca **Auth0 RBAC** (`admin`/`teacher`/`student`) y cero ejecución insegura de `gcc`. |

---

## 3. Plan B Offline (Si cae el Wi-Fi del recinto)

CodeMentor C está diseñado para **no fallar jamás en directo**, incluso sin conexión a internet:

1. **Cero dependencia de red**: si el Wi-Fi cae, la app corre 100% en `localhost` (`:3001` + `:5173`).
2. **Modo Demo automático**:
   - Sin Auth0 alcanzable (o dejando `AUTH0_DOMAIN` / `VITE_AUTH0_DOMAIN` vacíos en `.env`), el login local con 1 clic (`admin`, `profe`, `alumno1`, `alumno2`) funciona al instante.
   - Sin OpenAI alcanzable (o con `OPENAI_API_KEY` vacía), el **Motor de IA Socrática local** analiza los bloques reales del alumno y responde con preguntas pedagógicas adaptadas al modo activo (`analogies`, `socratic`, `c_memory`) y sin spoilers.
3. **Acción de emergencia en 10 segundos**: si estabas usando Auth0/OpenAI reales y se cae internet, renombra temporalmente `.env` a `.env.bak` y reinicia `npm run dev`. Todo seguirá funcionando offline al 100%.

---

## 4. Chuleta de Preguntas del Jurado (Q&A)

### 1. Seguridad: ¿Por qué no compiláis y ejecutáis `gcc` en el servidor? (RCE)
- Ejecutar código C arbitrario de alumnos en un servidor abre vectores de **Remote Code Execution (RCE)**, *fork bombs* y fugas de memoria que exigen sandboxes pesados (Docker/Firecracker).
- Nuestro **evaluador determinista en memoria** simula la semántica exacta de los bloques C (incluyendo `=`, `==`, *off-by-one*, basura en memoria y paso por valor vs punteros `*`/`&`) con **guardas de iteración**, ofreciendo feedback instantáneo en milisegundos y **cero riesgo de RCE**.

### 2. ¿Cómo garantizáis que el LLM (OpenAI) no filtre la solución?
- Aplicamos doble barrera:
  1. **System Prompt estricto en JSON** que prohíbe dar código resuelto o indicar qué opción seleccionar.
  2. **Guardrail anti-spoiler en backend**: antes de entregar la respuesta al alumno, un filtro valida que no contenga la solución directa; si detecta fuga, la reemplaza automáticamente por una pista socrática segura.

### 3. Escalabilidad: ¿Aguanta SQLite en producción?
- Usamos `node:sqlite` (`DatabaseSync`) en **modo WAL** (Write-Ahead Logging), ideal para despliegues de aula y hackathon sin infraestructura extra.
- Toda la capa de acceso a datos está aislada en `server/db/`, por lo que migrar a **PostgreSQL** para un campus entero es un reemplazo limpio del repositorio sin tocar rutas ni servicios.

### 4. Autenticación y roles: ¿Cómo protegéis los endpoints de profesor/admin?
- Con **Auth0 Universal Login + JWT RS256** verificado criptográficamente en backend (JWKS) y una **Post-Login Action** (`scripts/auth0-post-login-action.js`) que inyecta `https://codementor.local/role` tanto en el ID Token como en el Access Token.
- Tanto las rutas REST como las salas de **Socket.IO** validan el rol (`admin`, `teacher`, `student`) en el servidor, impidiendo escalada de privilegios desde el cliente.

### 5. Ética de la telemetría cognitiva (Semáforo 🟢/🟡/🔴)
- El semáforo **no califica ni penaliza** al estudiante: es una herramienta de **detección temprana de frustración** para que el docente priorice a quién ayudar primero en clases numerosas.
- Solo registra eventos pedagógicos mínimos (intentos, tiempo entre envíos, errores conceptuales), sin vigilancia invasiva ni perfilado fuera del aula.
