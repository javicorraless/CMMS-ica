function botonTecnico(texto, clase = 'btn-outline-primary') {
  const boton = elemento('button', texto, `btn ${clase}`);
  boton.type = 'button';
  return boton;
}

function seccionOT(titulo, ...contenido) {
  const seccion = elemento('section', undefined, 'seccion-ot');
  seccion.append(elemento('h3', titulo, 'seccion-ot-titulo'), ...contenido);
  return seccion;
}

function campoTecnico(contenedor, [nombre, etiqueta, tipo = 'text'], valor = '') {
  const etiquetaCampo = elemento('label', undefined, 'd-block');
  etiquetaCampo.append(elemento('span', etiqueta, 'form-label'));
  const esLista = Array.isArray(tipo);
  const control = elemento(esLista ? 'select' : tipo === 'textarea' ? 'textarea' : 'input',
    undefined, esLista ? 'form-select' : 'form-control');
  control.name = nombre;
  if (esLista) {
    control.append(new Option('Selecciona una opción', ''), ...tipo.map(opcion => new Option(opcion, opcion)));
  } else if (tipo !== 'textarea') {
    control.type = tipo;
    if (tipo === 'number') control.step = 'any';
    if (tipo === 'datetime-local') control.step = '1';
  }
  control.value = valor ?? '';
  etiquetaCampo.append(control);
  contenedor.append(etiquetaCampo);
  return control;
}

function valoresTecnicos(controles) {
  return Object.fromEntries(Object.entries(controles).map(([nombre, control]) => [nombre, control.value.trim()]));
}

function grupoInforme(titulo, singular, filas, construir, etiquetaFila = 'Registro') {
  const bloque = elemento('section', undefined, 'border rounded-3 p-3 mb-3');
  const contenido = elemento('div');
  const agregar = botonTecnico(`Agregar ${singular}`);
  const registros = new Map();
  if (titulo) bloque.append(elemento('h4', titulo, 'h6'));
  bloque.append(contenido, agregar);

  function insertar(datos) {
    const fila = elemento('fieldset', undefined, 'border-bottom pb-3 mb-3');
    const encabezado = elemento('legend', undefined, 'fs-6 fw-semibold');
    const quitar = botonTecnico(`Quitar ${singular}`, 'btn-sm btn-outline-danger mt-2');
    fila.append(encabezado);
    const leer = construir(fila, datos);
    fila.append(quitar);
    contenido.append(fila);
    registros.set(fila, { encabezado, quitar, leer });
    numerar();
    quitar.addEventListener('click', () => {
      registros.delete(fila);
      fila.remove();
      numerar();
      agregar.focus();
      bloque.dispatchEvent(new Event('input', { bubbles: true }));
    });
    return fila;
  }

  function numerar() {
    let indice = 0;
    for (const { encabezado, quitar } of registros.values()) {
      indice++;
      encabezado.textContent = `${etiquetaFila} ${indice}`;
      quitar.setAttribute('aria-label', `Quitar ${singular} ${indice}`);
    }
  }

  filas.forEach(insertar);
  agregar.addEventListener('click', () => insertar({}).querySelector('input, select').focus());
  return { bloque, agregar, leer: () => Array.from(registros.values(), registro => registro.leer()) };
}

function controlesInforme(contenedor, campos, datos) {
  return Object.fromEntries(campos.map(campo => [campo[0], campoTecnico(contenedor, campo, datos[campo[0]])]));
}

