# Prompt: funciones nuevas del MVP

**Cómo usarlo (luis):** los documentos ya están integrados en el repo. Abre Claude Code en la raíz y pega esto:

> Lee `docs/prompt-features-mvp.md` completo y síguelo. Empieza por el paso 0 y no escribas código todavía.

Después, para avanzar, escribe: *"Sigue con la función 1"*, *"Sigue con la 2"*, etc.

---

## Tu tarea
Construye en Afondo las 8 funciones de abajo, **una por una**. Termina, prueba y espera mi visto bueno antes de pasar a la siguiente. Ahora estoy trabajando en el **panel** (`nextjs-app`): primero haz la base y el panel de cada función. Lo del **teléfono** (`expo-app`) queda en la lista de la función y se construye cuando yo lo pida.

## Qué leer antes
1. `CLAUDE.md` y `docs/framework-jl.md`, que manda.
2. `docs/adr.md`: ADR-027, 034, 047, 050, 055, 069, 071, **072**, **073** y **074**. Si no encuentras el 074, mis docs están viejos: detente y avísame.
3. `docs/architecture.md`: esquemas, índices, acceso por rol y reglas de tiempo y estado.
4. `docs/requirements.md` y `docs/brand.md`.

## Diseño
El diseño está en el proyecto **JC** de claude.ai, en el lienzo de pantallas: https://claude.ai/artifact/T6PSHiV3sNyPhh67C3Z8CJ. Ábrelo con el conector que ya tengo. Cada pantalla se abre agregando `#play-` y su nombre, por ejemplo `#play-PanelProgramas`.

- Abre la pantalla **antes** de programarla y cópiala en estructura, textos y estados.
- Colores, tamaños y letra salen de `docs/brand.md`. Si el lienzo y `brand.md` no coinciden, manda `brand.md` y me avisas.
- Si no puedes abrir el lienzo, dímelo y no inventes la pantalla. La alternativa son las capturas de `diseno.zip`.
- Los estados vacío, error, sin señal, borrador y edición en dos equipos están en una sola lámina: `#play-Vacios`. Úsala en todas las funciones.
- En pantalla se dice **rutina**; en código y base es `workout`.

## Reglas para todas
- **Cada sección hace solo lo suyo (ADR-073).** Ejercicios se crean en Ejercicios; rutinas y programas en Rutinas; asignar en Calendario o en la ficha del atleta; copiar semanas, recorrer y pausar en Calendario; pagos en Mensualidades. Las demás solo muestran y enlazan, llevando el contexto (atleta, fecha).
- **Simple y con jerarquía (ADR-074).** El menú muestra primero lo de todos los días. No agregues entradas al menú que no estén ahí. Si una pantalla necesita explicación para usarse, dímelo.
- **4 capas** del framework, sin saltarse ninguna.
- **Escrituras solo por RPC** `SECURITY DEFINER` con `search_path = ''`, autorización en la primera línea, `for update` y validación del estado origen.
- **RLS** en toda tabla nueva; `revoke` de `public` y `anon` en la misma migración; auditoría por trigger; eventos al `outbox` en la misma transacción.
- **Fronteras:** un módulo escribe solo en su schema.
- **Base de desarrollo solamente.** Nunca producción.
- **No inventes el esquema.** Revisa lo que ya existe. Las tablas de `architecture.md` son la propuesta; si la base ya resolvió algo distinto, repórtalo.
- **Lo marcado como `[propuesta]` en los ADR no está confirmado.** Antes de cada función, pregúntame esos puntos en opción múltiple, con tu recomendada.

## Ciclo de cada función
1. **Plan corto:** qué existe, qué falta, tablas y RPC, pantallas, y tus preguntas. Espera mi respuesta.
2. **Migración** en `supabase/migrations/`, idempotente. Me la muestras y **no la aplicas hasta que yo diga**.
3. Aplicada en desarrollo: advisor de seguridad, tipos regenerados e índices revisados con `EXPLAIN ANALYZE`.
4. **Pruebas de seguridad** con la skill `security-tests`: actualiza `docs/security/access-matrix.md`, me la confirmas y corres las pruebas. Siempre incluye un coach de **otro tenant**, un atleta ajeno, un atleta congelado y un usuario desactivado. Si algo falla, repórtalo con opciones; no lo arregles por tu cuenta.
5. **Panel:** interfaz completa, con carga, vacío, error y teclado.
6. **Pruébalo:** dame los pasos para comprobarlo yo en el navegador, con datos de prueba.
7. Con mi visto bueno: checklist §6 del framework y commit en `dev`. Nunca en `main`.

Al cerrar cada función muéstrame la lista de las 8 con lo terminado palomeado.

---

## Paso 0 · Diagnóstico (sin código)
Dime en una tabla, para cada función: qué ya existe en la base y en el panel, qué le falta y de qué depende. Si una función depende de algo que no está (editor, calendario, registros del atleta), propón qué hacer antes. Revisa también si el menú y las pantallas actuales cumplen ADR-073 y ADR-074, y lista lo que habría que mover.

