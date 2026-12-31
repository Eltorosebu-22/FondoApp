# Matriz de acceso

**Estado: confirmada por luis, 2026-12-23.** Cubre la migración 1 (`identity`, `ops`, `audit`). La sección "Coaching" (migración 2) también está confirmada, misma fecha. La sección "Roster" (migración 3) también está confirmada, misma fecha. Base: "Acceso por rol" de `docs/architecture.md`.

## Actores
| Actor | Descripción | Claims de prueba |
|---|---|---|
| `anon` | Sin sesión | — |
| `athlete` | Atleta activo | `{"roles":["athlete"]}` |
| `coach_a` | Coach del tenant A | `{"roles":["athlete","coach"],"tenant_id":"A"}` |
| `coach_b` | Coach de otro tenant | `{"roles":["athlete","coach"],"tenant_id":"B"}` |
| `off` | Usuario desactivado con token aún vigente | `{"roles":["athlete"]}` |
| `admin_1fa` | Admin sin segundo factor | `{"roles":["admin","athlete"],"aal":"aal1"}` |
| `admin` | Admin con segundo factor | `{"roles":["admin","athlete"],"aal":"aal2"}` |

La base no confía en `roles` ni en `tenant_id` del token: consulta sus tablas. De los claims usa `sub` y `aal`.

## Recursos
✅ permitido · ❌ negado · 🔸 solo lo propio

| Recurso | Acción | anon | athlete | coach_a | coach_b | off | admin_1fa | admin | Condiciones |
|---|---|---|---|---|---|---|---|---|---|
| `identity.profiles` | leer | ❌ | 🔸 | 🔸 | 🔸 | 🔸 | 🔸 | ✅ | Nombre y foto de mis atletas o coaches: llega con `roster` |
| `identity.user_roles` | leer | ❌ | 🔸 | 🔸 | 🔸 | 🔸 | 🔸 | ✅ | |
| `identity.profiles`, `identity.user_roles` | escribir directo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC |
| `identity.outbox` | todo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo Sistema |
| `identity.update_my_profile()` | ejecutar | ❌ | 🔸 | 🔸 | 🔸 | ❌ | 🔸 | 🔸 | Usuario activo |
| `identity.become_coach()` | ejecutar | ❌ | 🔸 | 🔸 | 🔸 | ❌ | 🔸 | 🔸 | Usuario activo; repetir devuelve el mismo tenant |
| `identity.deactivate_user()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | No a sí mismo; solo desde `active` |
| `identity.custom_access_token_hook()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo `supabase_auth_admin` |
| `ops.app_versions` por `public.get_app_version()` | leer | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | |
| `public.set_app_version()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | Mínima ≤ última |
| `ops.rate_limits`, `ops.event_handlers` | todo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo Sistema |
| `ops.check_rate_limit()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo servidor |
| `audit.log` | leer | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | Schema no expuesto en la API |
| `audit.log` | escribir | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo triggers |

## Coaching (migración 2)
Actores extra: `mine` = atleta activo de coach_a · `frozen` = atleta congelado de coach_a · `other` = usuario sin relación. `coach_b` cuenta como `other` frente a coach_a. El usuario desactivado no puede ejecutar ningún RPC.

| Recurso de coach_a | Acción | anon | other | frozen | mine | coach_a | coach_b | admin (2FA) | Condiciones |
|---|---|---|---|---|---|---|---|---|---|
| `coaching.organizations` | leer | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ✅ | |
| `coaching.coach_profiles` | leer, sin listar | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ | ✅ | |
| `coaching.coach_profiles` | leer, listado | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | Todas sus columnas son públicas |
| `coaching.coach_contacts` | leer directo | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ✅ | |
| `get_coach_contact()`: WhatsApp, correo, agenda | `athletes` | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | El dueño y el admin leen la tabla |
| `get_coach_contact()`: WhatsApp, correo, agenda | `public` | ❌ | cond: | cond: | ✅ | cond: | cond: | cond: | `cond:` solo si está listado |
| `get_coach_contact()`: WhatsApp, correo, agenda | `nobody` | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | |
| `get_coach_contact()`: videollamada | siempre | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | 100 consultas por hora |
| `coaching.athlete_access` | leer | ❌ | ❌ | 🔸 | 🔸 | ✅ | ❌ | ❌ | |
| Todas las tablas | escribir directo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC |
| `coaching.outbox`, `coaching.inbox` | todo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo Sistema |
| `update_my_organization()`, `update_my_coach_profile()`, `update_my_contact()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | Cada coach solo edita lo suyo |
| `list_coach()`, `unlist_coach()`, `verify_coach()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | Listar exige perfil completo y coach activo |
| `ops.dispatch_events()`, `ops.purge_old_rows()`, handlers | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo Sistema |

## Roster (migración 3)
Actores: `mine` = atleta activo o congelado de coach_a · `ex` = atleta cuya relación con coach_a terminó · `other` = usuario sin relación. El usuario desactivado no puede ejecutar ningún RPC.

