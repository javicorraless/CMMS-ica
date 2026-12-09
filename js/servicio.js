function llenarFiltro(formulario, nombre, valores) {
  const selector = formulario.elements.namedItem(nombre);
  const actual = selector.value;
  const opciones = [...new Set(actual ? [...valores, actual] : valores)]
    .sort((a, b) => a.localeCompare(b, 'es-CL'));
  selector.replaceChildren(selector.options[0], ...opciones.map(valor => new Option(valor, valor)));
  selector.value = actual;
}

function prepararServicio(equipos, actualizar) {
  const reporte = document.querySelector('#reporte');
  const formulario = document.querySelector('#form-reporte');
  const opciones = document.querySelector('#opciones-falla');
  const comentario = document.querySelector('#comentario-falla');
  const etiquetaComentario = document.querySelector('#etiqueta-comentario');
  const enviar = document.querySelector('#enviar-reporte');
  const botonesCancelar = reporte.querySelectorAll('[data-cancelar-reporte]');
  const error = document.querySelector('#error-reporte');
  const resultado = document.querySelector('#resultado-reporte');
  let equipoReporte;
  let guardando = false;

  function seleccionarFalla() {
    const falla = new FormData(formulario).get('falla');
    comentario.required = falla === 'Otra';
    etiquetaComentario.textContent = comentario.required ? 'Describe la falla (obligatorio)' : 'Comentario (opcional)';
    enviar.disabled = !falla;
    error.hidden = true;
  }

  function reportar(equipo) {
    equipoReporte = equipo;
    formulario.reset();
    resultado.textContent = '';
    resultado.className = '';
    document.querySelector('#equipo-reporte').textContent =
      `${equipo.nombre} · ${equipo.marca} ${equipo.modelo} · Serie ${equipo.serie}`;
    const botones = obtenerFallas(equipo.familia).flatMap((falla, indice) => {
      const opcion = elemento('input', undefined, 'btn-check');
      opcion.type = 'radio';
      opcion.name = 'falla';
      opcion.id = `falla-${indice}`;
      opcion.value = falla;
      opcion.required = true;
      const etiqueta = elemento('label', falla, 'btn btn-outline-primary text-start');
      etiqueta.htmlFor = opcion.id;
      return [opcion, etiqueta];
    });
    opciones.replaceChildren(...botones);
    seleccionarFalla();
    reporte.showModal();
  }

  formulario.addEventListener('change', evento => {
    if (evento.target.name === 'falla') seleccionarFalla();
  });
  for (const boton of botonesCancelar) {
    boton.addEventListener('click', () => reporte.close());
  }
  reporte.addEventListener('cancel', evento => {
    if (guardando) evento.preventDefault();
  });
  formulario.addEventListener('submit', async evento => {
    evento.preventDefault();
    if (guardando) return;
    guardando = true;
    enviar.disabled = true;
    for (const boton of botonesCancelar) boton.disabled = true;
    error.hidden = true;
    let ot;
    try {
      ot = await store.abrirOT({
        idActivo: equipoReporte.idActivo,
        falla: new FormData(formulario).get('falla'),
        comentario: comentario.value
      });
    } catch (fallo) {
      error.textContent = fallo.message;
      error.hidden = false;
    } finally {
      guardando = false;
      enviar.disabled = false;
      for (const boton of botonesCancelar) boton.disabled = false;
    }
    if (!ot) return;
    reporte.close();
    resultado.className = 'alert alert-success';
    resultado.textContent = `${ot.folio} registrada. No usar: pendiente de evaluación.`;
    resultado.focus();
    await actualizar().catch(mostrarError);
  });

  const verEquipos = document.querySelector('#ver-equipos');
  const pestanas = {
    equipos: verEquipos, solicitudes: document.querySelector('#ver-solicitudes'),
    historial: document.querySelector('#ver-historial'), recepciones: document.querySelector('#ver-recepciones')
  };
  let verHistorial = false;
  function cambiarVista(vista) {
    for (const [nombre, boton] of Object.entries(pestanas)) {
      boton.setAttribute('aria-pressed', nombre === vista);
    }
    document.querySelector('#vista-equipos').hidden = vista !== 'equipos';
    document.querySelector('#vista-recepciones').hidden = vista !== 'recepciones';
    const listaVisible = ['solicitudes', 'historial'].includes(vista);
    document.querySelector('#vista-solicitudes').hidden = !listaVisible;
    if (!listaVisible) return;
    const historial = vista === 'historial';
    if (verHistorial !== historial) filtros.reset();
    verHistorial = historial;
    document.querySelector('#titulo-solicitudes').textContent = historial ? 'Historial' : 'Mis solicitudes';
    document.querySelector('#etiqueta-buscar-solicitud').textContent = historial ? 'Buscar solicitudes cerradas' : 'Buscar solicitudes activas';
    actualizarFiltros();
  }
  for (const [nombre, boton] of Object.entries(pestanas)) {
    boton.addEventListener('click', () => {
      cambiarVista(nombre);
      if (['solicitudes', 'historial'].includes(nombre) && store.estadoRepositorio().disponible) {
        store.actualizarRepositorio().then(actualizar).catch(mostrarError);
      }
    });
  }

  const porId = new Map(equipos.map(equipo => [equipo.idActivo, equipo]));
  const tarjetasSolicitud = new Map();
  const tarjetasRecepcion = new Map();
  const recepciones = prepararRecepcion(actualizar, resultado);
  const filtros = document.querySelector('#filtros-solicitudes');
  const sinSolicitudes = document.querySelector('#sin-solicitudes');
  const selectorEstado = filtros.elements.namedItem('estado');
  const estados = [...selectorEstado.options];
  const normalizar = texto => texto.normalize('NFD').replace(/\p{M}/gu, '').trim().toLocaleLowerCase('es-CL');

  function aplicarFiltros() {
    const valores = new FormData(filtros);
    const texto = normalizar(valores.get('buscar'));
    let visibles = 0;
    let total = 0;
    for (const solicitud of tarjetasSolicitud.values()) {
      const pertenece = solicitud.historial === verHistorial;
      if (pertenece) total++;
      const coincide = pertenece && solicitud.texto.includes(texto) &&
        ['estado', 'equipo', 'marca', 'fecha'].every(campo => !valores.get(campo) || valores.get(campo) === solicitud[campo]);
      solicitud.tarjeta.classList.toggle('d-none', !coincide);
      if (coincide) visibles++;
    }
    sinSolicitudes.hidden = visibles > 0;
    sinSolicitudes.textContent = total ? 'No hay solicitudes que coincidan con los filtros.'
      : verHistorial ? 'No tienes solicitudes cerradas.' : 'No tienes solicitudes activas.';
  }

  function actualizarFiltros() {
    const solicitudes = [...tarjetasSolicitud.values()].filter(item => item.historial === verHistorial);
    filtros.hidden = !solicitudes.length;
    const seleccionado = selectorEstado.value;
    const opciones = estados.filter(opcion => !opcion.value || workflow.estaActiva({ estado: opcion.value }) !== verHistorial);
    selectorEstado.replaceChildren(...opciones);
    selectorEstado.value = opciones.some(opcion => opcion.value === seleccionado) ? seleccionado : '';
    selectorEstado.closest('label').hidden = verHistorial;
    selectorEstado.disabled = verHistorial;
    llenarFiltro(filtros, 'equipo', solicitudes.map(item => item.equipo));
    llenarFiltro(filtros, 'marca', solicitudes.map(item => item.marca));
    aplicarFiltros();
  }

  filtros.addEventListener('input', aplicarFiltros);
  filtros.addEventListener('change', aplicarFiltros);
  filtros.addEventListener('submit', evento => evento.preventDefault());
  filtros.addEventListener('reset', () => queueMicrotask(aplicarFiltros));

  function renderizarSolicitudes(ordenes, usuario) {
    const solicitudes = ordenes.filter(ot => ot.solicitanteId === usuario.id && porId.has(ot.idActivo) &&
      (workflow.estaActiva(ot) || ot.estado === 'Cerrada'));
    tarjetasSolicitud.clear();
    document.querySelector('#solicitudes').replaceChildren(...solicitudes.map(ot => {
      const equipo = porId.get(ot.idActivo);
      const tarjeta = elemento('article', undefined, 'card card-body');
      const estado = ot.estado === 'Abierta' ? 'Abierta (solicitud registrada)' : estadoVisibleServicio(ot.estado);
      const titulo = elemento('h3', `${ot.folio} · ${estado}`, 'h5');
      titulo.tabIndex = -1;
      const detalle = elemento('details', undefined, 'mt-2');
      const historial = elemento('ol', undefined, 'mt-2 mb-0 ps-3');
      for (const paso of ot.historial) {
        historial.append(elemento('li', `${fechaHoraVisible(paso.fecha)} · ${paso.estadoNuevo}`));
      }
      detalle.append(elemento('summary', 'Historial'), historial);
      const atrasada = workflow.estaAtrasada(ot);
      tarjeta.append(
        titulo,
        elemento('p', equipo.nombre, 'fw-semibold mb-1'),
        elemento('p', `${equipo.marca} · ${equipo.modelo} · Serie ${equipo.serie}`, 'mb-2'),
        elemento('p', ot.falla, 'mb-2'),
        elemento('p', `Apertura: ${fechaHoraVisible(ot.fechaApertura)}`, 'mb-1'),
        elemento('p', ot.fechaCierre ? `Cierre: ${fechaHoraVisible(ot.fechaCierre)}`
          : `Plazo de cierre: ${fechaHoraVisible(ot.limiteCierre)}${atrasada ? ' · Atrasada' : ''}`, 'mb-1')
      );
      if (ot.comentario) tarjeta.append(elemento('p', ot.comentario, 'text-break mb-1'));
      tarjeta.append(detalle);
      const apertura = new Date(ot.fechaApertura);
      const dos = valor => String(valor).padStart(2, '0');
      tarjetasSolicitud.set(ot.id, {
        titulo, detalle, tarjeta, estado: ot.estado, historial: !workflow.estaActiva(ot), equipo: equipo.nombre, marca: equipo.marca,
        fecha: `${apertura.getFullYear()}-${dos(apertura.getMonth() + 1)}-${dos(apertura.getDate())}`,
        texto: normalizar([ot.folio, equipo.nombre, equipo.marca, equipo.modelo, equipo.serie, ot.falla].join(' '))
      });
      return tarjeta;
    }));
    actualizarFiltros();
    renderizarRecepciones(solicitudes);
  }

  function renderizarRecepciones(solicitudes) {
    tarjetasRecepcion.clear();
    const porRecibir = solicitudes.filter(ot => ot.estado === 'Por recepcionar');
    document.querySelector('#cantidad-recepciones').textContent = porRecibir.length;
    document.querySelector('#sin-recepciones').hidden = porRecibir.length > 0;
    document.querySelector('#recepciones').replaceChildren(...porRecibir.map(ot => {
      const equipo = porId.get(ot.idActivo);
      const tarjeta = elemento('article', undefined, 'card card-body');
      const titulo = elemento('h3', `${ot.folio} · ${equipo.nombre}`, 'h5');
      titulo.tabIndex = -1;
      tarjetasRecepcion.set(ot.id, titulo);
      const firma = workflow.liberacionVigente(ot);
      const informe = workflow.informeVigente(ot);
      tarjeta.append(titulo, elemento('p', `${equipo.marca} · ${equipo.modelo} · Serie ${equipo.serie}`, 'mb-2'),
        elemento('p', disponibilidad(equipo, ot), 'uso restringido text-break'),
        fichaDatos([
          ['Falla reportada', ot.falla], ['Veredicto', informe?.veredicto ? `Equipo ${informe.veredicto.toLocaleLowerCase('es-CL')}` : null],
          ...(informe?.resultado ? [['Resultado', informe.resultado]] : []),
          ['Observaciones', informe?.observaciones],
          ['Liberado por', firma?.nombre], ['Fecha de liberación', firma ? fechaHoraVisible(firma.fecha) : null]
        ]));
      if (firma) {
        const boton = elemento('button', 'Registrar recepción', 'btn btn-primary align-self-start mt-2');
        boton.type = 'button';
        boton.addEventListener('click', () => recepciones.abrir(ot));
        tarjeta.append(boton);
      }
      return tarjeta;
    }));
  }

  function destinoSolicitud(id) {
    if (!tarjetasSolicitud.has(id)) return null;
    return () => {
      const solicitud = tarjetasSolicitud.get(id);
      if (!solicitud) return;
      if (tarjetasRecepcion.has(id)) {
        cambiarVista('recepciones');
        tarjetasRecepcion.get(id).focus();
        return;
      }
      cambiarVista(solicitud.historial ? 'historial' : 'solicitudes');
      if (solicitud.tarjeta.classList.contains('d-none')) {
        filtros.reset();
        aplicarFiltros();
      }
      solicitud.detalle.open = true;
      solicitud.titulo.focus();
    };
  }

  return { reportar, renderizarSolicitudes, destinoSolicitud };
}

