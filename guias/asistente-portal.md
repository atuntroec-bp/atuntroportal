# Guías del Asistente del Portal ATUNTRO

Versión: 17 dic 2026

## Cómo funcionan estas guías

Cada guía es lo único que el asistente sabe del portal. A cada persona solo le llegan las guías de los módulos que su rol puede abrir; todo lo demás recibe la respuesta fija del final. Los pasos salen del código del portal publicado (14 dic 2026).

Cada guía lleva una línea **Roles** que decide quién la recibe. Al cambiar un módulo hay que actualizar su guía.

| Módulo | Operaciones | Jefe de Operaciones | Administración | Contabilidad | Master |
| --- | --- | --- | --- | --- | --- |
| Gestión de Equipo (Tareas, Agenda, Reuniones) | Sí | Sí | Sí | Sí | Sí |
| Checklist Operativo | Sí | Sí | No | No | Sí |
| Checklist Administrativo | No | No | Sí | No | Sí |
| Cuadro de Salida | Registra | Registra | Aprueba | Solo ve | Todo |
| Mantenimientos | Sí | Sí | Sí | No | Sí |
| Control de Equipos | Sí | Sí | Sí | Sí | Sí |
| Control Documental | Sí | Sí | Sí | Sí | Sí |
| Control de Boyas | Edita | Edita | Edita | Solo ve | Edita |
| Plano de Red | Sí | Sí | Sí | No | Sí |
| Proyectos e Inversiones | Solo ve | Edita | Edita | Solo ve | Edita |
| Simulador, Dashboard Contable, Conciliación | No | No | Sí | No | Sí |
| Centro de mando, Panel de Indicadores, Accesos, Usuarios | No | No | No | No | Sí |

Los módulos solo de Master no llevan guía: el asistente nunca los explica.

## Guías generales (todos los roles)

**Entrar al portal** — Roles: todos

1. Abre el portal o la app Atuntro.
2. Escribe tu correo y tu contraseña y pulsa **Entrar**.
3. Si no la recuerdas, pulsa **¿Olvidaste tu contraseña?**: llega un enlace a tu correo para crear una nueva.

**Cambiar la contraseña** — Roles: todos

1. Arriba a la derecha pulsa el candado 🔐 (Cambiar contraseña).
2. Revisa tu correo y sigue el enlace que llega.

**Instalar la app en el teléfono** — Roles: todos

- Android: abre el portal en Chrome → menú (⋮) → **Instalar app**.
- iPhone: abre el portal en Safari → Compartir → **Añadir a pantalla de inicio**, y entra siempre desde ese ícono.

**Activar las notificaciones** — Roles: todos

1. Cuando el portal pregunte, pulsa **Activar** y acepta el permiso del teléfono.
2. En iPhone primero instala la app (paso anterior); las notificaciones solo funcionan desde el ícono.
3. Si las bloqueaste, actívalas desde los ajustes del teléfono o del navegador.
4. Avisan de tareas asignadas o vencidas, reuniones, eventos y checklists vencidos.

**Ver mis pendientes** — Roles: todos

- La pantalla principal muestra **Tareas pendientes de tu área**, **Tus reuniones** y **Próximos eventos**. Pulsa **↻ Actualizar** si no ves algo reciente.

**Salir** — Roles: todos

- Pulsa **Salir ↩** arriba a la derecha. Hazlo siempre en computadoras compartidas.

## Gestión de Equipo

Tiene cuatro pestañas: **Tareas**, **Agenda**, **Reuniones** y **Roles** (esta última solo la ve Master). Cada rol ve las tareas de su departamento: Operaciones y Jefe de Operaciones ven Operativo, Contabilidad ve Contabilidad, Administración y Master ven todo.

**Crear una tarea** — Roles: todos

1. Entra a **Gestión de Equipo → Tareas** y pulsa **+ Nueva tarea**.
2. Escribe la descripción, elige departamento y responsable.
3. Pon la fecha de vencimiento si la tiene: con ella llegan el recordatorio y el aviso de tarea vencida.
4. Pulsa **Guardar**.

**Cambiar el estado de una tarea** — Roles: todos

- Pulsa el estado de la tarea (Pendiente → En progreso → Completo). El portal guarda quién la movió y cuándo, y eso cuenta para los indicadores.

**Editar una tarea** — Roles: todos