| Recurso de coach_a | Acción | anon | other | ex | mine | coach_a | coach_b | admin | Condiciones |
|---|---|---|---|---|---|---|---|---|---|
| `roster.coaches`, `roster.entitlements` | leer | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | |
| `roster.invite_codes` | leer | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | |
| `roster.coaching_relationships` | leer | ❌ | ❌ | 🔸 | 🔸 | cond: | ❌ | ❌ | `cond:` no ve a quien dio de baja; sí a quien se fue |
| `roster.coaching_requests` | leer | ❌ | 🔸 | 🔸 | 🔸 | ✅ | ❌ | ❌ | |
| Todas las tablas | escribir directo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC |
| `roster.outbox`, `roster.inbox`, funciones internas y handlers | todo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo Sistema |
| `create_invite_code()`, `revoke_invite_code()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | Máximo 50 sin usar; vence en 7 días |
| `join_with_invite_code()` | ejecutar | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | Un uso; respeta el límite del plan; 10 intentos por hora |
| `send_coaching_request()` | ejecutar | ❌ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ | Solo a coach del directorio; una abierta; 10 al día |
| `accept_coaching_request()`, `decline_coaching_request()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | Solo `pending`; aceptar respeta el límite |
| `end_relationship()` | ejecutar | ❌ | ❌ | ❌ | 🔸 | ✅ | ❌ | ❌ | No termina dos veces |
| `identity.list_my_athletes()` | nombre, foto, WhatsApp | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | Solo activos y congelados |
| `identity.list_my_coaches()` | nombre, foto | ❌ | ❌ | ❌ | 🔸 | 🔸 | 🔸 | 🔸 | Solo sus propios coaches |
| `identity.list_my_requesters()` | nombre, foto | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | Solo solicitudes abiertas |
| `identity.athlete_access`, `identity.request_access`, `identity.inbox` | leer directo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | |

"Ejecutar ❌" en funciones de coach significa sobre los datos de coach_a: coach_b las usa solo con lo suyo.

## Training, catálogo (migración 4)
**Confirmada por luis, 2026-12-23.** Actores: `athlete` = cualquier cuenta que no es coach, también los atletas de coach_a. El usuario desactivado no puede ejecutar ningún RPC; conserva la lectura de lo suyo.

| Recurso | Acción | anon | athlete | coach_a | coach_b | admin_1fa | admin | Condiciones |
|---|---|---|---|---|---|---|---|---|
| Tipos de rutina de Afondo (`training.disciplines`), `body_regions`, `muscles`, `exercise_groups` | leer | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | |
| Ejercicios (con sus músculos) y formatos de Afondo | leer | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | Incluye archivados |
| Ejercicios (con sus músculos) y formatos de coach_a | leer | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | |
| `training.coaches`, `hidden_formats` de coach_a | leer | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | |
| Todas las tablas | escribir directo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC |
| `training.outbox`, `training.inbox`, funciones internas (`purge_archived()` incluida) y handler | todo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo Sistema |
| `create_exercise()`, `create_format()` en la cuenta propia | ejecutar | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ | Máximo 500 ejercicios en uso y 200 formatos |
| `create_exercise()`, `create_format()` de Afondo | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | Exige 2FA |
| `update_exercise()`, `set_exercise_archived()`, `update_format()`, `set_format_archived()` sobre lo de coach_a | ejecutar | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | Archivado no se edita; restaurar respeta el máximo |
| Las mismas, sobre lo de Afondo | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | Exige 2FA; queda en `audit.log` |
| `copy_exercise()` | ejecutar | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ | Solo copia ejercicios de Afondo sin archivar |
| `set_format_in_use()`, `set_use_afondo_library()` | ejecutar | ❌ | ❌ | 🔸 | 🔸 | ❌ | ❌ | Solo cambia lo que ve su cuenta |

## Training, rutinas (migración 5)
**Confirmada por luis, 2026-12-23.** Rutina de coach_a. Actores: `mine` = atleta activo · `frozen` = atleta congelado o ex atleta · `other` = usuario sin relación. El usuario desactivado no puede ejecutar ningún RPC.

