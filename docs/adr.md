# Architecture Decision Records

Regla: un ADR aceptado **no se edita**. Para cambiarlo se escribe uno nuevo que lo reemplaza (`Reemplaza: ADR-00X`) y el anterior pasa a estado "Reemplazado por ADR-00Y".

Formato: **Contexto → Decisión → Consecuencias**. Todos: estado Aceptado, 2026-12-21, salvo que el propio ADR indique otro estado. Un ADR **Propuesto** sí se puede editar hasta que se acepte.

---

## ADR-001 Monolito modular con DDD
- **Contexto:** un equipo pequeño, presupuesto mínimo y dominios claros (diseño de sesiones, entrega, roster, billing).
- **Decisión:** un solo proyecto Supabase. Un bounded context = un módulo = un schema (`identity`, `coaching`, `roster`, `training`, `delivery`, `billing`, `notifications`, más `audit` y `ops`). Un módulo solo escribe en su schema; la frontera se refuerza con permisos de Postgres.
- **Consecuencias:** despliegue y costo simples. Las fronteras dependen de mantener los grants; cualquier excepción requiere ADR.

## ADR-002 ACID dentro del módulo, BASE entre módulos
- **Contexto:** reglas como "no agregar un atleta por encima del límite del plan" deben ser estrictas, pero el límite vive en Billing.
- **Decisión:** las invariantes se validan en una transacción dentro del módulo dueño. Los datos de otros módulos que se necesitan para validar se mantienen como **copia local** alimentada por eventos (p. ej. `roster.entitlements` desde `CoachEntitlementsChanged`).
- **Consecuencias:** validación rápida y atómica. Ventana de eventual consistency de segundos al cambiar de plan.

## ADR-003 Outbox por schema para todo evento de dominio
- **Contexto:** se quiere una bitácora de eventos con estado y entrega confiable.
- **Decisión:** cada schema tiene `<schema>.outbox`. Todo evento de dominio se inserta en la misma transacción que el cambio, con estado (`pending`, `processing`, `done`, `failed`, `dead`), intentos y último error. Los `done` se purgan a los 90 días; `failed` y `dead` se conservan hasta revisión.
- **Consecuencias:** trazabilidad completa y sin eventos perdidos. Más filas: requiere el job de purga.

## ADR-004 Dispatcher interno con pg_cron; Edge Functions solo para efectos externos
- **Contexto:** la mayoría de los eventos son entre módulos de la misma base.
- **Decisión:** pg_cron ejecuta un dispatcher SQL que toma lotes con `FOR UPDATE SKIP LOCKED` y llama al handler del módulo destino (registrado en `ops.event_handlers`). Cada consumidor deduplica con su `inbox` (id de evento único). Correo, push, Stripe y otras APIs se hacen en Edge Functions disparadas con pg_net, autenticadas con secreto compartido y `service_role`.
- **Consecuencias:** sin red ni costo para eventos internos. Toda llamada externa es idempotente.

## ADR-005 Inbox para todo lo que entra
- **Contexto:** webhooks de Stripe y, en el futuro, actividades de relojes.
- **Decisión:** verificar firma → guardar con id externo único → responder 200 → procesar después con worker.
- **Consecuencias:** reintentos del proveedor sin duplicados. El procesamiento es asíncrono.

## ADR-006 Escrituras solo por RPC `SECURITY DEFINER` con `search_path = ''`
- **Contexto:** el Framework JL §4.B pide `search_path to 'public'`; con un schema por contexto eso no aplica y el advisor de Supabase recomienda `''`.
- **Decisión:** toda escritura por RPC `SECURITY DEFINER`, `set search_path = ''`, nombres calificados, autorización en la primera línea, `for update` y validación del estado origen. **Ajuste explícito sobre el Framework JL §4.B.**
- **Consecuencias:** más verboso (nombres calificados), más seguro.

## ADR-007 Lecturas con RLS; `anon` revocado; solo la landing es pública
- **Contexto:** la app y el panel requieren sesión; solo la landing explica el producto.
- **Decisión:** RLS deny-by-default en toda tabla. Lecturas por select o RPC/vistas `security invoker` (vistas con `security_invoker = on`). `anon` revocado en todo. La landing es estática sin acceso a la base. El directorio de coaches lo ve cualquier usuario autenticado.
- **Consecuencias:** sin SEO para perfiles de coaches (aceptado). Superficie pública mínima.

## ADR-008 JWT con roles y tenant; la base decide los permisos finos
- **Contexto:** se quiere mostrar a cada usuario solo lo que su rol puede hacer sin consultar la base en cada pantalla; una persona puede ser coach y atleta.
- **Decisión:** Custom Access Token Hook en `identity` con claims `roles: [...]` y `tenant_id`. Access token de ~15 min. El JWT decide navegación y permisos gruesos de lectura; los permisos finos (relación coach–atleta, suscripción activa, usuario activo) se consultan en la base dentro de cada RPC.
- **Consecuencias:** UI rápida. Un rol revocado deja de servir en el siguiente RPC aunque el token siga vigente.

## ADR-009 Organización como tenant; atleta global
- **Contexto:** hoy un coach por organización; mañana gyms con varios coaches. Un atleta puede tener varios coaches.
- **Decisión:** `tenant_id` = organización en toda tabla de negocio. En el MVP cada organización tiene un coach. El atleta es una cuenta global vinculada a cada coach por `roster.coaching_relationships`.
- **Consecuencias:** gyms sin migración futura. RLS por relación, con tests entre tenants obligatorios.

## ADR-010 Contenido de la sesión como JSONB validado; snapshot al asignar
- **Contexto:** el coach edita la sesión completa (autoguardado), los formatos son extensibles (RIR, clusters, Hybrid) y lo asignado no debe cambiar.
- **Decisión:** `training.workouts.content` es un documento JSONB validado con Zod y CHECK. Al asignar se copia como snapshot inmutable en `delivery.assignments`. Los resultados del atleta se normalizan en `delivery.set_results`.
- **Consecuencias:** autoguardado de una escritura, formatos sin migraciones. Consultas analíticas sobre el diseño son menos directas (las métricas salen de resultados).

## ADR-011 Training Delivery como un solo contexto
- **Contexto:** el log depende de la asignación.
- **Decisión:** asignación, calendario, ejecución y resultados en `delivery`.
- **Consecuencias:** completar una sesión es ACID. Contexto más grande.

## ADR-012 Offline en Expo con redux-persist + MMKV
- **Contexto:** gyms con mala señal; registrar resultados debe estar siempre disponible.
- **Decisión:** la sesión del día se cachea; los logs se guardan en una cola local con UUID generado en el cliente y se sincronizan de forma idempotente.
- **Consecuencias:** encaja en la capa 3 del framework. No hay sincronización completa offline (solo "hoy").

## ADR-013 Auditoría en schema `audit`, escrita solo por triggers
- **Contexto:** Framework JL §4.F.
- **Decisión:** `audit.log` compartido; la función que escribe está revocada a usuarios.
- **Consecuencias:** un solo lugar para auditar; bitácora infalsificable.

## ADR-014 Solo se cobra la suscripción del coach, en web, con Stripe Billing
- **Contexto:** los coaches solo pagan a la plataforma; Apple exige IAP para contenido digital vendido dentro de la app (regla 3.1.3(b) permite usar lo comprado en web).
- **Decisión:** Stripe Billing (sin Connect) con Checkout en la web. Las apps no muestran precios ni botones de compra. No hay cobros de coach a atleta.
- **Consecuencias:** sin comisión de tiendas. Menos conversión en móvil.

## ADR-015 Coaches públicos solo con aprobación del admin
- **Contexto:** cualquiera puede ser coach, pero la vitrina debe ser de calidad.
- **Decisión:** el coach solicita (puede ser por correo) y el admin activa `listing_status = listed`. La verificación es una insignia aparte.
- **Consecuencias:** curaduría manual; no frena el uso privado.

## ADR-016 Baja de atleta: soft delete del lado del coach
- **Contexto:** el coach puede dar de baja atletas; el atleta conserva su historial.
- **Decisión:** la baja termina la relación y marca `deleted_at` en asignaciones y logs para la vista del coach; el atleta los sigue viendo en solo lectura. Restaurable si regresa.
- **Consecuencias:** RLS distingue vista coach y vista atleta.

## ADR-017 Retención de inactivos
- **Contexto:** costo de almacenamiento y la LFPDPPP 2025.
- **Decisión:** inactivo = 12 meses sin login. Aviso al mes 11; al mes 12 se archiva el detalle en Storage y queda el resumen; anonimización a los 36 meses. Coaches de pago no se archivan.
- **Consecuencias:** base pequeña. Job de archivado y restauración.

## ADR-018 PITR diferido (excepción temporal a la arquitectura base)
- **Contexto:** la base pide PITR al tener clientes; cuesta US$100/mes.
- **Decisión:** usar los backups diarios de Supabase Pro (7 días) hasta que el MRR pague PITR.
- **Consecuencias:** riesgo de perder hasta un día de datos. Se revisa con un ADR nuevo al activar PITR.

## ADR-019 Next.js para la web
- **Contexto:** Framework JL escrito sobre App Router; PPR y patrón de auth ya probados.
- **Decisión:** Next.js en Vercel para panel del coach y admin.
- **Consecuencias:** se sigue `docs/auth-jwt-y-renderizado.md`.

## ADR-020 Videos por enlace
- **Decisión:** YouTube/Vimeo embebidos; sin subida de video en el MVP.
- **Consecuencias:** costo de almacenamiento cero; dependencia de terceros.

## ADR-021 Precios
- **Contexto:** mercado mexicano; regla de no ser más caro que las opciones populares.
- **Decisión:** escalones por atletas activos en MXN con IVA (16%) incluido: Gratis (3 atletas, 10 sesiones), Starter MX$249 (15), Pro MX$549 (40), Elite MX$749 (100). Anual con 2 meses gratis. Promociones con cupones y códigos de Stripe.
- **Consecuencias:** equilibrio de infraestructura con 3 coaches Pro. Precios en `billing.plans`, nunca en código.

## ADR-022 i18n desde el día 1
- **Decisión:** next-intl (web) e i18next (Expo), solo español en el MVP.
- **Consecuencias:** inglés en P2 es solo traducción.

## ADR-023 CFDI en P2
- **Decisión:** timbrado por API disparado por `InvoicePaid` vía outbox; mientras tanto, manual con contador.

## ADR-024 Unidades como enteros
- **Decisión:** dinero en centavos, carga en gramos, distancia en metros, duración en ms; fechas `timestamptz` y zona horaria del tenant.
- **Consecuencias:** sin errores de redondeo; conversión en la UI.

## ADR-025 Estrategia de índices (sistema read-heavy)
- **Contexto:** el sistema es read-heavy (~10:1) con latencia objetivo p95 < 300 ms en lecturas, y RLS agrega filtros a cada consulta. Postgres no indexa las llaves foráneas por sí solo.
- **Decisión:**
  1. **Índice por consulta caliente, no por columna:** cada RPC o pantalla de lectura frecuente documenta su consulta y su índice en `docs/architecture.md` (§ Índices).
  2. **Toda FK indexada** y **toda columna usada en políticas RLS indexada** (`tenant_id`, `athlete_user_id`, `coach_user_id`).
  3. En las políticas, `auth.uid()` y `auth.jwt()` se envuelven en `(select ...)` para que Postgres los evalúe una vez por consulta, y las políticas filtran explícitamente por la columna indexada (recomendación oficial de Supabase).
  4. **Índices compuestos por combinación de ids** en el orden: alcance de RLS → id de la entidad → rango/orden. Vista del coach: `(tenant_id, athlete_user_id, ...)` o `(tenant_id, workout_id/program_id, ...)`; vista del atleta: `(athlete_user_id, ...)`. Ej.: `(tenant_id, athlete_user_id, scheduled_date)`.
  4b. **Ejercicios dentro de sesiones y plantillas:** como el contenido es JSONB, el RPC de guardado mantiene una columna `exercise_ids uuid[]` en `training.workouts` con índice GIN, para responder "¿qué plantillas usan este ejercicio?" sin recorrer el JSON.
  5. **Índices parciales** para lo que casi siempre se filtra: `where deleted_at is null`, `where status = 'pending'` (outbox), `where listing_status = 'listed'`.
  6. **Covering (`INCLUDE`)** solo en listas calientes medidas.
  7. **GIN** para búsqueda de texto (directorio, ejercicios) con `tsvector` + `unaccent`; **BRIN** para tablas append-only grandes (`audit.log`). El JSONB de sesiones **no** lleva GIN: se lee completo por llave primaria.
  8. **Medir antes de agregar:** `EXPLAIN ANALYZE` en cada migración que cree una consulta nueva; `index_advisor` y el Performance Advisor de Supabase tras cada DDL; `pg_stat_statements` mensual para encontrar lentas e índices sin uso (se eliminan, porque cada índice encarece las escrituras de logs).
  9. Métricas y progreso (P2) se sirven desde proyecciones precalculadas, no con agregaciones en vivo.
- **Consecuencias:** lecturas rápidas y predecibles con RLS. Disciplina extra en cada migración (documentar consulta + índice + plan). Escrituras de logs algo más caras, controladas con la revisión de índices sin uso.
- **Fuentes:** supabase.com/docs/guides/database/postgres/row-level-security-performance · supabase.com/docs/guides/database/extensions/index_advisor

## ADR-026 Músculos con código estable y mapa corporal
- **Contexto:** la sesión debe mostrar en un cuerpo (SVG) los músculos que trabaja y el atleta debe poder marcar lo que sintió.
- **Decisión:** catálogo `training.muscles` con `code` estable igual al id de región del SVG (frente y espalda); `training.exercise_muscles` con rol primario/secundario. La vista de la sesión se deriva de los ejercicios (no se guarda). El feedback del atleta va en `delivery.log_muscle_feedback` (intensidad 1–3) y lo ve su coach.
- **Consecuencias:** cambiar el SVG exige mantener los códigos. Habilita métricas por músculo (P2).

