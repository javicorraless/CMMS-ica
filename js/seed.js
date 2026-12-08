const usuariosDemo = [
  { id: 'endoscopia', username: 'endoscopia', password: 'demo123', nombre: 'Centro de Endoscopía',
    rol: 'servicio', servicio: 'Centro de Endoscopía' },
  { id: 'jefe', username: 'jefe', password: 'demo123', nombre: 'Jefatura UIC', rol: 'jefe',
    servicio: 'Unidad de Ingeniería Clínica' },
  { id: 'tecnico1', username: 'tecnico1', password: 'demo123', nombre: 'Técnico 1', rol: 'tecnico',
    especialidad: 'Endoscopía y electrocirugía', disponibilidad: 'Disponible', motivoAusencia: null },
  { id: 'tecnico2', username: 'tecnico2', password: 'demo123', nombre: 'Técnico 2', rol: 'tecnico',
    especialidad: 'Equipos biomédicos', disponibilidad: 'Disponible', motivoAusencia: null }
];

const fallasDemoCorregidas = {
  'ENDO-004': ['Interferencia en la imagen', 'Color alterado o interferencia'],
  'ENDO-006': ['Imagen borrosa', 'Imagen borrosa o con manchas'],
  'ENDO-010': ['Canal de aspiración obstruido', 'Canal de aire, agua o aspiración obstruido'],
  'ENDO-011': ['Imagen con manchas', 'Imagen borrosa o con manchas']
};

