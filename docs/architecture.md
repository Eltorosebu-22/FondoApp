# Arquitectura

Fuente de verdad técnica. Las decisiones y su porqué están en `docs/adr.md`; los requerimientos en `docs/requirements.md`.

Índice: Event Storming · Bounded contexts · Lenguaje ubicuo · Vista general (C4) · Eventos (outbox/inbox) · Flujos críticos · Tecnologías · Schemas · Índices · Acceso por rol.

## Event Storming (eventos de dominio por módulo)

Formato: **Actor → Comando → Evento** · *Política (cuando X, entonces Y)*.

### Identity
- Persona → RegisterUser → **UserRegistered**
- Persona → BecomeCoach → **CoachRoleGranted**
- Admin → DeactivateUser → **UserDeactivated**

### Coaching (perfil y vitrina)
- Coach → CreateCoachProfile / UpdateCoachProfile → **CoachProfileCreated / CoachProfileUpdated**
- Admin → ListCoach / UnlistCoach → **CoachListed / CoachUnlisted** (la solicitud puede llegar por correo)
- Admin → VerifyCoach → **CoachVerified**

### Roster (relación coach–atleta)
- Coach → GenerateInviteCode → **InviteCodeGenerated**
- Atleta → JoinWithInviteCode → **AthleteJoinedRoster**
- Atleta → SendCoachingRequest → **CoachingRequestSent**
- Coach → AcceptCoachingRequest / DeclineCoachingRequest → **CoachingRequestAccepted / Declined**
- Coach o atleta → EndRelationship → **CoachingRelationshipEnded**
- Coach → SetAthleteFee → **AthleteFeeSet** (ADR-069)
- Coach → RecordAthletePayment / VoidAthletePayment → **AthletePaymentRecorded / AthletePaymentVoided** (ADR-069)

### Training Design (autoría del coach)
- Admin → CreateGlobalExercise → **ExerciseCreated**
- Coach → CreateExercise / CreateFormat → **ExerciseCreated / FormatCreated**
- Coach → CreateWorkout → **WorkoutCreated** (guardar cambios no emite evento, ADR-047)
- Coach → RequestAiDraft → **AiDraftDelivered / AiDraftFailed** (después del MVP, ADR-042)
- Coach (listado) → PublishWorkout → **WorkoutPublished**
- Coach → CreateProgram / UpdateProgram → **ProgramCreated / ProgramUpdated** (ADR-072)

### Training Delivery (asignación y ejecución)
- Coach → AssignWorkout → **WorkoutAssigned** (snapshot inmutable)
- Coach → RescheduleAssignment / CancelAssignment → **AssignmentRescheduled / AssignmentCancelled**
- Coach → AssignProgram → **ProgramAssigned** (ADR-072)
- Coach → ShiftProgram / PauseProgram / ResumeProgram → **ProgramShifted / ProgramPaused / ProgramResumed** (ADR-072)
- Atleta → SubmitWeeklyCheckin → **WeeklyCheckinSubmitted** · Coach → ReviewWeeklyCheckin → **WeeklyCheckinReviewed** (ADR-072)
- Coach → AddTechniqueNote → **TechniqueNoteAdded** (ADR-071)
- Coach → ShareMonthlyReport → **MonthlyReportShared** (ADR-072)
- Atleta → StartWorkout → **WorkoutStarted**
- Atleta → LogResult / CompleteBlock → **ResultLogged / BlockCompleted**
- Atleta → CompleteWorkout → **WorkoutCompleted**
- Proveedor externo (futuro, inbox) → **ExternalActivityImported**

### Billing
- Coach → StartSubscription → (Stripe) → **SubscriptionActivated**
- Stripe (inbox) → **SubscriptionRenewed / PaymentFailed / SubscriptionCanceled**
- Billing → **CoachEntitlementsChanged** (máx. atletas, máx. sesiones; con ADR-042, usos de IA al mes)

### Políticas
- Cuando **UserRegistered** → crear perfil de atleta.
- Cuando **CoachRoleGranted** → crear organización (1 coach) y perfil de coach vacío.
- Cuando **CoachEntitlementsChanged** → Roster y Training Design actualizan su copia local de límites (para validar ACID dentro del módulo).
- Cuando **AthleteJoinedRoster / WorkoutAssigned / CoachingRequestSent** → Notifications envía correo (push en P2).
- Cuando **CoachingRelationshipEnded** → Delivery cancela asignaciones futuras; el coach pierde acceso a logs.
- Cuando **WorkoutCompleted** → actualizar métricas (proyección) y avisar al coach.
- Cuando **PaymentFailed / SubscriptionCanceled** → 7 días de gracia si falla el cobro (no en el primero); al cancelar, hasta el fin de lo pagado. Luego `CoachEntitlementsChanged` sin plan: todos sus atletas quedan congelados y solo puede ver (ADR-051).

## Bounded contexts
| Contexto | Schema | Tipo |
|---|---|---|
| Identity | `identity` | Genérico (sobre Supabase Auth) |
| Coaching | `coaching` | Soporte |
| Roster | `roster` | Soporte |
| Training Design | `training` | **Core** |
| Training Delivery | `delivery` | **Core** |
| Billing | `billing` | Genérico (Stripe) |
| Notifications | `notifications` | Genérico |

Backoffice **no** es contexto: es UI que llama RPCs de administración de cada contexto.

## Lenguaje ubicuo (español → código)
| Español | Código |
|---|---|
| Coach / entrenador | coach |
| Atleta | athlete |
| Organización | organization |
| Perfil profesional | coach_profile |
| Directorio público / coach listado | directory / listed coach |
| Verificado | verified |
| Mis atletas (del coach) | roster |
| Relación coach–atleta | coaching_relationship |
| Código de invitación | invite_code |
| Solicitud de entrenamiento | coaching_request |
| Disciplina | discipline |
| Ejercicio / biblioteca | exercise / exercise_library |
| Formato | workout_format |
| Sesión / entrenamiento | workout |
| Bloque | block |
| Prescripción (ejercicio dentro del bloque) | prescription |
| Serie / repetición / carga / descanso | set / rep / load / rest |
| Estación / ronda / transición | station / round / transition |
| Plantilla | template |
| Programa | program |
| Asignación | assignment |
| Registro de sesión | workout_log |
| Resultado | result |
| Plan (de la plataforma) | plan |
| Suscripción | subscription |
| Límites del plan | entitlements |
| Mensualidad del atleta / pago anotado (ADR-069) | athlete_fee / athlete_payment |
| Apunte de técnica (ADR-071) | technique_note |
| Borrador con IA / uso de IA (ADR-042) | ai_draft / ai_draft_request |
| Evento de dominio | domain_event |
| Músculo / mapa corporal | muscle / body_map |
| Feedback muscular del atleta | muscle_feedback |
| Repetir semana | repeat_week |

