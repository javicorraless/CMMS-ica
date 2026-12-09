const store = (() => {
  const claveSesion = 'cmms:sesion';
  const claveDemo = 'cmms:ot-demo';
  let inventarioPendiente;
  let excelBase;
  const rutaMovimientos = 'config/movimientos.json';
  const rutaCopiaInventario = 'config/inventario.xlsx';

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
      excelBase = await respuesta.arrayBuffer();
      libro = XLSX.read(excelBase, { type: 'array' });
    } catch {
      throw new Error('El archivo data/inventario.xlsx no se pudo interpretar.');
    }
    const equipos = leerHoja(libro, 'Equipos', esquemas.Equipos);
    const contratos = leerHoja(libro, 'Contratos', esquemas.Contratos);
    const repuestos = leerHoja(libro, 'Repuestos', esquemas.Repuestos);
    const adicionales = libro.SheetNames.filter(nombre => !['Equipos', 'Contratos', 'Repuestos'].includes(nombre));
    if (adicionales.length > 1 ||
        (adicionales.length && !['hoja1', 'pruebas de verificacion'].includes(textoCatalogo(adicionales[0])))) {
      throw new Error('El inventario solo admite Equipos, Contratos, Repuestos y el catálogo de pruebas.');
    }
    const pruebas = adicionales.length ? leerPruebas(libro, adicionales[0]) : [];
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
    return { equipos, contratos, repuestos, pruebas };
  }

  function leerPruebas(libro, nombre) {
    const [encabezados = [], ...filas] = XLSX.utils.sheet_to_json(libro.Sheets[nombre], {
      header: 1, range: 0, defval: '', blankrows: true
    });
    const columnas = ['familia', 'prueba de verificacion', 'simulador o material', 'valores normales'];
    const indiceReferencia = encabezados.findIndex(valor => typeof valor === 'string' && textoCatalogo(valor) === 'referencia');
    const indices = columnas.map(columna => {
      const indice = encabezados.findIndex(valor => typeof valor === 'string' && textoCatalogo(valor) === columna);
      if (indice < 0) throw new Error(`${nombre}: falta la columna ${columna}.`);
      return indice;
    });
    return filas.flatMap((fila, indice) => {
      if (!fila.some(valor => String(valor).trim())) return [];
      const [familia, prueba, material, valores] = indices.map(columna => String(fila[columna] ?? '').trim());
      if (![familia, prueba, material, valores].every(Boolean)) {
        throw new Error(`${nombre}, fila ${indice + 2}: completa las cuatro columnas del catálogo.`);
      }
      const referencia = String(fila[indiceReferencia] ?? '').trim();
      return [{ familia, prueba, material, valores, referencia }];
    });
  }

  function textoCatalogo(valor) {
    return valor.trim().normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-CL');
  }

  async function listarPruebas(familia) {
    const { pruebas } = await obtenerInventario();
    const claveFamilia = valor => textoCatalogo(valor).replace(/\bde\s+/g, '');
    return pruebas.filter(prueba => claveFamilia(prueba.familia) === claveFamilia(familia));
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

  const claveConexion = 'cmms:github';
  const claveRevisionRemota = 'cmms:revision-github';
  let repositorio;
  let primeraConsulta;
  let avisoRepositorio = '';

  function estadoRepositorio() {
    return { conectado: Boolean(sessionStorage.getItem(claveConexion)), aviso: avisoRepositorio, disponible: Boolean(repositorio) };
  }

  async function actualizarRepositorio(clave = sessionStorage.getItem(claveConexion)) {
    try {
      const anterior = repositorio;
      const actualizado = await github.leer(clave, anterior);
      if (repositorio === anterior) repositorio = actualizado;
      avisoRepositorio = '';
    } catch (error) {
      avisoRepositorio = error.message;
      throw error;
    }
  }

  async function conectarRepositorio(clave) {
    await actualizarRepositorio(clave);
    sessionStorage.setItem(claveConexion, clave);
  }

  async function desconectarRepositorio() {
    sessionStorage.removeItem(claveConexion);
    repositorio = undefined;
    await actualizarRepositorio(null).catch(() => {});
  }

  async function consultarRepositorio() {
    primeraConsulta ??= actualizarRepositorio().catch(() => {});
    await primeraConsulta;
  }

  function ordenesRepositorio(estado = repositorio) {
    return [...(estado?.documentos ?? [])].filter(([ruta]) => !ruta.startsWith('config/'))
      .map(([, archivo]) => archivo.datos);
  }

  function movimientosRepuestos(ordenes, entradas) {
    const salidas = ordenes.filter(ot => esOTManual(ot) && ot.estado === 'Cerrada' && !workflow.rutaProveedor(ot))
      .flatMap(ot => {
        const cantidades = new Map();
        for (const { codigo, cantidad } of ot.informe?.repuestos ?? []) {
          cantidades.set(codigo, (cantidades.get(codigo) ?? 0) + Number(cantidad));
        }
        return Array.from(cantidades, ([codigo, cantidad]) => ({
          tipo: 'Salida', codigo, cantidad, fecha: ot.fechaCierre, idActivo: ot.idActivo,
          otId: ot.id, folio: ot.folio, usuarioId: ot.historial.at(-1)?.usuarioId
        }));
      });
    return [...entradas, ...salidas];
  }

  function estadoRepuestos(catalogo, ordenes, entradas = []) {
    const movimientos = movimientosRepuestos(ordenes, entradas);
    const variacion = new Map();
    for (const { codigo, tipo, cantidad } of movimientos) {
      variacion.set(codigo, (variacion.get(codigo) ?? 0) + (tipo === 'Entrada' ? cantidad : -cantidad));
    }
    return { movimientos, repuestos: catalogo.map(item => ({
      ...item, stockActual: item.stockInicial + (variacion.get(item.codigo) ?? 0)
    })) };
  }

  function entradasRepositorio(estado) {
    return estado.documentos.get(rutaMovimientos)?.datos ?? [];
  }

  function copiaInventario(repuestos) {
    const libro = XLSX.read(excelBase, { type: 'array', cellStyles: true });
    const hoja = libro.Sheets.Repuestos;
    const rango = XLSX.utils.decode_range(hoja['!ref']);
    const columnas = Array.from({ length: rango.e.c - rango.s.c + 1 }, (_, indice) => {
      const celda = XLSX.utils.encode_cell({ r: rango.s.r, c: rango.s.c + indice });
      return String(hoja[celda]?.v ?? '').trim().toLowerCase();
    });
    const columnaCodigo = columnas.indexOf('codigo') + rango.s.c;
    const actual = columnas.indexOf('stock_actual');
    const columnaStock = (actual === -1 ? columnas.findLastIndex(Boolean) + 1 : actual) + rango.s.c;
    const stock = new Map(repuestos.map(item => [item.codigo, item.stockActual]));
    XLSX.utils.sheet_add_aoa(hoja, [['stock_actual']], { origin: { r: rango.s.r, c: columnaStock } });
    for (let fila = rango.s.r + 1; fila <= rango.e.r; fila++) {
      const celda = hoja[XLSX.utils.encode_cell({ r: fila, c: columnaCodigo })];
      const codigo = String(celda?.v ?? '').trim();
      if (stock.has(codigo)) {
        XLSX.utils.sheet_add_aoa(hoja, [[stock.get(codigo)]], { origin: { r: fila, c: columnaStock } });
      }
    }
    return { ruta: rutaCopiaInventario, datosArchivo: new Uint8Array(XLSX.write(libro, { bookType: 'xlsx', type: 'array' })) };
  }

  async function escribirRepositorio(preparar) {
    const resultado = await github.escribir(sessionStorage.getItem(claveConexion), repositorio, preparar);
    repositorio = resultado.estado;
    try { localStorage.setItem(claveRevisionRemota, repositorio.cabeza); } catch { /* GitHub ya confirmó la etapa. */ }
    return resultado.valor;
  }

  function carpetaOT(ot) {
    return `${workflow.estaActiva(ot) ? "OT's Correctivas" : "OT's cerradas"}/${ot.folio}`;
  }

  function referenciaAdjunto(ot, id, estado = repositorio) {
    const metadata = (ot.adjuntosRepositorio ?? []).find(item => item.id === id);
    const extension = metadata?.ruta?.match(/^adjuntos\/[\w-]+\.(pdf|png|jpg)$/)?.[1];
    if (!extension) return null;
    const sha = estado?.entradas.get(`${carpetaOT(ot)}/${metadata.ruta}`);
    const tipo = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg' }[extension];
    return sha ? { ...metadata, tipo, sha, otId: ot.id } : null;
  }

  function borradorVigente(ot, demo) {
    const ultimoEnvio = ot.historial.findLast(paso => ['enviarInforme', 'devolver', 'recepcionar'].includes(paso.accion));
    const local = demo.borradoresRepositorio?.[ot.id];
    if (local && local.base === ultimoEnvio?.fecha && local.responsableId === ot.responsableId) {
      return { ...ot, borradorInforme: local.informe, revisionInforme: local.revision };
    }
    return ['En proceso', 'En espera'].includes(ot.estado) && ot.informe
      ? { ...ot, borradorInforme: ot.informe } : ot;
  }

  async function cambiosOT(estado, ot, original, archivos, inventario) {
    const carpeta = carpetaOT(ot);
    const anterior = original && carpetaOT(original);
    const cambios = new Map();
    if (anterior && anterior !== carpeta) {
      for (const [ruta, sha] of estado.entradas) {
        if (!ruta.startsWith(anterior + '/')) continue;
        cambios.set(ruta, { ruta, sha: null });
        if (![`${anterior}/${ot.folio}.json`, `${anterior}/${ot.folio}.pdf`].includes(ruta)) {
          const destino = carpeta + ruta.slice(anterior.length);
          cambios.set(destino, { ruta: destino, sha });
        }
      }
    }
    const adjuntos = [...(original?.adjuntosRepositorio ?? [])];
    for (const adjunto of archivos) {
      const tipo = adjunto.archivo.type;
      const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' }[tipo];
      const relativa = `adjuntos/${adjunto.id}.${extension}`;
      const ruta = `${carpeta}/${relativa}`;
      adjuntos.push({ id: adjunto.id, nombreArchivo: adjunto.nombreArchivo, tipo, ruta: relativa });
      cambios.set(ruta, { ruta, datosArchivo: new Uint8Array(await adjunto.archivo.arrayBuffer()) });
    }
    for (const [nombre, registros] of [['liberacion', ot.liberaciones], ['recepcion', ot.recepciones]]) {
      for (const [indice, registro] of (registros ?? []).entries()) {
        const ruta = `${carpeta}/adjuntos/${nombre}-${indice + 1}.png`;
        if (registro.imagen && !cambios.has(ruta) && !estado.entradas.has(ruta)) {
          const datosArchivo = Uint8Array.from(atob(registro.imagen.split(',')[1]), caracter => caracter.charCodeAt(0));
          cambios.set(ruta, { ruta, datosArchivo });
        }
      }
    }
    const { borradorInforme, revisionInforme, ...publicada } = ot;
    publicada.adjuntosRepositorio = adjuntos;
    const json = `${carpeta}/${ot.folio}.json`;
    const pdf = `${carpeta}/${ot.folio}.pdf`;
    let vistaProveedor;
    if (ot.estado === 'Cerrada' && workflow.rutaProveedor(ot)) {
      const adjunto = referenciaAdjunto(original, ot.informeProveedor?.adjuntoId, estado);
      if (adjunto && ['image/jpeg', 'image/png', 'application/pdf'].includes(adjunto.tipo)) {
        // El documento original sigue enlazado si falla la descarga para la vista previa.
        const bytes = await github.bytes(adjunto.sha, sessionStorage.getItem(claveConexion)).catch(() => null);
        if (bytes) vistaProveedor = { bytes, tipo: adjunto.tipo };
      }
    }
    cambios.set(json, { ruta: json, datosArchivo: JSON.stringify(publicada, null, 2) + '\n' });
    cambios.set(pdf, { ruta: pdf, datosArchivo: await generarFichaPDF(publicada, inventario, ordenesRepositorio(estado),
      await listarUsuarios(), adjunto => github.enlace(`${carpeta}/${adjunto.ruta}`), vistaProveedor) });
    const paso = ot.historial.at(-1);
    const mensaje = paso.estadoAnterior !== paso.estadoNuevo ? paso.estadoNuevo : paso.accion;
    return { cambios: [...cambios.values()], mensaje: `${ot.folio}: ${mensaje}`, valor: ot };
  }

  function leerDemo() {
    const base = localStorage.getItem(claveDemo);
    if (!base) return { ordenes: [], siguienteFolio: 1, notificacionesLeidas: {} };
    const demo = JSON.parse(base);
    const folioMayor = demo.ordenes.reduce((mayor, ot) => Math.max(mayor, Number(ot.folio.slice(3))), 0);
    demo.siguienteFolio = Math.max(demo.siguienteFolio ?? 1, folioMayor + 1);
    demo.notificacionesLeidas ??= {};
    return demo;
  }

  function guardarDemo(demo) {
    localStorage.setItem(claveDemo, JSON.stringify(demo));
  }

  async function escribirEnSerie(operacion) {
    if (!navigator.locks) throw new Error('Usa un navegador actualizado en localhost o HTTPS para guardar los datos.');
    return navigator.locks.request(claveDemo, operacion);
  }

  function esOTManual(ot) {
    return !ot.id.startsWith('demo-');
  }

  function filtrarInventario(demo, equipos) {
    const ids = new Set(equipos.map(equipo => equipo.idActivo));
    return demo.ordenes.filter(ot => esOTManual(ot) && ids.has(ot.idActivo));
  }

  async function obtenerDemo() {
    const { equipos, contratos, repuestos } = await obtenerInventario();
    await consultarRepositorio();
    const usuario = await obtenerSesion();
    const demo = leerDemo();
    const remotas = ordenesRepositorio().map(ot => borradorVigente(ot, demo));
    const idsRemotas = new Set(remotas.map(ot => ot.id));
    const stockLocal = usuario?.rol === 'tecnico' ? estadoRepuestos(repuestos, demo.ordenes, demo.entradasRepuestos).repuestos : [];
    const stockRemoto = usuario?.rol === 'tecnico' && repositorio
      ? estadoRepuestos(repuestos, remotas, entradasRepositorio(repositorio)).repuestos : [];
    const porActivo = new Map(equipos.map(equipo => [equipo.idActivo, equipo]));
    const porContrato = new Map(contratos.map(contrato => [contrato.idContrato, contrato]));
    const ordenes = filtrarInventario({ ordenes: [...remotas, ...demo.ordenes] }, equipos)
      .filter(ot => usuario?.rol !== 'tecnico' || !workflow.rutaProveedor(ot))
      .map(({ borradorInforme, ...original }) => {
        const equipo = porActivo.get(original.idActivo);
        const ot = workflow.completarProveedor(original, equipo, porContrato.get(equipo.idContrato));
        if (usuario?.rol === 'servicio') {
          const { coberturaProveedor, gestionesProveedor, enGarantia, adjuntosRepositorio, informeProveedor, ...visible } = ot;
          const entrega = ['Por recepcionar', 'Cerrada'].includes(ot.estado);
          return {
            ...visible, informeProveedor: entrega && workflow.rutaProveedor(ot) && informeProveedor
              ? { veredicto: informeProveedor.veredicto, observaciones: informeProveedor.observaciones } : null,
            informe: ot.informe && {
              veredicto: ot.informe.veredicto,
              ...(entrega ? { resultado: ot.informe.resultado, observaciones: ot.informe.observaciones } : {})
            },
            liberaciones: (ot.liberaciones ?? []).map(item => ({ nombre: item.nombre, fecha: item.fecha, imagen: Boolean(item.imagen) })),
            recepciones: (ot.recepciones ?? []).map(item => ({ conforme: item.conforme, imagen: Boolean(item.imagen) }))
          };
        }
        return usuario?.rol === 'tecnico' && usuario.id === ot.responsableId
          ? { ...ot, borradorInforme, repuestosDisponibles: (idsRemotas.has(ot.id) ? stockRemoto : stockLocal)
            .filter(item => esCompatible(item, equipo)) }
          : ot;
      });
    const configuracion = repositorio?.documentos.get('config/tecnicos.json')?.datos;
    return { ...demo, ordenes, disponibilidadTecnicos: { ...demo.disponibilidadTecnicos, ...configuracion } };
  }

  async function restablecerDemo() {
    await escribirEnSerie(() => {
      const anterior = leerDemo();
      guardarDemo({
        ordenes: anterior.ordenes.filter(ot => !esOTManual(ot)),
        siguienteFolio: anterior.siguienteFolio,
        notificacionesLeidas: {}
      });
    });
  }

  async function abrirOT({ idActivo, falla, comentario }) {
    const inventario = await obtenerInventario();
    const { equipos } = inventario;
    const equipo = equipos.find(item => item.idActivo === idActivo);
    const contrato = inventario.contratos.find(item => item.idContrato === equipo?.idContrato);
    return escribirEnSerie(async () => {
      const usuario = await obtenerSesion();
      const demo = leerDemo();
      await consultarRepositorio();
      if (estadoRepositorio().conectado) return escribirRepositorio(estado => {
        const remotas = ordenesRepositorio(estado);
        const numero = remotas.reduce((siguiente, ot) => Math.max(siguiente, Number(ot.folio.slice(3)) + 1), demo.siguienteFolio);
        const ot = workflow.abrir({ equipo, contrato, usuario, ordenes: remotas, numero, falla, comentario });
        return cambiosOT(estado, ot, null, [], inventario);
      });
      const remotas = ordenesRepositorio();
      const numero = remotas.reduce((siguiente, ot) => Math.max(siguiente, Number(ot.folio.slice(3)) + 1), demo.siguienteFolio);
      const ot = workflow.abrir({
        equipo, contrato, usuario, ordenes: filtrarInventario(demo, equipos), numero, falla, comentario
      });
      demo.ordenes.push(ot);
      demo.siguienteFolio = numero + 1;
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
    const remoto = estadoRepositorio().conectado;
    const stock = remoto
      ? estadoRepuestos(inventario.repuestos, ordenesRepositorio(), repositorio ? entradasRepositorio(repositorio) : [])
      : estadoRepuestos(inventario.repuestos, leerDemo().ordenes, demo.entradasRepuestos);
    return { ...inventario, ...stock, demo, tecnicos: listarTecnicos(demo), usuarios: await listarUsuarios(),
      origenRepuestos: remoto ? 'GitHub · rama datos' : 'Este navegador',
      enlaceInventario: remoto && repositorio?.entradas.has(rutaCopiaInventario) ? github.enlace(rutaCopiaInventario) : null };
  }

  function esCompatible(repuesto, equipo) {
    return repuesto.compatibilidad.split(';').some(modelo => modelo.trim() === equipo.modelo);
  }

  async function registrarEntradaRepuesto({ codigo, cantidad }) {
    const inventario = await obtenerInventario();
    return escribirEnSerie(async () => {
      const usuario = await obtenerSesion();
      if (usuario?.rol !== 'jefe') throw new Error('Solo la jefatura puede registrar entradas de repuestos.');
      if (!inventario.repuestos.some(item => item.codigo === codigo)) throw new Error('Selecciona un repuesto del inventario.');
      const unidades = Number(cantidad);
      if (!Number.isSafeInteger(unidades) || unidades <= 0) throw new Error('Ingresa una cantidad entera mayor a cero.');
      const entrada = { id: crypto.randomUUID(), codigo, cantidad: unidades, tipo: 'Entrada',
        fecha: new Date().toISOString(), usuarioId: usuario.id };
      if (estadoRepositorio().conectado) {
        await escribirRepositorio(estado => {
          const entradas = [...entradasRepositorio(estado), entrada];
          const stock = estadoRepuestos(inventario.repuestos, ordenesRepositorio(estado), entradas);
          return { mensaje: `Entrada de repuesto: ${codigo} (+${unidades})`, cambios: [
            { ruta: rutaMovimientos, datosArchivo: JSON.stringify(entradas, null, 2) + '\n' },
            copiaInventario(stock.repuestos)
          ] };
        });
      } else {
        const demo = leerDemo();
        demo.entradasRepuestos = [...(demo.entradasRepuestos ?? []), entrada];
        guardarDemo(demo);
      }
    });
  }

  async function verificarAdjuntosInforme(ot, estado) {
    const informe = workflow.informeVigente(ot);
    const ids = new Set(workflow.rutaProveedor(ot) ? [informe?.adjuntoId].filter(Boolean)
      : (informe?.equipoVerificacion ?? []).map(item => item.adjuntoId).filter(Boolean));
    const verificados = await Promise.all([...ids].map(async id => {
      if (estado && referenciaAdjunto(ot, id, estado)) return id;
      const adjunto = await transaccionAdjuntos('readonly', tabla => tabla.get(id)).catch(() => null);
      return adjunto?.otId === ot.id && adjunto.archivo?.size > 0 ? id : null;
    }));
    return new Set(verificados.filter(Boolean));
  }

  async function verificarFirma(imagen) {
    if (typeof imagen !== 'string' || imagen.length > 700000 ||
        !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(imagen)) return false;
    try {
      const bytes = Uint8Array.from(atob(imagen.slice(22)), letra => letra.charCodeAt(0));
      if (![137, 80, 78, 71, 13, 10, 26, 10].every((byte, indice) => bytes[indice] === byte)) return false;
      const cabecera = new DataView(bytes.buffer);
      const ancho = cabecera.getUint32(16);
      const alto = cabecera.getUint32(20);
      if (!ancho || !alto || ancho > 800 || alto > 400) return false;
      const firma = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      try {
        const lienzo = document.createElement('canvas');
        lienzo.width = ancho;
        lienzo.height = alto;
        const contexto = lienzo.getContext('2d');
        contexto.drawImage(firma, 0, 0);
        const pixeles = contexto.getImageData(0, 0, ancho, alto).data;
        for (let indice = 0; indice < pixeles.length; indice += 4) {
          if (pixeles[indice + 3] > 0 && pixeles[indice] + pixeles[indice + 1] + pixeles[indice + 2] < 675) return true;
        }
      } finally {
        firma.close();
      }
    } catch {
      return false;
    }
    return false;
  }

  async function actualizarOT(id, historialVisto, accion, datos) {
    const inventario = await obtenerInventario();
    const { equipos, repuestos } = inventario;
    return escribirEnSerie(async () => {
      await consultarRepositorio();
      const usuario = await obtenerSesion();
      const demo = leerDemo();
      const local = demo.ordenes.find(orden => orden.id === id);
      if (local) return aplicar(local, datos);
      if (!ordenesRepositorio().some(ot => ot.id === id)) throw new Error('No se encontró la OT.');
      if (accion === 'guardarBorrador') {
        return aplicar(borradorVigente(ordenesRepositorio().find(ot => ot.id === id), demo), datos, repositorio);
      }
      return escribirRepositorio(estado => {
        const remoto = ordenesRepositorio(estado).find(ot => ot.id === id);
        if (!remoto) throw new Error('La OT ya no está disponible en el repositorio.');
        return aplicar(borradorVigente(remoto, demo), datos, estado);
      });

      async function aplicar(ot, datos, estado) {
        const equipo = ot && equipos.find(item => item.idActivo === ot.idActivo);
        if (!equipo || !esOTManual(ot)) throw new Error('No se encontró la OT.');
        const ultimoPaso = ot.historial.at(-1);
        if (historialVisto.longitud !== ot.historial.length || historialVisto.fecha !== ultimoPaso?.fecha) {
          throw new Error('La OT cambió en otra pestaña. Cierra el formulario y revisa el detalle antes de guardar.');
        }
        const guardaInforme = ['guardarBorrador', 'enviarInforme'].includes(accion);
        const ordenesStock = estado ? ordenesRepositorio(estado) : demo.ordenes;
        const entradasStock = estado ? entradasRepositorio(estado) : demo.entradasRepuestos;
        const repuestosCompatibles = () => estadoRepuestos(repuestos, ordenesStock, entradasStock).repuestos
          .filter(item => esCompatible(item, equipo));
        let archivos = [];
        if (accion === 'liberar' && usuario?.rol === 'jefe' && ot.estado === 'Por aprobar') {
          datos = {
            aceptaDeclaracion: datos.aceptaDeclaracion, imagen: datos.imagen, veredicto: datos.veredicto,
            repuestos: repuestosCompatibles(),
            adjuntosVerificados: await verificarAdjuntosInforme(ot, estado),
            firmaValida: await verificarFirma(datos.imagen)
          };
        }
        if (accion === 'recepcionar' && usuario?.rol === 'servicio' && usuario.id === ot.solicitanteId &&
            equipo.servicio === usuario.servicio && ot.estado === 'Por recepcionar') {
          datos = { ...datos, firmaValida: datos.conforme === true && await verificarFirma(datos.imagen) };
        }
        if (guardaInforme) {
          workflow.validarTecnico(ot, usuario);
          if (!['En proceso', 'En espera'].includes(ot.estado)) throw new Error('El informe ya no se puede editar.');
          if ((historialVisto.revisionInforme ?? null) !== (ot.revisionInforme ?? null)) {
            throw new Error('El borrador cambió en otra pestaña. Vuelve a abrir la OT antes de guardar.');
          }
          const preparado = await prepararInforme(ot, datos.informe, datos.archivos, estado);
          archivos = preparado.archivos;
          const catalogoPruebas = await listarPruebas(equipo.familia);
          const seleccion = (preparado.informe.pruebasCatalogo ?? []).filter(item => item.prueba);
          const pruebasCatalogo = seleccion.map(({ prueba: nombre, resultadoMedido, cumplimiento }) => {
            const prueba = catalogoPruebas.find(item => item.prueba === nombre)
              ?? ot.borradorInforme?.pruebasCatalogo?.find(item => item.prueba === nombre);
            if (!prueba) throw new Error('Selecciona una prueba del catálogo del equipo.');
            return { ...prueba, resultadoMedido: resultadoMedido?.trim() ?? '', cumplimiento };
          });
          datos = {
            informe: { ...preparado.informe, pruebasCatalogo },
            repuestos: repuestosCompatibles()
          };
        }
        if (['informeProveedor', 'proveedorNoInterviene'].includes(accion) && usuario?.rol === 'jefe' &&
            ot.estado === 'Con proveedor') {
          const { archivo, ...campos } = datos;
          await validarAdjunto(archivo, 'El documento del proveedor');
          const adjunto = { id: crypto.randomUUID(), otId: ot.id, nombreArchivo: archivo.name, archivo };
          archivos.push(adjunto);
          datos = { ...campos, adjuntoId: adjunto.id, nombreArchivo: adjunto.nombreArchivo,
            adjuntosVerificados: new Set([adjunto.id]) };
        }
        const contrato = inventario.contratos.find(item => item.idContrato === equipo.idContrato);
        const actualizada = accion === 'guardarBorrador'
          ? { ...ot, borradorInforme: datos.informe, revisionInforme: crypto.randomUUID() }
          : workflow.actualizarOT({ ot, equipo, contrato, usuario, accion, datos, tecnicos: listarTecnicos(estado
            ? { disponibilidadTecnicos: estado.documentos.get('config/tecnicos.json')?.datos } : demo) });
        const consumo = actualizada.estado === 'Cerrada' && !workflow.rutaProveedor(actualizada)
          ? actualizada.informe?.repuestos ?? [] : [];
        if (consumo.length) {
          try {
            informeTecnico.validarRepuestos(consumo, repuestosCompatibles());
          } catch {
            throw new Error('No se pudo cerrar la OT por las existencias de repuestos. Contacta a Ingeniería Clínica.');
          }
        }
        if (estado && accion !== 'guardarBorrador') {
          for (const equipo of actualizada.informe?.equipoVerificacion ?? []) {
            if (archivos.some(item => item.id === equipo.adjuntoId) || referenciaAdjunto(ot, equipo.adjuntoId, estado)) continue;
            const adjunto = await transaccionAdjuntos('readonly', tabla => tabla.get(equipo.adjuntoId));
            if (adjunto?.otId !== ot.id) throw new Error('No se encuentra un certificado para guardar la etapa.');
            archivos.push(adjunto);
          }
          const escritura = await cambiosOT(estado, actualizada, ot, archivos, inventario);
          if (consumo.length) {
            const stockFinal = estadoRepuestos(repuestos, [...ordenesStock.filter(item => item.id !== id), actualizada], entradasStock);
            escritura.cambios.push(copiaInventario(stockFinal.repuestos));
          }
          return escritura;
        }
        if (estado) {
          demo.borradoresRepositorio ??= {};
          demo.borradoresRepositorio[id] = {
            responsableId: ot.responsableId,
            base: ot.historial.findLast(paso => ['enviarInforme', 'devolver', 'recepcionar'].includes(paso.accion))?.fecha,
            informe: actualizada.borradorInforme, revision: actualizada.revisionInforme
          };
        } else {
          demo.ordenes[demo.ordenes.findIndex(orden => orden.id === id)] = actualizada;
        }
        if (archivos.length) await transaccionAdjuntos('readwrite', tabla => archivos.forEach(archivo => tabla.add(archivo)));
        try {
          guardarDemo(demo);
        } catch (error) {
          if (archivos.length) await borrarAdjuntos(archivos.map(archivo => archivo.id));
          throw error;
        }
        if (guardaInforme) {
          const referencias = new Set([...(actualizada.borradorInforme?.equipoVerificacion ?? []),
            ...(actualizada.informe?.equipoVerificacion ?? [])].map(item => item.adjuntoId));
          const descartados = (ot.borradorInforme?.equipoVerificacion ?? [])
            .map(item => item.adjuntoId).filter(id => id && !referencias.has(id));
          if (descartados.length) await borrarAdjuntos(descartados);
        }
        return actualizada;
      }
    });
  }

  async function actualizarDisponibilidad(id, { disponibilidad, motivoAusencia }) {
    await obtenerInventario();
    await escribirEnSerie(async () => {
      const usuario = await obtenerSesion();
      const demo = leerDemo();
      if (estadoRepositorio().conectado) return escribirRepositorio(estado => {
        const disponibilidadTecnicos = { ...estado.documentos.get('config/tecnicos.json')?.datos };
        const tecnico = listarTecnicos({ disponibilidadTecnicos }).find(item => item.id === id);
        disponibilidadTecnicos[id] = workflow.validarDisponibilidad(usuario, tecnico, disponibilidad, motivoAusencia);
        return { cambios: [{ ruta: 'config/tecnicos.json', datosArchivo: JSON.stringify(disponibilidadTecnicos, null, 2) }],
          mensaje: `Disponibilidad: ${tecnico.username}` };
      });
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
      const demo = leerDemo();
      const visibles = workflow.notificaciones(filtrarInventario({ ordenes: [...ordenesRepositorio(), ...demo.ordenes] }, equipos), usuario);
      const marcadas = new Set(demo.notificacionesLeidas[usuario.id]);
      for (const notificacion of visibles) {
        if (ids.includes(notificacion.id)) marcadas.add(notificacion.id);
      }
      demo.notificacionesLeidas[usuario.id] = [...marcadas];
      guardarDemo(demo);
    });
  }

  async function transaccionAdjuntos(modo, operar) {
    const base = await new Promise((resolve, reject) => {
      const solicitud = indexedDB.open('cmms-adjuntos', 1);
      solicitud.onupgradeneeded = () => solicitud.result.createObjectStore('adjuntos', { keyPath: 'id' });
      solicitud.onsuccess = () => resolve(solicitud.result);
      solicitud.onerror = () => reject(solicitud.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const transaccion = base.transaction('adjuntos', modo);
        transaccion.onabort = () => reject(transaccion.error ?? new Error('No se pudo guardar el certificado.'));
        try {
          const solicitud = operar(transaccion.objectStore('adjuntos'));
          transaccion.oncomplete = () => resolve(solicitud?.result);
        } catch (error) {
          transaccion.abort();
          reject(error);
        }
      });
    } finally {
      base.close();
    }
  }

  async function borrarAdjuntos(ids) {
    await transaccionAdjuntos('readwrite', tabla => ids.forEach(id => tabla.delete(id))).catch(() => {});
  }

  async function validarAdjunto(archivo, etiqueta = 'El certificado de calibración') {
    const firmas = {
      'image/jpeg': [255, 216, 255],
      'image/png': [137, 80, 78, 71, 13, 10, 26, 10],
      'application/pdf': [37, 80, 68, 70, 45]
    };
    const firma = firmas[archivo?.type];
    if (!firma || !archivo.size || archivo.size > 2 * 1024 * 1024) {
      throw new Error(`${etiqueta} debe ser JPG, PNG o PDF y pesar hasta 2 MB.`);
    }
    const encabezado = new Uint8Array(await archivo.slice(0, firma.length).arrayBuffer());
    if (!firma.every((byte, indice) => encabezado[indice] === byte)) {
      throw new Error(`${etiqueta} no coincide con su formato.`);
    }
  }

  async function prepararInforme(ot, informe, seleccionados, estado) {
    const archivos = [];
    const anteriores = ot.borradorInforme?.equipoVerificacion ?? [];
    const equipoVerificacion = await Promise.all(informe.equipoVerificacion.map(async (equipo, indice) => {
      const archivo = seleccionados[indice];
      if (archivo) {
        await validarAdjunto(archivo);
        const id = crypto.randomUUID();
        archivos.push({ id, otId: ot.id, nombreArchivo: archivo.name, archivo });
        return { ...equipo, adjuntoId: id, nombreArchivo: archivo.name };
      }
      const anterior = anteriores.find(item => item.adjuntoId && item.adjuntoId === equipo.adjuntoId);
      if (!anterior) return { ...equipo, adjuntoId: null, nombreArchivo: null };
      const remoto = estado && referenciaAdjunto(ot, anterior.adjuntoId, estado);
      if (remoto) return { ...equipo, adjuntoId: remoto.id, nombreArchivo: remoto.nombreArchivo };
      const guardado = await transaccionAdjuntos('readonly', tabla => tabla.get(anterior.adjuntoId));
      if (guardado?.otId !== ot.id) throw new Error('Vuelve a adjuntar el certificado de calibración.');
      return { ...equipo, adjuntoId: guardado.id, nombreArchivo: guardado.nombreArchivo };
    }));
    return { informe: { ...informe, equipoVerificacion }, archivos };
  }

  async function obtenerAdjunto(id) {
    const usuario = await obtenerSesion();
    const { ordenes } = await obtenerDemo();
    const ot = ordenes.find(orden => {
      if (usuario?.rol === 'jefe' && (orden.informeProveedor?.adjuntoId === id ||
          orden.gestionesProveedor.some(gestion => gestion.adjuntoId === id))) return true;
      const propio = usuario?.rol === 'tecnico' && usuario.id === orden.responsableId;
      const equipos = [...(orden.informe?.equipoVerificacion ?? []),
        ...(propio ? orden.borradorInforme?.equipoVerificacion ?? [] : [])];
      return (usuario?.rol === 'jefe' || propio) && equipos.some(equipo => equipo.adjuntoId === id);
    });
    if (!ot) return null;
    const remoto = referenciaAdjunto(ot, id);
    if (remoto) {
      const archivo = new Blob([await github.bytes(remoto.sha, sessionStorage.getItem(claveConexion))], { type: remoto.tipo });
      await validarAdjunto(archivo, 'El archivo adjunto');
      return { ...remoto, archivo };
    }
    const guardado = await transaccionAdjuntos('readonly', tabla => tabla.get(id));
    return guardado?.otId === ot.id ? guardado : null;
  }

  function alCambiarDatos(actualizar) {
    window.addEventListener('storage', evento => {
      if (evento.storageArea === localStorage && evento.key === claveRevisionRemota && repositorio?.cabeza !== evento.newValue) {
        actualizarRepositorio().catch(() => {}).then(actualizar);
      }
      if (evento.storageArea === localStorage && (evento.key === claveDemo || evento.key === null)) actualizar();
    });
  }

  return {
    estadoRepositorio, consultarRepositorio, actualizarRepositorio, conectarRepositorio, desconectarRepositorio,
    obtenerInventario, listarPruebas, listarUsuarios, iniciarSesion, obtenerSesion, cerrarSesion,
    obtenerDemo, obtenerAdjunto, restablecerDemo, abrirOT, listarNotificaciones,
    marcarNotificacionesLeidas, alCambiarDatos, obtenerPanelJefatura, actualizarOT, actualizarDisponibilidad, registrarEntradaRepuesto
  };
})();
