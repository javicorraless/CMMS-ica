async function prepararJefatura() {
  if (!await exigirRol('jefe')) return;
  const nav = document.querySelector('#vistas-jefatura');
  const filtros = document.querySelector('#filtros-ot');
  const panelOrdenes = document.querySelector('#ordenes-jefatura');
  const panelTecnicos = document.querySelector('#tecnicos-jefatura');
  const panelRepuestos = document.querySelector('#repuestos-jefatura');
  const panelMovimientos = document.querySelector('#movimientos-jefatura');
  const panelContratos = document.querySelector('#contratos-jefatura');
  const buscarRepuestos = document.querySelector('#buscar-repuestos');
  const filtrosRepuestos = document.querySelector('#filtros-repuestos');
  const buscarContratos = document.querySelector('#buscar-contratos');
  const detalle = document.querySelector('#detalle-ot');
  const filas = document.querySelector('#filas-ot');
  const resultado = document.querySelector('#resultado-jefatura');
  const dialogo = document.querySelector('#accion-jefatura');
  const formulario = document.querySelector('#form-accion');
  const campos = document.querySelector('#campos-accion');
  const errorAccion = document.querySelector('#error-accion');
  const guardar = document.querySelector('#guardar-accion');
  const cancelar = document.querySelector('#cancelar-accion');
  const notificaciones = prepararNotificaciones(actualizar, ot => () => abrirDetalle(ot, { desdeNotificacion: true }));
  const plazosPrioridad = workflow.listarPlazos();
  const prioridades = plazosPrioridad.map(({ prioridad }) => prioridad);
  const accionesProveedor = {
    proveedorACargo: 'El proveedor se hace cargo', proveedorNoCubre: 'El proveedor no cubre',
    informeProveedor: 'Registrar informe del proveedor', proveedorNoInterviene: 'El proveedor no interviene'
  };
  const orden = new Intl.Collator('es-CL');
  let datosPanel, equipos, ordenes, tecnicos, nombres, guardarAccion;
  let vista = 'activas';
  let idDetalle = null;
  let guardando = false;

  const nombreUsuario = id => nombres.get(id) ?? (id ? 'Sin información' : 'Sin asignar');
  const plazo = ot => workflow.estaAtrasada(ot) ? 'Atrasada' : 'En plazo';
  const monto = valor => valor == null ? null : moneda.format(valor);
  const rangosCosto = [[0, 24999], [25000, 49999], [50000, 99999], [100000, 249999], [250000, Infinity]];
  const decimal = valor => valor.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const textoBusqueda = valor => String(valor ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLocaleLowerCase('es-CL');
  const modelosCompatibles = item => item.compatibilidad.split(';').map(modelo => modelo.trim());

  function duracion(ms) {
    const minutos = Math.floor(Math.max(0, ms) / 60000);
    return `${Math.floor(minutos / 1440)} d ${Math.floor(minutos % 1440 / 60)} h ${minutos % 60} min`;
  }

  function boton(texto, accion, clase = 'btn-outline-primary') {
    const nodo = elemento('button', texto, `btn ${clase}`);
    nodo.type = 'button';
    nodo.addEventListener('click', accion);
    return nodo;
  }

  function opciones(select, pares, inicial = '') {
    select.replaceChildren(...pares.map(([valor, texto]) => {
      const opcion = elemento('option', texto);
      opcion.value = valor;
      return opcion;
    }));
    if (pares.some(([valor]) => valor === inicial)) select.value = inicial;
  }

  function pares(textos) {
    return textos.map(texto => [texto, texto]);
  }

  function ficha(datos) {
    const lista = elemento('dl', undefined, 'ficha mb-2');
    for (const [nombre, valor] of datos) {
      lista.append(elemento('dt', nombre), elemento('dd', valor == null || valor === '' ? 'Sin información' : valor));
    }
    return lista;
  }

  function bloque(titulo, ...contenido) {
    const seccion = elemento('details', undefined, 'card card-body mb-2');
    seccion.append(elemento('summary', titulo, 'fw-semibold'), ...contenido);
    return seccion;
  }

  function pertenece(ot) {
    return workflow.estaActiva(ot) === (vista === 'activas');
  }

  function cambiarVista(siguiente) {
    vista = siguiente;
    idDetalle = null;
    for (const filtro of filtros.querySelectorAll('select')) filtro.value = '';
    renderizar();
  }

  function abrirDetalle(ot, { desdeNotificacion = false } = {}) {
    const destino = workflow.estaActiva(ot) ? 'activas' : 'historial';
    if (vista !== destino) cambiarVista(destino);
    idDetalle = ot.id;
    renderizarDetalle();
    const inicioInforme = desdeNotificacion && ot.estado === 'Por aprobar'
      ? detalle.querySelector('[data-informe-ot] > summary') : null;
    if (inicioInforme) {
      inicioInforme.focus({ preventScroll: true });
      inicioInforme.scrollIntoView({ block: 'start' });
      return;
    }
    const destinoDetalle = detalle.querySelector('[data-acciones-ot]') ?? detalle.querySelector('h2');
    destinoDetalle?.focus({ preventScroll: true });
    destinoDetalle?.scrollIntoView({ block: 'center' });
  }

  function accesoDetalle(ot) {
    const grupo = elemento('div', undefined, 'd-flex flex-column align-items-start gap-2');
    const ver = boton('Ver detalle', () => abrirDetalle(ot), 'btn-outline-primary btn-sm text-nowrap');
    ver.dataset.detalleOt = ot.id;
    ver.setAttribute('aria-label', `Ver detalle de ${ot.folio}`);
    const lupa = elemento('i', undefined, 'bi bi-search me-1');
    lupa.setAttribute('aria-hidden', 'true');
    ver.prepend(lupa);
    grupo.append(elemento('span', ot.folio, 'fw-semibold text-nowrap'), ver);
    return grupo;
  }

  function renderizarTabla() {
    const base = ordenes.filter(pertenece);
    const definiciones = {
      estado: pares(vista === 'activas' ? workflow.estadosActivos() : ['Cerrada', 'Anulada']),
      prioridad: pares(prioridades),
      familia: pares([...new Set(base.map(ot => equipos.get(ot.idActivo).familia))].sort(orden.compare)),
      plazo: pares(['En plazo', 'Atrasada']),
      responsable: [['sin-asignar', 'Sin asignar'], ...tecnicos.map(item => [item.id, item.nombre])]
    };
    const valores = {};
    for (const filtro of filtros.querySelectorAll('select')) {
      opciones(filtro, [['', 'Todos'], ...definiciones[filtro.name]], filtro.value);
      filtro.closest('label').hidden = filtro.name === 'plazo' && vista === 'historial';
      valores[filtro.name] = filtro.value;
    }
    const visibles = base.filter(ot =>
      (!valores.estado || ot.estado === valores.estado) &&
      (!valores.prioridad || ot.prioridad === valores.prioridad) &&
      (!valores.familia || equipos.get(ot.idActivo).familia === valores.familia) &&
      (!valores.plazo || vista === 'historial' || plazo(ot) === valores.plazo) &&
      (!valores.responsable || (ot.responsableId ?? 'sin-asignar') === valores.responsable)
    );
    filas.replaceChildren(...visibles.map(ot => {
      const equipo = equipos.get(ot.idActivo);
      const fila = elemento('tr');
      const folio = elemento('th');
      folio.scope = 'row';
      folio.append(accesoDetalle(ot));
      const celdaEquipo = elemento('td');
      celdaEquipo.append(elemento('span', equipo.nombre), elemento('small', equipo.idActivo, 'd-block text-body-secondary'));
      fila.append(folio, celdaEquipo, elemento('td', ot.estado), elemento('td', ot.prioridad),
        elemento('td', vista === 'activas' ? `${plazo(ot)} · ${fechaHoraVisible(ot.limiteCierre)}` : fechaHoraVisible(ot.limiteCierre)),
        elemento('td', nombreUsuario(ot.responsableId)));
      return fila;
    }));
    document.querySelector('#total-ot').textContent = visibles.length ? `${visibles.length} OT` : 'No hay OT para esta selección.';
  }

  function datosContrato(equipo, ot) {
    const contrato = datosPanel.contratos.find(item => item.idContrato === equipo.idContrato);
    if (!contrato) return { contenido: elemento('p', 'Sin contrato asociado.', 'mb-0') };
    const hoy = fechaCalendario();
    const situacion = workflow.situacionContrato(contrato, hoy);
    const venceSla = horas => fechaHoraVisible(new Date(Date.parse(ot.fechaApertura) + horas * 3600000));
    const campos = [
      ['Contrato', contrato.idContrato], ['Proveedor', contrato.proveedor], ['Contacto', contrato.contacto],
      ['Situación', situacion === 'Vencido' ? `Vencido · ${fechaVisible(contrato.fechaVencimiento)}` : situacion]
    ];
    if (situacion !== 'Vencido') campos.push(
      ['Cobertura', contrato.cobertura], ['Exclusiones', contrato.exclusiones],
      ['Inicio', fechaVisible(contrato.fechaInicio)], ['Vencimiento', fechaVisible(contrato.fechaVencimiento)],
      ['SLA de respuesta', `${contrato.slaRespuestaH} h · ${venceSla(contrato.slaRespuestaH)}`],
      ['SLA de solución', `${contrato.slaSolucionH} h · ${venceSla(contrato.slaSolucionH)}`]
    );
    return { contacto: contrato.contacto, contenido: ficha(campos) };
  }

  function fechaCalendario() {
    const hoy = new Date();
    return [hoy.getFullYear(), String(hoy.getMonth() + 1).padStart(2, '0'), String(hoy.getDate()).padStart(2, '0')].join('-');
  }

  function diasEntre(desde, hasta) {
    return (Date.parse(hasta) - Date.parse(desde)) / 86400000;
  }

  function fichaActivo(equipo, ot, contrato) {
    const hoy = fechaCalendario();
    const antiguedad = diasEntre(equipo.fechaInstalacion, hoy) / 365.2425;
    const restante = equipo.vidaUtil == null ? null : equipo.vidaUtil - antiguedad;
    const diasGarantia = diasEntre(hoy, equipo.garantiaHasta);
    const anteriores = ordenes.filter(item => item.idActivo === ot.idActivo && item.fechaApertura < ot.fechaApertura);
    const cerradas = ordenes.filter(item => item.idActivo === ot.idActivo && item.estado === 'Cerrada');
    const totalFallas = ordenes.filter(item => item.idActivo === ot.idActivo && item.estado !== 'Anulada').length;
    const costos = cerradas.reduce((total, item) => total + (item.informe?.costos?.total ?? 0), 0);
    const listaRepuestos = elemento('ul', undefined, 'mb-2');
    for (const item of cerradas) {
      for (const repuesto of item.informe?.repuestos ?? []) {
        const nombre = datosPanel.repuestos.find(registro => registro.codigo === repuesto.codigo)?.nombre ?? repuesto.codigo;
        listaRepuestos.append(elemento('li', `${fechaHoraVisible(item.fechaCierre)} · ${nombre} (${repuesto.codigo}) · ${repuesto.cantidad} · ${monto(repuesto.costo ?? repuesto.costoTotal) ?? 'Sin información de costo'} · ${item.folio}`));
      }
    }
    const fallas = elemento('ul', undefined, 'mb-2');
    for (const item of anteriores) {
      const trabajo = workflow.tiemposPorEstado(item)['En proceso'];
      fallas.append(elemento('li', `${item.folio} · ${fechaHoraVisible(item.fechaApertura)} · ${item.falla} · Causa: ${item.informe?.causa ?? 'Sin información'} · Reparación: ${trabajo == null ? 'Sin información' : duracion(trabajo)}`));
    }
    const info = ficha([
      ['ID de activo', equipo.idActivo], ['Familia', equipo.familia], ['Nombre', equipo.nombre],
      ['Marca', equipo.marca], ['Modelo', equipo.modelo], ['Serie', equipo.serie], ['Servicio', equipo.servicio],
      ['Criticidad', equipo.criticidad], ['Estado en inventario', equipo.estado],
      ['Compra', fechaVisible(equipo.fechaCompra)], ['Orden de compra', equipo.ordenCompra],
      ['Proveedor de compra', equipo.proveedor], ['Costo de adquisición', monto(equipo.costoAdquisicion)],
      ['Garantía hasta', fechaVisible(equipo.garantiaHasta)],
      ['Garantía actual', diasGarantia < 0 ? 'Vencida' : `Vigente · ${diasGarantia} días restantes`],
      ['Instalación', fechaVisible(equipo.fechaInstalacion)], ['Años de servicio', decimal(antiguedad)],
      ['Vida útil', equipo.vidaUtil == null ? null : `${equipo.vidaUtil} años`],
      ['Vida útil restante', restante == null ? null : restante < 0 ? 'Vida útil superada' : `${decimal(restante)} años`],
      ['Total de fallas', totalFallas], ['Costo de mantenimiento acumulado', monto(costos)]
    ]);
    const seccion = bloque('Ficha del activo', info);
    if (equipo.idContrato) {
      seccion.append(boton(`Ver contrato ${equipo.idContrato}`, () => {
        contrato.open = true;
        contrato.querySelector('summary').focus();
      }, 'btn-link'));
    }
    seccion.append(
      elemento('h3', 'OT anteriores', 'h6 mt-2'), fallas.childElementCount ? fallas : elemento('p', 'Sin OT anteriores.'),
      elemento('h3', 'Repuestos cambiados', 'h6'), listaRepuestos.childElementCount ? listaRepuestos : elemento('p', 'Sin intervenciones registradas.')
    );
    return seccion;
  }

  function historialOT(ot) {
    const lista = elemento('ol', undefined, 'mb-0 ps-3');
    for (const paso of ot.historial) {
      let titulo = paso.estadoNuevo;
      if (paso.accion === 'asignar') {
        titulo = paso.responsableAnteriorId === paso.responsableId
          ? `Responsable confirmado: ${nombreUsuario(paso.responsableId)}`
          : paso.responsableAnteriorId
          ? `Reasignación de ${nombreUsuario(paso.responsableAnteriorId)} a ${nombreUsuario(paso.responsableId)}`
          : `Asignada a ${nombreUsuario(paso.responsableId)}`;
      }
      if (paso.accion === 'prioridad') titulo = `Prioridad de ${paso.prioridadAnterior} a ${paso.prioridad}`;
      if (paso.accion === 'condicion') titulo = paso.condicionUso;
      if (paso.accion === 'recordarRecepcion') titulo = 'Recordatorio de recepción';
      if (paso.accion === 'recepcionar') titulo = paso.conforme ? 'Recepción conforme · Cerrada' : `Recepción no conforme · ${paso.estadoNuevo}`;
      if (Object.hasOwn(accionesProveedor, paso.accion)) titulo = `${accionesProveedor[paso.accion]} · ${paso.estadoNuevo}`;
      const nota = [paso.motivoDevolucion, paso.motivoEspera, paso.motivoProveedor, paso.comentario, paso.indicacionesUso].filter(Boolean).join(' · ');
      lista.append(elemento('li', `${fechaHoraVisible(paso.fecha)} · ${nombreUsuario(paso.usuarioId)} · ${titulo}${nota ? ` · ${nota}` : ''}`, 'text-break mb-1'));
    }
    const tiempos = workflow.resumenTiempos(ot);
    const tiemposVisibles = tiempos.filas.map(([etapa, minutos]) => [etapa, duracion(minutos * 60000)]);
    tiemposVisibles.push([ot.estado === 'Cerrada' ? 'Tiempo total' : 'Tiempo transcurrido', duracion(tiempos.total * 60000)]);
    const noConformes = (ot.recepciones ?? []).filter(recepcion => recepcion.conforme === false).length;
    tiemposVisibles.push(['Recepciones no conformes', noConformes]);
    return bloque('Historial y tiempos', lista, ficha(tiemposVisibles));
  }

  function imprimirOT() {
    const cerrados = [...detalle.querySelectorAll('details:not([open])')];
    for (const bloque of cerrados) bloque.open = true;
    document.body.classList.add('imprimir-ot');
    window.addEventListener('afterprint', () => {
      document.body.classList.remove('imprimir-ot');
      for (const bloque of cerrados) bloque.open = false;
    }, { once: true });
    window.print();
  }

  function renderizarDetalle() {
    const ot = ordenes.find(item => item.id === idDetalle);
    detalle.hidden = !ot || vista === 'tecnicos' || !pertenece(ot);
    if (detalle.hidden) {
      detalle.replaceChildren();
      return;
    }
    const equipo = equipos.get(ot.idActivo);
    const titulo = elemento('h2', `${ot.folio} · ${equipo.nombre}`, 'h4');
    titulo.tabIndex = -1;
    const cabecera = elemento('div', undefined, 'd-flex flex-wrap justify-content-between align-items-center gap-2 mb-2');
    cabecera.append(titulo, boton('Cerrar detalle', () => {
      idDetalle = null;
      renderizarDetalle();
      [...filas.querySelectorAll('[data-detalle-ot]')].find(control => control.dataset.detalleOt === ot.id)?.focus();
    }, 'btn-outline-secondary'));
    const datos = datosContrato(equipo, ot);
    const contrato = bloque('Contrato y SLA', datos.contenido);
    const proveedor = workflow.rutaProveedor(ot);
    const pendienteProveedor = ot.estado === 'Abierta' && workflow.tieneCobertura(ot) && !workflow.ultimaExcepcionProveedor(ot);
    const bloqueaAsignacion = proveedor || (workflow.tieneCobertura(ot) && !workflow.ultimaExcepcionProveedor(ot));
    contrato.open = pendienteProveedor;
    const inicioAtencion = workflow.inicioAtencion(ot);
    const fichaOT = ficha([
      ['Estado', ot.estado], ['Prioridad', ot.prioridad], ['Falla', ot.falla],
      ['Comentario', ot.comentario], ['Solicitante', nombreUsuario(ot.solicitanteId)],
      ['Responsable', nombreUsuario(ot.responsableId)], ['Apertura', fechaHoraVisible(ot.fechaApertura)],
      ...(ot.fechaCierre ? [['Cierre', fechaHoraVisible(ot.fechaCierre)]] : []),
      ['Plazo de inicio', fechaHoraVisible(ot.limiteInicio)], ['Plazo de cierre', fechaHoraVisible(ot.limiteCierre)],
      ...(inicioAtencion ? [['Inicio de atención', `${fechaHoraVisible(inicioAtencion)} · ${Date.parse(inicioAtencion) <= Date.parse(ot.limiteInicio) ? 'En plazo' : 'Fuera de plazo'}`]] : []),
      ['Disponibilidad clínica', disponibilidad(equipo, ot)],
      ['Equipos del mismo nombre en el servicio', datosPanel.equipos.filter(item => item.servicio === equipo.servicio && item.nombre === equipo.nombre).length]
    ]);
    const acciones = elemento('div', undefined, 'd-flex flex-wrap gap-2 my-3');
    acciones.dataset.accionesOt = '';
    acciones.tabIndex = -1;
    acciones.setAttribute('role', 'group');
    acciones.setAttribute('aria-label', 'Acciones de la orden de trabajo');
    if (ot.estado === 'Cerrada') acciones.append(boton('Imprimir o guardar PDF', imprimirOT));
    const porRecepcionar = ot.estado === 'Por recepcionar' && Boolean(workflow.liberacionVigente(ot));
    if (porRecepcionar) {
      acciones.append(boton('Recordar recepción', () => editarOT(ot, 'recordarRecepcion')));
    }
    const porAprobar = ot.estado === 'Por aprobar';
    if (porAprobar) {
      acciones.append(boton(proveedor ? 'Devolver al proveedor' : 'Devolver al técnico', () => editarOT(ot, 'devolver')),
        boton('Firmar y liberar', () => firmarLiberacion(ot), 'btn-primary'));
    }
    if (ot.estado === 'Con proveedor') {
      for (const accion of ['informeProveedor', 'proveedorNoInterviene']) {
        acciones.append(boton(accionesProveedor[accion], () => editarOT(ot, accion)));
      }
      acciones.append(boton('Cambiar prioridad', () => editarOT(ot, 'prioridad')));
    } else if (workflow.estaActiva(ot) && (!proveedor || pendienteProveedor)) {
      const asignar = boton(ot.responsableId ? 'Reasignar' : 'Asignar',
        () => editarOT(ot, 'asignar'), ot.responsableId ? 'btn-outline-primary' : 'btn-primary');
      asignar.disabled = bloqueaAsignacion;
      acciones.append(asignar, boton('Cambiar prioridad', () => editarOT(ot, 'prioridad')));
      if (workflow.enEvaluacion(ot)) acciones.append(
        boton('Definir condición de uso', () => editarOT(ot, 'condicion')),
        boton('Anular OT', () => editarOT(ot, 'anular'), 'btn-outline-danger')
      );
      if (ot.estado === 'En proceso') acciones.append(boton('Poner en espera', () => editarOT(ot, 'esperar')));
      if (ot.estado === 'En espera') acciones.append(boton('Reanudar', () => editarOT(ot, 'reanudar')));
    }
    if (pendienteProveedor) {
      for (const control of acciones.children) control.disabled = true;
      const decisiones = elemento('div', undefined, 'd-flex flex-wrap gap-2 w-100');
      for (const accion of ['proveedorACargo', 'proveedorNoCubre']) {
        decisiones.append(boton(accionesProveedor[accion], () => editarOT(ot, accion)));
      }
      acciones.prepend(decisiones);
    }
    const activo = fichaActivo(equipo, ot, contrato);
    if (workflow.tieneCobertura(ot) && !datos.contacto) {
      contrato.append(ficha([
        ['Proveedor de compra', equipo.proveedor], ['Contacto del proveedor', 'Sin contacto registrado']
      ]));
    }
    const fichas = pendienteProveedor ? [contrato, activo] : [activo, contrato];
    const informe = bloque(proveedor ? 'Informe del proveedor' : 'Informe técnico');
    informe.dataset.informeOt = '';
    informe.open = porAprobar;
    const externo = ot.informeProveedor;
    if (proveedor) {
      if (externo) {
        informe.append(ficha([
          ['Fecha y hora de entrega', fechaHoraVisible(externo.fechaEntrega)], ['N° de informe u orden de servicio', externo.numero],
          ['Trabajo realizado', externo.trabajo], ['Veredicto', externo.veredicto], ['Observaciones', externo.observaciones]
        ].filter(([, valor]) => valor)));
        if (externo.adjuntoId) informe.append(descargarCertificado(externo.adjuntoId, externo.nombreArchivo, 'documento del proveedor'));
      } else informe.append(elemento('p', 'Sin informe del proveedor.', 'mb-0'));
    } else {
      if (ot.informe) informe.append(seccionFallaReportada(ot));
      informe.append(resumenInforme(ot.informe, nombres));
    }
    if (porAprobar) {
      const verificaciones = elemento('section', undefined, 'card card-body mt-3');
      verificaciones.append(elemento('h3', 'Verificaciones del sistema', 'h5'),
        ficha(proveedor ? [
          ['Fecha y hora de entrega', externo?.fechaEntrega ? fechaHoraVisible(externo.fechaEntrega) : 'Sin registro'],
          ['Documento adjunto', externo?.adjuntoId ? 'Sí' : 'Sin registro']
        ] : informeTecnico.resumenVerificaciones(ot.informe)));
      informe.append(verificaciones);
    }
    const firmas = (ot.liberaciones ?? []).map(liberacion => {
      const registro = elemento('div', undefined, 'mb-3');
      const imagen = elemento('img', undefined, 'img-fluid border rounded');
      imagen.alt = `Firma de ${liberacion.nombre}`;
      if (/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(liberacion.imagen ?? '')) imagen.src = liberacion.imagen;
      registro.append(ficha([
        ['Firmado por', liberacion.nombre], ['Liberación', fechaHoraVisible(liberacion.fecha)],
        ...(liberacion.veredicto ? [['Veredicto', liberacion.veredicto]] : []),
        ['Declaración', liberacion.declaracion]
      ]), imagen);
      return registro;
    });
    const gestiones = ot.gestionesProveedor.map(gestion => {
      const registro = elemento('div', undefined, 'mb-3');
      registro.append(ficha([
        ['Decisión', gestion.tipo], ['Fecha y hora', fechaHoraVisible(gestion.fecha)], ['Jefatura', nombreUsuario(gestion.usuarioId)],
        ...[['Proveedor contactado', gestion.proveedor], [gestion.proveedor ? 'Contacto del proveedor' : 'Persona contactada', gestion.contacto],
          ['N° de caso', gestion.numeroCaso], ['Motivo', gestion.motivo],
          ['Comentario', gestion.comentario]].filter(([, valor]) => valor)
      ]));
      if (gestion.adjuntoId) registro.append(descargarCertificado(gestion.adjuntoId, gestion.nombreArchivo, 'documento del proveedor'));
      return registro;
    });
    if (gestiones.length) fichas.push(bloque('Gestiones con el proveedor', ...gestiones));
    detalle.replaceChildren(cabecera, fichaOT, ...fichas, historialOT(ot), informe);
    if (pendienteProveedor) {
      const aviso = elemento('div', undefined, 'alert alert-warning');
      const mensaje = ot.coberturaProveedor.garantia ? 'Este equipo está en garantía. Evaluar con proveedor.'
        : 'Este equipo tiene un contrato vigente. Evaluar con proveedor.';
      aviso.append(elemento('p', mensaje, 'mb-1'),
        boton('Ver proveedor y contacto en Contrato y SLA', () => {
          contrato.open = true;
          contrato.querySelector('summary').focus({ preventScroll: true });
          contrato.scrollIntoView({ block: 'start' });
        }, 'btn-link p-0 align-baseline'));
      detalle.append(aviso);
    }
    if (!porRecepcionar && acciones.childElementCount) detalle.append(acciones);
    const ultimaRecepcion = ot.recepciones?.at(-1);
    if (ultimaRecepcion?.conforme === false && workflow.estaActiva(ot) && !workflow.liberacionVigente(ot)) {
      const aviso = elemento('div', undefined, 'alert alert-warning');
      aviso.append(
        elemento('h3', 'OT devuelta por recepción no conforme', 'h6 mb-1'),
        elemento('p', fechaHoraVisible(ultimaRecepcion.fecha), 'small mb-1'),
        elemento('p', ultimaRecepcion.comentario, 'mb-0 text-break comentario-ot')
      );
      if (workflow.enCorreccionPorRecepcion(ot)) {
        const reasignar = boton(ot.responsableId ? 'Reasignar' : 'Asignar',
          () => editarOT(ot, 'asignar'), 'btn-outline-primary mt-2');
        reasignar.disabled = bloqueaAsignacion;
        aviso.append(reasignar);
      }
      cabecera.after(aviso);
    }
    if (firmas.length) detalle.append(bloque('Liberaciones firmadas', ...firmas));
    const recepciones = (ot.recepciones ?? []).map(recepcion => {
      const registro = elemento('div', undefined, 'mb-3');
      registro.append(ficha([
        ['Recepción', recepcion.conforme ? 'Conforme' : 'No conforme'],
        ['Fecha y hora', fechaHoraVisible(recepcion.fecha)], ['Recibido por', recepcion.nombreReceptor],
        ['Cargo', recepcion.cargo], ...(recepcion.comentario ? [['Motivo', recepcion.comentario]] : [])
      ]));
      if (/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(recepcion.imagen ?? '')) {
        const imagen = elemento('img', undefined, 'img-fluid border rounded');
        imagen.alt = `Firma de recepción de ${recepcion.nombreReceptor}`;
        imagen.src = recepcion.imagen;
        registro.append(imagen);
      }
      return registro;
    });
    if (recepciones.length) detalle.append(bloque('Recepciones registradas', ...recepciones));
    const asignaciones = [];
    let devolucion = null;
    for (const paso of ot.historial) {
      if (paso.estadoAnterior === 'Por recepcionar' && paso.estadoNuevo === 'En proceso') devolucion = paso;
      if (paso.estadoAnterior !== paso.estadoNuevo && paso.estadoNuevo === 'Por recepcionar') devolucion = null;
      if (devolucion && paso.accion === 'asignar') {
        asignaciones.push(ficha([
          ['Cambio', paso.responsableAnteriorId === paso.responsableId ? 'Confirmación del responsable'
            : paso.responsableAnteriorId ? 'Reasignación' : 'Asignación'],
          ['Recepción no conforme', fechaHoraVisible(devolucion.fecha)],
          ['Fecha y hora', fechaHoraVisible(paso.fecha)],
          ['Registrado por', nombreUsuario(paso.usuarioId)],
          ...(paso.responsableAnteriorId ? [['Responsable anterior', nombreUsuario(paso.responsableAnteriorId)]] : []),
          ['Responsable luego de la recepción no conforme', nombreUsuario(paso.responsableId)]
        ]));
      }
    }
    if (asignaciones.length) detalle.append(bloque('Asignaciones tras recepción no conforme', ...asignaciones));
    if (porRecepcionar) detalle.append(acciones);
  }

  function cargaTecnico(tecnico) {
    const activas = ordenes.filter(ot => ot.responsableId === tecnico.id && workflow.estaActiva(ot));
    const porEstado = estado => activas.filter(ot => ot.estado === estado).length;
    const carga = workflow.etapasCarga.map(porEstado);
    return { activas, carga, total: carga.reduce((total, cantidad) => total + cantidad, 0), porEstado };
  }

  function porCarga() {
    return tecnicos.map(tecnico => ({ ...tecnico, ...cargaTecnico(tecnico) })).sort((a, b) =>
      Number(a.disponibilidad !== 'Disponible') - Number(b.disponibilidad !== 'Disponible') ||
      a.total - b.total || orden.compare(a.nombre, b.nombre)
    );
  }

  function renderizarTecnicos() {
    const abiertos = new Set([...panelTecnicos.querySelectorAll('details[open]')].map(item => item.dataset.tecnico));
    panelTecnicos.replaceChildren(...porCarga().map(tecnico => {
      const tarjeta = elemento('article', undefined, 'card card-body');
      const asignadas = elemento('ul', undefined, 'list-group list-group-flush');
      for (const ot of tecnico.activas) {
        const fila = elemento('li', undefined, 'list-group-item px-0');
        fila.append(accesoDetalle(ot),
          elemento('p', `${ot.estado} · ${ot.prioridad} · ${plazo(ot)} hasta ${fechaHoraVisible(ot.limiteCierre)}`, 'mb-1'),
          elemento('p', `En la etapa: ${duracion(Date.now() - Date.parse(workflow.inicioEtapa(ot)))}`, 'mb-0'));
        asignadas.append(fila);
      }
      const lista = bloque('Ver OT del técnico', asignadas.childElementCount ? asignadas : elemento('p', 'Sin OT activas.'));
      lista.dataset.tecnico = tecnico.id;
      lista.open = abiertos.has(tecnico.id);
      tarjeta.append(
        elemento('h2', tecnico.nombre, 'h5'), elemento('p', tecnico.especialidad),
        ficha([
          ['Disponibilidad', [tecnico.disponibilidad, tecnico.motivoAusencia].filter(Boolean).join(' · ')],
          ['Carga activa', tecnico.total], ...workflow.etapasCarga.map((estado, indice) => [estado, tecnico.carga[indice]]),
          ['Prioridad alta', tecnico.activas.filter(ot => ot.prioridad === 'Alta').length],
          ['Atrasadas', tecnico.activas.filter(ot => workflow.estaAtrasada(ot)).length],
          ['Por aprobar', tecnico.porEstado('Por aprobar')], ['Por recepcionar', tecnico.porEstado('Por recepcionar')]
        ]), lista, boton('Cambiar disponibilidad', () => editarDisponibilidad(tecnico))
      );
      if (tecnico.disponibilidad === 'Ausente' && tecnico.activas.length) {
        tarjeta.append(elemento('p', 'Tiene OT activas. Revisa si corresponde reasignarlas.', 'alert alert-warning mb-0 mt-2'));
      }
      return tarjeta;
    }));
  }

  function campo(nombre, texto, alternativas, inicial = '') {
    const etiqueta = elemento('label', texto, 'd-block mb-3');
    const control = elemento(alternativas ? 'select' : 'textarea', undefined, alternativas ? 'form-select mt-1' : 'form-control mt-1');
    control.name = nombre;
    control.required = true;
    if (alternativas) opciones(control, alternativas, inicial);
    else control.rows = 2;
    etiqueta.append(control);
    campos.append(etiqueta);
    return control;
  }

  function campoEntrada(nombre, texto, tipo, obligatoria = true) {
    const etiqueta = elemento('label', texto, 'd-block mb-3');
    const control = elemento('input', undefined, 'form-control mt-1');
    control.name = nombre;
    control.type = tipo;
    control.required = obligatoria;
    etiqueta.append(control);
    campos.append(etiqueta);
    return control;
  }

  function prepararAccion(titulo, accion) {
    document.querySelector('#titulo-accion').textContent = titulo;
    campos.replaceChildren();
    errorAccion.hidden = true;
    guardar.disabled = false;
    guardar.textContent = 'Guardar';
    guardarAccion = accion;
  }

  function firmarLiberacion(ot) {
    let veredicto;
    const etiqueta = elemento('label', undefined, 'd-flex align-items-start gap-2 mb-3');
    const acepta = elemento('input', undefined, 'form-check-input flex-shrink-0');
    acepta.type = 'checkbox';
    acepta.required = true;
    etiqueta.append(acepta, elemento('span', workflow.declaracionLiberacion));
    const firma = recuadroFirma('Recuadro de firma de jefatura', actualizarBoton, () => guardando);
    prepararAccion(`Firmar y liberar · ${ot.folio}`, () => store.actualizarOT(ot.id, {
      longitud: ot.historial.length, fecha: ot.historial.at(-1)?.fecha
    }, 'liberar', { aceptaDeclaracion: acepta.checked, imagen: firma.imagen(), veredicto: veredicto?.value }));
    guardar.textContent = 'Confirmar liberación';
    if (workflow.rutaProveedor(ot)) {
      veredicto = campo('veredicto', 'Veredicto', [['', 'Selecciona un veredicto'], ...pares(workflow.veredictosProveedor)],
        ot.informeProveedor?.veredicto);
      veredicto.addEventListener('change', actualizarBoton);
    }
    campos.append(etiqueta, firma.bloque);
    function actualizarBoton() {
      guardar.disabled = guardando || !acepta.checked || !firma.tieneFirma() || Boolean(veredicto && !veredicto.value);
    }
    acepta.addEventListener('change', actualizarBoton);
    actualizarBoton();
    dialogo.showModal();
  }

  function campoCondicional(control, coincide, subordinado) {
    const actualizar = () => {
      subordinado.disabled = control.value !== coincide;
      subordinado.closest('label').hidden = subordinado.disabled;
    };
    control.addEventListener('change', actualizar);
    actualizar();
  }

  function editarOT(ot, accion) {
    const titulos = {
      asignar: ot.responsableId ? 'Reasignar' : 'Asignar', prioridad: 'Cambiar prioridad',
      condicion: 'Definir condición de uso', anular: 'Anular OT', esperar: 'Poner en espera', reanudar: 'Reanudar',
      devolver: workflow.rutaProveedor(ot) ? 'Devolver al proveedor' : 'Devolver al técnico',
      recordarRecepcion: 'Recordar recepción', ...accionesProveedor
    };
    prepararAccion(`${titulos[accion]} · ${ot.folio}`, valores => store.actualizarOT(ot.id, {
      longitud: ot.historial.length, fecha: ot.historial.at(-1)?.fecha
    }, accion, valores));
    if (accion === 'asignar') {
      const correccion = workflow.enCorreccionPorRecepcion(ot);
      const candidatos = porCarga().filter(tecnico => correccion || tecnico.id !== ot.responsableId);
      const etiqueta = correccion ? 'Responsable luego de la recepción no conforme' : 'Técnico responsable';
      const seleccionar = campo('responsableId', etiqueta, [['', 'Selecciona un técnico'], ...candidatos.map(tecnico => [
        tecnico.id, `${tecnico.nombre} · ${tecnico.especialidad} · ${tecnico.disponibilidad} · Carga ${tecnico.total}`
      ])]);
      for (const opcion of seleccionar.options) {
        if (candidatos.some(item => item.id === opcion.value && item.disponibilidad !== 'Disponible')) opcion.disabled = true;
      }
      guardar.disabled = !candidatos.some(tecnico => tecnico.disponibilidad === 'Disponible');
    }
    if (accion === 'prioridad') {
      campo('prioridad', 'Nueva prioridad', [['', 'Selecciona una prioridad'], ...pares(prioridades.filter(item => item !== ot.prioridad))]);
      campo('comentario', 'Justificación');
    }
    if (accion === 'condicion') {
      const condicion = campo('condicionUso', 'Condición de uso', [
        ['', 'Selecciona una condición'], ['Operativo con falla', 'Usar con precaución'], ['Fuera de servicio', 'Fuera de servicio']
      ]);
      campo('comentario', 'Justificación');
      campoCondicional(condicion, 'Operativo con falla', campo('indicacionesUso', 'Indicaciones para el servicio clínico'));
    }
    if (accion === 'anular') campo('comentario', 'Motivo de anulación');
    if (accion === 'devolver') {
      campo('motivoDevolucion', 'Motivo de devolución', [['', 'Selecciona un motivo'], ...pares(workflow.motivosDevolucion)]);
      campo('comentario', 'Comentario de devolución');
    }
    if (accion === 'recordarRecepcion') {
      campos.append(elemento('p', 'Se enviará un recordatorio al servicio solicitante.'));
      guardar.textContent = 'Enviar recordatorio';
    }
    if (accion === 'esperar') {
      campo('motivoEspera', 'Motivo de espera', [['', 'Selecciona un motivo'], ...pares(workflow.motivosEspera)]);
      campo('comentario', 'Comentario obligatorio');
    }
    if (accion === 'proveedorNoCubre') {
      campo('motivo', 'Motivo', [['', 'Selecciona un motivo'], ...pares(workflow.motivosSinCobertura)]);
    }
    if (['proveedorACargo', 'proveedorNoCubre'].includes(accion)) {
      const equipo = equipos.get(ot.idActivo);
      const contrato = datosPanel.contratos.find(item => item.idContrato === equipo.idContrato);
      const datos = workflow.datosProveedor(equipo, contrato);
      const seHaceCargo = accion === 'proveedorACargo';
      campos.append(ficha([
        ['Proveedor contactado', datos.proveedor || 'Sin proveedor registrado'],
        ...(seHaceCargo ? [['Contacto del proveedor', datos.contacto || 'Sin contacto registrado']] : [])
      ]));
      campo('comentario', seHaceCargo ? 'Comentario (opcional)' : 'Comentario').required = !seHaceCargo;
    }
    if (accion === 'proveedorNoInterviene') campo('motivo', 'Motivo');
    if (['informeProveedor', 'proveedorNoInterviene'].includes(accion)) {
      campoEntrada('archivo', 'Documento del proveedor (JPG, PNG o PDF, hasta 2 MB)', 'file')
        .accept = 'image/jpeg,image/png,application/pdf';
    }
    if (accion === 'informeProveedor') campoEntrada('fechaEntrega', 'Fecha y hora de entrega', 'datetime-local').step = '1';
    dialogo.showModal();
  }

  function editarDisponibilidad(tecnico) {
    prepararAccion(`Disponibilidad · ${tecnico.nombre}`, datos => store.actualizarDisponibilidad(tecnico.id, datos));
    if (tecnico.activas.length) campos.append(elemento('p', `Tiene ${tecnico.activas.length} OT activas. Si marcas ausencia, revisa su reasignación.`, 'alert alert-warning'));
    const disponibilidad = campo('disponibilidad', 'Disponibilidad', pares(['Disponible', 'Ausente']), tecnico.disponibilidad);
    campoCondicional(disponibilidad, 'Ausente', campo('motivoAusencia', 'Motivo de ausencia',
      [['', 'Selecciona un motivo'], ...pares(workflow.motivosAusencia)], tecnico.motivoAusencia ?? ''));
    dialogo.showModal();
  }

  function tablaCatalogo(columnas, registros) {
    const contenedor = elemento('div', undefined, 'table-responsive');
    const tabla = elemento('table', undefined, 'table table-hover align-middle');
    const encabezado = tabla.createTHead().insertRow();
    for (const titulo of columnas) {
      const celda = elemento('th', titulo);
      celda.scope = 'col';
      encabezado.append(celda);
    }
    const cuerpo = tabla.createTBody();
    for (const registro of registros) {
      const fila = cuerpo.insertRow();
      for (const valor of registro) fila.append(elemento('td', valor ?? 'Sin información'));
    }
    contenedor.append(tabla);
    return contenedor;
  }

  function abrirEntradaRepuesto() {
    prepararAccion('Registrar entrada de repuestos', async datos => {
      await store.registrarEntradaRepuesto(datos);
      return { mensaje: 'Entrada de repuesto registrada.' };
    });
    campo('codigo', 'Repuesto', [['', 'Selecciona un repuesto'],
      ...datosPanel.repuestos.map(item => [item.codigo, `${item.codigo} · ${item.nombre}`])]);
    const cantidad = campoEntrada('cantidad', 'Cantidad ingresada', 'number');
    cantidad.min = '1';
    cantidad.step = '1';
    dialogo.showModal();
  }

  function renderizarRepuestos() {
    const { repuestos, origenRepuestos, enlaceInventario } = datosPanel;
    document.querySelector('#origen-repuestos').textContent = origenRepuestos;
    const cabecera = document.querySelector('#acciones-repuestos');
    const entrada = boton('Registrar entrada', abrirEntradaRepuesto, 'btn-primary');
    entrada.disabled = !repuestos.length;
    cabecera.replaceChildren(entrada);
    if (enlaceInventario) {
      const enlace = elemento('a', 'Abrir copia actualizada del inventario', 'btn btn-outline-primary');
      enlace.href = enlaceInventario;
      enlace.target = '_blank';
      enlace.rel = 'noopener noreferrer';
      cabecera.append(enlace);
    }
    const valoresUnicos = valores => [...new Set(valores)].sort(orden.compare);
    const definiciones = {
      nombre: pares(valoresUnicos(repuestos.map(item => item.nombre))),
      modelo: pares(valoresUnicos(repuestos.flatMap(modelosCompatibles))),
      costo: rangosCosto.map(([minimo, maximo], indice) => [String(indice), Number.isFinite(maximo)
        ? `${monto(minimo)} a ${monto(maximo)}` : `${monto(minimo)} o más`]),
      situacion: pares(['En stock', 'Sin stock'])
    };
    for (const filtro of filtrosRepuestos.querySelectorAll('select')) {
      opciones(filtro, [['', 'Todos'], ...definiciones[filtro.name]], filtro.value);
    }
    renderizarCatalogoRepuestos();
  }

  function renderizarMovimientos() {
    const { repuestos, movimientos, origenRepuestos } = datosPanel;
    document.querySelector('#origen-movimientos').textContent = origenRepuestos;
    const nombresRepuestos = new Map(repuestos.map(item => [item.codigo, item.nombre]));
    const trazabilidad = movimientos.length ? tablaCatalogo(['Fecha y hora', 'Movimiento', 'Repuesto', 'Cantidad', 'OT', 'Usuario'],
      [...movimientos].sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? '')).map(item => [
        item.fecha ? fechaHoraVisible(item.fecha) : null, item.tipo, `${item.codigo} · ${nombresRepuestos.get(item.codigo) ?? 'Sin nombre'}`,
        item.cantidad, item.folio ?? '—', nombreUsuario(item.usuarioId)
      ])) : elemento('p', 'Sin movimientos registrados.');
    document.querySelector('#movimientos-repuestos').replaceChildren(trazabilidad);
  }

  function renderizarCatalogoRepuestos() {
    const busqueda = textoBusqueda(buscarRepuestos.value);
    const filtros = Object.fromEntries([...filtrosRepuestos.querySelectorAll('select')].map(campo => [campo.name, campo.value]));
    const rangoCosto = filtros.costo ? rangosCosto[Number(filtros.costo)] : null;
    const catalogo = datosPanel.repuestos.filter(item => {
      const modelos = modelosCompatibles(item);
      const situacion = item.stockActual > 0 ? 'En stock' : 'Sin stock';
      return [item.codigo, item.nombre, ...modelos].some(valor => textoBusqueda(valor).includes(busqueda)) &&
        (!filtros.nombre || item.nombre === filtros.nombre) &&
        (!filtros.modelo || modelos.includes(filtros.modelo)) &&
        (!rangoCosto || (item.costoUnitario >= rangoCosto[0] && item.costoUnitario <= rangoCosto[1])) &&
        (!filtros.situacion || situacion === filtros.situacion);
    });
    const filas = catalogo.map(item => [item.codigo, item.nombre, modelosCompatibles(item).join(', '),
      item.stockActual, item.stockMinimo, monto(item.costoUnitario),
      [item.stockActual > 0 ? 'En stock' : 'Sin stock', item.stockActual < item.stockMinimo ? 'Bajo el mínimo' : ''].filter(Boolean).join(' · ')]);
    document.querySelector('#catalogo-repuestos').replaceChildren(filas.length
      ? tablaCatalogo(['Código', 'Repuesto', 'Modelos compatibles', 'Stock actual', 'Stock mínimo', 'Costo unitario', 'Situación'], filas)
      : elemento('p', datosPanel.repuestos.length ? 'No hay repuestos que coincidan con la búsqueda y los filtros.' : 'El inventario no contiene repuestos.'));
  }

  function renderizarContratos() {
    const hoy = fechaCalendario();
    const cubiertos = new Map();
    for (const equipo of datosPanel.equipos) {
      if (!equipo.idContrato) continue;
      if (!cubiertos.has(equipo.idContrato)) cubiertos.set(equipo.idContrato, []);
      cubiertos.get(equipo.idContrato).push(`${equipo.idActivo} · ${equipo.nombre}`);
    }
    const busqueda = textoBusqueda(buscarContratos.value);
    const contratos = datosPanel.contratos.filter(contrato => textoBusqueda(contrato.proveedor).includes(busqueda)).map(contrato => {
      const situacion = workflow.situacionContrato(contrato, hoy);
      const activos = cubiertos.get(contrato.idContrato) ?? [];
      const lista = elemento('ul', undefined, 'mb-0');
      lista.append(...activos.map(activo => elemento('li', activo)));
      return bloque(`${contrato.idContrato} · ${contrato.proveedor} · ${situacion}`, ficha([
        ['Contacto', contrato.contacto], ['Situación', situacion], ['Inicio', fechaVisible(contrato.fechaInicio)],
        ['Vencimiento', fechaVisible(contrato.fechaVencimiento)], ['Cobertura', contrato.cobertura],
        ['Exclusiones', contrato.exclusiones], ['SLA de respuesta', `${contrato.slaRespuestaH} h`],
        ['SLA de solución', `${contrato.slaSolucionH} h`]
      ]), elemento('h3', 'Activos cubiertos', 'h6'),
      activos.length ? lista : elemento('p', 'Sin activos asociados.', 'mb-0'));
    });
    document.querySelector('#lista-contratos').replaceChildren(...(contratos.length ? contratos : [
      elemento('p', datosPanel.contratos.length ? 'No hay contratos que coincidan con ese proveedor.' : 'El inventario no contiene contratos.')
    ]));
  }

  function renderizar() {
    for (const botonVista of nav.querySelectorAll('button')) botonVista.setAttribute('aria-pressed', botonVista.dataset.vista === vista);
    panelOrdenes.hidden = !['activas', 'historial'].includes(vista);
    panelTecnicos.hidden = vista !== 'tecnicos';
    panelRepuestos.hidden = vista !== 'repuestos';
    panelMovimientos.hidden = vista !== 'movimientos';
    panelContratos.hidden = vista !== 'contratos';
    if (vista === 'tecnicos') renderizarTecnicos();
    else if (vista === 'repuestos') renderizarRepuestos();
    else if (vista === 'movimientos') renderizarMovimientos();
    else if (vista === 'contratos') renderizarContratos();
    else renderizarTabla();
    renderizarDetalle();
  }

  async function actualizar() {
    datosPanel = await store.obtenerPanelJefatura();
    equipos = new Map(datosPanel.equipos.map(equipo => [equipo.idActivo, equipo]));
    nombres = new Map(datosPanel.usuarios.map(usuario => [usuario.id, usuario.nombre]));
    tecnicos = datosPanel.tecnicos;
    ordenes = [...datosPanel.demo.ordenes].sort((a, b) => b.fechaApertura.localeCompare(a.fechaApertura));
    renderizar();
    await notificaciones(datosPanel.demo);
  }

  nav.addEventListener('click', evento => {
    const botonVista = evento.target.closest('[data-vista]');
    if (botonVista) cambiarVista(botonVista.dataset.vista);
  });
  filtros.addEventListener('change', renderizarTabla);
  buscarRepuestos.addEventListener('input', renderizarCatalogoRepuestos);
  filtrosRepuestos.addEventListener('change', renderizarCatalogoRepuestos);
  buscarContratos.addEventListener('input', renderizarContratos);
  cancelar.addEventListener('click', () => dialogo.close());
  dialogo.addEventListener('cancel', evento => {
    if (guardando) evento.preventDefault();
  });
  formulario.addEventListener('submit', async evento => {
    evento.preventDefault();
    if (guardando) return;
    guardando = guardar.disabled = cancelar.disabled = true;
    errorAccion.hidden = true;
    try {
      const ot = await guardarAccion(Object.fromEntries(new FormData(formulario)));
      dialogo.close();
      resultado.textContent = ot?.mensaje ?? (ot ? `${ot.folio} actualizada.` : 'Disponibilidad actualizada.');
      await actualizar().catch(mostrarError);
    } catch (error) {
      errorAccion.textContent = error.message;
      errorAccion.hidden = false;
    } finally {
      guardando = guardar.disabled = cancelar.disabled = false;
    }
  });
  await actualizar();
  prepararConexionRepositorio(actualizar);
  document.querySelector('#filas-plazos').replaceChildren(...plazosPrioridad.map(({ prioridad, horasInicio, horasCierre }) => {
    const fila = elemento('tr');
    const nombre = elemento('th', prioridad);
    nombre.scope = 'row';
    fila.append(nombre, elemento('td', `${horasInicio} h`), elemento('td', `${horasCierre} h`));
    return fila;
  }));
  document.querySelector('#plazos-jefatura').hidden = false;
  resultado.textContent = '';
  nav.hidden = false;
  store.alCambiarDatos(() => actualizar().catch(mostrarError));
}

prepararJefatura().catch(error => {
  document.querySelector('#resultado-jefatura').textContent = '';
  mostrarError(error);
});