- Pulsa el lápiz ✎ de la tarea, cambia lo que necesites y pulsa **Guardar**.

**Buscar tareas** — Roles: todos

- Usa los filtros de estado, departamento y responsable sobre la lista; **✕ Limpiar** los quita.

**Eliminar tareas o borrar las completadas** — Roles: Administración, Master

1. Pulsa **⚙ Admin** para abrir el panel de administración.
2. Usa el ícono 🗑 de la tarea o **🗑 Borrar completadas**.

**Cargar las tareas de rutina de un viaje** — Roles: Administración, Master

1. Pulsa **🚢 Rutinas**.
2. Pulsa **Cargar** en la rutina, revisa buque, fecha de zarpe y viaje, y pulsa **Cargar tareas**.
3. Los días de cada tarea se cuentan desde el zarpe: -3 es tres días antes, 0 el día del zarpe.
4. El número de viaje lo define el Master; no se puede cambiar aquí.

**Crear o editar una rutina** — Roles: Administración, Master

- En **🚢 Rutinas** pulsa **+ Nueva rutina**, ponle nombre y buque, agrega las tareas con su área y días respecto al zarpe, y pulsa **Guardar rutina**.

**Agregar un evento a la Agenda** — Roles: todos

1. En **Agenda** pulsa **+ Nuevo evento**.
2. Escribe la descripción, elige el tipo (operación u otro), la fecha y el barco o área.
3. La Agenda también muestra sola los zarpes, arribos y vencimientos de documentos.
4. Solo quien creó el evento (o Master) puede eliminarlo.

**Convocar una reunión** — Roles: todos

1. En **Reuniones** pulsa **+ Convocar reunión**.
2. Escribe tema, fecha, hora y lugar, y marca quiénes van.
3. Pulsa **Convocar**. Solo los convocados ven la reunión y les llega el aviso.
4. Solo quien convocó (o Master) puede pulsar **Cancelar reunión**.

## Checklists

El Checklist Operativo controla las cuatro fases del barco en puerto (pre-llegada, llegada, pre-descarga y pre-zarpe); el Administrativo, la documentación, proveedores y trámites. Cada punto se marca solo por su responsable.

**Marcar un punto del Checklist Operativo** — Roles: Operaciones, Jefe de Operaciones, Master

1. Abre **Checklist Operativo** y elige el barco.
2. Entra al área y pulsa la casilla del punto que te toca.
3. Solo el responsable asignado, el Jefe de Operaciones o Master pueden marcar o desmarcar un punto. Si te sale "Solo … o el administrador pueden marcar este punto", el punto es de otra persona.
4. Si el punto no tiene responsable, pídele al Jefe de Operaciones que lo asigne.
5. Cada marca guarda quién y cuándo; un punto desmarcado queda como "reversado" en el historial.

**Marcar una sección completa** — Roles: Operaciones, Jefe de Operaciones, Master

- Usa **Marcar todos los sub-items de esta sección**: solo marca los puntos que son tuyos.

**Escribir notas del área** — Roles: Operaciones, Jefe de Operaciones, Master

- Escribe en **Notas de esta área**, debajo de los puntos. Se guarda solo.

**Asignar responsables y fechas límite** — Roles: Jefe de Operaciones, Master

1. Pulsa **⚙ Personas** para ver la lista de personas.
2. En cada punto elige el responsable y los días de la fecha límite.
3. **⬇ Copiar responsables de María Fátima** pasa las asignaciones a María de Gracia, solo en los puntos que aún no tienen responsable.

**Número de viaje y fechas** — Roles: Operaciones, Jefe de Operaciones, Master

- El número de viaje y las fechas de arribo, descarga y zarpe los define el Master con **🚢 Viaje nuevo** en la pantalla principal. Nadie más puede cambiarlos.

**Reiniciar para un viaje nuevo** — Roles: Jefe de Operaciones, Master

- No se reinicia a mano: **🚢 Viaje nuevo** guarda una copia del viaje en **Viajes anteriores** y deja el checklist en blanco. Se conservan los responsables y los pasos agregados.

**Ver viajes anteriores** — Roles: Jefe de Operaciones, Master

1. Pulsa **🗂 Viajes anteriores** y elige el viaje (solo lectura).
2. Pulsa **← Volver al viaje actual** para regresar.
3. Solo Master puede eliminar un viaje guardado.

