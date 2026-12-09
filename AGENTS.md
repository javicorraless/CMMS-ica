# Instrucciones para el asistente de código

## Proyecto
CMMS académico de OT correctivas. La especificación completa está en `README.md`; léela antes de programar.

## Restricciones
- Solo HTML, CSS y JavaScript puro, con Bootstrap 5 y Bootstrap Icons por CDN.
- Para leer Excel, usar SheetJS desde `https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js`.
- Sin PHP, backend, frameworks, npm ni proceso de compilación.
- Mantenimiento preventivo fuera de alcance.
- Usar scripts clásicos (sin `import`/`export`). Los únicos datos remotos son `data/inventario.xlsx` y la API de GitHub; probar con un servidor local.
- Rutas relativas siempre (el sitio se publica en una subcarpeta de GitHub Pages).
- Todo acceso a datos pasa por `js/store.js`, con funciones asíncronas desde la Fase 1 para poder sumar el repositorio sin rehacer las vistas.
- La lectura del Excel es asíncrona: las vistas esperan a que termine antes de mostrar datos.
- Los cambios de estado pasan por `js/workflow.js`, que valida la transición, escribe el historial y crea las notificaciones.
- Solo el servicio clínico abre OT. Solo la jefatura libera el equipo, con documentación completa y firma. La OT solo se cierra con la recepción conforme del servicio (sección 7 del README).
- Liberación y cierre son hitos distintos, con estados y tiempos separados.
- Equipos con cobertura del proveedor (garantía vigente, o contrato *Vigente* o *Por vencer*): la OT no se asigna hasta que la jefatura registre "El proveedor no cubre" o "El proveedor no interviene"; se valida en `js/workflow.js`. Sigue el flujo de la sección 5 del README (estado *Con proveedor*, informe del proveedor, etapa *Proveedor* en los tiempos). Solo la jefatura registra estas decisiones y ningún técnico ve una OT *Con proveedor*.
- El servicio clínico nunca decide si un equipo puede usarse. Por defecto, un equipo con OT nueva queda como "No usar"; solo la jefatura autoriza el uso con precaución.
- Ningún equipo intervenido se muestra como liberado antes de la firma de la jefatura, ni como disponible para uso clínico antes de la recepción conforme.
- No borrar liberaciones ni recepciones anteriores: se conservan para auditoría.
- La carga de cada técnico se calcula desde las OT (sección 4.8 del README); no se guarda como dato aparte.
- Guardar fecha y hora de cada cambio de estado desde la primera fase que cree OT. Los tiempos por etapa se calculan desde el historial (sección 8.1).
- Las fases marcadas como deseables se implementan solo si el usuario lo pide.
- Sesión en `sessionStorage`; datos locales en `localStorage` y adjuntos locales en `IndexedDB`. Escuchar el evento `storage` para actualizar otras pestañas.
- Mostrar el texto ingresado por usuarios con `textContent`, no con `innerHTML`.

## Fallas por familia
- Antes de crear `js/fallas.js`, contrastar la tabla de la sección 4.3 del README con las familias de `data/inventario.xlsx`, mostrarla y esperar la aprobación del usuario.
- Si una familia no tiene lista, usar la lista general; nunca dejar un equipo sin opciones.

## Historial en GitHub (sección 9.4 del README)
- Solo `js/store.js` usa `js/github.js`.
- Escribir únicamente en la rama `datos`, dentro de `OT's Correctivas`, `OT's cerradas` y `config`. Codificar las rutas (tienen espacios y apóstrofo).
- Un *commit* por etapa, incluido el traslado de carpeta (API de datos de Git: árbol, *commit* y referencia). Nunca forzar la referencia.
- Guardar en serie; ante un conflicto, releer y reintentar.
- La clave la ingresa el usuario en la página. No pedirla en el chat ni escribirla en código, archivos, registros o *commits*.
- Sin clave, no intentar escribir y reducir las consultas a la API al mínimo.

## Inventario
- El Excel tiene tres hojas: `Equipos`, `Contratos` y `Repuestos`. No existe hoja `Movimientos`; los movimientos los genera el sistema.
- Al leer, quitar espacios sobrantes en encabezados y textos, e ignorar las filas vacías.
- `data/inventario.xlsx` lo entrega el usuario. No crearlo, modificarlo ni inventar equipos, contratos o repuestos.
- Si el archivo no existe o no cumple la sección 9.1 del README, detenerse y avisar.
- Las OT de demostración usan valores de `id_activo` que existan en ese archivo.

## Datos por vista
- El servicio clínico ve solo los equipos cuyo `servicio` coincide con el de su usuario.
- Respetar la tabla de la sección 4.2 del README.
- Esa vista muestra del equipo solo nombre común, marca, modelo y serie, además del aviso de disponibilidad y el estado de sus OT. No incluir datos administrativos en su HTML, ni siquiera ocultos.
- Interpretar las fechas del Excel como fechas locales, sin que cambien de día por la zona horaria.

## Estilo
- Interfaz y textos en español de Chile.
- Nombres de variables y funciones consistentes con el modelo de datos del README.
- Diseño adaptable a celular. La vista de servicio clínico prioriza botones grandes y pocos pasos.

## Forma de trabajo
- El repositorio ya existe. No ejecutar `git commit` ni `git push`, ni crear ramas o *pull requests*: todo eso lo hace el usuario.
- Al terminar, listar los archivos modificados y sugerir un mensaje de *commit*.
- Implementar una sola fase del plan por vez.
- Al terminar, comprobar el criterio "Listo cuando", explicar cómo probarlo y marcar la fase en el README.
- No agregar funciones que no estén en el README sin preguntar.
