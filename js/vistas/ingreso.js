// Pantallas sin sesión: ingresar, crear cuenta, recuperar contraseña.
import { sb, ok, traducir, config } from '../sb.js';
import { h, vaciar, campo, toast, botonTema, logoCrumb, claseLogo, FIESTA } from '../ui.js';

function urlVuelta() {
  return location.origin + location.pathname;
}

function caja(...contenido) {
  return h('div', { class: 'fondo-ingreso nuevo' }, botonTema('tema-flot'),
    h('div', { class: 'heroe-ingreso' },
      h('span', { class: 'logo-tile' + (claseLogo ? ' festivo' : '') }, h('img', { src: logoCrumb(true), alt: '' })),
      h('span', { class: 'marca-grande' }, 'crumb'),
      h('span', { class: 'lema' }, `El aula del ${config.COLEGIO || 'Colegio San Nicolás'}`)),
    h('div', { class: 'caja-ingreso' }, h('h1', { class: 'sr' }, 'Crumb'), ...contenido));
}

export function mostrarIngreso(app, { error } = {}) {
  let pestana = 'ingresar';
  const cuerpo = h('div');
  const tabs = h('div', { class: 'tabs-ingreso', role: 'tablist' });
  const dibujar = () => {
    vaciar(tabs,
      h('button', { type: 'button', class: pestana === 'ingresar' ? 'act' : null, onclick: () => { pestana = 'ingresar'; dibujar(); } }, 'Ingresar'),
      h('button', { type: 'button', class: pestana === 'registro' ? 'act' : null, onclick: () => { pestana = 'registro'; dibujar(); } }, 'Crear cuenta'));
    vaciar(cuerpo, pestana === 'ingresar' ? formIngresar() : pestana === 'registro' ? formRegistro() : formRecuperar());
  };

  function formIngresar() {
    const err = h('p', { class: 'err' }, error ? `El enlace no sirve: ${error}. Pedí uno nuevo.` : '');
    const form = h('form', null,
      campo('Email', { name: 'email', type: 'email', required: true, autocomplete: 'email', inputmode: 'email' }),
      campo('Contraseña', { name: 'pass', type: 'password', required: true, autocomplete: 'current-password' }),
      err,
      h('button', { type: 'submit', class: 'pri' }, 'Ingresar'),
      h('p', { style: { textAlign: 'center', marginTop: '14px' } },
        h('button', { type: 'button', class: 'link', onclick: () => { pestana = 'recuperar'; dibujar(); } }, '¿Olvidaste tu contraseña?')));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.textContent = '';
      const btn = form.querySelector('[type=submit]');
      btn.disabled = true;
      const d = Object.fromEntries(new FormData(form));
      try {
        ok(await sb.auth.signInWithPassword({ email: d.email.trim(), password: d.pass }));
      } catch (ex) {
        err.textContent = traducir(ex).message;
        btn.disabled = false;
      }
    });
    return form;
  }

  function formRegistro() {
    const err = h('p', { class: 'err' });
    const resultado = h('div', { class: 'resultado-codigo' });
    let validado = null;
    const inputCodigo = h('input', { name: 'codigo', required: true, class: 'input-codigo', autocomplete: 'off', placeholder: 'ABC-123', maxlength: 12 });
    const inputEmail = h('input', { name: 'email', type: 'email', required: true, autocomplete: 'email', inputmode: 'email' });
    const revisar = async () => {
      validado = null;
      vaciar(resultado);
      const codigo = inputCodigo.value.trim();
      const email = inputEmail.value.trim();
      if (!codigo) return;
      const { data } = await sb.rpc('crumb_validar_codigo', { p_codigo: codigo, p_email: email || null });
      if (data?.tipo === 'alumno') { validado = data; vaciar(resultado, h('div', { class: 'ok-msg' }, `Te vas a unir a ${data.clase}${data.curso ? ' · ' + data.curso : ''} como alumno.`)); }
      else if (data?.tipo === 'docente') { validado = data; vaciar(resultado, h('div', { class: 'ok-msg' }, 'Código de invitación docente: la cuenta sirve para Crumb y para Planillas.')); }
      else if (data?.error) vaciar(resultado, h('div', { class: 'aviso' }, data.error));
    };
    inputCodigo.addEventListener('change', revisar);
    inputEmail.addEventListener('change', revisar);

    const form = h('form', null,
      h('p', { class: 'info', style: { marginBottom: '12px' } }, 'Docentes: entren con su email y contraseña de Planillas, no hace falta crear otra cuenta.'),
      h('label', { class: 'campo' }, 'Código de la clase (te lo da tu profe)', inputCodigo),
      resultado,
      h('div', { class: 'dos-campos' },
        campo('Nombre', { name: 'nombre', required: true, maxlength: 80, autocomplete: 'given-name' }),
        campo('Apellido', { name: 'apellido', required: true, maxlength: 80, autocomplete: 'family-name' })),
      h('label', { class: 'campo' }, 'Email', inputEmail),
      campo('Contraseña (mínimo 8 caracteres)', { name: 'pass', type: 'password', required: true, minlength: 8, autocomplete: 'new-password' }),
      err,
      h('button', { type: 'submit', class: 'verde' }, 'Crear cuenta'));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.textContent = '';
      const btn = form.querySelector('[type=submit]');
      btn.disabled = true;
      const d = Object.fromEntries(new FormData(form));
      try {
        await revisar();
        if (!validado) throw new Error('Revisá el código: no es válido.');
        const r = ok(await sb.auth.signUp({
          email: d.email.trim(),
          password: d.pass,
          options: { data: { nombre: d.nombre.trim(), apellido: d.apellido.trim(), codigo: d.codigo.trim() }, emailRedirectTo: urlVuelta() },
        }));
        if (!r.session) {
          vaciar(cuerpo, h('div', { class: 'ok-msg' },
            h('b', null, '¡Cuenta creada! '), 'Te mandamos un email para confirmarla. Abrí el enlace y después ingresá. (Si no llega, mirá en spam.)'),
            h('button', { class: 'pri', style: { width: '100%', marginTop: '14px' }, onclick: () => { pestana = 'ingresar'; dibujar(); } }, 'Ir a ingresar'));
        }
      } catch (ex) {
        err.textContent = traducir(ex).message;
        btn.disabled = false;
      }
    });
    return form;
  }

  function formRecuperar() {
    const err = h('p', { class: 'err' });
    const form = h('form', null,
      h('p', { class: 'muted', style: { marginBottom: '12px' } }, 'Escribí tu email y te mandamos un enlace para elegir una contraseña nueva.'),
      campo('Email', { name: 'email', type: 'email', required: true, autocomplete: 'email' }),
      err,
      h('button', { type: 'submit', class: 'pri' }, 'Enviar enlace'),
      h('p', { style: { textAlign: 'center', marginTop: '14px' } },
        h('button', { type: 'button', class: 'link', onclick: () => { pestana = 'ingresar'; dibujar(); } }, 'Volver a ingresar')));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('[type=submit]');
      btn.disabled = true;
      try {
        ok(await sb.auth.resetPasswordForEmail(new FormData(form).get('email').trim(), { redirectTo: urlVuelta() }));
        vaciar(cuerpo, h('div', { class: 'ok-msg' }, 'Si ese email tiene una cuenta en Crumb, te llegó un enlace para crear una contraseña nueva. Revisá también spam.'),
          h('button', { class: 'pri', style: { width: '100%', marginTop: '14px' }, onclick: () => { pestana = 'ingresar'; dibujar(); } }, 'Volver a ingresar'));
      } catch (ex) {
        err.textContent = traducir(ex).message;
        btn.disabled = false;
      }
    });
    return form;
  }

  dibujar();
  vaciar(app, caja(tabs, cuerpo));
}

export function mostrarNuevaContrasena(app, alTerminar) {
  const err = h('p', { class: 'err' });
  const form = h('form', null,
    h('h2', { style: { marginBottom: '12px', textAlign: 'center' } }, 'Elegí tu nueva contraseña'),
    campo('Contraseña nueva', { name: 'p1', type: 'password', required: true, minlength: 8, autocomplete: 'new-password' }),
    campo('Repetila', { name: 'p2', type: 'password', required: true, minlength: 8, autocomplete: 'new-password' }),
    err,
    h('button', { type: 'submit', class: 'pri' }, 'Guardar contraseña'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    if (d.p1 !== d.p2) { err.textContent = 'Las contraseñas no coinciden.'; return; }
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true;
    try {
      ok(await sb.auth.updateUser({ password: d.p1 }));
      toast('Contraseña actualizada');
      alTerminar();
    } catch (ex) {
      err.textContent = traducir(ex).message;
      btn.disabled = false;
    }
  });
  vaciar(app, caja(form));
}
