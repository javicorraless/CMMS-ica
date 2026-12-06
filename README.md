# CMMS de Órdenes de Trabajo Correctivas

Sistema computarizado de gestión de mantenimiento (CMMS) para **órdenes de trabajo (OT) correctivas** de equipos médicos.
Proyecto académico del ramo **Ingeniería Clínica Aplicada**, aplicado al **Centro de Endoscopía del Hospital San Gabriel** (hospital simulado).

> ⚠️ **Prototipo académico.** Todos los datos son simulados. El inicio de sesión y la firma **no entregan seguridad ni validez legal**. No ingresar datos reales de pacientes, funcionarios ni instituciones. Las marcas y empresas del inventario se usan solo como referencia académica; contratos, series, precios y condiciones son simulados.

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

## 2. Alcance

El sistema sigue un modelo funcional mínimo articulado en torno al **identificador único de activo** (`id_activo`).

| Módulo | Contenido | Estado |
|---|---|---|
| Inventario | ID único, familia, marca y modelo, serie, servicio asignado, estado, criticidad, datos de compra | Incluido |
| Órdenes de trabajo | Solicitante y activo, falla, prioridad, responsable, apertura y cierre, tareas y repuestos, resultado, evidencia (mediciones, certificado de calibración y firmas) | Incluido |
| Repuestos | Identificación, compatibilidad, existencias, movimientos | Incluido |
| Contratos | Proveedor, cobertura, exclusiones, vencimientos, SLA | Incluido |
| Mantenimiento preventivo | Pauta, frecuencia, vencimiento, ejecución | **Fuera de alcance** |

También quedan fuera: otros servicios clínicos, compras, edición de las hojas de Excel desde la página, correos reales, seguridad, servidor propio y actualización instantánea entre dispositivos.

## 3. Tecnología

- HTML5, CSS y **JavaScript puro** (sin frameworks ni proceso de compilación).
- **Bootstrap 5** y Bootstrap Icons desde CDN.
- **SheetJS** desde CDN, para leer el Excel.
- Datos maestros en `data/inventario.xlsx`; usuarios y OT de demostración en `js/seed.js`.
- Historial de OT en el propio repositorio (rama `datos`), mediante la **API REST de GitHub** (sección 10.4).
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
| **Consulta y demostración** | Ninguno | Ver el historial del repositorio y probar la página; sus cambios quedan solo en ese navegador |

La pantalla indica siempre el modo activo. **"Restablecer datos de demostración"** borra solo los datos locales, nunca los archivos del repositorio.

## 4. Roles y usuarios de prueba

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
| Tareas, repuestos, resultado y certificado de calibración | Técnico | Informe de mantenimiento correctivo |
| Aprobación, firma y liberación | Jefatura | Revisa la documentación y firma |
| Recepción conforme y cierre | Servicio clínico | Confirma que recibe el equipo y firma |

## 5. Vistas y requisitos

### 5.1 Inicio de sesión
- Formulario de usuario y contraseña, con mensaje de error si no coinciden.
- Redirige según el rol. Cada vista revisa el rol y, si no corresponde, vuelve al inicio.
- Botón para cerrar sesión en todas las vistas.
- Botón **"Restablecer datos de demostración"** en la pantalla de inicio.

### 5.2 Qué datos ve cada vista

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
| Contrato | — | ✔ Completo | Proveedor, cobertura, exclusiones y vigencia |
| Datos de compra y costos | — | ✔ | — |

### 5.3 Servicio clínico: Centro de Endoscopía (máxima simplicidad)
Meta: **abrir una OT en 3 clics, sin necesidad de escribir** (salvo si la falla es "Otra").

1. Ver los equipos de su servicio, en tarjetas que muestran **solo nombre común, marca, modelo y N° de serie**, más el aviso de disponibilidad (sección 6). Incluye buscador.
2. Pulsar **"Reportar falla"** en el equipo.
3. Elegir con un botón una de las **fallas frecuentes de la familia de ese equipo** (ver más abajo).
4. Pulsar **Enviar**.

Además:
- Comentario opcional (obligatorio si la falla es "Otra").
- El servicio **no decide si el equipo puede seguir usándose**. Al enviar, ve **"No usar: pendiente de evaluación"**.
- Si el equipo ya tiene una OT activa, se muestra su estado y no se permite duplicarla.
- Pestaña **"Mis solicitudes"** con estado, fecha de apertura, plazo e historial resumido.
- Pestaña **"Por recepcionar"**, con contador, para dar la recepción conforme (sección 8.3).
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

