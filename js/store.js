const store = (() => {
  const claveSesion = 'cmms:sesion';
  const claveDemo = 'cmms:ot-demo';
  let inventarioPendiente;

  const esquemas = {
    Equipos: {
      requeridas: 'id_activo familia nombre marca modelo serie servicio criticidad fecha_instalacion garantia_hasta',
      opcionales: 'estado fecha_compra orden_compra proveedor costo_adquisicion vida_util id_contrato',
      fechas: ['fecha_instalacion', 'garantia_hasta', 'fecha_compra'],
      numeros: ['costo_adquisicion', 'vida_util']
    },
    Contratos: {
      requeridas: 'id_contrato proveedor contacto cobertura exclusiones fecha_inicio fecha_vencimiento sla_respuesta_h sla_solucion_h',
      fechas: ['fecha_inicio', 'fecha_vencimiento'],
      numeros: ['sla_respuesta_h', 'sla_solucion_h']
    },
    Repuestos: {
      requeridas: 'codigo nombre compatibilidad stock_inicial stock_minimo costo_unitario',
      fechas: [],
      numeros: ['stock_inicial', 'stock_minimo', 'costo_unitario']
    }
  };

  function fechaLocal(valor, libro) {
    let partes;
    if (typeof valor === 'number') {
      partes = XLSX.SSF.parse_date_code(valor, {
        date1904: Boolean(libro.Workbook?.WBProps?.date1904)
      });
    } else if (typeof valor === 'string') {
      const coincidencia = /^(\d{2})-(\d{2})-(\d{4})$/.exec(valor);
      if (coincidencia) {
        const [, dia, mes, anio] = coincidencia;
        partes = { y: Number(anio), m: Number(mes), d: Number(dia) };
      }
    }
    if (!partes || partes.y < 1900 || partes.y > 9999) return null;
    const { y, m, d } = partes;
    const fecha = new Date(y, m - 1, d);
    if (fecha.getFullYear() !== y || fecha.getMonth() !== m - 1 || fecha.getDate() !== d) return null;
    return [y, String(m).padStart(2, '0'), String(d).padStart(2, '0')].join('-');
  }

  function leerHoja(libro, nombre, esquema) {
    const hoja = libro.Sheets[nombre];
    if (!hoja) throw new Error(`Falta la hoja ${nombre}.`);
    const filas = XLSX.utils.sheet_to_json(hoja, {
      header: 1, range: 0, defval: null, raw: true, blankrows: true
    }).map(fila => fila.map(valor => typeof valor === 'string' ? valor.trim() : valor));
    const [encabezados = [], ...registros] = filas;
    const requeridas = esquema.requeridas.split(' ');
    const columnas = [...requeridas, ...(esquema.opcionales?.split(' ') || [])];
    const indices = columnas.map(columna => {
      const indice = encabezados.indexOf(columna);
      if (indice < 0 && requeridas.includes(columna)) throw new Error(`${nombre}: falta la columna ${columna}.`);
      if (indice >= 0 && indice !== encabezados.lastIndexOf(columna)) throw new Error(`${nombre}: columna repetida ${columna}.`);
      return indice;
    });
    const ids = new Set();
    return registros.flatMap((fila, indiceFila) => {
      if (fila.every(valor => valor === null || valor === '')) return [];
      const ubicacion = `${nombre}, fila ${indiceFila + 2}`;
      const registro = Object.fromEntries(columnas.map((columna, indice) => {
        let valor = fila[indices[indice]];
        if (valor == null || valor === '') {
          if (requeridas.includes(columna)) throw new Error(`${ubicacion}: falta ${columna}.`);
          valor = columna === 'estado' ? 'Operativo' : null;
        } else if (esquema.fechas.includes(columna)) {
          valor = fechaLocal(valor, libro);
          if (!valor) throw new Error(`${ubicacion}: fecha inválida en ${columna}.`);
        } else if (esquema.numeros.includes(columna)) {
          const entero = ['stock_inicial', 'stock_minimo', 'costo_unitario', 'costo_adquisicion'].includes(columna);
          if (!Number.isFinite(valor) || valor < 0 || (entero && !Number.isSafeInteger(valor))) {
            throw new Error(`${ubicacion}: número inválido en ${columna}.`);
          }
        } else if (typeof valor !== 'string') {
          throw new Error(`${ubicacion}: ${columna} debe ser texto.`);
        }
        const campo = columna.replace(/_([a-z])/g, (_, letra) => letra.toUpperCase());
        return [campo, valor];
      }));
      const id = Object.values(registro)[0];
      if (ids.has(id)) throw new Error(`${ubicacion}: identificador repetido ${id}.`);
      ids.add(id);
      if (nombre === 'Equipos' && !['Alta', 'Media', 'Baja'].includes(registro.criticidad)) {
        throw new Error(`${ubicacion}: criticidad inválida.`);
      }
      if (nombre === 'Contratos' && registro.fechaInicio > registro.fechaVencimiento) {
        throw new Error(`${ubicacion}: el vencimiento es anterior al inicio.`);
      }
      return [registro];
    });
  }

  async function cargarInventario() {
    if (typeof XLSX === 'undefined') throw new Error('No se pudo cargar SheetJS. Revisa la conexión a internet.');
    let respuesta;
    try {
      respuesta = await fetch('data/inventario.xlsx', { cache: 'no-store' });
    } catch {
      throw new Error('No se pudo leer el inventario. Abre la página desde un servidor local.');
    }
    if (!respuesta.ok) throw new Error(`No se pudo abrir data/inventario.xlsx (HTTP ${respuesta.status}).`);
    let libro;
    try {
      libro = XLSX.read(await respuesta.arrayBuffer(), { type: 'array' });
    } catch {
      throw new Error('El archivo data/inventario.xlsx no se pudo interpretar.');
    }
    const equipos = leerHoja(libro, 'Equipos', esquemas.Equipos);
    const contratos = leerHoja(libro, 'Contratos', esquemas.Contratos);
    const repuestos = leerHoja(libro, 'Repuestos', esquemas.Repuestos);
    if (libro.SheetNames.length !== 3) throw new Error('El inventario debe tener exactamente tres hojas.');
    const idsContrato = new Set(contratos.map(contrato => contrato.idContrato));
    const modelos = new Set(equipos.map(equipo => equipo.modelo));
    for (const equipo of equipos) {
      if (equipo.idContrato && !idsContrato.has(equipo.idContrato)) {
        throw new Error(`Equipo ${equipo.idActivo}: no existe el contrato ${equipo.idContrato}.`);
      }
    }
    for (const repuesto of repuestos) {
      for (const modelo of repuesto.compatibilidad.split(';').map(texto => texto.trim())) {
        if (!modelos.has(modelo)) throw new Error(`Repuesto ${repuesto.codigo}: no existe el modelo «${modelo}».`);
      }
    }
    return { equipos, contratos, repuestos };
  }

  async function obtenerInventario() {
    inventarioPendiente ??= cargarInventario();
    return inventarioPendiente;
  }

  function perfil({ password, ...usuario }) {
    return usuario;
  }

  async function listarUsuarios() {
    return usuariosDemo.map(perfil);
  }

  async function iniciarSesion(username, password) {
    const usuario = usuariosDemo.find(item => item.username === username && item.password === password);
    if (!usuario) return null;
    sessionStorage.setItem(claveSesion, usuario.id);
    return perfil(usuario);
  }

  async function obtenerSesion() {
    const id = sessionStorage.getItem(claveSesion);
    const usuario = usuariosDemo.find(item => item.id === id);
    return usuario ? perfil(usuario) : null;
  }

  async function cerrarSesion() {
    sessionStorage.removeItem(claveSesion);
  }

  function leerDemo(equipos) {
    const base = localStorage.getItem(claveDemo);
    if (!base) {
      const demo = crearDemo(equipos);
      guardarDemo(demo);
      return demo;
    }
    const demo = JSON.parse(base);
    const folioMayor = demo.ordenes.reduce((mayor, ot) => Math.max(mayor, Number(ot.folio.slice(3))), 12);
    demo.siguienteFolio = Math.max(demo.siguienteFolio ?? 1, folioMayor + 1);
    demo.notificacionesLeidas ??= {};
    // Corrige las OT precargadas de la Fase 1, incluidas las copias locales existentes.
    for (const ot of demo.ordenes) {
      if (!ot.id.startsWith('demo-')) continue;
      const correccion = fallasDemoCorregidas[ot.idActivo];
      if (!correccion || ot.falla !== correccion[0]) continue;
      ot.falla = correccion[1];
      if (ot.informe?.diagnostico === correccion[0]) ot.informe.diagnostico = correccion[1];
    }
    return demo;
  }

  function guardarDemo(demo) {
    localStorage.setItem(claveDemo, JSON.stringify(demo));
  }

  async function escribirEnSerie(operacion) {
    if (!navigator.locks) throw new Error('Usa un navegador actualizado en localhost o HTTPS para guardar los datos.');
    return navigator.locks.request(claveDemo, operacion);
  }

  function filtrarInventario(demo, equipos) {
    const ids = new Set(equipos.map(equipo => equipo.idActivo));
    return demo.ordenes.filter(ot => ids.has(ot.idActivo));
  }

  async function obtenerDemo() {
    const { equipos } = await obtenerInventario();
    const demo = localStorage.getItem(claveDemo)
      ? leerDemo(equipos)
      : await escribirEnSerie(() => leerDemo(equipos));
    return { ...demo, ordenes: filtrarInventario(demo, equipos) };
  }

  async function restablecerDemo() {
    const { equipos } = await obtenerInventario();
    await escribirEnSerie(() => {
      const anterior = leerDemo(equipos);
      const demo = crearDemo(equipos);
      demo.siguienteFolio = anterior.siguienteFolio;
      guardarDemo(demo);
    });
  }

  async function abrirOT({ idActivo, falla, comentario }) {
    const { equipos } = await obtenerInventario();
    const equipo = equipos.find(item => item.idActivo === idActivo);
    return escribirEnSerie(async () => {
      const usuario = await obtenerSesion();
      const demo = leerDemo(equipos);
      const ot = workflow.abrir({
        equipo, usuario, ordenes: demo.ordenes, numero: demo.siguienteFolio, falla, comentario
      });
      demo.ordenes.push(ot);
      demo.siguienteFolio++;
      guardarDemo(demo);
      return ot;
    });
  }

  function listarTecnicos(demo) {
    return usuariosDemo.filter(usuario => usuario.rol === 'tecnico').map(usuario => ({
      ...perfil(usuario), ...demo.disponibilidadTecnicos?.[usuario.id]
    }));
  }

  async function obtenerPanelJefatura() {
    const usuario = await obtenerSesion();
    if (usuario?.rol !== 'jefe') throw new Error('Esta vista corresponde a jefatura.');
    const inventario = await obtenerInventario();
    const demo = await obtenerDemo();
    return { ...inventario, demo, tecnicos: listarTecnicos(demo), usuarios: await listarUsuarios() };
  }

  async function actualizarOT(id, historialVisto, accion, datos) {
    const { equipos } = await obtenerInventario();
    return escribirEnSerie(async () => {
      const usuario = await obtenerSesion();
      if (usuario?.rol !== 'jefe') throw new Error('Solo la jefatura puede modificar una OT.');
      const demo = leerDemo(equipos);
      const indice = demo.ordenes.findIndex(orden => orden.id === id);
      const ot = demo.ordenes[indice];
      if (!ot || !equipos.some(equipo => equipo.idActivo === ot.idActivo)) throw new Error('No se encontró la OT.');
      const ultimoPaso = ot.historial.at(-1);
      if (historialVisto.longitud !== ot.historial.length || historialVisto.fecha !== ultimoPaso?.fecha) {
        throw new Error('La OT cambió en otra pestaña. Cierra el formulario y revisa el detalle antes de guardar.');
      }
      const actualizada = workflow.actualizarOT({ ot, usuario, accion, datos, tecnicos: listarTecnicos(demo) });
      demo.ordenes[indice] = actualizada;
      guardarDemo(demo);
      return actualizada;
    });
  }

  async function actualizarDisponibilidad(id, { disponibilidad, motivoAusencia }) {
    const { equipos } = await obtenerInventario();
    await escribirEnSerie(async () => {
      const usuario = await obtenerSesion();
      const demo = leerDemo(equipos);
      const tecnico = listarTecnicos(demo).find(item => item.id === id);
      const cambio = workflow.validarDisponibilidad(usuario, tecnico, disponibilidad, motivoAusencia);
      demo.disponibilidadTecnicos ??= {};
      demo.disponibilidadTecnicos[tecnico.id] = cambio;
      guardarDemo(demo);
    });
  }

  async function listarNotificaciones(demo) {
    const usuario = await obtenerSesion();
    if (!usuario) return [];
    const leidas = new Set(demo.notificacionesLeidas[usuario.id]);
    return workflow.notificaciones(demo.ordenes, usuario)
      .map(notificacion => ({ ...notificacion, leida: leidas.has(notificacion.id) }));
  }

  async function marcarNotificacionesLeidas(ids) {
    const { equipos } = await obtenerInventario();
    await escribirEnSerie(async () => {
      const usuario = await obtenerSesion();
      if (!usuario) return;
      const demo = leerDemo(equipos);
      const visibles = workflow.notificaciones(filtrarInventario(demo, equipos), usuario);
      const marcadas = new Set(demo.notificacionesLeidas[usuario.id]);
      for (const notificacion of visibles) {
        if (ids.includes(notificacion.id)) marcadas.add(notificacion.id);
      }
      demo.notificacionesLeidas[usuario.id] = [...marcadas];
      guardarDemo(demo);
    });
  }

  async function obtenerAdjunto(id) {
    const { ordenes } = await obtenerDemo();
    const ot = ordenes.find(orden => orden.informe?.equipoVerificacion.some(equipo => equipo.adjuntoId === id));
    if (!ot) return null;
    const imagen = imagenDemo(['Certificado de calibración simulado', ot.folio, 'Multímetro DEMO • Serie SIM-001']);
    const archivo = await new Promise(resolve => imagen.toBlob(resolve, 'image/png'));
    return { id, otId: ot.id, nombreArchivo: 'calibracion-demo.png', archivo };
  }

  function alCambiarDatos(actualizar) {
    window.addEventListener('storage', evento => {
      if (evento.storageArea === localStorage && (evento.key === claveDemo || evento.key === null)) actualizar();
    });
  }

  return {
    obtenerInventario, listarUsuarios, iniciarSesion, obtenerSesion, cerrarSesion,
    obtenerDemo, obtenerAdjunto, restablecerDemo, abrirOT, listarNotificaciones,
    marcarNotificacionesLeidas, alCambiarDatos, obtenerPanelJefatura, actualizarOT, actualizarDisponibilidad
  };
})();