| Recurso | Acción | anon | other | frozen | mine | coach_a | coach_b | admin | Condiciones |
|---|---|---|---|---|---|---|---|---|---|
| `training.workouts` `private` | leer | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | |
| `training.workouts` `athletes` | leer | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ | |
| `training.workouts` `public`, coach en el directorio | leer | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | Fuera del directorio: igual que `athletes`, y el admin sí la ve (migración 12) |
| `training.workouts` borrada | leer | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | |
| `training.workout_versions` | leer | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | Aunque la rutina sea `public` |
| `get_workout()` | ejecutar | ❌ | cond: | cond: | cond: | ✅ | cond: | cond: | `cond:` solo si puede leer la rutina. Incluye los ejercicios propios del coach que usa esa rutina |
| `training.entitlements` | leer | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | |
| `training.athlete_access` | leer | ❌ | ❌ | 🔸 | 🔸 | ❌ | ❌ | ❌ | Solo su propia fila |
| `listed_tenants()` | ejecutar | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | Ids de coaches del directorio, que ya son visibles |
| `create_workout()`, `copy_workout()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | Respetan el límite del plan |
| `save_workout()`, `set_workout_visibility()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | No si está borrada; `save` exige la última versión |
| `set_workout_deleted()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | Recuperar respeta el límite del plan |
| Todas las tablas; funciones internas y handlers | escribir o ejecutar directo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC o Sistema |

"Ejecutar ❌" en funciones de coach significa sobre lo de coach_a: coach_b las usa solo con lo suyo. Una rutina solo acepta ejercicios y formatos de Afondo o del mismo coach.

## Delivery, apuntes de técnica (migración 27)
**Confirmada por luis, 2026-12-31.** Pruebas: `supabase/tests/security/technique_notes.test.sql`. Actores: `athlete` = atleta de `coach_a` · `coach_a` = quien escribió el apunte · `coach_b` = otro coach, también de ese atleta.

| Recurso | Acción | anon | athlete | coach_a | coach_b | admin | Condiciones |
|---|---|---|---|---|---|---|---|
| `technique_notes` | leer | ❌ | cond: | cond: | ❌ | ❌ | Atleta: los vigentes suyos, siempre. Coach: los que escribió, con el atleta activo o congelado. Desactivado: nada |
| `save_technique_note()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | Atleta activo suyo; ejercicio suyo o de Afondo; hasta 500 letras |
| `remove_technique_note()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | Uno suyo, con el atleta activo |
| `technique_notes` | crear, editar o borrar directo | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC |
| Funciones internas | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | |

La bitácora y los eventos no guardan el texto.

## Roster, mensualidades (migración 26)
Confirmada por luis, 2026-12-31. Pruebas: `supabase/tests/security/athlete_fees.test.sql`. Actores: `athlete` = atleta de `coach_a` · `coach_a` = el dueño · `coach_b` = otro coach.

| Recurso | Acción | anon | athlete | coach_a | coach_b | admin | Condiciones |
|---|---|---|---|---|---|---|---|
| `athlete_fees`, `athlete_payments` | leer | ❌ | ❌ | ✅ | 🔸 | ❌ | El atleta no ve ni los suyos. Coach desactivado: nada. Sin plan sí las ve |
| `set_athlete_fee()`, `record_athlete_payment()` | ejecutar | ❌ | ❌ | cond: | 🔸 | ❌ | Con plan y solo de su atleta activo o congelado. Si cambió en otro equipo, no se aplica |
| `void_athlete_payment()`, `remove_athlete_fee()` | ejecutar | ❌ | ❌ | cond: | 🔸 | ❌ | Igual. De quien ya se fue, los pagos solo se ven |
| Las dos tablas | crear, editar o borrar directo | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC |
| Funciones internas | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | |

La bitácora y los eventos no guardan montos.

## Delivery, recorrer y pausar programas (migración 24)
**Confirmada por luis, 2026-12-30.** Pruebas: `program_moves.test.sql`, 135 de 135, y `paused_workouts.test.sql`, 14 de 14, en `supabase/tests/security/`.

| Recurso | Acción | anon | athlete | coach | otro coach | admin | Condiciones |
|---|---|---|---|---|---|---|---|
| `move_program()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | `cond:` programas suyos con atleta activo, de 1 a 50; de 1 a 180 días; no en pausa; el final hasta un año |
| `pause_program()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | `cond:` lo mismo; con fecha de regreso o sin ella |
| `resume_program()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | `cond:` en pausa y con atleta activo; no antes de que empezó la pausa |
| `set_program_goal()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | `cond:` atleta activo suyo; nombre y fecha juntos, o ninguno |
| `undo_program_change()` | deshacer un movimiento | ❌ | ❌ | cond: | ❌ | ❌ | `cond:` solo el último, hasta 1 día después |
| `list_paused_workouts()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | `cond:` lo escondido por una pausa sin fecha, de atletas suyos; hasta 400 días |
| `program_enrollments` | leer pausa y meta | ❌ | cond: | ✅ | ❌ | ❌ | `cond:` el suyo y activo |

## Delivery, asignar programas (migración 23)
**Confirmada por luis, 2026-12-30.** Programa de coach_a que sigue un atleta suyo. El usuario desactivado no puede ejecutar nada.

