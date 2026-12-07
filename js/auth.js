const rutasRol = { servicio: 'servicio.html', jefe: 'jefe.html', tecnico: 'tecnico.html' };
const errorPagina = document.querySelector('#error');

function mostrarError(error) {
  errorPagina.textContent = error.message;
  errorPagina.hidden = false;
}

async function prepararInicio() {
  const cuentas = document.querySelector('#cuentas');
  for (const usuario of await store.listarUsuarios()) {
    const item = document.createElement('li');
    item.textContent = `${usuario.username} · ${usuario.nombre}`;
    cuentas.append(item);
  }
  const formulario = document.querySelector('#ingreso');
  const ingresar = formulario.querySelector('button');
  const restablecer = document.querySelector('#restablecer');
  const mensaje = document.querySelector('#mensaje');
  await store.obtenerInventario();
  ingresar.disabled = false;
  restablecer.disabled = false;

  formulario.addEventListener('submit', async evento => {
    evento.preventDefault();
    errorPagina.hidden = true;
    mensaje.textContent = '';
    ingresar.disabled = true;
    try {
      const datos = new FormData(formulario);
      const usuario = await store.iniciarSesion(datos.get('usuario').trim(), datos.get('password'));
      if (!usuario) throw new Error('Usuario o contraseña incorrectos.');
      location.replace(rutasRol[usuario.rol]);
    } catch (error) {
      mostrarError(error);
    } finally {
      ingresar.disabled = false;
    }
  });

  restablecer.addEventListener('click', async () => {
    if (!window.confirm('¿Quieres borrar las OT que creaste manualmente en este navegador?')) return;
    errorPagina.hidden = true;
    mensaje.textContent = '';
    try {
      await store.restablecerDemo();
      mensaje.textContent = 'Datos locales restablecidos.';
    } catch (error) {
      mostrarError(error);
    }
  });
}

async function exigirRol(rol) {
  const usuario = await store.obtenerSesion();
  if (usuario?.rol !== rol) {
    location.replace('index.html');
    return null;
  }
  document.querySelector('#sesion').textContent = usuario.especialidad
    ? `${usuario.nombre} · ${usuario.especialidad}`
    : usuario.nombre;
  const salir = document.querySelector('#salir');
  salir.disabled = false;
  salir.addEventListener('click', async () => {
    await store.cerrarSesion();
    location.replace('index.html');
  });
  return usuario;
}

if (document.querySelector('#ingreso')) prepararInicio().catch(mostrarError);
