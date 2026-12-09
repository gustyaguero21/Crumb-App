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

### 1. Crear el proyecto en Supabase
Usá un **proyecto nuevo**, separado del de Planillas. Así los alumnos nunca tienen cuenta en la base donde están las notas. El plan gratis permite 2 proyectos.

1. En [supabase.com](https://supabase.com) → **New project** → nombre `crumb`, región São Paulo.
2. Abrí `supabase/schema.sql`, buscá la línea marcada con `<<<` y poné **tu email** (esa cuenta va a ser superadmin).
3. Supabase → **SQL Editor → New query** → pegá todo `schema.sql` → **Run**. Tiene que decir *Success*.

### 2. Configurar el ingreso por email
Supabase → **Authentication → URL Configuration**:
- **Site URL:** `https://gustyaguero21.github.io/crumb/`
- **Redirect URLs:** agregá `https://gustyaguero21.github.io/**`

Supabase → **Authentication → Sign In / Providers → Email**: dejá **Confirm email** activado y poné la contraseña mínima en 8.

> ⚠️ **Emails:** el servidor de correo que trae Supabase manda muy pocos mails por hora (sirve para probar). Antes de abrirlo a todo el colegio, configurá un SMTP propio en **Authentication → Emails → SMTP Settings** (Brevo o Resend tienen planes gratis). Sin eso, a muchos alumnos no les va a llegar el mail de confirmación.

### 3. Completar `config.js`
Supabase → **Project Settings → API Keys**. Copiá la **URL del proyecto** y la clave **publishable** (`sb_publishable_…`) en `config.js`. Esa clave es pública por diseño: la seguridad la hacen las reglas de la base.

**Nunca** pongas en `config.js` la clave *secret* / *service_role* ni la de Gemini.

### 4. Subir a GitHub
1. GitHub → **New repository** → nombre `crumb` → público → Create.
2. **Add file → Upload files** → arrastrá **todo el contenido** de esta carpeta (no la carpeta en sí: `index.html` tiene que quedar en la raíz) → Commit.
3. **Settings → Pages** → Source: *Deploy from a branch* → `main` / `/ (root)` → Save.
4. En 1 o 2 minutos queda en `https://gustyaguero21.github.io/crumb/`.

### 5. Crear tu cuenta de superadmin
Entrá a la página → **Crear cuenta** → escribí **el mismo email** que pusiste en `schema.sql` (el código lo podés dejar vacío) → confirmá el mail → ingresá. Vas a ver el menú **Administración**.

Hacelo apenas corras el SQL: hasta que te registres, ese email está "reservado" para superadmin.

### 6. Activar Crumb IA

**a) La clave de la IA.** La suscripción *Gemini Pro* de la app de Gemini **no** incluye acceso por programa: hace falta una clave de la **API de Gemini** de [Google AI Studio](https://aistudio.google.com) (botón *Get API key*). Leé antes la sección **"Importante sobre la IA y menores"** de más abajo.

**b) Guardar los secretos.** Supabase → **Edge Functions → Secrets** → agregá:

| Nombre | Valor |
|---|---|
| `IA_PROVEEDOR` | `gemini` |
| `GEMINI_API_KEY` | tu clave de AI Studio |
| `GEMINI_MODELO` | *(opcional)* por defecto `gemini-3.5-flash` |

**c) Publicar las dos funciones.** Supabase → **Edge Functions → Deploy a new function → Via Editor**:
1. Nombre **`crumb-ia`** → borrá el ejemplo → pegá todo `supabase/functions/crumb-ia/index.ts` → **Deploy**.
2. Nombre **`crumb-indexar`** → pegá `supabase/functions/crumb-indexar/index.ts` → **Deploy**.
3. En cada función → **Details/Settings** → desactivá **Verify JWT** (Enforce JWT verification) → Save. Las funciones revisan la sesión por su cuenta.

Con la CLI de Supabase también se puede: `supabase functions deploy crumb-ia` y `supabase functions deploy crumb-indexar` (el archivo `supabase/config.toml` ya trae Verify JWT apagado).