| Recurso | Acción | anon | atleta | coach_a | coach_b | admin | Condiciones |
|---|---|---|---|---|---|---|---|
| `program_enrollments` | leer | ❌ | cond: | ✅ | ❌ | ❌ | `cond:` el suyo y activo; el congelado no |
| `program_enrollments` | escribir directo | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC |
| `preview_program()` | ejecutar | ❌ | ❌ | ✅ | ❌ | ❌ | *Invoker*: a los demás les sale en cero |
| `assign_program()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | `cond:` programa suyo y atletas activos suyos; de 1 a 50; 1 principal y 2 complementos; de hoy a un año |
| `end_program()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | `cond:` atleta suyo, activo o congelado; conserva lo empezado y lo hecho |
| `undo_program_change()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | `cond:` lo hecho por él, hasta 1 día después, con el atleta activo |
| `update_followers()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | `cond:` atletas activos suyos que siguen ese programa; lo ajustado solo si lo pide |
| `apply_calendar_changes()`, `apply_program_changes()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | Igual que antes; el tope por día sube de 3 a 6 |

## Training, programas (migración 22)
**Confirmada por luis, 2026-12-30.** Programas de coach_a. El usuario desactivado no ve ni ejecuta nada.

| Recurso | Acción | anon | atleta | coach_a | coach_b | admin | Condiciones |
|---|---|---|---|---|---|---|---|
| `programs`, `program_days` | leer | ❌ | ❌ | ✅ | ❌ | ❌ | También sin plan |
| `programs`, `program_days` | escribir directo | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC |
| `create_program()`, `copy_program()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | `cond:` con plan; 1 a 24 semanas; máximo 100 programas |
| `apply_program_changes()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | `cond:` con plan, versión vigente, no borrado; hasta 6 rutinas por día (migración 23); solo rutinas de su tenant |
| `adjust_program_day()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | `cond:` con plan y versión vigente; no cambia la plantilla |
| `set_program_deleted()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | `cond:` con plan; se recupera durante 30 días |

## Delivery, lo último que hizo (migración 21)
**Confirmada por luis, 2026-12-30.** Registros de un atleta de coach_a. El usuario desactivado no puede ejecutar nada.

| Recurso | Acción | anon | atleta | coach_a | coach_b | admin | Condiciones |
|---|---|---|---|---|---|---|---|
| `get_last_results()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | `cond:` atleta activo o congelado de coach_a, y solo lo que hizo con coach_a. Al terminar la relación ya no lo ve |

## Training, borrador de la rutina (migración 20)
**Confirmada por luis, 2026-12-30.** Borrador de coach_a. `mine` = atleta activo de coach_a, aunque la rutina sea pública · `frozen` = atleta congelado. El usuario desactivado no puede ejecutar nada.

| Recurso | Acción | anon | mine | frozen | coach_a | coach_b | admin | Condiciones |
|---|---|---|---|---|---|---|---|---|
| `training.workout_drafts` | leer | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | |
| `save_workout_draft()` | ejecutar | ❌ | ❌ | ❌ | cond: | ❌ | ❌ | `cond:` con plan, rutina sin borrar y sin cambios más nuevos en otro equipo |
| `finish_workout_draft()` | ejecutar | ❌ | ❌ | ❌ | cond: | ❌ | ❌ | Lo mismo, más las revisiones de `save_workout()` |
| `discard_workout_draft()` | ejecutar | ❌ | ❌ | ❌ | cond: | ❌ | ❌ | Solo el borrador que tiene enfrente |
| Tabla y `lock_my_workout()` | escribir o ejecutar directo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC |

## Training, tipos de rutina (migración 19)
**Confirmada por luis, 2026-12-30.** `mine` = atleta activo de coach_a. El usuario desactivado no puede ejecutar nada.

| Recurso | Acción | anon | mine | coach_a | coach_b | admin | Condiciones |
|---|---|---|---|---|---|---|---|
| Tipos propios de coach_a y `hidden_disciplines` de coach_a | leer | ❌ | ❌ | ✅ | ❌ | ❌ | El atleta recibe solo el nombre dentro de su rutina |
| `create_discipline()` | ejecutar | ❌ | ❌ | ✅ | ✅ | ❌ | En su cuenta; máximo 30 propios |
| `rename_discipline()` sobre uno de coach_a | ejecutar | ❌ | ❌ | ✅ | ❌ | ❌ | Los de Afondo no se renombran |
| `set_discipline_in_use()` | ejecutar | ❌ | ❌ | 🔸 | 🔸 | ❌ | Solo cambia lo que ve su cuenta; siempre queda uno |
| Usar un tipo de coach_a en una rutina | crear, guardar | ❌ | ❌ | ✅ | ❌ | ❌ | Lo impide un trigger en `training.workouts` |
| Ambas tablas; funciones internas | escribir o ejecutar directo | ❌ | ❌ | ❌ | ❌ | ❌ | |

## Training, rutinas con IA (migraciones 17 y 18)
**Confirmadas por luis, 2026-12-29.** La 18 quita el rol `ai_drafts_api` y cambia `finish_ai_draft()` por `deliver_ai_draft()`. El usuario desactivado no puede ejecutar nada.