## ADR-027 Asignación por fecha con "repetir semanas"
- **Contexto:** los coaches suelen planear una semana tipo; el historial debe ser exacto por fecha.
- **Decisión:** toda asignación tiene fecha concreta; "repetir esta semana N semanas" genera las fechas (cada una con su snapshot).
- **Consecuencias:** historial exacto; más filas en `delivery.assignments` (indexadas).

## ADR-028 Edición de logs durante 7 días
- **Decisión:** el atleta puede editar un log completado hasta `editable_until = completed_at + 7 días`; después es solo lectura. El RPC lo valida.
- **Consecuencias:** corrige errores de captura sin que el historial cambie indefinidamente.

## ADR-029 Versión mínima de la app
- **Contexto:** la cola offline sincroniza datos con un formato que puede cambiar.
- **Decisión:** `ops.app_versions` (min_version, latest_version por plataforma); la app fuerza actualización si está por debajo antes de sincronizar.
- **Consecuencias:** cambios de contrato seguros; requiere publicar versiones con disciplina.

## ADR-030 Contenido gratis del coach: videos por enlace y consejos
- **Contexto:** además de sus planes, los coaches comparten rutinas, videos y explicaciones para que los atletas los conozcan. Las sesiones públicas ya estaban en el MVP; los videos y consejos no.
- **Decisión:** entran al MVP en `coaching.contents` (kind `video` o `tip`). El video va por enlace de YouTube o Vimeo (ADR-020) y el consejo es texto. Las rutinas gratis siguen siendo `training.workouts` con `visibility = public`. Publicar exige que el coach esté `listed` (ADR-015); el borrador es libre. La galería de fotos sigue en P2.
- **Consecuencias:** la pestaña Explorar combina dos fuentes (rutinas y contenidos). Sin costo de almacenamiento de video. El admin puede despublicar.

## ADR-031 1RM por atleta y ejercicio
- **Contexto:** los coaches prescriben en % del 1RM, y el atleta necesita ver kilos.
- **Decisión:** `delivery.athlete_maxes` guarda cada 1RM como fila nueva (historial, nunca se sobrescribe) y el vigente es el más reciente. La app convierte el porcentaje a kilos al mostrar la sesión. Sin 1RM se muestra el porcentaje y un aviso para capturarlo.
- **Supuestos por confirmar:** lo capturan el atleta y sus coaches activos; se redondea a 2.5 kg.
- **Consecuencias:** el snapshot de la asignación guarda el porcentaje, no los kilos. El log guarda los kilos reales.

## ADR-032 Mapa corporal de puntos propio
- **Contexto:** el diseño aprobado usa un cuerpo hecho de puntos que se encienden por músculo; las librerías candidatas de ADR-026 dibujan figuras rellenas.
- **Decisión:** SVG propio con un trazo de puntos por músculo, frente y espalda, con los mismos códigos de `training.muscles`. El toque usa zonas invisibles más grandes que los puntos. Sustituye solo la elección de librería; el modelo de datos de ADR-026 no cambia.
- **Consecuencias:** sin licencias de terceros. Dos densidades: alta para marcar y baja para miniaturas. Medir rendimiento en Android de gama baja; si no alcanza, dibujar los puntos con Skia.

## ADR-033 Audiencia del contenido: solo mis atletas o todos
- **Contexto:** ADR-030 exigía estar `listed` para publicar cualquier contenido. Un coach que no es público también quiere dar videos, consejos y rutinas sueltas a sus propios atletas.
- **Decisión:** todo contenido lleva `audience`: `athletes` (sus atletas activos, sin aprobación, valor por defecto) o `public` (todos en Explorar, solo si el coach está `listed`). Aplica a `coaching.contents` y a las rutinas sueltas (`training.workouts.visibility`: `private`, `athletes`, `public`). Si un coach sin aprobar elige `public`, lo ven sus atletas y se abre a todos cuando el admin lo apruebe. Reemplaza la regla de publicación de ADR-030; lo demás sigue igual.
- **Consecuencias:** RLS lee `public` por `listing_status` y `athletes` por la relación activa. `coaching` y `training` necesitan una copia local de la relación, alimentada por eventos de `roster`, como `delivery.athlete_access`. Al terminar la relación, el atleta deja de ver lo que era solo para atletas.

## ADR-034 Panel del coach por responsabilidades y análisis dentro del MVP
- **Contexto:** el panel mezclaba varias tareas en una pantalla y no tenía análisis. Las métricas estaban en P2.
- **Decisión:** una tarea por página. Menú: Inicio, Análisis; Personas (Atletas, Calendario); Entrenamiento (Rutinas, Ejercicios); Compartir (Contenido, Mi perfil público). La ficha del atleta se divide en Resumen, Entrenamientos, Resultados y Progreso. El análisis del coach y el progreso por atleta pasan a P0.
- **Métricas:** cumplimiento = asignaciones completadas entre asignadas, sin contar las canceladas ni las de fecha futura. Esfuerzo = promedio de `workout_logs.rpe`. Periodos de 4 y 12 semanas cerradas.
- **Necesita atención** (valores iniciales, ajustables): faltó a 2 seguidas; 7 días o más sin entrenar; sin rutinas esta semana; esfuerzo de 9 o más dos veces seguidas.
- **Consecuencias:** como ya estaba decidido, se sirve desde una proyección precalculada y no con agregaciones en vivo: `delivery.athlete_week_stats`, una fila por coach, atleta, sesión y semana, actualizada por los eventos de asignación y de sesión completada. Solo cuenta lo ligado al coach, nunca lo que el atleta hace con otro.

## ADR-035 Prescripción por serie y técnicas de intensidad
- **Contexto:** la prescripción ya cubría tempo, cluster, RIR, RPE, rangos y superseries. Al compararla con otras plataformas y con guías de entrenamiento faltaban: series distintas entre sí, técnicas de intensidad, más formas de carga y ejercicio alternativo.
- **Decisión (MVP):**
  1. **Series distintas:** `set_list` opcional; cada serie con `kind` (warmup, normal, top, backoff, failure), reps y carga. Si no existe, valen `sets`, `reps` y `load`.
  2. **Técnica:** `technique.type` = straight, cluster (grupos, reps por grupo, pausa), drop_set (bajadas, % que se quita), rest_pause (pausas, segundos) o myo_reps (miniseries, reps, pausa). Una por ejercicio. El cluster que ya existía pasa a este campo.
  3. **Tempo:** cada fase es un número de segundos o `X` (explosivo).
  4. **Carga:** además de kg, % de 1RM y RPE: % del peso corporal, banda (5 niveles) y nivel de máquina. Se indica si el peso es total o por mano, y si es lastre o asistencia.
  5. **Cardio y estaciones:** potencia (W), cadencia, altura del cajón e inclinación.
  6. **Ejercicio alternativo** que el atleta puede elegir; el resultado guarda cuál hizo.
- **P2:** velocidad de barra (m/s, necesita sensor) y carga distinta al bajar y al subir.
- **En pantalla:** tres pestañas, Básico, Series y Técnica. Lo avanzado solo aparece si el coach lo busca, y en la lista se resume en una línea.
- **Consecuencias:** todo vive en el JSONB, validado con Zod y CHECK, sin tablas nuevas. `delivery.set_results` agrega `segment_no`, `rir`, `calories` y `weight_mode`. El peso corporal solo se usa si el atleta lo escribe en esa serie; no se guarda en su perfil.

## ADR-036 Contacto por WhatsApp y configuración de la cuenta
- **Contexto:** `contact_whatsapp` existía, pero sin decir quién lo ve ni cómo se usa. Faltaba la configuración de la cuenta.
- **Decisión:**
  1. El coach guarda país y número (E.164) y elige quién lo ve: sus atletas (por defecto), todos en su perfil o nadie. El botón abre WhatsApp con un mensaje inicial, por enlace; no se integra la API de WhatsApp ni se guardan mensajes.
  2. El atleta puede poner su WhatsApp. Es opcional y solo lo ven sus coaches activos.
  3. Configuración del coach: Cuenta, Contacto, Avisos, Preferencias (kg/lb, km/mi, inicio de semana, zona horaria), Seguridad (contraseña, dos pasos, dispositivos, copia de datos, cerrar cuenta) y Conexiones. El atleta tiene una versión corta en la app.
  4. Las unidades solo cambian lo que se muestra; la base sigue en gramos y metros.
- **Consecuencias:** el número nunca va en columnas legibles para todos: se entrega por RPC que revisa la relación y la visibilidad. Cerrar cuenta pide confirmar escribiendo una palabra, cancela la suscripción y conserva el historial de los atletas.

## ADR-037 Citas y conexiones con herramientas externas
- **Contexto:** los coaches también dan entrenamientos presenciales y videollamadas, y ya usan Google Calendar, Calendly o Zoom.
- **Decisión (MVP):**
  1. Módulo nuevo `scheduling`: citas con atleta, tipo (presencial o videollamada), hora, duración, lugar o enlace, repetición semanal y confirmación del atleta. "Calendario" es para rutinas y "Citas" para verse.
  2. **Entrar con Google** con Supabase Auth, separado del permiso de calendario. En iOS, la regla 4.8 de Apple pide ofrecer además un acceso equivalente que cuide la privacidad; se agrega **Entrar con Apple**.
  3. **Google Calendar:** Afondo crea un calendario propio en la cuenta del coach y escribe ahí las citas; de lo demás solo lee si está ocupado, nunca títulos ni invitados. Permisos mínimos: `calendar.app.created` y `calendar.freebusy`. Las citas se cambian en Afondo.
  4. **Calendly, Cal.com y Zoom:** el coach pega su enlace. **Apple Calendar y Outlook:** enlace ICS privado de solo lectura, que se puede renovar.
- **P2:** traer a Afondo lo que se agenda en Calendly (webhooks) y crear salas de Zoom o Meet automáticamente.
- **Consecuencias:** tokens de Google cifrados en Vault, solo en servidor, y borrados al desconectar. La sincronización sale por outbox; si Google falla, la cita sigue siendo válida en Afondo. Antes de abrirlo a todos hay que pasar la verificación de Google: dominio propio, aviso de privacidad y video de demostración; la revisión puede tardar hasta 10 días. Hay que iniciarla antes del lanzamiento.

## ADR-038 Disponibilidad, reservas y recordatorios de citas
- **Contexto:** en ADR-037 solo el coach agendaba. luis pidió que el coach ponga su disponibilidad y sus ubicaciones, que el atleta reserve desde la app con cada uno de sus coaches, y que a los dos se les recuerde.
- **Decisión:**
  1. El coach define horarios semanales; cada horario tiene una ubicación o es videollamada. Además marca días que no trabaja.
  2. Reglas por coach: aviso mínimo, descanso entre citas, máximo al día y con cuánta anticipación se reserva.
  3. Tipos de cita (entrenamiento presencial, seguimiento, cita inicial, evaluación...): duración, presencial o videollamada, quién reserva (sus atletas o también gente nueva), si se confirma sola o la acepta el coach, y hasta cuándo se puede cambiar o cancelar.
  4. Horas libres = horarios − citas − días libres − ocupado en Google, aplicando las reglas. Las calcula una RPC; la app nunca recibe el motivo de lo ocupado ni las citas de otros atletas.
  5. Reservar es una RPC que vuelve a calcular en la misma transacción. Una restricción de exclusión impide dos citas activas del mismo coach a la misma hora, incluso si dos atletas tocan a la vez.
  6. Una solicitud sin aceptar también aparta la hora; vence a las 24 h o al llegar la cita, lo que pase primero.
  7. La dirección exacta y las indicaciones solo las ve el coach y quien tiene una cita ahí; antes se ve el nombre del lugar.
  8. Recordatorios: al atleta, un día antes (pregunta si va), 2 horas antes y si algo cambia. Al coach, resumen de la mañana, 1 hora antes, reservas nuevas y cancelaciones. Cada uno se puede apagar. Canales: aviso en el teléfono y correo.
- **Cambia:** los avisos push estaban en P2; los de citas pasan al MVP, porque un recordatorio que no llega al teléfono no sirve. Los demás push siguen en P2.
- **P2:** paquetes de citas o créditos, clases en grupo y recordatorios por WhatsApp (requieren la API de pago de WhatsApp).
- **Consecuencias:** horas guardadas en UTC y horarios semanales en la zona del coach; el atleta las ve en la suya. Si la cita cambia o se cancela, sus recordatorios pendientes se cancelan y se crean de nuevo. Al guardar un horario no se tocan las citas ya reservadas.

## ADR-039 Límite de citas por atleta
- **Contexto:** con las reservas de ADR-038, un solo atleta podría apartar toda la semana del coach.
- **Decisión:**
  1. Cada tipo de cita tiene un límite por atleta: cuántas (o sin límite) y cada cuánto: día, semana, mes o una sola vez. Al crear un tipo empieza en **1 a la semana**.
  2. El coach puede dar un límite mayor a un atleta en un tipo (excepción).
  3. Cuentan las pedidas, las apartadas y las ya hechas, según la fecha de la cita, no la fecha en que se reservó. También cuentan las que agendó el coach. No cuentan las rechazadas, las vencidas ni las canceladas a tiempo. Una cancelada fuera de tiempo sí cuenta.
  4. El límite solo frena al atleta. El coach siempre puede agendar más.
  5. El atleta ve cuántas le quedan antes de elegir hora; al llegar al límite puede escribirle a su coach.
- **Consecuencias:** `book_appointment` cuenta y reserva en la misma transacción, con un bloqueo por atleta y tipo, para que dos toques a la vez no pasen el límite. Día, semana y mes se calculan en la zona horaria del coach; la semana empieza en lunes. Bajar un límite no cancela citas ya reservadas.

