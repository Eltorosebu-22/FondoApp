# Auth con JWT y renderizado estático / dinámico / híbrido en Next.js

Referencia de cómo está armado el panel (admin-app) y por qué es rápido.
Sirve como guía para replicarlo en otros proyectos Next.js + Supabase.

> Stack: Next.js 16 (App Router, Turbopack, `cacheComponents`), React 19,
> Supabase (Auth + Postgres con RLS), Vercel.

---

## Índice

1. [La idea en una frase](#1-la-idea-en-una-frase)
2. [Cómo está construido el JWT](#2-cómo-está-construido-el-jwt)
3. [Por qué identificar al admin es casi gratis](#3-por-qué-identificar-al-admin-es-casi-gratis)
4. [Las tres capas de auth (y qué hace cada una)](#4-las-tres-capas-de-auth-y-qué-hace-cada-una)
5. [Estático, dinámico e híbrido (PPR)](#5-estático-dinámico-e-híbrido-ppr)
6. [Cómo se aplicó en este proyecto](#6-cómo-se-aplicó-en-este-proyecto)
7. [Caché del cliente y frescura de datos](#7-caché-del-cliente-y-frescura-de-datos)
8. [Errores que ya cometimos (para no repetirlos)](#8-errores-que-ya-cometimos-para-no-repetirlos)
9. [Receta para un proyecto nuevo](#9-receta-para-un-proyecto-nuevo)

---

## 1. La idea en una frase

**El token ya dice quién eres y qué rol tienes. No vuelvas a preguntarlo por
la red en cada navegación.** Un solo punto bloquea (el proxy), el resto solo
*lee* lo que el token trae, y la seguridad real la pone Postgres con RLS.

Con eso el layout no depende de nadie, el shell (sidebar, header, navegación)
se vuelve **estático**, y solo las secciones con datos esperan al servidor.

---

## 2. Cómo está construido el JWT

Supabase emite un *access token* (JWT) al iniciar sesión. Tiene tres partes
separadas por puntos: `header.payload.firma`.

```
eyJhbGciOi...   ← header   { "alg": "HS256"/"ES256", "typ": "JWT" }
.eyJzdWIiOi...  ← payload  los claims (base64, legible por cualquiera)
.SflKxwRJSM...  ← firma    solo el servidor de Supabase puede generarla
```

### Claims del payload

| Claim        | Qué es                                                 |
|--------------|--------------------------------------------------------|
| `sub`        | id del usuario (`auth.users.id`)                       |
| `email`      | correo                                                 |
| `role`       | rol de **Postgres** (`authenticated` / `anon`) — no es el nuestro |
| `exp`, `iat` | vence / emitido (1 hora por defecto)                   |
| `user_metadata` | datos del perfil (ej. `name`)                       |
| **`user_role`** | **claim propio: `admin` o `user`** ← lo agregamos nosotros |

### Cómo entra `user_role` al token: *Custom Access Token Hook*

Supabase permite registrar una función de Postgres que corre **cada vez que
emite un token** (login y cada refresh). La nuestra lee el rol de la tabla
`user_roles` y lo escribe en los claims:

```sql
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb language plpgsql stable
set search_path to 'public', 'pg_catalog'
as $$
declare
  claims jsonb;
  user_role public.app_role;
begin
  select role into user_role
  from public.user_roles
  where user_id = (event->>'user_id')::uuid;

  claims := event->'claims';

  if user_role is not null then
    claims := jsonb_set(claims, '{user_role}', to_jsonb(user_role));
  else
    claims := jsonb_set(claims, '{user_role}', 'null');
  end if;

  return jsonb_set(event, '{claims}', claims);
end;
$$;
```

Se activa en **Dashboard → Authentication → Hooks → Custom Access Token**
(y se dan permisos de ejecución a `supabase_auth_admin`).

Piezas de soporte en la base:

- **`user_roles`** `(user_id, role)` — un trigger `set_default_user_role`
  inserta `'user'` a cada usuario nuevo de `auth.users`.
- **`role_permissions`** `(role, permission)` — ej. `admin → admin.panel.manage`.
- **`authorize(permission)`** — la usan las políticas RLS y lee el rol
  **desde el JWT**, sin ir a `user_roles`:

```sql
create or replace function public.authorize(requested_permission app_permission)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
declare
  bind_permissions int;
  user_role public.app_role;
begin
  select (auth.jwt() ->> 'user_role')::public.app_role into user_role;
  select count(*) into bind_permissions
  from public.role_permissions
  where permission = requested_permission and role = user_role;
  return bind_permissions > 0;
end;
$$;
```

Y una política queda así:

```sql
create policy admins_update_exercises on public.exercises
for update using ( authorize('admin.panel.manage') );
```

> ⚠️ **Cambiar el rol de alguien no surte efecto hasta que su token se
> renueve** (máx. ~1 h, o al cerrar e iniciar sesión). Es el precio de
> llevar el rol en el token.

---

## 3. Por qué identificar al admin es casi gratis

Comparación de lo que cuesta responder "¿quién es y es admin?":

| Forma                                     | Red | Costo medido      |
|-------------------------------------------|-----|-------------------|
| `supabase.auth.getUser()`                 | Sí, siempre va al servidor de auth | **~145 ms** por llamada |
| Consultar `user_roles` para el rol        | Sí, otra consulta | ~120 ms |
| `supabase.auth.getSession()` + `jwtDecode` | **No** (lee la cookie local; solo sale a la red si el token venció) | **~0 ms** |

Antes, el layout hacía `getUser()` + leer el rol **en cada request**, y el
proxy hacía lo mismo: **~290 ms de red por click solo para decir "sí, eres tú"**.
Además, como el layout leía cookies, todo el shell era dinámico y nada podía
servirse prerenderizado.

Ahora:

```ts
// src/supabase/clientAuth.ts
export const readClientAuth = async () => {
  const { data } = await (await db()).auth.getSession(); // cookie local, sin red
  const session = data?.session;
  if (!session) return { status: 'not-authenticated', userInfo: null };

  const role = jwtDecode<{ user_role?: string }>(session.access_token).user_role;
  return { status: 'authenticated', userInfo: { id: session.user.id, role: role ?? 'user', /*...*/ } };
};
```

### ¿Y la firma? ¿No es inseguro confiar en un token sin verificar?

`jwtDecode` **no verifica la firma**, y `getSession()` en el proxy tampoco.
Es aceptable porque **ni el proxy ni el cliente son el control de acceso**:

- Si alguien falsifica una cookie con `user_role: admin`, el proxy lo deja
  pasar y ve **el cascarón vacío del panel**.
- En cuanto el panel pide datos, Postgres **sí valida la firma** del JWT
  (con el secreto/clave de Supabase). Firma inválida → la consulta falla.
  Firma válida pero rol `user` → `authorize()` devuelve `false` y RLS no
  devuelve ni modifica nada.

La regla: **lo que se lee del token sin verificar solo decide qué se pinta
o a dónde se redirige; los datos los protege RLS.**

Si algún día un proyecto necesita que el servidor de Next tome decisiones
sensibles (ej. un Route Handler que usa la *service role key*), ahí **sí**
hay que usar `getUser()` o `getClaims()` (verifica la firma localmente con
las claves asimétricas del proyecto, sin red si están en caché).

---

## 4. Las tres capas de auth (y qué hace cada una)

```
 Request ──► proxy.ts ──────────► Layout (estático) ──► Página
             │ getSession()        │ AuthHydrator (cliente, 1 vez)
             │ sin sesión → /login │ lee user_role del token
             │ refresca el token   │ no es admin → logout + /login
             ▼                     ▼
                         Consultas a Supabase ──► RLS + authorize()
                                                  (valida firma y rol)
```

| Capa | Archivo | Bloquea | Red | Corre |
|---|---|---|---|---|
| Proxy | `proxy.ts` | Sí (redirect) | Solo si el token venció | Cada request |
| AuthHydrator | `app/(main)/AuthHydrator.tsx` | Solo en cliente (no-admin → /login) | No | **Una vez** al montar el shell |
| RLS | Políticas en Postgres | **Sí, el real** | — | Cada consulta |

### Proxy (`proxy.ts`, antes `middleware.ts`)

```ts
export const proxy = async (request: NextRequest) => {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(URL, ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data: { session } } = await supabase.auth.getSession();
  // sin sesión y ruta privada → /login ; con sesión y en /login → /dashboard
  return response;
};

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/version|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|otf|woff2?)$).*)'],
};
```

Por qué el refresh vive aquí: es el único lugar que **puede escribir
cookies** antes de renderizar. En server components las cookies son de solo
lectura, por eso `getServerClient()` envuelve `setAll` en `try/catch`.

### AuthHydrator

Componente cliente sin UI, montado en el layout. Llama `readClientAuth()`
**una vez** (protegido con `useRef`), mete el usuario al store de Redux y se
suscribe a `onAuthStateChange` para actualizar el token en `TOKEN_REFRESHED`
y limpiar en `SIGNED_OUT`. Como el shell no se desmonta al navegar, **cambiar
de sección no vuelve a autenticar nada**.

Se eliminó la pantalla "checking…" (AuthGate) que tapaba la página mientras
se verificaba: la verificación ya la hizo el proxy.

---

## 5. Estático, dinámico e híbrido (PPR)

Leyenda del `next build`:

| Símbolo | Tipo | Qué significa | Cuándo |
|---|---|---|---|
| `○` | **Estático** | HTML generado en el build, servido desde CDN | No lee cookies, headers, searchParams ni datos sin cachear |
| `ƒ` | **Dinámico** | Se renderiza entero en cada request | Algo en el árbol fuera de `<Suspense>` usa datos de request |
| `◐` | **Híbrido / PPR** | Shell estático prerenderizado + "huecos" dinámicos que llegan en streaming | Lo dinámico está **dentro** de `<Suspense>` |

### Cómo funciona PPR (Partial Prerendering)

En el build, Next renderiza cada ruta hasta donde puede. Cuando encuentra
algo dinámico (`cookies()`, una consulta, `usePathname` sin params estáticos…)
**dentro de un `<Suspense>`**, guarda el `fallback` (skeleton) en el HTML
estático y deja un hueco.

En el request:

1. El CDN responde **al instante** el shell: sidebar, header, títulos,
   skeletons. El usuario ya ve la página.
2. En el mismo response, el servidor hace streaming del contenido de cada
   hueco conforme sus consultas terminan.

Si algo dinámico queda **fuera** de un Suspense, contamina hacia arriba y la
ruta entera se vuelve `ƒ` (o, con `cacheComponents`, el build falla con
*"Uncached data was accessed outside of <Suspense>"*, que es lo que queremos:
nos avisa).

### Activarlo (Next 16)

```ts
// next.config.ts
const nextConfig: NextConfig = {
  cacheComponents: true, // PPR implícito; ya no es experimental.ppr
};
```

Es global, no por ruta. Una ruta que no se puede prerenderizar simplemente no
gana nada; no se rompe.

---

## 6. Cómo se aplicó en este proyecto

### 6.1 Layout no-async

`app/(main)/layout.tsx` **no es async y no lee cookies**. Es el mismo HTML
para cualquier coach en cualquier ruta:

```tsx
const MainLayout = ({ children }) => (
  <Providers>
    <AuthHydrator />      {/* lee el token en el cliente, sin red */}
    <VersionWatcher />    {/* aviso de deploy nuevo */}
    <AppShell>{children}</AppShell>
  </Providers>
);
```

### 6.2 Patrón de página: `page` → `Suspense` → `XData` → `XClient`

Cada sección se parte en tres archivos:

```
app/(main)/ingredients/meals/
├── page.tsx        ← NO async. Header + <Suspense fallback={Skeleton}>
├── MealsData.tsx   ← async server component: cookies + consultas
└── MealsClient.tsx ← 'use client': estado, interacción, store
```

```tsx
// page.tsx — estático: se prerenderiza con el skeleton
const Page = () => (
  <>
    <SectionHeader section='meals' />
    <Suspense fallback={<TableSkeleton rows={5} />}>
      <MealsData />
    </Suspense>
  </>
);

// MealsData.tsx — el hueco dinámico
export const MealsData = async () => {
  const supabase = await getServerClient();      // lee cookies → dinámico
  const { data } = await supaReadMeals(supabase);
  return <MealsClient initialMeals={data ?? []} />;
};
```

Reglas del patrón:

- **Varias consultas → `Promise.all`** dentro del `XData`, nunca en cascada.
- Si una sección tiene partes independientes y lentas, cada una en **su
  propio** `<Suspense>` para que la rápida no espere a la lenta.
- `XClient` recibe `initial*` por props y **hidrata el store una sola vez**;
  después las mutaciones actualizan el store y el estado local.
- La consulta corre en el servidor con el JWT del usuario → RLS aplica igual
  que desde el navegador. No hay service key en el panel.

### 6.3 `loading.tsx` por ruta

Cada segmento tiene su `loading.tsx` (que Next convierte en un `<Suspense>`
alrededor de la página). Al hacer click, el skeleton aparece **antes** de que
el servidor responda, así la navegación se siente inmediata.

### 6.4 `usePathname` dentro de Suspense

`usePathname()` en rutas con `[params]` es dinámico. Si está en el
`AppShell` fuera de un Suspense, vuelve dinámico **todo** el shell. Solución:
aislar el pedazo que lo usa y envolverlo, con un fallback que tenga **el
mismo markup** (para que no "salte"):

- `SidebarNav` separado de `AppShell` (marca la sección activa).
- `NutritionTabs`, `UserTabs` (marcan la pestaña activa).

```tsx
<Suspense fallback={<SidebarNavStatic />}>
  <SidebarNav />   {/* usa usePathname */}
</Suspense>
```

### 6.5 Resultado del build

```
○  8 rutas estáticas   (login, /api/version, not-found, …)
◐ 40 rutas híbridas    (todas las secciones del panel)
ƒ  0 rutas dinámicas
```

Cero rutas totalmente dinámicas: cada página entrega su shell desde el CDN y
solo la tabla/formulario espera a Supabase.

### 6.6 Aviso de versión nueva

El código del panel corre en el navegador, así que una pestaña abierta antes
de un deploy sigue con el JS viejo (y una Server Action puede fallar con
*"Failed to find Server Action"*). Solución:

- `next.config.ts`: `env.NEXT_PUBLIC_BUILD_ID = VERCEL_GIT_COMMIT_SHA ?? 'local'`
  (queda incrustado en el JS del cliente).
- `app/api/version/route.ts` → `{ buildId }`. Es `○` estático: cada deploy
  responde el suyo, y Vercel enruta al deploy vigente.
- `VersionWatcher` consulta cada 5 min y al volver a la pestaña; si difiere,
  muestra un Snackbar "Recargar". En local no hace nada. `api/version` está
  excluido del matcher del proxy (no necesita sesión).

---

## 7. Caché del cliente y frescura de datos

### Router Cache (`staleTimes`)

```ts
experimental: { staleTimes: { dynamic: 30, static: 180 } }
```

El navegador reutiliza el payload de una ruta ya visitada durante 30 s
(dinámicas) / 180 s (estáticas) sin volver al servidor. Volver a una sección
recién vista es instantáneo. El default de Next para dinámicas es 0, que se
sentía peor que la SPA de Vite.

### Invalidar después de mutar

Cualquier `revalidatePath` dentro de una Server Action **purga el Router
Cache del cliente**, así que los cambios del propio coach se ven al instante:

```ts
// src/actions/revalidate.ts
'use server';
export const revalidateAdminPath = async (path: string, type?: 'layout' | 'page') =>
  revalidatePath(path, type);

// Todo lo que cuelga de un usuario en una sola llamada
export const revalidateUser = async (userId: string) =>
  revalidatePath(`/users/${userId}`, 'layout');
```

Se llama **desde los store hooks**, después de una mutación exitosa (no en el
`catch`, no desde las vistas). Solo corre al guardar, nunca al navegar.

Lo único que puede verse hasta 30 s viejo: un cambio hecho por *otro* coach
en un listado que ya tenías abierto.

### `<Activity>` y el estado que "se queda"

Next 16 mantiene vivas (ocultas) hasta 3 rutas visitadas con React
`<Activity>`, preservando su estado. Bueno para volver rápido; malo para
formularios: al entrar de nuevo a "Crear ejercicio" aparecía lo que habías
escrito antes.

Solución: usar `bfcacheId` de `useRouter()` como `key`. Cambia en una
navegación nueva (link/push) y se conserva en back/forward:

```tsx
export const UnsavedChangesGuard = ({ children }) => {
  const { bfcacheId } = useRouter();
  return <UnsavedChangesGuardInner key={bfcacheId}>{children}</UnsavedChangesGuardInner>;
};
```

Todos los formularios van dentro de este guard → **formulario limpio al
entrar, estado conservado al usar "atrás"**.

---

## 8. Errores que ya cometimos (para no repetirlos)

| Síntoma | Causa | Arreglo |
|---|---|---|
| Cada click tardaba ~300 ms antes de pintar | Layout async con `getUser()` + proxy con `getUser()` | `getSession()` en proxy, rol desde el JWT en cliente, layout no-async |
| Todo el panel salía `ƒ` | `usePathname` / `cookies()` fuera de `<Suspense>` | Aislar en componente propio dentro de Suspense con fallback idéntico |
| Al regresar a una pantalla se veía el dato viejo | Router Cache + carga inicial pisando el store | `revalidateUser` tras cada mutación; hidratar el store una sola vez |
| Cambios no se reflejaban | `revalidatePath` puesto en el `catch` o antes del `await` | Llamarlo después de la mutación exitosa |
| Formularios con datos de la visita anterior | `<Activity>` conserva estado | `key={bfcacheId}` |
| Una vista empezó a ignorar RLS | `CREATE OR REPLACE VIEW` borra `security_invoker` | Siempre re-ejecutar `alter view … set (security_invoker = on)` |
| Tablas de planes legibles por cualquiera | Política `SELECT … using (true)` | Políticas "dueño o admin" |
| "Failed to find Server Action" tras un deploy | Pestaña con JS viejo | `VersionWatcher` + `/api/version` |
| Cambié el rol y no aplicó | El rol vive en el token | Esperar al refresh o re-login |

---

## 9. Receta para un proyecto nuevo

### Supabase

1. Tablas `user_roles`, `role_permissions` y el enum `app_role` / `app_permission`.
2. Trigger en `auth.users` que asigne el rol por defecto.
3. `custom_access_token_hook` → registrarlo en *Auth → Hooks*.
4. `authorize(permission)` leyendo `auth.jwt() ->> 'user_role'`.
5. RLS en **todas** las tablas: lectura "dueño o admin", escritura con
   `authorize(...)`. Vistas con `security_invoker = on`. RPCs `security invoker`
   salvo que haya una razón explícita.

### Next.js

1. `next.config.ts`: `cacheComponents: true` y `staleTimes`.
2. `proxy.ts` con `createServerClient` + `getSession()` + redirects + matcher
   que excluya estáticos.
3. `getServerClient()` (server) con `setAll` en try/catch, y un cliente de
   navegador aparte. Nunca importar el de servidor desde un client component.
4. Layout de la zona privada **no-async**; un `AuthHydrator` cliente que lea
   el rol del token una vez y redirija si no corresponde.
5. Cada página: `page.tsx` síncrono → `<Suspense fallback={Skeleton}>` →
   `XData` async (con `Promise.all`) → `XClient`.
6. `loading.tsx` por segmento.
7. Todo hook dinámico del shell (`usePathname`, `useSearchParams`) en su
   propio componente envuelto en Suspense.
8. Server Action `revalidatePath` llamada desde la capa de store tras mutar.
9. Formularios con `key={bfcacheId}`.
10. Aviso de versión nueva con build id + endpoint estático.
11. Correr `next build` y revisar que las rutas privadas salgan `◐` y no `ƒ`.

### Checklist rápido de revisión

- [ ] ¿Algún layout es `async` o lee `cookies()`? → probablemente no debería.
- [ ] ¿Se llama `getUser()` en cada navegación? → ¿de verdad hace falta?
- [ ] ¿El rol se consulta a una tabla en vez de leerse del token?
- [ ] ¿Hay rutas `ƒ` en el build? → buscar lo dinámico fuera de Suspense.
- [ ] ¿Cada mutación revalida la ruta afectada?
- [ ] ¿Toda tabla tiene RLS y ninguna política es `using (true)` sin querer?