**Usar otra IA en vez de Gemini** (OpenAI, o un servidor propio con Ollama): poné `IA_PROVEEDOR` = `openai` y agregá `OPENAI_BASE_URL` (por ejemplo `https://tu-servidor/v1`), `OPENAI_API_KEY`, `OPENAI_MODELO` y `OPENAI_MODELO_EMBEDDINGS`. El modelo de embeddings tiene que devolver **768 números**. La lectura de PDF escaneados e imágenes funciona solo con Gemini.

### 7. Botón en la app de Planillas
Reemplazá el `index.html` de Planillas por el que viene aparte (`planillas-index.html`, renombralo a `index.html`). Agrega un botón verde **Crumb** arriba a la derecha. Si cambia la dirección de Crumb, se edita en una sola línea: `const CRUMB_URL = …`.

---

## Cómo se usa

**Superadmin** → *Administración → Códigos docentes → Nuevo código* → **Invitación** copia un texto para mandar por WhatsApp. Desde *Usuarios* cambiás roles y pausás cuentas. En *Configuración* elegís si los alumnos se registran solos, si solo con el email del colegio, y cuántos mensajes por día puede mandar cada alumno a Crumb.

**Docente** → crea una clase → recibe un **código** (ej. `K7F-29Q`) → *Alumnos → Copiar invitación*. Sube material (PDF, Word, texto, fotos o escaneos): Crumb lo lee solo y aparece "Crumb lo usa". Publica tareas (documento o presentación, individual o en grupo). Ve cómo avanzan **en vivo**, los intentos de pegar y las conversaciones con Crumb, y devuelve con nota.

**Alumno** → *Crear cuenta* con el código de la clase (o *Unirme a una clase* si ya tiene cuenta) → abre la tarea → escribe → suma compañeros con *Grupo* → pide migajitas a Crumb → *Entregar*.

---

## Seguridad y límites (para saber)

- **Permisos en la base:** cada tabla tiene reglas RLS. Un alumno solo ve sus clases, sus trabajos y los de su grupo; no puede ponerse nota ni escribir en un trabajo entregado. El docente no puede escribir en el trabajo del alumno. Probado con usuarios de prueba.
- **Copiar y pegar:** está bloqueado para alumnos dentro de Crumb y los intentos quedan registrados. **No es infalible**: un alumno puede leer una respuesta en el celular y tipearla. Por eso el docente ve los intentos y las conversaciones con Crumb: es una herramienta para conversar, no una prueba.
- **El material del docente** se abre en otra pestaña con un enlace que vence a los 10 minutos. Ahí el bloqueo de copiar no aplica.
- **Plan gratis de Supabase:** el proyecto se pausa después de una semana sin uso (por ejemplo, en vacaciones) y se reactiva desde el panel. Tiene 1 GB para archivos. No hay copias de seguridad automáticas: para uso real conviene el plan Pro.

## Importante sobre la IA y menores

Los términos de la **API de Gemini** piden ser mayor de 18 para usarla y **no permiten** usarla en una app dirigida a menores o que probablemente usen menores. Además, en el nivel **gratis** Google puede usar lo que se manda para mejorar sus productos. Antes de abrir Crumb IA a los alumnos:
- revisá los términos vigentes con la dirección del colegio, y
- mirá alternativas: **Vertex AI** de Google Cloud (tiene términos propios: revisalos), otro proveedor que acepte apps educativas con menores, o un modelo propio con Ollama en un servidor del colegio (`IA_PROVEEDOR=openai`).

Todo lo demás de Crumb (clases, documentos, presentaciones, bloqueo, entregas) funciona sin IA.

---

## Actualizar las librerías (opcional)
Las librerías de `vendor/` ya vienen armadas. Si algún día querés actualizarlas: entrá a `tools/editor-bundle`, corré `npm install` y `npm run build`.

© 2026 Gustavo Aguero Ferrari MCC · Colegio San Nicolás
