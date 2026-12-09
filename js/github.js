const github = (() => {
  const repositorio = 'javicorraless/CMMS-ica';
  const api = `https://api.github.com/repos/${repositorio}`;
  const rama = 'datos';
  const referencia = `/git/ref/heads/${rama}`;
  const rutaOT = /^(?:OT's Correctivas|OT's cerradas)\/(OT \d{4,})\/\1\.json$/;
  const esDocumento = ruta => rutaOT.test(ruta) || ['config/tecnicos.json', 'config/movimientos.json'].includes(ruta);

  async function solicitar(ruta, clave, metodo = 'GET', datos) {
    if (metodo !== 'GET' && !clave) throw new Error('Conecta una clave de GitHub para guardar en el repositorio.');
    const respuesta = await fetch(api + ruta, {
      method: metodo, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: {
        Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
        ...(clave ? { Authorization: `Bearer ${clave}` } : {}),
        ...(datos ? { 'Content-Type': 'application/json' } : {})
      },
      ...(datos ? { body: JSON.stringify(datos) } : {})
    });
    if (!respuesta.ok) {
      let texto = `GitHub rechazó la operación (HTTP ${respuesta.status}).`;
      if (respuesta.status === 404 && ruta === referencia) texto = 'GitHub no encuentra la rama datos. Créala en el repositorio y verifica el acceso.';
      if (respuesta.status === 401) texto = 'La clave de GitHub es inválida o venció.';
      if (respuesta.status === 403 && respuesta.headers.get('x-ratelimit-remaining') === '0') texto = 'Se agotó el límite de consultas a GitHub. Intenta más tarde.';
      else if (respuesta.status === 403) texto = 'GitHub rechazó el acceso. Revisa el permiso Contents de la clave.';
      throw Object.assign(new Error(texto), { estado: respuesta.status });
    }
    return respuesta.json();
  }

  async function bytes(sha, clave) {
    const blob = await solicitar(`/git/blobs/${encodeURIComponent(sha)}`, clave);
    if (blob.encoding !== 'base64') throw new Error('GitHub devolvió un archivo con una codificación desconocida.');
    return Uint8Array.from(atob(blob.content.replace(/\s/g, '')), caracter => caracter.charCodeAt(0));
  }

  async function leer(clave, anterior) {
    const ref = await solicitar(referencia, clave);
    const cabeza = ref.object.sha;
    if (anterior?.cabeza === cabeza) return anterior;
    const commit = await solicitar(`/git/commits/${encodeURIComponent(cabeza)}`, clave);
    const arbol = commit.tree.sha;
    const contenido = await solicitar(`/git/trees/${encodeURIComponent(arbol)}?recursive=1`, clave);
    if (contenido.truncated) throw new Error('GitHub no devolvió el árbol completo de la rama datos.');
    const entradas = new Map(contenido.tree.filter(item => item.type === 'blob').map(item => [item.path, item.sha]));
    const documentos = new Map(await Promise.all([...entradas].filter(([ruta]) => esDocumento(ruta)).map(async ([ruta, sha]) => {
      const previo = anterior?.documentos.get(ruta);
      if (previo?.sha === sha) return [ruta, previo];
      const datos = JSON.parse(new TextDecoder().decode(await bytes(sha, clave)));
      if (rutaOT.test(ruta) && (typeof datos?.id !== 'string' || ruta.match(rutaOT)[1] !== datos.folio ||
          !Array.isArray(datos.historial))) throw new Error(`La ficha de GitHub no es válida: ${ruta}.`);
      if (ruta === 'config/movimientos.json' && !Array.isArray(datos)) {
        throw new Error('El archivo de movimientos de GitHub no es válido.');
      }
      return [ruta, { sha, datos }];
    })));
    return { cabeza, arbol, entradas, documentos };
  }

  function base64(bytesArchivo) {
    let binario = '';
    for (let inicio = 0; inicio < bytesArchivo.length; inicio += 8192) {
      binario += String.fromCharCode(...bytesArchivo.subarray(inicio, inicio + 8192));
    }
    return btoa(binario);
  }

  async function escribir(clave, anterior, preparar) {
    if (!clave) throw new Error('Conecta GitHub para modificar una OT del repositorio.');
    let base = await leer(clave, anterior);
    for (let intento = 0; intento < 4; intento++) {
      const { cambios, mensaje, valor } = await preparar(base);
      const tree = await Promise.all(cambios.map(async cambio => {
        const { ruta, datosArchivo, sha } = cambio;
        if (!/^(?:OT's Correctivas\/OT \d{4,}\/|OT's cerradas\/OT \d{4,}\/|config\/)/.test(ruta) ||
            ruta.split('/').some(parte => !parte || parte === '..' || parte === '.')) {
          throw new Error('La ruta está fuera del área de datos de GitHub.');
        }
        const nuevoSha = datosArchivo === undefined ? sha : (await solicitar('/git/blobs', clave, 'POST',
          datosArchivo instanceof Uint8Array ? { encoding: 'base64', content: base64(datosArchivo) }
            : { encoding: 'utf-8', content: datosArchivo })).sha;
        return { path: ruta, mode: '100644', type: 'blob', sha: nuevoSha };
      }));
      const arbol = await solicitar('/git/trees', clave, 'POST', { base_tree: base.arbol, tree });
      const commit = await solicitar('/git/commits', clave, 'POST',
        { message: mensaje, tree: arbol.sha, parents: [base.cabeza] });
      try {
        await solicitar(`/git/refs/heads/${rama}`, clave, 'PATCH', { sha: commit.sha, force: false });
      } catch (error) {
        const actual = await leer(clave, base).catch(() => null);
        if (actual?.cabeza === commit.sha) return { estado: actual, valor };
        if (![409, 422].includes(error.estado) || !actual || actual.cabeza === base.cabeza) throw error;
        base = actual;
        continue;
      }
      const entradas = new Map(base.entradas);
      const documentos = new Map(base.documentos);
      for (const [indice, archivo] of tree.entries()) {
        if (archivo.sha === null) {
          entradas.delete(archivo.path);
          documentos.delete(archivo.path);
        } else {
          entradas.set(archivo.path, archivo.sha);
          if (esDocumento(archivo.path)) {
            documentos.set(archivo.path, { sha: archivo.sha, datos: JSON.parse(cambios[indice].datosArchivo) });
          }
        }
      }
      return { estado: { cabeza: commit.sha, arbol: arbol.sha, entradas, documentos }, valor };
    }
    throw new Error('La rama datos cambió varias veces. Actualiza GitHub y vuelve a intentar.');
  }

  function enlace(ruta) {
    const codificar = parte => encodeURIComponent(parte).replace(/'/g, '%27');
    return `https://github.com/${repositorio}/blob/${rama}/${ruta.split('/').map(codificar).join('/')}`;
  }

  return { leer, escribir, bytes, enlace };
})();