## ADR-040 Entrenar anotando series o solo siguiendo
- **Contexto:** no todos quieren anotar cada serie. luis pidió que el atleta pueda registrar o simplemente ver el siguiente ejercicio.
- **Decisión:**
  1. Al entrenar hay dos modos: **Anotar series** y **Solo seguir**. Se cambia cuando sea, sin perder el lugar ni lo ya anotado. La app recuerda el último en el teléfono.
  2. En "Solo seguir" se ve un ejercicio a la vez, lo que toca hacer y cuál sigue. Pasar al siguiente lo marca como hecho.
  3. En "Anotar series", "Hice todo como dice" llena las series que faltan con lo que pidió el coach.
  4. Una sesión hecha en "Solo seguir" cuenta como completada para el cumplimiento, y lleva esfuerzo, nota y mapa corporal igual que las demás.
  5. Nunca se inventan cargas: sin series anotadas no se actualizan 1RM, marcas ni series por músculo. El coach ve "No anotó series".
- **Consecuencias:** `workout_logs.tracking` guarda el modo y `completed_items` los ejercicios hechos. Funciona sin señal, igual que el registro normal.

## ADR-041 Rutinas y ejercicios sin foto
- **Contexto:** no siempre habrá imágenes para una rutina, y muchas fotos distraen del entrenamiento. luis pidió dejarlas en Hoy y en los coaches, y que en Rutinas se vea de inmediato cuál toca hoy.
- **Decisión:**
  1. Una sesión o un ejercicio nunca necesita imagen. Se identifica por su tipo de entrenamiento (ícono) y su nombre.
  2. La foto de Hoy sale de un juego de Afondo, una o más por tipo de entrenamiento, incluido en la app.
  3. Los videos usan la miniatura de su enlace. "Cómo se hace" solo aparece si el ejercicio tiene video.
  4. Rutinas se ordena por fecha: hoy primero, luego la semana. El coach se muestra en cada fila y hay filtro por coach.
- **Consecuencias:** no se guarda imagen por sesión ni por ejercicio, así que hay menos almacenamiento, menos datos móviles y nada que moderar ahí. Hay que conseguir fotos con licencia para el juego de Hoy antes de lanzar.

## ADR-042 Rutinas con IA a partir de texto
- **Estado:** Aceptado por luis, 2026-12-23, salvo el modelo de IA, que se confirma con la prueba. **[luis]** = lo pidió luis; **[aceptada]** = propuesta de Claude que luis aceptó.
- **Contexto:** armar la rutina es lo más tardado para el coach. luis quiere que la escriba en lenguaje natural ("5x5 sentadilla al 80%, descanso 2 min, luego 4 rondas de 500 m remo + 20 wall balls") y la IA la arme.
- **Decisión:**
  1. **[luis]** Cada plan incluye una cantidad de usos de IA al mes. **[aceptada]** Gratis 3, Starter 15, Pro 40, Elite 100.
  2. **[aceptada]** La IA entrega un **borrador** en el editor normal. El coach lo revisa y lo guarda; nunca se guarda ni se asigna solo.
  3. **[luis]** Si un ejercicio no existe, se avisa, se muestran los similares y se ofrece crearlo; el coach pone el enlace de video. **[aceptada]** Hasta 3 similares. El video es opcional, se puede agregar después y la IA nunca inventa enlaces. El ejercicio nuevo queda solo en la biblioteca de ese coach. La IA sugiere tipo de registro y músculos, y el coach los confirma: sin músculos, el mapa corporal de esa sesión queda incompleto.
  4. **[luis]** La API de esta función solo tiene acceso a ciertas tablas, verifica al usuario y verifica que le queden usos **antes** de llamar a la IA.
  5. **[aceptada]** La IA no toca la base: recibe el texto y los nombres e ids de los ejercicios que ese coach puede ver, y devuelve datos con un formato fijo. Nunca recibe datos de atletas.
  6. **[aceptada]** Permisos de la API: lee y aparta el uso con la sesión del propio coach (aplica RLS). Para cerrar el uso emplea un rol de Postgres propio, `ai_drafts_api`, que solo puede ejecutar `training.finish_ai_draft`, sin permisos sobre tablas. **No usa `service_role`.**
  7. **[aceptada]** Un uso se descuenta solo al entregar un borrador. Si falla, no se descuenta, pero hay un máximo de intentos por día para que los fallos no cuesten sin límite.
  8. **[aceptada]** El mes es de calendario, en la zona horaria del coach, y los usos no se acumulan. Al subir de plan aplica el límite nuevo y se conservan los ya gastados. Al bajar, el límite cambia al terminar los 7 días de gracia.
  9. **[aceptada]** Un tope de gasto mensual global apaga la función sola; el editor manual sigue igual. Como segunda barrera, un límite de gasto en la cuenta del proveedor.
  10. **[aceptada]** Se construye después del editor manual, porque depende de él.
- **Relación con decisiones anteriores:**
  - **ADR-004** dice que las Edge Functions usan `service_role`, que puede leer y escribir todo. Eso contradice el acceso limitado del punto 4. luis aceptó una excepción solo para esta función (punto 6); en lo demás ADR-004 sigue igual.
  - **ADR-014** prohíbe precios y botones de compra en las apps. Al agotar los usos, la app solo dice cuántos usó y cuándo se renuevan; la invitación a subir de plan aparece únicamente en la web.
  - **ADR-021:** el plan Gratis tiene máximo 10 sesiones. Se revisa ese límite antes de llamar a la IA, para no gastar un uso en una rutina que no se podrá guardar.
- **Modelo de IA:** **[luis]** prefiere Claude como proveedor; duda entre Opus y Haiku. **[propuesta, sin confirmar]** Empezar con Claude Haiku 5.5 y usar Claude Opus 5.6 como referencia de calidad en una prueba de 30 a 50 textos reales de coaches. Si Haiku no alcanza, probar Claude Sonnet 5.6 antes que Opus (costos en `docs/requirements.md` §5).
- **Pendiente:** hacer esa prueba y confirmar el modelo; mencionar en el aviso de privacidad que el texto del coach se envía a un proveedor de IA.
- **Consecuencias:** nuevo costo variable por uso y nuevo proveedor externo. `CoachEntitlementsChanged` lleva también el límite de IA. El texto del coach no se guarda; el borrador se conserva 24 h por si se pierde la conexión.
- **Fuentes:** supabase.com/docs/guides/database/postgres/roles · supabase.com/docs/guides/troubleshooting/custom-role-inherits-privileges-that-were-not-explicitly-granted-ddaa1c · platform.claude.com/docs/en/build-with-claude/structured-outputs · platform.claude.com/docs/en/manage-claude/api-and-data-retention

## ADR-043 Origen del tenant, schemas expuestos y copia de la relación en identity
- **Estado:** Aceptado por luis, 2026-12-23.
- **Contexto:** el token lleva `tenant_id` (ADR-008), pero la organización vive en `coaching` y el hook en `identity`. Tampoco estaba definido cómo llaman las apps a los schemas propios, ni cómo ve un coach el nombre y la foto de sus atletas sin que `identity` lea `roster`.
- **Decisión:**
  1. `identity` genera el `tenant_id` al dar el rol de coach, lo guarda en `identity.user_roles` y lo envía en `CoachRoleGranted`. `coaching` crea la organización con ese mismo id.
  2. La API expone los schemas de los módulos. `ops` y `audit` no se exponen; la versión mínima de la app se lee y se cambia con funciones en `public`.
  3. `identity` tendrá una copia local de la relación coach–atleta, alimentada por eventos de `roster`.
- **Consecuencias:** el coach tiene su `tenant_id` en cuanto renueva el token. `outbox` e `inbox` viven en schemas expuestos: van con RLS sin policies, sin grants y con prueba obligatoria. Los gyms con varios coaches podrán compartir `tenant_id`.

## ADR-044 Contacto del coach aparte, baja del directorio y reglas del dispatcher
- **Estado:** Aceptado por luis, 2026-12-23 (puntos 1 a 3). El punto 4 es detalle técnico de ADR-004.
- **Contexto:** `coach_profiles` mezclaba datos públicos con privados, y RLS protege filas, no columnas. ADR-036 solo definía quién ve el WhatsApp. Tampoco estaba dicho qué pasa en el directorio al desactivar a un coach.
- **Decisión:**
  1. Los datos de contacto viven en `coaching.coach_contacts`. Los demás los reciben por `coaching.get_coach_contact`, con límite de 100 consultas por hora y usuario.
  2. Correo y enlace de agenda siguen el mismo ajuste que el WhatsApp (`contact_visibility`; reemplaza a `whatsapp_visibility`). El enlace de videollamada lo ven solo los atletas activos del coach. `public` se abre a todos solo si el coach está `listed`.
  3. Al desactivar a un coach, `coaching` lo quita del directorio. Si regresa, el admin lo vuelve a aprobar.
  4. El dispatcher corre cada 10 segundos. Un evento que falla se reintenta a 1, 4, 9 y 16 minutos de creado; al quinto fallo queda `dead`. Un evento sin handler se queda en `pending`.
- **Consecuencias:** un error en el directorio no expone teléfonos. El perfil del coach aparece unos segundos después de `become_coach`, y la app debe mostrar esa espera.

## ADR-045 Invitaciones, solicitudes y relación coach-atleta
- **Estado:** Aceptado por luis, 2026-12-23.
- **Contexto:** los documentos no definían cómo vence un código, qué pasa tras un rechazo, el límite antes de que exista `billing`, ni qué ocurre con las relaciones de una cuenta desactivada.
- **Decisión:**
  1. Un código por atleta, de un solo uso, que vence a los 7 días y se puede cancelar. Así el coach controla a quién invita. Reemplaza los códigos con varios usos.
  2. Quien encuentra a un coach en el directorio puede mandarle una solicitud, y escribirle por WhatsApp si el coach lo muestra. Solo una solicitud abierta por coach. Tras un rechazo puede pedir de nuevo de inmediato, con máximo 10 solicitudes al día por persona. A un coach fuera del directorio solo se entra con código.
  3. Todo coach empieza en Gratis con 3 atletas (se mantiene ADR-021) hasta que `billing` cambie sus límites.
  4. Un coach puede ser su propio atleta y ocupa un lugar.
  5. Al desactivar una cuenta terminan sus relaciones, se cancelan sus códigos y se cierran sus solicitudes. Si regresa, se conecta de nuevo.
  6. El coach ve nombre, foto y WhatsApp de sus atletas activos y congelados; de quien le manda una solicitud, solo nombre y foto mientras esté abierta.
- **Consecuencias:** un código equivocado devuelve `invalid_code` en vez de un error, para que los intentos cuenten (máximo 10 por hora). Los eventos de la relación llevan `version`, para que uno viejo que llega tarde no devuelva accesos ya quitados.

## ADR-046 Catálogo de ejercicios, músculos y formatos
- **Estado:** Aceptado por luis, 2026-12-23. Reemplaza de ADR-026 la regla "código del músculo = región del SVG".
- **Contexto:** el diseño tenía 11 zonas del cuerpo y luis pidió todos los músculos. La arquitectura guardaba en el ejercicio qué se registra (`tracking`), y luis aclaró que eso es de la rutina.
- **Decisión:**
  1. Un ejercicio dice qué es: nombre, grupo, músculos, material, video y notas. Series, reps, kilos y tiempos van en la rutina. Se quitan `tracking` y `discipline_code` del ejercicio.
  2. 44 músculos (`training.muscles`), cada uno dentro de una de 15 zonas (`training.body_regions`). El código de la zona es el id del SVG. Un dibujo no puede mostrar bien 44 músculos, así que el mapa enciende zonas y el detalle dice el músculo.
  3. 9 grupos para filtrar: Pierna, Pecho, Espalda, Hombros, Brazos, Abdomen, Completo, Cardio y Movilidad.
  4. Cada coach tiene su propio catálogo. Afondo da además una biblioteca gratis que el coach puede apagar, o copiar ejercicio por ejercicio a la suya. La copia guarda de cuál salió.
  5. 35 formatos de Afondo sobre 6 tipos de bloque (`sets`, `amrap`, `emom`, `for_time`, `intervals`, `free`). El coach elige cuáles ocupa y crea los suyos, que solo ve su cuenta.
  6. Al año de archivado, lo del coach se borra de verdad (tarea diaria `purge-archived-catalog`), salvo que una rutina todavía lo use. Lo de Afondo no se borra solo.
  7. Los ejercicios de Afondo se cargan después, con los videos de la marca.
- **Consecuencias:** faltan por dibujar 4 zonas en el SVG: cuello, antebrazos, cadera y espinillas. El botón dirá "Borrar" y avisará qué rutinas usan el ejercicio, pero por dentro se archiva; el aviso se construye con las rutinas. Esa misma migración debe hacer que `training.purge_archived()` se salte lo que use una rutina. Los resultados del atleta guardan el nombre del ejercicio en su snapshot, así que no dependen de que exista. Topes por coach: 500 ejercicios en uso (2000 contando archivados) y 200 formatos contando archivados. El atleta aún no ve los ejercicios propios de su coach: le llegarán dentro de la rutina asignada.

## ADR-047 Rutinas: plantillas, guardado, versiones, límite y borrado a 30 días
- **Estado:** Aceptado por luis, 2026-12-23. Reemplaza de ADR-046 el plazo de borrado (1 año), quita `is_template` del diseño y cambia el autoguardado de ADR-010 por un botón.
- **Contexto:** la pantalla del constructor tenía un botón "Guardar" y ADR-010 hablaba de autoguardado. Faltaba definir cómo se cuentan las rutinas, cómo se adapta una a un atleta y cuánto dura lo borrado.
- **Decisión:**
  1. Toda rutina guardada es una plantilla. Al asignar, el coach puede cambiarla para ese atleta y ese día: los cambios viven en la copia de `delivery` y la plantilla no se toca.
  2. La rutina cambia solo con el botón "Guardar", para que un error no se guarde solo. Mientras edita, la app conserva un borrador en el dispositivo por si se cierra la página, y ofrece "Deshacer" y "Descartar cambios".
  3. Se conservan las 10 versiones anteriores a la guardada, visibles solo para el coach, para regresar aunque ya haya guardado. Cada guardado sube `version`; si otro dispositivo guardó antes, el segundo recibe un aviso (409) en vez de borrar cambios ajenos.
  4. El límite del plan cuenta las rutinas sin borrar. Gratis: 10. Recuperar o copiar también lo respeta. Al bajar de plan se conservan y se pueden editar, pero no crear más.
  5. Rutinas, ejercicios y formatos borrados se recuperan durante 30 días y luego se borran de verdad. Un ejercicio o formato que todavía usa una rutina, o una de sus versiones guardadas, no se borra.
  6. El id de la rutina lo genera la app, para que un reintento no cree dos.
  7. Quien puede ver una rutina recibe sus ejercicios por `training.get_workout()`, aunque sean propios del coach. La biblioteca del coach sigue cerrada.
