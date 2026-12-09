# Crumb · Plataforma educativa del Colegio San Nicolás

Aula digital del colegio. Los docentes crean clases, suben material y publican tareas. Los alumnos se unen con un código, escriben documentos y presentaciones en grupo (sin poder copiar ni pegar) y tienen a **Crumb IA**, un tutor que conoce el material de la clase y ayuda con pistas (*migajitas*) sin dar la respuesta.

Funciona en PC, Android y iPhone. También se puede instalar como app.

---

## Qué hay en cada carpeta

```
index.html               La página (no hace falta tocarla)
config.js                ⚙️  DATOS DE SUPABASE: lo único que tenés que editar
manifest.webmanifest     Para instalarla como app
sw.js                    Para que abra rápido y se actualice sola
css/estilos.css          Estilos (mismos colores que Planillas)
js/                      El programa
  app.js                 Arranque, barra de arriba y rutas
  sb.js                  Conexión con Supabase
  integridad.js          Bloqueo de copiar/pegar para alumnos
  colab.js               Sincroniza los documentos entre compañeros
  editor.js              Editor de documentos y de presentaciones
  crumb-chat.js          Chat con Crumb IA
  indexar.js             Lee los PDF/Word del docente para Crumb
  vistas/                Cada pantalla (ingreso, inicio, clase, tarea, trabajo, admin)
assets/                  Logo de Crumb, escudo e íconos
vendor/                  Librerías ya armadas (Supabase, editor, lector de PDF y Word)
supabase/
  schema.sql             Base de datos completa (se corre una vez)
  functions/crumb-ia/        Función del chat de migajitas
  functions/crumb-indexar/   Función que prepara el material para la IA
tools/editor-bundle/     Solo si algún día querés actualizar las librerías de vendor/
```

---

## Puesta en marcha (una sola vez)

Crumb usa **el mismo proyecto de Supabase que Planillas**. Los docentes entran con su email y contraseña de siempre. Si ya iniciaron sesión en Planillas, entran a Crumb directo, porque las dos apps están en `gustyaguero21.github.io`. Lo mismo al salir: cerrar sesión en una cierra la otra.

### 1. Actualizar la base de Planillas (primero)
En el proyecto de Planillas → **SQL Editor → New query** → pegá todo el **`supabase.sql` actualizado de Planillas** (viene aparte) → **Run**.
Ajusta dos cosas para que los alumnos convivan con Planillas sin ver nada del personal:
- deja registrarse a alumnos con el **código de una clase de Crumb**, sin tocar los códigos de invitación de los docentes;
- los alumnos no pueden ver la lista de profesores ni las mesas, y nadie puede crearse un perfil de profesor a mano.

> ⚠️ De ahora en adelante, si volvés a correr el SQL de Planillas, usá **siempre esta versión nueva**. Si corrés la vieja, los alumnos dejan de poder registrarse (se arregla volviendo a correr la nueva).

### 2. Instalar Crumb en la misma base
Mismo proyecto → **SQL Editor → New query** → pegá todo **`supabase/schema.sql`** de Crumb → **Run**. Crea las tablas de Crumb (todas empiezan con `crumb_`), copia a los docentes de Planillas y deja todo sincronizado: si en Planillas das de alta, pausás, renombrás o borrás a alguien, Crumb se entera solo. Se puede correr más de una vez.

Quién es quién en Crumb:
- **superadmin de Planillas** → superadmin de Crumb (menú *Administración*);
- **admin, profesor y preceptor** de Planillas → docentes en Crumb (pueden crear clases);
- **alumnos** → solo existen en Crumb y no ven nada de Planillas.

### 3. Direcciones de los mails
Supabase → **Authentication → URL Configuration → Redirect URLs**: tiene que estar `https://gustyaguero21.github.io/**` (si ya lo pusiste para Planillas, no hay que hacer nada). Así los enlaces de confirmación y de "olvidé mi contraseña" vuelven a la app correcta.

> ⚠️ **Emails:** el servidor de correo que trae Supabase manda muy pocos mails por hora. Antes de que se registren todos los alumnos, configurá un SMTP propio en **Authentication → Emails → SMTP Settings** (Brevo o Resend tienen planes gratis).

### 4. `config.js`
Ya viene completo con la dirección y la clave *publishable* de Planillas (la misma que usa Planillas: es pública por diseño). **Nunca** pongas ahí la clave *secret* ni la de Gemini.

### 5. Subir a GitHub
1. GitHub → **New repository** → nombre `crumb` → público → Create.
2. **Add file → Upload files** → arrastrá **todo el contenido** de esta carpeta (que `index.html` quede en la raíz) → Commit.
3. **Settings → Pages** → *Deploy from a branch* → `main` / `/ (root)` → Save.
4. Queda en `https://gustyaguero21.github.io/crumb/`.

