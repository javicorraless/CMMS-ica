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
  const verSolicitudes = document.querySelector('#ver-solicitudes');
  function cambiarVista(mostrarEquipos) {
    verEquipos.setAttribute('aria-pressed', mostrarEquipos);
    verSolicitudes.setAttribute('aria-pressed', !mostrarEquipos);
    document.querySelector('#vista-equipos').hidden = !mostrarEquipos;
    document.querySelector('#vista-solicitudes').hidden = mostrarEquipos;
  }
  verEquipos.addEventListener('click', () => cambiarVista(true));
  verSolicitudes.addEventListener('click', () => cambiarVista(false));

  const porId = new Map(equipos.map(equipo => [equipo.idActivo, equipo]));
  const tarjetasSolicitud = new Map();
  function renderizarSolicitudes(ordenes, usuario) {
    const solicitudes = ordenes.filter(ot => ot.solicitanteId === usuario.id && porId.has(ot.idActivo));
    tarjetasSolicitud.clear();
    document.querySelector('#sin-solicitudes').hidden = solicitudes.length > 0;
    document.querySelector('#solicitudes').replaceChildren(...solicitudes.map(ot => {
      const equipo = porId.get(ot.idActivo);
      const tarjeta = elemento('article', undefined, 'card card-body');
      const titulo = elemento('h3', `${ot.folio} · ${ot.estado}`, 'h5');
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
        elemento('p', `Plazo de cierre: ${fechaHoraVisible(ot.limiteCierre)}${atrasada ? ' · Atrasada' : ''}`, 'mb-1')
      );
      if (ot.comentario) tarjeta.append(elemento('p', ot.comentario, 'text-break mb-1'));
      tarjeta.append(detalle);
      tarjetasSolicitud.set(ot.id, { titulo, detalle });
      return tarjeta;
    }));
  }

  function destinoSolicitud(id) {
    if (!tarjetasSolicitud.has(id)) return null;
    return () => {
      const solicitud = tarjetasSolicitud.get(id);
      if (!solicitud) return;
      cambiarVista(false);
      solicitud.detalle.open = true;
      solicitud.titulo.focus();
    };
  }

  return { reportar, renderizarSolicitudes, destinoSolicitud };
}
