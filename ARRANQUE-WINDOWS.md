# Arranque en Windows

## 1. Ubicación
- Descomprime en una ruta corta, sin espacios ni acentos y **fuera** de Documents/Desktop (OneDrive): `C:\dev\coaches-app`.
- Habilita rutas largas en Git: `git config --global core.longpaths true`.

## 2. Herramientas
- Git, Node.js LTS vigente (nodejs.org) y VS Code.
- Claude Code (`npm install -g @anthropic-ai/claude-code` o el instalador oficial).
- EAS CLI: `npm install -g eas-cli` (iOS se compila en la nube con EAS; no necesitas Mac).
- Supabase CLI vía `npx supabase ...` (no requiere instalación global).
- Cuentas: Supabase (crear **un proyecto de desarrollo**), Vercel, Expo, Stripe (modo prueba), Resend, Sentry.

## 3. Repositorio
```powershell
cd C:\dev\coaches-app
git init
```

## 4. Apps hermanas (sin `.git` propio)
```powershell
npx create-next-app@latest nextjs-app --typescript --app --eslint --src-dir --disable-git
npx create-expo-app@latest expo-app --template default
# Si se creó expo-app\.git, bórralo:
if (Test-Path expo-app\.git) { Remove-Item -Recurse -Force expo-app\.git }
```

## 5. Supabase
```powershell
npx supabase init          # crea supabase\config.toml (conserva migrations, functions y tests)
npx supabase login
npx supabase link --project-ref <ref-del-proyecto-de-desarrollo>
```
- Configura el MCP de Supabase en Claude Code **limitado al proyecto de desarrollo** (`project_ref` del proyecto dev).
- Nunca pongas el `service_role` en las apps.

## 6. Skills
Copia la carpeta de la skill `security-tests` a `.claude\skills\security-tests\` (ver `.claude\skills\README.md`).

## 7. Primer commit
```powershell
git add .
git commit -m "Docs iniciales: requerimientos, arquitectura y ADRs"
```

## 8. Primera tarea con Claude Code
```powershell
claude
```
Pídele: *"Lee CLAUDE.md y docs/. Propón la primera migración en `supabase/migrations/` para `identity`, `ops` y `audit` (sin aplicarla) y corre `security-tests`."* Revisa el archivo y luego autoriza aplicarlo.