function crearDemo(equipos) {
  const casos = [
    ['ENDO-001', 'No enciende', null, [0], 1],
    ['ENDO-002', 'Sin imagen', 'tecnico1', [0, 1], 3],
    ['ENDO-003', 'Falla de luz', 'tecnico1', [0, 1, 3], 8],
    ['ENDO-004', fallasDemoCorregidas['ENDO-004'][1], 'tecnico2', [0, 1, 3, 5], 30],
    ['ENDO-005', 'Mensaje de error', 'tecnico1', [0, 1, 2, 5], 7],
    ['ENDO-006', fallasDemoCorregidas['ENDO-006'][1], 'tecnico1', [0, 1, 2, 4, 6], 9],
    ['ENDO-007', 'Sin imagen', 'tecnico2', [0, 1, 2, 5, 8], 12],
    ['ENDO-008', 'Angulación defectuosa', 'tecnico1', [0, 1, 3, 4, 26, 30], 96, 'Repuesto'],
    ['ENDO-009', 'Fuga en prueba de estanqueidad', 'tecnico2', [0, 2, 4, 8, 12, 15], 120],
    ['ENDO-010', fallasDemoCorregidas['ENDO-010'][1], 'tecnico1', [0, 1, 2, 6, 8, 14], 144],
    ['ENDO-011', fallasDemoCorregidas['ENDO-011'][1], 'tecnico2', [0, 1, 2, 3, 4, 6], 168],
    ['ENDO-012', 'Tubo de inserción dañado', null, [0, 1], 18]
  ];
  const ahora = Date.now();
  const hora = 3600000;
  const porId = new Map(equipos.map(equipo => [equipo.idActivo, equipo]));
  const ordenes = casos.flatMap(([idActivo, falla, responsableId, horas, edad, motivo], indice) => {
    const equipo = porId.get(idActivo);
    if (!equipo) return [];
    const id = `demo-${indice + 1}`;
    const fechaEn = desplazamiento => new Date(ahora + (desplazamiento - edad) * hora).toISOString();
    const pasos = [['Abierta', 0, 'endoscopia']];
    const agregar = (estado, tiempo, usuario, comentario = '', espera = null) =>
      pasos.push([estado, tiempo, usuario, comentario, espera]);
    const [, asignacion, inicio, informeEn, liberacionEn, cierre] = horas;
    if (responsableId) agregar('Asignada', asignacion, 'jefe');
    if (inicio !== undefined) agregar('En proceso', inicio, responsableId);
    if (indice === 3) agregar('En espera', informeEn, responsableId, 'Pendiente de diagnóstico externo.', 'Escalado a proveedor o servicio externo');
    if (motivo) {
      agregar('En espera', inicio + 0.25, responsableId, 'Pendiente de repuesto.', motivo);
      agregar('En proceso', informeEn - 0.25, responsableId);
    }
    const envios = [];
    if (indice === 5) {
      agregar('Por aprobar', informeEn, responsableId);
      agregar('En proceso', liberacionEn, 'jefe', 'Completar la verificación funcional.');
      envios.push(informeEn);
    } else if (informeEn !== undefined && indice !== 3) {
      if (indice === 9) {
        agregar('Por aprobar', 3, responsableId);
        agregar('Por recepcionar', 4, 'jefe');
        agregar('En proceso', 5, 'endoscopia', 'La imagen presenta interferencia.');
      }
      agregar('Por aprobar', informeEn, responsableId);
      envios.push(informeEn);
      if (liberacionEn !== undefined) agregar('Por recepcionar', liberacionEn, 'jefe');
      if (cierre !== undefined) agregar('Cerrada', cierre, 'endoscopia');
    }
    if (indice === 11) agregar('Anulada', asignacion, 'jefe', 'Reporte ingresado por error.');

    const historial = pasos.map(([estadoNuevo, tiempo, usuarioId, comentario = '', motivoEspera = null], i) => ({
      fecha: fechaEn(tiempo), usuarioId, estadoAnterior: pasos[i - 1]?.[0] ?? null,
      estadoNuevo, motivoEspera, comentario
    }));
    const estado = historial.at(-1).estadoNuevo;
    const liberaciones = historial.filter(paso => paso.estadoNuevo === 'Por recepcionar').map(paso => ({
      usuarioId: paso.usuarioId, nombre: 'Jefatura UIC', fecha: paso.fecha,
      imagen: imagenDemo(['Firma simulada', 'Jefatura UIC']).toDataURL('image/png'),
      declaracion: 'Revisé el informe y su documentación, y valido el veredicto sobre el uso clínico del equipo'
    }));
    const recepciones = historial.filter(paso => paso.estadoAnterior === 'Por recepcionar').map(paso => ({
      usuarioId: 'endoscopia', nombreReceptor: 'Recepción simulada', cargo: 'Encargado de turno',
      fecha: paso.fecha, conforme: paso.estadoNuevo === 'Cerrada', comentario: paso.comentario,
      imagen: paso.estadoNuevo === 'Cerrada' ? imagenDemo(['Firma simulada', 'Recepción simulada']).toDataURL('image/png') : null
    }));
    const fechaApertura = fechaEn(0);
    const aperturaLocal = new Date(fechaApertura);
    const fechaCalendario = [
      aperturaLocal.getFullYear(), String(aperturaLocal.getMonth() + 1).padStart(2, '0'),
      String(aperturaLocal.getDate()).padStart(2, '0')
    ].join('-');
    const [plazoInicio, plazoCierre] = { Alta: [2, 24], Media: [8, 72], Baja: [24, 168] }[equipo.criticidad];
    const instrumentoId = `${id}-instrumento`;
    const evaluacionDemo = {
      aplica: true, clase: 'Clase I', parteAplicada: 'Sin parte aplicada', cableDesmontable: true,
      inspeccion: { carcasa: 'Cumple', cable: 'Cumple', etiquetas: 'Cumple', fusibles: 'Cumple' },
      mediciones: [0.08, 0.5, 1.2, 0.04, 0.2].map(medido => ({ medido })), instrumentoId
    };
    const informe = envios.length ? {
      diagnostico: falla, causa: 'Desgaste',
      trabajos: [{ descripcion: 'Inspección, ajuste y prueba funcional.', ejecutadoPor: responsableId }],
      repuestos: [], verificacionFuncional: 'Aprobada',
      pruebas: 'Encendido y prueba de imagen según el equipo.',
      seguridadElectrica: seguridadElectrica.evaluar(indice === 4 ? evaluacionDemo : {
        aplica: false, motivo: 'Ejemplo simulado de una intervención que no requiere ensayo eléctrico.'
      }),
      mediciones: [{ parametro: 'Tensión de prueba', unidad: 'V', referencia: 5, minimo: 4.8, maximo: 5.2, medido: 5 }],
      equipoVerificacion: [{ id: instrumentoId,
        nombre: indice === 4 ? 'Analizador de seguridad eléctrica de demostración' : 'Multímetro de demostración',
        marca: 'Simulada', modelo: 'DEMO',
        serie: 'SIM-001', numeroCertificado: 'CAL-DEMO', fechaCalibracion: fechaEn(-720),
        vencimientoCalibracion: fechaEn(720), adjuntoId: `${id}-cal` }],
      fechaInicio: fechaEn(inicio), fechaTermino: fechaEn(envios[0]),
      horasHombre: motivo ? 0.5 : envios[0] - inicio - (indice === 9 ? 2 : 0),
      resultado: 'Reparado', veredicto: 'Operativo', observaciones: 'Registro de demostración.'
    } : null;
    return [{
      id, folio: `OT ${String(indice + 1).padStart(4, '0')}`, idActivo, solicitanteId: 'endoscopia',
      fechaApertura, falla, comentario: '', condicionUso: 'Pendiente de evaluación',
      prioridad: equipo.criticidad, estado, limiteInicio: fechaEn(plazoInicio), limiteCierre: fechaEn(plazoCierre),
      enGarantia: fechaCalendario <= equipo.garantiaHasta, responsableId, historial, informe,
      liberaciones, recepciones, fechaCierre: cierre === undefined ? null : fechaEn(cierre)
    }];
  });
  return { ordenes, siguienteFolio: casos.length + 1, notificacionesLeidas: {} };
}

function imagenDemo(lineas) {
  const lienzo = document.createElement('canvas');
  lienzo.width = 500;
  lienzo.height = 36 * lineas.length + 20;
  const contexto = lienzo.getContext('2d');
  contexto.fillStyle = '#ffffff';
  contexto.fillRect(0, 0, lienzo.width, lienzo.height);
  contexto.fillStyle = '#17312f';
  contexto.font = '18px sans-serif';
  lineas.forEach((texto, indice) => contexto.fillText(texto, 18, 32 + 36 * indice));
  return lienzo;
}