- **Consecuencias:** topes técnicos por rutina: 20 bloques, 40 elementos por bloque y 100 KB. Contando las borradas, 10 veces el límite del plan, y 2000 como máximo en los planes "ilimitados". No se emite `WorkoutUpdated`: ningún módulo lo necesita. Falta que el admin pueda despublicar una rutina suelta; por ahora puede sacar al coach del directorio.

## ADR-048 Asignaciones: copias compartidas, ajustes y calendario
- **Estado:** Aceptado por luis, 2026-12-23. Precisa ADR-010 y ADR-027, y reemplaza ADR-016.
- **Contexto:** faltaba definir cuántas rutinas caben por día, si lo asignado se puede cambiar y qué pasa cuando el atleta no la hace ese día. Guardar una copia completa por fecha repetía los mismos datos muchas veces.
- **Decisión:**
  1. Plantilla y asignación son cosas distintas: cambiar o borrar la plantilla nunca toca lo asignado.
  2. Lo asignado se puede cambiar completo (pesos, ejercicios, orden, secciones, título, notas) hasta que el atleta la empieza. La plantilla no se toca.
  3. La copia (`delivery.snapshots`) nunca se modifica. Ajustar crea otra copia y la asignación apunta a ella. Asignaciones iguales comparten la misma copia.
  4. Si el atleta empezó sin señal con la copia anterior a un ajuste, vale la que él vio. Se recuerdan hasta 10 copias anteriores por asignación.
  5. Hasta 3 rutinas por día, por atleta y por coach. Se asigna desde hoy y hasta un año.
  6. El atleta puede hacerla otro día; queda la fecha real y el calendario no se mueve. Lo que ya pasó no se mueve ni se quita, para no alterar el cumplimiento.
  7. Los cambios del calendario se envían juntos en `delivery.apply_calendar_changes()`, hasta 500: se aplican todos o ninguno. Repetir semana copia lo asignado, con sus ajustes.
  8. Al terminar la relación se borran todas las rutinas puestas a ese atleta, para los dos, y no se restauran si regresa. Pedido por luis: evita rotar atletas en el plan Gratis y guardar datos de quien ya se fue.
  9. El atleta conserva lo que anotó (rutina, fecha, ejercicio, series, reps y kilos), sin la rutina, videos ni notas del coach. Son datos suyos. El coach ya no los ve.
  10. Un atleta congelado queda en pausa: no ve ninguna rutina, ni las que ya hizo, porque podría repetirlas; solo ve lo que anotó. Todo reaparece si el coach sube de plan. Evita pagar un mes, asignar un año y volver a Gratis. El coach puede quitarle rutinas, pero no asignar ni ajustar.
  11. A los 30 días se borra lo quitado y las copias que nadie usa.
- **Consecuencias:** en la parte 2, los registros del atleta guardan su propio título y nombres de ejercicio, y no dependen de que la asignación exista; también deben aceptar lo que se hizo sin señal antes de terminar la relación. La app debe avisar antes de terminar una relación, porque no se puede deshacer. "No la hizo" no se guarda: se deduce de la fecha. "Hoy" tiene un día de margen en el servidor por las zonas horarias; la fecha exacta la cuida la app.

## ADR-049 Resultados: registros del atleta y 1RM que viaja con él
- **Estado:** Aceptado por luis, 2026-12-23. Precisa ADR-012, ADR-031 y ADR-048; reemplaza de ADR-026 la tabla `log_muscle_feedback`.
- **Contexto:** faltaba definir qué cuenta como hecha, qué ve un coach nuevo o uno que recupera a un atleta, y cómo pasa el 1RM entre coaches si cada uno crea sus propios ejercicios.
- **Decisión:**
  1. El registro es del atleta y no depende de la asignación: guarda título, ejercicios hechos, series, marcas, esfuerzo, nota y mapa corporal. No guarda lo que pidió el coach ni sus videos o notas.
  2. Una rutina a medias cuenta como hecha y muestra el avance ("3 de 5 ejercicios").
  3. Editar y borrar: 7 días desde que la hizo. Editar no alarga el plazo. Al borrar, la rutina vuelve a quedar pendiente.
  4. Un coach solo ve lo hecho con él en la relación actual (`shared`). Al terminar deja de verlo y no regresa, aunque el atleta vuelva.
  5. El 1RM es del atleta: lo ven todos sus coaches actuales, con nombre, kilos y fecha, también los anteriores. Un coach no se entera de quién puso los de otro.
  6. Cada 1RM se liga a un ejercicio. Si el nuevo coach tiene uno del mismo ejercicio de Afondo (`base_exercise_id`) o con el mismo nombre, la app propone usarlo y el atleta o el coach confirma. Nunca pasa solo.
  7. Un 1RM nuevo se propone al terminar, con la fórmula de Epley (kilos × (1 + reps / 30)), en series de 1 a 10 reps con peso total, redondeado hacia abajo a 2.5 kg. Se guarda solo si el atleta acepta. El cálculo lo hace la app, para que funcione sin señal.
  8. Sin señal: se envía el registro completo en `delivery.save_workout_log()`. Reenviar no duplica. Si mientras tanto el coach la quitó o congeló al atleta, entra igual. Si la relación terminó, se guarda solo para el atleta.
  9. Sin coach, el atleta solo ve: conserva todo, pero no anota resultados ni 1RM nuevos. La app se lo dice: "Podrás anotar cuando entrenes con un coach". Sí entra lo que hizo sin señal antes de terminar, y puede corregir o borrar lo de sus últimos 7 días. Un congelado sí tiene coach.
  10. El mapa corporal se marca por zona (15) y vive en el registro (`felt`), sin tabla aparte.
- **Consecuencias:** las rutinas gratis de la vitrina dicen "Se guarda en tu historial"; al construirlas hay que decidir si alguien sin coach puede registrarlas. No hay forma de restaurar para un coach el historial de un atleta que regresa. Compartir historial con un coach nuevo, si se pide, será una decisión del atleta en otro ADR. El análisis del coach (`athlete_week_stats`, ADR-034) va en la siguiente migración y se alimenta de `WorkoutCompleted`, `WorkoutLogEdited` y `WorkoutLogDeleted`. Dos teléfonos que registran la misma rutina: entra el primero.

## ADR-050 Análisis del coach calculado al momento
- **Estado:** Aceptado por luis, 2026-12-28. Reemplaza de ADR-034 la proyección `athlete_week_stats` y los límites fijos de "Necesita atención".
- **Contexto:** ADR-034 pedía una tabla de totales actualizada por eventos. Mover, quitar, editar, borrar o terminar la relación obliga a corregir esos totales; si una corrección falla, el resumen queda mal sin avisar.
- **Decisión:**
  1. `delivery.get_analysis(semanas)` cuenta las asignaciones y registros reales en cada consulta, con los permisos de quien la llama (RLS). Sin tabla de totales, sin eventos.
  2. Periodos de 4 o 12 semanas cerradas, de lunes a domingo, en la zona horaria del coach. Con 4 semanas se compara contra las 4 anteriores.
  3. Una rutina hecha otro día cuenta como hecha en la semana en que estaba asignada.
  4. Solo cuentan los atletas activos de hoy. Quien se fue o está congelado sale del análisis, también de las semanas pasadas.
  5. "Necesita atención" es al día de hoy. Cada coach cambia o apaga sus límites (`delivery.attention_settings`). Iniciales: 2 faltas seguidas, 7 días sin entrenar, sin rutinas esta semana, y esfuerzo de 9 o más 2 veces seguidas. Hoy no cuenta como falta. Quien nunca ha entrenado se cuenta desde su primera rutina.
- **Medido, 12 semanas:** en FondoApp, 200 atletas y 12,000 rutinas, unos 160 ms. En local, 200 atletas, 80 a 106 ms; 1,000 atletas, unos 390 ms.
- **Consecuencias:** si para un coach pasa de 500 ms, se agrega la tabla de totales y se llena con los datos existentes, sin cambiar las pantallas. El diseño necesita una pantalla nueva para los límites de atención.

## ADR-051 Prueba de 30 días en lugar de plan Gratis, cortesías, congelar atletas y códigos de recomendación
- **Estado:** Aceptado por luis, 2026-12-28. Precisa ADR-014. Reemplaza el plan Gratis de ADR-021, el punto 3 de ADR-045 y los 7 días de gracia al cancelar.
- **Contexto:** con un plan Gratis permanente, un coach puede abrir varias cuentas y entrenar a más gente sin pagar nunca. Además nada cambiaba todavía el plan de un coach, y faltaba definir quién queda activo al bajar y cómo dar descuentos sin que alguien pague siempre con cupón.
- **Decisión, planes y congelar (migración 9):**
  1. No hay plan Gratis. Los planes son Starter, Pro y Elite. Un coach nuevo está "sin plan" hasta que empieza su prueba, paga o el admin le regala un plan.
  2. Sin plan solo ve: sus atletas quedan congelados y no asigna, crea, edita rutinas ni invita. No se borra nada. Al pagar vuelven los mismos atletas que tenía activos.
  3. Al bajar entre planes de pago siguen activos los que el coach eligió antes y, si no eligió, los más recientes. El resto se congela.
  4. Si bajó sin haber elegido, tiene 7 días para elegir, una sola vez. Después solo entra un congelado cuando un activo termina la relación o sube de plan. Así no se rotan atletas para pagar menos.
  5. Al subir de plan nadie pierde su lugar y se descongelan los que quepan.
  6. El admin puede regalar un plan con fecha de fin (máximo 2 años), sin tarjeta. La nota interna solo la ve el admin.
- **Decisión, prueba y cobro (parte 2, con Stripe):**
  7. Prueba de 30 días, con tarjeta, en la web. Una por cuenta y una por tarjeta. Tiene los límites de Starter (15 atletas) y 0 rutinas con IA.
  8. Al terminar se cobra Starter mensual. Si antes sube a Pro o Elite, paga en ese momento y termina la prueba.
  9. Si el primer cobro falla, queda sin plan al momento. Los 7 días de gracia son solo para quien ya pagó alguna vez.
  10. Cancelar: conserva el acceso hasta el fin de la prueba o de lo pagado, sin días extra.
  11. Antes de empezar se muestran monto, periodicidad y fecha del cobro, y el coach acepta. Se avisa por correo al menos 5 días naturales antes de que termine la prueba y de cada renovación, con la forma de cancelar (artículo 76 Bis de la LFPC, fracciones VIII y IX, DOF 12-dic-2025). El decreto no menciona las pruebas; se aplica igual.
  12. Subir de plan aplica al momento y se paga la diferencia. Bajar aplica al terminar lo pagado. Sin devoluciones.
  13. Los códigos de recomendación los crea el admin y dicen de quién son, aunque esa persona no tenga cuenta. Tienen máximo de usos y vencimiento. Sirven solo en la primera compra, una vez por coach, y descuentan solo ese primer pago.
  14. La recomendación se cuenta con ese primer pago, una sola vez, y guarda su monto. Empezar la prueba no cuenta. No hay recompensa automática.
- **Consecuencias:** nadie puede usar la app como coach sin tarjeta hasta que exista la parte 2, salvo con un plan regalado. Pedir tarjeta traerá menos registros. Alguien con otra cuenta y otra tarjeta puede repetir la prueba, pero tiene que rehacer todo. `billing` avisa con `CoachEntitlementsChanged`; `roster` y `training` guardan su copia con `version`, para que un evento viejo no pise a uno nuevo. Las cortesías vencidas se cierran cada hora. Falta confirmar con un asesor cómo aplica la LFPC a los coaches.

## ADR-052 Cobro con Stripe: pantallas propias, avisos, tarjeta repetida y contracargos
- **Estado:** Aceptado por luis, 2026-12-28. Completa ADR-051 y precisa ADR-014.
- **Contexto:** faltaba decidir dónde administra el coach su suscripción, qué pasa con una tarjeta que ya tuvo prueba y qué pasa con un contracargo. Además, Stripe no garantiza el orden de sus avisos, y un descuento de una sola vez se gasta en la primera factura, que en una prueba es de $0.
- **Decisión:**
  1. Cambiar de plan, cancelar y ver recibos se hace en pantallas de Afondo. Solo la tarjeta se captura en el componente de Stripe, así que sus datos nunca pasan por Afondo. Se acepta únicamente tarjeta.
  2. Antes de pagar se muestra una cotización y se guarda lo aceptado en `billing.consents`: monto, descuento, periodicidad, fecha del cobro y versión de los términos. Si el precio cambió desde que lo vio, no se cobra.
  3. Una prueba por cuenta y una por tarjeta, reconocida por la huella que da Stripe. Si se repite, se cancela sin cobrar, se explica el motivo y puede pagar desde ese día. Varios coaches con la misma tarjeta solo tienen una prueba entre todos.
  4. Contracargo: queda sin plan al momento, se cancela en Stripe y no puede contratar de nuevo hasta que el admin lo permita o el banco resuelva a favor de Afondo. El mensaje dice qué pasó: "Tu banco nos regresó el cobro de MX$249 del 3 de marzo porque se reportó como no reconocido. Por eso tu cuenta quedó sin plan. Escríbenos para resolverlo".
  5. Un cobro rechazado se explica aparte: "Tu banco rechazó el cobro. Revisa tu tarjeta", con la fecha en que termina la gracia si la tiene.
  6. El webhook solo guarda el aviso y responde 200. Un worker pide a Stripe el estado actual y lo guarda, sin confiar en el contenido ni en el orden de los avisos. Si algo falla, reintenta hasta 8 veces. Cada minuto revisa pendientes.
  7. El código de recomendación se guarda al aceptar y se aplica en Stripe ya empezada la prueba. Se confirma en modo de prueba antes de cobrar de verdad.
  8. Subir de plan o pasar a anual aplica al momento. Bajar o pasar a mensual, al terminar lo pagado. Con un cobro pendiente no se cambia de plan.
  9. Entre un plan regalado y uno pagado gana el de más atletas. Al desactivar una cuenta se cancela su suscripción.
  10. Los recordatorios de fin de prueba y de renovación los manda Stripe hasta que exista `notifications`. Antes de activar cobros reales hay que confirmar que el de renovación salga al menos 5 días naturales antes.
