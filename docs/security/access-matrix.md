# Matriz de acceso

**Estado: confirmada por luis, 2026-12-23.** Cubre la migración 1 (`identity`, `ops`, `audit`). Base: "Acceso por rol" de `docs/architecture.md`.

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

## Endpoints
Ninguno todavía.
