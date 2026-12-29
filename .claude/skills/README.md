# .claude/skills

- `security-tests/`: pruebas de seguridad y control de acceso (RLS, grants, RPCs, storage). Obligatoria tras cada cambio de tablas, policies, RPCs, grants o buckets, antes del commit.

## Skills de diseño
Van al final de la precedencia: si chocan con `docs/brand.md`, `CLAUDE.md` o el Framework JL, mandan esos. Revisadas el 2026-12-28: solo texto, sin programas ni contenido oculto. Para actualizar una, se vuelve a leer completa.

| Skill | Origen | Versión |
|---|---|---|
| `frontend-design` | github.com/anthropics/skills | `719bc4d770751e89b8937629f83a2f87bcdef070` |
| `emil-design-eng` | github.com/emilkowalski/skills (MIT) | `3ee2f065beba5b627beba0217d79d17b9c2a8423` |
| `expo-native-ui` | github.com/expo/skills | `759923e0f388dbdab41d014a47fbf87a74bf6621` |

Cuidado con `expo-native-ui`:
- Sugiere `npx ...@latest`, que descarga y ejecuta código. Preguntar antes de correrlo.
- Su comando `feedback` manda datos a Expo. No usarlo sin permiso.
- Sus colores, íconos y almacenamiento no son los de Afondo: mandan `docs/brand.md` y MMKV.