### 6. Activar Crumb IA
Supabase (proyecto de Planillas) → **Edge Functions → Secrets** → agregá `IA_PROVEEDOR` = `gemini` y `GEMINI_API_KEY` = tu clave de [Google AI Studio](https://aistudio.google.com) (opcional: `GEMINI_MODELO`, por defecto `gemini-3.5-flash`). Leé antes **"Importante sobre la IA y menores"**, más abajo.

Después **Edge Functions → Deploy a new function → Via Editor**:
1. Nombre **`crumb-ia`** → pegá `supabase/functions/crumb-ia/index.ts` → **Deploy**.
2. Nombre **`crumb-indexar`** → pegá `supabase/functions/crumb-indexar/index.ts` → **Deploy**.
3. En cada una → **Settings** → desactivá **Verify JWT** → Save (las funciones revisan la sesión por su cuenta).

Con la CLI también se puede (`supabase functions deploy crumb-ia` y `crumb-indexar`; `supabase/config.toml` ya trae Verify JWT apagado).

**Otra IA en vez de Gemini** (OpenAI u Ollama propio): `IA_PROVEEDOR` = `openai` y agregá `OPENAI_BASE_URL`, `OPENAI_API_KEY`, `OPENAI_MODELO` y `OPENAI_MODELO_EMBEDDINGS` (este último tiene que devolver 768 números). Leer escaneos e imágenes funciona solo con Gemini.

### 7. Botón en Planillas
Subí el `index.html` actualizado de Planillas (viene aparte como `planillas-index.html`: renombralo a `index.html`). Trae el botón verde **Crumb** arriba a la derecha, y si un alumno abre Planillas le muestra "Esta cuenta es de alumno" con un botón para ir a Crumb.

---

## Cómo se usa

**Superadmin** → los docentes siguen entrando por Planillas (códigos de invitación de siempre). En Crumb → *Administración* ves a todos, pausás alumnos, ves todas las clases y en *Configuración* elegís si los alumnos se registran solos, si solo con el email del colegio, y cuántos mensajes por día puede mandar cada alumno a Crumb.

**Docente** → crea una clase → recibe un **código** (ej. `K7F-29Q`) → *Alumnos → Copiar invitación*. Sube material (PDF, Word, texto, fotos o escaneos): Crumb lo lee solo y aparece "Crumb lo usa". Publica tareas (documento o presentación, individual o en grupo). Ve cómo avanzan **en vivo**, los intentos de pegar y las conversaciones con Crumb, y devuelve con nota.

**Alumno** → *Crear cuenta* con el código de la clase (o *Unirme a una clase* si ya tiene cuenta) → abre la tarea → escribe → suma compañeros con *Grupo* → pide migajitas a Crumb → *Entregar*.

---

## Seguridad y límites (para saber)

- **Permisos en Crumb:** cada tabla tiene reglas RLS. Un alumno solo ve sus clases, sus trabajos y los de su grupo; no puede ponerse nota ni escribir en un trabajo entregado. El docente no puede escribir en el trabajo del alumno. Probado con usuarios de prueba.
- **Copiar y pegar:** está bloqueado para alumnos dentro de Crumb y los intentos quedan registrados. **No es infalible**: un alumno puede leer una respuesta en el celular y tipearla. Por eso el docente ve los intentos y las conversaciones con Crumb: es una herramienta para conversar, no una prueba.
- **El material del docente** se abre en otra pestaña con un enlace que vence a los 10 minutos. Ahí el bloqueo de copiar no aplica.
- **Plan gratis de Supabase:** el proyecto se pausa después de una semana sin uso (por ejemplo, en vacaciones) y se reactiva desde el panel; como ahora Planillas y Crumb comparten proyecto, se pausan juntas. Tiene 1 GB para archivos. No hay copias de seguridad automáticas: con las notas y los trabajos en la misma base, conviene el plan Pro.
- **Alumnos y Planillas en la misma base:** probado con tu `supabase.sql` real en una base de prueba: un alumno ve 0 profesores, cursos, planillas, libros, asistencia, mesas y códigos, y no puede crearse un perfil de profesor.

## Importante sobre la IA y menores

Los términos de la **API de Gemini** piden ser mayor de 18 para usarla y **no permiten** usarla en una app dirigida a menores o que probablemente usen menores. Además, en el nivel **gratis** Google puede usar lo que se manda para mejorar sus productos. Antes de abrir Crumb IA a los alumnos:
- revisá los términos vigentes con la dirección del colegio, y
- mirá alternativas: **Vertex AI** de Google Cloud (tiene términos propios: revisalos), otro proveedor que acepte apps educativas con menores, o un modelo propio con Ollama en un servidor del colegio (`IA_PROVEEDOR=openai`).

Todo lo demás de Crumb (clases, documentos, presentaciones, bloqueo, entregas) funciona sin IA.

---

## Actualizar las librerías (opcional)
Las librerías de `vendor/` ya vienen armadas. Si algún día querés actualizarlas: entrá a `tools/editor-bundle`, corré `npm install` y `npm run build`.

© 2026 Gustavo Aguero Ferrari MCC · Colegio San Nicolás