## Paso 0b · Menú (antes de la función 1)
**Para qué:** que lo de todos los días se vea primero. Solo es navegación: sin migraciones.
- **Panel:** principal, en este orden: Inicio, Rutinas, Ejercicios, Calendario, Atletas. Después "Tu negocio": Citas, Mensualidades, Análisis. Abajo: Avisos, Configuración.
- **Dentro de Configuración:** grupo "Lo que otros ven de ti" con Contenido (`PanelContenido`) y Mi perfil público (`PanelPerfil`), y regreso a Configuración.
- **Pestañas:** Rutinas (Rutinas, Programas); Calendario (Semana, Un atleta, Programas); Atletas (Lista, Revisiones). No muestres entradas de funciones que aún no existen; aparecen al terminar cada una.
- **Teléfono del coach:** Hoy, Rutinas, Ejercicios, Calendario, Atletas. Contenido va en Tu cuenta.
- **Listo cuando:** ninguna ruta vieja se rompe y la sección activa se marca bien, también dentro de Configuración.

## Función 1 · Autoguardado
**Para qué:** que el coach nunca pierda lo que lleva armado.
- **Base:** `training.workout_drafts`. RPC para guardar, publicar y descartar el borrador.
- **Panel:** `PanelConstructor`. El borrador se guarda solo y se ve el estado ("Guardando…", "Guardado hace un momento", "Sin señal, se guarda en este equipo") y un botón (**Listo** en el diseño, hoy "Guardar") que cambia la rutina y crea la versión. Se conservan las 10 versiones de ADR-047. Al volver, ofrece seguir con el borrador.
- **También cambió en esta pantalla:** el tempo se elige con un toque (Normal, Lento, Con pausa, Explosivo o a mi manera) y carrera y remo llevan ritmo (Suave, Medio, Fuerte o exacto, como 5:30 por km). Compáralo con el formato de prescripción de `architecture.md`; si falta algún campo, repórtalo en el plan.
- **Teléfono:** `CoachConstructor`, igual.
- **Listo cuando:** cierro la pestaña a media rutina y al volver sigue todo; dos pestañas abiertas no se pisan en silencio; sin conexión lo dice y reintenta.
- **Seguridad:** nadie ve borradores de otro tenant; guardar borradores no evita el límite `max_workouts` al convertirlos en rutina.

## Función 2 · Lo último que hizo el atleta
**Para qué:** programar viendo el avance real.
- **Base:** sin tablas nuevas. Lectura por atleta y lista de ejercicios sobre `delivery.set_results`, en una sola consulta.
- **Panel:** `PanelConstructor`. Selector opcional "Ver datos de"; cada ejercicio muestra lo último que hizo y, al abrirlo, sus 3 últimas veces con fecha, series, reps y carga. Sin datos: "Aún no lo ha hecho". Un botón como "Usar 97.5 kg" solo copia el dato; la app no sugiere cargas.
- **Teléfono:** `CoachConstructor`, igual.
- **Listo cuando:** cambio de atleta y cambian los datos sin perder la rutina. Si el atleta entrenó en "Solo seguir", dice que no anotó series.
- **Seguridad:** solo registros ligados a mi tenant. Lo que hizo con otro coach no aparece.

## Función 3 · Programas por bloques y periodización
**Para qué:** armar una vez y reutilizar. Es la función más grande: divídela en 3a, 3b y 3c, cada una con su ciclo.
- **3a. Crear, en Rutinas.** Base: `training.programs`, `program_weeks`, `program_days`. Panel: `PanelProgramas` y `PanelPrograma`. Semanas y días con rutinas existentes, fase opcional por semana (Base, Construcción, Pico, Descarga o texto libre), duplicar semana y duplicar programa.
- **3b. Asignar, en Calendario.** Base: `delivery.program_enrollments`, y `enrollment_id` y `program_week` en `delivery.assignments`. Panel: `PanelCalendarioPrograma`. Fecha de inicio y fecha meta opcional. Usa el mismo mecanismo de snapshot que la asignación normal. Antes de confirmar, muestra qué días están ocupados; no los toca.
- **3c. Ajustar, en Calendario.** Panel: `PanelCalendarioAtleta`. Copiar una semana a uno o varios atletas, recorrer, pausar y reanudar, todo con deshacer. `PanelInicio` avisa "A Ana se le acaba el bloque en 5 días" y enlaza a Calendario. `PanelAtletaPlan` conserva asignar una rutina, como hoy (ADR-073); falta confirmar si también asigna un programa.
- **Teléfono:** coach en `CoachProgramas`, `CoachPrograma` y `CoachCalendario`; atleta en `Programa`, con "Semana 3 de 8 · Construcción".
- **Listo cuando:** asigno un programa de 8 semanas a dos atletas, pauso a uno 5 días y solo se recorre lo suyo; editar el programa no cambia lo ya asignado; lo pausado no baja su cumplimiento.
- **Seguridad:** no se asigna ni copia a un atleta ajeno, congelado o de otro tenant. Un programa no puede incluir rutinas de otro tenant. Recorrer y pausar no tocan sesiones iniciadas o terminadas. La misma solicitud dos veces no duplica.