### Reglas de negocio que salieron del Event Storming
- Training Delivery = un solo contexto (asignación + ejecución + logs).
- Downgrade: 7 días de gracia solo si falla el cobro (no el primero); sin plan solo se puede ver; el coach elige qué atletas siguen activos dentro del límite; el resto queda congelado (solo ve lo que anotó; todas sus rutinas quedan en pausa). Un congelado entra cuando un activo termina o al subir de plan (ADR-051).
- "Plan" = solo suscripción a la plataforma. Atletas del coach = "Mis atletas" (`roster`).
- Futuro (fuera del MVP): la sincronización con relojes será para atletas **Premium** (el atleta pagaría a la plataforma por el costo de almacenamiento). Requiere ADR cuando se haga.
- Fin de relación: se borran las asignaciones de ese atleta, para los dos. Conserva solo lo que anotó. No se restauran (ADR-048).
- Retención: inactivo = 12 meses sin login. Aviso al mes 11; al mes 12 se archiva el detalle (logs por serie) comprimido en Storage y queda el resumen; restaurable si vuelve; anonimización a los 36 meses. Coaches de pago nunca se archivan.
- Outbox/inbox: eventos `done` se purgan a los 90 días; `failed` y `dead` se conservan hasta revisión.

## Vista general

### Estilo
Monolito modular con DDD sobre una sola base Supabase. Un contexto = un schema. ACID dentro del contexto, BASE entre contextos y hacia afuera. Confirma la arquitectura base del autor; las excepciones están en ADR-006 y ADR-018.

### C4 — Nivel 1: contexto
```mermaid
flowchart LR
  athlete([Atleta]) -->|app móvil| sys[Plataforma de coaches]
  coach([Coach]) -->|web y móvil| sys
  admin([Admin]) -->|web| sys
  visitor([Visitante]) -->|solo landing estática| sys
  sys -->|suscripciones, webhooks| stripe[Stripe]
  sys -->|correo| resend[Resend]
  sys -->|push| expo[Expo Push]
  sys -->|errores| sentry[Sentry]
  sys -.->|después del MVP: texto de la rutina| ai[Proveedor de IA]
  sys -.->|futuro| watches[Garmin / Strava / Apple Health]
```

### C4 — Nivel 2: contenedores
```mermaid
flowchart TB
  subgraph Clientes
    web[Next.js en Vercel: panel coach, admin, landing estática]
    mobile[Expo: atleta y coach; caché offline + cola de logs]
  end
  subgraph Supabase
    auth[Auth + Custom Access Token Hook]
    db[(Postgres: identity, coaching, roster, training, delivery, scheduling, billing, notifications, audit)]
    cron[pg_cron: dispatcher interno de eventos]
    edge[Edge Functions: efectos externos y webhooks]
    storage[Storage: fotos, certificaciones, archivo frío]
  end
  web -->|RPC / select con RLS| db
  mobile -->|RPC / select con RLS| db
  web --> auth
  mobile --> auth
  cron -->|entrega eventos internos| db
  cron -->|pg_net| edge
  edge -->|service_role| db
  edge --> stripe[Stripe]
  edge --> resend[Resend]
  edge --> expo[Expo Push]
  stripe -->|webhook firmado| edge
```

### Eventos (outbox/inbox)
- Escritura del evento en el outbox en la misma transacción que el cambio.
- Entrega interna (contexto → contexto): dispatcher SQL con pg_cron → handler del módulo destino registrado en `ops.event_handlers`. Entrega externa (correo, push, Stripe): pg_net → Edge Function.
- Consumidores con inbox (id de evento único) para idempotencia.
- Workers con `FOR UPDATE SKIP LOCKED` en lotes pequeños.

### Pagos y tiendas
- La suscripción del coach se compra solo en la web (Stripe Checkout). Las apps móviles no muestran precios ni botones de compra (ADR-014).

### Decisiones clave
1. Un outbox por schema (`<schema>.outbox`); el dispatcher lee todos.
2. Eventos entre módulos: dispatcher SQL con pg_cron dentro de la base → handler del módulo destino con inbox de deduplicación. Edge Functions solo para efectos externos.
3. Auditoría: schema `audit` compartido, escrito solo por triggers.
4. Suscripción del coach solo en web (Stripe Checkout); apps sin precios ni botones de compra (Apple 3.1.3(b)).
5. Efectos externos y webhooks en Edge Functions (web y móvil); Route Handlers solo para lo exclusivo de la web.

## Flujos críticos

### 1. Atleta se une con el código del coach
1. Atleta autenticado llama `roster.join_with_invite_code(code)`.
2. RPC: autorización → `for update` del código → valida vigencia, usado, revocado → valida `roster.entitlements.max_athletes` (ACID) → crea `coaching_relationships` (active) → marca el código como usado → inserta `AthleteJoinedRoster` en `roster.outbox`. Todo en una transacción.
3. Dispatcher: Delivery, Coaching, Training y Scheduling actualizan su `athlete_access`; Notifications envía correo al coach (Edge Function, idempotente por event_id).

### 2. Coach asigna una sesión (o repite semanas)
1. `delivery.apply_calendar_changes(changes[])`: agregar, copiar, mover y quitar, todo junto. La app genera las fechas de "repetir N semanas".
2. RPC: autorización → bloquea a los atletas en orden → "es mi atleta" activo → `training.workout_snapshot()` → guarda la copia una sola vez → máximo 6 por día (ADR-078) → un evento por atleta al outbox.
3. Notifications avisa al atleta (correo; push en P2).

### 3. Atleta registra resultados sin señal
1. Expo guarda en cola local (expo-sqlite) el log, sus series y el mapa corporal, con un UUID generado en el cliente.
2. Al recuperar señal: `delivery.save_workout_log(registro, versión)` por cada log, en orden. El RPC es idempotente (upsert por id del cliente), valida que la asignación sea suya; al editar, que `editable_until` no haya pasado. Si la asignación ya no existe, lo guarda solo para el atleta (ADR-049).
3. Si la app está por debajo de `ops.app_versions.min_version`, se fuerza actualización antes de sincronizar.
4. `WorkoutCompleted` → aviso al coach. El análisis no usa eventos: se cuenta al momento (ADR-050).

### 4. Coach contrata o cambia de plan (web)
1. `billing.get_quote()` muestra monto y fecha; `billing.prepare_checkout()` guarda lo aceptado. La Edge Function abre el componente de Stripe con ese consentimiento.
2. Stripe envía webhook → Edge Function `stripe-webhook`: verifica firma → `receive_stripe_event()` en `billing.stripe_events` (único por id) → responde 200.
3. Worker (al recibir el aviso y cada minuto con pg_cron + pg_net): pide a Stripe el estado actual → `sync_subscription()` y `record_movement()` → `CoachEntitlementsChanged` al outbox (ADR-052).
4. Dispatcher: Roster y Training actualizan su copia de `entitlements`.

### 5. Pago fallido o cancelación (downgrade)
1. Webhook → worker → `subscriptions.status = past_due` y `grace_until = +7 días` si el coach ya había pagado alguna vez.
2. pg_cron: al vencer la gracia, el fin de lo pagado o una cortesía, `CoachEntitlementsChanged` (sin plan).
3. Roster (`on_entitlements_changed`): sin plan se congelan todos y al volver a pagar regresan los mismos. Entre planes, si sobran, siguen los que eligió el coach o los más recientes, y el resto pasa a `frozen`. Si no había elegido, tiene 7 días para hacerlo una vez. Al subir se descongelan los que quepan. Cada cambio emite `CoachingRelationshipStatusChanged` (ADR-051).