**Descargar el reporte de cumplimiento** — Roles: Operaciones, Jefe de Operaciones, Master

1. Pulsa el botón del PDF ("Descargar reporte de cumplimiento en PDF").
2. Si no se abre, permite las ventanas emergentes del navegador y vuelve a pulsar.
3. En la ventana que se abre, usa **Guardar como PDF**.

**Marcar un paso del Checklist Administrativo** — Roles: Administración, Master

1. Abre **Checklist Administrativo** y elige el barco.
2. Marca el paso que tienes asignado; los vencidos aparecen en rojo.
3. Un paso sin responsable solo lo puede marcar Administración o Master.
4. Notas, fechas límite y pasos nuevos los edita Administración o Master.

## Cuadro de Salida

Es el presupuesto de cada salida por barco y viaje, con pestañas **Resumen**, **Trabajos**, **Repuestos**, **Materiales y servicios**, **Aprobación** y **Proveedores**. Operaciones registra, Administración aprueba, Contabilidad solo consulta.

**Crear el cuadro del viaje** — Roles: Operaciones, Jefe de Operaciones, Administración, Master

1. Abre **Cuadro de Salida**, elige el barco y pulsa **+ Crear cuadro de salida**.
2. Solo se puede crear el cuadro del viaje actual, que define el Master. Si sale "El Master todavía no define el viaje actual", hay que esperar a que lo cree.

**Agregar líneas** — Roles: Operaciones, Jefe de Operaciones, Master

1. En Trabajos, Repuestos o Materiales pulsa **+ Agregar líneas** (o **+ Agregar en …** dentro de un área).
2. Elige si todas van a la misma área y al mismo proveedor, o cada línea por separado.
3. Escribe el detalle y el subtotal; usa **+ Fila** o **+ 5 filas** para más.
4. Pulsa **Guardar líneas**. Al elegir el proveedor se aplican sus retenciones solas.

**Escribir o cambiar el subtotal** — Roles: Operaciones, Jefe de Operaciones, Master

- Escribe el valor directo en la columna Subtotal y pulsa Enter. Funciona también en el teléfono.
- Solo se puede cambiar mientras la línea está en "Registrado". Si ya fue aprobada, pide a Administración que la revierta.

**Cargar los rubros habituales** — Roles: Operaciones, Jefe de Operaciones, Master

- En **Materiales y servicios** pulsa **Cargar rubros habituales** y luego llena el valor de cada uno.

**Marcar "No aplica"** — Roles: Operaciones, Jefe de Operaciones, Master

- En un rubro de Materiales que no se usa este viaje, pulsa **No aplica**; **↺ Aplica** lo devuelve.
- En Trabajos, pulsa **No aplica** en el título del área (por ejemplo Soldadura) cuando esa área no tiene trabajos. No se puede si el área ya tiene líneas.

**Crear un proveedor que no está** — Roles: Operaciones, Jefe de Operaciones, Administración, Master

1. Dentro de **+ Agregar líneas** pulsa **+ Crear proveedor nuevo** (no se pierden las líneas escritas).
2. Escribe la razón social y el RUC (13 dígitos, o 10 si es cédula).
3. Si no sabes las retenciones, déjalas en 0%.
4. Si lo crea Operaciones queda "⏳ Por revisar", pero se puede usar enseguida.

**Enviar el cuadro** — Roles: Operaciones, Jefe de Operaciones, Master

1. Revisa en **Resumen** que el avance esté en 100% y que haya fecha de salida.
2. Pulsa **📤 Enviar cuadro**.
3. Si no deja enviar, el mensaje dice qué falta: líneas sin valor ni "No aplica", o áreas de trabajos vacías sin marcar.
4. El envío cuenta para el indicador 2 del comunicado.

**Corregir una línea devuelta** — Roles: Operaciones, Jefe de Operaciones, Master

- Las líneas devueltas muestran "↩ devuelta para corregir". Corrige el valor o el detalle; cada devolución cuenta para el indicador 2.

**Aprobar o anular líneas** — Roles: Administración, Master

1. Abre la pestaña **Aprobación**.
2. Pulsa **Aprobar** en una línea, o marca varias y pulsa **Aprobar marcadas** o **Anular marcadas**. El motivo es opcional.
3. Para deshacer, en "Aprobadas y anuladas" pulsa **↩ Revertir** (o **↩ Revertir marcadas**); vuelven a Registrado.