function fechaHoraLocalInforme(fecha) {
  const instante = new Date(Math.ceil(Date.parse(fecha) / 1000) * 1000);
  return new Date(instante.getTime() - instante.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

function formularioInforme(ot, catalogo, catalogoPruebas, tecnicos, guardar) {
  const primerInicio = ot.historial.find(paso => paso.estadoNuevo === 'En proceso')?.fecha ?? ot.fechaApertura;
  const borrador = ot.borradorInforme ?? { fechaInicio: fechaHoraLocalInforme(primerInicio) };
  const formulario = elemento('form');
  formulario.noValidate = true;
  const principales = elemento('div', undefined, 'row row-cols-1 row-cols-md-2 g-3 mb-3');
  const tiempos = elemento('div', undefined, 'row row-cols-1 row-cols-md-3 g-3');
  const controles = controlesInforme(principales, informeTecnico.campos, borrador);
  for (const campo of ['fechaInicio', 'fechaTermino', 'horasHombre']) {
    tiempos.append(controles[campo].closest('label'));
  }
  const detalleCausa = campoTecnico(principales, ['detalleCausa', 'Describe la causa de la falla', 'textarea'],
    borrador.detalleCausa);
  const etiquetaDetalle = detalleCausa.closest('label');
  const diagnostico = elemento('div', undefined, 'd-grid gap-3 mb-3');
  diagnostico.append(controles.causa.closest('label'), etiquetaDetalle, controles.diagnostico.closest('label'));
  for (const etiqueta of diagnostico.children) {
    etiqueta.classList.remove('d-block');
    etiqueta.classList.add('campo-diagnostico');
  }
  const mostrarDetalle = () => {
    const otra = controles.causa.value === 'Otra';
    etiquetaDetalle.classList.toggle('d-none', !otra);
    detalleCausa.disabled = !otra;
    detalleCausa.required = otra;
  };
  controles.causa.addEventListener('change', mostrarDetalle);
  mostrarDetalle();

  const filasTrabajo = borrador.trabajos?.length ? borrador.trabajos : [{
    descripcion: borrador.tareas,
    ejecutadoPor: borrador.ejecutadoPor === 'Personal interno' ? ot.responsableId : borrador.ejecutadoPor
  }];
  const trabajos = grupoInforme(null, 'acción', filasTrabajo, (fila, datos) => {
    const campos = elemento('div', undefined, 'row row-cols-1 row-cols-md-2 g-2');
    const descripcion = campoTecnico(campos, ['descripcion', 'Descripción de la acción', 'textarea'], datos.descripcion);
    const ejecutadoPor = campoTecnico(campos, ['ejecutadoPor', 'Ejecutado por', tecnicos.map(tecnico => tecnico.id)],
      datos.ejecutadoPor);
    tecnicos.forEach((tecnico, indice) => { ejecutadoPor.options[indice + 1].textContent = tecnico.nombre; });
    fila.append(campos);
    return () => valoresTecnicos({ descripcion, ejecutadoPor });
  }, 'Acción');

  const seleccionAnterior = borrador.pruebasCatalogo ?? [];
  const pruebasDisponibles = new Map(seleccionAnterior.concat(catalogoPruebas).map(item => [item.prueba, item]));
  const pruebasCatalogo = grupoInforme(null, 'prueba', seleccionAnterior, (fila, datos) => {
    const selector = campoTecnico(fila, ['prueba', 'Prueba de verificación', [...pruebasDisponibles.keys()]], datos.prueba);
    const detalle = elemento('div', undefined, 'mt-2');
    function mostrarPrueba() {
      const prueba = pruebasDisponibles.get(selector.value);
      detalle.replaceChildren(...(prueba ? [fichaPruebaCatalogo(prueba)] : []));
    }
    selector.addEventListener('change', mostrarPrueba);
    mostrarPrueba();
    fila.append(detalle);
    return () => selector.value;
  }, 'Prueba');
  pruebasCatalogo.bloque.classList.remove('border', 'rounded-3', 'p-3');

  const horas = controles.horasHombre;
  horas.classList.add('horas-hombre');
  horas.min = '0';
  horas.step = '0.5';
  const etiquetaHoras = horas.closest('label');
  const ajusteHoras = elemento('div', undefined, 'd-flex align-items-end gap-2');
  etiquetaHoras.replaceWith(ajusteHoras);
  etiquetaHoras.classList.add('flex-grow-1');
  ajusteHoras.append(etiquetaHoras);
  for (const [flecha, accion, texto] of [
    ['↓', 'stepDown', 'Restar media hora'], ['↑', 'stepUp', 'Sumar media hora']
  ]) {
    const boton = botonTecnico(flecha, 'btn-outline-secondary btn-lg');
    boton.setAttribute('aria-label', texto);
    boton.addEventListener('click', () => {
      if (horas.value === '') horas.value = accion === 'stepUp' ? '0.5' : '0';
      else horas[accion]();
    });
    ajusteHoras.append(boton);
  }

  const mediciones = grupoInforme('Mediciones', 'medición', borrador.mediciones ?? [{}], (fila, datos) => {
    const campos = elemento('div', undefined, 'row row-cols-1 row-cols-sm-2 row-cols-md-3 g-2');
    const controles = controlesInforme(campos, informeTecnico.camposMedicion, datos);
    const resultado = elemento('p', undefined, 'mb-0 mt-2');
    const mostrar = () => {
      const { minimo, maximo, medido } = valoresTecnicos(controles);
      resultado.textContent = [minimo, maximo, medido].every(Boolean) && Number(minimo) <= Number(maximo)
        ? (Number(medido) >= Number(minimo) && Number(medido) <= Number(maximo) ? 'Cumple' : 'No cumple') : '';
    };
    campos.addEventListener('input', mostrar);
    mostrar();
    fila.append(campos, resultado);
    return () => valoresTecnicos(controles);
  });
  const equipos = grupoInforme('Equipos de verificación', 'equipo de verificación',
    borrador.equipoVerificacion ?? [{}], (fila, datos) => {
      const campos = elemento('div', undefined, 'row row-cols-1 row-cols-sm-2 g-2');
      const controles = controlesInforme(campos, informeTecnico.camposEquipo, datos);
      fila.append(campos);
      const certificado = campoTecnico(fila, ['archivo', 'Certificado de calibración (JPG, PNG o PDF, hasta 2 MB)', 'file']);
      certificado.accept = 'image/jpeg,image/png,application/pdf';
      if (datos.adjuntoId) fila.append(descargarCertificado(datos.adjuntoId, datos.nombreArchivo));
      return () => ({
        valores: { ...valoresTecnicos(controles), adjuntoId: datos.adjuntoId ?? null },
        archivo: certificado.files[0]
      });
    });

  const repuestos = grupoInforme('Registro de repuestos', 'repuesto', borrador.repuestos ?? [], (fila, datos) => {
    const codigo = campoTecnico(fila, ['codigo', 'Repuesto', catalogo.map(item => item.codigo)], datos.codigo);
    for (const opcion of Array.from(codigo.options).slice(1)) {
      const item = catalogo.find(repuesto => repuesto.codigo === opcion.value);
      opcion.textContent = `${item.codigo} · ${item.nombre} · Stock ${item.stockInicial} · ${moneda.format(item.costoUnitario)}`;
    }
    const cantidad = campoTecnico(fila, ['cantidad', 'Cantidad', 'number'], datos.cantidad);
    cantidad.min = '1';
    cantidad.step = '1';
    return () => valoresTecnicos({ codigo, cantidad });
  });
  if (!catalogo.length) {
    repuestos.agregar.disabled = true;
    repuestos.bloque.append(elemento('p', 'Sin repuestos compatibles en el inventario.', 'mb-0 mt-2'));
  }
  const costos = elemento('div', undefined, 'row row-cols-1 row-cols-sm-2 g-2 mb-3');
  const controlesCosto = controlesInforme(costos, informeTecnico.camposCosto.map(campo => [...campo, 'number']),
    borrador.costos ?? {});
  for (const control of Object.values(controlesCosto)) {
    control.min = '0';
    control.step = '1';
  }
  const total = elemento('p', undefined, 'mt-3 mb-0');
  costos.append(total);
  function actualizarCostos() {
    const filas = repuestos.leer();
    costos.classList.toggle('d-none', !filas.length);
    const insumos = filas.reduce((suma, fila) =>
      suma + (catalogo.find(item => item.codigo === fila.codigo)?.costoUnitario ?? 0) * (Number(fila.cantidad) || 0), 0);
    const otros = Object.values(controlesCosto).reduce((suma, control) => suma + (Number(control.value) || 0), 0);
    total.textContent = `Total estimado ${moneda.format(otros + insumos)}`;
  }
  formulario.addEventListener('input', actualizarCostos);
  repuestos.agregar.addEventListener('click', actualizarCostos);
  actualizarCostos();
  const veredicto = controles.veredicto.closest('label');
  veredicto.classList.remove('d-block');
  veredicto.classList.add('campo-diagnostico', 'mb-3');
  const observaciones = controles.observaciones.closest('label');
  controles.observaciones.rows = 4;
  const seguridad = elemento('div', undefined, 'row row-cols-1 row-cols-md-2 g-3');
  seguridad.append(controles.seguridadElectrica.closest('label'), controles.resultado.closest('label'));
  formulario.append(
    seccionOT('2. Diagnóstico técnico', diagnostico),
    seccionOT('3. Trabajos realizados', trabajos.bloque),
    seccionOT('4. Materiales y repuestos utilizados', repuestos.bloque, costos),
    seccionOT('5. Verificación técnica y Seguridad',
      elemento('h4', 'Pruebas funcionales realizadas', 'h6 mb-3'),
      ...(pruebasDisponibles.size ? [pruebasCatalogo.bloque] : []),
      principales, mediciones.bloque, equipos.bloque, seguridad),
    seccionOT('6. Tiempo de intervención', tiempos),
    seccionOT('7. Veredicto', veredicto, observaciones)
  );
  const acciones = elemento('div', undefined, 'd-flex flex-wrap justify-content-end gap-2');
  const borradorBoton = botonTecnico('Guardar borrador');
  const enviar = botonTecnico('Enviar a aprobación', 'btn-primary');
  enviar.type = 'submit';
  enviar.disabled = ot.estado !== 'En proceso';
  acciones.append(borradorBoton, enviar);
  formulario.append(acciones);

  function datosInforme() {
    const verificaciones = equipos.leer();
    return {
      informe: {
        ...valoresTecnicos(controles),
        detalleCausa: detalleCausa.disabled ? '' : detalleCausa.value.trim(),
        trabajos: trabajos.leer(),
        pruebasCatalogo: pruebasCatalogo.leer(),
        mediciones: mediciones.leer(),
        equipoVerificacion: verificaciones.map(item => item.valores),
        repuestos: repuestos.leer(),
        costos: valoresTecnicos(controlesCosto)
      },
      archivos: verificaciones.map(item => item.archivo)
    };
  }
  borradorBoton.addEventListener('click', () => guardar('guardarBorrador', datosInforme()));
  formulario.addEventListener('submit', evento => {
    evento.preventDefault();
    if (!enviar.disabled) guardar('enviarInforme', datosInforme());
  });
  return formulario;
}

async function prepararTecnico() {
  const usuario = await exigirRol('tecnico');
  if (!usuario) return;
  const inventario = await store.obtenerInventario();
  const equipos = new Map(inventario.equipos.map(equipo => [equipo.idActivo, equipo]));
  const familias = [...new Set(inventario.equipos.map(equipo => equipo.familia))];
  const pruebasPorFamilia = new Map(await Promise.all(familias.map(async familia =>
    [familia, await store.listarPruebas(familia)])));
  const perfiles = await store.listarUsuarios();
  const usuarios = new Map(perfiles.map(item => [item.id, item.nombre]));
  const tecnicos = perfiles.filter(item => item.rol === 'tecnico');
  const prioridades = workflow.listarPlazos().map(item => item.prioridad);
  const dialogo = document.querySelector('#detalle-tecnico');
  const titulo = dialogo.querySelector('h2');
  const contenido = dialogo.querySelector('#contenido-tecnico');
  const errorAccion = dialogo.querySelector('#error-tecnico');
  const resultado = dialogo.querySelector('#resultado-tecnico');
  const cerrar = dialogo.querySelector('header button');
  let ordenes = [];
  let guardando = false;

  function abrirDetalle(ot, mensaje = '') {
    const equipo = equipos.get(ot.idActivo);
    titulo.textContent = `Orden de trabajo ${ot.folio.replace(/^OT\s+/, '')}`;
    resultado.textContent = mensaje;
    resultado.hidden = !mensaje;
    errorAccion.hidden = true;
    const historial = elemento('ol', undefined, 'mb-2');
    for (const paso of ot.historial) {
      const nota = [paso.motivoEspera, paso.comentario].filter(Boolean).join(' · ');
      historial.append(elemento('li', [fechaHoraVisible(paso.fecha), usuarios.get(paso.usuarioId),
        paso.estadoNuevo, nota].filter(Boolean).join(' · ')));
    }
    const detalles = elemento('details', undefined, 'mb-3');
    detalles.append(elemento('summary', 'Historial de la OT'), historial);
    const contrato = inventario.contratos.find(item => item.idContrato === equipo.idContrato);
    const local = informeTecnico.calendario(new Date());
    const vigencia = contrato && (local < contrato.fechaInicio ? 'No iniciado'
      : local > contrato.fechaVencimiento ? 'Vencido' : 'Vigente');
    const identificacion = fichaDatos([
      ['N.º OT', ot.folio], ['Fecha de apertura', fechaHoraVisible(ot.fechaApertura)],
      ['Equipo', equipo.nombre], ['Activo', equipo.idActivo],
      ['Marca y modelo', `${equipo.marca} ${equipo.modelo}`], ['Serie', equipo.serie],
      ['Servicio', equipo.servicio], ['Familia', equipo.familia],
      ['Técnico asignado', usuarios.get(ot.responsableId)], ['Estado', ot.estado],
      ['Prioridad', ot.prioridad], ['Plazo', workflow.estaAtrasada(ot) ? 'Atrasada' : 'En plazo'],
      ['Plazo de inicio', fechaHoraVisible(ot.limiteInicio)], ['Plazo de cierre', fechaHoraVisible(ot.limiteCierre)]
    ]);
    identificacion.classList.add('identificacion-ot');
    const celdas = Array.from(identificacion.children);
    for (let indice = 0; indice < celdas.length; indice += 2) {
      const par = elemento('div', undefined, 'dato-ot');
      par.append(celdas[indice], celdas[indice + 1]);
      identificacion.append(par);
    }
    const descripcion = seccionOT('1. Falla reportada por el usuario',
      elemento('p', ot.falla, 'fw-semibold mb-1 text-break'));
    if (ot.comentario) descripcion.append(elemento('p', ot.comentario, 'mb-0 text-break comentario-ot'));
    const cobertura = elemento('details', undefined, 'contexto-ot');
    cobertura.append(elemento('summary', 'Garantía y contrato'), fichaDatos([
        ['Garantía', `${local <= equipo.garantiaHasta ? 'Vigente' : 'Vencida'} · ${fechaVisible(equipo.garantiaHasta)}`],
        ['Contrato', contrato ? `${vigencia} · ${fechaVisible(contrato.fechaInicio)} a ${fechaVisible(contrato.fechaVencimiento)}` : 'Sin contrato asociado'],
        ...(contrato ? [['Proveedor', contrato.proveedor]] : []),
        ...(vigencia === 'Vigente' ? [['Cobertura', contrato.cobertura], ['Exclusiones', contrato.exclusiones]] : [])
      ]));
    detalles.classList.add('contexto-ot');
    contenido.replaceChildren(identificacion, cobertura, detalles, descripcion);
    if (workflow.estaAtrasada(ot)) contenido.prepend(elemento('p', 'OT atrasada.', 'alert alert-warning'));

    async function guardar(accion, datos = {}) {
      if (guardando) return;
      guardando = cerrar.disabled = true;
      errorAccion.hidden = resultado.hidden = true;
      const controles = Array.from(contenido.querySelectorAll('button, input, select, textarea'))
        .filter(control => !control.disabled);
      controles.forEach(control => { control.disabled = true; });
      try {
        const actualizada = await store.actualizarOT(ot.id, {
          longitud: ot.historial.length, fecha: ot.historial.at(-1)?.fecha, revisionInforme: ot.revisionInforme
        }, accion, datos);
        abrirDetalle(actualizada, accion === 'guardarBorrador' ? 'Borrador guardado.'
          : accion === 'enviarInforme' ? 'Informe enviado a aprobación.' : 'Estado actualizado.');
        await actualizar().catch(mostrarError);
      } catch (error) {
        errorAccion.textContent = error.message;
        errorAccion.hidden = false;
        errorAccion.focus();
      } finally {
        controles.forEach(control => { control.disabled = false; });
        guardando = cerrar.disabled = false;
      }
    }

    if (['Asignada', 'En espera'].includes(ot.estado)) {
      const iniciar = ot.estado === 'Asignada';
      const boton = botonTecnico(iniciar ? 'Iniciar' : 'Reanudar', 'btn-primary');
      boton.addEventListener('click', () => guardar(iniciar ? 'iniciar' : 'reanudar'));
      contenido.append(boton);
    }
    if (ot.estado === 'En proceso') {
      const espera = elemento('details', undefined, 'border rounded p-2');
      const formulario = elemento('form', undefined, 'd-grid gap-2 mt-2');
      const motivo = campoTecnico(formulario, ['motivoEspera', 'Motivo de espera', workflow.motivosEspera]);
      const comentario = campoTecnico(formulario, ['comentario', 'Comentario obligatorio', 'textarea']);
      const poner = botonTecnico('Confirmar espera');
      poner.type = 'submit';
      formulario.append(poner);
      formulario.addEventListener('submit', evento => {
        evento.preventDefault();
        guardar('esperar', valoresTecnicos({ motivoEspera: motivo, comentario }));
      });
      espera.append(elemento('summary', 'Poner en espera'), formulario);
      descripcion.before(espera);
    }
    if (['En proceso', 'En espera'].includes(ot.estado)) {
      const catalogo = inventario.repuestos.filter(item => item.compatibilidad.split(';')
        .some(modelo => modelo.trim() === equipo.modelo));
      contenido.append(formularioInforme(ot, catalogo, pruebasPorFamilia.get(equipo.familia), tecnicos, guardar));
    } else if (ot.informe) {
      contenido.append(resumenInforme(ot.informe, usuarios, seccionOT));
    }
    if (!dialogo.open) dialogo.showModal();
  }

  function renderizar() {
    const texto = buscar.value.trim().toLocaleLowerCase('es-CL');
    const visibles = ordenes.filter(ot => {
      const equipo = equipos.get(ot.idActivo);
      return [ot.folio, ot.falla, equipo.idActivo, equipo.nombre, equipo.marca, equipo.modelo, equipo.serie]
        .some(campo => campo.toLocaleLowerCase('es-CL').includes(texto));
    });
    lista.replaceChildren(...visibles.map(ot => {
      const card = tarjeta(equipos.get(ot.idActivo), [ot], 'tecnico');
      const boton = botonTecnico('Ver OT', 'btn-primary mt-2');
      boton.setAttribute('aria-label', `Ver ${ot.folio}`);
      boton.addEventListener('click', () => abrirDetalle(ot));
      card.querySelector('.card-body').append(
        elemento('p', `${ot.prioridad} · ${workflow.estaAtrasada(ot) ? 'Atrasada' : 'En plazo'}`, 'mb-1'), boton);
      return card;
    }));
    estadoLista.textContent = visibles.length ? `${visibles.length} OT` : 'Sin OT asignadas para mostrar.';
  }

  const notificaciones = prepararNotificaciones(actualizar, ot =>
    ot.responsableId === usuario.id ? () => abrirDetalle(ot) : null);
  async function actualizar() {
    const demo = await store.obtenerDemo();
    ordenes = demo.ordenes.filter(ot => ot.responsableId === usuario.id && workflow.estaActiva(ot))
      .sort((a, b) => prioridades.indexOf(a.prioridad) - prioridades.indexOf(b.prioridad) ||
        a.limiteCierre.localeCompare(b.limiteCierre));
    renderizar();
    await notificaciones(demo);
  }

  dialogo.addEventListener('cancel', evento => {
    if (guardando) evento.preventDefault();
  });
  buscar.addEventListener('input', renderizar);
  await actualizar();
  buscar.disabled = false;
  store.alCambiarDatos(() => actualizar().catch(mostrarError));
}

prepararTecnico().catch(error => {
  estadoLista.textContent = '';
  mostrarError(error);
});