### 6. Coach se vuelve público
1. El coach pide aparecer en el directorio (puede ser por correo).
2. Admin revisa y llama `coaching.list_coach(coach)` → `listing_status = listed` → `CoachListed` → auditoría.
3. A partir de ahí aparece en el directorio para usuarios autenticados.
4. Contenido y sesiones sueltas (ADR-033): cualquier coach publica para sus atletas (`athletes`), sin aprobación. Con `public`, mientras no esté `listed` solo lo ven sus atletas; al aprobarlo, se abre a todos.

### 7. Baja de atleta y fin de relación
1. `roster.end_relationship(...)` (coach o atleta); si es baja del coach, marca `deleted_at`.
2. `CoachingRelationshipEnded` → Delivery borra las asignaciones de ese atleta y oculta al coach sus registros; el atleta conserva lo que anotó (ADR-048). Coaching y Training actualizan su `athlete_access`: deja de ver el contenido `athletes` de ese coach.

### 8. Coach crea una rutina con IA (ADR-042, 066 y 067)
1. El coach escribe el texto en el editor. El cliente llama a la Edge Function `ai-workout-draft` con su sesión, el texto y un `request_id` (UUID) propio.
2. La función valida el token y el largo del texto, y llama `training.reserve_ai_draft(request_id)` **con la sesión del coach**. El RPC revisa, en orden: usuario activo → es coach y dueño del tenant → no pasó `max_workouts` → le quedan usos este mes → intentos sin resultado del día → función encendida y tope global. Con un bloqueo por tenant, aparta el uso (`pending`, vence a los 2 minutos). Si algo falla, termina ahí y no se llama a la IA.
3. Lee, también con la sesión del coach, los ejercicios que puede ver (globales y suyos): solo id y nombre.
4. Llama a la IA fuera de toda transacción, con máximo de tokens y 60 segundos de espera. El texto del coach va como datos, nunca como instrucciones del sistema, y la IA no tiene herramientas ni acceso a la base.
5. Valida la respuesta con el mismo esquema Zod del editor. Todo `exercise_id` debe estar en la lista del paso 3; si no, se trata como ejercicio no encontrado. Se descarta cualquier enlace.
6. **Antes de mostrar el borrador**, lo entrega con `training.deliver_ai_draft(...)` y la sesión del coach (ADR-067): gasta el uso y guarda tokens, costo y el borrador por 24 h. Si responde `false`, no muestra nada. Si la IA falla, nadie avisa: lo apartado vence solo y el uso regresa.
7. El editor abre el borrador. Cada ejercicio no encontrado muestra similares o **Crear nuevo** (nombre, grupo y músculos ya sugeridos, y enlace de video de YouTube o Vimeo opcional). Crear usa el RPC normal de ejercicios, con los permisos del coach. No se puede guardar la rutina con ejercicios sin resolver.
8. Guardar usa el RPC normal de sesiones, que vuelve a validar el contenido y `max_workouts`.

Repetir la llamada con el mismo `request_id` devuelve el mismo borrador y no gasta otro uso.

## Tecnologías
| Necesidad | Tecnología | Por qué |
|---|---|---|
| Panel coach, admin y landing | Next.js (App Router) en Vercel | Framework JL y `auth-jwt-y-renderizado.md` (PPR, proxy, JWT). |
| Atleta y coach en móvil | React Native + Expo + EAS | iOS compilado en la nube desde Windows. |
| Estado (capa 3) | Redux Toolkit | Framework JL. |
| Offline (sesión del día + cola de logs) | redux-persist + expo-sqlite (ADR-086) + cola propia con UUID | Capa 3 del framework; se guardan esta semana y la próxima. |
| Base, auth, storage, funciones | Supabase (Postgres, Auth, Storage, Vault, Edge Functions, pg_cron, pg_net) | Todo en un proveedor, US$25/mes. |
| Validación | Zod | Contratos compartidos cliente/Edge. |
| Suscripción del coach | Stripe Billing (sin Connect) | No hay cobros a terceros. Tarifa MX: 3.6% + MX$3 por cobro + 0.7% Billing (stripe.com/en-mx/pricing). |
| Correo | Resend + React Email | Base. |
| Push (P2) | Expo Notifications | Base. |
| Búsqueda del directorio | Postgres full-text + unaccent | Sin servicio extra a esta escala. |
| Videos | Embeds YouTube/Vimeo | ADR-020. |
| Mapa corporal | SVG propio de puntos, un trazo por código de músculo | ADR-026 y ADR-032. |
| Versión mínima de la app | `ops.app_versions` + chequeo al abrir | Cola offline compatible. |
| Errores | Sentry | Base. |
| Pruebas | pgTAP (RLS/RPC), Vitest, Playwright; Maestro en P2 para flujos críticos del atleta | Base. |
| CFDI (P2) | API de timbrado (p. ej. Facturama) disparada por `InvoicePaid` vía outbox | Mientras tanto, manual con contador. Validar con contador. |
| Rutinas con IA (después del MVP) | API de Claude con salida estructurada, desde una Edge Function | Devuelve JSON con formato fijo. Modelo propuesto para empezar: Haiku 5.5, por confirmar con pruebas; se cambia en configuración, no en código (ADR-042). |
| i18n | next-intl (web) + i18next (Expo), solo español en MVP | Inglés en P2 = solo traducir. |

Web: **Next.js** (no Vite) porque el Framework JL y el patrón de auth/PPR están escritos sobre App Router (ADR-019).

## Schemas por contexto

Convenciones: `tenant_id` = organización del coach en toda tabla de negocio; ids `uuid`; dinero en centavos `bigint`; carga en gramos `integer`; distancia en metros `integer`; duración en ms `integer`; fechas `timestamptz` (fecha de calendario como `date` + zona horaria del tenant); `deleted_at` para soft delete; `archived_at` para retención. Cada schema tiene `outbox` y, si consume eventos, `inbox`.

### identity
- `profiles` — user_id (→ auth.users), full_name, avatar_path, country, city, locale, timezone, weight_unit (kg, lb), distance_unit (km, mi), week_start, contact_whatsapp (E.164, opcional; atletas), status (active, deactivated), last_seen_at, archived_at.
- `user_roles` — user_id, role (athlete, coach, admin), tenant_id (solo coach; lo genera identity, ADR-043), granted_at. Alimenta el Custom Access Token Hook.
- `terms_acceptances` — user_id (sin llave, para que sobreviva a la cuenta), terms_version, accepted_at. Inmutable; la escribe `handle_new_user()` (ADR-057).

- `athlete_access`, `request_access` (ADR-043, ADR-045) — copias locales de la relación y de las solicitudes abiertas. Solo se leen por `list_my_athletes`, `list_my_coaches` y `list_my_requesters`.