| Recurso | Acción | anon | athlete | coach_a | coach_b | admin_1fa | admin | Condiciones |
|---|---|---|---|---|---|---|---|---|
| `reserve_ai_draft()` | ejecutar | ❌ | ❌ | ✅ | 🔸 | ❌ | ❌ | Con plan, usos del mes, menos de 10 intentos sin resultado hoy, función encendida y bajo el tope global. Un id de otro coach se rechaza |
| `get_ai_usage()` | ejecutar | ❌ | ❌ | 🔸 | 🔸 | ❌ | ❌ | Solo lo suyo, sin costo ni modelo |
| `deliver_ai_draft()` | ejecutar | ❌ | ❌ | ✅ | 🔸 | ❌ | ❌ | Solo lo suyo, apartado y sin vencer. Gasta un uso; el costo no pasa de lo apartado |
| `get_ai_report()`, `set_ai_settings()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | Exige 2FA. Nunca incluye borradores; los ajustes quedan en `audit.log` |
| `training.ai_draft_requests`, `ai_settings`; funciones internas | todo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC o Sistema |

Edge Function `ai-workout-draft` (privada): sin sesión o con sesión falsa, 401; atleta, 403; sin usos, apagada o con el tope lleno, 409, siempre sin llamar a la IA. Usa solo la sesión del coach, nunca `service_role`.

El hallazgo H1 (el rol alcanzaba el esquema `net`) se resuelve al quitar el rol: ya no hay entrada directa a la base.

## Delivery, asignaciones (migración 6)
**Confirmada por luis, 2026-12-23.** Asignación de coach_a a `mine`. Actores: `mine` = ese atleta activo · `frozen` = congelado · `ex` = cuando la relación terminó (se borran sus asignaciones) · `other` = cualquier otra persona, también otros atletas de coach_a. El usuario desactivado no puede ejecutar ningún RPC.

| Recurso | Acción | anon | other | ex | frozen | mine | coach_a | coach_b | admin | Condiciones |
|---|---|---|---|---|---|---|---|---|---|---|
| `delivery.assignments` | leer | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ | El congelado no ve ninguna, ni las hechas. Las quitadas no las ve nadie |
| `delivery.snapshots` | leer | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ | El atleta, solo la copia vigente de lo que puede ver |
| `delivery.athlete_access` | leer | ❌ | ❌ | 🔸 | 🔸 | 🔸 | ✅ | ❌ | ❌ | |
| `delivery.coaches` | leer | ❌ | ❌ | ❌ | ❌ | ❌ | 🔸 | 🔸 | ❌ | |
| `apply_calendar_changes()`: asignar, copiar, mover | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | Atleta activo; máximo 3 por día; no toca lo empezado ni lo pasado |
| `apply_calendar_changes()`: quitar | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | También con atleta congelado; no toca lo empezado ni lo pasado |
| `adjust_assignment()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | Atleta activo; antes de empezarla; exige la última copia |
| `start_assignment()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | Cualquier día |
| Todas las tablas; funciones internas, handlers y contrato de `training` | escribir o ejecutar directo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC o Sistema |

## Delivery, resultados y 1RM (migración 7)
**Confirmada por luis, 2026-12-23.** Registro de `mine` hecho con coach_a. Actores: `mine` = ese atleta, activo o congelado · `ex` = sin ningún coach, porque la relación terminó · `coach_a` = mientras sea su atleta · `coach_new` = otro coach actual de ese atleta · `other` = cualquier otra persona, también coaches y atletas ajenos.

| Recurso | Acción | anon | other | ex | mine | coach_a | coach_new | admin | Condiciones |
|---|---|---|---|---|---|---|---|---|---|
| `delivery.workout_logs`, `set_results` | leer | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | coach_a: solo lo de la relación actual; si termina deja de verlo y no regresa |
| `save_workout_log()`: guardar | ejecutar | ❌ | ❌ | cond: | ✅ | ❌ | ❌ | ❌ | Solo su asignación; una vez por asignación; `cond:` solo lo que hizo antes de terminar; queda solo para él. 100 por hora |
| `save_workout_log()`: editar | ejecutar | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | 7 días; exige la última versión |
| `delete_workout_log()` | ejecutar | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | 7 días |
| `list_athlete_maxes()` | ejecutar | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ❌ | Quién lo puso solo lo ven el atleta y ese mismo coach |
| `record_max()` | ejecutar | ❌ | ❌ | ❌ | ✅ | cond: | cond: | ❌ | `cond:` atleta activo y ejercicio suyo o de Afondo |
| Todas las tablas, `athlete_maxes` directo, funciones internas | leer o escribir directo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC o Sistema |

## Delivery, análisis (migración 8)
**Confirmada por luis, 2026-12-28.** Actores: `coach_a` = el dueño · `other` = cualquier otra persona, también sus atletas.

| Recurso | Acción | anon | other | coach_a | coach_b | admin | Condiciones |
|---|---|---|---|---|---|---|---|
| `get_analysis()` | ejecutar | ❌ | ❌ | ✅ | 🔸 | ❌ | Solo sus atletas activos; 4 o 12 semanas |
| `delivery.attention_settings` | leer | ❌ | ❌ | ✅ | 🔸 | ❌ | |
| `update_attention_settings()` | ejecutar | ❌ | ❌ | ✅ | 🔸 | ❌ | Solo los suyos |
| `delivery.attention_settings` | escribir directo | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC |

## Billing, planes y cortesías (migración 9)
Confirmada por luis, 2026-12-28. Actores: `coach_a` = el dueño · `coach_b` = otro coach · `other` = cualquier otra persona, también sus atletas. `admin` exige segundo factor.

| Recurso | Acción | anon | other | coach_a | coach_b | admin | Condiciones |
|---|---|---|---|---|---|---|---|
| `billing.plans` | leer | ❌ | ✅ | ✅ | ✅ | ✅ | Solo activos; el admin, todos |
| `billing.entitlements` | leer | ❌ | ❌ | ✅ | 🔸 | ✅ | |
| `billing.courtesies` | leer | ❌ | ❌ | ❌ | ❌ | ✅ | |
| `grant_courtesy()`, `end_courtesy()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ✅ | Plan de pago, fecha futura, máximo 2 años |
| `roster.choose_active_athletes()` | ejecutar | ❌ | ❌ | cond: | 🔸 | ❌ | Antes de bajar, las veces que quiera; después, una vez en 7 días |
| `roster.unfreeze_athlete()` | ejecutar | ❌ | ❌ | cond: | 🔸 | ❌ | Solo si hay lugar en el plan |
| Crear o editar rutinas, ejercicios y formatos; invitar | ejecutar | ❌ | ❌ | cond: | 🔸 | — | Solo con un plan vigente; si no, error `PT402`. Leer sí puede |
| Todas las tablas, límites y funciones internas | escribir o ejecutar directo | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC o Sistema |