### 5.4 Jefatura de la UIC
- **Panel:** OT por estado, OT activas de prioridad Alta, OT atrasadas, OT por aprobar, OT por recepcionar, equipos no disponibles, contratos por vencer y repuestos bajo el stock mínimo.
- **Dashboard de tiempos e indicadores** (sección 9.3).
- **OT:** tabla con filtros por estado, prioridad, familia, plazo y responsable.
- **Detalle de OT:** ficha del activo, historial, informe, contrato y línea de tiempo con la duración de cada etapa.
- **Definir la condición de uso** de un equipo con OT *Abierta* o *Asignada*: autorizar **uso con precaución** (con justificación e indicaciones para el servicio) o declararlo **fuera de servicio**.
- Asignar o reasignar responsable, viendo la disponibilidad y carga de cada técnico (sección 5.8).
- **Técnicos:** disponibilidad y carga de trabajo (sección 5.8).
- Cambiar la prioridad de una OT con justificación obligatoria; por ejemplo, un equipo de criticidad Baja que es el único de su tipo. El detalle muestra cuántas unidades con el mismo nombre hay en el servicio. La criticidad del inventario no cambia.
- Poner en espera, reanudar o anular una OT.
- **Aprobar, firmar y liberar** el equipo, o **devolver** la OT al técnico con un comentario (sección 8.2).
- La jefatura solo ve los equipos con una OT activa (cualquier estado excepto *Cerrada* y *Anulada*). No hay un listado del inventario completo. La ficha del activo (sección 5.6) se abre desde la OT. Las OT cerradas y anuladas se consultan en la pestaña **"Historial"**.
- **Contratos:** módulo de la sección 5.7.
- **Repuestos:** catálogo, existencias, movimientos y registro de entradas.
- Enviar notificaciones manuales al Centro de Endoscopía, asociadas a una OT.
- Al asignar una OT de un activo en garantía o con contrato vigente, mostrar el aviso **"Evaluar gestión con el proveedor"**.

La jefatura **no abre OT ni da la recepción conforme**.

### 5.5 Técnico
- Lista de **sus OT asignadas**, ordenadas por prioridad y plazo, con aviso en las atrasadas.
- Al abrir una OT: datos del activo según la sección 5.2, avisos de garantía y contrato, falla reportada e historial.
- Botones **Iniciar**, **Poner en espera** (con tipo de motivo y comentario) y **Reanudar**.
- Consultar proveedor, cobertura, exclusiones y vigencia del contrato como doble verificación, y confirmarlo en el informe.
- Informe (sección 8) con **guardar borrador** y **enviar a aprobación**.
- Después de enviarlo, el informe no se puede editar, salvo devolución.

### 5.6 Ficha del activo (jefatura)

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

### 5.7 Contratos (jefatura)
- Lista con proveedor, contacto, cobertura, exclusiones, inicio, vencimiento, SLA y activos cubiertos.
- Situación: **Vigente**, **Por vencer** (90 días o menos) o **Vencido**. Antes del inicio: **No iniciado**.
- El detalle de la OT muestra el contrato del activo y los plazos que compromete su SLA desde la apertura. Son informativos y no reemplazan los plazos internos.

### 5.8 Técnicos: disponibilidad y carga de trabajo (jefatura)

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

## 6. Flujo de una OT

