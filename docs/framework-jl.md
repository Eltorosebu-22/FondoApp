# Framework JL — guía de arquitectura y seguridad

Guía **reutilizable** para construir aplicaciones web con **Next.js (App Router) +
Supabase** de forma que sean **legibles** y con seguridad **verificable**. No está
atada a un proyecto: sirve como base para cualquier producto nuevo con este stack.

La idea central:

> El código debe ser **legible** y la seguridad debe ser **verificable**.
> Si no puedo leer una capa y decir *"esto es seguro porque…"*, la capa está mal hecha.

El framework tiene tres mitades que se refuerzan:

1. **Proceso** — cómo se toman decisiones y cómo se mete código (§0).
2. **JL-WS** — una arquitectura de 4 capas estrictas para el código (§2).
3. **Seguridad en capas** — quién puede leer y escribir qué, aplicado en la base de
   datos y en los endpoints, con las **políticas (policies)** como columna vertebral (§4–§5).

> **Fuera de alcance a propósito:** la *identificación de rol* (cómo se decide que
> alguien es administrador o qué permiso tiene) conviene resolverla con el **JWT** del
> usuario. Por eso esta guía **no** fija un mecanismo de roles concreto. Donde un flujo
> necesita autorización dice *"el endpoint/RPC valida al usuario y su permiso"* sin
> atarse a cómo se calcula ese permiso. Cuando el rol viva en el JWT, nada más de esta
> guía cambia.

---

## 0. Proceso — cómo se trabaja (reglas no negociables)

Aplican a **cualquiera** que toque el código, humano o asistente. No son estilo: son
lo que mantiene el proyecto verificable.

1. **Preguntar antes de escribir código cuando hay ambigüedad.** No adivinar. Si el
   requisito no está claro, se pregunta; no se "interpreta" y se entrega algo que hay
   que deshacer.
2. **Verificar la seguridad ANTES de hacer commit.** Todo cambio que toque datos,
   endpoints, policies, RPCs o storage pasa por una revisión de seguridad explícita
   (ver la checklist de §6) *antes* de quedar en la rama.
3. **No inventar datos de la base.** Si se necesita ver algo, se pide la query o se
   corre. Nunca se asume el nombre de una columna, un estado o un valor.
4. **SQL siempre idempotente.** `drop ... if exists` → `create`, `add column if not
   exists`, `create or replace`. Todo bloque se debe poder correr varias veces. Tras
   cada cambio de esquema (DDL) se corre un **advisor/linter de seguridad**.
5. **Explicar el porqué, no solo el código.** Una decisión de diseño sin su razón es
   deuda: nadie sabe si se puede cambiar.
6. **Una recomendación, no tres opciones.** Se dice cuál y por qué.
7. **Respetar las capas al pie de la letra.** No se saltan "por conveniencia". El día
   que se salta una, se pierde la propiedad que hace al sistema legible.

**Por qué este proceso.** El valor del framework no es que sea bonito: es que
cualquiera puede **auditar** un cambio leyéndolo de arriba hacia abajo. Si se saltan
capas o se mete lógica donde no va, esa propiedad desaparece y la única forma de saber
si algo es seguro vuelve a ser "ejecutarlo y rezar".

---

## 1. Estructura de carpetas (Next.js App Router)

Convención recomendada. Los nombres son ejemplos; lo que importa es la **separación de
responsabilidades por carpeta**, que es el espejo físico de las 4 capas de §2.