- **Consecuencias:** `service_role` solo ejecuta las funciones que usa el worker, no lee ni escribe tablas. Los movimientos no se editan ni se borran, así que un coach con pagos no se puede borrar de la base, solo desactivar. Al terminar la prueba, Stripe marca la suscripción como activa cerca de una hora antes de intentar el cobro; si falla, el plan se quita al recibir el aviso.

## ADR-053 Vitrina del coach: quién aparece, rutinas gratis, moderación y bloqueos
- **Estado:** Aceptado por luis, 2026-12-28. Precisa ADR-015, ADR-030, ADR-033 y ADR-047. Cambia el punto 9 de ADR-049 solo para rutinas sueltas y gratis.
- **Contexto:** faltaba decidir si un coach sin plan aparece en Explorar, si alguien sin coach puede guardar una rutina gratis, y qué pasa cuando el admin quita algo. Además, la regla 1.2 de la App Store pide que una app con contenido de usuarios permita reportarlo y bloquear a quien lo publica.
- **Decisión:**
  1. En Explorar aparece quien está aprobado por el admin **y** tiene plan. Sin plan se ocultan su perfil y su contenido público; al pagar vuelven solos, sin otra aprobación. `CoachListed` y `CoachUnlisted` significan "se ve" y "no se ve".
  2. El coach pide aprobación con `request_listing()`, con nombre, enlace, descripción y lo que entrena. El admin aprueba o rechaza con motivo, y puede volver a pedirla (3 por día).
  3. Cualquier persona con sesión guarda completa una rutina gratis, aunque no tenga coach. El resultado es solo suyo: ningún coach lo ve. Sin coach sigue sin poder guardar rutinas inventadas ni 1RM.
  4. Lo mismo vale para las rutinas que un coach comparte "solo con mis atletas": se guardan y las ve solo el atleta. Lo que el coach ve es lo que asigna.
  5. El admin quita un video, consejo o rutina con motivo. Sale de Explorar, los atletas del coach lo siguen viendo, el coach lee el motivo y puede corregirlo, pero solo el admin lo devuelve.
  6. Reportar un coach, contenido o rutina, y bloquear a un coach. El coach no se entera de quién reportó ni de quién bloqueó. No se puede bloquear al coach con el que se entrena.
  7. Certificaciones: nombre, institución y año son públicos junto con el perfil; el archivo solo lo abren el coach y el admin. La foto del coach es pública.
  8. Límites: 300 videos y consejos y 20 certificaciones por coach. Lo borrado se recupera durante 30 días.
  9. Fuera por ahora: servicios con precio y galería de fotos.
- **Consecuencias:** un coach podría atender gente fuera de su límite con rutinas públicas, pero no ve sus resultados ni puede darles una fecha. Riesgo aceptado: el admin elige qué coaches aparecen. Una rutina gratis hecha sin señal no entra si al sincronizar ya no está disponible. La app borra el archivo de una certificación antes que su registro; al revés, el archivo queda huérfano. Vender programas de Afondo (por ejemplo, abdomen en 5 semanas) queda para después del MVP y en otro ADR.

## ADR-054 Citas: qué pasa al terminar o congelar, cancelar tarde y gente nueva
- **Estado:** Aceptado por luis, 2026-12-28. Precisa ADR-037, ADR-038 y ADR-039.
- **Contexto:** faltaba decidir qué pasa con las citas ya puestas cuando cambia la relación o el plan, qué puede hacer el atleta fuera de plazo, y cómo evitar que un coach atienda por citas a gente que no cuenta en su plan.
- **Decisión:**
  1. Al terminar la relación se cancelan sus citas futuras. Si el atleta queda congelado o el coach sin plan, las citas puestas siguen en pie, pero no se agendan ni se mueven; los dos pueden cancelar.
  2. Fuera del plazo del coach, el atleta puede cancelar pero no cambiar. La cancelación se marca como tardía y cuenta en su límite.
  3. Una persona que no es atleta del coach puede tener una sola cita con ese coach, en un tipo abierto a gente nueva, si el coach aparece en Explorar (aprobado y con plan). Si no aparece, solo sus atletas activos ven sus tipos y horas libres y piden cita. Si se rechaza, vence o se cancela a tiempo, puede pedir otra.
  4. El coach puede agendar fuera de sus horarios y repetir hasta 26 semanas, pero no encimar dos citas. Si una semana de la serie choca, no se guarda ninguna.
  5. Si el coach mueve una cita, el atleta tiene que confirmarla otra vez. El atleta no mueve las que el coach agendó sin tipo; se lo pide.
  6. Quien reserva sin ser atleta deja ver su nombre y foto a ese coach. Con una cita aceptada ve la dirección o el enlace, hasta que termina.
  7. Google Calendar entra en este módulo, en su propia migración. Los recordatorios de ADR-038 se construyen con `notifications`, que es quien los envía. Se calculan al revisar las citas próximas, sin tabla de recordatorios por enviar.
- **Consecuencias:** toda escritura en la agenda bloquea la fila del coach en `scheduling.coaches`; las reservas de un mismo coach se forman una tras otra. El coach conserva la lista de citas con quien ya se fue. No se registra si alguien faltó.

## ADR-055 Avisos: qué llega al teléfono, qué por correo y la prueba de los cobros
- **Estado:** Aceptado por luis, 2026-12-28. Precisa ADR-038. Reemplaza el punto 10 de ADR-052.
- **Contexto:** faltaba decidir qué suena en el teléfono, qué se manda por correo y quién avisa de los cobros. El plan gratis de Resend permite 100 correos al día en toda la plataforma, y alguien podría crear cuentas para gastarlos.
- **Decisión:**
  1. El coach elige qué avisos suenan, los suyos y los de sus atletas, y cuánto antes se recuerda una cita: 1, 2, 3, 6 o 12 horas. "Rutina terminada" viene apagado; lo demás, encendido. Los push de rutinas y solicitudes pasan al MVP.
  2. Cada persona silencia los suyos. Que el coach agende, acepte, cambie o cancele una cita llega siempre.
  3. Todo aviso queda en la lista dentro de Afondo durante 90 días, suene o no. El admin lee los de todos para dar soporte, menos los de citas, que siguen privadas (ADR-054).
  4. Por correo solo van el recordatorio de cita del atleta y los próximos cobros. Un cambio o una cancelación no se manda por correo.
  5. Contra el abuso: un correo de recordatorio por persona al día, solo a correos confirmados, y máximo 80 al día en toda la plataforma. Los 20 restantes quedan para cobros, que además salen primero. Al teléfono, máximo 50 avisos por persona al día.
  6. Afondo avisa al coach 7 días antes de que termine la prueba y de cada renovación, con monto, fecha y cómo cancelar. Si cambia de plan, sale otro aviso con el dato nuevo. Se reintenta por varios días.
  7. `notifications.charge_notices` guarda a qué correo se mandó, el texto exacto, cuándo salió y si llegó o rebotó. Una vez enviado no se edita ni se borra. Lo leen el coach y el admin.
  8. Poner varias rutinas de una vez, o una serie de citas, es un solo aviso.
  9. Los correos son HTML escrito en la Edge Function, sin React Email: son dos.
- **Consecuencias:** quien no tenga la app no se entera de una cancelación hasta que entre a la web o se lo digan. Con más de 80 recordatorios al día, los que sobran no salen por correo; ahí toca el plan de pago. Hay que apagar los recordatorios de Stripe para no mandar doble. Los eventos anteriores a este módulo se cierran sin avisar. El texto guardado contiene datos personales: el aviso de privacidad debe decir cuánto se conserva.

## ADR-056 Panel web: cómo se entra y qué ve el atleta
- **Estado:** Aceptado por luis, 2026-12-28. Precisa ADR-055 (sus consecuencias) y ADR-008.
- **Contexto:** al construir el panel había que decidir el acceso y qué hace un atleta que entra a la web.
- **Decisión:**
  1. Se entra con correo y contraseña, con correo confirmado. Google se agrega antes de abrir al público, junto con Google Calendar.
  2. La web es solo para coaches y admin. El atleta que entra solo ve "Baja la app": ahí no puede ver sus avisos ni sus citas.
  3. Quien activa la verificación en dos pasos no abre ninguna página hasta poner su código. Para el admin es obligatoria, y la base también la exige.
- **Consecuencias:** quien no tenga la app no se entera de una cancelación hasta instalarla o hasta que se lo digan. El botón "Ver mi cita" del correo lleva a "Baja la app". Para los coaches, los dos pasos se piden en la web, pero la base todavía no los exige.

## ADR-057 Precios a la vista y prueba de que se aceptaron los términos
- **Estado:** Aceptado por luis, 2026-12-28. Reemplaza de ADR-007 dos partes: "`anon` revocado en todo" y "la landing es estática sin acceso a la base". Lo demás de ADR-007 sigue igual.
- **Contexto:** el diseño de la página de inicio muestra los precios. Escribirlos en el código rompe la regla 8 y alguien podría ver un precio y pagar otro. Además, la aceptación de los términos quedaba en datos que la propia persona puede editar.
- **Decisión:**
  1. `public.get_public_prices()` es la única función que `anon` ejecuta. Devuelve código, nombre, tope de atletas y precio mensual y anual de los planes activos. Nada más. `anon` sigue sin acceso a ninguna tabla.
  2. La página de inicio la llama desde el servidor y guarda el resultado una hora.
  3. `identity.terms_acceptances` guarda quién aceptó, qué versión y cuándo. La escribe la base al crear la cuenta, con su propia hora. No se edita ni se borra. La leen la persona y el admin.
  4. El plan Gratis del diseño ya no existe (ADR-051 en adelante): se muestran tres planes con 30 días de prueba.
- **Consecuencias:** un cambio de precio tarda hasta una hora en verse en la página. Las cuentas anteriores no tienen registro de aceptación. Al entrar con Google y desde la app falta pedir la aceptación. El aviso de privacidad debe decir cuánto se conserva este registro.

## ADR-058 Los tres planes se pueden contratar desde el inicio
- **Estado:** Aceptado por luis, 2026-12-29. Reemplaza de ADR-051 el punto 7 (solo se podía empezar con la prueba) y precisa el punto 4 de ADR-057: los 30 días gratis son solo de Starter mensual.
- **Contexto:** un coach nuevo solo tenía botón en Starter. Quien ya lleva 30 atletas necesita Pro desde el primer día y no encontraba cómo pagarlo.
- **Decisión:**
  1. Starter mensual empieza con 30 días de prueba, con tarjeta, como hasta ahora.
  2. Pro, Elite y cualquier plan anual se pagan el mismo día, sin prueba. El código de recomendación aplica a ese pago.
  3. Quien empieza pagando ya no tiene prueba después. La pantalla lo dice antes de elegir.
- **Consecuencias:** entra dinero antes, pero algunos coaches con muchos atletas pueden irse sin probar. La base decide si hay prueba en `billing.quote_for`; la web solo lo muestra.

## ADR-059 Los precios pueden cambiar, con 2 meses de aviso
- **Estado:** Aceptado por luis, 2026-12-29. Completa ADR-051 y ADR-052.
- **Contexto:** el coach acepta un cobro automático de cierto monto "hasta que cancele". Sin decir que puede cambiar, parecía un precio fijo para siempre.
- **Decisión:**
  1. Los términos y el texto que se acepta al contratar o cambiar de plan dicen que el precio puede cambiar y que se avisa por correo al menos 2 meses antes.
  2. El precio nuevo aplica en la primera renovación después de esa fecha. Lo ya pagado no cambia. Quien no quiera seguir cancela antes.
- **Consecuencias:** una suscripción abierta conserva su precio de Stripe hasta que se construyan el aviso y el cambio. Ningún precio se sube a quien ya paga antes de tenerlos. Falta que lo revise un abogado.

## ADR-060 Reglas legales: precio nuevo con aceptación, 18 años, devoluciones y cuánto se guarda
- **Estado:** Aceptado por luis, 2026-12-29. Reemplaza el punto 2 de ADR-059 (el precio nuevo se cobraba si no cancelaba) y precisa el punto 12 de ADR-051 ("sin devoluciones").
- **Contexto:** la Ley Federal de Protección al Consumidor anula las cláusulas que dejan al proveedor cambiar el contrato por su cuenta o librarse de su responsabilidad (art. 90), pide consentimiento expreso para los cobros automáticos (art. 76 Bis) y da una compensación mínima de 20% si el servicio falla por culpa del proveedor (arts. 92 Bis y 92 Ter). Los textos no lo respetaban.
- **Decisión:**
  1. El precio nuevo se avisa por correo al menos 2 meses antes y solo se cobra si el coach lo acepta. Si no responde, su suscripción termina al final de lo pagado.
  2. Afondo es para mayores de 18 años, coaches y atletas. Se declara al crear la cuenta.
  3. Se devuelve por cobros equivocados, por cobrar después de cancelar y por fallas nuestras. No por cambiar de opinión.
  4. Aceptaciones, cobros y avisos de cobro se guardan 10 años desde que termina la relación (Código de Comercio, art. 49).