```mermaid
stateDiagram-v2
    state "En proceso" as EnProceso
    state "En espera" as EnEspera
    state "Por aprobar" as PorAprobar
    state "Por recepcionar" as PorRecepcionar
    [*] --> Abierta: Servicio solicita
    Abierta --> Asignada: Jefatura asigna responsable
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
- El tiempo corre desde la apertura hasta la recepción conforme, incluidas las esperas, la aprobación y la recepción.
- Cada cambio de estado se registra en el historial (fecha, usuario, estado anterior, estado nuevo y comentario).
- Cada cambio de estado genera una notificación al servicio solicitante. Asignar notifica además al técnico; abrir una OT, enviarla a aprobación y responder la recepción notifican a la jefatura. Una recepción no conforme notifica además al técnico.
- Anular, poner en espera, devolver y declarar no conforme exigen un comentario.
- Poner en espera exige además un tipo de motivo: *Repuesto · Proveedor o servicio externo · Equipo no entregado por el servicio · Otro*.

### Estado y liberación del equipo

| Momento | Estado del equipo | Aviso en el servicio |
|---|---|---|
| OT *Abierta* o *Asignada*, sin decisión de la jefatura | Pendiente de evaluación | No usar: pendiente de evaluación |
| OT *Abierta* o *Asignada*, jefatura autoriza uso con precaución | Operativo con falla | Usar con precaución, con sus indicaciones |
| OT *Abierta* o *Asignada*, jefatura declara fuera de servicio | Fuera de servicio | No usar |
| OT *En proceso* o *En espera* | En intervención | No usar |
| OT *Por aprobar* | Pendiente de liberación | No usar: falta validación |
| OT *Por recepcionar*, veredicto operativo (con o sin observaciones) | Liberado, pendiente de recepción | Liberado para entrega: falta recepción conforme |
| OT *Por recepcionar*, veredicto fuera de servicio o baja | El del veredicto | No usar: falta recepción |
| OT *Cerrada*, veredicto operativo (con o sin observaciones) | El del veredicto | Disponible para uso clínico |
| OT *Cerrada*, veredicto fuera de servicio o baja | El del veredicto | No usar |
| OT *Anulada* | El que tenía antes de la OT | El que corresponda a ese estado |

- **Condición de uso (jefatura):** por defecto el equipo reportado no se usa. Cada decisión queda en el historial con responsable, fecha y justificación, y se notifica al servicio. Al iniciar la intervención, la autorización termina.
- **Liberación (jefatura):** autoriza llevar el equipo a la unidad. Nada se libera sin su validación y firma.
- **Recepción conforme (servicio):** confirma la entrega, cierra la OT y deja disponible el equipo operativo.

## 7. Prioridad y plazos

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

## 8. Informe, liberación y cierre

### 8.1 Informe de mantenimiento correctivo (técnico)

| Sección | Campos | Obligatorio |
|---|---|:---:|
| Diagnóstico | Falla verificada (Sí / No), descripción | ✔ |
| Causa de la falla | Desgaste, error de uso, falla electrónica, falla mecánica, accesorio, software, alimentación eléctrica, no se detectó falla, otra | ✔ |
| Tareas realizadas | Qué se hizo para reparar; ejecutado por personal interno o proveedor | ✔ |
| Repuestos | Selección desde el catálogo compatible y cantidad; costo calculado | Si se usaron |
| Verificación funcional | Pruebas realizadas y resultado (Aprobada / Rechazada) | ✔ |
| Mediciones | Parámetro, unidad, referencia, mínimo, máximo, medido; Cumple / No cumple calculado | Al menos una |
| Seguridad eléctrica | Aprobada / Rechazada / No aplica | ✔ |
| Equipo de verificación | Nombre, marca, modelo, serie, N° de certificado, fecha de calibración y vencimiento | Al menos uno |
| Certificado de calibración | Archivo adjunto por cada equipo de verificación | ✔ |
| Tiempos | Inicio y término de la intervención, horas-hombre (las esperas las calcula el sistema) | ✔ |
| Costos | Mano de obra, repuestos, servicio externo, total | Si se usaron repuestos |
| Cobertura | Confirmación de que se revisaron garantía y contrato (proveedor, cobertura, exclusiones y vigencia) | ✔ |
| Resultado | Reparado / Reparado con observaciones / No reparado | ✔ |
| Veredicto final | Operativo / Operativo con observaciones / Fuera de servicio / Propuesto para baja | ✔ |
| Observaciones | Observaciones y recomendaciones | — |

Validaciones antes de enviar:
- La calibración de cada equipo de verificación debe estar vigente en la fecha de la intervención.
- Un veredicto *Operativo* u *Operativo con observaciones* exige verificación funcional aprobada, seguridad eléctrica no rechazada y, si hay mediciones que no cumplen, una observación.
- El inicio no puede ser anterior a la apertura, ni el término anterior al inicio o posterior a la fecha actual.
- Adjuntos en JPG, PNG o PDF, de hasta 2 MB cada uno.
- No se pueden usar más repuestos que las existencias; si faltan, la OT se deja en espera.

### 8.2 Aprobación, firma y liberación (jefatura)

1. La jefatura ve el informe, los adjuntos y una **lista de verificación documental** con lo completo y lo pendiente.
2. Si algo falta o está mal, **devuelve** la OT con un comentario.
3. Si está todo, confirma la declaración *"Revisé el informe y su documentación, y valido el veredicto sobre el uso clínico del equipo"*. Si no comparte el veredicto, devuelve la OT.
4. **Firma** dibujando en pantalla (mouse o dedo).
5. La OT pasa a **Por recepcionar**, queda registrada la fecha y hora de liberación y se notifica al servicio.

Sin firma y documentación completa no se puede liberar.

### 8.3 Recepción conforme y cierre (servicio clínico)

1. En **"Por recepcionar"** ve el equipo (nombre, marca, modelo y serie), la falla reportada, el resultado, el veredicto, las observaciones y quién lo liberó y cuándo. No ve costos.
2. Registra **nombre y cargo** de quien recibe.
3. **Conforme:** firma en pantalla y la OT queda **Cerrada**.
4. **No conforme:** escribe el motivo y la OT vuelve a **En proceso**. La liberación queda sin efecto; tras la corrección se requiere un nuevo envío a aprobación y una nueva firma de la jefatura.

- Si el veredicto es *Fuera de servicio* o *Propuesto para baja*, la recepción deja constancia de la entrega e información al servicio, y el equipo sigue como **No usar**.
- Solo el servicio solicitante da la recepción. Si demora, la jefatura puede enviarle un recordatorio.
- Las liberaciones y recepciones anteriores se conservan para auditoría.
- Una OT cerrada no se edita. Puede imprimirse o guardarse como PDF con su historial, tiempos por etapa y ambas firmas.

## 9. Tiempos, indicadores y dashboard

### 9.1 Tiempos por etapa

El sistema los calcula con las fechas del historial; nadie los digita.

| Etapa | Cálculo | Gestión asociada |
|---|---|---|
| Asignación | Tiempo en *Abierta* | Jefatura |
| Inicio | Tiempo en *Asignada* | Técnico |
| Trabajo | Suma de los periodos en *En proceso* | Técnico |
| Espera | Suma de los periodos en *En espera*, por tipo de motivo | Repuestos, proveedor, servicio u otro |
| Aprobación | Suma de los periodos en *Por aprobar* | Jefatura |
| Recepción | Suma de los periodos en *Por recepcionar* | Servicio clínico |
| **Total** | Recepción conforme − apertura | Suma de las seis etapas |

Hitos para auditoría, cada uno con fecha, hora y responsable: **apertura** (servicio), **liberación** (firma de la jefatura) y **cierre** (recepción conforme).

- En una OT activa, la etapa actual se cuenta hasta el momento de la consulta.
- Las devoluciones y recepciones no conformes suman tiempo a las etapas a las que la OT regresa y se cuentan aparte.
- Las anotaciones que no cambian el estado (reasignación o cambio de prioridad) no cortan una etapa.
- Se muestran en días, horas y minutos.

### 9.2 Indicadores

La **liberación vigente** es la firma de una OT *Por recepcionar* o *Cerrada*.

| Indicador | Cálculo |
|---|---|
| Tiempo de respuesta | Primer paso a *En proceso* − apertura |
| Tiempo de reparación | Etapa de trabajo |
| MTTR | Promedio del tiempo de reparación de las OT cerradas |
| Tiempo hasta la liberación | Liberación vigente − apertura |
| Tiempo de recepción | Etapa de recepción |
| Tiempo total de la OT | Recepción conforme − apertura |
| Tiempo sin disponibilidad | En OT cerradas con equipo operativo: tiempo entre apertura y recepción conforme, descontando los periodos con uso con precaución autorizado |
| Backlog | Número de OT activas |
| Devoluciones | Número de veces que una OT vuelve de *Por aprobar* a *En proceso* |
| Recepciones no conformes | Número de veces que una OT vuelve de *Por recepcionar* a *En proceso* |
| Cumplimiento de respuesta (%) | OT iniciadas a tiempo / (OT iniciadas + OT sin iniciar con plazo vencido) × 100 |
| Cumplimiento de liberación (%) | OT con liberación vigente a tiempo / (OT con liberación vigente + OT activas sin liberar con plazo vencido) × 100 |
| Cumplimiento de cierre (%) | OT cerradas a tiempo / (OT cerradas + OT activas con plazo vencido) × 100 |

Los cumplimientos se muestran en total y por prioridad, sin contar las OT anuladas. Si no hay casos, se muestra "Sin datos".

### 9.3 Dashboard de la jefatura (deseable, si el tiempo alcanza)

1. **Resumen:** backlog, OT atrasadas, tiempo total promedio, MTTR y cumplimiento de liberación y de cierre.
2. **¿Dónde se demoran las OT?** Promedio de las seis etapas en OT cerradas, en barras, destacando la mayor.
3. **Causas de espera:** horas acumuladas por tipo de motivo.
4. **OT activas:** etapa actual, tiempo en ella, tiempo total y plazo, ordenadas por urgencia.
5. **Cumplimiento por prioridad.**

Filtros por prioridad y familia. Las barras se construyen con componentes de Bootstrap.

## 10. Datos

### 10.1 Excel (`data/inventario.xlsx`)

Lo prepara el autor del proyecto, con tres hojas. Los encabezados van en la fila 1, escritos exactamente así. Las fechas pueden ingresarse como fecha de Excel o texto `dd-mm-aaaa`; los montos, en pesos chilenos y solo con números.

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

### 10.2 Modelo de datos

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
                 historial: [], informe: null, liberaciones: [],
                 recepciones: [], fechaCierre: null }
liberacion   = { usuarioId, nombre, fecha, imagen, declaracion }
recepcion    = { usuarioId, nombreReceptor, cargo, fecha, conforme,
                 comentario, imagen }
adjunto      = { id, otId, nombreArchivo, archivo }
              // solo certificados de calibración
historial    = { fecha, usuarioId, estadoAnterior, estadoNuevo,
                 motivoEspera, comentario }
notificacion = { id, destinatarioId, otId, mensaje, fecha, leida }
```