**Devolver una línea para que la corrijan** — Roles: Administración, Master

- Pulsa **↩ Corregir** en la línea. Queda registrado para el indicador 2.

**Pedir una cotización a un contratista** — Roles: Administración, Master

1. En **Trabajos** pulsa **💬 Cotizar** en el título del área (por ejemplo Hidráulico).
2. Escribe o elige el contratista, qué trabajo debe cotizar y hasta qué día y hora puede responder.
3. Pulsa **Crear link** y mándalo con **WhatsApp** o **Correo**, o pulsa **Copiar**.
4. El contratista llena su cotización en el link, sin usuario, hasta la fecha límite. Puede corregirla con el mismo link.

**Revisar y pasar una cotización al cuadro** — Roles: Administración, Master

1. Abre la pestaña **Cotizaciones**: muestra por área quién respondió y quién falta.
2. Pulsa **Ver** para revisar líneas, condiciones y el PDF adjunto.
3. Pulsa **Pasar al cuadro** y elige el proveedor del catálogo. Las líneas entran como Registrado: en Trabajos dentro de su área, y las marcadas como repuesto en Repuestos.
4. Para cerrar una solicitud que ya no necesitas, pulsa **✕**: el link deja de aceptar respuestas.

**Hacer un contrato con un proveedor** — Roles: Administración, Master

1. En **Trabajos** pulsa **📄 Contrato** en la línea del proveedor.
2. Marca los trabajos que entran, revisa el valor total con IVA y pulsa **Continuar al contrato →**.
3. Si el proveedor no tiene RUC en el catálogo, escríbelo en el contrato.
4. Para enviarlo hace falta el correo o teléfono del proveedor. **Volver** regresa al mismo cuadro.

**Revisar proveedores nuevos y editar habituales** — Roles: Administración, Master

- En **Proveedores**, abre los "⏳ Por revisar", corrige RUC y retenciones y pulsa **✓ Revisado**.
- En **Materiales y servicios** pulsa **⚙ Editar habituales** para cambiar la lista de rubros fijos; **Copiar lista del otro barco** la toma del otro buque.

**Abrir o cerrar el cuadro** — Roles: Master

- Solo Master cambia el estado del cuadro (Abierto o Cerrado).

## Mantenimientos

Aquí se registran los trabajos de mantenimiento de cada barco por viaje y área; reemplaza el Excel de reportes. Registrar a tiempo cuenta para el indicador 4 (Reporte).

**Registrar un trabajo** — Roles: Operaciones, Jefe de Operaciones, Administración, Master

1. Abre **Mantenimientos**, elige el buque y pulsa **+ Nuevo trabajo**.
2. Elige el área y la fecha en que se hizo el trabajo.
3. Describe el trabajo realizado y pon el técnico o proveedor y el costo.
4. Si algo quedó para después, marca **Quedó pendiente para el próximo viaje**.
5. Pulsa **Guardar**. El número de viaje lo pone el portal (lo define el Master).
6. Regístralo el mismo día: el portal guarda cuándo se ingresó y mide la demora.

**Editar un trabajo** — Roles: Operaciones, Jefe de Operaciones, Administración, Master

- Pulsa **Editar** en el trabajo, corrige y pulsa **Guardar**. Queda registrado quién lo editó.

**Borrar un trabajo** — Roles: Operaciones, Jefe de Operaciones, Administración, Master

- Pulsa **Borrar**. Durante las primeras 24 horas lo puede borrar quien registra; después solo Administración o Master.

**Buscar trabajos** — Roles: Operaciones, Jefe de Operaciones, Administración, Master

- Filtra por viaje y por área. El resumen de arriba muestra trabajos, pendientes y costo de lo filtrado.

**Consultar si ya se hizo un trabajo** — Roles: Operaciones, Jefe de Operaciones, Administración, Master

1. Pulsa el botón **?** de la esquina y escribe la pregunta, por ejemplo *“cuándo se cambió el último turbo”*.
2. Agrega el barco si quieres solo uno: *“último turbo María Fátima”* (o MF / MG).
3. La ayuda muestra la fecha del último registro de cada barco y los 5 trabajos más recientes con su área y viaje.
4. Si no aparece, prueba con otra palabra (la pieza o el área) o pulsa **Abrir Mantenimientos** para buscar con filtros.
5. Entiende los nombres que usa la gente: *rines* = anillos, *lancha* = speed boat, *after cooler* = aftercooler, *rulimán* = rodamiento, *caberol / claverol / caverol* = caperol, *towline* = topline.
6. Solo encuentra lo que está registrado en Mantenimientos; no muestra costos.

