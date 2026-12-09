# CMMS de Órdenes de Trabajo Correctivas - Prototipo académico.

Sistema computarizado de gestión de mantenimiento (CMMS) para **órdenes de trabajo (OT) correctivas** de equipos médicos.
Proyecto académico del ramo **Ingeniería Clínica Aplicada**, aplicado al **Centro de Endoscopía del Hospital San Gabriel** (hospital simulado).

**Demo en línea:** https://javicorraless.github.io/CMMS-ica/

---

## 1. Objetivo

Digitalizar el ciclo de una OT correctiva:

1. El **Centro de Endoscopía abre la OT** al reportar una falla. Desde ese momento corre el tiempo.
2. La **jefatura** de la Unidad de Ingeniería Clínica (UIC) asigna un responsable.
3. El **técnico** repara, verifica y documenta.
4. La **jefatura valida el informe, firma y libera el equipo**, que ya puede llevarse a la unidad.
5. El **Centro de Endoscopía da la recepción conforme**. Solo entonces **se cierra la OT** y deja de correr el tiempo.

Liberación y cierre son hitos distintos. Cada etapa se cronometra por separado, para gestionar las demoras y respaldar auditorías.

## 2. Tecnología

- HTML5, CSS y **JavaScript puro** (sin frameworks ni proceso de compilación).
- **Bootstrap 5** y Bootstrap Icons desde CDN.
- **SheetJS** desde CDN, para leer el Excel.
- **jsPDF** desde CDN, para generar la ficha en PDF de cada OT.
- Datos maestros en `data/inventario.xlsx` y cuentas de prueba en `js/seed.js`. La carga de OT de demostración queda para la Fase 11.
- Historial de OT en el propio repositorio (rama `datos`), mediante la **API REST de GitHub** (sección 9.4).
- Borradores y modo sin conexión en `localStorage` e `IndexedDB`.
- Sesión en `sessionStorage`, para abrir un rol distinto en cada pestaña.
- Publicación en **GitHub Pages**, que solo sirve sitios estáticos (no ejecuta PHP).

### Cómo se comparten los datos

| Dato | Dónde vive | Quién lo ve |
|---|---|---|
| Equipos, contratos y repuestos | Excel en el repositorio (rama `main`) | Todos, desde cualquier navegador |
| OT con su informe, firmas, historial y adjuntos | Archivos en el repositorio (rama `datos`) | Todos, desde cualquier navegador |
| Disponibilidad de técnicos y entradas de repuestos | Archivos en la rama `datos` | Todos, desde cualquier navegador |
| Borradores, notificaciones leídas y cambios hechos sin conexión | `localStorage` e `IndexedDB` | Solo ese navegador y equipo |

La página lee el Excel y no lo modifica. Para escribir en la rama `datos` hay que conectar el navegador con una clave de GitHub:

| Modo | Requisito | Qué permite |
|---|---|---|
| **Conectado** | Clave ingresada en la página | Leer y guardar en el repositorio; los demás navegadores ven los cambios al actualizar |
| **Solo lectura y prueba local** | Ninguno | Consultar las OT públicas de la rama `datos` y crear OT locales de prueba en ese navegador |