- Folio: `OT 0001`, `OT 0002`, correlativo creciente que no se reutiliza.
- Las notificaciones se generan desde el historial de cada OT; solo la marca de leída es local.
- Fechas guardadas en formato ISO 8601 y mostradas como `dd-mm-aaaa hh:mm`.

### 10.3 Datos de demostración

4 usuarios y al menos 10 OT que cubran todos los estados, con historial, informes y adjuntos simulados coherentes. Incluir al menos 4 cerradas con distintas duraciones por etapa, una fuera de plazo, una devuelta, una con recepción no conforme y esperas por distintos motivos. Sus fechas se calculan respecto del momento en que se generan. Los dos técnicos quedan disponibles y con distinta carga activa. Usan activos que existan en el Excel; si uno ya no está, su OT se omite. El colonoscopio `ENDO-020` debe quedar sin OT activa, para el guion de demostración.

Si la rama `datos` no tiene OT, se muestran localmente; la jefatura conectada puede guardarlas una sola vez en el repositorio.

### 10.4 Historial de OT en el repositorio

Cada OT se guarda como archivos en la rama `datos`, separada de la rama `main` que publica la página:

```text
OT's Correctivas/
└── OT 0001/
    ├── OT 0001.md      # Ficha legible, se ve directamente en GitHub
    ├── OT 0001.json    # Los mismos datos, para la página
    └── adjuntos/       # Certificados de calibración y firmas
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
| Asignación, inicio, espera, informe, devolución, liberación o no conforme | Se sobrescriben los mismos archivos con la nueva etapa y sus datos |
| Recepción conforme | La carpeta completa pasa a `OT's cerradas` |
| Anulación | La carpeta pasa a `OT's cerradas`, marcada como *Anulada* |

