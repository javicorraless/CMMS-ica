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

function seccionOT(titulo, ...contenido) {
  const seccion = elemento('section', undefined, 'seccion-ot');
  seccion.append(elemento('h3', titulo, 'seccion-ot-titulo'), ...contenido);
  return seccion;
}

function recuadroFirma(etiqueta, alCambiar, bloqueada) {
  const lienzo = elemento('canvas', undefined, 'firma-liberacion border rounded d-block mb-2');
  lienzo.width = 720;
  lienzo.height = 260;
  lienzo.setAttribute('aria-label', etiqueta);
  const contexto = lienzo.getContext('2d');
  contexto.lineWidth = 3.5;
  contexto.lineCap = 'round';
  contexto.strokeStyle = contexto.fillStyle = '#123461';
  let puntero = null;
  let hayFirma = false;
  const borrar = elemento('button', 'Borrar', 'btn btn-outline-primary');
  borrar.type = 'button';
  borrar.addEventListener('click', limpiar);
  function limpiar() {
    if (bloqueada()) return;
    contexto.clearRect(0, 0, lienzo.width, lienzo.height);
    hayFirma = false;
    alCambiar();
  }
  function punto(evento) {
    const rect = lienzo.getBoundingClientRect();
    return [(evento.clientX - rect.left) * lienzo.width / rect.width,
      (evento.clientY - rect.top) * lienzo.height / rect.height];
  }
  lienzo.addEventListener('pointerdown', evento => {
    if (bloqueada() || puntero !== null || evento.button !== 0) return;
    puntero = evento.pointerId;
    lienzo.setPointerCapture(puntero);
    const [x, y] = punto(evento);
    contexto.beginPath();
    contexto.arc(x, y, contexto.lineWidth / 2, 0, 2 * Math.PI);
    contexto.fill();
    contexto.beginPath();
    contexto.moveTo(x, y);
    hayFirma = true;
    alCambiar();
  });
  lienzo.addEventListener('pointermove', evento => {
    if (bloqueada() || puntero !== evento.pointerId) return;
    const [x, y] = punto(evento);
    contexto.lineTo(x, y);
    contexto.stroke();
    contexto.beginPath();
    contexto.moveTo(x, y);
  });
  for (const tipo of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    lienzo.addEventListener(tipo, evento => { if (evento.pointerId === puntero) puntero = null; });
  }
  const bloque = elemento('div');
  bloque.append(elemento('p', 'Dibuja tu firma con el mouse o con el dedo.', 'mb-1'), lienzo, borrar);
  return { bloque, limpiar, tieneFirma: () => hayFirma, imagen: () => hayFirma ? lienzo.toDataURL('image/png') : '' };
}

function seccionFallaReportada(ot) {
  const seccion = seccionOT('1. Falla reportada por el usuario',
    elemento('p', ot.falla, 'fw-semibold mb-1 text-break'));
  if (ot.comentario) seccion.append(elemento('p', ot.comentario, 'mb-0 text-break comentario-ot'));
  return seccion;
}

function disponibilidad(equipo, ot) {
  switch (ot?.estado) {
    case 'Abierta':
    case 'Asignada':
      if (ot.condicionUso === 'Operativo con falla' && ot.indicacionesUso) {
        return `Usar con precaución: ${ot.indicacionesUso}`;
      }
      if (ot.condicionUso === 'Fuera de servicio') return 'No usar: equipo fuera de servicio';
      return 'No usar: pendiente de evaluación';
    case 'En proceso':
    case 'En espera':
      return 'No usar: equipo en intervención';
    case 'Con proveedor':
      return 'No usar';
    case 'Por aprobar':
      return 'No usar: falta validación';
    case 'Por recepcionar':
      return workflow.liberacionVigente(ot) && ['Operativo', 'Operativo con observaciones'].includes(workflow.informeVigente(ot)?.veredicto)
        ? 'Liberado para entrega: falta recepción conforme'
        : 'No usar: falta recepción';
    case 'Cerrada':
      return workflow.liberacionVigente(ot) && ot.recepciones?.at(-1)?.conforme && ot.recepciones.at(-1)?.imagen
        && ['Operativo', 'Operativo con observaciones'].includes(workflow.informeVigente(ot)?.veredicto)
        ? 'Disponible para uso clínico'
        : 'No usar';
    default:
      return equipo.estado === 'Operativo' ? 'Disponible para uso clínico' : 'No usar';
  }
}

