const fallasPorFamilia = new Map([
  ["Sistema de videoendoscopía", ["No enciende", "Sin imagen", "Color alterado o interferencia", "Falla de luz", "No reconoce el endoscopio", "Mensaje de error"]],
  ["Gastroscopio flexible", ["Sin imagen", "Imagen borrosa o con manchas", "Fuga en prueba de estanqueidad", "Angulación defectuosa", "Canal de aire, agua o aspiración obstruido", "Tubo de inserción dañado"]],
  ["Colonoscopio flexible", ["Sin imagen", "Imagen borrosa o con manchas", "Fuga en prueba de estanqueidad", "Angulación defectuosa", "Canal de aire, agua o aspiración obstruido", "Tubo de inserción dañado"]],
  ["Cistoscopio flexible", ["Sin imagen", "Imagen borrosa o con manchas", "Fuga en prueba de estanqueidad", "Deflexión defectuosa", "Canal de trabajo obstruido", "Tubo de inserción dañado"]],
  ["Insuflador CO2", ["No enciende", "No insufla", "Presión o flujo incorrecto", "Alarma de presión", "Fuga de CO2"]],
  ["Bomba de irrigación", ["No enciende", "No irriga", "Flujo irregular", "Fuga de líquido", "Pedal no responde"]],
  ["Unidad electroquirúrgica", ["No enciende", "No entrega energía", "Alarma de placa de retorno", "Pedal no responde", "Mensaje de error"]],
  ["Bomba de aspiración", ["No enciende", "No aspira", "Succión débil", "Ruido anormal", "Fuga"]],
  ["Monitor multiparámetro", ["No enciende", "No suena la alarma", "Lectura errónea", "Pantalla dañada", "Batería no carga"]],
  ["Desfibrilador", ["No enciende", "No carga o no descarga energía", "Falla la autoprueba", "Batería no carga", "No imprime"]],
  ["Máquina de anestesia", ["No enciende", "Fuga en el circuito", "Falla del ventilador", "Alarma persistente", "Lectura errónea"]],
  ["Bomba de infusión volumétrica", ["No enciende", "Flujo o dosis incorrecta", "Alarma de oclusión persistente", "No reconoce el set o la jeringa", "Batería no carga"]],
  ["Bomba de jeringa", ["No enciende", "Flujo o dosis incorrecta", "Alarma de oclusión persistente", "No reconoce el set o la jeringa", "Batería no carga"]],
  ["Reprocesador automático de endoscopios", ["No inicia el ciclo", "Ciclo interrumpido", "No llena o no drena", "Fuga de líquido", "Mensaje de error"]],
  ["Gabinete de secado de endoscopios", ["No enciende", "No seca", "Puerta no cierra", "Alarma o mensaje de error"]],
  ["Detector de fugas de endoscopios", ["No enciende", "No genera presión", "Lectura de presión errónea", "Fuga en manguera o conector"]],
  ["Refrigerador clínico 100 L", ["No enciende", "No mantiene la temperatura", "Alarma de temperatura", "Puerta no sella", "Ruido anormal"]]
]);
const fallasGenerales = ["No enciende", "No funciona correctamente", "Alarma o mensaje de error", "Daño físico"];

function obtenerFallas(familia) {
  return [...(fallasPorFamilia.get(familia) ?? fallasGenerales), 'Accesorio dañado', 'Otra'];
}