**Contenido de la ficha `OT 0001.md`**

| Bloque | Datos | Desde |
|---|---|---|
| Encabezado | Número de OT y **etapa actual** | Apertura |
| Solicitud | Servicio, solicitante, fecha y hora, falla, comentario | Apertura |
| Condición de uso | Decisión de la jefatura, indicaciones, justificación y fecha; antes de ella, *Pendiente de evaluación* | Apertura; se actualiza con la decisión |
| Equipo | ID de activo, nombre, marca, modelo, serie, criticidad y prioridad | Apertura |
| Garantía y contrato | En garantía (Sí / No); si es sí, proveedor y vencimiento; contrato asociado | Apertura |
| Antecedentes | OT correctivas anteriores del equipo (número, fecha, falla y resultado) o "Sin OT anteriores" | Apertura |
| Responsable | Técnico asignado y fecha | Asignación |
| Informe | Todos los campos de la sección 8.1 y enlaces a los adjuntos | Informe |
| Liberación y recepción | Firmas, responsables, fechas y resultado | Liberación y recepción |
| Trazabilidad | Historial completo y tiempos por etapa | Se completa en cada cambio |

**Reglas de guardado**
- Cada etapa genera un solo *commit*, con un mensaje como `OT 0001: Asignada a tecnico1`. El historial de *commits* conserva las versiones anteriores.
- El traslado a `OT's cerradas` se hace en el mismo *commit* de cierre.
- Si otro navegador guardó antes, se vuelven a leer los datos y se reintenta; no se sobrescriben cambios ajenos. Dos OT nunca comparten número.
- Una etapa se da por realizada solo cuando GitHub confirma el guardado. Si falla, se muestra el error y no se pierde lo escrito.
- El borrador del informe queda local hasta enviarlo.