```
src/
├── app/                              # Next App Router — SOLO routing y UI
│   ├── (auth)/                       # grupo de rutas: login, registro…
│   ├── (dashboard)/                  # grupo de rutas privadas
│   │   └── [seccion]/
│   │       ├── page.tsx              # Server Component: cabecera + <Suspense>
│   │       ├── loading.tsx           # skeleton (frontera que PPR necesita)
│   │       ├── [id]/page.tsx         # deep-link / F5 → página completa
│   │       ├── @modal/               # intercepting route (modal en ruta)
│   │       └── components/
│   │           └── [Seccion]View.tsx # 'use client': Capa 4 (UI interactiva)
│   └── api/                          # Route Handlers (endpoints) — Capa de borde
│       └── <recurso>/route.ts
│
├── packages/                         # TODO lo no-visual, por capa
│   ├── supabase/
│   │   ├── client.ts                 # cliente de navegador (anon key)
│   │   ├── server.ts                 # cliente de servidor (service_role) — SOLO en /api
│   │   └── services/
│   │       └── api[Entity].ts        # Capa 1: funciones supa, { data, error }
│   ├── hooks/
│   │   └── useStore/
│   │       └── use[Entity]Store.ts   # Capa 2: lógica async
│   ├── store/
│   │   └── slices/
│   │       └── [entity].slice.ts     # Capa 3: reducers síncronos
│   ├── types/
│   │   └── [Entity]Interface.ts      # contratos de tipos
│   ├── utils/                        # helpers puros (pricing, parsers, formato…)
│   └── constants/                    # reglas y catálogos en un solo lugar
│
└── docs/                             # esta guía y las notas de arquitectura
```

**Reglas de la estructura:**

- **`app/` es solo routing y UI.** Nada de `app/` importa Supabase directamente ni
  mete lógica async "a mano": baja a los `packages/` por capas.
- **El cliente con `service_role` (clave de servidor) vive solo en `app/api/`** y
  **nunca** se importa desde un componente cliente. Si una clave de servidor llega al
  bundle del navegador, se filtró.
- **Grupos de ruta** `(auth)` / `(dashboard)` separan lo público de lo privado ya desde
  la carpeta; es la primera señal de qué requiere sesión.
- **Variables de entorno:** todo lo sensible va **sin** el prefijo público del
  framework (en Next, `NEXT_PUBLIC_`). Si lleva el prefijo público, asúmelo expuesto.

---

## 2. Arquitectura JL-WS — las 4 capas

Flujo **unidireccional**, siempre en el mismo sentido:

```
View  →  Store hook  →  Supabase fn  →  DB
                                         │
         View  ←  Slice  ←  dispatch  ←──┘
         (re-render)
```

| Capa                   | Ubicación (ejemplo)                           | Responsabilidad                                                                 | Prohibido                                       |
| ---------------------- | --------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------- |
| **1 — Supabase fns**   | `packages/supabase/services/api[Entity].ts`   | Solo DB. Retorna `{ data, error }`. Sin lógica de negocio.                       | Lanzar excepciones; lógica; dispatch.           |
| **2 — Store hooks**    | `packages/hooks/useStore/use[Entity]Store.ts` | **Toda** la lógica async: llama capa 1, despacha a capa 3, maneja error/loading. | UI; leer el DOM.                                |
| **3 — Redux slice**    | `packages/store/slices/[entity].slice.ts`     | Solo updates **síncronos** al estado.                                           | `async`; side effects; imports de Supabase.     |
| **4 — Views / pages**  | `app/(dashboard)/…`                           | Solo UI. Llama store hooks.                                                     | `async`; dispatch directo; imports de Supabase. |

### Por qué 4 capas y no "lo que salga"

- **Legibilidad por posición.** Un bug async **siempre** está en la capa 2. Un bug de
  "la DB devolvió raro" **siempre** está en la capa 1. Un bug de "se ve mal"
  **siempre** está en la capa 4. No hay que buscar: la responsabilidad define el
  archivo.
- **La capa 1 no lanza.** Devuelve `{ data, error }`. El manejo de error vive en un
  solo lugar (capa 2, dentro de `try/catch/finally`) y nunca se derrama a la UI como un
  throw sin capturar.
- **La capa 3 es síncrona y tonta a propósito.** Un reducer sin `fetch` ni side effects
  es trivial de razonar y testear: entra estado + acción, sale estado nuevo.
- **La capa 4 no sabe que existe Supabase.** La UI solo conoce store hooks. Puedo
  cambiar la DB entera sin tocar una sola View.

### Convenciones de nombres (parte del contrato)

- **Supabase functions**: prefijo `supa` — `supaReadAllX`, `supaEditX`, `supaDeleteX`.
- **Store hooks**: prefijo `start` — `startLoadingAllX`, `startAddEditX`.
- **Reducers**: `loadAllX`, `addNewX`, `updateX`, `deleteX`.
- **Types**: `[Entity]Interface`.

### Hook framework-level de estado