**Importar el Excel de mantenimientos** — Roles: Administración, Master

- Pulsa **Importar Excel**, elige el buque del archivo y el Excel (una hoja por área). No duplica lo ya cargado.

Al guardar o importar un trabajo, el portal cambia solo algunas palabras por el nombre real de la pieza (por ejemplo *after cooler* → aftercooler, *rines* → anillos, *lancha* → speed boat). La lista está en `js/mant-terminos.js`.

En María Fátima, Gen 1 es el generador de estribor y Gen 2 el de babor.

## Otros módulos operativos

### Control de Equipos

Lleva horas de motores y equipos, uso de winches y vida de los cables por buque. Roles: todos.

**Registrar un viaje y sus horas** — Roles: todos

1. Abre **Control de Equipos** y elige el buque.
2. Si el viaje no está, pulsa **+ Agregar viaje** con su fecha de zarpe y arribo (año de 4 dígitos, por ejemplo 2026).
3. En **Motores**, escribe las horas de cada equipo en la columna del viaje. El total y el % del umbral de mantenimiento se calculan solos.
4. En **Winches** y **Cables**, escribe el número de lances arriba de la columna del viaje y se aplica a todos.

**Registrar un cambio de cable** — Roles: todos

- Cambia la fecha de "Último cambio" del cable; el portal pide la fecha de retiro y los lances del cable viejo y lo guarda en su historial (botón 🕘).

**Agregar equipos, winches o cables** — Roles: todos

- Usa **+ Agregar equipo**, **+ Agregar categoría**, **+ Agregar winche** o **+ Agregar cable / aparejo**.

### Control Documental

Controla vigencias de documentos y certificados de cada embarcación. Roles: todos.

**Agregar un documento** — Roles: todos

1. Pulsa **+ Nuevo documento**.
2. Escribe nombre, embarcación, número, fecha de emisión y de vencimiento, y el valor del trámite si lo tiene.
3. Pulsa **Guardar documento**. Los vencimientos aparecen también en la Agenda.

**Adjuntar el PDF** — Roles: todos

- En el documento pulsa **⬆ Subir** y elige el PDF. Solo se aceptan PDF. **Reemplazar PDF** o **Quitar PDF** lo cambian.

**Ver lo que vence pronto** — Roles: todos

- Usa el filtro **Horizonte de alerta** (30, 60, 90 o 180 días, o todo el año) y el de embarcación. Un documento con "⚠ Revisar fecha" tiene una fecha dudosa.
- Para descargar los PDF de la vista en un ZIP, usa el botón de descarga de PDFs.

### Control de Boyas

Inventario de boyas satelitales por buque. Contabilidad solo consulta; los demás roles editan.

**Ingresar boyas nuevas** — Roles: Operaciones, Jefe de Operaciones, Administración, Master

1. Pulsa **+ Ingresar boyas**.
2. Pega una boya por línea: número y luego el ISN.
3. Elige origen, a qué barco se asigna y la fecha de alta, y pulsa **Ingresar boyas**.

**Dar de alta o de baja varias boyas** — Roles: Operaciones, Jefe de Operaciones, Administración, Master

- Opción rápida: **Alta / Baja por lista**, pega los números o ISN, elige la acción y la fecha, y pulsa **Aplicar**.
- Otra opción: marca las boyas en la lista y usa **✔ Dar de ALTA las seleccionadas** o **✕ Dar de BAJA las seleccionadas**. Alta sin fecha usa la de hoy.

**Registrar una recuperación** — Roles: Operaciones, Jefe de Operaciones, Administración, Master

- Selecciona la boya, escribe la fecha y dónde fue recuperada, y pulsa **Registrar recuperación**. Queda en su historial.

**Consultar y exportar** — Roles: todos

- Pulsa un número del resumen para filtrar la lista. **Exportar Excel** e **Imprimir / PDF** sacan lo que se ve.

### Plano de Red

Plano de la red de cerco con el estado de cada paño. Roles: Operaciones, Jefe de Operaciones, Administración, Master.

**Cambiar el estado de un tramo** — Roles: Operaciones, Jefe de Operaciones, Administración, Master

