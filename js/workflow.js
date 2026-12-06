const workflow = (() => {
  const plazos = { Alta: [2, 24], Media: [8, 72], Baja: [24, 168] };

  function estaActiva(ot) {
    return ot.estado !== 'Cerrada' && ot.estado !== 'Anulada';
  }

  function abrir({ equipo, usuario, ordenes, numero, falla, comentario }) {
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
    const fechaLocal = [
      ahora.getFullYear(), String(ahora.getMonth() + 1).padStart(2, '0'),
      String(ahora.getDate()).padStart(2, '0')
    ].join('-');
    const [horasInicio, horasCierre] = plazos[equipo.criticidad];
    const vencimiento = horas => new Date(ahora.getTime() + horas * 3600000).toISOString();
    const estado = 'Abierta';
    return {
      id: crypto.randomUUID(), folio: `OT ${String(numero).padStart(4, '0')}`,
      idActivo: equipo.idActivo, solicitanteId: usuario.id, fechaApertura, falla, comentario,
      condicionUso: 'Pendiente de evaluación', prioridad: equipo.criticidad, estado,
      limiteInicio: vencimiento(horasInicio), limiteCierre: vencimiento(horasCierre),
      enGarantia: fechaLocal <= equipo.garantiaHasta, responsableId: null,
      historial: [{
        fecha: fechaApertura, usuarioId: usuario.id, estadoAnterior: null, estadoNuevo: estado,
        motivoEspera: null, comentario
      }],
      informe: null, liberaciones: [], recepciones: [], fechaCierre: null
    };
  }

  function notificaciones(ordenes, usuario) {
    return ordenes.flatMap(ot => ot.historial.flatMap((paso, indice) => {
      if (paso.estadoAnterior === paso.estadoNuevo) return [];
      const apertura = paso.estadoNuevo === 'Abierta';
      const esSolicitante = usuario.id === ot.solicitanteId;
      const avisaJefatura = usuario.rol === 'jefe' &&
        (apertura || paso.estadoNuevo === 'Por aprobar' || paso.estadoAnterior === 'Por recepcionar');
      if (!esSolicitante && !avisaJefatura) return [];
      const mensaje = apertura
        ? (esSolicitante ? 'Solicitud registrada' : 'Nueva solicitud de mantenimiento')
        : paso.estadoNuevo;
      return [{
        id: `${ot.id}:${paso.fecha}:${indice}`, destinatarioId: usuario.id,
        otId: ot.id, mensaje: `${ot.folio} · ${mensaje}`, fecha: paso.fecha
      }];
    })).sort((a, b) => b.fecha.localeCompare(a.fecha));
  }

  return { abrir, estaActiva, notificaciones };
})();