Conviene un hook central (p. ej. `useAppStore`/`useAdminStore`) que exponga
`isLoading`, `isSaving` y los setters (`onSaving()`, `onNotSaving()`…), más la sesión.

**Regla dura:** toda mutación va en `try / catch / finally`, y el `finally`
**siempre** apaga el estado de carga/guardado. Así nunca queda un spinner colgado.

**Un hook por responsabilidad, no por tabla.** "El perfil del usuario logueado" y "la
gestión de otros usuarios" son dos hooks distintos aunque toquen la misma tabla.
Mezclarlos vuelve a juntar dos responsabilidades en un archivo.

---

## 3. Rendering seguro (cacheComponents / PPR en Next)

El framework de capas convive con una regla de rendering que también es de seguridad.

- **El shell prerenderizado se comparte entre todos los usuarios.** **Nunca** metas
  datos por-usuario al prerender. Todo dato de usuario va **dentro de `<Suspense>`**
  (se resuelve por-request o en el cliente).
- **El prerender nunca es el guard.** El control de acceso real es RLS + la validación
  en el borde/endpoint. Que algo no se prerenderice no lo hace seguro; que se
  prerenderice y lleve datos de usuario sí lo hace **inseguro**.

**Patrón por página (al crear cualquier lista/tabla):**

- `page.tsx` = **Server Component** (sin `'use client'`): cabecera estática +
  `<Suspense fallback={<Skeleton/>}><XView … /></Suspense>`. Si recibe
  `searchParams`/`params`, se declaran `Promise<…>` y se pasan hacia abajo **sin
  leerlos** (el shell sigue estático).
- `components/XView.tsx` = `'use client'`: todo lo interactivo. Lee
  `searchParams`/`params` con `use(...)` **dentro** del Suspense.
- `loading.tsx` por ruta = misma cabecera + skeleton.

**Verificación tras tocar rendering:**

- Buscar en el HTML prerenderizado (`.next/server/app/**/*.html`): debe dar **0**
  correos / tokens / datos de usuario.
- Petición **sin sesión** a una ruta privada → redirección a login; a una pública → 200.

---

## 4. Seguridad en capas — qué se revisa SIEMPRE

Ordenado de afuera (el request) hacia adentro (la fila). Cada capa asume que la
anterior pudo fallar: **defensa en profundidad**. Ninguna capa confía en que "la de
arriba ya validó".

```
Request
  │
  ▼
┌─────────────────────────────────────────────────────────────┐
│ A. Endpoints: públicos vs privados                           │
│    El endpoint decide si el que llama puede pasar.           │
├─────────────────────────────────────────────────────────────┤
│ B. Mutaciones solo por RPC SECURITY DEFINER                  │
│    El cliente nunca hace .insert()/.update() a tablas        │
│    sensibles. Solo el RPC escribe, y valida adentro.         │
├─────────────────────────────────────────────────────────────┤
│ C. Políticas RLS en la tabla (la última línea)               │
│    Aunque todo lo anterior falle, Postgres filtra por fila   │
│    según el usuario de la query.                             │
├─────────────────────────────────────────────────────────────┤
│ D. Grants: revoke de anon SIEMPRE                            │
├─────────────────────────────────────────────────────────────┤
│ E. Storage por policies; el path lo arma el servidor         │
├─────────────────────────────────────────────────────────────┤
│ F. Auditoría infalsificable                                  │
├─────────────────────────────────────────────────────────────┤
│ G. Rate limiting + idempotencia                              │
└─────────────────────────────────────────────────────────────┘
```

### A. Endpoints: públicos vs privados

Hay dos clases de endpoint/ruta, y **cada uno declara a cuál pertenece**:

- **Públicos** — cualquiera (incluso sin sesión) puede entrar. Ej.: un catálogo, una
  página de detalle pública. Regla: un endpoint público **solo** devuelve datos que
  pueden ser públicos; jamás filtra una columna sensible (precios internos, ids de
  otros usuarios, flags, correos).
- **Privados** — requieren un usuario autenticado y, según el caso, autorizado. Ej.:
  todo el panel de administración, portales de usuario, endpoints que mueven dinero.

**Cómo se hace cumplir (en dos lugares, a propósito):**

