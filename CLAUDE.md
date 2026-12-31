# CLAUDE.md

## Resumen
Plataforma para que coaches de cualquier disciplina (fuerza, funcional, carrera, movilidad, híbrido) diseñen sesiones por bloques y se las asignen a sus atletas; el atleta las ve por bloque, registra resultados (incluso sin señal) y marca en un mapa corporal lo que trabajó. Los coaches pagan una suscripción a la plataforma; los atletas no pagan. Mercado inicial: México (MXN, español). Nombre: **Afondo**. Marca, voz e interfaz: `docs/brand.md`.

## Precedencia
1. `docs/framework-jl.md` (Framework JL) — manda.
2. Este `CLAUDE.md` y los ADR de `docs/adr.md` (las excepciones al framework están documentadas como ADR).
3. `docs/brand.md` (pendiente).
4. Skills de `.claude/skills/`.

Documentos de referencia: `docs/requirements.md` (qué y por qué), `docs/architecture.md` (cómo), `docs/adr.md` (decisiones), `docs/auth-jwt-y-renderizado.md` (auth y PPR en Next), `docs/security/access-matrix.md` (generado por `security-tests`).

## Forma de trabajar con Claude
- Respuestas cortas y efectivas. Paso a paso; al terminar cada paso, mostrar la lista del flujo con lo hecho palomeado.
- Ante cualquier ambigüedad, **preguntar antes de avanzar** en opción múltiple (2 a 4 opciones, cada una con porqué y consecuencia, marcando la recomendada).
- Si hay un problema o contradicción (con requerimientos, con el Framework JL o entre decisiones): **reportar y esperar decisión**. No resolver por cuenta propia.
- Lo que dependa del mundo actual (precios, APIs, leyes, competencia): buscar en la web y citar la fuente.
- Si algo choca con el Framework JL, decirlo explícitamente.
- **Archivo primero:** toda migración se escribe en `supabase/migrations/`, el autor la revisa y después se aplica. Supabase MCP solo contra el proyecto de **desarrollo**.
- No inventar datos de la base: pedir o correr la query.

## Estructura del repo
```
coaches-app/
├── CLAUDE.md
├── .gitignore
├── .claude/skills/        ← security-tests y skills de diseño revisadas
├── docs/                  ← requirements, architecture, adr, framework-jl, auth-jwt-y-renderizado, security/
├── supabase/              ← migrations/, functions/ (Edge Functions), tests/ (pgTAP), config.toml
├── nextjs-app/            ← panel del coach, admin y landing (su propio package.json, 4 capas, Redux)
└── expo-app/              ← app del atleta y del coach (su propio package.json, 4 capas, Redux)
```
Un solo repositorio, sin Turborepo. **Nunca** un `.git` dentro de las apps.

## Stack
TypeScript · Next.js App Router en Vercel · React Native + Expo + EAS · Supabase (Postgres, Auth, Storage, Vault, Edge Functions, pg_cron, pg_net) · Redux Toolkit (+ redux-persist + expo-sqlite en Expo, ADR-086) · Zod · Stripe Billing (sin Connect, solo web) · Resend + React Email · Expo Notifications (P2) · Sentry · next-intl / i18next (solo es en MVP) · pgTAP + Vitest + Playwright (Maestro en P2) · SVG de mapa corporal.

## Bounded contexts (1 contexto = 1 módulo = 1 schema)
| Contexto | Schema | Responsabilidad |
|---|---|---|
| Identity | `identity` | Perfiles, roles, Custom Access Token Hook |
| Coaching | `coaching` | Organización (tenant), perfil del coach, directorio, verificación |
| Roster | `roster` | Relación coach–atleta, códigos, solicitudes, límites locales |
| Training Design (core) | `training` | Disciplinas, músculos, ejercicios, formatos, sesiones y plantillas (JSONB) |
| Training Delivery (core) | `delivery` | Asignaciones con snapshot, calendario, logs, resultados, feedback muscular |
| Billing | `billing` | Planes, suscripciones, ledger, inbox de Stripe |
| Notifications | `notifications` | Correo y push |
| — | `audit` | Bitácora escrita solo por triggers |
| — | `ops` | Rate limit, handlers del dispatcher, versión mínima de la app |

## Glosario (español → código)
coach → `coach` · atleta → `athlete` · organización (tenant) → `organization` / `tenant_id` · mis atletas → `roster` · relación → `coaching_relationship` · código de invitación → `invite_code` · solicitud → `coaching_request` · sesión → `workout` · plantilla → `template` · bloque → `block` · prescripción → `prescription` · formato → `workout_format` · asignación → `assignment` · registro → `workout_log` · resultado → `set_result` · músculo → `muscle` · feedback muscular → `muscle_feedback` · plan (solo suscripción) → `plan` · límites → `entitlements` · evento → `domain_event`. Completo en `docs/architecture.md`.