- **Consecuencias:** algunos coaches se irán solo por no contestar el aviso. Coaches de equipos juveniles no pueden usar Afondo con sus atletas. Lo que los textos prometen y aún no existe está en `docs/pruebas-pendientes.md`, "Lo que prometen los textos legales": nada de eso se abre al público sin construirse. Los textos no los ha revisado un abogado.

## ADR-061 Pagar en pantallas de Afondo, con los campos de Stripe
- **Estado:** Aceptado por luis, 2026-12-29. Precisa el punto 1 de ADR-052: la tarjeta se capturaba en una página de Stripe dentro de un cuadro.
- **Contexto:** esa página no usaba la letra, los colores ni los estados de Afondo, y al terminar no había pantalla de confirmación.
- **Decisión:**
  1. Se paga en `/plan/pagar`: primero se revisa y acepta, después se pone la tarjeta. `/plan/tarjeta` cambia la tarjeta y `/plan/listo` confirma.
  2. Solo los campos de la tarjeta son de Stripe (Payment Element sobre Checkout Sessions, `ui_mode: 'elements'`). Los datos de la tarjeta siguen sin pasar por Afondo.
  3. Antes de cobrar se compara el total de Stripe con el que se aceptó. Si no coincide, no se cobra.
  4. `/plan/listo` no da nada por pagado: espera a que la base tenga la suscripción. Si tarda más de un minuto, pide no volver a pagar.
- **Consecuencias:** la pantalla y la Edge Function `billing` se publican juntas: una versión nueva con la otra vieja no deja pagar, aunque tampoco cobra.

## ADR-062 Importar y exportar datos
- **Estado:** Aceptado por luis, 2026-12-29.
- **Contexto:** un coach que llega a Afondo ya tiene sus ejercicios y rutinas en Excel, y la ley le da derecho a una copia de sus datos.
- **Decisión:**
  1. Se importan ejercicios, rutinas, lista de atletas y marcas anteriores, desde Excel o CSV y con plantilla. Siempre hay una revisión antes de guardar, con el motivo de cada fila que no entra.
  2. Ejercicios y rutinas usan los mismos RPC que los formularios: mismas reglas y límites, sin permisos nuevos. Una rutina con una fila mal no entra.
  3. La lista de atletas solo manda invitaciones: cada quien crea su cuenta y acepta. Las marcas anteriores son del atleta y las acepta él. Las dos van en una migración aparte.
  4. La copia de datos es un Excel que se arma en el navegador con la sesión del coach (RLS decide). Incluye lo suyo y los resultados de sus atletas activos; de los congelados, solo el nombre.
  5. Los archivos se leen y escriben sin librerías, con límite de 2 MB.
- **Consecuencias:** si se va la señal a medio importar, quedan los que ya entraron y se avisa cuáles faltaron; al repetir el archivo no se duplican. El Excel descargado tiene datos de atletas y queda bajo cuidado del coach.

## ADR-063 El servidor web comprueba la firma de la sesión
- **Estado:** Aceptado por luis, 2026-12-29. Ajusta `docs/auth-jwt-y-renderizado.md` §3 (proxy con `getSession()` y `jwtDecode`).
- **Contexto:** con una cookie falsificada la base no entregaba datos, pero se pintaba el panel vacío, incluido el de admin. Y el proxy leía de la cookie si la cuenta tiene dos pasos: editándola se saltaba la pantalla del código.
- **Decisión:**
  1. El proxy y las lecturas del servidor usan `getClaims()`, que comprueba la firma ES256 con la llave pública guardada en memoria.
  2. Si la sesión no ha pasado por el segundo paso, se le pregunta a Supabase una vez por token si le falta. Sin respuesta, no se abre.
  3. `readClaims` (sin comprobar) queda solo para el navegador.
- **Consecuencias:** la primera página con cada token tarda unos 150 a 200 ms más; las demás, igual que antes. Una sesión cerrada desde otro dispositivo deja de abrir el panel a más tardar cuando se renueva su token. Lo que protege los datos sigue siendo la base, que todavía no exige los dos pasos a los coaches de pago (regla 14, pendiente).

## ADR-064 Volver a una pantalla ya vista es instantáneo
- **Estado:** Aceptado por luis, 2026-12-29. Aplica `docs/auth-jwt-y-renderizado.md` §7 con otro tiempo: 5 minutos en lugar de 30 segundos.
- **Contexto:** Next no guarda en el navegador las páginas con datos. Cada regreso a Análisis volvía a mostrar los bloques grises.
- **Decisión:**
  1. `staleTimes` de 300 segundos: dentro de ese tiempo, volver no espera al servidor.
  2. Toda acción que guarda llama a `router.refresh()`, que vacía esa memoria. Quien guarda ve siempre lo suyo.
  3. Al regresar a la pestaña después de 5 minutos fuera, Inicio, Análisis, Atletas y Avisos se actualizan por detrás. Las pantallas con formularios no. No hay relojes: una pestaña que nadie toca no pide datos.
- **Consecuencias:** lo que hace otra persona (Marina termina una rutina) puede tardar hasta 5 minutos en verse si el coach no recarga ni sale de la pestaña. Después de guardar, cada pantalla carga una vez de nuevo. La memoria es solo de esa pestaña y se borra al cerrar sesión.

## ADR-065 El navegador renueva la sesión, no el servidor
- **Estado:** Aceptado por luis, 2026-12-29. Reemplaza una parte de `docs/auth-jwt-y-renderizado.md`, donde el refresh vive en el proxy. ADR-019 (Next.js) sigue vigente.
- **Contexto:** Supabase limita los inicios y renovaciones de sesión por conexión: 150 cada 5 minutos, con ráfagas de 30. Si renueva el servidor, todos los coaches comparten la conexión de Vercel. Pasar la conexión real de cada persona exige una llave secreta.
- **Decisión:**
  1. El servidor solo lee la cookie y comprueba firma y vigencia. Nunca renueva.
  2. Con la sesión vencida, el proxy manda a `/renovar`, que se ve como el panel cargando. El navegador la renueva y regresa a donde iba la persona.
  3. Si la sesión ya no sirve, se borra la cookie y va a `/entrar`. Si falla la red, avisa y permite reintentar sin cerrar la sesión.
  4. El menú y la pantalla comparten la lectura de perfil y negocio, y el plan trae su nombre: abrir Análisis pasa de 10 a 7 solicitudes.
- **Consecuencias:** sin llave secreta en la web. Abrir Afondo con la sesión vencida tarda unos 250 ms más, una vez. Quienes comparten un mismo wifi comparten el límite. El enlace del correo sí crea la sesión desde el servidor.

## ADR-066 Rutinas con IA: límites, sugerencias y permisos
- **Estado:** Aceptado por luis, 2026-12-29. Precisa ADR-042; lo que aquí no se menciona sigue igual.
- **Contexto:** ADR-042 se escribió cuando existía el plan Gratis y sin saber cómo quedarían los planes, el editor ni los ejercicios.
- **Decisión:**
  1. Usos al mes: Starter 15, Pro 40, Elite 100. La prueba de 30 días, 0. No hay plan Gratis.
  2. Al bajar de plan, el límite cambia al terminar lo pagado (ADR-051), no 7 días después.
  3. No hay tope diario de rutinas. Solo se limitan los intentos sin resultado: 10 al día en cualquier plan, porque cuestan y no descuentan uso.
  4. Se empieza con Claude Haiku 5.5, hasta 5,000 letras por texto y un tope de US$25 al mes para toda la plataforma. En desarrollo se enciende desde el inicio; antes de abrir al público se compara con 30 a 50 textos reales.
  5. Para un ejercicio no encontrado, la IA sugiere sus datos en la misma respuesta y el coach los confirma antes de crearlo.
  6. Vender rutinas extra queda para después, cuando se conozca el costo real.
  7. El dato que se sugiere junto con los músculos es el **grupo** del ejercicio. El "tipo de registro" de ADR-042 no existe en la base.
  8. Nadie lee las tablas directamente. El coach ve sus usos por RPC, sin costo ni modelo; el admin ve ajustes y costo, sin borradores.
  9. Al apartar un uso se anota el costo máximo de la respuesta y al cerrar, el real. Si la función falla a medio camino, el tope no se queda corto.
- **Consecuencias:** el esquema de la rutina existe en dos lugares, la base y `workoutSchema.ts`; `nextjs-app/tests/workout-schema.mjs` comprueba que coinciden. Al cambiar de modelo, el admin escribe también sus precios. El texto de la IA no puede tener el formato de la rutina tal cual, porque Haiku 5.5 limita los campos opcionales; se convierte y se valida después.

## ADR-067 Rutinas con IA sin rol ni llave extra
- **Estado:** Aceptado por luis, 2026-12-29. Reemplaza el punto 6 de ADR-042; lo demás de ADR-042 y ADR-066 sigue igual.
- **Contexto:** la función cerraba cada uso con un rol propio de Postgres, para que un coach no pudiera marcar su uso como fallido y tener rutinas gratis. Al simular la fuga de su contraseña, el rol no alcanzó datos de Afondo, pero sí el esquema `net` (mandar solicitudes y ver las que salen). Es un permiso de fábrica de Supabase que no podemos quitar.
- **Decisión:**
  1. Se quita el rol. La función usa solo la sesión del coach y la llave de la IA.
  2. Nadie puede decir "falló". La función entrega el uso con `training.deliver_ai_draft` antes de mostrar el borrador; si no se pudo, no lo muestra.
  3. Si la IA falla, lo apartado vence a los 2 minutos y el uso regresa solo. Cuenta entre los 10 intentos sin resultado del día.
  4. El costo que se anota nunca pasa del apartado, para que un coach no pueda inflarlo y llenar el tope de todos.
- **Consecuencias:** un secreto menos que guardar y que se pueda filtrar. Tras una falla, el coach con un solo uso espera hasta 2 minutos. Un intento fallido conserva el costo máximo en el tope mensual. Un coach podría anotar un costo menor en sus usos, así que el gasto real lo frena el límite de la cuenta de la IA.

## ADR-068 Tipos de rutina: lista más larga, propios y cuáles le salen al coach
- **Estado:** Aceptado por luis, 2026-12-30.
- **Contexto:** había 5 tipos fijos. Quien entrena calistenia o potencia no tenía el suyo, y una lista muy larga estorba a quien solo usa dos.
- **Decisión:**
  1. La lista de Afondo pasa a 9: Fuerza, Hipertrofia, Potencia, Calistenia, Funcional, Híbrido, Carrera, Resistencia y Movilidad.
  2. Cada coach agrega hasta 30 propios, que solo ve él, y oculta los que no usa. Siempre queda al menos uno.
  3. Los propios viven en `training.disciplines` con `tenant_id`, como los ejercicios. Su código se genera solo con letras para caber en las columnas que ya existían.
  4. No se borran: se ocultan o se renombran. Ocultar no cambia las rutinas que ya lo tienen.
  5. El atleta no lee la lista del coach. Recibe `discipline_name` dentro de su rutina y en la copia asignada, que conserva el nombre del día en que se asignó.
  6. El perfil público usa solo la lista de Afondo, para que buscar por especialidad sea parejo.
- **Consecuencias:** las copias asignadas antes de este cambio no traen `discipline_name`; la app debe usar el nombre de Afondo según el código. Análisis agrupa por código, así que renombrar no parte los números.

## ADR-069 Control de mensualidades del coach
- **Estado:** Aceptado por luis, 2026-12-30. Entra al MVP por ADR-072. **[luis]** = aceptado por luis; **[propuesta]** = detalle de Claude, sin confirmar.
- **Al integrarse (2026-12-30):** venía como ADR-043 en otro documento; se renumeró porque ese número ya existía. Lo mismo pasó con ADR-070 a 074 (antes 044 a 048).
- **Contexto:** el coach cobra por fuera (transferencia, efectivo) y necesita saber quién le pagó, quién debe y cuándo vence.
- **Decisión:**
  1. **[luis]** El coach anota los pagos de sus atletas y ve quién pagó, quién debe y cuándo vence. Afondo no cobra ni toca el dinero.
  2. **[luis]** El recordatorio sale listo para mandar por WhatsApp. **[propuesta]** Se abre con un enlace, igual que en ADR-036: sin API de WhatsApp y sin envíos automáticos. Si el atleta no compartió su número, el coach elige el contacto en WhatsApp.
  3. **[propuesta]** Por atleta: monto, moneda, cada cuánto (semana, quincena, mes o pago único) y próximo vencimiento. Todo es opcional.
  4. **[propuesta]** Un pago registrado no se edita: se anula y se captura otro. Así la cuenta siempre cuadra.
  5. **[propuesta]** Solo el coach ve esta información. El atleta no la ve y deber no le quita acceso a nada.
  6. **[propuesta]** Vive en `roster`, porque es parte de la relación coach–atleta. `billing` queda solo para la suscripción a Afondo.
- **Relación con decisiones anteriores:** ADR-014 sigue igual: no hay cobros a terceros y las apps no muestran precios de Afondo ni botones de compra. En pantalla se dice "mensualidad", nunca "plan" ni "suscripción".
- **Consecuencias:** sin costo por uso ni proveedor nuevo. No emite recibos ni CFDI. Al terminar la relación se detienen los vencimientos y el coach conserva lo registrado. Son datos personales: se agregan al aviso de privacidad.
- **Pendiente:** confirmar los puntos marcados como propuesta antes de construir.