**Clave de acceso**
- Token personal de GitHub de tipo *fine-grained*, limitado a este repositorio, con permiso **Contents: Read and write** y vencimiento corto.
- Se ingresa en la página y queda solo en ese navegador, con un botón **"Desconectar"**.
- **Nunca se escribe en el código ni en un archivo del repositorio.** GitHub revoca los tokens que se publican.
- Quien tenga la clave puede modificar todo el repositorio: compartirla solo en privado y eliminarla después de la evaluación.

## 11. Estructura del repositorio

```text
/
├── index.html          # Inicio de sesión
├── servicio.html       # Vista servicio clínico
├── jefe.html           # Vista jefatura UIC
├── tecnico.html        # Vista técnico
├── data/                # (rama main)
│   └── inventario.xlsx # Equipos, contratos y repuestos
├── css/
│   └── styles.css
├── js/
│   ├── seed.js         # Usuarios y OT de demostración
│   ├── fallas.js       # Fallas frecuentes por familia
│   ├── store.js        # Excel, repositorio y almacenamiento local
│   ├── github.js       # Lectura y escritura con la API de GitHub
│   ├── auth.js         # Sesión y control de rol
│   ├── workflow.js     # Estados, plazos, liberación, cierre y notificaciones
│   ├── ui.js           # Componentes compartidos
│   ├── servicio.js
│   ├── jefe.js
│   └── tecnico.js
├── AGENTS.md           # Instrucciones para el asistente de código
└── README.md
```

## 12. Plan de desarrollo

- [x] **Fase 0 – Excel:** crear `data/inventario.xlsx` según la sección 10.1.
  *Listo cuando:* tiene las tres hojas, al menos 8 equipos, entre ellos un colonoscopio, y un repuesto compatible con él.
- [x] **Fase 1 – Base:** lectura del Excel, datos de demostración, inicio de sesión y control de rol.
  *Listo cuando:* cada usuario llega a su vista y se ven los equipos del Excel.
- [x] **Fase 2 – Apertura de OT:** vista del servicio, "Mis solicitudes", historial con fecha y hora, y notificaciones.
  *Listo cuando:* cada equipo muestra las fallas de su familia, se abre una OT en 3 clics, con hora de apertura, el equipo queda como "No usar" y no se puede duplicar.
- [x] **Fase 3 – Asignación:** tabla de OT, ficha del activo, prioridad, disponibilidad y carga de técnicos, y responsable.
  *Listo cuando:* en la pantalla principal de la jefatura solo aparecen equipos con OT activa. La jefatura ve la carga de cada técnico, asigna una OT, la carga se actualiza y la asignación queda en el historial.
- [ ] **Fase 4 – Informe técnico:** esperas con motivo, informe completo, adjuntos y envío a aprobación.
  *Listo cuando:* no se puede enviar sin los campos obligatorios ni con calibración vencida.
- [ ] **Fase 5 – Validación y liberación:** lista de verificación, devolución, firma de la jefatura y liberación.
  *Listo cuando:* el equipo solo se libera con documentación completa y firma, y la OT queda *Por recepcionar*.
- [ ] **Fase 6 – Recepción conforme y cierre:** vista "Por recepcionar", conforme o no conforme, cierre y tiempos por etapa en el detalle.
  *Listo cuando:* la OT solo se cierra con recepción conforme, un no conforme la devuelve y las seis etapas suman el tiempo total.