## Billing, cobro con Stripe (migración 10)
Confirmada por luis, 2026-12-28. Actores: `coach_a` = el dueño · `coach_b` = otro coach · `other` = cualquier otra persona. `service` = Edge Functions. `admin` exige segundo factor.

| Recurso | Acción | anon | other | coach_a | coach_b | admin | service | Condiciones |
|---|---|---|---|---|---|---|---|---|
| `subscriptions`, `subscription_ledger`, `consents` | leer | ❌ | ❌ | ✅ | 🔸 | ✅ | ❌ | |
| `get_quote()` | ejecutar | ❌ | ❌ | ✅ | 🔸 | ❌ | ❌ | 40 por hora |
| `prepare_checkout()` | ejecutar | ❌ | ❌ | cond: | 🔸 | ❌ | ❌ | Acepta el cobro, mismo precio que vio, sin suscripción abierta ni contracargo |
| `prepare_change()` | ejecutar | ❌ | ❌ | cond: | 🔸 | ❌ | ❌ | Con suscripción y sin cobro pendiente |
| `referral_codes`, `referral_redemptions`, `referral_report` | leer | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | |
| `create_referral_code()`, `set_referral_code_active()`, `clear_dispute()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | |
| `sync_subscription()`, `record_movement()`, `dispute_won()`, avisos, cliente y contexto de pago | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | |
| `plan_prices`, `customers`, `trials`, `trial_cards`, `stripe_events` | leer | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | |
| `prices_to_publish()`, `save_plan_price()`, `active_price_id()` (migración 11) | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | Confirmada por luis, 2026-12-28 |
| Todas las tablas | escribir directo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC. El ledger no se edita ni se borra |

Edge Functions de cobro:

| Función | Clase | Quién la llama | Cómo se valida |
|---|---|---|---|
| `stripe-webhook` | Interna | Stripe | Firma del aviso, máximo 5 minutos de antigüedad; si no, 401 |
| `billing-worker` | Interna | pg_cron | Secreto compartido; si no, 401 |
| `billing` | Privada | El coach desde la web | Su sesión; la base decide con RPC y RLS. Sin sesión, 401 |

## Vitrina del coach (migración 12)
Confirmada por luis, 2026-12-28. Actores: `other` = cualquiera con sesión, sin coach · `athlete` = atleta activo de `coach_a` · `coach_a` = el dueño · `coach_b` = otro coach. `admin` exige segundo factor.

| Recurso | Acción | anon | other | athlete | coach_a | coach_b | admin | Condiciones |
|---|---|---|---|---|---|---|---|---|
| Perfil y certificaciones (sin archivo) | leer | ❌ | cond: | ✅ | ✅ | cond: | ✅ | Aprobado, con plan y no bloqueado |
| `coaching.contents` | leer | ❌ | cond: | ✅ | ✅ | cond: | 🔸 | Público, de coach visible, no quitado. El atleta, todo lo publicado. El admin, lo público |
| Rutina pública (`training.workouts`, `get_workout()`) | leer | ❌ | cond: | ✅ | ✅ | cond: | 🔸 | Igual que `contents` |
| `save_workout_log()` con rutina suelta o gratis | ejecutar | ❌ | cond: | ✅ | ❌ | cond: | cond: | Solo si puede verla; el registro solo lo ve quien la hizo |
| `save_content()`, `set_content_deleted()`, `request_listing()` | ejecutar | ❌ | ❌ | ❌ | cond: | 🔸 | ❌ | Con plan; si no, `PT402` |
| `save_certification()`, `delete_certification()`, `set_my_photo()` | ejecutar | ❌ | ❌ | ❌ | ✅ | 🔸 | ❌ | |
| `listing_requests`, `content_removals`, `workout_removals` (motivos) | leer | ❌ | ❌ | ❌ | ✅ | 🔸 | ✅ | |
| `reject_listing()`, `moderate_content()`, `moderate_workout()`, `resolve_reports()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | Rechazar y quitar piden motivo |
| `report()` | ejecutar | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | Solo lo que puede ver; 20 por día |
| `coaching.reports` | leer | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | |
| `set_coach_blocked()` y `coaching.blocks` | ejecutar, leer | ❌ | 🔸 | ❌ | 🔸 | 🔸 | 🔸 | No a su coach actual ni a sí mismo |
| Foto (`coach-photos/<tenant>/photo`) | subir, borrar | ❌ | ❌ | ❌ | ✅ | 🔸 | ❌ | JPG, PNG o WebP, 2 MB. Ver: cualquiera con el enlace, sin sesión |
| Archivo de certificación (`coach-certificates/<tenant>/<id>`) | subir, borrar | ❌ | ❌ | ❌ | ✅ | 🔸 | ❌ | PDF o imagen, 5 MB, solo de una certificación registrada |
| Archivo de certificación | leer | ❌ | ❌ | ❌ | ✅ | 🔸 | ✅ | |
| Todas las tablas nuevas y funciones internas | escribir o ejecutar directo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC o Sistema |