### coaching
- `organizations` — id (= tenant_id), owner_user_id, name, timezone.
- `coach_profiles` — tenant_id, user_id, slug, brand_name, bio, specialties[], years_experience, education, sports_experience, methodology, modality, social_links, city, languages[], photo_updated_at, has_plan (copia de billing), listing_status (unlisted, listed), verified_at. Es público si está `listed` y tiene plan (ADR-053).
- `coach_contacts` (ADR-044) — tenant_id, contact_visibility (athletes, public, nobody), contact_whatsapp (E.164), whatsapp_greeting, reply_hours, contact_email, booking_url, video_room_url. Otros usuarios solo por `get_coach_contact`.
- `certifications` — tenant_id, name, issuer, year. Archivo en `coach-certificates/<tenant_id>/<id>` (privado).
- `listing_requests` — tenant_id, status (pending, approved, rejected), reason. `content_removals` — content_id, reason. `reports`, `blocks` (ADR-053). La galería de fotos queda para después.
- `contents` — tenant_id, kind (video, tip), title, body, video_url (YouTube/Vimeo), discipline_code, audience (athletes, public), published_at (null = borrador), deleted_at. Contenido aparte del plan (ADR-030, ADR-033, ADR-053).
- `athlete_access` — tenant_id, athlete_user_id, status. Copia local de Roster, para leer el contenido `athletes`.
- `service_offerings` — fuera por ahora (ADR-053).

### roster
- `coaches` (ADR-045) — tenant_id, coach_user_id, is_listed. Copia local de Identity y Coaching.
- `invite_codes` — tenant_id, code (único), label, expires_at (7 días), used_at, used_by, revoked_at. Uno por atleta, de un solo uso (ADR-045).
- `coaching_relationships` — tenant_id, coach_user_id, athlete_user_id, status (active, frozen, ended), started_at, ended_at, ended_by, deleted_at (baja del lado del coach), version (viaja en los eventos).
- `coaching_requests` — tenant_id, athlete_user_id, message, status (pending, accepted, declined).
- `entitlements` — tenant_id, plan_code, max_athletes, version, keep_athletes (a quiénes conservar si baja), choice_until (hasta cuándo puede elegir), source_event_id (copia local de Billing).
- `athlete_fees` (ADR-081) — tenant_id, athlete_user_id, amount_cents (MXN), every_unit (day, week, month, year, once, class), every_count, due_on (lo más viejo sin pagar), due_day (día acordado), credit_cents (dado a cuenta), version. Llave `(tenant_id, athlete_user_id)`. Se borra al terminar la relación.
- `athlete_payments` (ADR-081) — id (lo pone la app, evita duplicados), tenant_id, athlete_user_id, amount_cents, paid_on, method (transfer, cash, other), cómo estaba el vencimiento antes y después, voided_at. No se edita, solo se anula.

### training
- `disciplines` — tipos de rutina: 9 de Afondo (tenant_id null) y hasta 30 propios por coach (ADR-068). `hidden_disciplines` — los que el coach decidió no ver al elegir. Índices: `(tenant_id, lower(name))` único y `hidden_disciplines (discipline_code)`.
- `muscles` — code (estable), name, region_code (zona del SVG, `body_regions`), view (front, back). Global.
- `exercises` — tenant_id (null = de Afondo), name, group_code, equipment[], video_url, technique_notes, source_exercise_id (copia de uno de Afondo), archived_at. Lo que se registra va en la rutina (ADR-046).
- `exercise_muscles` — exercise_id, muscle_code, role (primary, secondary).
- `workout_formats` — tenant_id (null = de Afondo), code, name, category (traditional, functional, hybrid), base_type (sets, amrap, emom, for_time, intervals, free), parameters, archived_at. Con `hidden_formats` el coach marca los que no ocupa.
- `body_regions`, `exercise_groups`, `coaches` (use_afondo_library), `outbox`, `inbox`.
- `workouts` — id (lo genera la app), tenant_id, title, objective, discipline_code, difficulty, est_duration_min, equipment[], coach_notes, visibility (private, athletes, public), version (sube en cada guardado), **content** (jsonb validado: bloques → prescripciones), `exercise_ids uuid[]` y `format_ids uuid[]` derivados del content (GIN), deleted_at. Toda rutina es una plantilla (ADR-047).
- `workout_versions` — workout_id, version, data, exercise_ids, format_ids. Las 10 versiones anteriores (ADR-047).
- `athlete_access` — tenant_id, athlete_user_id, status. Copia local de Roster, para leer las sesiones `athletes` (ADR-033).
- `workout_drafts` (ADR-075) — workout_id (uno por rutina), tenant_id, workout_version (sobre cuál se hizo), token (cambia en cada guardado), data (jsonb validado), updated_at. No cuenta para `max_workouts`. RPC: `save_workout_draft`, `finish_workout_draft`, `discard_workout_draft`.
- `programs` (ADR-077) — id (lo genera la app), tenant_id, title, objective ("Termina en"), phases text[] (una por semana, 1 a 24: base, build, peak, deload, texto del coach o vacío), version, last_request_id, deleted_at.
- `program_days` (ADR-077) — id, program_id, tenant_id, week_no, weekday (1 = lunes a 7), position, source_workout_id, data (jsonb: copia de la rutina), is_custom, version, removed_at (lo quitado se conserva 1 día para Deshacer). RPC: `create_program`, `apply_program_changes`, `adjust_program_day`, `copy_program`, `set_program_deleted`.
- `entitlements` — copia local: max_workouts; con ADR-042, max_ai_drafts_month.
- `ai_draft_requests` (ADR-042) — id (UUID del cliente), tenant_id, coach_user_id, month (primer día del mes en la zona del tenant), status (pending, delivered), expires_at, model, input_tokens, output_tokens, cost_usd_micros (al apartar, el máximo; al entregar, el real, sin pasar del apartado), draft (jsonb, se borra a las 24 h), created_at, finished_at. No guarda el texto del coach. Un `pending` vencido no cuenta como uso.
- `ai_settings` (ADR-042) — una fila: enabled, model, precios del modelo por millón de tokens, monthly_cap_usd_micros, max_input_chars, max_output_tokens, max_failed_day (ADR-066).

