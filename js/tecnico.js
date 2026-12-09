function botonTecnico(texto, clase = 'btn-outline-primary') {
  const boton = elemento('button', texto, `btn ${clase}`);
  boton.type = 'button';
  return boton;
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
  agregar.addEventListener('click', () => {
    insertar({}).querySelector('input, select').focus();
    bloque.dispatchEvent(new Event('input', { bubbles: true }));
  });
  return { bloque, agregar, leer: () => Array.from(registros.values(), registro => registro.leer()) };
}

function controlesInforme(contenedor, campos, datos) {
  return Object.fromEntries(campos.map(campo => [campo[0], campoTecnico(contenedor, campo, datos[campo[0]])]));
}

function fechaHoraLocalInforme(fecha) {
  const instante = new Date(Math.ceil(Date.parse(fecha) / 1000) * 1000);
  return new Date(instante.getTime() - instante.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

function camposInstrumento(fila, datos, nombreCatalogo) {
  const id = datos.id ?? crypto.randomUUID();
  const campos = elemento('div', undefined, 'row row-cols-1 row-cols-sm-2 g-2');
  const definiciones = nombreCatalogo
    ? informeTecnico.camposEquipo.filter(([campo]) => campo !== 'nombre')
    : informeTecnico.camposEquipo;
  const controles = controlesInforme(campos, definiciones, {
    ...datos, fechaCalibracion: datos.fechaCalibracion?.slice(0, 10),
    vencimientoCalibracion: datos.vencimientoCalibracion?.slice(0, 10)
  });
  fila.append(campos);
  const certificado = campoTecnico(fila,
    ['archivo', 'Certificado de calibración (JPG, PNG o PDF, hasta 2 MB)', 'file']);
  certificado.accept = 'image/jpeg,image/png,application/pdf';
  certificado.closest('label').classList.add('mt-2');
  if (datos.adjuntoId) fila.append(descargarCertificado(datos.adjuntoId, datos.nombreArchivo));
  return () => ({
    valores: {
      nombre: datos.nombre || nombreCatalogo,
      ...valoresTecnicos(controles),
      id,
      adjuntoId: datos.adjuntoId ?? null
    },
    archivo: certificado.files[0]
  });
}

function formularioSeguridad(guardada, leerInstrumentos, registroInstrumentos) {
  const { config, filas, evaluar } = seguridadElectrica;
  const inicial = guardada && typeof guardada === 'object' ? guardada : {
    aplica: ['Sí Aplica', 'Aprobada', 'Rechazada'].includes(guardada) ? true
      : ['No Aplica', 'No aplica'].includes(guardada) ? false : null
  };
  const bloque = elemento('div');
  const aplica = campoTecnico(bloque, ['aplica', 'Aplica', config.siNo],
    inicial.aplica == null ? '' : inicial.aplica ? 'Sí' : 'No');
  const motivo = campoTecnico(bloque, ['motivo', 'Motivo', 'textarea'], inicial.motivo);
  const aplicables = elemento('div');
  const clasificacion = elemento('div', undefined, 'row row-cols-1 row-cols-md-2 g-3');
  clasificacion.append(fichaDatos([['Norma', config.norma]]));
  const clase = campoTecnico(clasificacion, ['clase', 'Clase de protección', config.clases], inicial.clase);
  const parte = campoTecnico(clasificacion, ['parteAplicada', 'Parte aplicada', config.partes], inicial.parteAplicada);
  const cable = campoTecnico(clasificacion, ['cableDesmontable', 'Cable de red desmontable', config.siNo],
    inicial.cableDesmontable == null ? '' : inicial.cableDesmontable ? 'Sí' : 'No');
  const visual = elemento('div', undefined, 'row row-cols-1 row-cols-md-2 g-3');
  const inspeccion = controlesInforme(visual, Object.entries(config.inspeccion).map(([campo, titulo]) =>
    [campo, titulo, config.opcionesInspeccion]), inicial.inspeccion ?? {});
  const tabla = elemento('table', undefined, 'table table-bordered table-sm align-middle mb-1');
  tabla.setAttribute('aria-label', 'Mediciones de seguridad eléctrica');
  const encabezado = tabla.createTHead().insertRow();
  for (const texto of ['Parámetro', 'Condición', 'Unidad', 'Límite', 'Medido', 'Resultado']) {
    const columna = elemento('th', texto);
    columna.scope = 'col';
    encabezado.append(columna);
  }
  const cuerpo = tabla.createTBody();
  const tablaAdaptable = elemento('div', undefined, 'table-responsive');
  tablaAdaptable.append(tabla);
  const referencia = elemento('p', 'Valores de referencia de la IEC 60601-1; confirmar con la edición vigente.',
    'small text-body-secondary');
  const instrumentos = elemento('div');
  const instrumento = campoTecnico(instrumentos, ['instrumentoId', 'Analizador utilizado', []]);
  const etiquetaInstrumento = instrumento.closest('label');
  const aviso = elemento('p', 'Registra el analizador de seguridad eléctrica utilizado.', 'alert alert-warning mt-2');
  instrumentos.append(aviso);
  const resultado = elemento('output', undefined, 'fw-semibold');
  resultado.setAttribute('aria-live', 'polite');
  const observaciones = elemento('div', undefined, 'mt-3');
  const textoObservaciones = campoTecnico(observaciones, ['observaciones', 'Observaciones', 'textarea'], inicial.observaciones);
  aplicables.append(
    elemento('h5', 'Norma y clasificación', 'h6 mt-3'), clasificacion,
    elemento('h5', 'Inspección visual', 'h6 mt-3'), visual,
    elemento('h5', 'Mediciones', 'h6 mt-3'), tablaAdaptable, referencia,
    elemento('h5', 'Analizador de seguridad eléctrica', 'h6 mt-3'), registroInstrumentos, instrumentos
  );
  bloque.append(aplicables, elemento('h5', 'Resultado de seguridad eléctrica', 'h6 mt-3'), resultado, observaciones);
  let mediciones = [];
  let instrumentoId = inicial.instrumentoId ?? '';
  let opcionesAnteriores;

  function leeSiNo(control) {
    return control.value ? control.value === 'Sí' : null;
  }

  function leer() {
    return {
      aplica: leeSiNo(aplica), motivo: motivo.value.trim(), norma: config.norma,
      clase: clase.value, parteAplicada: parte.value, cableDesmontable: leeSiNo(cable),
      inspeccion: valoresTecnicos(inspeccion),
      mediciones: mediciones.map(({ fila, control }) => ({ ...fila, medido: control.value.trim() })),
      instrumentoId: instrumento.value || null, observaciones: textoObservaciones.value.trim()
    };
  }

  function mostrarResultado() {
    const evaluada = evaluar(leer());
    resultado.textContent = evaluada.resultado ?? 'Pendiente';
    textoObservaciones.required = evaluada.resultado === 'Rechazada';
    for (const [indice, item] of evaluada.mediciones.entries()) {
      mediciones[indice].resultado.textContent = item.cumple == null ? '—' : item.cumple ? 'Cumple' : 'No cumple';
    }
  }

  function mostrarFilas(anteriores = []) {
    cuerpo.replaceChildren();
    mediciones = filas(leer()).map((fila, indice) => {
      const renglon = cuerpo.insertRow();
      renglon.append(...[fila.parametro, fila.condicion, fila.unidad, fila.limite.toLocaleString('es-CL')]
        .map(valor => elemento('td', valor)));
      const entrada = renglon.insertCell();
      const control = elemento('input', undefined, 'form-control');
      control.type = 'text';
      control.inputMode = 'decimal';
      control.required = true;
      control.setAttribute('aria-label', `Medido: ${fila.parametro}, ${fila.condicion} (${fila.unidad})`);
      control.value = anteriores[indice]?.medido ?? '';
      entrada.append(control);
      return { fila, control, resultado: renglon.insertCell() };
    });
    mostrarResultado();
  }

  function actualizarInstrumentos() {
    const disponibles = leerInstrumentos().filter(item => item.id && item.nombre);
    const analizadores = disponibles.filter(item => item.indicePrueba == null);
    const automatico = analizadores.length === 1 ? analizadores[0].id : '';
    const opciones = disponibles.map(item => [item.id,
      `${item.nombre} · Certificado ${item.numeroCertificado || 'pendiente'} · Vence ${fechaVisible(item.vencimientoCalibracion)}`]);
    const firma = JSON.stringify(opciones);
    if (firma !== opcionesAnteriores) {
      instrumento.replaceChildren(new Option('Selecciona una opción', ''), ...opciones.map(([id, texto]) => new Option(texto, id)));
      opcionesAnteriores = firma;
    }
    instrumento.value = disponibles.some(item => item.id === instrumentoId) ? instrumentoId : automatico;
    etiquetaInstrumento.classList.toggle('d-none', !disponibles.length || (disponibles.length === 1 && Boolean(automatico)));
    instrumento.disabled = !disponibles.length;
    aviso.hidden = Boolean(disponibles.length);
  }

  function mostrarBloques() {
    const etiquetaMotivo = motivo.closest('label');
    etiquetaMotivo.classList.toggle('d-block', aplica.value === 'No');
    etiquetaMotivo.hidden = aplica.value !== 'No';
    motivo.required = aplica.value === 'No';
    aplicables.hidden = aplica.value !== 'Sí';
    const etiquetaCable = cable.closest('label');
    etiquetaCable.classList.toggle('d-block', clase.value === 'Clase I');
    etiquetaCable.hidden = clase.value !== 'Clase I';
    cable.required = aplica.value === 'Sí' && clase.value === 'Clase I';
    observaciones.hidden = !aplica.value;
  }
  for (const control of [aplica, clase, parte, cable]) {
    control.addEventListener('change', () => {
      mostrarBloques();
      mostrarFilas();
    });
  }
  instrumento.addEventListener('change', () => { instrumentoId = instrumento.value; });
  bloque.addEventListener('input', mostrarResultado);
  bloque.addEventListener('change', mostrarResultado);
  mostrarBloques();
  mostrarFilas(inicial.mediciones);
  return {
    bloque, leer, actualizarInstrumentos, aplica: () => aplica.value === 'Sí',
    sinInstrumentos: () => aplica.value === 'Sí' && instrumento.disabled
  };
}

const mensajeBorradorGuardado = 'Borrador guardado.';
const mensajeInformeEnviado = 'Informe enviado a aprobación.';

function formularioInforme(ot, catalogo, catalogoPruebas, tecnicos, guardar, borradorGuardado, cerrarDetalle) {
  const primerInicio = ot.historial.find(paso => paso.estadoNuevo === 'En proceso')?.fecha ?? ot.fechaApertura;
  const borrador = { ...(ot.borradorInforme ?? { fechaInicio: fechaHoraLocalInforme(primerInicio) }) };
  for (const campo of ['fechaInicio', 'fechaTermino']) {
    if (borrador[campo]?.endsWith('Z')) borrador[campo] = fechaHoraLocalInforme(borrador[campo]);
  }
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
  trabajos.agregar.classList.add('btn-sm');

  const equiposGuardados = borrador.equipoVerificacion ?? [];
  const seleccionAnterior = (borrador.pruebasCatalogo ?? []).map((prueba, indice) => ({
    ...prueba, instrumentos: equiposGuardados.filter(equipo => equipo.indicePrueba === indice)
  }));
  const pruebasDisponibles = new Map(seleccionAnterior.concat(catalogoPruebas).map(item => [item.prueba, item]));
  const pruebasCatalogo = grupoInforme(null, 'prueba', seleccionAnterior, (fila, datos) => {
    const selector = campoTecnico(fila, ['prueba', 'Prueba de verificación', [...pruebasDisponibles.keys()]], datos.prueba);
    const detalle = elemento('div', undefined, 'mt-2');
    const resultados = elemento('div', undefined, 'mt-3');
    const resultadoMedido = campoTecnico(resultados, ['resultadoMedido', 'Resultado medido', 'textarea'], datos.resultadoMedido);
    resultadoMedido.rows = 3;
    const cumplimiento = campoTecnico(resultados,
      ['cumplimiento', 'Cumplimiento', informeTecnico.opcionesCumplimiento], datos.cumplimiento);
    const etiquetaCumplimiento = cumplimiento.closest('label');
    etiquetaCumplimiento.classList.remove('d-block');
    etiquetaCumplimiento.classList.add('campo-diagnostico', 'mt-3');
    const instrumentos = elemento('div', undefined, 'mt-3');
    let leerInstrumentos = [];
    resultados.append(instrumentos);
    function mostrarPrueba() {
      const prueba = pruebasDisponibles.get(selector.value);
      detalle.replaceChildren(...(prueba ? [fichaPruebaCatalogo(prueba)] : []));
      resultados.hidden = !prueba;
    }
    function mostrarInstrumentos(anteriores = []) {
      const nombres = informeTecnico.nombresInstrumentos(pruebasDisponibles.get(selector.value)?.material);
      instrumentos.replaceChildren();
      if (nombres.length) instrumentos.append(elemento('h5', 'Identificación de Instrumento o Simulador', 'h6 mb-3'));
      leerInstrumentos = nombres.map((nombre, indice) => {
        const registro = elemento('fieldset', undefined, 'border rounded-3 p-3 mb-3');
        registro.append(elemento('legend', nombre, 'fs-6 fw-semibold'));
        const leer = camposInstrumento(registro, anteriores[indice] ?? {}, nombre);
        instrumentos.append(registro);
        return leer;
      });
    }
    selector.addEventListener('change', () => {
      resultadoMedido.value = '';
      cumplimiento.value = '';
      mostrarPrueba();
      mostrarInstrumentos();
    });
    mostrarPrueba();
    mostrarInstrumentos(datos.instrumentos);
    fila.append(detalle, resultados);
    return () => ({
      datos: {
        prueba: selector.value, resultadoMedido: resultadoMedido.value.trim(),
        cumplimiento: cumplimiento.value
      },
      instrumentos: leerInstrumentos.map(leer => leer())
    });
  }, 'Prueba');
  pruebasCatalogo.agregar.classList.add('btn-sm');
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

  const equiposAnteriores = equiposGuardados.filter(equipo => equipo.indicePrueba == null &&
    (equipo.adjuntoId || informeTecnico.camposEquipo.some(([campo]) => equipo[campo])));
  const nombreAnalizador = 'Analizador de seguridad eléctrica';
  const equiposSeguridad = grupoInforme(null, 'analizador',
    equiposAnteriores, (fila, datos) => camposInstrumento(fila, datos, nombreAnalizador), nombreAnalizador);
  function leerPruebas() {
    return pruebasCatalogo.leer().filter(item => item.datos.prueba);
  }
  function leerEquipos(pruebas = leerPruebas()) {
    const analizadores = seguridad.aplica() ? equiposSeguridad.leer().map((item, indice) => ({
      ...item, valores: { ...item.valores, nombre: `${nombreAnalizador} ${indice + 1}` }
    })) : [];
    return pruebas.flatMap(({ instrumentos }, indicePrueba) =>
      instrumentos.map(item => ({ ...item, valores: { ...item.valores, indicePrueba } })))
      .concat(analizadores);
  }

  const repuestos = grupoInforme('Registro de repuestos', 'repuesto', borrador.repuestos ?? [], (fila, datos) => {
    const codigo = campoTecnico(fila, ['codigo', 'Repuesto', catalogo.map(item => item.codigo)], datos.codigo);
    for (const opcion of Array.from(codigo.options).slice(1)) {
      const item = catalogo.find(repuesto => repuesto.codigo === opcion.value);
      opcion.textContent = `${item.codigo} · ${item.nombre} · Stock actual ${item.stockActual} · ${moneda.format(item.costoUnitario)}`;
    }
    const cantidad = campoTecnico(fila, ['cantidad', 'Cantidad', 'number'], datos.cantidad);
    cantidad.min = '1';
    cantidad.step = '1';
    return () => valoresTecnicos({ codigo, cantidad });
  });
  repuestos.agregar.classList.add('btn-sm');
  if (!catalogo.length) {
    repuestos.agregar.disabled = true;
    repuestos.bloque.append(elemento('p', 'Sin repuestos compatibles en el inventario.', 'mb-0 mt-2'));
  }
  const total = elemento('p', undefined, 'mt-3 mb-0');
  function actualizarCostos() {
    const filas = repuestos.leer();
    total.hidden = !filas.length;
    const insumos = filas.reduce((suma, fila) =>
      suma + (catalogo.find(item => item.codigo === fila.codigo)?.costoUnitario ?? 0) * (Number(fila.cantidad) || 0), 0);
    total.textContent = `Total de repuestos ${moneda.format(insumos)}`;
  }
  formulario.addEventListener('input', actualizarCostos);
  actualizarCostos();
  const veredicto = controles.veredicto.closest('label');
  for (const opcion of controles.veredicto.options) {
    if (opcion.value) opcion.textContent = informeTecnico.textoVeredicto(opcion.value);
  }
  veredicto.classList.remove('d-block');
  veredicto.classList.add('campo-diagnostico', 'mb-3');
  const observaciones = controles.observaciones.closest('label');
  controles.observaciones.rows = 4;
  const seguridad = formularioSeguridad(borrador.seguridadElectrica,
    () => leerEquipos().map(item => item.valores), equiposSeguridad.bloque);
  formulario.append(
    seccionOT('2. Diagnóstico técnico', diagnostico),
    seccionOT('3. Trabajos realizados', trabajos.bloque),
    seccionOT('4. Materiales y repuestos utilizados', repuestos.bloque, total),
    seccionOT('5. Verificación técnica y Seguridad',
      elemento('h4', 'Pruebas funcionales realizadas', 'h6 mb-3'),
      ...(pruebasDisponibles.size ? [pruebasCatalogo.bloque] : []),
      elemento('h4', 'Seguridad eléctrica', 'h6 mb-3'), seguridad.bloque),
    seccionOT('6. Tiempo de intervención', tiempos),
    seccionOT('7. Veredicto', veredicto, observaciones)
  );
  const acciones = elemento('div', undefined, 'd-flex flex-wrap justify-content-between gap-2');
  const cerrarInforme = botonTecnico('Cerrar detalle', 'btn-outline-secondary align-self-start');
  cerrarInforme.addEventListener('click', cerrarDetalle);
  const borradorBoton = botonTecnico('Guardar borrador');
  const enviar = botonTecnico('Enviar a aprobación', 'btn-primary');
  enviar.type = 'submit';
  function actualizarEnvio() {
    seguridad.actualizarInstrumentos();
    enviar.disabled = ot.estado !== 'En proceso' || seguridad.sinInstrumentos();
  }
  formulario.addEventListener('input', actualizarEnvio);
  formulario.addEventListener('change', actualizarEnvio);
  actualizarEnvio();
  const accionesInforme = elemento('div', undefined, 'd-flex flex-wrap justify-content-end gap-2 ms-auto');
  const confirmacion = elemento('p', mensajeBorradorGuardado, 'small text-success text-end mb-2');
  confirmacion.hidden = !borradorGuardado;
  function limpiarConfirmacion() {
    confirmacion.hidden = true;
  }
  formulario.addEventListener('input', limpiarConfirmacion);
  formulario.addEventListener('change', limpiarConfirmacion);
  accionesInforme.append(borradorBoton, enviar);
  acciones.append(cerrarInforme, accionesInforme);
  formulario.append(confirmacion, acciones);

  function datosInforme() {
    const pruebas = leerPruebas();
    const datosSeguridad = seguridad.leer();
    const evaluacion = seguridadElectrica.evaluar(datosSeguridad);
    const verificaciones = leerEquipos(pruebas);
    return {
      informe: {
        ...valoresTecnicos(controles),
        ...(borrador.pruebas ? { pruebas: borrador.pruebas, verificacionFuncional: borrador.verificacionFuncional } : {}),
        ...(borrador.mediciones?.length ? { mediciones: borrador.mediciones } : {}),
        detalleCausa: detalleCausa.disabled ? '' : detalleCausa.value.trim(),
        trabajos: trabajos.leer(),
        seguridadElectrica: { ...evaluacion, mediciones: evaluacion.mediciones.map((fila, indice) =>
          ({ ...fila, medido: datosSeguridad.mediciones[indice].medido })) },
        pruebasCatalogo: pruebas.map(item => item.datos),
        equipoVerificacion: verificaciones.map(item => item.valores),
        repuestos: repuestos.leer()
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
      const nota = [paso.motivoDevolucion, paso.motivoEspera, paso.comentario].filter(Boolean).join(' · ');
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
    const descripcion = seccionFallaReportada(ot);
    const cobertura = elemento('details', undefined, 'contexto-ot');
    cobertura.append(elemento('summary', 'Garantía y contrato'), fichaDatos([
        ['Garantía', `${local <= equipo.garantiaHasta ? 'Vigente' : 'Vencida'} · ${fechaVisible(equipo.garantiaHasta)}`],
        ['Contrato', contrato ? `${vigencia} · ${fechaVisible(contrato.fechaInicio)} a ${fechaVisible(contrato.fechaVencimiento)}` : 'Sin contrato asociado'],
        ...(contrato ? [['Proveedor', contrato.proveedor]] : []),
        ...(vigencia === 'Vigente' ? [['Cobertura', contrato.cobertura], ['Exclusiones', contrato.exclusiones]] : [])
      ]));
    detalles.classList.add('contexto-ot');
    contenido.replaceChildren(identificacion, cobertura, detalles, descripcion);
    const excepcionProveedor = workflow.ultimaExcepcionProveedor(ot);
    if (excepcionProveedor) {
      const aviso = elemento('div', undefined, 'alert alert-warning');
      aviso.append(elemento('h3', 'El proveedor no cubre esta OT', 'h6'),
        elemento('p', excepcionProveedor.motivo, 'mb-0 text-break'));
      descripcion.before(aviso);
    }
    const ultimoCambio = ot.historial.findLast(paso => ['devolver', 'enviarInforme', 'recepcionar'].includes(paso.accion));
    if (ultimoCambio?.accion === 'devolver' || (ultimoCambio?.accion === 'recepcionar' && ultimoCambio.conforme === false)) {
      const aviso = elemento('div', undefined, 'alert alert-warning');
      aviso.append(elemento('h3', ultimoCambio.accion === 'devolver' ? 'Devolución de jefatura' : 'Recepción no conforme', 'h6'));
      if (ultimoCambio.motivoDevolucion) aviso.append(elemento('p', ultimoCambio.motivoDevolucion, 'mb-1 text-break'));
      aviso.append(elemento('p', ultimoCambio.comentario, 'mb-0 text-break comentario-ot'));
      descripcion.before(aviso);
    }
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
        abrirDetalle({ ...actualizada, repuestosDisponibles: ot.repuestosDisponibles }, accion === 'guardarBorrador' ? mensajeBorradorGuardado
          : accion === 'enviarInforme' ? mensajeInformeEnviado : 'Estado actualizado.');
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
      const catalogo = ot.repuestosDisponibles ?? [];
      contenido.append(formularioInforme(ot, catalogo, pruebasPorFamilia.get(equipo.familia), tecnicos, guardar,
        mensaje === mensajeBorradorGuardado, () => cerrar.click()));
    } else if (ot.informe) {
      const cerrarInforme = botonTecnico('Cerrar detalle', 'btn-outline-secondary align-self-start');
      cerrarInforme.addEventListener('click', () => cerrar.click());
      contenido.append(resumenInforme(ot.informe, usuarios));
      if (mensaje === mensajeInformeEnviado) {
        contenido.append(elemento('p', mensaje, 'small text-success mb-2'));
      }
      contenido.append(cerrarInforme);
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
  prepararConexionRepositorio(actualizar);
  buscar.disabled = false;
  store.alCambiarDatos(() => actualizar().catch(mostrarError));
}

prepararTecnico().catch(error => {
  estadoLista.textContent = '';
  mostrarError(error);
});