## Citas (migraciones 13 y 28)
**Lo que cambia con la migración 28 (ADR-085), confirmado por luis, 2026-12-31:** `athlete_access`, `appointment_types`, reservar, pedir cambios y confirmarlos. Pruebas: `scheduling_core.test.sql`, 190 de 190.

Confirmada por luis, 2026-12-28. Actores: `new` = sin relación con `coach_a` · `athlete` = atleta activo de `coach_a` · `frozen` = congelado, o su coach sin plan · `coach_a` = el dueño · `coach_b` = otro coach. El admin no ve citas de otros. `coach_b` y `admin`, si reservan con `coach_a`, valen como `new` en su propia cita.

| Recurso | Acción | anon | new | athlete | frozen | coach_a | coach_b | admin | Condiciones |
|---|---|---|---|---|---|---|---|---|---|
| `appointments` | leer | ❌ | 🔸 | 🔸 | 🔸 | ✅ | 🔸 | ❌ | Cada quien las suyas |
| `appointment_types` | leer | ❌ | ❌ | cond: | ❌ | ✅ | 🔸 | ❌ | `cond:` con permiso de reservar |
| `athlete_access` (permisos de reservar y mover) | leer | ❌ | ❌ | 🔸 | 🔸 | ✅ | 🔸 | ❌ | El atleta, solo el suyo |
| `set_athlete_booking()` | ejecutar | ❌ | ❌ | ❌ | ❌ | cond: | 🔸 | ❌ | Con plan y solo atletas activos suyos |
| `locations`, `availability_rules`, `days_off`, `booking_settings`, `athlete_limits`, `busy_blocks` | leer | ❌ | ❌ | ❌ | ❌ | ✅ | 🔸 | ❌ | |
| `free_slots()`, `bookings_left()`, `book_appointment()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | ❌ | ❌ | `cond:` con permiso de reservar; horas libres y dentro del límite |
| `change_appointment()` | ejecutar | ❌ | ❌ | cond: | ❌ | ❌ | ❌ | ❌ | Con permiso de mover, la que él reservó, dentro del plazo. Solo lo pide: la hora no cambia |
| `respond_move()` (confirmar o rechazar el cambio) | ejecutar | ❌ | ❌ | ❌ | ❌ | cond: | 🔸 | ❌ | Con plan, vigente y de la hora que vio |
| `confirm_appointment()` | ejecutar | ❌ | 🔸 | 🔸 | 🔸 | ❌ | ❌ | ❌ | La suya, antes de que empiece |
| `cancel_appointment()` | ejecutar | ❌ | 🔸 | 🔸 | 🔸 | ✅ | ❌ | ❌ | Antes de que empiece. También sin plan |
| `get_appointment_place()` (dirección o enlace) | ejecutar | ❌ | cond: | cond: | cond: | ✅ | ❌ | ❌ | Con su cita aceptada, hasta que termina |
| `create_appointment()`, `move_appointment()`, `respond_appointment()` | ejecutar | ❌ | ❌ | ❌ | ❌ | cond: | 🔸 | ❌ | Con plan. Agendar solo con un atleta activo |
| Guardar lugares, horarios, días libres, reglas, tipos y excepciones | ejecutar | ❌ | ❌ | ❌ | ❌ | cond: | 🔸 | ❌ | Con plan |
| Nombre y foto de una persona nueva (`identity.list_my_requesters()`) | leer | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | Mientras su cita no se rechace, venza o cancele |
| Todas las tablas, funciones internas y handlers | escribir o ejecutar directo | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC o Sistema |

## Avisos (migración 14)
Confirmada por luis, 2026-12-28. Actores: `athlete` = cualquier persona con sesión · `coach_a` = el dueño · `coach_b` = otro coach.

| Recurso | Acción | anon | athlete | coach_a | coach_b | admin | Condiciones |
|---|---|---|---|---|---|---|---|
| `notices` | leer | ❌ | 🔸 | 🔸 | 🔸 | cond: | Cada quien los suyos. Admin con 2FA: los de todos, menos los de citas |
| `preferences` | leer | ❌ | 🔸 | 🔸 | 🔸 | 🔸 | Cada quien los suyos |
| `coach_settings` | leer | ❌ | ❌ | ✅ | 🔸 | ❌ | |
| `charge_notices` | leer | ❌ | ❌ | ✅ | 🔸 | ✅ | Admin con 2FA |
| `charge_notices` | editar o borrar | ❌ | ❌ | ❌ | ❌ | ❌ | Ni Sistema: una vez enviado solo se anota, una vez, si llegó o rebotó |
| `push_tokens`, `deliveries`, `push_tickets`, `inbox` | leer | ❌ | ❌ | ❌ | ❌ | ❌ | Solo Sistema |
| `register_push_token()`, `remove_push_token()`, `mark_notices_read()`, `save_preferences()` | ejecutar | ❌ | 🔸 | 🔸 | 🔸 | 🔸 | Solo lo suyo. Máximo 5 teléfonos |
| `save_coach_settings()` | ejecutar | ❌ | ❌ | ✅ | 🔸 | ❌ | |
| `claim_deliveries()`, `finish_delivery()`, `tickets_to_check()`, `finish_tickets()`, `record_email_result()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | Solo `service_role` |
| Todas las tablas, funciones internas y handlers | escribir o ejecutar directo | ❌ | ❌ | ❌ | ❌ | ❌ | Solo por RPC o Sistema |