### delivery
- `athlete_access` — tenant_id, athlete_user_id, status (active, frozen, ended). Copia local de Roster.
- `assignments` — id (lo genera la app), tenant_id, athlete_user_id, workout_id, workout_version, snapshot_id, previous_snapshot_ids (máx. 10), is_custom, title, discipline_code, est_duration_min, scheduled_date, status (scheduled, in_progress, completed, cancelled), started_at, completed_at.
- `snapshots` — tenant_id, **data** (jsonb inmutable: rutina + ejercicios + formatos), data_hash. Asignaciones iguales comparten copia (ADR-048).
- `coaches`, `outbox`, `inbox`.
- `workout_logs` — id (lo genera la app), athlete_user_id, tenant_id (null si se sincronizó cuando la asignación ya no existía), assignment_id (null al terminar la relación), shared (el coach la ve), title, discipline_code, started_at, completed_at, editable_until (completed_at + 7 días), duration_s, tracking (sets, guided, mixed), rpe, notes, items_total, items (solo lo hecho), scores (marcas por bloque), felt (mapa corporal por zona, 1–3), region_sets (series por zona), version, payload_hash (ADR-049).
- `set_results` — clave: log_id, item_key, set_no, segment_no (grupo de cluster o bajada; 1 por defecto). athlete_user_id, exercise_id (el que hizo, puede ser el alternativo), completed_at, reps, load_g, weight_mode (total, per_hand, added, assisted), load_level (banda o máquina), rir, distance_m, duration_ms, calories.
- `get_last_results(p_athlete_user_id, p_exercise_ids)` (ADR-076) — las 3 últimas veces de cada ejercicio, para el editor. *Invoker*, máximo 800 ejercicios. Usa `workout_logs_tenant_idx` y la clave de `set_results`.
- `athlete_maxes` — id (lo genera la app), athlete_user_id, exercise_id, base_exercise_id (el de Afondo del que salió), exercise_name, load_g, tenant_id (null si lo puso el atleta), recorded_by, recorded_at. Solo se agregan filas; el vigente es el más reciente (ADR-031). Se lee por `list_athlete_maxes()`.
- `attention_settings` — tenant_id, missed_in_row, idle_days, warn_no_workouts, high_effort, high_effort_times. Límites de "Necesita atención" de cada coach; null = apagado. El análisis se cuenta al momento con `get_analysis()` (ADR-050).
- `assignments` suma con los programas (ADR-078): enrollment_id, program_day_id y program_week (null si no viene de un programa), planned_date (el día que decía el programa), cancel_request_id (para deshacer) e `is_adjusted` (el coach la cambió, movió o quitó). Tope: 6 por atleta y día. `move_request_id` dice qué movimiento la recorrió (ADR-079); en pausa sin fecha queda en `cancelled` y vuelve al reanudar.
- `metrics_*` (P2) — proyecciones de progreso.
- `technique_notes` (ADR-084) — id (lo pone la app), tenant_id, athlete_user_id, exercise_id, exercise_name, body (hasta 500), shared (false al terminar la relación), created_at, ended_at (null = el que ve el atleta; uno por ejercicio y coach). Aparte del snapshot. No se edita: `save_technique_note()` reemplaza y `remove_technique_note()` lo quita.
- `program_enrollments` (ADR-078) — id (lo genera la app), tenant_id, athlete_user_id, program_id, title y phases (copia), is_main, anchor_date (día 1 de la semana 1), start_date, end_date, status (active, ended), synced_at, created_request_id, ended_request_id, previous_end_date. «Terminado» se deduce de end_date; «con cambios sin aplicar», de `programs.updated_at > synced_at`.
- Programas (ADR-078): `preview_program()` (*invoker*, solo lee), `assign_program()`, `end_program()`, `undo_program_change()` (hasta un día después) y `update_followers()` (no se deshace).
- Mover programas (ADR-079): `move_program()`, `pause_program()`, `resume_program()` y `set_program_goal()`. Se deshacen con `undo_program_change()`, salvo la meta. `list_paused_workouts()` lee lo que esconde una pausa sin fecha; usa `program_enrollments` del tenant y `assignments_tenant_athlete_idx`, sin índice nuevo.
- `monthly_reports` (ADR-072, propuesta) — tenant_id, athlete_user_id, month, summary (jsonb, congelado al compartir), coach_comment, shared_at. Único `(tenant_id, athlete_user_id, month)`.

### scheduling (ADR-037)
- `athlete_access` — tenant_id, athlete_user_id, status. Copia local de Roster.
- `locations` — tenant_id, name, address, directions, deleted_at.
- `coaches` — tenant_id, coach_user_id, has_plan. Su fila se bloquea en toda escritura de la agenda.
- `athlete_access` — copia de la relación, más can_book (puede reservar) y can_move (puede pedir cambios), ADR-085. Se cambian con `set_athlete_booking()`.
- `availability_rules` — tenant_id, weekday (1 = lunes), start_min, end_min (minutos, hora local del coach), location_id (null = videollamada). Sin encimarse; se guarda la semana completa.
- `days_off` — tenant_id, day. Único `(tenant_id, day)`.
- `booking_settings` — tenant_id, min_notice_hours, buffer_min, max_per_day, window_weeks.
- `appointment_types` — tenant_id, name, duration_min, kind (in_person, video), audience (solo athletes, ADR-085), auto_confirm, change_limit_hours, max_per_athlete (null = sin límite), limit_period (day, week, month, once), deleted_at.
- `athlete_limits` — tenant_id, athlete_user_id, type_id, max_per_athlete. Único `(athlete_user_id, type_id)`.
- `appointments` — tenant_id, athlete_user_id, type_id, series_id, title, kind (in_person, video), starts_at, ends_at, location_id, location_name, booked_by (coach, athlete), as_guest, status (requested, scheduled, confirmed, declined, expired, cancelled), expires_at, cancelled_by, late_cancel (ADR-054).
- `busy_blocks` — tenant_id, starts_at, ends_at. Ocupado en Google, solo horas.
- `calendar_connections` — tenant_id, provider (google), google_calendar_id, secret_id (→ Vault), status, last_synced_at.
- `ics_feeds` — tenant_id, token_hash, revoked_at.
- Recordatorios: los calcula `notifications` a partir de las citas próximas (ADR-054).
- Cambio pedido por el atleta: columnas `move_*` de `appointments`. Lo confirma `respond_move()`; un trigger lo limpia si la cita cambia de hora o deja de estar en pie; `expire_requests()` lo vence (índice `appointments_moving_idx`). Eventos: AppointmentMoveRequested, AppointmentMoveAccepted, AppointmentMoveDeclined.
- RPC `free_slots(type, from, to)`, `book_appointment(...)`, `change_appointment(...)`, `create_appointment(...)`. Restricción de exclusión por `tenant_id` y rango de tiempo en citas activas.

### billing
- `plans` — code, name, position, max_athletes, max_workouts (null = sin límite), max_ai_drafts_month (ADR-042), price_month_cents, price_year_cents, currency (MXN), is_active. `none` = sin plan, no se vende.
- `coaches` — tenant_id, coach_user_id.
- `entitlements` — tenant_id, plan_code, source (none, courtesy, trial, subscription), max_athletes, max_workouts, ends_at, version. Plan vigente; al cambiar emite `CoachEntitlementsChanged`.
- `courtesies` — tenant_id, plan_code, ends_at, note, granted_by, closed_at. Una abierta por coach (ADR-051).
- `outbox`.
- `subscriptions` — stripe_subscription_id, tenant_id, consent_id, plan_code, bill_interval, status, trial_ends_at, current_period_end, cancel_at_period_end, next_plan_code, grace_until, rejected_reason, disputed_at, dispute_cleared_at, synced_at. Una abierta por coach.
- `plan_prices`, `customers` — ids de Stripe.
- `consents` — lo que aceptó el coach antes de cada cobro.
- `trials`, `trial_cards` — una prueba por cuenta y una por tarjeta (huella).
- `referral_codes`, `referral_redemptions` y la vista `referral_report` — códigos y a quién trajeron.
- `subscription_ledger` — movimientos inmutables (paid, failed, refunded, disputed), con `external_key` única.
- `stripe_events` — avisos de Stripe: id único, tipo, id del objeto, status, attempts. Sin contenido.
- `inbox` — eventos internos ya procesados.

### notifications
- `notices` — la lista de avisos dentro de Afondo. Índice `(user_id, created_at desc)`.
- `deliveries` — lo que sale por push o correo: status, attempts, expires_at. Índice parcial de pendientes `(next_try_at)`.
- `charge_notices` — prueba de cada aviso de cobro, inmutable una vez enviado.
- `coach_settings`, `preferences` — qué avisa el coach y qué silencia cada quien.
- `push_tokens`, `push_tickets`, `inbox`.
- Tareas: recordatorios cada 5 min (índice `scheduling.appointments_upcoming_idx`), cobros cada hora, envío cada minuto, limpieza diaria.

