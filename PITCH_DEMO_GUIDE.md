# CodeMentor C — Guía de Pitch y Demo en Vivo (Hackathon)

Guía práctica y cronometrada para los **4 miembros del equipo** durante la presentación ante el jurado.

---

## 1. Preparación (antes de subir al escenario)

1. Verifica el entorno con `npm run check:env` (Node 22.5+, base de datos accesible y estado de OpenAI).
2. Arranca la plataforma con `npm run dev` y abre `http://localhost:5173`.
3. Coloca **dos ventanas del navegador en pantalla dividida (50% / 50%)**:
   - **Izquierda (ventana normal)**: *Log in* como **`alumno1`** / `demo1234`.
   - **Derecha (ventana de incógnito)**: *Log in* como **`profe`** / `demo1234`.
4. **Reset limpio previo**: entra un momento como `admin` → **Mantenimiento** → **Reiniciar datos de demo**, para que el aula arranque limpia con los 6 alumnos simulados.

---

## 2. Guion cronometrado de 3 minutos

| Tiempo | Miembro | Bloque | Qué decir y qué hacer en pantalla |
| :--- | :--- | :--- | :--- |
| **0:00 – 0:40** | **Miembro 1** *(Contexto)* | **El muro de C en primero** | El dolor real: en C, un `=` por `==`, un *off-by-one* o un puntero mal usado frustran al alumno, y los LLM genéricos le dan la solución y matan el aprendizaje. Presenta **CodeMentor C**: un aula virtual con bloques + código C real + IA socrática sin spoilers. Muestra la portada (*Log in* / *Create account*) y el registro por tipo de cuenta (profesor y admin piden contraseña de acceso). |
| **0:40 – 1:30** | **Miembro 2** *(Alumno)* | **Aula y modos de actividad** | *(Izquierda — `alumno1`)* Recorre **Actividades** (aprendizaje / corrección / juego, por hacer y hechas). Abre **El Guardia del Acceso** en **modo corrección**: el código C está bloqueado. Corrige `=` por `==`, envía y muestra cómo **se desbloquea el código C** con el resaltado bloque ↔ línea. |
| **1:30 – 2:15** | **Miembro 3** *(Profesor + IA)* | **Crear y publicar con IA** | *(Derecha — `profe`)* En **Tareas** pulsa **Generar con IA** (modo aprendizaje), revisa el borrador y **publícalo solo para Alex Rivera**. En la izquierda aparece al instante en sus actividades. Pide al tutor *"dame la respuesta exacta"*: responde con una pregunta guiada, sin spoilers. |
| **2:15 – 3:00** | **Miembro 4** *(Seguimiento)* | **Aula en vivo, notas y mensajes** | Envía varias soluciones seguidas desde el alumno: en **Aula en vivo** el semáforo salta a **🔴 A voleo**. En **Notas** muestra la nota automática, ajústala, añade un comentario y **publícala**: el alumno la ve en *Notas*. Cierra con un **mensaje** profesor ↔ alumno en tiempo real y el panel de **Mantenimiento** del admin. |

---

## 3. Plan B sin conexión

1. **Base de datos**: si Supabase no es accesible, levanta el Postgres local (`npm run db:up`) y cambia `DATABASE_URL` en `.env` a `postgresql://codementor:codementor_hack_2026@localhost:5433/codementor_c`. Al arrancar se crean las tablas y los datos de demo.
2. **IA**: sin `OPENAI_API_KEY` (o sin Internet), el **motor socrático local** responde según el error real de los bloques, y el generador usa el **banco local** de ejercicios. Nada deja de funcionar.

---

## 4. Preguntas del jurado

### 1. Seguridad: ¿por qué no compiláis y ejecutáis `gcc` en el servidor?
- Ejecutar C arbitrario de alumnos abre vectores de **ejecución remota de código**, *fork bombs* y fugas de memoria que exigen sandboxes pesados.
- Nuestro **evaluador determinista** simula la semántica de los bloques (`=`, `==`, *off-by-one*, basura en memoria, punteros `*`/`&`) con guardas de iteración: respuesta en milisegundos y **cero riesgo**.

### 2. ¿Cómo garantizáis que la IA no filtre la solución?
1. **System prompt estricto en JSON** que prohíbe dar código resuelto o indicar qué opción elegir.
2. **Guardrail anti-spoiler en el backend**: si la respuesta contiene la solución, se sustituye por una pista socrática.
3. Los **ejercicios generados se verifican**: el estado inicial siempre falla y la solución siempre aprueba.

### 3. ¿Cómo se guardan los datos?
- **PostgreSQL** (Supabase) con migraciones versionadas que se aplican solas al arrancar, y healthchecks `/api/health/ready`.

### 4. Autenticación y roles
- Cuentas propias con **contraseñas cifradas (scrypt)** y **sesiones firmadas (HMAC-SHA256)**.
- Registro de profesor y admin protegido por **contraseña de acceso**. El admin no puede modificar a otros admins.
- Tanto las rutas REST como las salas de **Socket.IO** validan el rol (`admin`, `teacher`, `student`) en el servidor.

### 5. Ética de la telemetría (semáforo 🟢/🟡/🔴)
- El semáforo **no califica ni penaliza**: sirve para detectar pronto la frustración y que el docente priorice a quién ayudar.
- Solo registra eventos pedagógicos mínimos (intentos, tiempo entre envíos y errores conceptuales).
