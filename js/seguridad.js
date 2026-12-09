const seguridadElectrica = (() => {
  const config = {
    norma: 'IEC 60601-1',
    siNo: ['Sí', 'No'],
    clases: ['Clase I', 'Clase II', 'Alimentación interna'],
    partes: ['Sin parte aplicada', 'Tipo B', 'Tipo BF', 'Tipo CF'],
    opcionesInspeccion: ['Cumple', 'No cumple', 'No aplica'],
    inspeccion: {
      carcasa: 'Carcasa y conectores',
      cable: 'Cable y enchufe de red',
      etiquetas: 'Etiquetas y rotulado',
      fusibles: 'Fusibles'
    },
    condiciones: ['Condición normal', 'Primer defecto'],
    limites: {
      proteccion: { desmontable: 0.10, fijo: 0.20 },
      tierra: [5, 10],
      contacto: [0.1, 0.5],
      paciente: { 'Tipo B': [0.1, 0.5], 'Tipo BF': [0.1, 0.5], 'Tipo CF': [0.01, 0.05] }
    }
  };

  function filas({ aplica, clase, parteAplicada, cableDesmontable }) {
    if (!aplica || !config.clases.includes(clase) || !config.partes.includes(parteAplicada) ||
        (clase === 'Clase I' && typeof cableDesmontable !== 'boolean')) return [];
    const datos = [];
    const fugas = (parametro, limites) => config.condiciones.map((condicion, indice) =>
      ({ parametro, condicion, unidad: 'mA', limite: limites[indice] }));
    if (clase === 'Clase I') {
      datos.push({
        parametro: 'Impedancia del conductor de protección',
        condicion: cableDesmontable ? 'Desde la entrada de red del equipo' : 'Desde el enchufe del cable fijo', unidad: 'Ω',
        limite: cableDesmontable ? config.limites.proteccion.desmontable : config.limites.proteccion.fijo
      }, ...fugas('Corriente de fuga a tierra', config.limites.tierra));
    }
    datos.push(...fugas('Corriente de contacto', config.limites.contacto));
    if (Object.hasOwn(config.limites.paciente, parteAplicada)) {
      datos.push(...fugas('Corriente de fuga del paciente', config.limites.paciente[parteAplicada]));
    }
    return datos;
  }

  function numeroMedido(valor) {
    const texto = String(valor ?? '').trim();
    if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(texto)) return null;
    const numero = Number(texto.replace(',', '.'));
    return Number.isFinite(numero) ? numero : null;
  }

  function evaluar(datos) {
    const aplica = datos.aplica;
    const base = {
      aplica, motivo: aplica === false ? datos.motivo?.trim() ?? '' : '', norma: config.norma,
      clase: '', parteAplicada: '', cableDesmontable: null, inspeccion: {}, mediciones: [],
      instrumentoId: null, resultado: aplica === false ? 'No aplica' : null,
      observaciones: datos.observaciones?.trim() ?? ''
    };
    if (aplica !== true) return base;
    const inspeccion = Object.fromEntries(Object.keys(config.inspeccion).map(campo =>
      [campo, datos.inspeccion?.[campo] ?? '']));
    const mediciones = filas(datos).map((fila, indice) => {
      const medido = numeroMedido(datos.mediciones?.[indice]?.medido);
      return { ...fila, medido, cumple: medido === null ? null : medido <= fila.limite };
    });
    const valores = Object.values(inspeccion);
    let resultado = null;
    if (valores.includes('No cumple') || mediciones.some(fila => fila.cumple === false)) resultado = 'Rechazada';
    else if (valores.every(valor => config.opcionesInspeccion.includes(valor)) &&
        mediciones.length && mediciones.every(fila => fila.cumple)) resultado = 'Aprobada';
    return {
      ...base, clase: datos.clase, parteAplicada: datos.parteAplicada,
      cableDesmontable: datos.clase === 'Clase I' ? datos.cableDesmontable : null,
      inspeccion, mediciones, instrumentoId: datos.instrumentoId || null, resultado
    };
  }

  function validar(datos, instrumentos, veredicto) {
    if (typeof datos?.aplica !== 'boolean') throw new Error('Indica si aplica la verificación de seguridad eléctrica.');
    const evaluada = evaluar(datos);
    if (!evaluada.aplica) {
      if (!evaluada.motivo) throw new Error('Ingresa el motivo por el que no aplica la seguridad eléctrica.');
      return evaluada;
    }
    if (!evaluada.mediciones.length) throw new Error('Completa la clasificación de seguridad eléctrica.');
    if (!Object.values(evaluada.inspeccion).every(valor => config.opcionesInspeccion.includes(valor))) {
      throw new Error('Completa los cuatro puntos de la inspección visual.');
    }
    if (evaluada.mediciones.some(fila => fila.medido === null)) {
      throw new Error('Ingresa un valor medido mayor o igual a 0 en cada fila de seguridad eléctrica.');
    }
    if (!instrumentos.some(item => item.id && item.id === evaluada.instrumentoId)) {
      throw new Error('Selecciona el analizador de seguridad eléctrica utilizado.');
    }
    if (evaluada.resultado === 'Rechazada') {
      if (!evaluada.observaciones) throw new Error('Agrega observaciones por el resultado rechazado de seguridad eléctrica.');
      if (!['Fuera de servicio', 'Propuesto para baja'].includes(veredicto)) {
        throw new Error('Si la seguridad eléctrica es rechazada, selecciona Fuera de servicio o Propuesto para baja.');
      }
    }
    return evaluada;
  }

  return { config, filas, evaluar, validar };
})();