### audit
- `log` — occurred_at, actor_user_id, schema, table, action (CHECK), entity_id, before, after. Solo triggers.

### ops (infraestructura)
- `rate_limits` + `check_rate_limit()` (solo servidor).
- `event_handlers` — event_type → función handler del módulo destino (lo usa el dispatcher).
- `app_versions` — platform, min_version, latest_version, store_url, message.

### Decisiones clave de datos
1. Contenido de la sesión como documento JSONB validado (Zod + CHECK). Resultados normalizados en `delivery.set_results`.
2. `anon` revocado. Solo la landing es pública (estática, sin base de datos). App y panel requieren sesión; el directorio de coaches listados lo ve cualquier usuario autenticado vía RLS.

### Prescripción (cada ejercicio dentro de un bloque) — campos del JSONB
Tipos de ítem: exercise, cardio, interval, station, transition. Todo opcional salvo el tipo: sets (o rango mín–máx), reps (número, rango mín–máx o esquema "10-8-6-4-2"/pirámide), load (kg en gramos, % de 1RM, % del peso corporal, banda, nivel de máquina, o por RPE; total o por mano; lastre o asistencia), set_list (opcional: por serie, kind warmup/normal/top/backoff/failure, reps y carga), RIR, RPE, tempo en 4 fases (excéntrica, pausa abajo, concéntrica, pausa arriba; segundos o `X` explosivo), technique (straight, cluster, drop_set, rest_pause, myo_reps, cada una con sus parámetros; ADR-035), descanso entre series, descanso entre ejercicios, distance_m, duration_ms, calorías, ritmo/pace, zona de FC, potencia (W), cadencia, altura, inclinación, alternative_exercise_id, unilateral (por lado), superset/grupo, notas técnicas, video_url. Parámetros del bloque según el formato: rondas, time cap, intervalo EMOM/E2MOM, trabajo/descanso Tabata, estaciones y transiciones Hybrid.

## Índices (ADR-025): consultas calientes del MVP
| Consulta | Tabla | Índice |
|---|---|---|
| Sesión de hoy / semana del atleta | `delivery.assignments` | `(athlete_user_id, scheduled_date) where status <> 'cancelled'` |
| Calendario del coach | `delivery.assignments` | `(tenant_id, scheduled_date) where status <> 'cancelled'` |
| Calendario de un atleta visto por su coach | `delivery.assignments` | `(tenant_id, athlete_user_id, scheduled_date) where status <> 'cancelled'` |
| ¿A quién asigné esta sesión/plantilla? | `delivery.assignments` | `(tenant_id, workout_id, scheduled_date)` |
| Historial de un atleta visto por su coach | `delivery.workout_logs` | `(tenant_id, athlete_user_id, completed_at desc) where shared` |
| Log de una asignación | `delivery.workout_logs` | `(assignment_id)` |
| Historial del atleta | `delivery.workout_logs` | `(athlete_user_id, completed_at desc)` |
| Resultados de un log | `delivery.set_results` | `(log_id)` |
| Progreso por ejercicio y lo último que hizo (ADR-072) | `delivery.set_results` | `(athlete_user_id, exercise_id, completed_at desc)` (athlete_user_id desnormalizado) |
| Mis atletas | `roster.coaching_relationships` | `(tenant_id, status) where deleted_at is null` + único `(tenant_id, athlete_user_id)` |
| Mis coaches (atleta) | `roster.coaching_relationships` | `(athlete_user_id, status)` |
| ¿Es mi atleta? (check en RPC/RLS) | `roster.coaching_relationships` | `(coach_user_id, athlete_user_id) where status = 'active'` |
| Mis atletas y mis coaches con nombre | `identity.athlete_access` | `(coach_user_id)` y `(athlete_user_id)`, ambos `where status in ('active','frozen')` |
| Solicitudes recibidas | `roster.coaching_requests` | `(tenant_id, status, created_at desc)` + único `(tenant_id, athlete_user_id) where status = 'pending'` |
| Mis códigos | `roster.invite_codes` | `(tenant_id, created_at desc)` |
| Canjear código | `roster.invite_codes` | único `(code)` |
| Contenido gratis en Explorar | `coaching.contents` | `(published_at desc) where audience = 'public' and published_at is not null and deleted_at is null` |
| Contenido de mis coaches | `coaching.contents` | `(tenant_id, published_at desc)` |
| 1RM vigente de un atleta | `delivery.athlete_maxes` | `(athlete_user_id, exercise_id, recorded_at desc)` |
| Mis rutinas | `training.workouts` | `(tenant_id, updated_at desc) where deleted_at is null` |
| ¿Qué sesiones/plantillas usan este ejercicio? | `training.workouts` | GIN `(exercise_ids)` (columna mantenida por el RPC de guardado) |
| Ejercicios propios del coach | `training.exercises` | `(tenant_id, name)` |
| Usos de IA del mes (ADR-042) | `training.ai_draft_requests` | `(tenant_id, month) where status in ('pending','delivered')` |
| Intentos de IA del día (ADR-042) | `training.ai_draft_requests` | `(tenant_id, created_at)` |
| Gasto global de IA del mes (ADR-042) | `training.ai_draft_requests` | `(created_at) include (cost_usd_micros)` |
| Atletas de un programa | `delivery.program_enrollments` | `program_enrollments_program_idx`: `(tenant_id, program_id) where status = 'active'` |
| Rutinas compartidas de un coach | `training.workouts` | `(tenant_id) where visibility <> 'private' and deleted_at is null` |
| Buscar ejercicio (pendiente: hoy se filtra sobre la lista ya cargada, máx. 500 en uso) | `training.exercises` | GIN `tsvector(unaccent(name))` + `(tenant_id)` |
| Mis coaches (RLS de perfiles y contenido) | `coaching.athlete_access` | `(athlete_user_id, tenant_id) where status = 'active'` |
| Coaches listados por nombre | `coaching.coach_profiles` | `(brand_name) where listing_status = 'listed'` |
| Programas que siguen los atletas de un coach | `delivery.program_enrollments` | `program_enrollments_athlete_idx`: `(tenant_id, athlete_user_id, end_date) where status = 'active'` |
| La semana de un atleta con sus copias (resumen semanal) | `delivery.assignments`, `delivery.snapshots` | `assignments_tenant_athlete_idx` y la llave de `snapshots`; 1.4 ms en desarrollo |
| Deshacer un cambio de programa | `delivery.program_enrollments`, `delivery.assignments` | `program_enrollments_created_idx`, `program_enrollments_ended_idx`, `assignments_cancel_request_idx` |
| Asignaciones de un programa | `delivery.assignments` | `assignments_program_day_idx`: único `(enrollment_id, program_day_id) where enrollment_id is not null` |
| Programas del coach | `training.programs` | `programs_tenant_idx` |
| Días de un programa | `training.program_days` | `program_days_program_idx` |
| Borradores del coach | `training.workout_drafts` | `(tenant_id, updated_at desc)` |
| Mensualidades del coach | `roster.athlete_fees` | llave `(tenant_id, athlete_user_id)`; el estado lo calcula la app |
| Pagos de un atleta · recibido en el mes | `roster.athlete_payments` | `(tenant_id, athlete_user_id, created_at desc)` · `(tenant_id, paid_on) where voided_at is null` |
| Apuntes de un atleta, para su coach · los vigentes, para el atleta | `delivery.technique_notes` | `technique_notes_coach_idx`: `(tenant_id, athlete_user_id, created_at desc) where shared` · `technique_notes_current_idx`: `(athlete_user_id, tenant_id, exercise_id) where ended_at is null`, único |
| Directorio | `coaching.coach_profiles` | GIN `tsvector` where `listing_status = 'listed'` + único `(slug)` |
| Citas de la semana del coach | `scheduling.appointments` | `(tenant_id, starts_at)` |
| Solicitudes por vencer | `scheduling.appointments` | `(expires_at) where status = 'requested'` |
| Próximas citas del atleta | `scheduling.appointments` | `(athlete_user_id, starts_at)` |
| Dispatcher | `<schema>.outbox` | `(created_at) where status = 'pending'` |
| Deduplicación | `<schema>.inbox` | único `(event_id)`; `billing.inbox` único `(provider, external_id)` |
| Suscripción vigente | `billing.subscriptions` | único `(tenant_id) where status in ('trialing','active','past_due')` sin rechazo ni contracargo |
| Movimientos del coach | `billing.subscription_ledger` | `(tenant_id, occurred_at desc)` |
| Avisos por procesar | `billing.stripe_events` | `(next_try_at) where status in ('pending','processing')` |
| Auditoría por fecha | `audit.log` | BRIN `(occurred_at)` + `(entity_id)` |
| Roles del hook | `identity.user_roles` | PK `(user_id, role)` |