## ADR-070 Orden de lo que sigue después del MVP
- **Estado:** Reemplazado por ADR-072 en cuanto al orden: todo pasa al MVP. Lo marcado **[propuesta]** es detalle de Claude, sin confirmar.
- **Reemplaza:** el orden de ADR-069 (mensualidades primero); lo demás de ADR-069 sigue igual. Los programas de varias semanas salen de P2.
- **Contexto:** luis quiere que Afondo resuelva el día a día del coach. Cada función se evalúa por cuánto le sirve al coach y cuánto cuesta. Lo que más se repite en la investigación es programar rápido y reutilizar (`docs/investigacion-coaches.md`).
- **Decisión:** 1) programas por bloques, 2) control de mensualidades, 3) revisión semanal, 4) apuntes de técnica (ADR-071).
  - **Programas:** el coach elige cuánto dura cada bloque; Afondo no impone un ritmo. **[propuesta]** Incluye copiar una semana a otro atleta, recorrer o pausar el programa y avisar cuando a un atleta se le acaba el bloque.
  - **Revisión semanal:** 3 preguntas cortas. **[propuesta]** Cómo le fue, qué le costó y qué días puede entrenar.
- **Consecuencias:** asignar un programa genera asignaciones con fecha y snapshot, igual que ADR-027. Recorrer o pausar solo mueve las que siguen en `scheduled`.
- **Pendiente:** confirmar las propuestas. Las rutinas con IA ya se construyeron en la web.

## ADR-071 Apuntes de técnica con el video por WhatsApp
- **Estado:** Aceptado por luis, 2026-12-30: puntos 1 y 2. Lo demás es **[propuesta]**.
- **Contexto:** corregir la técnica es de lo más valorado, pero subir videos del atleta contradice ADR-020 y es lo más pesado de construir.
- **Decisión:**
  1. El atleta manda su video por WhatsApp. Afondo no lo recibe ni lo guarda.
  2. El coach guarda su apunte en el ejercicio de ese atleta.
  3. **[propuesta]** El apunte aparece la próxima vez que al atleta le toque ese ejercicio, aunque sea en otra rutina. Se guarda aparte del snapshot, que sigue sin cambiar.
  4. **[propuesta]** Lo ven solo el atleta y el coach que lo escribió.
  5. **[propuesta]** Un botón en el ejercicio abre WhatsApp con el nombre del ejercicio ya escrito; el atleta adjunta el video.
- **A futuro:** guardar videos en Afondo no se descarta. Requiere un ADR que cambie ADR-020 y revisar precio, permisos y privacidad.
- **Consecuencias:** sin costo de almacenamiento. El video y el apunte quedan en lugares distintos.

## ADR-072 Funciones que entran al MVP
- **Estado:** Aceptado por luis, 2026-12-30: que todas entren al MVP. **[propuesta]** = detalle de Claude, sin confirmar; se confirma al construir cada función.
- **Reemplaza:** el orden de ADR-070 y el "después del MVP" de ADR-069. El autoguardado y los programas salen de P2.
- **Contexto:** la investigación dice que los coaches valoran programar rápido, que sea fácil y ver el avance. luis pidió tenerlo desde el lanzamiento y confirmó que le importa la periodización.
- **Decisión:** entran autoguardado, lo último que hizo el atleta, programar desde el teléfono, programas por bloques, mensualidades (ADR-069), revisión semanal, apuntes de técnica (ADR-071) y reporte mensual. No entran los videos guardados en Afondo. Las rutinas con IA (ADR-042, 066 y 067) ya están en la web; falta la app.
- **Detalles [propuesta]:**
  1. **Autoguardado [luis]:** la rutina cambia solo con el botón y ahí se crea la versión, como en ADR-047. Lo que cambia de ADR-047 es dónde vive el borrador: pasa del dispositivo a la base, para seguirlo en otro equipo. **[propuesta]** Se guarda un borrador aparte unos segundos después de cada cambio. El borrador no es la sesión: se vuelve sesión al tocar el botón, y ahí se revisa `max_workouts`. Si la sesión cambió en otro dispositivo, se avisa y no se sobrescribe. Se borra a los 30 días sin uso.
  2. **Lo último que hizo:** una sesión no pertenece a un atleta, así que el editor tiene un selector opcional "Ver datos de". El coach solo ve registros ligados a su tenant.
  3. **Programas:** la fase por semana es texto opcional; Afondo no calcula ni recomienda la periodización. Asignar genera asignaciones con fecha y snapshot (ADR-027). Los días ocupados no se tocan.
  4. **Recorrer y pausar:** solo mueven asignaciones en `scheduled`. Al pausar pasan a `paused` y no cuentan como faltas; al reanudar se recorren los días que duró la pausa.
  5. **Bloque por terminar:** aviso al coach cuando quedan 5 días o menos.
  6. **Revisión semanal:** cómo te fue (1 a 5), qué te costó más y qué días puedes entrenar la próxima semana. Una por atleta, coach y semana. Sin nada que configurar. No pregunta por lesiones ni salud. Se avisa dentro de la app; si también llega al teléfono se decide con las reglas de ADR-055.
  7. **Reporte mensual:** sesiones hechas, constancia, mejores marcas, esfuerzo y series por músculo, más un comentario del coach. Los números se calculan al momento, como en ADR-050. Se congela al compartir. El atleta lo ve en su app; WhatsApp solo lleva el aviso y el enlace, porque `anon` no lee nada (ADR-007).
- **Consecuencias:** el lanzamiento tarda más. Sin proveedores nuevos ni costo por uso.

## ADR-073 Cada sección hace solo lo suyo
- **Estado:** Aceptado por luis, 2026-12-30.
- **Contexto:** luis pidió separar responsabilidades también en la interfaz, para que el coach siempre sepa a dónde ir.
- **Decisión:**
  1. Los ejercicios se crean y editan solo en **Ejercicios**.
  2. Las sesiones y los programas se crean y editan solo en **Rutinas**.
  3. **[luis]** Asignar se puede desde **Calendario** y desde la **ficha del atleta**. Copiar semanas, recorrer y pausar un programa se hace en Calendario. **[por confirmar]** Si un programa completo también se asigna desde la ficha.
  4. Los pagos van en **Mensualidades** y las respuestas de los atletas en **Revisiones**.
  5. Otra sección puede mostrar el dato y enlazar al lugar correcto, pero no duplica la acción.
- **Sobre ADR-034:** la ficha del atleta sigue agregando sesiones. La versión original de este ADR lo quitaba; luis decidió conservarlo.
- **Excepción:** "Crear con IA" abre un ejercicio nuevo prellenado sin salir del flujo, porque luis lo pidió así (ADR-042).
- **Consecuencias:** cada acción tiene una sola pantalla, salvo asignar, que tiene dos y usa el mismo RPC. A veces cuesta un toque más; el enlace debe llevar el contexto (atleta, fecha) y permitir volver sin perder lo escrito.

## ADR-074 Menú por jerarquía: primero lo de todos los días
- **Estado:** Puntos 1 y 2 aceptados por luis, 2026-12-30. Los puntos 3 y 4 son **[propuesta]** del diseño, hasta que luis vea las pantallas.
- **Contexto:** luis quiere que Afondo sea simple: un coach no debe necesitar un curso para usarla. Pidió que el menú muestre primero el objetivo de la app, hacer rutinas, y que lo secundario no estorbe.
- **Decisión:**
  1. **[luis]** Rutinas va al frente. Contenido y Mi perfil público salen del menú principal y se abren desde Configuración.
  2. **Panel.** Principal, sin título: Inicio, Rutinas, Ejercicios, Calendario, Atletas. "Tu negocio": Citas, Mensualidades, Análisis. Abajo: Avisos, Configuración.
  3. **Pestañas dentro de cada sección:** Rutinas (Rutinas, Programas); Calendario (Semana, Un atleta, Programas); Atletas (Lista, Revisiones). Revisiones no va en el menú: se avisa en Inicio. Configuración suma "Lo que otros ven de ti": Contenido y Mi perfil público.
  4. **Teléfono del coach:** Hoy, Rutinas, Ejercicios, Calendario, Atletas. Contenido pasa a Tu cuenta, Mensualidades se abre desde Atletas y Revisiones desde Hoy. El atleta conserva sus pestañas.
- **Cambia:** el menú de ADR-034. Precisa ADR-073: Revisiones es una pestaña de Atletas.
- **Consecuencias:** una función nueva no entra al menú principal por defecto; primero se busca su lugar dentro de una sección. Solo cambia la navegación: no toca esquemas ni permisos.

## ADR-075 Borrador de la rutina en la base y ritmo por esfuerzo
- **Estado:** Aceptado por luis, 2026-12-30. Confirma la propuesta del punto 1 de ADR-072 y precisa ADR-047 y ADR-035.
- **Contexto:** el editor no guardaba nada hasta tocar "Guardar": cerrar la página perdía el trabajo.
- **Decisión:**
  1. Hay un borrador por rutina, aparte de ella, y se guarda solo. La rutina cambia con el botón **Listo**, que crea la versión y borra el borrador. "Descartar cambios" lo borra sin tocar la rutina.
  2. Si hay cambios más nuevos en otro equipo, este deja de guardar, avisa y el coach elige: abrir los nuevos o quedarse con los suyos. Nunca se encima sin avisar.
  3. Se borra a los 30 días sin tocarlo.
  4. El borrador solo lo ve su coach, aunque la rutina sea pública. No crea rutinas ni versiones, así que no toca el límite del plan. Sin plan no se guarda, pero el que había se conserva.
  5. Con ejercicios de la IA sin resolver no se guarda, igual que la rutina (ADR-042).
  6. Carrera y remo aceptan ritmo **suave, medio o fuerte** (`pace_effort`) o el exacto (`pace_ms_per_km`), no los dos.
  7. Los formatos propios del coach se eligen al agregar un bloque, junto con los de Afondo. Si falta uno, también se crea ahí mismo, igual que en Ejercicios. Es una excepción a ADR-073, pedida por luis.
- **Consecuencias:** ajustar la copia de un atleta sigue con su botón Guardar y sin borrador en la base: esa copia vive en `delivery`.

## ADR-076 Lo último que hizo el atleta y en qué se lee el ritmo
- **Estado:** Aceptado por luis, 2026-12-30. Confirma el punto 2 de ADR-072 y precisa ADR-075.
- **Contexto:** al armar una rutina, el coach tenía que salir a la ficha del atleta para recordar qué cargas movió.
- **Decisión:**
  1. El editor tiene el selector opcional "Ver datos de", con los atletas **activos**. Los congelados no salen: sus registros siguen en su ficha. Al ajustar la copia de un atleta, sus datos ya vienen puestos.
  2. Cada ejercicio muestra lo último que hizo y, al abrirlo, sus 3 últimas veces. Si las series fueron distintas, el resumen muestra la **más pesada** con sus reps. Si no anotó series, se dice.
  3. "Usar 97.5 kg" solo copia el dato. Afondo no sugiere cargas.
  4. Se lee con `delivery.get_last_results()`, con los permisos de quien llama: solo lo que el atleta hizo con ese coach. Elegir un atleta no cambia ni guarda nada en la rutina.
  5. El ritmo exacto se escribe **por km, por 500 m o por milla**, lo que elija el coach, y así lo ve el atleta. Siempre se guarda en ms por km (`pace_ms_per_km`); `pace_unit` solo dice cómo mostrarlo.
- **Consecuencias:** sin tablas nuevas. En 500 m y millas el ritmo se redondea al segundo al mostrarlo.

## ADR-077 Programas: plantillas de varias semanas con su propia copia de cada rutina
- **Estado:** Aceptado por luis, 2026-12-30. Confirma la parte de crear del punto 3 de ADR-072 y precisa ADR-047 y ADR-074.
- **Contexto:** el coach arma varias semanas y las reutiliza. No debe confundir la plantilla con lo que ya tiene cada atleta.
- **Decisión:**
  1. Rutinas tiene dos pestañas, Rutinas y Programas. Las dos guardan **plantillas**, y un texto lo explica. Lo que tiene cada atleta se ve y se ajusta desde Atletas.
  2. Al poner una rutina en un día se guarda una **copia** dentro del programa. Se ajusta ahí y solo cambia ese día. Cambiar o borrar la plantilla no toca el programa.
  3. Hasta 24 semanas, 3 rutinas por día y 100 programas por coach. La fase es opcional.
  4. El programa **se guarda solo, con Deshacer**: sin borrador ni versiones. Si cambió en otro equipo, no se encima: se avisa y se muestra lo más nuevo. Sin señal, se reintenta mientras la página siga abierta.
  5. Si falta una rutina, "Crear rutina" abre el editor y al tocar Listo regresa al programa con la rutina ya puesta en ese día.
  6. Borrar un programa se puede deshacer durante 30 días. Una rutina sin ejercicios no se puede poner.
- **Consecuencias:** sin tabla `program_weeks`: las fases van en `programs.phases`. Cambiar una plantilla no actualiza los programas que ya la usan.

## ADR-078 Asignar programas: un principal y complementos, y el coach decide
- **Estado:** Aceptado por luis, 2026-12-30. Confirma la parte de asignar del punto 3 de ADR-072. Reemplaza el tope de 3 rutinas por día del punto 3 de ADR-077 y del punto 5 de ADR-048.
- **Contexto:** cada coach trabaja distinto. Uno pone fuerza, movilidad y equilibrio el mismo día; otro, un solo bloque. Afondo avisa y deja elegir; no supone ni bloquea sin necesidad.
- **Decisión:**
  1. Se asigna desde **Calendario, Programas** y desde la **ficha del atleta**, con el mismo cuadro. Hasta 50 atletas a la vez.
  2. Cada atleta sigue **un programa principal**, que marca en qué semana va, y hasta **2 complementos** a la vez. Si ya sigue un principal, se pregunta: cambiarlo o sumar el nuevo como complemento. Al cambiarlo, el anterior se corta el día en que empieza el nuevo; lo hecho se queda.
  3. El coach elige que **empiece** o que **termine** en una fecha. Si no cae en lunes, elige entre respetar los días de la semana (lo que ya pasó no se pone y se dice cuántas son) o contar desde ese día.
  4. Si ya hay rutinas esos días, se quedan las dos y se avisa antes. Desde **4 rutinas en un día** se avisa; el tope técnico es **6**, igual en Calendario, ficha y programas.
  5. Asignar y quitar se pueden **deshacer** durante un día.
  6. Cambiar el programa no toca a quien ya lo sigue. Al tocar Listo se pregunta a quién aplicar los cambios; si no contesta, queda un aviso en el programa. Lo que el coach ajustó a cada atleta se conserva, salvo que marque reemplazarlo. No toca lo pasado ni lo empezado. **No se puede deshacer** y se dice antes.