- [ ] **Fase 7 – Historial en el repositorio:** conexión con clave, archivos por OT y traslado a `OT's cerradas`.
  *Listo cuando:* una OT creada en un navegador se ve en otro, su ficha cambia en cada etapa y al cerrarse cambia de carpeta.
- [ ] **Fase 8 – Repuestos y contratos.**
  *Listo cuando:* cerrar una OT descuenta existencias y la jefatura ve la vigencia de cada contrato.
- [ ] **Fase 9 – Dashboard de tiempos e indicadores** (deseable, si el tiempo alcanza).
  *Listo cuando:* muestra la etapa con mayor demora, las causas de espera y el cumplimiento.
- [ ] **Fase 10 – Cierre del proyecto:** diseño adaptable a celular, pruebas y publicación.
  *Listo cuando:* el guion de demostración funciona completo en la página publicada.

## 13. Guion de demostración

1. Restablecer los datos locales y conectar el navegador con la clave.
2. Ingresar como `endoscopia` y reportar *"Sin imagen"* en el colonoscopio `ENDO-020` (Olympus CF-HQ190L).
3. En otra pestaña, ingresar como `jefe`, revisar la ficha y el contrato, y asignar la OT a `tecnico1`.
4. Como `tecnico1`, iniciar la OT y completar el informe, usando un repuesto compatible y adjuntando un certificado de calibración simulado.
5. Como `endoscopia`, comprobar que el equipo aparece **"No usar: falta validación"**.
6. Como `jefe`, revisar la documentación, validar, firmar y **liberar** el equipo.
7. Como `endoscopia`, abrir **"Por recepcionar"**, registrar nombre y cargo, marcar **Conforme** y firmar. La OT se cierra y el equipo aparece **"Disponible para uso clínico"**.
8. Como `jefe`, mostrar los tiempos por etapa, el descuento de repuestos y, si está disponible, el dashboard.
9. Mostrar en GitHub la carpeta de la OT en `OT's cerradas` y consultarla desde otro navegador, sin clave.

## 14. Ejecución y publicación

**Repositorio:** ya está creado y Codex trabaja conectado a él. **Todos los *commit* y *push* los realiza el autor.**

1. Codex implementa una fase y explica cómo probarla.
2. El autor la prueba en su computador y revisa los cambios.
3. El autor hace *commit* y *push*, y comprueba la página publicada.

Los *commits* que genera la propia página al guardar una OT en la rama `datos` (sección 10.4) son parte de su funcionamiento y no los ejecuta Codex.

**Local:** en la carpeta del repositorio, ejecutar `python -m http.server` y abrir `http://localhost:8000`. Abrir `index.html` con doble clic no permite leer el Excel. Requiere internet para cargar las librerías.

**GitHub Pages:**
1. Comprobar que el repositorio es **público** y que `index.html` está en la raíz de la rama `main`.
2. Ir a *Settings → Pages*.
3. En *Build and deployment*, elegir *Deploy from a branch*, rama `main`, carpeta `/ (root)`.
4. Guardar, esperar la publicación y copiar la URL al inicio de este README.

**Historial de OT:**
1. Crear en el repositorio la rama `datos`.
2. En GitHub, ir a *Settings → Developer settings → Personal access tokens → Fine-grained tokens* y crear la clave descrita en la sección 10.4.
3. En la página, elegir **"Conectar con GitHub"** y pegar la clave.

## 15. Limitaciones y mejoras futuras

- Sin seguridad real: usuarios y contraseñas son visibles en el código.
- La separación de datos por vista es solo visual: el Excel publicado puede descargarse completo.
- La firma es una representación gráfica, sin validez legal.
- Guardar requiere clave e internet; sin clave, los cambios no llegan al repositorio.
- Los cambios de otros navegadores aparecen al actualizar, no al instante.
- GitHub limita las consultas sin clave a 60 por hora por dirección IP.
- Los archivos de las OT son públicos: usar nombres ficticios y **no dibujar firmas reales**.
- Futuro: mantenimiento preventivo, otros servicios clínicos y exportación de datos.

---

**Autor:** `<nombre>` · **Asignatura:** Ingeniería Clínica Aplicada · **Año:** 2026
