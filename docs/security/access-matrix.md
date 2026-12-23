# Matriz de acceso

**Estado: confirmada por luis, 2026-12-23.** Cubre la migración 1 (`identity`, `ops`, `audit`). La sección "Coaching" (migración 2) también está confirmada, misma fecha. Base: "Acceso por rol" de `docs/architecture.md`.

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

## Endpoints
Ninguno todavía.