| Endpoint | Tipo | Quién lo llama | Sin permiso |
|---|---|---|---|
| `notifications-worker` | interno | pg_cron con secreto compartido | 401 |
| `resend-webhook` | interno | Resend con firma | 401 |

## Precios y términos (ADR-057)
Confirmada por luis, 2026-12-28. Pruebas: `supabase/tests/security/prices_and_terms.test.sql`, 37 de 37.

| Recurso | Acción | anon | athlete | coach | admin_1fa | admin | Condiciones |
|---|---|---|---|---|---|---|---|
| `public.get_public_prices()` | ejecutar | ✅ | ✅ | ✅ | ✅ | ✅ | Única función abierta a `anon`. Solo planes activos: código, nombre, tope de atletas y precios |
| `identity.terms_acceptances` | leer | ❌ | 🔸 | 🔸 | 🔸 | ✅ | |
| `identity.terms_acceptances` | escribir, editar o borrar | ❌ | ❌ | ❌ | ❌ | ❌ | Solo la escribe la base al crear la cuenta |

## Permiso para datos sensibles y cerrar la cuenta (ADR-088)
**Confirmada por luis, 2026-12-31.** Pruebas: `supabase/tests/security/consent_and_close.test.sql`. `mine` = la atleta dueña · `other` = cualquier otra persona, también otro tenant.

| Recurso | Acción | anon | mine | su coach | other | admin | Condiciones |
|---|---|---|---|---|---|---|---|
| `delivery.sensitive_consents` | leer | ❌ | ✅ | ❌ | ❌ | ❌ | Cada quien solo lo suyo |
| `delivery.sensitive_consents` | editar o borrar | ❌ | ❌ | ❌ | ❌ | ❌ | Ni la base: es la prueba |
| `set_sensitive_consent()` | ejecutar | ❌ | ✅ | 🔸 | 🔸 | 🔸 | Solo anota lo propio |
| `workout_logs`: rpe, notes, felt · `set_results`: rir | guardar | ❌ | 🔸 | ❌ | ❌ | ❌ | Sin permiso la base los deja vacíos y guarda lo demás |
| `close_my_account()` | ejecutar | ❌ | ✅ | ❌ | 🔸 | ❌ | Solo la propia, y no si es coach o admin |
| `reopen_my_account()` | ejecutar | ❌ | ✅ | ❌ | 🔸 | ❌ | Solo la propia y antes de 30 días; no sirve si la desactivó un admin |
| Resultados con la cuenta cerrada | leer | ❌ | ✅ | ❌ | ❌ | ❌ | Conserva la lectura de lo suyo; no ejecuta nada más que reabrir |
| `erase_closed()`, `on_account_erased()` | ejecutar | ❌ | ❌ | ❌ | ❌ | ❌ | Solo Sistema, una vez al día |

## Endpoints
Rutas del panel web. Deciden qué se muestra; los datos los protege la base. Probado el 2026-12-28 en navegador.

| Ruta | Anónimo | Atleta | Coach | Admin |
|---|---|---|---|---|
| `/` (página de inicio) | abre | a su inicio | a su inicio | a su inicio |
| `/terminos`, `/privacidad` | abre | abre | abre | abre |
| `/entrar`, `/crear-cuenta`, `/olvide` | abre | a su inicio | a su inicio | a su inicio |
| `/auth/confirmar` | abre | abre | abre | abre |
| `/descarga`, `/bienvenida`, `/nueva-contrasena` | a `/entrar` | abre | abre | abre |
| Panel (`/inicio`, `/atletas`, `/citas`, `/plan`, …) | a `/entrar` | a `/descarga` | abre | solo si también es coach |
| `/admin` | a `/entrar` | a `/descarga` | a `/inicio` | abre; sin dos pasos solo ofrece activarlos |
| `/codigo` | a `/entrar` | con dos pasos activados, todo lleva aquí hasta poner el código | igual | igual |
