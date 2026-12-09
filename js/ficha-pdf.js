function generarFichaPDF(ot, inventario, anteriores, usuarios, enlaceAdjunto) {
  if (!window.jspdf?.jsPDF) throw new Error('No se pudo cargar la biblioteca PDF. Recarga antes de guardar en GitHub.');
  const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const equipo = inventario.equipos.find(item => item.idActivo === ot.idActivo);
  const contrato = inventario.contratos.find(item => item.idContrato === equipo.idContrato);
  const nombres = new Map(usuarios.map(usuario => [usuario.id, usuario.nombre]));
  const fecha = valor => valor ? new Date(valor).toLocaleString('es-CL') : 'Sin registro';
  const clp = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' });
  const duracion = ms => `${Math.floor(ms / 86400000)} d ${Math.floor(ms / 3600000) % 24} h ${Math.floor(ms / 60000) % 60} min`;
  let y = 17;

  function espacio(alto) {
    if (y + alto > 282) {
      pdf.addPage();
      y = 17;
    }
  }

  function lineas(texto, tamaño = 10, negrita = false) {
    pdf.setFont('helvetica', negrita ? 'bold' : 'normal');
    pdf.setFontSize(tamaño);
    for (const linea of pdf.splitTextToSize(String(texto), 180)) {
      espacio(5);
      pdf.text(linea, 15, y);
      y += 5;
    }
  }

  function seccion(titulo) {
    espacio(15);
    y += 4;
    lineas(titulo, 12, true);
  }

  function campo(etiqueta, valor) {
    lineas(`${etiqueta}: ${valor === null || valor === undefined || valor === '' ? 'Sin registro' : valor}`);
  }

  function firma(registro) {
    if (!registro.imagen) return;
    espacio(30);
    const tamaño = pdf.getImageProperties(registro.imagen);
    const factor = Math.min(72 / tamaño.width, 26 / tamaño.height);
    pdf.addImage(registro.imagen, 'PNG', 15, y, tamaño.width * factor, tamaño.height * factor);
    y += tamaño.height * factor + 5;
  }

  lineas(`${ot.folio} | ${ot.estado}`, 17, true);
  lineas('Hospital San Gabriel · Mantenimiento correctivo', 11);
  seccion('Solicitud y equipo');
  campo('Apertura', fecha(ot.fechaApertura));
  campo('Solicitante', nombres.get(ot.solicitanteId));
  campo('Servicio', equipo.servicio);
  campo('Equipo', `${equipo.nombre} · ${equipo.marca} ${equipo.modelo} · Serie ${equipo.serie}`);
  campo('Activo y criticidad', `${equipo.idActivo} · ${equipo.criticidad}`);
  campo('Falla', ot.falla);
  campo('Comentario', ot.comentario);
  campo('Prioridad', ot.prioridad);
  campo('Condición de uso', ot.condicionUso);
  campo('Indicaciones de uso', ot.indicacionesUso);
  const condicion = ot.historial.findLast(paso => paso.accion === 'condicion');
  if (condicion) campo('Decisión de uso', `${fecha(condicion.fecha)} · ${condicion.comentario}`);
  campo('Garantía al abrir', ot.enGarantia ? `Sí · ${equipo.proveedor ?? 'Proveedor sin registrar'} · hasta ${equipo.garantiaHasta}` : 'No');
  campo('Contrato asociado', contrato ? `${contrato.idContrato} · ${contrato.proveedor}` : 'Sin contrato');
  campo('Responsable', nombres.get(ot.responsableId));
  campo('Asignación', fecha(ot.historial.findLast(paso => paso.accion === 'asignar')?.fecha));
  const antecedentes = anteriores.filter(item => item.idActivo === ot.idActivo && item.id !== ot.id)
    .map(item => `${item.folio}: ${item.falla} (${item.informe?.veredicto ?? item.estado})`);
  campo('Antecedentes', antecedentes.length ? antecedentes.join(' · ') : 'Sin OT anteriores');

  if (ot.informe) {
    const informe = ot.informe;
    seccion('Informe técnico');
    campo('Diagnóstico', informe.diagnostico);
    campo('Causa', [informe.causa, informe.detalleCausa].filter(Boolean).join(' · '));
    for (const trabajo of informe.trabajos ?? []) campo('Trabajo', `${trabajo.descripcion} · ${nombres.get(trabajo.ejecutadoPor) ?? trabajo.ejecutadoPor}`);
    if (informe.tareas) campo('Tareas', informe.tareas);
    for (const repuesto of informe.repuestos ?? []) campo('Repuesto', `${repuesto.codigo} · ${repuesto.nombre} × ${repuesto.cantidad} · ${clp.format(repuesto.costo)}`);
    if (informe.costos?.repuestos != null) campo('Total de repuestos', clp.format(informe.costos.repuestos));
    for (const prueba of informe.pruebasCatalogo ?? []) {
      campo('Prueba', prueba.prueba);
      campo('Simulador o material', prueba.material);
      campo('Criterio y referencia', [prueba.valores, prueba.referencia].filter(Boolean).join(' · '));
      campo('Resultado medido', prueba.resultadoMedido);
      campo('Cumplimiento', prueba.cumplimiento);
    }
    if (informe.pruebas) campo('Pruebas funcionales', informe.pruebas);
    const seguridad = informe.seguridadElectrica;
    if (seguridad && typeof seguridad === 'object') {
      campo('Seguridad eléctrica', [seguridad.norma, seguridad.resultado, seguridad.clase, seguridad.parteAplicada].filter(Boolean).join(' · '));
      if (seguridad.motivo) campo('Motivo', seguridad.motivo);
      for (const [clave, valor] of Object.entries(seguridad.inspeccion ?? {})) campo(seguridadElectrica.config.inspeccion[clave], valor);
      for (const medida of seguridad.mediciones ?? []) campo(medida.parametro,
        `${medida.condicion} · ${medida.medido} ${medida.unidad} · límite ${medida.limite} · ${medida.cumple ? 'Cumple' : 'No cumple'}`);
      if (seguridad.observaciones) campo('Observaciones de seguridad', seguridad.observaciones);
      if (seguridad.cableDesmontable != null) campo('Cable desmontable', seguridad.cableDesmontable ? 'Sí' : 'No');
      if (seguridad.instrumentoId) campo('Instrumento de seguridad',
        informe.equipoVerificacion.find(item => item.id === seguridad.instrumentoId)?.nombre);
    } else if (seguridad) campo('Seguridad eléctrica', seguridad);
    for (const instrumento of informe.equipoVerificacion ?? []) {
      campo('Instrumento', `${instrumento.nombre} · ${instrumento.marca} ${instrumento.modelo} · Serie ${instrumento.serie}`);
      campo('Calibración', `${instrumento.numeroCertificado} · ${instrumento.fechaCalibracion} a ${instrumento.vencimientoCalibracion}`);
      const adjunto = ot.adjuntosRepositorio.find(item => item.id === instrumento.adjuntoId);
      if (adjunto) {
        espacio(7);
        pdf.textWithLink('Abrir certificado de calibración en GitHub', 15, y, { url: enlaceAdjunto(adjunto) });
        y += 5;
      }
    }
    campo('Intervalo de intervención', `${fecha(informe.fechaInicio)} a ${fecha(informe.fechaTermino)}`);
    campo('Horas-hombre', informe.horasHombre);
    campo('Veredicto', informe.veredicto);
    campo('Observaciones', informe.observaciones);
  }

  for (const registro of ot.liberaciones ?? []) {
    seccion('Liberación firmada');
    campo('Jefatura', registro.nombre);
    campo('Fecha', fecha(registro.fecha));
    campo('Declaración', registro.declaracion);
    firma(registro);
  }
  for (const registro of ot.recepciones ?? []) {
    seccion(registro.conforme ? 'Recepción conforme' : 'Recepción no conforme');
    campo('Fecha y receptor', `${fecha(registro.fecha)} · ${registro.nombreReceptor} · ${registro.cargo}`);
    if (registro.comentario) campo('Motivo', registro.comentario);
    firma(registro);
  }
  seccion('Historial y tiempos por etapa');
  for (const paso of ot.historial) lineas([
    fecha(paso.fecha), nombres.get(paso.usuarioId), paso.accion, paso.estadoNuevo,
    paso.responsableId && nombres.get(paso.responsableId), paso.prioridad, paso.condicionUso,
    paso.motivoDevolucion, paso.motivoEspera, paso.comentario, paso.indicacionesUso
  ].filter(Boolean).join(' · '));
  const tiempos = workflow.tiemposPorEstado(ot);
  const etapas = { Abierta: 'Asignación', Asignada: 'Inicio', 'En proceso': 'Trabajo', 'En espera': 'Espera',
    'Por aprobar': 'Aprobación', 'Por recepcionar': 'Recepción' };
  for (const [estado, titulo] of Object.entries(etapas)) campo(titulo, duracion(tiempos[estado] ?? 0));
  campo(ot.fechaCierre ? 'Tiempo total' : 'Tiempo transcurrido', duracion(Object.values(tiempos).reduce((suma, ms) => suma + ms, 0)));
  if (ot.fechaCierre) campo('Cierre', fecha(ot.fechaCierre));
  return new Uint8Array(pdf.output('arraybuffer'));
}