## Cómo aplica el Framework JL
- **4 capas** en cada app (`nextjs-app` y `expo-app`): Supabase fns (`supa*`, devuelven `{ data, error }`) → store hooks (`start*`, toda la lógica async, `try/catch/finally`) → slices Redux (síncronos) → views. En Expo la capa 3 además persiste la cola offline.
- **Escrituras solo por RPC `SECURITY DEFINER`**, con `search_path = ''` y nombres calificados (ajuste a §4.B, ADR-006), autorización en la primera línea, `for update` y validación del estado origen. Lecturas con RLS (select o RPC/vistas *invoker*).
- **RLS deny-by-default** en toda tabla; `(select auth.uid())` en policies; tests de RLS entre tenants obligatorios.
- **Grants:** `revoke ... from public, anon` en la misma migración; `anon` sin acceso a nada.
- **Storage** por policies; el path lo arma el servidor; buckets privados salvo avatares.
- **Auditoría** en `audit.log` solo por triggers.
- **Rate limiting** en la base (`ops.check_rate_limit`) e **idempotencia** en todo lo que toque dinero o efectos externos.
- **Rendering:** patrón de `docs/auth-jwt-y-renderizado.md` (proxy con `getSession`, layout no-async, `page → Suspense → XData → XClient`, sin datos de usuario en el prerender).
- **JWT** (`roles[]`, `tenant_id`, ~15 min) decide qué se muestra; la base decide qué se permite (ADR-008).
- Checklist §6 del framework antes de cada commit.

## Interfaz: cada sección hace solo lo suyo (ADR-073)
Ejercicios se crean en Ejercicios; sesiones y programas en Rutinas; asignar en Calendario o en la ficha del atleta; copiar semanas, recorrer y pausar en Calendario; pagos en Mensualidades. Las demás secciones muestran y enlazan, no duplican la acción. **Menú (ADR-074):** Inicio, Rutinas, Ejercicios, Calendario, Atletas · Tu negocio: Citas, Mensualidades, Análisis · Avisos, Configuración (incluye Contenido y Mi perfil público). Nada más entra al menú sin un ADR. Diseño: lienzo del proyecto JC, https://claude.ai/artifact/T6PSHiV3sNyPhh67C3Z8CJ, y `docs/brand.md`, que manda.

## Reglas no negociables
1. Un módulo solo escribe en su schema; se comunica por eventos o RPC públicos. La frontera se refuerza con grants.
2. ACID dentro del módulo, BASE entre módulos. Si una invariante necesita datos de otro módulo, se usa copia local alimentada por eventos.
3. Todo evento de dominio va al `outbox` de su schema en la misma transacción que el cambio. Consumidores con `inbox` (id único). Workers con `FOR UPDATE SKIP LOCKED` en lotes pequeños.
4. Webhooks: verificar firma → guardar con id externo único → responder 200 → procesar después.
5. Efectos externos (pagos, correos, push, APIs) **nunca dentro de un RPC**: Edge Functions con `service_role` y secreto compartido (excepción: la de rutinas con IA no usa `service_role`, ADR-042). Todo efecto externo idempotente.
6. Sin ORM. Migraciones SQL idempotentes con Supabase CLI; advisor de seguridad e `index_advisor` tras cada DDL; tipos con `supabase gen types`.
7. Cada consulta caliente nueva documenta su índice en `docs/architecture.md` y se valida con `EXPLAIN ANALYZE` (ADR-025).
8. Dinero en centavos, carga en gramos, distancia en metros, duración en ms (enteros); fechas `timestamptz` con zona horaria del tenant; precios en `billing.plans`, nunca en código.
9. Ledger de suscripción y snapshots de asignación inmutables.
10. `service_role` nunca en el cliente. Nada sensible con prefijo `NEXT_PUBLIC_`/`EXPO_PUBLIC_`.
11. Las apps móviles no muestran precios ni botones de compra (ADR-014).
12. Tras crear o modificar tablas, policies, RPCs, grants o buckets: correr la skill `security-tests` **antes** del commit.
13. Un ADR aceptado no se edita: se escribe uno nuevo que lo reemplaza.
14. 2FA para admins y coaches de pago; PITR al activarse según ADR-018.

## Pendientes
- Lo que falta probar antes de abrir al público: `docs/pruebas-pendientes.md`.
- Revisar el nombre Afondo en el IMPI, las tiendas y el dominio. Marca y reglas de interfaz: `docs/brand.md`.
- Confirmar con contador: IVA 16% y emisión de CFDI.
- Verificar si Vercel Hobby permite uso comercial (si no, Pro desde el primer cobro).
- Aviso de privacidad conforme a la LFPDPPP 2025.
- Primera migración (`identity` + `ops` + `audit`) y `docs/security/access-matrix.md` con `security-tests`.
- Rutinas con IA (ADR-042, 066 y 067): lista en la web. Falta confirmar el modelo con 30 a 50 textos reales (`nextjs-app/tests/ai-compare.mjs`) y la pantalla en la app.
- Funciones que entraron al MVP el 30-dic-2026 (ADR-069, 071, 072): construir una por una con `docs/prompt-features-mvp.md`. Confirmar lo marcado como propuesta antes de cada una.
- Biblioteca propia de ejercicios: grabar videos, subirlos a YouTube y cargarlos como ejercicios globales.
- Detallar el esquema JSON del `content` de la sesión (Zod) al diseñar el constructor.