function prepararRecepcion(actualizar, aviso) {
  const dialogo = document.querySelector('#dialogo-recepcion');
  const formulario = document.querySelector('#form-recepcion');
  const cancelar = document.querySelector('#cancelar-recepcion');
  const confirmar = document.querySelector('#confirmar-recepcion');
  const error = document.querySelector('#error-recepcion');
  const motivo = document.querySelector('#motivo-recepcion');
  const firmaPanel = document.querySelector('#firma-recepcion');
  const respuesta = formulario.elements.namedItem('conforme');
  let ot;
  let guardando = false;
  const firma = recuadroFirma('Recuadro de firma de recepción', actualizarControles, () => guardando);
  firmaPanel.append(firma.bloque);
  function actualizarControles() {
    const conforme = respuesta.value === 'si';
    const noConforme = respuesta.value === 'no';
    motivo.hidden = !noConforme;
    firmaPanel.hidden = !conforme;
    formulario.elements.namedItem('comentario').required = noConforme;
    confirmar.disabled = guardando || !respuesta.value || (conforme && !firma.tieneFirma());
  }
  respuesta.addEventListener('change', () => {
    if (respuesta.value !== 'si') firma.limpiar();
    actualizarControles();
  });
  cancelar.addEventListener('click', () => dialogo.close());
  dialogo.addEventListener('cancel', evento => { if (guardando) evento.preventDefault(); });
  formulario.addEventListener('submit', async evento => {
    evento.preventDefault();
    if (confirmar.disabled) return;
    const datos = Object.fromEntries(new FormData(formulario));
    const conforme = datos.conforme === 'si';
    guardando = cancelar.disabled = true;
    error.hidden = true;
    actualizarControles();
    try {
      await store.actualizarOT(ot.id, { longitud: ot.historial.length, fecha: ot.historial.at(-1)?.fecha },
        'recepcionar', { ...datos, conforme, comentario: conforme ? '' : datos.comentario, imagen: conforme ? firma.imagen() : '' });
      dialogo.close();
      aviso.className = 'alert alert-success';
      aviso.textContent = conforme ? `${ot.folio} cerrada por recepción conforme.`
        : `${ot.folio} devuelta al Departamento de Ingeniería Clínica por recepción no conforme.`;
      aviso.focus();
      await actualizar().catch(mostrarError);
    } catch (fallo) {
      error.textContent = fallo.message;
      error.hidden = false;
    } finally {
      guardando = cancelar.disabled = false;
      actualizarControles();
    }
  });
  return {
    abrir(solicitud) {
      ot = solicitud;
      formulario.reset();
      firma.limpiar();
      error.hidden = true;
      document.querySelector('#titulo-recepcion').textContent = `Recepción · ${ot.folio}`;
      actualizarControles();
      dialogo.showModal();
    }
  };
}
