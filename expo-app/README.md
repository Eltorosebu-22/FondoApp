# Afondo · app del teléfono

App del atleta (Expo SDK 58). La del coach va después. Diseño: `docs/diseno/pantallas/app-atleta` y `docs/brand.md`.

## Verla en tu iPhone
Desde `expo-app`, en tu propia terminal. La primera vez:

1. `npx eas-cli@latest login`: tu cuenta de Expo.
2. `npx eas-cli@latest device:create`: abre el enlace en el iPhone para registrarlo.
3. `npx eas-cli@latest build --profile development --platform ios`: pide tu cuenta de Apple y la compila en la nube. Al terminar, escanea el código para instalarla.
4. En el iPhone: Configuración, Privacidad y seguridad, Modo de desarrollador.

Después, cada vez: `npx expo start`, y abre Afondo en el iPhone con el mismo wifi. Solo se vuelve a compilar si se agrega algo nativo.

## Revisar antes de guardar
`npx tsc --noEmit`, `npx expo lint`, `npx expo-doctor`.
