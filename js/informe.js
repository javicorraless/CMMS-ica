const informeTecnico = (() => {
  const opcionesCumplimiento = ['Equipo Cumple', 'Equipo No Cumple'];

  function textoVeredicto(veredicto) {
    return veredicto ? `Equipo ${veredicto.toLocaleLowerCase('es-CL')}` : '';
  }

  function nombresInstrumentos(material = '') {
    return Array.from(material.matchAll(/(?<![\p{L}\p{N}_])calibrad[oa](?![\p{L}\p{N}_])/giu), coincidencia => {
      const nombre = material.slice(0, coincidencia.index).match(/[\p{L}\p{N}]+(?:[-/][\p{L}\p{N}]+)*\s*$/u)?.[0].trim();
      return nombre ? nombre[0].toLocaleUpperCase('es-CL') + nombre.slice(1) : 'Instrumento o simulador';
    });
  }
  const campos = [
    ['causa', 'Causa de la falla', ['Desgaste', 'Error de uso', 'Falla electrónica', 'Falla mecánica',
      'Accesorio', 'Software', 'Alimentación eléctrica', 'No se detectó falla', 'Otra']],
    ['diagnostico', 'Diagnóstico', 'textarea'],
    ['fechaInicio', 'Inicio de la intervención', 'datetime-local'],
    ['fechaTermino', 'Término de la intervención', 'datetime-local'],
    ['horasHombre', 'Horas-hombre', 'number'],
    ['veredicto', 'Veredicto', ['Operativo', 'Operativo con observaciones', 'Fuera de servicio', 'Propuesto para baja']],
    ['observaciones', 'Observaciones y recomendaciones', 'textarea']
  ];
  const camposEquipo = [
    ['nombre', 'Nombre'], ['marca', 'Marca'], ['modelo', 'Modelo'], ['serie', 'Serie'],
    ['numeroCertificado', 'N° de certificado'], ['fechaCalibracion', 'Fecha de calibración', 'date'],
    ['vencimientoCalibracion', 'Vencimiento de calibración', 'date']
  ];

  function calendario(fecha) {
    const dos = numero => String(numero).padStart(2, '0');
    return [fecha.getFullYear(), dos(fecha.getMonth() + 1), dos(fecha.getDate())].join('-');
  }

  function numero(valor) {
    return valor !== '' && valor != null && Number.isFinite(Number(valor));
  }

  function fechaValida(valor) {
    return typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor) &&
      calendario(new Date(valor + 'T12:00:00')) === valor;
  }

  function calibracionVigente(equipo, inicio, termino) {
    const fecha = equipo.fechaCalibracion?.slice(0, 10);
    const vence = equipo.vencimientoCalibracion?.slice(0, 10);
    return fechaValida(fecha) && fechaValida(vence) && fecha <= calendario(inicio) && vence >= calendario(termino);
  }

  function resumenVerificaciones(informe) {
    if (!informe) return [];
    const instrumentos = informe.equipoVerificacion ?? [];
    const inicio = new Date(informe.fechaInicio);
    const termino = new Date(informe.fechaTermino);
    const verificaciones = [];
    if (!instrumentos.length && informe.seguridadElectrica?.aplica === false &&
        !(informe.pruebasCatalogo ?? []).some(prueba => nombresInstrumentos(prueba.material).length)) {
      verificaciones.push(['Calibración durante la intervención', 'No aplica']);
    } else if (instrumentos.length && instrumentos.every(equipo => calibracionVigente(equipo, inicio, termino))) {
      verificaciones.push(['Calibración durante la intervención', 'Vigente']);
    }
    try {
      const seguridad = seguridadElectrica.validar(informe.seguridadElectrica, instrumentos, informe.veredicto);
      verificaciones.push(['Seguridad eléctrica', seguridad.resultado]);
      validarObservaciones(informe);
      if (campos.find(([campo]) => campo === 'veredicto')[2].includes(informe.veredicto)) {
        verificaciones.push(['Coherencia del veredicto', 'Validada']);
      }
    } catch {
      // Los informes anteriores pueden no tener una verificación de seguridad registrada.
    }
    return verificaciones;
  }

  function validarObservaciones(informe) {
    if (['Operativo', 'Operativo con observaciones'].includes(informe.veredicto) &&
        informe.pruebasCatalogo?.some(prueba => prueba.cumplimiento === 'Equipo No Cumple') &&
        !informe.observaciones?.trim()) {
      throw new Error('Registra una observación por las pruebas que no cumplen.');
    }
  }

  function validar(datos, ot, catalogo, fechaEnvio, tecnicos) {
    const informe = { ...datos };
    for (const [nombre, etiqueta, tipo] of campos) {
      const valor = datos[nombre];
      if (!['observaciones', 'horasHombre'].includes(nombre) && (typeof valor !== 'string' || !valor.trim() ||
          (Array.isArray(tipo) && !tipo.includes(valor)))) {
        throw new Error(`Completa el campo «${etiqueta}».`);
      }
    }
    if (datos.causa === 'Otra' && !datos.detalleCausa?.trim()) throw new Error('Describe la causa de la falla.');
    informe.detalleCausa = datos.causa === 'Otra' ? datos.detalleCausa.trim() : null;
    for (const [indice, prueba] of (datos.pruebasCatalogo ?? []).entries()) {
      if (!prueba.resultadoMedido || !opcionesCumplimiento.includes(prueba.cumplimiento)) {
        throw new Error(`Completa el resultado medido y el cumplimiento de la prueba ${indice + 1}.`);
      }
      const requeridos = nombresInstrumentos(prueba.material).length;
      const registrados = datos.equipoVerificacion.filter(equipo => equipo.indicePrueba === indice).length;
      if (registrados !== requeridos) {
        throw new Error(`La prueba ${indice + 1} requiere ${requeridos} registro(s) de instrumento o simulador.`);
      }
    }
    if (!datos.trabajos?.length) throw new Error('Agrega al menos una acción realizada.');
    informe.trabajos = datos.trabajos.map(({ descripcion, ejecutadoPor }, indice) => {
      if (!descripcion?.trim()) throw new Error(`Describe la acción ${indice + 1}.`);
      if (!tecnicos.some(tecnico => tecnico.id === ejecutadoPor)) {
        throw new Error(`Selecciona al técnico que ejecutó la acción ${indice + 1}.`);
      }
      return { descripcion: descripcion.trim(), ejecutadoPor };
    });
    const inicio = new Date(datos.fechaInicio);
    const termino = new Date(datos.fechaTermino);
    if (!(inicio >= new Date(ot.fechaApertura) && termino >= inicio && termino <= new Date(fechaEnvio))) {
      throw new Error('Revisa los tiempos. El inicio debe ser posterior o igual a la apertura y el término debe estar entre el inicio y la hora actual.');
    }
    if (!numero(datos.horasHombre) || Number(datos.horasHombre) < 0) {
      throw new Error('Ingresa un valor válido de horas-hombre.');
    }
    informe.fechaInicio = inicio.toISOString();
    informe.fechaTermino = termino.toISOString();
    informe.horasHombre = Number(datos.horasHombre);

    informe.seguridadElectrica = seguridadElectrica.validar(datos.seguridadElectrica, datos.equipoVerificacion, datos.veredicto);
    validarObservaciones(datos);

    for (const [indice, equipo] of datos.equipoVerificacion.entries()) {
      if (camposEquipo.some(([campo]) => !equipo[campo]) || !equipo.adjuntoId) {
        throw new Error(`Completa el equipo de verificación ${indice + 1} y adjunta su certificado de calibración.`);
      }
      if (!calibracionVigente(equipo, inicio, termino)) {
        throw new Error(`La calibración del equipo de verificación ${indice + 1} debe estar vigente durante la intervención.`);
      }
    }
    informe.repuestos = validarRepuestos(datos.repuestos, catalogo);
    const costoRepuestos = informe.repuestos.reduce((total, repuesto) => total + repuesto.costo, 0);
    informe.costos = informe.repuestos.length ? { repuestos: costoRepuestos, total: costoRepuestos } : null;
    return informe;
  }

  function validarRepuestos(filas, catalogo) {
    const cantidades = new Map();
    return filas.map(({ codigo, cantidad }) => {
      const repuesto = catalogo.find(item => item.codigo === codigo);
      cantidad = Number(cantidad);
      if (!repuesto || !Number.isSafeInteger(cantidad) || cantidad <= 0) {
        throw new Error('Selecciona un repuesto compatible e ingresa una cantidad entera mayor a cero.');
      }
      const total = (cantidades.get(codigo) ?? 0) + cantidad;
      if (total > (repuesto.stockActual ?? repuesto.stockInicial)) {
        throw new Error(`Stock insuficiente para ${repuesto.nombre}. Puedes dejar la OT en espera por repuesto.`);
      }
      cantidades.set(codigo, total);
      return { codigo, nombre: repuesto.nombre, cantidad, costoUnitario: repuesto.costoUnitario, costo: cantidad * repuesto.costoUnitario };
    });
  }

  return { campos, camposEquipo, opcionesCumplimiento, textoVeredicto, nombresInstrumentos, calendario, resumenVerificaciones,
    validar, validarRepuestos };
})();