## Función 4 · Control de mensualidades
**Para qué:** saber quién pagó, quién debe y cuándo vence. **Afondo no cobra ni toca el dinero.**
- **Base:** `roster.athlete_fees` y `roster.athlete_payments`. Montos en centavos. Nada de esto va en `billing`.
- **Panel:** `PanelMensualidades`. Al corriente, por vencer y debe; anotar pago, anular pago y botón de WhatsApp con el mensaje ya escrito (`wa.me`, sin API). El coach lo revisa y lo manda.
- **Teléfono:** `CoachMensualidades`, desde Atletas. El atleta no ve nada de esto.
- **Listo cuando:** anoto un pago y el vencimiento avanza; lo anulo y regresa; los fines de mes salen bien (31 de enero más un mes).
- **Seguridad:** el atleta no lee nunca montos ni pagos, ni siquiera los suyos. Un pago no se edita, solo se anula. `request_id` evita duplicados. Deber no le quita acceso a nada.

## Función 5 · Revisión semanal
**Para qué:** ajustar la semana con lo que dice el atleta.
- **Base:** `delivery.weekly_checkins`. Sin configuración para el coach.
- **Panel:** `PanelRevisiones`, pestaña de Atletas, con aviso en `PanelInicio`. Pendientes primero; leer, marcar como revisada y enlace a Calendario con ese atleta y semana. Si un día que no puede ya tiene rutina, avisa y enlaza a Calendario.
- **Teléfono:** atleta en `Revision` (3 preguntas) y aviso en `Main` (Hoy); coach en `CoachRevisiones`, desde Hoy.
- **Para probar el panel antes del teléfono:** datos de prueba creados con el RPC del atleta, con un usuario atleta de desarrollo.
- **Listo cuando:** el atleta contesta en menos de un minuto; con dos coaches, contesta a cada uno por separado; la semana se calcula en la zona horaria del coach.
- **Seguridad:** una por semana; solo a coaches activos; el coach no cambia respuestas. No se pregunta por lesiones ni salud.

## Función 6 · Apuntes de técnica
**Para qué:** que la corrección quede guardada donde sirve. El video va por WhatsApp; **no se sube a Afondo** (ADR-020, ADR-071).
- **Base:** `delivery.technique_notes`.
- **Panel:** `PanelAtletaResultados`. Agregar, ver y borrar apuntes por ejercicio.
- **Teléfono:** coach en `CoachResultado`; atleta en `Ejercicio`, con el apunte más reciente y "Mandar video por WhatsApp". Debe verse sin señal en la sesión del día.
- **Listo cuando:** el apunte aparece la próxima vez que toque ese ejercicio, aunque sea otra rutina, y el snapshot no cambia.
- **Seguridad:** solo lo ven el atleta y quien lo escribió. Al terminar la relación, el coach deja de verlo.

## Función 7 · Reporte mensual
**Para qué:** que el atleta vea su avance.
- **Base:** `delivery.monthly_reports`. Los números se calculan al momento, como `get_analysis()` (ADR-050), con `athlete_maxes` y resultados. Una semana puede caer en dos meses: propón cómo contarla antes de programar.
- **Panel:** `PanelAtletaReporte`. Vista previa, comentario, elegir qué incluye y compartir. WhatsApp lleva solo el aviso y el enlace a la app.
- **Teléfono:** coach en `CoachReporte`; atleta en `Reporte`.
- **Listo cuando:** los números coinciden con Análisis; un mes sin datos se explica; lo compartido ya no cambia.
- **Seguridad:** sin página pública. El atleta solo ve lo compartido. No incluye datos de otro coach.

## Función 8 · Programar desde el teléfono
**Para qué:** muchos coaches trabajan desde el celular. Se construye cuando yo pase a `expo-app`.
- **Base:** ninguna nueva. Usa los mismos RPC que el panel; si falta algo, repórtalo.
- **Teléfono:** `CoachConstructor`, `CoachProgramas`, `CoachPrograma` y `CoachCalendario`. Crear, editar, duplicar y asignar. Todo se hace con botones, sin depender de arrastrar.
- **Aquí también** entran las partes de teléfono de las funciones 1 a 7.
- **Listo cuando:** armo y asigno una rutina de 5 ejercicios con una mano, y lo que empecé en el celular lo sigo en el panel.
- **Seguridad:** paridad entre lo que muestra la app y lo que permite la base. Sin precios de Afondo ni botones de compra (ADR-014).

---

## Queda fuera de este trabajo
- Guardar videos en Afondo.
- Rutinas con IA (ADR-042, 066 y 067): ya están en la web. No las cambies, salvo lo que haga falta para que sigan funcionando con el borrador.
- **Pendiente de contenido, no de código:** la biblioteca propia de ejercicios. Yo grabo y subo los videos a YouTube, y se cargan como ejercicios globales desde el admin. En el paso 0 dime si la carga de ejercicios globales ya existe y si acepta sinónimos del nombre.