function fechaVisible(fecha) {
  return fecha?.split('-').reverse().join('-') ?? 'Sin información';
}

function fechaHoraVisible(fecha) {
  const fechaHora = new Date(fecha);
  const dos = numero => String(numero).padStart(2, '0');
  return `${dos(fechaHora.getDate())}-${dos(fechaHora.getMonth() + 1)}-${fechaHora.getFullYear()} ${dos(fechaHora.getHours())}:${dos(fechaHora.getMinutes())}`;
}

function fichaDatos(campos) {
  const ficha = elemento('dl', undefined, 'ficha mt-2 mb-2 text-break');
  for (const [etiqueta, valor] of campos) {
    ficha.append(elemento('dt', etiqueta), elemento('dd', valor == null || valor === '' ? 'Sin información' : valor));
  }
  return ficha;
}

function fichaPruebaCatalogo(prueba) {
  const ficha = fichaDatos([
    ['Simulador o material', prueba.material],
    ['Criterio del catálogo', prueba.valores],
    ['Referencia', prueba.referencia || 'Sin referencia registrada']
  ]);
  for (const etiqueta of ficha.querySelectorAll('dt')) etiqueta.classList.add('fw-normal');
  return ficha;
}

function descargarCertificado(id, nombre, tipo = 'certificado') {
  const zona = elemento('div', undefined, 'mb-2');
  const enlace = elemento('a', nombre ? `Abrir ${tipo}: ${nombre}` : `Abrir ${tipo}`,
    'btn btn-sm btn-outline-primary text-break');
  enlace.href = '#';
  const estado = elemento('small', undefined, 'd-block text-danger');
  estado.setAttribute('role', 'status');
  zona.append(enlace, estado);
  let cargando = false;
  enlace.addEventListener('click', async evento => {
    evento.preventDefault();
    if (cargando) return;
    cargando = true;
    const ventana = window.open('about:blank', '_blank');
    if (ventana) ventana.opener = null;
    estado.textContent = '';
    try {
      const adjunto = await store.obtenerAdjunto(id);
      if (!adjunto) throw new Error('El archivo no está disponible en este navegador.');
      const url = URL.createObjectURL(adjunto.archivo);
      if (ventana && !ventana.closed) ventana.location.replace(url);
      else {
        const abrir = elemento('a', `Ver ${tipo} en una pestaña nueva`);
        abrir.href = url;
        abrir.target = '_blank';
        abrir.rel = 'noopener';
        estado.append(abrir);
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      ventana?.close();
      estado.textContent = error.message;
    } finally {
      cargando = false;
    }
  });
  return zona;
}

function fichaInstrumento(equipo, titulo) {
  const registro = elemento('div', undefined, 'mb-3');
  registro.append(elemento('h5', titulo, 'h6 mt-2'), fichaDatos(
    informeTecnico.camposEquipo.filter(([campo]) => campo !== 'nombre' || equipo.nombre !== titulo).map(([campo, etiqueta, tipo]) =>
      [etiqueta, tipo === 'date' ? fechaVisible(equipo[campo]?.slice(0, 10)) : equipo[campo]])
  ));
  if (equipo.adjuntoId) registro.append(descargarCertificado(equipo.adjuntoId, equipo.nombreArchivo));
  return registro;
}

function resumenSeguridad(seguridad, instrumentos) {
  if (!seguridad || typeof seguridad !== 'object') {
    return fichaDatos([['Resultado anterior', seguridad]]);
  }
  const cuerpo = elemento('div');
  const campos = [['Aplica', seguridad.aplica ? 'Sí' : 'No'], ['Resultado', seguridad.resultado]];
  if (!seguridad.aplica) {
    campos.push(['Motivo', seguridad.motivo]);
  } else {
    const instrumento = instrumentos.find(item => item.id === seguridad.instrumentoId);
    campos.push(
      ['Norma', seguridad.norma], ['Clase de protección', seguridad.clase], ['Parte aplicada', seguridad.parteAplicada],
      ...(seguridad.clase === 'Clase I' ? [['Cable desmontable', seguridad.cableDesmontable ? 'Sí' : 'No']] : []),
      ...Object.entries(seguridadElectrica.config.inspeccion).map(([campo, nombre]) => [nombre, seguridad.inspeccion?.[campo]]),
      ['Analizador utilizado', instrumento?.nombre ?? 'Sin información'],
      ['N° de certificado', instrumento?.numeroCertificado]
    );
  }
  if (seguridad.observaciones) campos.push(['Observaciones', seguridad.observaciones]);
  cuerpo.append(fichaDatos(campos));
  if (seguridad.mediciones?.length) {
    const tabla = elemento('table', undefined, 'table table-sm table-bordered align-middle');
    tabla.setAttribute('aria-label', 'Mediciones de seguridad eléctrica');
    const encabezado = tabla.createTHead().insertRow();
    for (const texto of ['Parámetro', 'Condición', 'Unidad', 'Límite', 'Medido', 'Resultado']) {
      const columna = elemento('th', texto);
      columna.scope = 'col';
      encabezado.append(columna);
    }
    const filas = tabla.createTBody();
    for (const fila of seguridad.mediciones) {
      filas.insertRow().append(...[fila.parametro, fila.condicion, fila.unidad, fila.limite.toLocaleString('es-CL'),
        fila.medido?.toLocaleString('es-CL') ?? '—', fila.cumple == null ? '—' : fila.cumple ? 'Cumple' : 'No cumple']
        .map(valor => elemento('td', valor)));
    }
    const contenedor = elemento('div', undefined, 'table-responsive');
    contenedor.append(tabla);
    cuerpo.append(contenedor);
  }
  return cuerpo;
}

function resumenInforme(informe, nombres) {
  if (!informe) return elemento('p', 'Sin informe enviado.');
  const resumen = elemento('div', undefined, 'mt-2');
  const campos = informeTecnico.campos.map(([campo, etiqueta, tipo]) => {
    let valor = informe[campo];
    if (campo === 'causa' && valor === 'Otra' && informe.detalleCausa) valor = `Otra · ${informe.detalleCausa}`;
    if (campo === 'veredicto') valor = informeTecnico.textoVeredicto(valor);
    if (tipo === 'datetime-local' && valor) valor = fechaHoraVisible(valor);
    return [etiqueta, valor];
  });
  const esTiempo = ([etiqueta]) => ['Inicio de la intervención', 'Término de la intervención', 'Horas-hombre'].includes(etiqueta);
  const esDiagnostico = ([etiqueta]) => ['Causa de la falla', 'Diagnóstico'].includes(etiqueta);
  const esVeredicto = ([etiqueta]) => ['Veredicto', 'Observaciones y recomendaciones'].includes(etiqueta);
  const destinoTrabajos = seccionOT('3. Trabajos realizados');
  resumen.append(seccionOT('2. Diagnóstico técnico', fichaDatos(campos.filter(esDiagnostico))), destinoTrabajos);
  const trabajos = informe.trabajos ?? (informe.tareas
    ? [{ descripcion: informe.tareas, ejecutadoPor: informe.ejecutadoPor }] : []);
  if (trabajos.length) {
    const lista = elemento('ol', undefined, 'mb-3');
    for (const trabajo of trabajos) {
      const fila = elemento('li', undefined, 'mb-2 text-break');
      const ejecutor = nombres.get(trabajo.ejecutadoPor) ?? trabajo.ejecutadoPor;
      fila.append(elemento('div', trabajo.descripcion), elemento('small', `Ejecutado por: ${ejecutor || 'Sin información'}`));
      lista.append(fila);
    }
    destinoTrabajos.append(lista);
  }
  const verificacion = seccionOT('5. Verificación técnica y Seguridad');
  if (informe.pruebas && !informe.pruebasCatalogo?.length) {
    verificacion.append(fichaDatos([
      ['Pruebas funcionales realizadas', informe.pruebas], ['Verificación funcional', informe.verificacionFuncional]
    ]));
  }
  for (const medida of informe.mediciones ?? []) {
    verificacion.append(fichaDatos([
      ['Parámetro medido', medida.parametro], ['Valor medido', `${medida.medido} ${medida.unidad ?? ''}`.trim()],
      ['Referencia', medida.referencia], ['Límite mínimo', medida.minimo], ['Límite máximo', medida.maximo]
    ]));
  }
  const instrumentos = informe.equipoVerificacion ?? [];
  for (const [indice, prueba] of (informe.pruebasCatalogo ?? []).entries()) {
    verificacion.append(elemento('h4', prueba.prueba, 'h6 mt-3'), fichaPruebaCatalogo(prueba));
    if (prueba.resultadoMedido || prueba.cumplimiento) {
      verificacion.append(fichaDatos([
        ['Resultado medido', prueba.resultadoMedido], ['Cumplimiento', prueba.cumplimiento]
      ]));
    }
    const asociados = instrumentos.filter(equipo => equipo.indicePrueba === indice);
    if (asociados.length) {
      const nombresInstrumentos = informeTecnico.nombresInstrumentos(prueba.material);
      verificacion.append(elemento('h5', 'Identificación de Instrumento o Simulador', 'h6 mt-3'),
        ...asociados.map((equipo, registro) => fichaInstrumento(equipo,
          nombresInstrumentos[registro] ?? equipo.nombre ?? 'Instrumento o simulador')));
    }
  }
  for (const equipo of instrumentos.filter(item => item.indicePrueba == null)) {
    verificacion.append(fichaInstrumento(equipo, 'Equipo de verificación'));
  }
  verificacion.append(elemento('h4', 'Seguridad eléctrica', 'h6 mt-3'),
    resumenSeguridad(informe.seguridadElectrica, instrumentos));
  const destinoRepuestos = seccionOT('4. Materiales y repuestos utilizados');
  if (informe.repuestos?.length) {
    const tabla = elemento('table', undefined, 'table table-sm table-bordered align-middle mb-2');
    tabla.setAttribute('aria-label', 'Repuestos utilizados');
    const cabecera = tabla.createTHead().insertRow();
    for (const titulo of ['Código', 'Repuesto', 'Cantidad', 'Costo unitario']) {
      const columna = elemento('th', titulo);
      columna.scope = 'col';
      cabecera.append(columna);
    }
    const cuerpo = tabla.createTBody();
    for (const repuesto of informe.repuestos) {
      cuerpo.insertRow().append(...[repuesto.codigo, repuesto.nombre ?? repuesto.codigo, repuesto.cantidad,
        repuesto.costoUnitario == null ? 'Sin información' : moneda.format(repuesto.costoUnitario)]
        .map(valor => elemento('td', valor)));
    }
    const contenedor = elemento('div', undefined, 'table-responsive');
    contenedor.append(tabla);
    destinoRepuestos.append(contenedor);
  } else {
    destinoRepuestos.append(elemento('p', 'Sin repuestos registrados.', 'mb-0'));
  }
  if (informe.costos?.repuestos != null) {
    destinoRepuestos.append(fichaDatos([['Total de repuestos', moneda.format(informe.costos.repuestos)]]));
  }
  resumen.append(destinoRepuestos, verificacion,
    seccionOT('6. Tiempo de intervención', fichaDatos(campos.filter(esTiempo))),
    seccionOT('7. Veredicto', fichaDatos(campos.filter(esVeredicto))));
  return resumen;
}

function estadoVisibleServicio(estado) {
  return estado === 'Con proveedor' ? 'Con proveedor (en proceso)' : estado;
}

function tarjeta(equipo, ordenes, rol, reportar) {
  const tarjeta = elemento('article', undefined, 'card h-100');
  const cuerpo = elemento('div', undefined, 'card-body');
  const activa = ordenes.find(orden => orden.estado !== 'Cerrada' && orden.estado !== 'Anulada');
  const ot = activa ?? ordenes.find(orden => orden.estado === 'Cerrada');
  const aviso = disponibilidad(equipo, ot);
  cuerpo.append(
    elemento('h2', equipo.nombre, 'h5'),
    elemento('p', `${equipo.marca} · ${equipo.modelo}`, 'mb-1'),
    elemento('p', `Serie ${equipo.serie}`, 'text-body-secondary mb-3'),
    elemento('p', aviso, aviso.startsWith('Disponible') ? 'uso disponible' : 'uso restringido text-break')
  );
  for (const orden of ordenes) {
    if (rol === 'servicio' && orden.estado === 'Cerrada') continue;
    const texto = rol === 'servicio' ? estadoVisibleServicio(orden.estado) : `${orden.folio} · ${orden.estado}`;
    cuerpo.append(elemento('p', texto, 'mb-1 fw-semibold'));
  }
  if (reportar && !activa) {
    const boton = elemento('button', 'Reportar falla', 'btn btn-primary w-100 mt-3');
    boton.type = 'button';
    boton.addEventListener('click', () => reportar(equipo));
    cuerpo.append(boton);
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
    const detalles = elemento('details', undefined, 'mt-3');
    detalles.append(elemento('summary', 'Datos del equipo'));
    detalles.append(fichaDatos(campos));
    cuerpo.append(detalles);
  }
  tarjeta.append(cuerpo);
  return tarjeta;
}

function prepararNotificaciones(actualizar, obtenerDestino) {
  const panel = document.querySelector('#notificaciones');
  if (!panel) return null;
  const resumen = panel.querySelector('summary');
  const contador = panel.querySelector('[data-contador]');
  const lista = panel.querySelector('[data-notificaciones]');
  const marcar = panel.querySelector('[data-leidas]');
  let noLeidas = [];
  marcar.addEventListener('click', async () => {
    marcar.disabled = true;
    try {
      await store.marcarNotificacionesLeidas(noLeidas.map(item => item.id));
      await actualizar();
    } catch (error) {
      mostrarError(error);
      marcar.disabled = !noLeidas.length;
    }
  });
  return async demo => {
    const notificaciones = await store.listarNotificaciones(demo);
    noLeidas = notificaciones.filter(item => !item.leida);
    resumen.classList.toggle('btn-warning', noLeidas.length > 0);
    resumen.classList.toggle('btn-outline-warning', noLeidas.length === 0);
    resumen.classList.toggle('text-dark', noLeidas.length === 0);
    contador.textContent = noLeidas.length;
    contador.setAttribute('aria-label', `${noLeidas.length} sin leer`);
    marcar.disabled = !noLeidas.length;
    const ordenes = new Map(demo.ordenes.map(ot => [ot.id, ot]));
    const filas = notificaciones.map(item => {
      const fila = elemento('li', undefined, 'list-group-item');
      const mensaje = elemento('div', undefined, 'text-break');
      mensaje.append(
        elemento('span', item.mensaje, item.leida ? '' : 'fw-semibold'),
        elemento('small', fechaHoraVisible(item.fecha), 'd-block text-body-secondary')
      );
      fila.classList.add('d-flex', 'flex-wrap', 'align-items-center', 'justify-content-between', 'gap-2');
      fila.append(mensaje);
      const ot = ordenes.get(item.otId);
      const destino = ot && obtenerDestino(ot);
      if (destino) {
        const ver = elemento('button', 'Ver detalle', 'btn btn-sm btn-outline-primary text-nowrap');
        ver.type = 'button';
        ver.setAttribute('aria-label', `Ver detalle de ${ot.folio}`);
        const lupa = elemento('i', undefined, 'bi bi-search me-1');
        lupa.setAttribute('aria-hidden', 'true');
        ver.prepend(lupa);
        ver.addEventListener('click', () => {
          panel.open = false;
          resumen.focus({ preventScroll: true });
          destino();
        });
        fila.append(ver);
      }
      return fila;
    });
    if (!filas.length) filas.push(elemento('li', 'Sin notificaciones.', 'list-group-item'));
    lista.replaceChildren(...filas);
    panel.hidden = false;
  };
}

function prepararConexionRepositorio(actualizarVista) {
  const panel = elemento('details', undefined, 'card card-body mb-3');
  const resumen = elemento('summary', 'GitHub', 'fw-semibold');
  const estado = elemento('p', undefined, 'small mb-2 mt-2');
  estado.setAttribute('role', 'status');
  const formulario = elemento('form', undefined, 'mb-2');
  const etiqueta = elemento('label', 'Clave de GitHub', 'form-label d-block');
  const clave = elemento('input', undefined, 'form-control buscador mt-1');
  clave.type = 'password';
  clave.autocomplete = 'off';
  clave.required = true;
  etiqueta.append(clave);
  const conectar = elemento('button', 'Conectar con GitHub', 'btn btn-primary btn-sm');
  conectar.type = 'submit';
  formulario.append(etiqueta, conectar);
  const botonActualizar = elemento('button', 'Actualizar GitHub', 'btn btn-outline-primary btn-sm mb-2');
  const desconectar = elemento('button', 'Desconectar', 'btn btn-outline-secondary btn-sm mb-2 ms-2');
  botonActualizar.type = desconectar.type = 'button';
  const acciones = elemento('div');
  acciones.append(botonActualizar, desconectar);
  panel.append(resumen, estado, formulario, acciones);
  const principal = document.querySelector('main');
  (principal.querySelector('#cabecera-vista') ?? principal.querySelector('h1')).after(panel);

  function mostrar(error) {
    const conexion = store.estadoRepositorio();
    resumen.textContent = conexion.conectado ? 'GitHub · Conectado' : conexion.disponible
      ? 'GitHub · Solo lectura' : 'GitHub · Modo local';
    formulario.hidden = conexion.conectado;
    desconectar.classList.toggle('d-none', !conexion.conectado);
    estado.textContent = error ?? (conexion.aviso || (conexion.conectado
      ? 'Las OT nuevas se guardan en GitHub. Las OT locales existentes siguen en este navegador.'
      : 'Puedes consultar la rama datos y crear OT de prueba locales. Usa datos y firmas simulados en el repositorio académico.'));
  }

  async function ejecutar(operacion) {
    conectar.disabled = botonActualizar.disabled = desconectar.disabled = true;
    estado.textContent = 'Consultando GitHub…';
    try {
      await operacion();
      await actualizarVista();
      mostrar();
    } catch (error) {
      mostrar(error.message);
    } finally {
      conectar.disabled = botonActualizar.disabled = desconectar.disabled = false;
    }
  }
  formulario.addEventListener('submit', evento => {
    evento.preventDefault();
    const token = clave.value.trim();
    clave.value = '';
    if (token) ejecutar(() => store.conectarRepositorio(token));
  });
  botonActualizar.addEventListener('click', () => ejecutar(() => store.actualizarRepositorio()));
  desconectar.addEventListener('click', () => ejecutar(() => store.desconectarRepositorio()));
  mostrar();
}

async function prepararVista() {
  const usuario = await exigirRol(document.body.dataset.rol);
  if (!usuario) return;
  const { equipos } = await store.obtenerInventario();
  const visibles = equipos.filter(equipo => equipo.servicio === usuario.servicio);
  const filtros = document.querySelector('#filtros-equipos');
  const camposFiltro = ['nombre', 'marca', 'modelo'];
  for (const campo of camposFiltro) llenarFiltro(filtros, campo, visibles.map(equipo => equipo[campo]));
  let ordenes;
  const servicio = prepararServicio(visibles, actualizar);
  const notificaciones = prepararNotificaciones(actualizar, ot => servicio.destinoSolicitud(ot.id));

  function renderizar() {
    const texto = buscar.value.trim().toLocaleLowerCase('es-CL');
    const valores = camposFiltro.map(campo => [campo, filtros.elements.namedItem(campo).value]);
    const coincidencias = visibles.filter(equipo => {
      const campos = [equipo.idActivo, equipo.nombre, equipo.marca, equipo.modelo, equipo.serie];
      return valores.every(([campo, valor]) => !valor || equipo[campo] === valor) &&
        campos.some(campo => campo.toLocaleLowerCase('es-CL').includes(texto));
    });
    const tarjetas = coincidencias.map(equipo => {
      const delEquipo = ordenes.filter(ot => ot.idActivo === equipo.idActivo);
      return tarjeta(equipo, delEquipo, usuario.rol, servicio.reportar);
    });
    lista.replaceChildren(...tarjetas);
    estadoLista.textContent = coincidencias.length
      ? `${coincidencias.length} ${coincidencias.length === 1 ? 'equipo' : 'equipos'}`
      : 'No se encontraron equipos.';
  }

  async function actualizar() {
    const demo = await store.obtenerDemo();
    ordenes = [...demo.ordenes]
      .sort((a, b) => b.fechaApertura.localeCompare(a.fechaApertura));
    renderizar();
    servicio.renderizarSolicitudes(ordenes, usuario);
    await notificaciones?.(demo);
  }

  await actualizar();
  prepararConexionRepositorio(actualizar);
  filtros.querySelector('fieldset').disabled = false;
  buscar.addEventListener('input', renderizar);
  filtros.addEventListener('change', renderizar);
  filtros.addEventListener('submit', evento => evento.preventDefault());
  filtros.addEventListener('reset', () => queueMicrotask(renderizar));
  store.alCambiarDatos(() => actualizar().catch(mostrarError));
}

if (document.body.dataset.rol === 'servicio') {
  prepararVista().catch(error => {
    estadoLista.textContent = '';
    mostrarError(error);
  });
}
