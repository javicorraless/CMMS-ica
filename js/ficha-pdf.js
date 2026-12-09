async function generarFichaPDF(ot, inventario, anteriores, usuarios, enlaceAdjunto, vistaProveedor) {
  const generar = vista => componerFichaPDF(ot, inventario, anteriores, usuarios, enlaceAdjunto, vista);
  if (vistaProveedor?.tipo !== 'application/pdf') return generar(vistaProveedor).bytes;
  const biblioteca = window.PDFLib?.PDFDocument;
  if (!biblioteca) return generar().bytes;
  try {
    const { bytes, paginaProveedor } = generar(vistaProveedor);
    const fichaProveedor = await biblioteca.load(bytes, { updateMetadata: false });
    const [primeraPagina] = await fichaProveedor.embedPdf(vistaProveedor.bytes, [0]);
    const pagina = fichaProveedor.getPage(paginaProveedor - 1);
    const margen = 15 * 72 / 25.4;
    const altoDisponible = 223 * 72 / 25.4;
    const escala = Math.min((pagina.getWidth() - 2 * margen) / primeraPagina.width, altoDisponible / primeraPagina.height);
    pagina.drawPage(primeraPagina, {
      x: (pagina.getWidth() - primeraPagina.width * escala) / 2,
      y: pagina.getHeight() - 50 * 72 / 25.4 - primeraPagina.height * escala,
      xScale: escala, yScale: escala
    });
    return await fichaProveedor.save();
  } catch {
    // La ficha conserva el enlace cuando el original no admite una vista previa.
    return generar().bytes;
  }
}