- **Consecuencias:** cada rutina asignada sigue siendo una copia (ADR-047 y ADR-048), así que se ajusta por atleta. «Repetir semana» copia también las rutinas de un programa como sueltas; se revisa al construir copiar semanas.

## ADR-079 Recorrer, pausar y copiar semanas
- **Estado:** Aceptado por luis, 2026-12-30. Reemplaza el punto 4 de ADR-072: no hay estado `paused`.
- **Contexto:** los atletas se enferman, viajan y cambian de fecha. El coach necesita mover lo que falta sin rehacer el programa, y cada coach lo resuelve distinto.
- **Decisión:**
  1. Al recorrer, el coach elige cada vez: que termine después, o conservar la fecha final y quitar lo que ya no cabe. También elige qué programas se recorren.
  2. La pausa va con fecha de regreso o sin ella. Se puede cambiar el día en que vuelve, antes o después. Sigue donde se quedó.
  3. Las rutinas sueltas de esos días se avisan y el coach decide si también se mueven. Viene apagado.
  4. Meta opcional por atleta (competencia y fecha). Si el programa termina después, se avisa; no se impide.
  5. Copiar una semana a otros atletas o a otra semana: si el día ya tiene rutina, se avisa y el coach elige saltarlo (como viene) o ponerlas también. «Repetir semana» y copiar avisan si hay rutinas de un programa; incluirlas viene apagado.
  6. El atleta ve que su programa está en pausa y cuándo vuelve.
  7. En una pausa sin fecha el coach ve las rutinas en gris, para que no se le olvide reanudar, y se le recuerda en Inicio. El atleta no las ve.
  8. Solo se mueve lo programado. Recorrer no cuenta como ajuste del coach, así que los cambios del programa se siguen aplicando después.
  9. Se puede deshacer el último movimiento durante un día. Aplicar cambios del programa después lo cierra.
- **Cómo:** el programa guarda cuántos días se recorrió y desde cuándo (`gaps`); con eso se sabe en qué semana va. En una pausa sin fecha, lo que falta queda en `cancelled` con el id de la pausa y vuelve al reanudar: así no hay que cambiar análisis, avisos ni resultados. El coach las lee con `list_paused_workouts()`. Copiar usa `apply_calendar_changes()`, sin nada nuevo en la base.
- **Consecuencias:** en pausa sin fecha no se le aplican cambios del programa ni se puede poner otro principal sin cambiarlo. Mover rutinas no le manda correo al atleta, igual que hoy.

## ADR-080 Tarjeta y pagos del coach: se leen de Stripe, no se guardan
- **Estado:** Aceptado por luis, 2026-12-31. Precisa el punto 1 de ADR-052.
- **Contexto:** el coach quiere ver a qué tarjeta se le cobra y con cuál pagó cada vez. Guardarlo pedía tabla, permisos, migración y una carga de los cobros anteriores.
- **Decisión:**
  1. Al abrir Suscripción, la Edge Function `billing` (`payments`) pide a Stripe la tarjeta de hoy y los últimos 100 cobros. Solo salen marca, últimos 4, montos, estado y el enlace al recibo. No se guarda nada en la base.
  2. Un renglón por cobro: mientras falla dice Rechazado con esa tarjeta; al pagarse, Pagado con la que pasó. Cambiar de tarjeta no altera los anteriores.
  3. Se muestran 6 y «Ver más». Cada coach ve solo lo suyo; el admin no los ve por esta vía.
  4. El admin tendrá su propio panel, aparte. Los movimientos sin tarjeta ya están en `billing.subscription_ledger` y ya puede leerlos.
- **Consecuencias:** si Stripe no responde, esa parte lo dice y deja reintentar; el resto de la pantalla funciona. Los enlaces de recibo caducan, por eso se piden cada vez. El recibo de Stripe no es un CFDI.

## ADR-081 Mensualidades: cada cuánto, pagos parciales y atrasos
- **Estado:** Aceptado por luis, 2026-12-31. Confirma los puntos 4, 5 y 6 de ADR-069, precisa el 3 y **reemplaza el 2**: no hay recordatorio por WhatsApp.
- **Contexto:** cada coach cobra distinto y a su manera. Afondo solo lleva la cuenta.
- **Decisión:**
  1. El coach elige por atleta cada cuánto le paga: semana, 15 días, mes, año, pago único, por clase o a su manera (cada tantos días, semanas o meses). Es opcional.
  2. **Por clase** no vence ni aparece como deuda: el coach anota cada pago.
  3. Al pagar tarde se conserva el día acordado y el coach puede cambiar la fecha que sigue. Quien paga el 31 vuelve al 31 después de un mes corto.
  4. Si paga menos, el coach elige: le falta el resto, o cuenta como completo. Si paga de más, cubre lo que sigue o queda a cuenta.
  5. Lo atrasado se suma: "Debe 2 meses, $2,400". Un pago cubre primero lo más viejo.
  6. Por vencer: desde 3 días antes, igual para todos. Debe: al día siguiente del vencimiento.
  7. Solo el coach ve montos y pagos; ni el atleta ni el admin. Deber no quita acceso. Un pago no se edita: se anula. Al anular el último, la fecha regresa; con uno más viejo se avisa y el coach la revisa.
- **Consecuencias:** solo pesos mexicanos. La bitácora no guarda montos. Al terminar la relación se borra la mensualidad y se conservan los pagos. El aviso de privacidad ya lo dice. Se quitan `currency`, `note` y `status` de la propuesta: no se usan.

## ADR-082 La copia de datos incluye las mensualidades
- **Estado:** Aceptado por luis, 2026-12-31. Amplía el punto 4 de ADR-062.
- **Decisión:** el Excel lleva una hoja «Mensualidades» con cada pago anotado: atleta, fecha, monto, cómo pagó y si se anuló. La hoja «Pagos», que es de la suscripción a Afondo, pasa a llamarse «Tu suscripción».
- **Consecuencias:** incluye pagos de atletas congelados y de quien ya no entrena con el coach (sin nombre), porque el coach los conserva (ADR-081). El archivo tiene montos y queda bajo su cuidado.

## ADR-083 No hay revisión semanal
- **Estado:** Aceptado por luis, 2026-12-31. **Reemplaza** el punto 6 de ADR-072 y la revisión semanal de ADR-070.
- **Contexto:** la función le preguntaba al atleta, cada semana, cómo le fue, qué le costó y qué días podía. Quien entrena con un coach ya tiene días acordados; preguntarlos cada semana invita a moverlos y el coach pierde el control de sus tiempos.
- **Decisión:** no se construye. Los días los elige el coach al asignar y solo él los cambia; cualquier cambio lo hablan por su cuenta. Cómo le fue ya se ve en el esfuerzo y los comentarios de cada rutina y en el resumen semanal. Para no faltar están los recordatorios.
- **Consecuencias:** no se crea `delivery.weekly_checkins` ni la pestaña Revisiones. Las pantallas del diseño quedan sin usar.

## ADR-084 Apuntes de técnica: cuánto duran y quién los ve
- **Estado:** Aceptado por luis, 2026-12-31. Confirma los puntos 3, 4 y 5 de ADR-071 y los precisa.
- **Decisión:**
  1. El apunte sale cada vez que al atleta le toque ese ejercicio, en cualquier rutina, hasta que el coach lo quite o escriba otro. El atleta ve uno por ejercicio y coach; los anteriores los ve solo el coach.
  2. Lo ven solo el atleta y quien lo escribió; ni sus otros coaches ni el admin.
  3. Solo se escribe a atletas activos. Un congelado los sigue viendo.
  4. Al terminar la relación el atleta conserva los vigentes, los anteriores se borran y el coach ya no ve ninguno, ni si el atleta vuelve. Igual que con sus resultados.
  5. En la app, un botón en el ejercicio abre WhatsApp con el mensaje escrito; el atleta adjunta su video.
- **Consecuencias:** la bitácora y los eventos no guardan el texto. Si el coach tiene una copia propia de un ejercicio, el apunte de una no sale en la otra.

## ADR-085 Las citas las pone el coach
- **Estado:** Aceptado por luis, 2026-12-31. **Reemplaza** el punto 3 de ADR-054 y precisa ADR-038 y ADR-039.
- **Contexto:** el atleta podía reservar y mover sus citas solo. El coach no está siempre viendo el teléfono: un cambio de las 6 a las 5 se le puede pasar.
- **Decisión:**
  1. Por defecto solo el coach agenda y mueve. Si el atleta quiere otra hora, le escribe.
  2. El coach puede abrir las reservas a los atletas que elija. Con ellos valen sus horarios, reglas, tipos y límites (ADR-038, ADR-039).
  3. **Mover es un permiso aparte**, también apagado. Con él, el atleta pide otra hora para una cita que él reservó, solo entre las horas en que el coach atiende y con el lugar que puso para ese horario. Las que puso el coach, solo el coach las mueve.
  4. **Ningún cambio vale hasta que el coach lo confirma,** aunque el tipo de cita se confirme solo. Mientras, la cita sigue a su hora. Sin respuesta en 24 h, o al llegar la cita, el cambio se vence. A los dos se les avisa.
  5. Cualquier atleta puede tocar «No puedo ir»: se cancela la cita, se libera la hora y se avisa al coach.
  6. La gente nueva ya no pide una primera cita: manda solicitud para entrenar y el coach le pone la cita al aceptarla.
- **Consecuencias:** la hora pedida no se aparta; si el coach pone otra cita ahí, no puede confirmar el cambio. Todos empiezan sin permiso, también los atletas que ya había. Quitar el permiso no cancela lo reservado. Terminar la relación lo quita. Los tipos «También gente nueva» pasan a solo atletas. En el panel, los horarios y las reglas salen cuando hay alguien con permiso.

## ADR-086 App del atleta: qué se guarda en el teléfono
- **Estado:** Aceptado por luis, 2026-12-31: puntos 1, 2, 4 y 6. Lo demás es **[propuesta]**. **Reemplaza** a MMKV en ADR-012; lo demás de ADR-012 sigue igual.
- **Contexto:** el atleta entrena en lugares sin señal. MMKV no funciona en Expo Go y para tan pocos datos su velocidad no se nota.
- **Decisión:**
  1. Lo que se guarda en el teléfono usa `expo-sqlite`, con redux-persist igual que antes.
  2. Se guardan completas las rutinas de esta semana y la próxima, no solo la de hoy, con los nombres de sus coaches, sus máximos, los apuntes vigentes y la próxima cita.
  3. **[propuesta]** Sin señal la persona sigue dentro aunque su sesión haya vencido, y ve lo último guardado con un aviso. La base sigue decidiendo qué puede leer o guardar.
  4. Al salir de la cuenta se borra todo eso del teléfono; si hay un entrenamiento sin enviar, se avisa antes. Si la sesión venció sola, lo sin enviar se conserva y se manda cuando esa misma persona vuelve a entrar.
  5. **[propuesta]** Solo hay un entrenamiento abierto a la vez y lleva su propia copia de la rutina. Si la base rechaza un registro, no se borra: la persona ve el motivo y decide.
  6. También se guardan las rutinas hechas que ya vio en Historial, para consultarlas sin señal. Borrar una y cambiar un máximo a mano sí piden señal. Lo borrado se manda a la base 8 segundos después, para poder deshacerlo.
- **Consecuencias:** si dejan de entrenar juntos, un teléfono sin señal muestra las rutinas anteriores hasta que se vuelve a conectar.

## ADR-087 Máximo nuevo con una sola repetición
- **Estado:** Aceptado por luis, 2026-12-31. **Reemplaza** esa parte del punto 7 de ADR-049; lo demás sigue igual.
- **Contexto:** la fórmula de Epley también suma con 1 repetición: a quien levanta 100 kg una vez le proponía 102.5, un peso que no ha levantado.
- **Decisión:** con 1 repetición se propone exactamente lo que levantó. De 2 a 10 se calcula con Epley, redondeado hacia abajo a 2.5 kg (5 lb si usa libras).
- **Consecuencias:** ninguna en la base; el cálculo es de la app.

## ADR-088 Permiso para datos sensibles y cerrar la cuenta
- **Estado:** Aceptado por luis, 2026-12-31. Completa ADR-017 y ADR-060.
- **Contexto:** esfuerzo, músculos que sintió y notas pueden revelar algo de la salud, y la ley pide consentimiento expreso. Además, quien crea su cuenta en la app debe poder borrarla ahí.
- **Decisión:**
  1. El permiso se pide al terminar la primera rutina, aparte de los términos, y se cambia en Tu cuenta.
  2. Sin permiso se guardan series, pesos y tiempos. Esfuerzo, repeticiones en reserva, músculos y notas no: la base los quita antes de guardar, no solo la app.
  3. Cada respuesta es una fila que no se edita ni se borra. Vale la más nueva.
  4. Al retirar el permiso se deja de guardar lo nuevo; lo anterior se queda.
  5. El atleta cierra su cuenta en la app. Se desconecta de sus coaches y se cancelan sus citas al momento. Si entra antes de 30 días puede recuperarla; con su coach se conecta otra vez.
  6. A los 30 días una tarea diaria borra cuenta, resultados, máximos, apuntes, citas y avisos, en cada módulo por el evento `AccountErased`. Se conservan, solo con un id, las aceptaciones de términos y del permiso (ADR-060).
  7. Los pagos que anotó el coach se quedan con monto y fecha, y en lugar del nombre dice «Atleta que cerró su cuenta». Sus totales no cambian.
  8. Las cuentas de coach y de admin no se cierran por este camino.
- **Consecuencias:** `UserDeactivated` ya desconectaba; aquí solo se reutiliza. Las copias de respaldo se reemplazan solas en unos días.
