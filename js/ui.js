const lista = document.querySelector('#equipos');
const estadoLista = document.querySelector('#estado-lista');
const buscar = document.querySelector('#buscar');
const moneda = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' });

function elemento(etiqueta, texto, clase) {
  const nodo = document.createElement(etiqueta);
  if (texto !== undefined) nodo.textContent = texto;
  if (clase) nodo.className = clase;
  return nodo;
}

function disponibilidad(equipo, ot) {
  switch (ot?.estado) {
    case 'Abierta':
    case 'Asignada':
      return 'No usar: pendiente de evaluación';
    case 'En proceso':
    case 'En espera':
      return 'No usar: equipo en intervención';
    case 'Por aprobar':
      return 'No usar: falta validación';
    case 'Por recepcionar':
      return ot.liberaciones.at(-1)?.imagen && ['Operativo', 'Operativo con observaciones'].includes(ot.informe?.veredicto)
        ? 'Liberado para entrega: falta recepción conforme'
        : 'No usar: falta recepción';
    case 'Cerrada':
      return ot.liberaciones.at(-1)?.imagen && ot.recepciones.at(-1)?.conforme && ot.recepciones.at(-1)?.imagen
        && ['Operativo', 'Operativo con observaciones'].includes(ot.informe?.veredicto)
        ? 'Disponible para uso clínico'
        : 'No usar';
    default:
      return equipo.estado === 'Operativo' ? 'Disponible para uso clínico' : 'No usar';
  }
}

function fechaVisible(fecha) {
  return fecha?.split('-').reverse().join('-') ?? 'Sin información';
}

function tarjeta(equipo, ordenes, rol) {
  const tarjeta = elemento('article', undefined, 'card h-100');
  const cuerpo = elemento('div', undefined, 'card-body');
  const ot = ordenes.at(0);
  const aviso = disponibilidad(equipo, ot);
  cuerpo.append(
    elemento('h2', equipo.nombre, 'h5'),
    elemento('p', `${equipo.marca} · ${equipo.modelo}`, 'mb-1'),
    elemento('p', `Serie ${equipo.serie}`, 'text-body-secondary mb-3'),
    elemento('p', aviso, aviso.startsWith('Disponible') ? 'uso disponible' : 'uso restringido')
  );
  const estados = rol === 'tecnico'
    ? ordenes.filter(orden => orden.esPropia)
    : ordenes;
  for (const orden of estados) {
    const texto = rol === 'servicio' ? orden.estado : `${orden.folio} · ${orden.estado}`;
    cuerpo.append(elemento('p', texto, 'mb-1 fw-semibold'));
  }
  if (rol !== 'servicio') {
    const fechas = equipo.fechaInstalacion;
    const [anio, mes, dia] = fechas.split('-').map(Number);
    const antiguedad = (Date.now() - new Date(anio, mes - 1, dia)) / (86400000 * 365.2425);
    const campos = [
      ['ID de activo', equipo.idActivo], ['Familia', equipo.familia], ['Servicio', equipo.servicio],
      ['Criticidad', equipo.criticidad], ['Estado en inventario', equipo.estado],
      ['Garantía hasta', fechaVisible(equipo.garantiaHasta)], ['Instalación', fechaVisible(fechas)],
      ['Años de servicio', antiguedad.toLocaleString('es-CL', { maximumFractionDigits: 1, minimumFractionDigits: 1 })],
      ['Vida útil', equipo.vidaUtil == null ? null : `${equipo.vidaUtil} años`]
    ];
    if (rol === 'jefe') {
      campos.push(
        ['Compra', fechaVisible(equipo.fechaCompra)], ['Orden de compra', equipo.ordenCompra],
        ['Proveedor de compra', equipo.proveedor],
        ['Costo de adquisición', equipo.costoAdquisicion == null ? null : moneda.format(equipo.costoAdquisicion)]
      );
    }
    const detalles = elemento('details', undefined, 'mt-3');
    detalles.append(elemento('summary', 'Datos del equipo'));
    const ficha = elemento('dl', undefined, 'ficha mt-3 mb-0');
    for (const [etiqueta, valor] of campos) {
      ficha.append(elemento('dt', etiqueta), elemento('dd', valor ?? 'Sin información'));
    }
    detalles.append(ficha);
    cuerpo.append(detalles);
  }
  tarjeta.append(cuerpo);
  return tarjeta;
}

async function prepararVista() {
  const usuario = await exigirRol(document.body.dataset.rol);
  if (!usuario) return;
  const { equipos } = await store.obtenerInventario();
  const visibles = usuario.rol === 'servicio'
    ? equipos.filter(equipo => equipo.servicio === usuario.servicio)
    : equipos;
  let ordenes;

  function renderizar() {
    const texto = buscar.value.trim().toLocaleLowerCase('es-CL');
    const coincidencias = visibles.filter(equipo => {
      const campos = [equipo.nombre, equipo.marca, equipo.modelo, equipo.serie];
      if (usuario.rol !== 'servicio') campos.push(equipo.idActivo, equipo.familia, equipo.servicio);
      return campos.some(campo => campo.toLocaleLowerCase('es-CL').includes(texto));
    });
    const tarjetas = coincidencias.map(equipo => {
      const delEquipo = ordenes.filter(ot => ot.idActivo === equipo.idActivo);
      return tarjeta(equipo, delEquipo, usuario.rol);
    });
    lista.replaceChildren(...tarjetas);
    estadoLista.textContent = coincidencias.length
      ? `${coincidencias.length} ${coincidencias.length === 1 ? 'equipo' : 'equipos'}`
      : 'No se encontraron equipos.';
  }

  async function actualizar() {
    const demo = await store.obtenerDemo();
    ordenes = demo.ordenes.map(ot => ({ ...ot, esPropia: ot.responsableId === usuario.id }))
      .sort((a, b) => b.fechaApertura.localeCompare(a.fechaApertura));
    renderizar();
  }

  await actualizar();
  buscar.disabled = false;
  buscar.addEventListener('input', renderizar);
  store.alCambiarDatos(() => actualizar().catch(mostrarError));
}

prepararVista().catch(error => {
  estadoLista.textContent = '';
  mostrarError(error);
});