function componerFichaPDF(ot, inventario, anteriores, usuarios, enlaceAdjunto, vistaProveedor) {
  if (!window.jspdf?.jsPDF) throw new Error('No se pudo cargar la biblioteca PDF. Recarga antes de guardar en GitHub.');
  const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
  const equipo = inventario.equipos.find(item => item.idActivo === ot.idActivo);
  const contrato = inventario.contratos.find(item => item.idContrato === equipo.idContrato);
  const nombres = new Map(usuarios.map(usuario => [usuario.id, usuario.nombre]));
  const fecha = valor => valor ? new Date(valor).toLocaleString('es-CL', { hour12: false }) : 'Sin registro';
  const clp = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' });
  const duracion = ms => `${Math.floor(ms / 86400000)} d ${Math.floor(ms / 3600000) % 24} h ${Math.floor(ms / 60000) % 60} min`;
  const margen = 15;
  const ancho = 180;
  const fondo = 278;
  const azul = '#183554';
  const tinta = '#243548';
  let y;
  let numeroSeccion = 0;
  let paginaProveedor;

  function iniciarPagina() {
    pdf.setFillColor(azul);
    pdf.rect(0, 0, 210, 26, 'F');
    pdf.setTextColor('#ffffff');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(15);
    pdf.text(`Orden de trabajo · ${ot.folio}`, margen, 12);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.text('Hospital San Gabriel · Mantenimiento correctivo', margen, 19);
    pdf.text(ot.estado, 195, 12, { align: 'right' });
    pdf.setTextColor(tinta);
    y = 33;
  }

  function espacio(alto) {
    if (y + alto <= fondo) return;
    pdf.addPage();
    iniciarPagina();
  }

  function texto(valor) {
    return valor == null || valor === '' ? 'Sin registro' : String(valor);
  }

  function estilo(tamaño, negrita = false, color = tinta) {
    pdf.setFont('helvetica', negrita ? 'bold' : 'normal');
    pdf.setFontSize(tamaño);
    pdf.setTextColor(color);
  }

  function seccion(titulo) {
    espacio(24);
    y += 3;
    pdf.setFillColor('#e6edf5');
    pdf.rect(margen, y, ancho, 9, 'F');
    estilo(11, true, azul);
    pdf.text(`${++numeroSeccion}. ${titulo}`, margen + 3, y + 6);
    y += 11;
  }

  function subtitulo(titulo) {
    espacio(25);
    estilo(10, true, azul);
    pdf.text(titulo, margen, y + 5);
    y += 8;
  }

  function campo(etiqueta, valor) {
    estilo(9, true);
    const rotulo = pdf.splitTextToSize(etiqueta, 44);
    estilo(9);
    const contenido = pdf.splitTextToSize(texto(valor), 130);
    const cantidad = Math.max(rotulo.length, contenido.length);
    espacio(4 * Math.min(cantidad, 3) + 2);
    for (let indice = 0; indice < cantidad; indice++) {
      espacio(4);
      estilo(9, true);
      if (rotulo[indice]) pdf.text(rotulo[indice], margen, y + 3);
      estilo(9);
      if (contenido[indice]) pdf.text(contenido[indice], margen + 48, y + 3);
      y += 4;
    }
    y += 1.5;
  }

  function tabla(columnas, filas) {
    function imprimir(celdas, alto, cabecera, sombreada) {
      pdf.setFillColor(cabecera ? azul : sombreada ? '#f0f4f8' : '#ffffff');
      pdf.rect(margen, y, ancho, alto, 'F');
      estilo(8.5, cabecera, cabecera ? '#ffffff' : tinta);
      let x = margen;
      columnas.forEach(([, anchoColumna], indice) => {
        if (celdas[indice].length) pdf.text(celdas[indice], x + 2, y + 4, { lineHeightFactor: 1.25 });
        x += anchoColumna;
      });
      y += alto;
    }
    estilo(8.5, true);
    const etiquetas = columnas.map(([titulo, anchoColumna]) => pdf.splitTextToSize(titulo, anchoColumna - 4));
    const altoCabecera = 4 + 4 * Math.max(...etiquetas.map(lineas => lineas.length));
    espacio(altoCabecera + 8);
    imprimir(etiquetas, altoCabecera, true);
    filas.forEach((fila, indice) => {
      estilo(8.5);
      const celdas = fila.map((valor, columna) => pdf.splitTextToSize(texto(valor), columnas[columna][1] - 4));
      const cantidad = Math.max(...celdas.map(lineas => lineas.length));
      for (let inicio = 0; inicio < cantidad;) {
        const altoMinimo = 4 + 4 * Math.min(cantidad - inicio, 3);
        if (y + altoMinimo > fondo) {
          espacio(altoMinimo);
          imprimir(etiquetas, altoCabecera, true);
        }
        const disponibles = Math.floor((fondo - y - 4) / 4);
        const fin = Math.min(inicio + disponibles, cantidad);
        imprimir(celdas.map(lineas => lineas.slice(inicio, fin)), 4 + (fin - inicio) * 4, false, indice % 2 === 0);
        inicio = fin;
      }
    });
    y += 3;
  }

  function firma(registro) {
    if (!registro.imagen) return;
    espacio(30);
    const tamaño = pdf.getImageProperties(registro.imagen);
    const factor = Math.min(72 / tamaño.width, 26 / tamaño.height);
    pdf.addImage(registro.imagen, 'PNG', margen + 48, y, tamaño.width * factor, tamaño.height * factor);
    y += tamaño.height * factor + 5;
  }

  function documentoProveedor(registro) {
    const adjunto = ot.adjuntosRepositorio?.find(item => item.id === registro.adjuntoId);
    if (adjunto) {
      espacio(7);
      estilo(9, false, '#235987');
      pdf.textWithLink('Abrir documento del proveedor en GitHub', margen + 48, y + 3, { url: enlaceAdjunto(adjunto) });
      y += 6;
    } else if (registro.nombreArchivo) campo('Documento del proveedor', registro.nombreArchivo);
  }

  function mostrarVistaProveedor() {
    if (!vistaProveedor) return;
    if (vistaProveedor.tipo === 'application/pdf') {
      pdf.addPage();
      iniciarPagina();
      subtitulo('Informe del proveedor · Primera página del documento');
      paginaProveedor = pdf.getNumberOfPages();
      y = fondo;
      return;
    }
    const { bytes, tipo } = vistaProveedor;
    const formato = tipo === 'image/png' ? 'PNG' : 'JPEG';
    try {
      const tamaño = pdf.getImageProperties(bytes);
      if (!tamaño.width || !tamaño.height) return;
      const factor = Math.min(ancho / tamaño.width, 138 / tamaño.height);
      const anchoImagen = tamaño.width * factor;
      const altoImagen = tamaño.height * factor;
      if (y + altoImagen + 5 > fondo) {
        espacio(altoImagen + 5);
        subtitulo('Informe del proveedor (imagen)');
      }
      pdf.addImage(bytes, formato, margen + (ancho - anchoImagen) / 2, y, anchoImagen, altoImagen);
      y += altoImagen + 5;
    } catch {
      // El enlace al documento original permanece disponible.
    }
  }

  iniciarPagina();
  seccion('Solicitud y equipo');
  campo('Apertura', fecha(ot.fechaApertura));
  campo('Solicitante', nombres.get(ot.solicitanteId));
  campo('Servicio', equipo.servicio);
  campo('Equipo', `${equipo.nombre} · ${equipo.marca} ${equipo.modelo} · Serie ${equipo.serie}`);
  campo('Activo y criticidad', `${equipo.idActivo} · ${equipo.criticidad}`);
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
    .map(item => `${item.folio}: ${item.falla} (${workflow.informeVigente(item)?.veredicto ?? item.estado})`);
  campo('Antecedentes', antecedentes.length ? antecedentes.join(' · ') : 'Sin OT anteriores');

  seccion('Falla reportada por el usuario');
  campo('Falla', ot.falla);
  campo('Comentario del servicio', ot.comentario);

  if (ot.gestionesProveedor?.length || ot.informeProveedor) {
    seccion('Gestión con el proveedor');
    for (const gestion of ot.gestionesProveedor ?? []) {
      subtitulo(gestion.tipo);
      campo('Fecha y responsable', `${fecha(gestion.fecha)} · ${nombres.get(gestion.usuarioId) ?? gestion.usuarioId}`);
      for (const [etiqueta, valor] of [['Proveedor contactado', gestion.proveedor],
        [gestion.proveedor ? 'Contacto del proveedor' : 'Persona contactada', gestion.contacto], ['N° de caso', gestion.numeroCaso],
        ['Motivo', gestion.motivo], ['Comentario', gestion.comentario]]) {
        if (valor) campo(etiqueta, valor);
      }
      if (gestion.adjuntoId !== ot.informeProveedor?.adjuntoId) documentoProveedor(gestion);
    }
    if (ot.informeProveedor) {
      const informe = ot.informeProveedor;
      subtitulo(`${numeroSeccion}.1. Informe del proveedor`);
      campo('Fecha y hora de entrega', fecha(informe.fechaEntrega));
      if (informe.numero) campo('N° de informe u orden', informe.numero);
      if (informe.trabajo) campo('Trabajo realizado', informe.trabajo);
      if (informe.veredicto) campo('Veredicto', informe.veredicto);
      if (informe.observaciones) campo('Observaciones', informe.observaciones);
      documentoProveedor(informe);
      mostrarVistaProveedor();
    }
  }

  if (ot.informe && !workflow.rutaProveedor(ot)) {
    const informe = ot.informe;
    seccion('Informe técnico');
    campo('Diagnóstico', informe.diagnostico);
    campo('Causa', [informe.causa, informe.detalleCausa].filter(Boolean).join(' · '));
    if (informe.trabajos?.length || informe.tareas) subtitulo('Trabajos realizados');
    for (const trabajo of informe.trabajos ?? []) campo('Trabajo', `${trabajo.descripcion} · ${nombres.get(trabajo.ejecutadoPor) ?? trabajo.ejecutadoPor}`);
    if (informe.tareas) campo('Tareas', informe.tareas);
    if (informe.repuestos?.length) {
      subtitulo('Materiales y repuestos utilizados');
      tabla([['Código', 35], ['Repuesto', 90], ['Cantidad', 22], ['Costo', 33]],
        informe.repuestos.map(item => [item.codigo, item.nombre, item.cantidad, clp.format(item.costo)]));
    }
    if (informe.costos?.repuestos != null) campo('Total de repuestos', clp.format(informe.costos.repuestos));
    for (const [indice, prueba] of (informe.pruebasCatalogo ?? []).entries()) {
      subtitulo(`Prueba funcional ${indice + 1}`);
      campo('Prueba de verificación', prueba.prueba);
      campo('Simulador o material', prueba.material);
      if (prueba.valores) campo('Criterio', prueba.valores);
      if (prueba.referencia) campo('Referencia', prueba.referencia);
      campo('Resultado medido', prueba.resultadoMedido);
      campo('Cumplimiento', prueba.cumplimiento);
    }
    if (informe.pruebas) campo('Pruebas funcionales', informe.pruebas);
    const seguridad = informe.seguridadElectrica;
    if (seguridad && typeof seguridad === 'object') {
      subtitulo('Seguridad eléctrica');
      campo('Resultado', seguridad.resultado);
      if (seguridad.aplica !== false) {
        campo('Norma y clasificación', [seguridad.norma, seguridad.clase, seguridad.parteAplicada].filter(Boolean).join(' · '));
      }
      if (seguridad.motivo) campo('Motivo', seguridad.motivo);
      for (const [clave, valor] of Object.entries(seguridad.inspeccion ?? {})) campo(seguridadElectrica.config.inspeccion[clave], valor);
      if (seguridad.mediciones?.length) {
        tabla([['Parámetro', 54], ['Condición', 43], ['Medido', 25], ['Límite', 25], ['Resultado', 33]],
          seguridad.mediciones.map(medida => {
            const unidad = medida.unidad === 'Ω' ? 'ohm' : medida.unidad;
            return [medida.parametro, medida.condicion, `${texto(medida.medido)} ${unidad}`,
              `${texto(medida.limite)} ${unidad}`,
              medida.cumple == null ? 'Sin registro' : medida.cumple ? 'Cumple' : 'No cumple'];
          }));
      }
      if (seguridad.observaciones) campo('Observaciones de seguridad', seguridad.observaciones);
      if (seguridad.cableDesmontable != null) campo('Cable desmontable', seguridad.cableDesmontable ? 'Sí' : 'No');
      if (seguridad.instrumentoId) campo('Analizador utilizado',
        informe.equipoVerificacion?.find(item => item.id === seguridad.instrumentoId)?.nombre);
    } else if (seguridad) campo('Seguridad eléctrica', seguridad);
    if (informe.equipoVerificacion?.length) subtitulo('Instrumentos y certificados de calibración');
    for (const instrumento of informe.equipoVerificacion ?? []) {
      campo('Instrumento', `${instrumento.nombre} · ${instrumento.marca} ${instrumento.modelo} · Serie ${instrumento.serie}`);
      campo('Calibración', `${instrumento.numeroCertificado} · ${instrumento.fechaCalibracion} a ${instrumento.vencimientoCalibracion}`);
      const adjunto = ot.adjuntosRepositorio?.find(item => item.id === instrumento.adjuntoId);
      if (adjunto) {
        espacio(7);
        estilo(9, false, '#235987');
        pdf.textWithLink('Abrir certificado de calibración en GitHub', margen + 48, y + 3, { url: enlaceAdjunto(adjunto) });
        y += 5;
      }
    }
    subtitulo('Tiempo de intervención');
    campo('Inicio', fecha(informe.fechaInicio));
    campo('Término', fecha(informe.fechaTermino));
    campo('Horas-hombre', informe.horasHombre);
    subtitulo('Veredicto');
    campo('Veredicto', informe.veredicto);
    campo('Observaciones', informe.observaciones);
  }

  for (const registro of ot.liberaciones ?? []) {
    espacio(76);
    seccion('Liberación firmada');
    campo('Jefatura', registro.nombre);
    campo('Fecha', fecha(registro.fecha));
    campo('Declaración', registro.declaracion);
    if (registro.veredicto) campo('Veredicto de liberación', registro.veredicto);
    firma(registro);
  }
  for (const registro of ot.recepciones ?? []) {
    espacio(66);
    seccion(registro.conforme ? 'Recepción conforme' : 'Recepción no conforme');
    campo('Fecha y receptor', `${fecha(registro.fecha)} · ${registro.nombreReceptor} · ${registro.cargo}`);
    if (registro.comentario) campo('Motivo', registro.comentario);
    firma(registro);
  }
  espacio(30);
  seccion('Historial y tiempos por etapa');
  const acciones = { abrir: 'Apertura', asignar: 'Asignación', iniciar: 'Inicio', enviarInforme: 'Envío a aprobación',
    liberar: 'Liberación', recepcionar: 'Recepción', devolver: 'Devolución', esperar: 'En espera',
    reanudar: 'Reanudación', condicion: 'Condición de uso',
    proveedorACargo: 'El proveedor se hace cargo', proveedorNoCubre: 'El proveedor no cubre',
    informeProveedor: 'Informe del proveedor', proveedorNoInterviene: 'El proveedor no interviene' };
  if (ot.historial.length) tabla([['Fecha y hora', 40], ['Usuario', 38], ['Movimiento y detalle', 102]],
    ot.historial.map(paso => [
      fecha(paso.fecha), nombres.get(paso.usuarioId) ?? paso.usuarioId,
      [acciones[paso.accion] ?? paso.accion, paso.estadoNuevo, nombres.get(paso.responsableId),
        paso.prioridad, paso.condicionUso, paso.motivoDevolucion, paso.motivoEspera, paso.motivoProveedor,
        paso.comentario, paso.indicacionesUso].filter(Boolean).join(' · ')
    ]));
  const tiempos = workflow.resumenTiempos(ot);
  tabla([['Etapa', 110], ['Duración', 70]], tiempos.filas.map(([titulo, minutos]) => [titulo, duracion(minutos * 60000)]));
  campo(ot.fechaCierre ? 'Tiempo total' : 'Tiempo transcurrido', duracion(tiempos.total * 60000));
  if (ot.fechaCierre) campo('Cierre', fecha(ot.fechaCierre));
  const paginas = pdf.getNumberOfPages();
  for (let pagina = 1; pagina <= paginas; pagina++) {
    pdf.setPage(pagina);
    pdf.setDrawColor('#c6d3e1');
    pdf.line(margen, 284, margen + ancho, 284);
    estilo(8);
    pdf.text(ot.folio, margen, 289);
    pdf.text(`Página ${pagina} de ${paginas}`, margen + ancho, 289, { align: 'right' });
  }
  return { bytes: new Uint8Array(pdf.output('arraybuffer')), paginaProveedor };
}
