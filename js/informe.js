const informeTecnico = (() => {
  const campos = [
    ['causa', 'Causa de la falla', ['Desgaste', 'Error de uso', 'Falla electrónica', 'Falla mecánica',
      'Accesorio', 'Software', 'Alimentación eléctrica', 'No se detectó falla', 'Otra']],
    ['diagnostico', 'Diagnóstico', 'textarea'],
    ['verificacionFuncional', 'Verificación funcional', ['Aprobada', 'Rechazada']],
    ['seguridadElectrica', 'Seguridad eléctrica', ['Aprobada', 'Rechazada', 'No aplica']],
    ['fechaInicio', 'Inicio de la intervención', 'datetime-local'],
    ['fechaTermino', 'Término de la intervención', 'datetime-local'],
    ['horasHombre', 'Horas-hombre', 'number'],
    ['resultado', 'Resultado', ['Reparado', 'Reparado con observaciones', 'No reparado']],
    ['veredicto', 'Veredicto', ['Operativo', 'Operativo con observaciones', 'Fuera de servicio', 'Propuesto para baja']],
    ['observaciones', 'Observaciones y recomendaciones', 'textarea']
  ];
  const camposMedicion = [
    ['parametro', 'Parámetro'], ['unidad', 'Unidad'], ['referencia', 'Referencia', 'number'],
    ['minimo', 'Mínimo', 'number'], ['maximo', 'Máximo', 'number'], ['medido', 'Valor medido', 'number']
  ];
  const camposEquipo = [
    ['nombre', 'Nombre'], ['marca', 'Marca'], ['modelo', 'Modelo'], ['serie', 'Serie'],
    ['numeroCertificado', 'N° de certificado'], ['fechaCalibracion', 'Fecha de calibración', 'date'],
    ['vencimientoCalibracion', 'Vencimiento de calibración', 'date']
  ];
  const camposCosto = [
    ['manoObra', 'Costo de mano de obra ($)'], ['servicioExterno', 'Costo de servicio externo ($)']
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

  function validar(datos, ot, catalogo, fechaEnvio, tecnicos) {
    const informe = { ...datos };
    for (const [nombre, etiqueta, tipo] of campos) {
      const valor = datos[nombre];
      if (nombre !== 'observaciones' && (typeof valor !== 'string' || !valor.trim() ||
          (Array.isArray(tipo) && !tipo.includes(valor)))) {
        throw new Error(`Completa el campo «${etiqueta}».`);
      }
    }
    if (datos.causa === 'Otra' && !datos.detalleCausa?.trim()) throw new Error('Describe la causa de la falla.');
    informe.detalleCausa = datos.causa === 'Otra' ? datos.detalleCausa.trim() : null;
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

    if (!datos.mediciones.length) throw new Error('Agrega al menos una medición.');
    informe.mediciones = datos.mediciones.map((fila, indice) => {
      const { parametro, unidad, referencia, minimo, maximo, medido } = fila;
      if (!parametro || !unidad || ![referencia, minimo, maximo, medido].every(numero) ||
          Number(minimo) > Number(maximo)) {
        throw new Error(`Completa la medición ${indice + 1} y revisa sus límites.`);
      }
      return {
        parametro, unidad, referencia: Number(referencia), minimo: Number(minimo),
        maximo: Number(maximo), medido: Number(medido),
        cumple: Number(medido) >= Number(minimo) && Number(medido) <= Number(maximo)
      };
    });
    if (['Operativo', 'Operativo con observaciones'].includes(datos.veredicto)) {
      if (datos.verificacionFuncional !== 'Aprobada' || datos.seguridadElectrica === 'Rechazada') {
        throw new Error('El veredicto operativo exige verificación funcional aprobada y seguridad eléctrica sin rechazo.');
      }
      if (informe.mediciones.some(fila => !fila.cumple) && !datos.observaciones?.trim()) {
        throw new Error('Registra una observación por las mediciones fuera de rango.');
      }
    }

    if (!datos.equipoVerificacion.length) throw new Error('Agrega al menos un equipo de verificación.');
    for (const [indice, equipo] of datos.equipoVerificacion.entries()) {
      const { fechaCalibracion, vencimientoCalibracion } = equipo;
      if (camposEquipo.some(([campo]) => !equipo[campo]) || !equipo.adjuntoId) {
        throw new Error(`Completa el equipo de verificación ${indice + 1} y adjunta su certificado de calibración.`);
      }
      if (!fechaValida(fechaCalibracion) || !fechaValida(vencimientoCalibracion) ||
          fechaCalibracion > calendario(inicio) || vencimientoCalibracion < calendario(termino)) {
        throw new Error(`La calibración del equipo de verificación ${indice + 1} debe estar vigente durante la intervención.`);
      }
    }
    informe.repuestos = validarRepuestos(datos.repuestos, catalogo);
    if (informe.repuestos.length) {
      const costos = {};
      for (const [campo, etiqueta] of camposCosto) {
        if (!numero(datos.costos[campo]) || !Number.isSafeInteger(Number(datos.costos[campo])) || Number(datos.costos[campo]) < 0) {
          throw new Error(`Ingresa un valor en pesos para «${etiqueta}».`);
        }
        costos[campo] = Number(datos.costos[campo]);
      }
      costos.repuestos = informe.repuestos.reduce((total, repuesto) => total + repuesto.costo, 0);
      costos.total = costos.manoObra + costos.servicioExterno + costos.repuestos;
      informe.costos = costos;
    } else {
      informe.costos = null;
    }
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
      if (total > repuesto.stockInicial) {
        throw new Error(`Stock insuficiente para ${repuesto.nombre}. Puedes dejar la OT en espera por repuesto.`);
      }
      cantidades.set(codigo, total);
      return { codigo, nombre: repuesto.nombre, cantidad, costoUnitario: repuesto.costoUnitario, costo: cantidad * repuesto.costoUnitario };
    });
  }

  return { campos, camposMedicion, camposEquipo, camposCosto, calendario, validar };
})();