1. **En el borde.** Antes de que la ruta privada renderice, un guard (middleware/proxy)
   valida que haya sesión válida; si no, redirige a login. El borde es quien bloquea; no
   se baja esa verificación a algo falsificable desde el cliente.
2. **En el endpoint (`/api/*`).** Cada Route Handler privado **vuelve a validar al
   usuario** y su permiso al inicio, con la identidad del request — no confía en que el
   borde ya filtró. Un handler que no lo dispara un usuario (lo llama un cron o un
   servicio) se autentica con un **secreto compartido**, no con sesión de usuario.

> **Nota de alcance (JWT):** *qué* permiso exige un endpoint privado (p. ej. "solo
> admin") se resuelve leyendo el rol del usuario; esta guía recomienda que ese rol viva
> en el **JWT** y por eso no fija el mecanismo. Lo que **no** cambia: que el endpoint
> privado valide al usuario, que lo haga con la identidad del request, y que el borde
> redirija sin sesión.

**Regla de contenido del response (público y privado):** el endpoint solo pone en el
JSON lo que el que llama puede ver. Si la query interna toca columnas sensibles, se
quitan del `SELECT` del response.

### B. Mutaciones solo por RPC `SECURITY DEFINER` — nunca `.update()/.insert()` desde el cliente

Las tablas sensibles **no tienen policy de INSERT/UPDATE para usuarios normales**: con
RLS activo y sin policy permisiva, Postgres **deniega** toda escritura directa. El único
que escribe es el **RPC**, que valida adentro.

Cada RPC nueva cumple, sin excepción:

- `language plpgsql security definer set search_path to 'public'`.
- **Primera línea = autorización.** Se valida quién llama (`<dueño> = auth.uid()` para
  self-service, o el permiso correspondiente para acciones administrativas) y se hace
  `raise exception 'No autorizado'` si no cuadra.
- `... for update of <fila>` al leer la fila que se va a mutar (evita carreras) y se
  **valida el estado origen** antes de transicionar (`if v_status <> '...' then raise`).

**Por qué.** Una sola acción de negocio suele tocar varias tablas (y a veces servicios
externos). Tiene que ser **atómica** y validada en un solo lugar. Hecho con `.update()`
sueltos desde el cliente no hay forma de garantizar atomicidad ni de impedir que un
usuario escale privilegios editando lo que no le toca.

### C. Políticas RLS — la última línea, y la columna vertebral

**Row Level Security es la pieza central de todo el modelo de seguridad**, no un extra.
Está **habilitado** en toda tabla con datos de usuario. Aunque un endpoint tuviera un
bug y dejara pasar a quien no debe, **Postgres filtra por fila** según el usuario de la
query (el JWT firma cada query).

Principios de las policies:

- **Deny by default.** RLS activo + sin policy permisiva = acceso denegado. Se **abre**
  explícitamente solo lo necesario, nunca al revés.
- **Dueño vs público, separados.** El acceso de dueño compara contra `auth.uid()` (vía
  `EXISTS` a la tabla padre cuando aplica). Lo público se abre en su propia rama y
  **solo** para columnas que pueden ser públicas; si no hay rama pública, el anónimo no
  ve nada.
- **Una política por intención.** `SELECT`, `INSERT`, `UPDATE`, `DELETE` se piensan por
  separado; no se juntan en un `FOR ALL` permisivo "porque es más corto" salvo que la
  intención sea exactamente esa.
- **El `GRANT` de tabla no es el gate.** El gate es la policy RLS. Un `GRANT ... to
  authenticated` es inofensivo si la policy no deja pasar la fila.

### D. Grants: `revoke` de `anon` SIEMPRE

Los defaults de Postgres **re-otorgan** `EXECUTE` a `anon`/`authenticated` cada vez que
creas una función. Por eso, en la **misma migración**:

```sql
revoke all on function <fn>(...) from public, anon;
grant execute on function <fn>(...) to authenticated, service_role;
-- o solo service_role si únicamente la llama un Route Handler o un trigger
```

Las funciones-trigger y las de bitácora se revocan también de `authenticated`/`public`.

### E. Storage por policies; el path lo arma el servidor

- Los archivos van por **policies del bucket**: el dueño solo mientras corresponda, el
  admin según su permiso.
- **El path lo arma el servidor** (un Route Handler con la clave de servidor), **nunca
  el navegador**. Así el cliente no puede escribir en la carpeta de otro.
- Buckets privados por defecto; públicos solo los que de verdad lo son (p. ej. avatares).

### F. Auditoría infalsificable

Toda transición de estado / acción sensible queda registrada en una bitácora
(`audit_logs` o equivalente) con una acción que **exista** en su CHECK (si es nueva, se
agrega al CHECK en la misma migración). **El cliente nunca escribe la bitácora:** la
función que inserta está revocada de `anon`/`authenticated`; los triggers la usan como
owner. Si el usuario pudiera forjar la bitácora, la auditoría no vale nada.

### G. Rate limiting + idempotencia

- **Rate limiting** que funcione entre instancias serverless (basado en la DB: una
  tabla + una función `check_rate_limit(key, max, window)` llamable solo por el
  servidor). Aplicado a login/checkout/acciones costosas o abusables.
- **Idempotencia** en lo que toca dinero o efectos externos: registrar el id del evento
  (webhooks) o usar una `idempotencyKey` determinística, de modo que un evento se
  procese **una** vez aunque llegue repetido.

---

## 5. Por qué las políticas (policies) importan tanto

Las policies de RLS + los grants son **la frontera que de verdad protege los datos**, y
por tres razones conviene tratarlas como ciudadanas de primera clase:

1. **Son la defensa que no depende del código de aplicación.** Un bug en un endpoint,
   un `SELECT` mal filtrado o un cliente modificado no rompen la seguridad si la policy
   deniega la fila. La app puede equivocarse; la base de datos no deja pasar.
2. **Centralizan la regla "quién ve/escribe qué".** En vez de repetir la verificación en
   cada endpoint (y olvidarla en uno), la regla vive junto al dato. Un solo lugar que
   leer para auditar.
3. **Son verificables.** Tras cada cambio de esquema se corre el **advisor/linter** y se
   confirma que: RLS sigue habilitado, ninguna función quedó ejecutable por `anon`, y
   ninguna tabla nueva quedó abierta. La seguridad deja de ser opinión y pasa a ser algo
   que se puede comprobar.

**Separación por permisos, no por convención.** Cuando dos partes del sistema no deben
tocarse (p. ej. "el negocio" y "las notificaciones", o dos dominios), la frontera se
hace con **permisos reales** (una parte no tiene `USAGE`/`EXECUTE` sobre la otra), no con
"acordamos no llamarnos". Una convención se rompe sin que nadie se entere; un permiso
negado falla ruidosamente.

---

## 6. Checklist al crear un flujo nuevo

Cuando agregues una tabla, columna, RPC o transición de estado, recorre esto. Si no
puedes marcar todas, **no** se hace commit.

- [ ] **¿El endpoint es público o privado?** Declarado y validado (borde + handler).
- [ ] **¿El response solo expone lo que el que llama puede ver?**
- [ ] **¿La mutación va por RPC `SECURITY DEFINER`** con `search_path`, autorización en
      la primera línea, `for update` y validación de estado origen?
- [ ] **¿Policies RLS** cubren la tabla (deny by default; dueño vía `auth.uid()`; admin
      según permiso)?
- [ ] **¿`revoke ... from public, anon`** en la misma migración + `grant` explícito?
- [ ] **¿Storage** con policy y path armado por el servidor?
- [ ] **¿Auditoría** con una acción válida, escrita por el trigger (no por el cliente)?
- [ ] **¿Rate limit / idempotencia** donde toca dinero o abuso?
- [ ] **¿SQL idempotente** y **advisor de seguridad** corrido tras el DDL?
- [ ] **¿Datos de usuario fuera del prerender** (dentro de `<Suspense>`)?
- [ ] **¿Respeta las 4 capas** sin saltarse ninguna?
- [ ] **¿Revisado de seguridad ANTES del commit?**

---

## 7. En una frase

**El código se lee por capas y la seguridad se verifica por capas.** Si al leer un
cambio de arriba (el endpoint) hacia abajo (la fila, protegida por su policy) puedo
decir en cada nivel *"esto es seguro porque…"*, el cambio está bien hecho. Si en algún
nivel la única respuesta es *"porque el de arriba ya lo validó"*, falta una capa.
