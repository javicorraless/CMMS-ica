const workflow = (() => {
  const plazos = { Alta: [2, 24], Media: [8, 72], Baja: [24, 168] };
  const etapasCarga = ['Asignada', 'En proceso', 'En espera'];
  const motivosAusencia = ['Turno libre', 'Licencia', 'Vacaciones', 'Capacitación', 'Otro'];
  const motivosEspera = ['Repuesto', 'Escalado a proveedor o servicio externo', 'Equipo no entregado por el servicio', 'Otro'];
  const motivosDevolucion = ['Ampliar o repetir pruebas', 'Revisar el veredicto', 'Corregir datos del informe', 'Otro'];
  const motivosSinCobertura = ['Falla fuera de la cobertura', 'Exclusión del contrato, por ejemplo desgaste o mal uso',
    'Garantía no aplicable', 'Otro'];
  const veredictosProveedor = ['Operativo', 'Operativo con observaciones', 'Fuera de servicio', 'Propuesto para baja'];
  const etapas = [['Abierta', 'Asignación'], ['Asignada', 'Inicio'], ['En proceso', 'Trabajo'],
    ['En espera', 'Espera'], ['Con proveedor', 'Proveedor'], ['Por aprobar', 'Aprobación'], ['Por recepcionar', 'Recepción']];
  const texto = valor => typeof valor === 'string' ? valor.trim() : '';
  const declaracionLiberacion = 'Revisé el informe y su documentación, y valido el veredicto sobre el uso clínico del equipo';

  function listarPlazos() {
    return Object.entries(plazos).map(([prioridad, [horasInicio, horasCierre]]) => ({
      prioridad, horasInicio, horasCierre
    }));
  }

  function calcularPlazos(prioridad, fechaApertura) {
    const [horasInicio, horasCierre] = plazos[prioridad];
    const vencimiento = horas => new Date(Date.parse(fechaApertura) + horas * 3600000).toISOString();
    return { limiteInicio: vencimiento(horasInicio), limiteCierre: vencimiento(horasCierre) };
  }

  function estaActiva(ot) {
    return ot.estado !== 'Cerrada' && ot.estado !== 'Anulada';
  }

  function estaAtrasada(ot, ahora = Date.now()) {
    return estaActiva(ot) && Date.parse(ot.limiteCierre) < ahora;
  }

  function abrir({ equipo, contrato, usuario, ordenes, numero, falla, comentario }) {
    if (usuario?.rol !== 'servicio' || !equipo || equipo.servicio !== usuario.servicio) {
      throw new Error('Solo el servicio clínico puede reportar fallas de sus equipos.');
    }
    if (ordenes.some(ot => ot.idActivo === equipo.idActivo && estaActiva(ot))) {
      throw new Error('Este equipo ya tiene una OT activa.');
    }
    if (!obtenerFallas(equipo.familia).includes(falla)) {
      throw new Error('Selecciona una falla de la lista.');
    }
    comentario = typeof comentario === 'string' ? comentario.trim() : '';
    if (falla === 'Otra' && !comentario) throw new Error('Describe la falla para enviar el reporte.');

    const ahora = new Date();
    const fechaApertura = ahora.toISOString();
    const estado = 'Abierta';
    return {
      id: crypto.randomUUID(), folio: `OT ${String(numero).padStart(4, '0')}`,
      idActivo: equipo.idActivo, solicitanteId: usuario.id, fechaApertura, falla, comentario,
      condicionUso: 'Pendiente de evaluación', prioridad: equipo.criticidad, estado,
      ...calcularPlazos(equipo.criticidad, fechaApertura),
      enGarantia: garantiaVigente(equipo, ahora), responsableId: null,
      coberturaProveedor: cobertura(equipo, contrato, ahora), gestionesProveedor: [], informeProveedor: null,
      historial: [{
        fecha: fechaApertura, usuarioId: usuario.id, estadoAnterior: null, estadoNuevo: estado,
        motivoEspera: null, comentario
      }],
      informe: null, liberaciones: [], recepciones: [], fechaCierre: null
    };
  }

  function garantiaVigente(equipo, fecha = new Date()) {
    return fechaLocal(fecha) <= equipo.garantiaHasta;
  }

  function fechaLocal(fecha) {
    return [
      fecha.getFullYear(), String(fecha.getMonth() + 1).padStart(2, '0'),
      String(fecha.getDate()).padStart(2, '0')
    ].join('-');
  }

  function situacionContrato(contrato, hoy = fechaLocal(new Date())) {
    const dias = (Date.parse(contrato.fechaVencimiento) - Date.parse(hoy)) / 86400000;
    return hoy < contrato.fechaInicio ? 'No iniciado' : dias < 0 ? 'Vencido' : dias <= 90 ? 'Por vencer' : 'Vigente';
  }

  function cobertura(equipo, contrato, fecha) {
    return { garantia: garantiaVigente(equipo, fecha),
      contrato: Boolean(contrato && ['Vigente', 'Por vencer'].includes(situacionContrato(contrato, fechaLocal(fecha)))) };
  }

  function completarProveedor(ot, equipo, contrato) {
    return { ...ot,
      coberturaProveedor: ot.coberturaProveedor ?? cobertura(equipo, contrato, new Date(ot.fechaApertura)),
      gestionesProveedor: ot.gestionesProveedor ?? [], informeProveedor: ot.informeProveedor ?? null };
  }

  function tieneCobertura(ot) {
    return Boolean(ot.coberturaProveedor?.garantia || ot.coberturaProveedor?.contrato);
  }

  function datosProveedor(equipo, contrato) {
    return {
      proveedor: texto(contrato?.proveedor) || texto(equipo?.proveedor),
      contacto: texto(contrato?.contacto)
    };
  }

  function ultimaExcepcionProveedor(ot) {
    const ultima = ot.gestionesProveedor?.at(-1);
    return ['No cubre', 'No interviene'].includes(ultima?.tipo) ? ultima : null;
  }

  function rutaProveedor(ot) {
    return ot.estado === 'Con proveedor' || (['Por aprobar', 'Por recepcionar', 'Cerrada'].includes(ot.estado) &&
      ot.historial.findLast(paso => paso.estadoNuevo === 'Por aprobar' && paso.estadoAnterior !== paso.estadoNuevo)
        ?.estadoAnterior === 'Con proveedor');
  }

  function informeVigente(ot) {
    return rutaProveedor(ot) ? ot.informeProveedor : ot.informe;
  }

  function validarInformeProveedor(datos, ot, ahora, adjuntos) {
    const entrega = Date.parse(datos?.fechaEntrega);
    const inicio = ot.gestionesProveedor.findLast(item => item.tipo === 'A cargo')?.fecha;
    if (!inicio || !Number.isFinite(entrega) || entrega < Date.parse(inicio) || entrega > Date.parse(ahora)) {
      throw new Error('La fecha de entrega debe estar entre la entrega al proveedor y el momento actual.');
    }
    if (!datos.adjuntoId || !adjuntos?.has(datos.adjuntoId)) throw new Error('Adjunta el documento del proveedor.');
    return { fechaEntrega: new Date(entrega).toISOString(), adjuntoId: datos.adjuntoId, nombreArchivo: datos.nombreArchivo };
  }

  function enEvaluacion(ot) {
    return ['Abierta', 'Asignada'].includes(ot.estado);
  }

  function validarTecnico(ot, usuario) {
    if (usuario?.rol !== 'tecnico' || ot.responsableId !== usuario.id) {
      throw new Error('Solo el técnico responsable puede trabajar en esta OT.');
    }
  }

  function liberacionVigente(ot) {
    if (!['Por recepcionar', 'Cerrada'].includes(ot.estado)) return null;
    const firma = ot.liberaciones?.at(-1);
    const paso = ot.historial.findLast(item => item.estadoNuevo === 'Por recepcionar' && item.estadoAnterior !== item.estadoNuevo);
    return firma?.imagen && paso?.fecha === firma.fecha ? firma : null;
  }

  function enCorreccionPorRecepcion(ot) {
    return ['En proceso', 'En espera'].includes(ot.estado) && ot.recepciones?.at(-1)?.conforme === false &&
      ot.historial.findLast(paso => paso.estadoAnterior === 'Por recepcionar')?.estadoNuevo === 'En proceso';
  }

  function actualizarOT({ ot, equipo, contrato, usuario, accion, datos, tecnicos }) {
    ot = completarProveedor(ot, equipo, contrato);
    if (!estaActiva(ot)) throw new Error('La OT ya está cerrada o anulada.');
    if (accion === 'recepcionar') {
      if (usuario?.rol !== 'servicio' || usuario.id !== ot.solicitanteId || equipo?.servicio !== usuario.servicio) {
        throw new Error('Solo el servicio solicitante puede registrar la recepción.');
      }
    } else if (['iniciar', 'enviarInforme'].includes(accion) ||
        (['esperar', 'reanudar'].includes(accion) && usuario?.rol !== 'jefe')) {
      validarTecnico(ot, usuario);
    } else if (usuario?.rol !== 'jefe') {
      throw new Error('Solo la jefatura puede realizar esta acción.');
    }
    const comentario = typeof datos.comentario === 'string' ? datos.comentario.trim() : '';
    const paso = {
      fecha: new Date().toISOString(), usuarioId: usuario.id, estadoAnterior: ot.estado,
      estadoNuevo: ot.estado, motivoEspera: null, comentario, accion
    };
    let cambios;
    const gestion = (tipo, campos) => ({ gestionesProveedor: [...ot.gestionesProveedor, {
      tipo, fecha: paso.fecha, usuarioId: usuario.id, ...campos
    }] });
    const proveedor = rutaProveedor(ot);
    if (proveedor) paso.rutaProveedor = true;
    const pendienteProveedor = ot.estado === 'Abierta' && tieneCobertura(ot) && !ultimaExcepcionProveedor(ot);
    if (pendienteProveedor && ['prioridad', 'condicion', 'anular'].includes(accion)) {
      throw new Error('Registra primero la decisión del proveedor.');
    }
    switch (accion) {
      case 'proveedorACargo':
      case 'proveedorNoCubre': {
        if (ot.estado !== 'Abierta' || !tieneCobertura(ot)) throw new Error('Esta decisión requiere una OT abierta con cobertura.');
        if (accion === 'proveedorACargo') {
          paso.estadoNuevo = 'Con proveedor';
          cambios = { ...gestion('A cargo', { ...datosProveedor(equipo, contrato), comentario }),
            responsableId: null, condicionUso: 'Pendiente de evaluación', indicacionesUso: '', informeProveedor: null };
        } else {
          if (!motivosSinCobertura.includes(datos.motivo) || !comentario) throw new Error('Selecciona un motivo e ingresa un comentario.');
          paso.motivoProveedor = datos.motivo;
          const { proveedor } = datosProveedor(equipo, contrato);
          cambios = gestion('No cubre', { proveedor, motivo: datos.motivo, comentario });
        }
        break;
      }
      case 'informeProveedor':
      case 'proveedorNoInterviene': {
        if (ot.estado !== 'Con proveedor') throw new Error('Esta decisión requiere una OT con el proveedor.');
        if (accion === 'informeProveedor') {
          const informeProveedor = validarInformeProveedor(datos, ot, paso.fecha, datos.adjuntosVerificados);
          paso.estadoNuevo = 'Por aprobar';
          cambios = { ...gestion('Informe registrado', { adjuntoId: informeProveedor.adjuntoId,
            nombreArchivo: informeProveedor.nombreArchivo }), informeProveedor };
        } else {
          const motivo = texto(datos.motivo);
          if (!motivo || !datos.adjuntosVerificados?.has(datos.adjuntoId)) {
            throw new Error('Ingresa el motivo y adjunta el documento del proveedor.');
          }
          paso.estadoNuevo = 'Abierta';
          paso.motivoProveedor = motivo;
          cambios = gestion('No interviene', { motivo, adjuntoId: datos.adjuntoId, nombreArchivo: datos.nombreArchivo });
        }
        break;
      }
      case 'iniciar':
        if (ot.estado !== 'Asignada') throw new Error('Solo se puede iniciar una OT asignada.');
        paso.estadoNuevo = 'En proceso';
        break;
      case 'esperar':
        if (ot.estado !== 'En proceso') throw new Error('Solo se puede poner en espera una OT en proceso.');
        if (!motivosEspera.includes(datos.motivoEspera) || !comentario) {
          throw new Error('Selecciona un motivo de espera e ingresa un comentario.');
        }
        paso.estadoNuevo = 'En espera';
        paso.motivoEspera = datos.motivoEspera;
        break;
      case 'reanudar':
        if (ot.estado !== 'En espera') throw new Error('La OT debe estar en espera para reanudarla.');
        paso.estadoNuevo = 'En proceso';
        break;
      case 'enviarInforme':
        if (ot.estado !== 'En proceso') throw new Error('Reanuda la OT antes de enviar el informe.');
        paso.estadoNuevo = 'Por aprobar';
        cambios = {
          informe: informeTecnico.validar(datos.informe, ot, datos.repuestos, paso.fecha, tecnicos),
          borradorInforme: null, revisionInforme: null
        };
        break;
      case 'devolver':
        if (ot.estado !== 'Por aprobar') throw new Error('Solo se puede devolver una OT por aprobar.');
        if (!motivosDevolucion.includes(datos.motivoDevolucion)) throw new Error('Selecciona el motivo de devolución.');
        if (!comentario) throw new Error('Ingresa el comentario de devolución.');
        paso.estadoNuevo = proveedor ? 'Con proveedor' : 'En proceso';
        paso.responsableId = ot.responsableId;
        paso.motivoDevolucion = datos.motivoDevolucion;
        cambios = proveedor ? gestion('Devolución', { motivo: datos.motivoDevolucion, comentario })
          : { borradorInforme: ot.informe, revisionInforme: null };
        break;
      case 'liberar': {
        if (ot.estado !== 'Por aprobar') throw new Error('Solo se puede liberar una OT por aprobar.');
        if (datos.aceptaDeclaracion !== true) throw new Error('Confirma la declaración de liberación.');
        if (datos.firmaValida !== true || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(datos.imagen ?? '')) {
          throw new Error('Dibuja la firma de jefatura antes de liberar.');
        }
        try {
          if (proveedor) {
            validarInformeProveedor(ot.informeProveedor, ot, paso.fecha, datos.adjuntosVerificados);
            if (!veredictosProveedor.includes(datos.veredicto)) throw new Error('Selecciona el veredicto del equipo.');
          } else {
            if (!ot.informe) throw new Error('La OT no tiene un informe enviado.');
            const revisado = informeTecnico.validar(ot.informe, ot, datos.repuestos, paso.fecha, tecnicos);
            if (revisado.equipoVerificacion.some(equipo => !datos.adjuntosVerificados?.has(equipo.adjuntoId))) {
              throw new Error('Falta un certificado de calibración adjunto.');
            }
          }
        } catch (error) {
          throw new Error(`No se pudo liberar la OT. ${error.message}`);
        }
        paso.estadoNuevo = 'Por recepcionar';
        cambios = {
          ...(proveedor ? { informeProveedor: { ...ot.informeProveedor, veredicto: datos.veredicto } } : {}),
          liberaciones: [...(ot.liberaciones ?? []), {
            usuarioId: usuario.id, nombre: usuario.nombre, fecha: paso.fecha,
            imagen: datos.imagen, declaracion: declaracionLiberacion,
            ...(proveedor ? { veredicto: datos.veredicto } : {})
          }]
        };
        break;
      }
      case 'recordarRecepcion':
        if (ot.estado !== 'Por recepcionar' || !liberacionVigente(ot)) {
          throw new Error('Solo se puede recordar la recepción de una OT liberada.');
        }
        break;
      case 'recepcionar': {
        if (ot.estado !== 'Por recepcionar' || !liberacionVigente(ot)) {
          throw new Error('La OT debe tener una liberación vigente para registrar la recepción.');
        }
        const nombreReceptor = datos.nombreReceptor?.trim();
        const cargo = datos.cargo?.trim();
        if (!nombreReceptor || !cargo) throw new Error('Ingresa el nombre y cargo de quien recibe.');
        if (typeof datos.conforme !== 'boolean') throw new Error('Selecciona si la recepción es conforme.');
        const conforme = datos.conforme;
        if (!conforme && !comentario) throw new Error('Ingresa el motivo de la recepción no conforme.');
        if (conforme && (datos.firmaValida !== true || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(datos.imagen ?? ''))) {
          throw new Error('Dibuja la firma de recepción para cerrar la OT.');
        }
        paso.estadoNuevo = conforme ? 'Cerrada' : proveedor ? 'Con proveedor' : 'En proceso';
        paso.responsableId = ot.responsableId;
        paso.conforme = conforme;
        cambios = {
          recepciones: [...(ot.recepciones ?? []), {
            usuarioId: usuario.id, nombreReceptor, cargo, fecha: paso.fecha,
            conforme, comentario, imagen: conforme ? datos.imagen : null
          }],
          fechaCierre: conforme ? paso.fecha : null,
          ...(!conforme && proveedor ? gestion('Devolución', { motivo: 'Recepción no conforme', comentario }) : {}),
          ...(!conforme && !proveedor ? { borradorInforme: ot.informe, revisionInforme: null } : {})
        };
        break;
      }
      case 'asignar': {
        if (proveedor || (tieneCobertura(ot) && !ultimaExcepcionProveedor(ot))) {
          throw new Error('Registra que el proveedor no cubre o no interviene antes de asignar la OT.');
        }
        const tecnico = tecnicos.find(item => item.id === datos.responsableId);
        if (!tecnico || tecnico.disponibilidad !== 'Disponible') throw new Error('Selecciona un técnico disponible.');
        if (ot.responsableId === tecnico.id && !enCorreccionPorRecepcion(ot)) {
          throw new Error('Ese técnico ya es el responsable.');
        }
        paso.responsableAnteriorId = ot.responsableId;
        paso.responsableId = tecnico.id;
        paso.estadoNuevo = ot.estado === 'Abierta' ? 'Asignada' : ot.estado;
        cambios = { responsableId: tecnico.id };
        break;
      }
      case 'prioridad':
        if (!Object.hasOwn(plazos, datos.prioridad) || datos.prioridad === ot.prioridad) {
          throw new Error('Selecciona una prioridad distinta.');
        }
        if (!comentario) throw new Error('Ingresa la justificación del cambio de prioridad.');
        paso.prioridadAnterior = ot.prioridad;
        paso.prioridad = datos.prioridad;
        cambios = { prioridad: datos.prioridad, ...calcularPlazos(datos.prioridad, ot.fechaApertura) };
        break;
      case 'condicion': {
        if (!enEvaluacion(ot)) throw new Error('La condición de uso solo se puede definir en una OT abierta o asignada.');
        if (!['Operativo con falla', 'Fuera de servicio'].includes(datos.condicionUso)) {
          throw new Error('Selecciona una condición de uso.');
        }
        if (!comentario) throw new Error('Ingresa la justificación de la decisión.');
        const indicaciones = typeof datos.indicacionesUso === 'string' ? datos.indicacionesUso.trim() : '';
        if (datos.condicionUso === 'Operativo con falla' && !indicaciones) {
          throw new Error('Ingresa las indicaciones para el servicio clínico.');
        }
        paso.condicionUso = datos.condicionUso;
        paso.indicacionesUso = datos.condicionUso === 'Operativo con falla' ? indicaciones : '';
        cambios = { condicionUso: paso.condicionUso, indicacionesUso: paso.indicacionesUso };
        break;
      }
      case 'anular':
        if (!enEvaluacion(ot)) throw new Error('Solo se pueden anular OT abiertas o asignadas.');
        if (!comentario) throw new Error('Ingresa el motivo de anulación.');
        paso.estadoNuevo = 'Anulada';
        cambios = {};
        break;
      default:
        throw new Error('Acción de OT desconocida.');
    }
    return { ...ot, ...cambios, estado: paso.estadoNuevo, historial: [...ot.historial, paso] };
  }

  function validarDisponibilidad(usuario, tecnico, disponibilidad, motivoAusencia) {
    if (usuario?.rol !== 'jefe' || !tecnico) throw new Error('Solo la jefatura puede actualizar a un técnico.');
    if (!['Disponible', 'Ausente'].includes(disponibilidad)) throw new Error('Selecciona una disponibilidad válida.');
    if (disponibilidad === 'Ausente' && !motivosAusencia.includes(motivoAusencia)) {
      throw new Error('Selecciona el motivo de ausencia.');
    }
    return { disponibilidad, motivoAusencia: disponibilidad === 'Ausente' ? motivoAusencia : null };
  }

  function inicioEtapa(ot) {
    return ot.historial.findLast(paso => paso.estadoAnterior !== paso.estadoNuevo)?.fecha ?? ot.fechaApertura;
  }

  function tiemposPorEstado(ot, ahora = Date.now()) {
    const cambios = ot.historial.filter(paso => paso.estadoAnterior !== paso.estadoNuevo);
    const tiempos = {};
    cambios.forEach((paso, indice) => {
      if (!estaActiva({ estado: paso.estadoNuevo })) return;
      const siguiente = cambios[indice + 1];
      const fin = siguiente ? Date.parse(siguiente.fecha) : ahora;
      tiempos[paso.estadoNuevo] = (tiempos[paso.estadoNuevo] ?? 0) + Math.max(0, fin - Date.parse(paso.fecha));
    });
    return tiempos;
  }

  function resumenTiempos(ot) {
    const tiempos = tiemposPorEstado(ot);
    let acumulado = 0;
    const filas = etapas.map(([estado, nombre]) => {
      const anterior = Math.floor(acumulado / 60000);
      acumulado += tiempos[estado] ?? 0;
      return [nombre, Math.floor(acumulado / 60000) - anterior];
    });
    return { filas, total: Math.floor(acumulado / 60000) };
  }

  function inicioAtencion(ot) {
    return ot.historial.find(paso => paso.estadoAnterior !== paso.estadoNuevo &&
      ['En proceso', 'Con proveedor'].includes(paso.estadoNuevo))?.fecha;
  }

  function notificaciones(ordenes, usuario) {
    return ordenes.flatMap(ot => ot.historial.flatMap((paso, indice) => {
      const cambioEstado = paso.estadoAnterior !== paso.estadoNuevo;
      const apertura = paso.estadoAnterior == null && paso.estadoNuevo === 'Abierta';
      const accionProveedor = ['proveedorACargo', 'proveedorNoCubre', 'informeProveedor', 'proveedorNoInterviene'].includes(paso.accion)
        || paso.estadoNuevo === 'Con proveedor' || Boolean(paso.rutaProveedor);
      if (accionProveedor && paso.usuarioId === usuario.id) return [];
      const esSolicitante = usuario.id === ot.solicitanteId;
      const avisaJefatura = usuario.rol === 'jefe' &&
        cambioEstado && (apertura || paso.estadoNuevo === 'Por aprobar' || paso.estadoAnterior === 'Por recepcionar');
      const avisaTecnico = usuario.rol === 'tecnico' &&
        (['asignar', 'devolver'].includes(paso.accion) || (paso.accion === 'recepcionar' && paso.conforme === false)) &&
        paso.responsableId === usuario.id;
      const avisaServicio = esSolicitante && (cambioEstado || ['condicion', 'recordarRecepcion', 'proveedorNoCubre'].includes(paso.accion));
      if (!avisaServicio && !avisaJefatura && !avisaTecnico) return [];
      let mensaje = apertura
        ? (esSolicitante ? 'Solicitud registrada' : 'Nueva solicitud de mantenimiento')
        : paso.estadoNuevo;
      if (avisaTecnico) mensaje = paso.responsableAnteriorId ? 'OT reasignada a ti' : 'OT asignada a ti';
      if (avisaTecnico && paso.accion === 'asignar' && paso.responsableAnteriorId === paso.responsableId) {
        mensaje = 'Responsable confirmado para corregir la recepción no conforme';
      }
      if (paso.accion === 'devolver') {
        const aviso = avisaTecnico ? 'OT devuelta para corrección'
          : paso.estadoNuevo === 'Con proveedor' ? 'OT devuelta al proveedor' : 'OT devuelta al técnico';
        mensaje = [aviso, paso.motivoDevolucion, avisaTecnico ? paso.comentario : ''].filter(Boolean).join(' · ');
      }
      if (paso.accion === 'liberar') mensaje = 'Equipo liberado para entrega · pendiente de recepción';
      if (paso.accion === 'proveedorNoCubre') mensaje = 'Se registró la decisión del proveedor · OT abierta';
      if (paso.accion === 'recordarRecepcion') mensaje = 'Recordatorio de jefatura: recepción pendiente';
      if (paso.accion === 'recepcionar') mensaje = paso.conforme ? 'Recepción conforme · OT cerrada'
        : 'Recepción no conforme';
      if (paso.accion === 'condicion') {
        mensaje = paso.condicionUso === 'Operativo con falla'
          ? `Usar con precaución: ${paso.indicacionesUso}` : 'No usar: equipo fuera de servicio';
      }
      return [{
        id: `${ot.id}:${paso.fecha}:${indice}`, destinatarioId: usuario.id,
        otId: ot.id, mensaje: `${ot.folio} · ${mensaje}`, fecha: paso.fecha
      }];
    })).sort((a, b) => b.fecha.localeCompare(a.fecha));
  }

  return {
    abrir, garantiaVigente, estaActiva, estaAtrasada, enEvaluacion, liberacionVigente, enCorreccionPorRecepcion,
    actualizarOT, validarDisponibilidad, listarPlazos, situacionContrato, completarProveedor, tieneCobertura, datosProveedor,
    ultimaExcepcionProveedor, rutaProveedor, informeVigente, motivosSinCobertura, veredictosProveedor,
    etapasCarga, motivosAusencia, motivosEspera, motivosDevolucion, declaracionLiberacion, validarTecnico,
    inicioEtapa, inicioAtencion, tiemposPorEstado, resumenTiempos, notificaciones,
    estadosActivos: () => etapas.map(([estado]) => estado)
  };
})();