1. Elige el barco arriba.
2. Pulsa el tramo y elige el estado: Nuevo, Bueno, Regular, Malo / Dañado o Cambio Urgente. La fecha se registra sola.

**Cambiar varios tramos a la vez** — Roles: Operaciones, Jefe de Operaciones, Administración, Master

1. Pulsa **☐ Selección múltiple**.
2. Toca o arrastra sobre los tramos; tocar el nombre de una sección la toma completa.
3. Elige el estado o la fecha y pulsa **Aplicar a la selección**.

**Ver el historial de cambios** — Roles: Operaciones, Jefe de Operaciones, Administración, Master

- Pulsa **🕘 Historial**: muestra qué paño cambió, de qué estado a cuál, cuándo y quién.

**Resetear el plano** — Roles: Jefe de Operaciones, Administración, Master

- **↺ Resetear** borra el estado de todos los paños del barco. Úsalo solo al cambiar la red completa.

### Proyectos e Inversiones

Registra proyectos y trabajos por embarcación, con valor y estado. Todos los roles lo ven; editan Jefe de Operaciones, Administración y Master.

**Agregar un ítem** — Roles: Jefe de Operaciones, Administración, Master

1. En el área, pulsa **＋ Agregar ítem a …** (o **＋ Agregar nueva área** si no existe).
2. Escribe descripción, proveedor, valor en USD, prioridad (Alta, Media, Baja) y estado (Pendiente, En gestión, Ejecutado).

**Consultar proyectos** — Roles: todos

- Cada área muestra su subtotal y arriba está el total de inversión estimada.

## Módulos de Administración

Estos tres módulos solo los ven Administración y Master. El asistente explica cómo usarlos, pero no lee ni da cifras: para eso hay que abrir el módulo.

**Simulador de Viaje** — Roles: Administración, Master

1. **Equilibrio:** elige el barco y pon el precio actual, el costo de salida y la tripulación. Dice cuántas toneladas necesita el barco para no ganar ni perder, y cuánto cuesta cada tonelada según la captura.
2. **Proyección:** escribe las toneladas y el precio de yellow fin, skipjack y comercio. Verás cuánto ganaría el viaje y el costo por tonelada.
3. **Escenarios:** compara el punto de equilibrio, un caso conservador con las toneladas y el precio que tú pongas, y lo esperado, que es el barco lleno.
4. **Caja:** dice si alcanza el dinero para salir y si conviene regresar ya o seguir pescando.
5. **vs. Real:** guarda la simulación con el número del viaje. Al cerrar el viaje en Tucán, la comparación sale sola.
6. Los datos se guardan solos, por barco. **Empezar de cero** borra los datos de la pantalla, no las simulaciones guardadas.

**Dashboard Contable** — Roles: Administración, Master

- Muestra datos de Tucán: costos por viaje, cuentas por pagar, cuentas por cobrar e impuestos, con filtros por barco y viaje y antigüedad de saldos.
- Los datos no se cargan a mano: los actualiza Master cuando se procesan los reportes de Tucán. Si ves datos viejos, avisa a Master.

**Conciliación Bancaria** — Roles: Administración, Master

1. Trabaja sobre la conciliación actual: saldos en bancos, cheques, pagos y cobros pendientes, préstamos y precio de combustible.
2. Marca como pagado lo que ya se pagó; arriba aparecen los vencidos sin marcar y lo que vence en 7 días.
3. Pulsa **📸 Guardar corte** para congelar una copia con fecha.
4. Para ver un corte anterior, ábrelo y luego pulsa **← Volver a la actual**. Solo Master puede borrar cortes.

## Respuesta fija y reglas del asistente

Cuando la pregunta no está en las guías del rol, el asistente responde exactamente esto y nada más:

> Esa consulta está fuera de lo que puedo responder. Consulta con Administración.

- Solo explica pasos; nunca hace acciones en el portal.
- No da cifras, saldos ni datos de ningún módulo. La única excepción es la consulta de trabajos hechos en Mantenimientos (fecha, barco, área, viaje y texto; sin costos), solo para los roles que ven ese módulo.
- No explica cómo saltarse un permiso ni cómo funciona por dentro el portal.
- Si la guía dice que algo lo hace otro rol, lo dice y nombra a quién pedirlo (por ejemplo: "eso lo aprueba Administración").
- Responde en español, corto y en pasos numerados.