El panel **GitHub** de cada vista indica el modo activo y ofrece **Actualizar GitHub**. Consulta [Conectar GitHub (Fase 7)](#conectar-github-fase-7) para configurar el acceso de escritura. Las OT ya creadas en modo local se conservan en el navegador. Para comprobar la sincronización, crea una OT nueva después de conectar. **"Restablecer datos locales"** actúa sobre el almacenamiento de ese navegador.

## 3. Roles y usuarios de prueba

| Usuario | Contraseña | Rol | Unidad / especialidad |
|---|---|---|---|
| `endoscopia` | `demo123` | Servicio clínico | Centro de Endoscopía |
| `jefe` | `demo123` | Jefatura UIC | Unidad de Ingeniería Clínica |
| `tecnico1` | `demo123` | Técnico | Endoscopía y electrocirugía |
| `tecnico2` | `demo123` | Técnico | Equipos biomédicos |

La pantalla de inicio muestra estos usuarios para facilitar la evaluación.

### Quién hace qué en una OT

| Dato de la OT | Quién lo ingresa | Cómo |
|---|---|---|
| Solicitante | Sistema | Se toma del usuario que inició sesión |
| Activo | Servicio clínico | Un clic sobre el equipo |
| Falla reportada | Servicio clínico | Un clic en una falla frecuente |
| Apertura | Sistema | Fecha y hora en que el servicio envía la solicitud |
| Prioridad | Sistema | Criticidad del activo en el inventario |
| Condición de uso | Jefatura | Evalúa y decide si puede usarse con precaución |
| Responsable | Jefatura | Asigna un técnico |
| Gestión con el proveedor (equipo con garantía o contrato vigente) | Jefatura | Entrega la OT al proveedor o registra que no cubre |
| Informe del proveedor | Jefatura | Registra el informe y el documento que entrega el proveedor |
| Tareas, repuestos, resultado y certificado de calibración | Técnico | Informe de mantenimiento correctivo |
| Aprobación, firma y liberación | Jefatura | Revisa la documentación y firma |
| Recepción conforme y cierre | Servicio clínico | Confirma que recibe el equipo y firma |

## 4. Vistas y requisitos

### 4.1 Inicio de sesión
- Formulario de usuario y contraseña, con mensaje de error si no coinciden.
- Redirige según el rol. Cada vista revisa el rol y, si no corresponde, vuelve al inicio.
- Botón para cerrar sesión en todas las vistas.
- Botón **"Restablecer datos locales"** en la pantalla de inicio.

### 4.2 Qué datos ve cada vista

| Dato | Servicio clínico | Jefatura UIC | Técnico |
|---|:---:|:---:|:---:|
| Nombre común, marca, modelo y N° de serie | ✔ | ✔ | ✔ |
| Aviso de disponibilidad para uso clínico | ✔ | ✔ | ✔ |
| ID de activo, familia y servicio asignado | — | ✔ | ✔ |
| Criticidad y estado del equipo | — | ✔ | ✔ |
| Garantía | — | ✔ | ✔ |
| Fecha de instalación, años de servicio y vida útil | — | ✔ | ✔ |
| Historial de intervenciones y repuestos cambiados | — | ✔ | ✔ (sin costos) |
| Existencias y compatibilidad de repuestos | — | ✔ | ✔ |
| Contrato | — | ID, proveedor, contacto y fecha de vencimiento junto a la situación si está vencido. Ficha completa en los demás casos | Proveedor y vigencia. Cobertura y exclusiones si está vigente |
| Datos de compra y costos | — | ✔ | — |

### 4.3 Servicio clínico: Centro de Endoscopía (máxima simplicidad)
Meta: **abrir una OT en 3 clics, sin necesidad de escribir** (salvo si la falla es "Otra").

1. Ver los equipos de su servicio, en tarjetas que muestran **solo nombre común, marca, modelo y N° de serie**, más el aviso de disponibilidad (sección 5). Incluye buscador y filtros combinables por equipo, marca y modelo.
2. Pulsar **"Reportar falla"** en el equipo.
3. Elegir con un botón una de las **fallas frecuentes de la familia de ese equipo** (ver más abajo).
4. Pulsar **Enviar**.

Además:
- Comentario opcional (obligatorio si la falla es "Otra").
- **Cancelar** y la **X** de la esquina superior derecha cierran la ventana de reporte sin crear una OT.
- El servicio **no decide si el equipo puede seguir usándose**. Al enviar, ve **"No usar: pendiente de evaluación"**.
- Si el equipo ya tiene una OT activa, se muestra su estado y no se permite duplicarla.
- Pestaña **"Mis solicitudes"** con búsqueda por folio, equipo o falla, y filtros combinables por estado de la OT, equipo, marca y fecha de solicitud. El filtro de estado muestra todas las etapas del flujo, aunque alguna no tenga solicitudes. **Abierta (solicitud registrada)** corresponde al estado inicial. Cada solicitud muestra su fecha de apertura, plazo e historial resumido.
- Pestaña **"Por recepcionar"**, con contador, para dar la recepción conforme (sección 7.3).
- Campana de **notificaciones** con contador de no leídas.
- Botón **"Actualizar"** en las tres vistas para traer los cambios del repositorio.

#### Fallas frecuentes por familia

La página toma la familia desde la columna `familia` del inventario y muestra solo las fallas que le corresponden. El servicio no tiene que seleccionar la familia.

Listas aprobadas para las familias del inventario:

| Familia (nombre exacto en el Excel) | Fallas frecuentes |
|---|---|
| `Sistema de videoendoscopía` | No enciende · Sin imagen · Color alterado o interferencia · Falla de luz · No reconoce el endoscopio · Mensaje de error |
| `Gastroscopio flexible`, `Colonoscopio flexible` | Sin imagen · Imagen borrosa o con manchas · Fuga en prueba de estanqueidad · Angulación defectuosa · Canal de aire, agua o aspiración obstruido · Tubo de inserción dañado |
| `Cistoscopio flexible` | Sin imagen · Imagen borrosa o con manchas · Fuga en prueba de estanqueidad · Deflexión defectuosa · Canal de trabajo obstruido · Tubo de inserción dañado |
| `Insuflador CO2` | No enciende · No insufla · Presión o flujo incorrecto · Alarma de presión · Fuga de CO2 |
| `Bomba de irrigación` | No enciende · No irriga · Flujo irregular · Fuga de líquido · Pedal no responde |
| `Unidad electroquirúrgica` | No enciende · No entrega energía · Alarma de placa de retorno · Pedal no responde · Mensaje de error |
| `Bomba de aspiración` | No enciende · No aspira · Succión débil · Ruido anormal · Fuga |
| `Monitor multiparámetro` | No enciende · No suena la alarma · Lectura errónea · Pantalla dañada · Batería no carga |
| `Desfibrilador` | No enciende · No carga o no descarga energía · Falla la autoprueba · Batería no carga · No imprime |
| `Máquina de anestesia` | No enciende · Fuga en el circuito · Falla del ventilador · Alarma persistente · Lectura errónea |
| `Bomba de infusión volumétrica`, `Bomba de jeringa` | No enciende · Flujo o dosis incorrecta · Alarma de oclusión persistente · No reconoce el set o la jeringa · Batería no carga |
| `Reprocesador automático de endoscopios` | No inicia el ciclo · Ciclo interrumpido · No llena o no drena · Fuga de líquido · Mensaje de error |
| `Gabinete de secado de endoscopios` | No enciende · No seca · Puerta no cierra · Alarma o mensaje de error |
| `Detector de fugas de endoscopios` | No enciende · No genera presión · Lectura de presión errónea · Fuga en manguera o conector |
| `Refrigerador clínico 100 L` | No enciende · No mantiene la temperatura · Alarma de temperatura · Puerta no sella · Ruido anormal |
| Familia sin lista propia | No enciende · No funciona correctamente · Alarma o mensaje de error · Daño físico |

- Todas las familias incluyen además **Accesorio dañado** y **Otra**.
- Las listas se guardan en `js/fallas.js`, asociadas al nombre exacto de la familia, para modificarlas sin tocar las vistas.
- La OT guarda el texto de la falla elegida, aunque la lista cambie después.

### 4.4 Jefatura de la UIC
- **Panel:** OT por estado, OT activas de prioridad Alta, OT atrasadas, OT por aprobar, OT por recepcionar, equipos no disponibles, contratos por vencer y repuestos bajo el stock mínimo.
- **Dashboard de tiempos e indicadores** (sección 8.3).
- **OT:** tabla con filtros por estado, prioridad, familia, plazo y responsable.
- **Detalle de OT:** ficha del activo, historial, informe, contrato y línea de tiempo con la duración de cada etapa.
- **Definir la condición de uso** de un equipo con OT *Abierta* o *Asignada*: autorizar **uso con precaución** (con justificación e indicaciones para el servicio) o declararlo **fuera de servicio**.
- Asignar o reasignar responsable, viendo la disponibilidad y carga de cada técnico (sección 4.8).
- **Técnicos:** disponibilidad y carga de trabajo (sección 4.8).
- Cambiar la prioridad de una OT con justificación obligatoria; por ejemplo, un equipo de criticidad Baja que es el único de su tipo. El detalle muestra cuántas unidades con el mismo nombre hay en el servicio. La criticidad del inventario no cambia.
- Poner en espera, reanudar o anular una OT.
- **Aprobar, firmar y liberar** el equipo, o **devolver** la OT al técnico con un comentario (sección 7.2).
- La jefatura solo ve los equipos con una OT activa (cualquier estado excepto *Cerrada* y *Anulada*). No hay un listado del inventario completo. La ficha del activo (sección 4.6) se abre desde la OT. Las OT cerradas y anuladas se consultan en la pestaña **"Historial"**.
- **Contratos:** módulo de la sección 4.7.
- **Repuestos:** catálogo, existencias, movimientos y registro de entradas.
- Enviar notificaciones manuales al Centro de Endoscopía, asociadas a una OT.
- **Equipos con cobertura del proveedor:** se considera que un equipo tiene cobertura del proveedor si su garantía está vigente o su contrato está *Vigente* o *Por vencer*. El flujo de la sección 5 se aplica a ellos.
  - En el detalle de una OT *Abierta* de ese equipo, **Asignar**, **Reasignar** y los demás botones de gestión quedan visibles y deshabilitados.
  - Arriba de los botones aparece el aviso amarillo **"Este equipo está en garantía. Evaluar con proveedor."** o, si solo tiene contrato, **"Este equipo tiene un contrato vigente. Evaluar con proveedor."** Se abre **Contrato y SLA** con el contacto del proveedor asociado; si falta, se muestra el proveedor de compra cuando está registrado.
  - Debajo del aviso aparecen **El proveedor se hace cargo** y **El proveedor no cubre**. En una OT *Con proveedor* aparecen **Registrar informe del proveedor** y **El proveedor no interviene**.

La jefatura **no abre OT ni da la recepción conforme**.

### 4.5 Técnico
- **Mis órdenes de trabajo** muestra solo las OT activas a cargo del técnico y los equipos asociados, ordenadas por prioridad y plazo, con aviso en las atrasadas.
- Se llega a la misma ficha desde **Ver OT** o desde la notificación. Después de los datos de la OT, el equipo y el técnico asignado, aparecen **Garantía y contrato** e **Historial de la OT** como secciones desplegables. Luego se muestran siete secciones numeradas que cubren la falla reportada, el diagnóstico técnico, los trabajos realizados, los materiales y repuestos, la verificación técnica y seguridad, el tiempo de intervención y el veredicto. El apartado **7. Veredicto** reúne el selector y el campo de observaciones y recomendaciones.
- **Iniciar** pasa una OT asignada a **En proceso** y habilita el informe y **Poner en espera**. La espera exige motivo y comentario. **Reanudar** devuelve la OT a **En proceso**.
- Consultar el proveedor y la vigencia del contrato. La cobertura y las exclusiones aparecen cuando el contrato está vigente.
- **Guardar borrador** conserva el informe y sus adjuntos en el navegador. **Enviar a aprobación** valida el informe, pasa la OT a **Por aprobar** y notifica a jefatura (sección 7).
- Después de enviarlo, el informe no se puede editar, salvo devolución.
- En jefatura, el apartado **Informe técnico** muestra el informe enviado con las mismas siete secciones de la vista técnica y permite descargar los certificados adjuntos.

### 4.6 Ficha del activo (jefatura)

| Bloque | Contenido |
|---|---|
| Identificación | ID de activo, familia, nombre, marca, modelo, serie, servicio, criticidad y estado |
| Compra y garantía | Fecha de compra, orden de compra, proveedor, costo, vencimiento de garantía y días restantes |
| Antigüedad | Fecha de instalación, años de servicio, vida útil y vida útil restante |
| Contrato | Resumen y enlace al contrato asociado |
| Repuestos cambiados | Fecha, repuesto, código, cantidad, costo y OT de origen |
| Fallas | OT anteriores, causa, tiempo de reparación y número total de fallas |
| Costos | Costo de adquisición y costo de mantenimiento acumulado |

Cálculos:
- **En garantía:** la fecha actual es anterior o igual a `garantia_hasta`. La OT guarda si el activo estaba en garantía al abrirse.
- **Años de servicio:** tiempo transcurrido desde `fecha_instalacion`, con un decimal.
- **Vida útil restante:** `vida_util` − años de servicio; si es negativa, mostrar "Vida útil superada".
- **Repuestos cambiados:** los registrados en las OT cerradas del sistema. No se carga historial anterior; si no hay, mostrar "Sin intervenciones registradas".
- **Costo de mantenimiento acumulado:** suma del costo total de los informes de OT cerradas en el sistema.
- Un dato vacío se muestra como "Sin información".

### 4.7 Contratos (jefatura)
- Lista con proveedor, contacto, cobertura, exclusiones, inicio, vencimiento, SLA y activos cubiertos.
- Situación: **Vigente**, **Por vencer** (90 días o menos) o **Vencido**. Antes del inicio: **No iniciado**.
- Para contratos vigentes, el detalle de la OT muestra los plazos del SLA calculados desde la apertura. Los plazos internos de la OT siguen aplicando.
- Si el contrato está vencido, **Contrato y SLA** muestra únicamente el ID, el proveedor, el contacto y la situación **Vencido** junto con la fecha de vencimiento.

### 4.8 Técnicos: disponibilidad y carga de trabajo (jefatura)

| Dato por técnico | Detalle |
|---|---|
| Nombre y especialidad | Del usuario |
| Disponibilidad | **Disponible** o **Ausente** (turno libre, licencia, vacaciones, capacitación u otro). La marca la jefatura |
| Carga activa | Número de OT *Asignadas*, *En proceso* y *En espera*, con el detalle por estado |
| Urgencia | OT activas de prioridad Alta y OT atrasadas |
| Por aprobar y por recepcionar | Se muestran aparte; no suman carga porque esperan a la jefatura o al servicio |

- Al seleccionar un técnico se ven sus OT, con prioridad, estado, plazo y tiempo en la etapa actual.
- Al asignar, la lista muestra primero a los disponibles, ordenados por menor carga, junto a su especialidad.
- No se puede asignar a un técnico ausente.
- Marcar ausente a un técnico con OT activas muestra un aviso para reasignarlas.

## 5. Flujo de una OT

```mermaid
stateDiagram-v2
    state "En proceso" as EnProceso
    state "En espera" as EnEspera
    state "Por aprobar" as PorAprobar
    state "Por recepcionar" as PorRecepcionar
    state "Con proveedor" as ConProveedor
    [*] --> Abierta: Servicio solicita
    Abierta --> Asignada: Jefatura asigna (con cobertura del proveedor, solo tras registrar que no cubre o no interviene)
    Abierta --> ConProveedor: Jefatura entrega al proveedor
    ConProveedor --> PorAprobar: Jefatura registra el informe del proveedor
    ConProveedor --> Abierta: El proveedor no interviene
    PorAprobar --> ConProveedor: Jefatura devuelve (OT del proveedor)
    PorRecepcionar --> ConProveedor: Servicio declara no conforme (OT del proveedor)
    Abierta --> Anulada: Jefatura anula
    Asignada --> EnProceso: Técnico inicia
    Asignada --> Anulada: Jefatura anula
    EnProceso --> EnEspera: Falta repuesto o proveedor
    EnEspera --> EnProceso: Se reanuda
    EnProceso --> PorAprobar: Técnico envía informe completo
    PorAprobar --> EnProceso: Jefatura devuelve
    PorAprobar --> PorRecepcionar: Jefatura firma y libera
    PorRecepcionar --> Cerrada: Servicio da recepción conforme
    PorRecepcionar --> EnProceso: Servicio declara no conforme
    Cerrada --> [*]
    Anulada --> [*]
```

Reglas:
- Una **OT activa** es la que no está *Cerrada* ni *Anulada*.
- El tiempo corre desde la apertura hasta la recepción conforme, incluidas las esperas, el tiempo con el proveedor, la aprobación y la recepción.
- Cada cambio de estado se registra en el historial (fecha, usuario, estado anterior, estado nuevo y comentario).
- Cada cambio de estado genera una notificación al servicio solicitante. Asignar y devolver notifican además al técnico; abrir una OT, enviarla a aprobación y responder la recepción notifican a la jefatura. Una recepción no conforme notifica además al técnico.
- Anular, poner en espera, devolver y declarar no conforme exigen un comentario.
- Poner en espera exige elegir un motivo: **Repuesto** si falta una pieza para continuar, **Escalado a proveedor o servicio externo** si el caso ya se derivó, **Equipo no entregado por el servicio** si el equipo aún no está disponible para intervenir, u **Otro**. El comentario obligatorio deja constancia de lo que está pendiente.

### Flujo con el proveedor (garantía o contrato vigente)

Cuando el equipo tiene cobertura del proveedor, la jefatura decide primero quién interviene. Esa decisión es parte de la **Asignación**: se asigna a un proveedor o a un técnico interno. Mientras no se registre una decisión, la OT no se puede asignar.

| Decisión | Dónde | Qué se registra | Resultado |
|---|---|---|---|
| **El proveedor se hace cargo** | OT *Abierta* | Proveedor y contacto tomados del inventario y mostrados en solo lectura; comentario opcional | La OT pasa a **Con proveedor** |
| **El proveedor no cubre** | OT *Abierta* | Proveedor cargado desde el inventario, motivo (*Falla fuera de la cobertura · Exclusión del contrato, por ejemplo desgaste o mal uso · Garantía no aplicable · Otro*) y comentario obligatorio | La OT sigue *Abierta* y **Asignar** queda habilitado, con el flujo interno de siempre |
| **Registrar informe del proveedor** | OT *Con proveedor* | Informe del proveedor (más abajo) | La OT pasa a **Por aprobar** |
| **El proveedor no interviene** | OT *Con proveedor* | Motivo y el documento del proveedor adjunto (obligatorio) | La OT vuelve a *Abierta* y **Asignar** queda habilitado |

**Informe del proveedor** (lo registra la jefatura):

| Campo | Obligatorio |
|---|:---:|
| Documento del proveedor (JPG, PNG o PDF, hasta 2 MB) | ✔ |
| Fecha y hora de entrega del equipo | ✔ |

La fecha de entrega no puede ser anterior a la entrega de la OT al proveedor ni posterior a la fecha actual.

Reglas:
- Solo la jefatura registra estas decisiones. Se validan también en `js/workflow.js`, no solo en la interfaz.
- Cada decisión queda en el historial y en `gestionesProveedor`, con usuario, fecha y hora. Los registros anteriores no se borran.
- Si hay varias decisiones, vale la última: la asignación se habilita solo si la última es *El proveedor no cubre* o *El proveedor no interviene*.
- Una OT *Con proveedor* no la ve ningún técnico. El equipo figura como "No usar" y la autorización de uso con precaución, si existía, termina al entregarla al proveedor.
- En **Por aprobar**, la jefatura revisa el documento y la fecha de entrega. En **Firmar y liberar**, selecciona un veredicto obligatorio (Operativo, Operativo con observaciones, Fuera de servicio o Propuesto para baja) y completa la declaración y la firma según la sección 7.2. Puede **devolver al proveedor** con motivo y comentario, y la OT vuelve a *Con proveedor*.
- Si el servicio declara **no conforme** una OT del proveedor, la OT vuelve a *Con proveedor*.
- Tras **El proveedor no cubre** o **El proveedor no interviene**, el técnico asignado ve en su OT que el proveedor no la cubre, con el motivo. En el informe confirma la cobertura como siempre.
- No se anula una OT *Con proveedor*: si el proveedor no la atenderá, se usa **El proveedor no interviene**.
- Para el plazo de inicio de la sección 6, entregar la OT al proveedor cuenta como iniciar la atención.
- El servicio ve el estado **Con proveedor** y los avisos de disponibilidad habituales. No ve datos de garantía ni de contrato.

### Estado y liberación del equipo

| Momento | Estado del equipo | Aviso en el servicio |
|---|---|---|
| OT *Abierta* o *Asignada*, sin decisión de la jefatura | Pendiente de evaluación | No usar: pendiente de evaluación |
| OT *Abierta* o *Asignada*, jefatura autoriza uso con precaución | Operativo con falla | Usar con precaución, con sus indicaciones |
| OT *Abierta* o *Asignada*, jefatura declara fuera de servicio | Fuera de servicio | No usar |
| OT *En proceso* o *En espera* | En intervención | No usar |
| OT *Con proveedor* | En intervención del proveedor | No usar |
| OT *Por aprobar* | Pendiente de liberación | No usar: falta validación |
| OT *Por recepcionar*, veredicto operativo (con o sin observaciones) | Liberado, pendiente de recepción | Liberado para entrega: falta recepción conforme |
| OT *Por recepcionar*, veredicto fuera de servicio o baja | El del veredicto | No usar: falta recepción |
| OT *Cerrada*, veredicto operativo (con o sin observaciones) | El del veredicto | Disponible para uso clínico |
| OT *Cerrada*, veredicto fuera de servicio o baja | El del veredicto | No usar |
| OT *Anulada* | El que tenía antes de la OT | El que corresponda a ese estado |

- **Condición de uso (jefatura):** por defecto el equipo reportado no se usa. Cada decisión queda en el historial con responsable, fecha y justificación, y se notifica al servicio. Al iniciar la intervención, la autorización termina.
- **Liberación (jefatura):** autoriza llevar el equipo a la unidad. Nada se libera sin su validación y firma.
- **Recepción conforme (servicio):** confirma la entrega, cierra la OT y deja disponible el equipo operativo.

## 6. Prioridad y plazos

La prioridad inicial de la OT es la **criticidad del activo en el inventario**. La jefatura puede modificarla con una justificación, que queda en el historial junto con la prioridad anterior.

Los plazos son valores propuestos para la demostración; ajustar según la pauta del ramo.

| Prioridad | Ejemplo de criticidad | Iniciar atención | Cerrar la OT |
|---|---|---|---|
| Alta | Soporte vital, o su falla detiene los procedimientos | 2 horas | 24 horas |
| Media | Afecta la atención, pero existe respaldo o alternativa | 8 horas | 72 horas |
| Baja | Apoyo, sin impacto inmediato en la atención | 24 horas | 168 horas |

- Se cuentan en horas corridas desde la apertura hasta la recepción conforme. Para auditoría se mide además si la liberación ocurrió antes de esa misma fecha límite.
- Las fechas límite se guardan en la OT; si cambia la prioridad, se recalculan desde la apertura.
- Una OT activa se muestra como **En plazo** o **Atrasada** según su plazo de cierre.

## 7. Informe, liberación y cierre

### 7.1 Informe de mantenimiento correctivo (técnico)

| Sección | Campos | Obligatorio |
|---|---|:---:|
| Diagnóstico | Descripción del diagnóstico técnico | ✔ |
| Causa de la falla | Desgaste, error de uso, falla electrónica, falla mecánica, accesorio, software, alimentación eléctrica, no se detectó falla u otra. Al elegir **Otra**, se pide describirla | ✔ |
| Trabajos realizados | Debajo de Diagnóstico. Permite agregar acciones numeradas con una descripción y el técnico interno que ejecutó cada una | Al menos una acción completa |
| Repuestos | Selección desde el catálogo compatible y cantidad; costo calculado | Si se usaron |
| Pruebas funcionales | Selección de pruebas por familia. Para cada prueba seleccionada, el técnico escribe el resultado medido y marca **Equipo Cumple** o **Equipo No Cumple** | Resultado y cumplimiento por prueba seleccionada |
| Seguridad eléctrica | Verificación según IEC 60601-1: aplicabilidad, clasificación, inspección visual, mediciones con límite, instrumento y resultado calculado | ✔ |
| Identificación de Instrumento o Simulador | Nombre tomado del catálogo, marca, modelo, serie, N° de certificado, fecha de calibración y vencimiento. Aparece debajo de **Cumplimiento** de la prueba | Un registro por cada aparición de **calibrado** o **calibrada** en **Simulador o material** |
| Certificado de calibración | Archivo adjunto por cada instrumento o simulador requerido | Si la prueba lo requiere |
| Tiempos | Inicio y término de la intervención, horas-hombre con flechas para subir o bajar de a 0,5 h. El sistema calcula las esperas | ✔ |
| Costos | Total de repuestos calculado con la cantidad y el costo unitario del catálogo | Si se usaron repuestos |
| Veredicto final | Equipo operativo / Equipo operativo con observaciones / Equipo fuera de servicio / Equipo propuesto para baja | ✔ |
| Observaciones | Observaciones y recomendaciones | — |

Validaciones antes de enviar:
- La calibración de cada equipo de verificación debe estar vigente desde el inicio hasta el término de la intervención.
- Un veredicto *Operativo* u *Operativo con observaciones* exige que el resultado calculado de seguridad eléctrica sea **Aprobada** o **No aplica**. Con **Rechazada**, registra observaciones y elige **Fuera de servicio** o **Propuesto para baja**. Si alguna prueba funcional se marcó **Equipo No Cumple**, un veredicto operativo exige una observación.
- El inicio no puede ser anterior a la apertura, ni el término anterior al inicio o posterior a la fecha actual.
- Adjuntos en JPG, PNG o PDF, de hasta 2 MB cada uno.
- No se pueden usar más repuestos que las existencias; si faltan, la OT se deja en espera.

**Seguridad eléctrica.** Si no aplica, ingresa el motivo. Si aplica, completa la clasificación, los cuatro puntos de inspección visual y los valores medidos. En **Analizador de seguridad eléctrica**, registra el analizador y su certificado vigente durante la intervención. En **Analizador utilizado**, selecciónalo. Si ya registraste ese analizador en una prueba funcional del informe, puedes seleccionarlo directamente. El formulario calcula el resultado a partir de la inspección y las mediciones.

Los límites configurados son referencias del ejercicio académico. La impedancia de **0,10 Ω** con cable desmontable se refiere a la medición desde la entrada de red del equipo. Los límites de fuga del paciente de esta tabla corresponden a corriente alterna. Confirma el método, la edición aplicable y las normas particulares del equipo antes de usar estos valores. [IEC 60601-1, edición consolidada](https://webstore.iec.ch/en/publication/67497)

### 7.2 Aprobación, firma y liberación (jefatura)

1. La jefatura ve el informe, los adjuntos y un resumen de las verificaciones automáticas del sistema (calibración vigente, seguridad eléctrica y coherencia del veredicto). Como el sistema no deja enviar informes incompletos, no hay lista de pendientes.
2. Si, a su criterio, se requieren más pruebas, o no comparte el veredicto, devuelve la OT con un motivo y un comentario que indique qué hacer. La OT vuelve a **En proceso** y el técnico puede corregirla conservando sus adjuntos.
3. Si está todo, confirma la declaración *"Revisé el informe y su documentación, y valido el veredicto sobre el uso clínico del equipo"*. Si no comparte el veredicto, devuelve la OT.
4. **Firma** dibujando en el recuadro de firma.
5. La OT pasa a **Por recepcionar**, queda registrada la fecha y hora de liberación y se notifica al servicio.

Sin la declaración y la firma no se puede liberar.

Para probar la asignación y liberación, usa `ENDO-018` u otro equipo sin garantía vigente. El `ENDO-020` permanece en garantía hasta el 28-05-2027 según el inventario y se usa para probar el bloqueo de asignación.

La gestión de OT con garantía o contrato vigente tendrá un flujo de proveedor separado, pendiente para después de completar el flujo correctivo actual.

### 7.3 Recepción conforme y cierre (servicio clínico)

1. En **"Por recepcionar"** ve el equipo (nombre, marca, modelo y serie), la falla reportada, el resultado, el veredicto, las observaciones y quién lo liberó y cuándo. No ve costos.
2. Registra **nombre y cargo** de quien recibe.
3. **Conforme:** firma en pantalla y la OT queda **Cerrada**.
4. **No conforme:** escribe el motivo y confirma. Endoscopía ve **«OT devuelta al Departamento de Ingeniería Clínica por recepción no conforme»** y la OT vuelve a **En proceso**. La liberación queda sin efecto; tras la corrección se requiere un nuevo envío a aprobación y una nueva firma de la jefatura.

- Si el veredicto es *Fuera de servicio* o *Propuesto para baja*, la recepción deja constancia de la entrega e información al servicio, y el equipo sigue como **No usar**.
- Solo el servicio solicitante da la recepción. Si demora, la jefatura puede enviarle un recordatorio.
- Las liberaciones y recepciones anteriores se conservan para auditoría.
- Jefatura recibe una notificación y ve el aviso **«OT devuelta por recepción no conforme»** en el detalle de la OT, con fecha, hora y motivo. El aviso aparece hasta la nueva liberación. El registro sigue disponible en **Historial y tiempos** y **Recepciones registradas**.
- Mientras la OT devuelta está **En proceso** o **En espera**, jefatura puede confirmar al técnico actual o asignar a otro desde **Responsable luego de la recepción no conforme**. El técnico designado recibe la notificación y puede continuar con el informe. La decisión aparece en **Asignaciones tras recepción no conforme**, debajo de **Recepciones registradas**.
- Una OT cerrada no se edita. Puede imprimirse o guardarse como PDF con su historial, tiempos por etapa y ambas firmas.

## 8. Tiempos, indicadores y dashboard

### 8.1 Tiempos por etapa

El sistema los calcula con las fechas del historial; nadie los digita.

| Etapa | Cálculo | Gestión asociada |
|---|---|---|
| Asignación | Suma de los periodos en *Abierta*, incluida la decisión sobre el proveedor | Jefatura |
| Inicio | Tiempo en *Asignada* | Técnico |
| Trabajo | Suma de los periodos en *En proceso* | Técnico |
| Espera | Suma de los periodos en *En espera*, por tipo de motivo | Repuestos, proveedor, servicio u otro |
| Proveedor | Suma de los periodos en *Con proveedor* | Proveedor |
| Aprobación | Suma de los periodos en *Por aprobar* | Jefatura |
| Recepción | Suma de los periodos en *Por recepcionar* | Servicio clínico |
| **Total** | Recepción conforme − apertura | Suma de las siete etapas |

Hitos para auditoría, cada uno con fecha, hora y responsable: **apertura** (servicio), **liberación** (firma de la jefatura) y **cierre** (recepción conforme).

- En una OT activa, la etapa actual se cuenta hasta el momento de la consulta.
- Las etapas que no corresponden al camino de la OT quedan en cero. En una OT del proveedor, *Inicio*, *Trabajo* y *Espera* quedan en cero, porque ese tiempo lo gestiona el proveedor y no se mide por dentro: se mide una sola etapa, *Proveedor*.
- La etapa *Proveedor* termina cuando la jefatura registra el informe del proveedor o que no interviene. La revisión y firma de la jefatura se cuentan aparte, en *Aprobación*.
- Las devoluciones y recepciones no conformes suman tiempo a las etapas a las que la OT regresa y se cuentan aparte.
- Las anotaciones que no cambian el estado (reasignación o cambio de prioridad) no cortan una etapa.
- Se muestran en días, horas y minutos.

### 8.2 Indicadores

La **liberación vigente** es la firma de una OT *Por recepcionar* o *Cerrada*.

| Indicador | Cálculo |
|---|---|
| Tiempo de respuesta | Primer paso a *En proceso* o *Con proveedor* − apertura |
| Tiempo de reparación | Etapa de trabajo (OT gestionadas internamente) |
| MTTR | Promedio del tiempo de reparación de las OT cerradas gestionadas internamente |
| Tiempo del proveedor | Promedio de la etapa *Proveedor* en las OT cerradas que pasaron por el proveedor |
| Tiempo hasta la liberación | Liberación vigente − apertura |
| Tiempo de recepción | Etapa de recepción |
| Tiempo total de la OT | Recepción conforme − apertura |
| Tiempo sin disponibilidad | En OT cerradas con equipo operativo: tiempo entre apertura y recepción conforme, descontando los periodos con uso con precaución autorizado |
| Backlog | Número de OT activas |
| Devoluciones | Número de veces que una OT vuelve de *Por aprobar* a *En proceso* o *Con proveedor* |
| Recepciones no conformes | Número de veces que una OT vuelve de *Por recepcionar* a *En proceso* o *Con proveedor* |
| Cumplimiento de respuesta (%) | OT iniciadas a tiempo / (OT iniciadas + OT sin iniciar con plazo vencido) × 100 |
| Cumplimiento de liberación (%) | OT con liberación vigente a tiempo / (OT con liberación vigente + OT activas sin liberar con plazo vencido) × 100 |
| Cumplimiento de cierre (%) | OT cerradas a tiempo / (OT cerradas + OT activas con plazo vencido) × 100 |

Los cumplimientos se muestran en total y por prioridad, sin contar las OT anuladas. Si no hay casos, se muestra "Sin datos".

### 8.3 Dashboard de la jefatura (deseable, si el tiempo alcanza)

1. **Resumen:** backlog, OT atrasadas, tiempo total promedio, MTTR y cumplimiento de liberación y de cierre.
2. **¿Dónde se demoran las OT?** Promedio de las siete etapas en OT cerradas, en barras, destacando la mayor.
3. **Causas de espera:** horas acumuladas por tipo de motivo.
4. **OT activas:** etapa actual, tiempo en ella, tiempo total y plazo, ordenadas por urgencia.
5. **Cumplimiento por prioridad.**

Filtros por prioridad y familia. Las barras se construyen con componentes de Bootstrap.

## 9. Datos

### 9.1 Excel (`data/inventario.xlsx`)

Lo prepara el autor del proyecto. Las hojas base son `Equipos`, `Contratos` y `Repuestos`. La cuarta hoja opcional se llama `pruebas de verificacion` en el inventario actual. El lector admite mayúsculas y tildes en ese nombre, además de `Hoja1` para versiones anteriores. Los encabezados van en la fila 1. Las fechas pueden ingresarse como fecha de Excel o texto `dd-mm-aaaa`; los montos, en pesos chilenos y solo con números.

#### Hoja opcional `Pruebas de verificación`

| familia | Prueba de verificación | Simulador o material | Valores normales |
|---|---|---|---|
| Familia del equipo | Nombre de la prueba | Instrumento o insumo indicado | Criterio descriptivo aportado en el catálogo |

En el apartado **5. Verificación técnica y Seguridad**, el técnico puede agregar varias pruebas de la familia del equipo. Cada selección muestra el material, el criterio descriptivo y la referencia registrada en el Excel. El técnico registra el resultado medido y el cumplimiento. Cada aparición de **calibrado** o **calibrada** en **Simulador o material** activa un registro de instrumento con su certificado. La palabra anterior se usa como título del registro.

#### Hoja `Equipos`

| Columna | Obligatoria | Contenido | Ejemplo |
|---|:---:|---|---|
| `id_activo` | ✔ | Identificador único del activo | `HSG-END-001` |
| `familia` | ✔ | Familia de equipo | `Monitorización` |
| `nombre` | ✔ | Nombre común | `Monitor multiparámetro` |
| `marca` | ✔ | Marca | `Marca ficticia` |
| `modelo` | ✔ | Modelo | `MON-100` |
| `serie` | ✔ | N° de serie (formato texto) | `SN000123` |
| `servicio` | ✔ | Servicio al que pertenece | `Centro de Endoscopía` |
| `criticidad` | ✔ | `Alta`, `Media` o `Baja` | `Alta` |
| `estado` | — | Estado inicial; vacío equivale a `Operativo` | `Operativo` |
| `fecha_instalacion` | ✔ | Puesta en servicio | `15-03-2021` |
| `garantia_hasta` | ✔ | Vencimiento de la garantía | `15-03-2023` |
| `fecha_compra` | — | Fecha de compra | `20-01-2021` |
| `orden_compra` | — | N° de orden de compra | `OC-0001` |
| `proveedor` | — | Proveedor de la compra | `Proveedor ficticio` |
| `costo_adquisicion` | — | Monto | `4500000` |
| `vida_util` | — | Años | `8` |
| `id_contrato` | — | Contrato que lo cubre; vacío si no tiene | `CT-001` |

#### Hoja `Contratos`

| Columna | Contenido | Ejemplo |
|---|---|---|
| `id_contrato` | Identificador único | `CT-001` |
| `proveedor` | Empresa o empresas, separadas por `;` | `Proveedor ficticio` |
| `contacto` | Teléfono o correo ficticio | `soporte@ejemplo.cl` |
| `cobertura` | Qué incluye | `Mano de obra y repuestos` |
| `exclusiones` | Qué no incluye | `Daño por mal uso` |
| `fecha_inicio` | Inicio | `01-01-2026` |
| `fecha_vencimiento` | Término | `31-12-2026` |
| `sla_respuesta_h` | Horas de respuesta | `4` |
| `sla_solucion_h` | Horas de solución | `48` |

#### Hoja `Repuestos` (catálogo y existencias)

| Columna | Contenido | Ejemplo |
|---|---|---|
| `codigo` | Identificador único | `REP-001` |
| `nombre` | Nombre del repuesto | `Batería` |
| `compatibilidad` | Modelos compatibles, separados por `;` | `MON-100;MON-200` |
| `stock_inicial` | Existencias al comenzar | `3` |
| `stock_minimo` | Nivel de alerta | `1` |
| `costo_unitario` | Monto | `85000` |

**Movimientos de repuestos:** no hay hoja de historial anterior. La trazabilidad comienza con el uso del sistema: cerrar una OT genera las salidas de sus repuestos y la jefatura registra las entradas.

**Existencias actuales:** `stock_inicial` + entradas − salidas registradas en la página.

**Lectura:**
- La página lee el archivo cada vez que carga, sin usar una copia antigua en caché.
- Si falta el archivo, una hoja o una columna obligatoria, hay identificadores repetidos, referencias inexistentes o valores no válidos, se muestra un mensaje que indica el problema.
- Los cambios producidos en la página se guardan aparte y se aplican sobre el Excel.

**Actualizar:** reemplazar el archivo en el repositorio, esperar la nueva publicación y recargar. No cambiar el `id_activo` de un equipo con OT.

### 9.2 Modelo de datos

```js
usuario      = { id, username, password, nombre, rol, servicio, especialidad,
                 disponibilidad, motivoAusencia }  // solo técnicos
              // rol: "servicio" | "jefe" | "tecnico"
equipo       = { idActivo, familia, nombre, marca, modelo, serie, servicio,
                 criticidad, estado, fechaInstalacion,
                 garantiaHasta, fechaCompra, ordenCompra, proveedor,
                 costoAdquisicion, vidaUtil, idContrato }
contrato     = { idContrato, proveedor, contacto, cobertura, exclusiones,
                 fechaInicio, fechaVencimiento, slaRespuestaH, slaSolucionH }
repuesto     = { codigo, nombre, compatibilidad, stockInicial, stockMinimo,
                 costoUnitario }
movimiento   = { fecha, codigo, tipo, cantidad, idActivo, otId, usuarioId }
ordenTrabajo = { id, folio, idActivo, solicitanteId, fechaApertura,
                 falla, comentario, condicionUso, prioridad, estado,
                 limiteInicio, limiteCierre, enGarantia, responsableId,
                 coberturaProveedor, gestionesProveedor: [],
                 informeProveedor: null,
                 historial: [], informe: null, liberaciones: [],
                 recepciones: [], fechaCierre: null }
liberacion   = { usuarioId, nombre, fecha, imagen, declaracion }
recepcion    = { usuarioId, nombreReceptor, cargo, fecha, conforme,
                 comentario, imagen }
coberturaProveedor = { garantia, contrato }   // se calcula al abrir la OT
gestionProveedor = { fecha, usuarioId, tipo, proveedor, contacto,
                 motivo, comentario, adjuntoId, nombreArchivo }
              // tipo: "A cargo" | "No cubre" | "No interviene" | "Informe registrado" | "Devolución"
informeProveedor = { fechaEntrega, adjuntoId, nombreArchivo, veredicto }
              // veredicto: se registra al firmar y liberar
adjunto      = { id, otId, nombreArchivo, archivo }
              // certificados de calibración y documentos del proveedor
historial    = { fecha, usuarioId, estadoAnterior, estadoNuevo,
                 motivoEspera, comentario }
notificacion = { id, destinatarioId, otId, mensaje, fecha, leida }
```

- `estado` de la OT incluye **Con proveedor**.
- Folio: `OT 0001`, `OT 0002`, correlativo creciente que no se reutiliza.
- Las notificaciones se generan desde el historial de cada OT; solo la marca de leída es local.
- Fechas guardadas en formato ISO 8601 y mostradas como `dd-mm-aaaa hh:mm`.

### 9.3 Datos de demostración

Durante el desarrollo, las OT se crean manualmente. Se guardan en el navegador o en la rama `datos` según el modo activo al abrirlas. La Fase 11 habilita la carga de ejemplos para la demostración.

4 usuarios y al menos 10 OT, con historial, informes y adjuntos simulados coherentes. Incluir al menos 4 cerradas con recepción conforme y distintas duraciones por etapa, una fuera de plazo, una devuelta por jefatura, una en proceso por recepción no conforme y esperas por distintos motivos, incluido repuesto, y al menos una del flujo con proveedor. Las fechas se calculan al generar los ejemplos. Los dos técnicos quedan disponibles y con distinta carga activa. Los ejemplos usan activos del Excel y omiten los que hayan salido del inventario. Los colonoscopios `ENDO-018` y `ENDO-020` quedan disponibles para las pruebas manuales del guion.

Si la rama `datos` no tiene OT, se muestran localmente; la jefatura conectada puede guardarlas una sola vez en el repositorio.

### 9.4 Historial de OT en el repositorio

Cada OT se guarda como archivos en la rama `datos`, separada de la rama `main` que publica la página:

```text
OT's Correctivas/
└── OT 0001/
    ├── OT 0001.pdf     # Ficha en PDF, se ve directamente en GitHub
    ├── OT 0001.json    # Los mismos datos, para la página
    └── adjuntos/       # Certificados de calibración, documentos del proveedor y firmas
OT's cerradas/
└── OT 0002/
config/
├── tecnicos.json       # Disponibilidad
└── movimientos.json    # Entradas de repuestos
```

**Ciclo del archivo**

| Momento | Qué ocurre en el repositorio |
|---|---|
| El servicio abre la OT | Se crea la carpeta en `OT's Correctivas` con el siguiente número |
| Asignación, decisión sobre el proveedor, inicio, espera, informe, informe del proveedor, devolución, liberación o no conforme | Se sobrescriben los mismos archivos con la nueva etapa y sus datos |
| Recepción conforme | La carpeta completa pasa a `OT's cerradas` |
| Anulación | La carpeta pasa a `OT's cerradas`, marcada como *Anulada* |

**Contenido de la ficha `OT 0001.pdf`**

| Bloque | Datos | Desde |
|---|---|---|
| Encabezado | Número de OT y **etapa actual** | Apertura |
| Solicitud | Servicio, solicitante, fecha y hora, falla, comentario | Apertura |
| Condición de uso | Decisión de la jefatura, indicaciones, justificación y fecha; antes de ella, *Pendiente de evaluación* | Apertura; se actualiza con la decisión |
| Equipo | ID de activo, nombre, marca, modelo, serie, criticidad y prioridad | Apertura |
| Garantía y contrato | En garantía (Sí / No); si es sí, proveedor y vencimiento; contrato asociado | Apertura |
| Antecedentes | OT correctivas anteriores del equipo (número, fecha, falla y resultado) o "Sin OT anteriores" | Apertura |
| Responsable | Técnico asignado y fecha | Asignación |
| Gestión con el proveedor | Decisiones de la jefatura, datos de contacto y motivo | Decisión sobre el proveedor |
| Informe del proveedor | Fecha de entrega y enlace al documento. Al cerrar la OT, la ficha incluye la foto JPG o PNG o una vista de la primera página del PDF. Si la vista previa no se puede generar, queda el enlace al original | Registro del informe del proveedor |
| Informe | Todos los campos de la sección 7.1 y enlaces a los adjuntos | Informe |
| Liberación y recepción | Firmas, responsables, fechas y resultado | Liberación y recepción |
| Trazabilidad | Historial completo y tiempos por etapa | Se completa en cada cambio |

**Reglas de guardado**
- La página genera el PDF en el navegador, con las firmas como imágenes, y lo guarda junto al `.json` en el mismo *commit*. El `.json` es el que lee la página; el PDF es solo la ficha para consulta y auditoría.
- La ficha PDF usa un formato A4 con encabezado y numeración por página. Separa la falla reportada, el informe técnico, las firmas y la trazabilidad. Presenta las mediciones de seguridad eléctrica, los repuestos y los tiempos en tablas, con enlaces a los certificados de calibración.
- Cada etapa genera un solo *commit*, con un mensaje como `OT 0001: Asignada a tecnico1`. El historial de *commits* conserva las versiones anteriores.
- El traslado a `OT's cerradas` se hace en el mismo *commit* de cierre.
- Si otro navegador guardó antes, se vuelven a leer los datos y se reintenta; no se sobrescriben cambios ajenos. Dos OT nunca comparten número.
- Una etapa se da por realizada solo cuando GitHub confirma el guardado. Si falla, se muestra el error y no se pierde lo escrito.
- El borrador del informe queda local hasta enviarlo.

#### Conectar GitHub (Fase 7)

1. Confirma que existe la rama `datos` en `javicorraless/CMMS-ica`.
2. En GitHub, ve a **Settings → Developer settings → Personal access tokens → Fine-grained tokens** y selecciona **Generate new token**. Dale un nombre, por ejemplo `CMMS-ica`, y elige una caducidad corta, como 30 días para la prueba.
3. En **Resource owner**, elige `javicorraless`. En **Repository access → Only select repositories**, selecciona solo `CMMS-ica`. En los permisos del repositorio, agrega **Contents** y elige **Read and write**. Deja **Metadata** en **Read-only**.
4. Genera y copia el token. Abre el CMMS local en `http://localhost:8000/` o usa el enlace publicado si estás en otro computador. Inicia sesión, despliega el panel **GitHub**, pega el token en **Clave de GitHub** y pulsa **Conectar con GitHub**. Confirma que el panel muestre **GitHub · Conectado**.

El token queda en la sesión de esa pestaña. Para cambiar de rol durante la prueba, cierra sesión dentro del CMMS y vuelve a entrar en la misma pestaña. Pulsa **Desconectar** para quitar la clave de esa sesión. La versión en línea y cada sesión en otro navegador o computador requieren su propia conexión para guardar cambios en GitHub. Con el repositorio público, se pueden consultar las OT de la rama `datos` sin token. Las OT creadas en modo local quedan en el navegador donde se crearon.

Pega el token únicamente en el panel **GitHub** del CMMS. Si se expone en un chat, captura, código o archivo, revócalo en GitHub y genera otro. El permiso **Contents: Read and write** alcanza el repositorio seleccionado. El CMMS escribe en la rama `datos`. Usa solo datos, certificados y firmas simulados en la rama pública del proyecto.

## 10. Estructura del repositorio

```text
/
├── index.html          # Inicio de sesión
├── servicio.html       # Vista servicio clínico
├── jefe.html           # Vista jefatura UIC
├── tecnico.html        # Vista técnico
├── data/                # (rama main)
│   └── inventario.xlsx # Equipos, contratos, repuestos y pruebas de verificación por familia
├── css/
│   └── styles.css
├── js/
│   ├── seed.js         # Usuarios y OT de demostración
│   ├── fallas.js       # Fallas frecuentes por familia
│   ├── store.js        # Excel, repositorio y almacenamiento local
│   ├── github.js       # Lectura y escritura con la API de GitHub
│   ├── ficha-pdf.js    # Generación de la ficha de OT para GitHub
│   ├── auth.js         # Sesión y control de rol
│   ├── workflow.js     # Estados, plazos, liberación, cierre y notificaciones
│   ├── informe.js      # Campos y validaciones del informe técnico
│   ├── seguridad.js    # Clasificación, límites y cálculo de seguridad eléctrica
│   ├── ui.js           # Componentes compartidos
│   ├── servicio.js
│   ├── jefe.js
│   └── tecnico.js
├── AGENTS.md           # Instrucciones para el asistente de código
└── README.md
```

## 11. Plan de desarrollo

- [x] **Fase 0 – Excel:** crear `data/inventario.xlsx` según la sección 9.1.
  *Listo cuando:* tiene las tres hojas, al menos 8 equipos, entre ellos un colonoscopio, y un repuesto compatible con él.
- [x] **Fase 1 – Base:** lectura del Excel, cuentas de prueba, inicio de sesión y control de rol. Las OT se crean manualmente y por ahora se guardan en el navegador.
  *Listo cuando:* cada usuario llega a su vista y se ven los equipos del Excel.
- [x] **Fase 2 – Apertura de OT:** vista del servicio, "Mis solicitudes", historial con fecha y hora, y notificaciones.
  *Listo cuando:* cada equipo muestra las fallas de su familia, se abre una OT en 3 clics, con hora de apertura, el equipo queda como "No usar" y no se puede duplicar.
- [x] **Fase 3 – Asignación:** tabla de OT, ficha del activo, prioridad, disponibilidad y carga de técnicos, y responsable.
  *Listo cuando:* en la pantalla principal de la jefatura solo aparecen equipos con OT activa. Para un equipo sin garantía vigente, jefatura puede asignar la OT, se actualiza la carga del técnico y la asignación queda en el historial. Para un equipo en garantía, se bloquea la asignación y se abre la ficha de Contrato y SLA con el aviso y el contacto.
- [x] **Fase 4 – Informe técnico:** inicio, esperas con motivo, reanudación, borrador, adjuntos locales y envío a aprobación. Implementada, pendiente de verificación funcional por el autor.
  *Listo cuando:* no se puede enviar sin los campos obligatorios ni con calibración vencida.
- [x] **Fase 5 – Validación y liberación:** resumen de verificaciones, devolución, firma de la jefatura y liberación. Finalizada por el autor.
  *Listo cuando:* jefatura confirma la declaración y firma, el sistema vuelve a validar el informe y la OT queda *Por recepcionar*.
- [x] **Fase 6 – Recepción conforme y cierre:** vista "Por recepcionar", conforme o no conforme, cierre y tiempos por etapa en el detalle. El autor verificó ambos recorridos y confirmó que la recepción conforme deja la OT **Cerrada**.
  *Listo cuando:* la OT solo se cierra con recepción conforme, un no conforme la devuelve y las seis etapas suman el tiempo total.
- [x] **Fase 7 – Historial en el repositorio:** conexión con clave, archivos por OT y traslado a `OT's cerradas`. Verificada con la API simulada. El autor confirmó el guardado del PDF en la rama real con la OT 0017 cerrada.
  *Listo cuando:* una OT creada en un navegador se ve en otro, su ficha cambia en cada etapa y al cerrarse cambia de carpeta.
- [x] **Fase 8 – Flujo con proveedor (garantía o contrato vigente):** decisiones de la jefatura, estado *Con proveedor*, informe del proveedor, etapa *Proveedor* y retorno al flujo interno. Verificada con pruebas automatizadas de los recorridos y de la persistencia simulada. El autor confirmó que la fase está completa.
  *Listo cuando:* una OT de un equipo con cobertura del proveedor no se puede asignar hasta registrar que el proveedor no cubre o no interviene; al entregarla queda *Con proveedor*; al registrar su informe pasa por aprobación, liberación y recepción conforme; y los tiempos muestran la etapa *Proveedor* y suman el total.
- [ ] **Fase 9 – Repuestos y contratos.**
  *Listo cuando:* cerrar una OT descuenta existencias y la jefatura ve la vigencia de cada contrato.
- [ ] **Fase 10 – Dashboard de tiempos e indicadores** (deseable, si el tiempo alcanza).
  *Listo cuando:* muestra la etapa con mayor demora, las causas de espera y el cumplimiento.
- [ ] **Fase 11 – Cierre del proyecto:** carga de OT de demostración, pruebas y publicación.
  *Listo cuando:* el guion de demostración funciona completo en la página publicada.

## 12. Guion de demostración

### Prueba del flujo con proveedor

1. Como `endoscopia`, busca por serie `SG-COL-944151-20` y reporta **Sin imagen** en el colonoscopio `ENDO-020` (Olympus CF-HQ190L). Según el Excel, su garantía vence el **28-05-2027**.
2. Como `jefe`, abre la OT y comprueba que **Asignar** esté deshabilitado, que aparezca el aviso amarillo, que **Contrato y SLA** esté abierto con el contacto y que estén **El proveedor se hace cargo** y **El proveedor no cubre**.
3. **Camino A:** elige **El proveedor se hace cargo**, comprueba el proveedor y el contacto cargados desde el inventario y confirma. Puedes agregar un comentario. La OT queda **Con proveedor**, sin técnico, y el servicio ve "No usar". Luego **Registrar informe del proveedor**, con el documento y la fecha y hora de entrega, y la OT pasa a **Por aprobar**. Selecciona **Operativo** al firmar y liberar, y como `endoscopia` registra la recepción conforme. En el detalle, comprueba la etapa **Proveedor** y que las siete etapas sumen el total.
4. **Camino B:** con otra OT de un equipo con garantía, como `ENDO-024` si está libre, elige **El proveedor no cubre**, revisa el proveedor que aparece automáticamente y completa el motivo y el comentario. **Asignar** queda habilitado y el flujo sigue como el interno. Al revisar la OT, el técnico ve el motivo.
5. **Camino C:** con otra OT, como la de `ENDO-025` si está libre, entrega el equipo al proveedor y registra **El proveedor no interviene** con motivo y documento. La OT vuelve a *Abierta*, se habilita **Asignar** y el historial conserva el paso por el proveedor.
6. Para probar los retornos del camino A, selecciona **Devolver al proveedor** antes de liberar, o registra **No conforme** después de liberar. En ambos casos la OT vuelve a **Con proveedor**. Registra el informe corregido y vuelve a firmar antes de cerrar.
7. Comprueba que una OT nueva de `ENDO-018`, con garantía y contrato vencidos, se puede asignar directamente. Si probaste con GitHub conectado, revisa el bloque **Gestión con el proveedor** del PDF y que el documento se abra desde su enlace.

### Flujo completo de una OT

1. Restablecer los datos locales y conectar el navegador con la clave.
2. Ingresar como `endoscopia` y reportar **Sin imagen** en el colonoscopio `ENDO-018` (PENTAX Medical EC38-i10F, serie `SG-COL-497887-18`), cuya garantía venció.
3. En otra pestaña, ingresar como `jefe`, revisar la ficha y el contrato, y asignar la OT a `tecnico1`.
4. Como `tecnico1`, iniciar la OT y completar el informe, usando un repuesto compatible y adjuntando un certificado de calibración simulado.
5. Como `endoscopia`, comprobar que el equipo aparece **"No usar: falta validación"**.
6. Como `jefe`, revisar la documentación, validar, firmar y **liberar** el equipo.
7. Como `endoscopia`, abrir **"Por recepcionar"**, registrar nombre y cargo, marcar **Conforme** y firmar. La OT se cierra y el equipo aparece **"Disponible para uso clínico"**.
8. Como `jefe`, mostrar los tiempos por etapa, el descuento de repuestos y, si está disponible, el dashboard.
9. Mostrar en GitHub la carpeta de la OT en `OT's cerradas` y consultarla desde otro navegador, sin clave.

### Prueba local de la Fase 5

1. Usa `ENDO-018` u otro equipo sin garantía vigente. En el mismo navegador, reporta la falla como `endoscopia`, asigna la OT a `tecnico1` como `jefe` y envía el informe como técnico responsable. Incluye una prueba con resultado medido y el veredicto. Adjunta un certificado de calibración vigente cuando la prueba o la seguridad eléctrica lo requieran.
2. Como `jefe`, abre **Informe técnico**, revisa **Verificaciones del sistema** y devuelve la OT con un motivo y un comentario. Como `tecnico1`, comprueba que puedes leerlos, corregir el borrador y reenviarlo conservando los adjuntos.
3. Como `jefe`, abre **Firmar y liberar**. Comprueba que la confirmación queda deshabilitada sin firma y sin la declaración marcada. Marca la casilla, firma y confirma.
4. Si el veredicto es operativo, como `endoscopia` comprueba que el aviso sea **Liberado para entrega: falta recepción conforme** y que la OT siga **Por recepcionar**.

### Prueba local de la Fase 6

1. Usa una OT liberada, como la OT 0015 si sigue **Por recepcionar**. Como `endoscopia`, comprueba que aparezca en **Por recepcionar** y abre **Registrar recepción**.
2. Ingresa nombre y cargo, selecciona **No conforme** y prueba primero sin motivo. Completa el motivo y confirma. La OT vuelve a **En proceso**. Como `jefe`, verifica el aviso de devolución con fecha, hora y motivo. Como técnico, confirma que puedes ver el motivo, corregir y reenviar el informe. Como jefatura, vuelve a firmar y liberar.
3. Como `endoscopia`, selecciona **Conforme**. Comprueba que se exige la firma y luego confirma con la firma dibujada. La OT queda **Cerrada** y desaparece de **Por recepcionar**. Si el veredicto es operativo, el equipo queda **Disponible para uso clínico**.
4. Como `jefe`, abre la OT desde **Historial**. Revisa las siete etapas, el total desde apertura hasta cierre y el registro de las dos liberaciones y recepciones. Usa **Imprimir o guardar PDF** para revisar ambas firmas y los tiempos.

### Prueba local de la Fase 7

1. En GitHub, confirma que existe la rama `datos` del repositorio `javicorraless/CMMS-ica`. Prepara una clave *fine-grained* con acceso a ese repositorio y permiso **Contents: Read and write**.
2. En el sitio local, ingresa como `endoscopia`. Abre el panel **GitHub**, pega la clave en **Conectar con GitHub** y crea una OT de prueba nueva sobre un equipo sin garantía vigente y sin otra OT activa en la rama.
3. En GitHub, abre la rama `datos` y revisa la carpeta `OT's Correctivas/<folio>`. Comprueba que el JSON y el PDF se agreguen en un solo commit.
4. En un segundo navegador o perfil, ingresa como `jefe` sin conectar una clave. Pulsa **Actualizar GitHub** y comprueba que el folio aparezca. Usa el primer navegador conectado para completar las etapas, cambiando de rol en la misma pestaña.
5. Envía un informe con un certificado de prueba, libera con firma y registra recepción conforme. Comprueba en GitHub que la OT, el JSON, el PDF y sus adjuntos estén en `OT's cerradas/<folio>` y que la carpeta haya salido de `OT's Correctivas` en el mismo commit de cierre. En el segundo navegador, actualiza y busca la OT en **Historial**.

### Prueba de contrato vencido

Usa la OT del colonoscopio `ENDO-018`, asociado al contrato `CT-2021-003` en el Excel.

- Como `jefe`, en **Contrato y SLA** deben aparecer el ID del contrato, el proveedor, el contacto y **Situación: Vencido · 30-05-2022**.
- Como técnico responsable, el detalle debe mostrar el proveedor y el contrato **Vencido** con sus fechas. La cobertura y las exclusiones se muestran cuando el contrato está vigente.