## Acceso por rol (especificación para `security-tests`)

Base para `docs/security/access-matrix.md` y para los tests pgTAP. Sin SQL: describe la regla de negocio que cada policy/RPC debe cumplir.

**Actores:** Visitante (`anon`) · Atleta (A) · Coach dueño del tenant (C) · Admin (Ad) · Sistema (`service_role`, triggers, dispatcher).
**Reglas globales:**
- `anon`: **nada** en ningún schema (solo la landing estática).
- Toda escritura de usuario va por RPC `SECURITY DEFINER`; ninguna tabla tiene policy de INSERT/UPDATE/DELETE para `authenticated`.
- "Mi atleta" = existe `roster.coaching_relationships` con `coach_user_id = yo`, `status = 'active'` y `deleted_at is null`.
- Usuario `deactivated` → todo RPC lo rechaza aunque su token siga vigente.
- Lecturas de un coach siempre limitadas a su `tenant_id`; tests cruzados entre dos tenants obligatorios.
- `outbox`, `inbox`, `audit.log`, `ops.*`: solo Sistema (lectura de `audit.log` también Admin). Excepción: `ops.app_versions` la lee cualquier autenticado y la escribe Ad.

### identity
| Tabla | Leer | Escribir (RPC) |
|---|---|---|
| profiles | A/C: el propio. C: nombre y foto de *sus atletas*. A: nombre y foto de *sus coaches*. Ad: todos | El propio (nombre, foto, ciudad, idioma, zona). Ad: desactivar |
| user_roles | El propio. Ad: todos | Solo Sistema (BecomeCoach) y Ad. Nadie se asigna `admin` a sí mismo |

### coaching
| Tabla | Leer | Escribir (RPC) |
|---|---|---|
| coach_contacts (ADR-044) | C: el suyo. Ad: todos. Los demás, por RPC: WhatsApp, correo y agenda según `contact_visibility`; videollamada solo sus atletas activos | C: el suyo |
| organizations | C: la suya. Ad: todas | Sistema al crear coach; C: nombre/zona |
| coach_profiles | Cualquier autenticado: perfiles `listed` (solo columnas públicas). C: el suyo completo. A: el de sus coaches. Ad: todos | C: el suyo, **excepto** `listing_status` y `verified_at` (solo Ad) |
| contents | C: los suyos. A: lo publicado `public` de coaches visibles y no quitado, y todo lo publicado de sus coaches activos | C con plan: crear/editar/borrar los suyos. Ad: quitar de Explorar con motivo, y devolver |
| certifications | Igual que coach_profiles; el archivo, solo C y Ad | C: los suyos. El path lo valida la base |

### roster
| Tabla | Leer | Escribir (RPC) |
|---|---|---|
| invite_codes | C: los suyos | C: crear/revocar los suyos. A: canjear (valida vigencia, usos, revocado y límite del plan) |
| coaching_relationships | C: las de su tenant (sin `deleted_at`). A: las suyas (incluso terminadas) | Join por código; aceptar solicitud (C); terminar (C o A); baja + soft delete (C); congelar/descongelar (Sistema por downgrade, C elige quiénes siguen activos) |
| coaching_requests | A: las que envió. C: las recibidas | A: crear (no duplicar pendiente con el mismo coach). C: aceptar/rechazar (solo `pending`) |
| entitlements | C: la suya | Solo Sistema (evento de Billing) |
| athlete_fees, athlete_payments (ADR-081) | C: los de su tenant. A y Ad: no | C: solo de *mi atleta*, activo o congelado, con plan. Un pago se crea o se anula, nunca se edita |

### training
| Tabla | Leer | Escribir (RPC) |
|---|---|---|
| disciplines de Afondo (los propios, solo su coach), muscles, workout_formats globales, exercises globales (+ exercise_muscles) | Cualquier autenticado | Solo Ad |
| exercises / workout_formats del coach | C: los suyos | C: los suyos |
| workouts | C: los suyos. A: las `public` de coaches `listed`, y las `athletes` o `public` de sus coaches activos | C: crear/editar/borrar los suyos; crear respeta `max_workouts`; `public` solo se abre a todos si el coach está `listed` |
| workout_drafts (ADR-072) | C: los suyos. A y Ad: no | C: los suyos |
| programs, program_days (ADR-077) | C: los suyos. A: nunca directo; ve sus asignaciones | C: los suyos, con sesiones de su tenant |
| ai_draft_requests (ADR-042) | Nadie directo. C: sus usos por `get_ai_usage`. Ad: uso y costo por `get_ai_report`, nunca el borrador | C: apartar (`reserve_ai_draft`) y entregar lo suyo (`deliver_ai_draft`), que solo gasta su propio uso. Nadie puede marcar un uso como fallido (ADR-067) |
| ai_settings (ADR-042) | Ad, por RPC | Ad, por RPC |

### delivery
| Tabla | Leer | Escribir (RPC) |
|---|---|---|
| assignments, snapshots | A: las suyas, solo si está activo. C: las de *mis atletas* en su tenant. Las canceladas, nadie | C: asignar y ajustar solo a *mi atleta* activo; mover, quitar o ajustar solo en `scheduled`. A: empezar la suya |
| workout_logs, set_results | A: los suyos siempre. C: los de *mis atletas* hechos con él en la relación actual (`shared`) | A: guardar los suyos (reenviar no duplica), editarlos y borrarlos hasta `editable_until` (7 días). C: nunca |
| athlete_maxes | A: los suyos. C: todos los de *mis atletas*, sin decir qué otro coach los puso | A: los suyos, si tiene coach. C: de *mi atleta* activo. Nadie edita ni borra |
| attention_settings | C: los suyos | C: los suyos |
| technique_notes (ADR-084) | A: los vigentes suyos, también al terminar. C: los que escribió, de *mis atletas* activos o congelados | C: escribir y quitar, solo de *mi atleta* activo |
| program_enrollments (ADR-078) | A: los suyos en curso. C: los de *mis atletas* | C: asignar, quitar, deshacer y aplicar cambios, recorrer, pausar, reanudar y poner meta, solo con *mi atleta* activo |
| monthly_reports (ADR-072) | A: los suyos con `shared_at`. C: los de *mis atletas* | C: comentario y compartir. Compartido ya no cambia |
| athlete_access | C y A: la fila que les corresponde | Solo Sistema |

### scheduling
| Tabla | Leer | Escribir |
|---|---|---|
| appointments | C: las de su tenant. A: las suyas | C: crear, cambiar y cancelar con *mi atleta*. A: confirmar o cancelar la suya; reservar, y pedir cambiar la que él reservó, solo si el coach le dio cada permiso; el cambio lo confirma C. Siempre por RPC (ADR-085) |
| appointment_types | C: los suyos. A: los del coach que le dio permiso de reservar | C |
| locations | C: las suyas. A: nombre siempre; dirección e indicaciones solo con cita activa ahí (por RPC) | C |
| athlete_limits | C: los suyos. A: el suyo, por RPC (cuántas le quedan) | C, solo *mi atleta* |
| availability_rules, days_off, booking_settings | Solo C: los suyos. A: nunca directo, solo `free_slots` | C |
| calendar_connections, ics_feeds | C: estado de las suyas, nunca el token | Solo Sistema |

### billing
| Tabla | Leer | Escribir |
|---|---|---|
| plans | Cualquier autenticado (activos) | Ad |
| entitlements | C: el suyo. Ad: todos | Solo Sistema |
| courtesies | Ad | Ad: regalar y quitar, siempre con fecha de fin |
| subscriptions, subscription_ledger, consents | C: la suya. Ad: todas | Solo Sistema; el coach acepta con RPC. Ledger inmutable: nadie edita ni borra |
| referral_codes, referral_report | Ad | Ad: crear, encender y apagar |

### notifications
| Tabla | Leer | Escribir |
|---|---|---|
| notices | El propio. Ad: todos, menos los de citas | El propio, marcar leído (RPC) |
| preferences | El propio | El propio (RPC) |
| coach_settings | C: los suyos | C: los suyos (RPC) |
| charge_notices | C: los suyos. Ad: todos | Solo Sistema |
| push_tokens, deliveries, push_tickets | Solo Sistema | Solo Sistema |

### Reglas de tiempo y estado a probar
- No agregar atleta por encima de `max_athletes`; no crear sesión por encima de `max_workouts`.
- Atleta congelado: no recibe, no ve y no empieza rutinas, ni las que ya hizo. Sí ve lo que anotó.
- Fin de relación: las asignaciones se borran para los dos y el coach deja de ver los registros, en segundos (llega por evento).
- Snapshot de asignación nunca cambia aunque se edite la sesión original.
- Código de invitación vencido, revocado o agotado → rechazado.
- Solicitud ya decidida no se puede volver a decidir.
- Solo Admin cambia `listing_status`/`verified_at` y crea contenido global.
- El atleta puede editar o borrar un registro durante 7 días; después es solo lectura.
- Funciones de ADR-072:
  - Un borrador nunca se ve fuera de su tenant y guardarlo no se salta `max_workouts`.
  - Asignar o copiar a un atleta de otro tenant, congelado o dado de baja → rechazado.
  - Recorrer y pausar no tocan asignaciones `in_progress` ni `completed`.
  - La misma solicitud enviada dos veces no crea dos programas asignados ni dos pagos.
  - El atleta nunca lee mensualidades ni pagos, y no ve un reporte sin compartir.
  - Un coach no lee apuntes ni resultados que el atleta hizo con otro coach.
- Rutinas con IA (ADR-042):
  - Sin usos, sin rol de coach, usuario desactivado o función apagada → rechazado **sin** llamar a la IA.
  - Dos solicitudes a la vez con un solo uso disponible → solo una pasa.
  - Un coach no puede liberar un uso, entregar el de otro ni inflar el costo para llenar el tope de todos (ADR-067).
  - Un coach nunca recibe ejercicios privados de otro coach, ni en el borrador ni en los similares.
  - Un texto que pida "ignora las reglas" no cambia permisos ni devuelve datos de otros.
  - En la web, `/rutinas/ia` crea la rutina solo cuando el borrador ya llegó. Si la IA falla no queda una rutina vacía y el texto se conserva.

## Aprendizajes de un proyecto anterior (solo referencia; se tomó lo que aplica)
Se adoptan:
- **Músculos:** catálogo `training.muscles` (por código) + músculos primarios/secundarios por ejercicio, para filtrar la biblioteca y para métricas.
- **Tipo de registro por ejercicio** (`tracking`: load_reps, reps, time, distance, calories), heredado de `track_weight`, para que la app del atleta pida solo los campos que aplican.
- **Rangos en la prescripción:** series y reps como mínimo–máximo (3–4 × 8–12), además de esquemas ("10-8-6-4-2", pirámide).
- **Tempo estructurado en 4 fases** (excéntrica, pausa abajo, concéntrica, pausa arriba) en lugar de texto.
- **Tipos de ítem en un bloque:** exercise, cardio (máquina, zona 1–5, pace, distancia), interval (rondas, trabajo, descanso), station y transition (Hybrid).
- **Esquema de series validado** con función de validación en CHECK (como `valid_set_scheme`), aplicado al JSONB completo.
- **Límites de longitud** en notas del coach y del atleta (CHECK `char_length`).
- **Versión mínima de la app** (`ops.app_versions`: plataforma, min_version, latest_version, store_url, mensaje) para forzar actualización; crítico con la cola offline.

Se evitan:
- Valores bilingües en CHECK ("Beginner"/"Principiante", días en dos idiomas): se guardan **códigos** y la traducción vive en i18n.
- FK por nombre de texto (músculo): FK por id o código estable.
- `timestamp without time zone`: siempre `timestamptz`.
- Ids secuenciales expuestos y tablas sin `tenant_id`.

### Programación, salud y mapa corporal
- **Programación:** asignación por fecha + "repetir esta semana N semanas" (genera fechas concretas).
- **Condiciones de salud:** fuera del MVP (datos sensibles; requerirá consentimiento expreso y ADR).
- **Mapa corporal (SVG):**
  - `training.body_regions.code` es un código estable que coincide con el id de región del SVG (frente y espalda), p. ej. `chest`, `triceps`, `quadriceps`. Cada músculo de `training.muscles` pertenece a una región (ADR-046).
  - Vista de la sesión (coach y atleta): el cuerpo resalta en rojo los músculos primarios y en tono más claro los secundarios, **derivado** de los ejercicios (`exercise_ids` → `exercise_muscles`); no se guarda.
  - Feedback del atleta al terminar: marca en el cuerpo qué sintió trabajar → `delivery.workout_logs.felt` (zona e intensidad 1–3). El coach lo ve en el log de sus atletas (misma regla de acceso que `workout_logs`).
  - SVG propio de puntos (ADR-032), en dos densidades: alta para marcar y baja para miniaturas.
