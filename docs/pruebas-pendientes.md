# Pruebas pendientes

Lo que **no** está probado todavía. Se palomea al probarlo; nada de aquí se da por bueno antes. Lo ya probado vive en `supabase/tests/security/`.

## Cobro (Stripe), en modo de prueba
La pantalla ya existe; falta poner `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` en `nextjs-app/.env.local`:
- [ ] El recorrido completo en pantalla: contratar, cambiar de plan, cancelar, seguir, cambiar tarjeta y ver recibos. Solo se probó hasta el resumen antes de pagar.
- [ ] Capturar una tarjeta en el componente de Stripe y empezar la prueba. Hasta hoy la suscripción se creó directo por la API.
- [ ] Tarjeta que pide confirmación del banco (3D Secure), al contratar y al subir de plan. Al subir, Stripe responde error si el banco pide confirmar: decidir qué ve el coach.
- [ ] Cambiar la tarjeta con un cobro pendiente: se reintenta y vuelve el plan. Solo probado con un Stripe simulado.
- [ ] Contratar Pro o Elite desde el inicio, sin prueba y con código: se cobra ese día y el descuento va en ese pago (ADR-058).
- [ ] Apple Pay y Google Pay: su huella puede ser distinta a la de la tarjeta física y permitir otra prueba.

Se pueden probar con relojes de prueba:
- [ ] Llega el final de lo pagado tras cancelar: queda sin plan.
- [ ] Llega el final de lo pagado tras bajar de plan: cambia a Starter y se congelan los que sobran.
- [ ] Renovación anual, y pasar de mensual a anual.
- [ ] Se acaban los 7 días de gracia sin pagar. La regla está probada en la base, no con el cobro real.
- [ ] Devolución hecha desde Stripe, y contracargo resuelto a favor. Solo con un Stripe simulado.
- [ ] Se pierde un aviso de Stripe y la revisión de cada minuto lo corrige.

## Antes de cobrar de verdad
- [ ] Configurar en Stripe: reintentos durante 1 semana y después cancelar la suscripción.
- [ ] Apagar en Stripe los recordatorios de fin de prueba y de renovación: ya los manda Afondo 7 días antes (ADR-055).
- [ ] Un abogado revisa términos, cancelación y "sin devoluciones" (LFPC). Un contador revisa IVA y CFDI.
- [ ] Llaves y webhook de cobro real en un proyecto de producción, con `STRIPE_ALLOW_LIVE=true`.
- [ ] Un cobro real pequeño, su recibo y su cancelación.

## Vitrina del coach
- [x] Subir y quitar la foto, y subir el archivo de una certificación, desde la pantalla.
- [ ] Cambiar la foto por otra sin seguir viendo la anterior.
- [ ] Botones de reportar y bloquear en la app, y un correo de contacto visible. Apple los pide (regla 1.2).
- [ ] Apple también pide un filtro antes de publicar. Hoy el admin aprueba al coach, no cada publicación: decidir si alcanza.
- [ ] Rutina gratis hecha sin señal que ya no está disponible al sincronizar: qué ve la persona.
- [ ] Velocidad de Explorar con muchos coaches y contenido.

## Citas
- [ ] Construir la conexión con Google Calendar cuando el panel web esté armado (decidido por luis, 2026-12-28). Mientras tanto no se descuenta lo ocupado en Google.
- [ ] Probarla con una cuenta real: conectar, aceptar solo un permiso, desconectar, y revocar desde Google.
- [ ] Revisión de Google de la app: dominio propio, aviso de privacidad y video. Sin ella, tope de 100 personas; en modo de prueba, la conexión caduca a los 7 días.
- [ ] Calendario de Apple y Outlook por enlace privado (ADR-037): falta construirlo.
- [ ] Coach y atleta en zonas horarias distintas, en pantalla.

## Avisos
- [ ] **Antes de cobrar de verdad:** subir `notifications-worker` y `resend-webhook`, con sus secretos (`RESEND_API_KEY`, `MAIL_FROM`, `RESEND_WEBHOOK_SECRET`, `NOTIFICATIONS_WORKER_SECRET`) y en Vault `notifications_worker_url` y `notifications_worker_secret`. Hasta entonces no sale ningún correo ni push; solo se probaron con Resend y Expo simulados.
- [ ] Cuenta de Resend, dominio propio verificado y un correo real recibido, que no caiga en spam.
- [ ] Un aviso real en un iPhone y en un Android. Hace falta la app instalada.
- [ ] Tocar un aviso abre la pantalla correcta, y el botón del correo también (`/citas` y `/plan`).
- [ ] El correo de cobro llega 7 días antes, con reloj de prueba de Stripe.
- [ ] Los correos de confirmar cuenta y cambiar contraseña los manda Supabase, no este módulo. En producción necesitan su propio servicio y cuentan aparte de los 80.
- [ ] Conectar Resend en Supabase (SMTP), subir su límite de correos por hora y pegar las plantillas de `supabase/templates/` (el README dice dónde va cada una).
- [ ] Con las plantillas ya pegadas: abrir un enlace real de confirmar y otro de cambiar contraseña en un navegador distinto. Si funciona, quitar "Ábrelo en este navegador" de `auth.json` (`signup.sent` y `forgot.sent`).
- [ ] Resend ya es de pago (2026-12-29): subir el tope de 80 recordatorios al día antes de llegar a ese número de personas con cita.
- [ ] Decidir cuántos años se guarda la prueba de los avisos de cobro.

## Página de inicio y textos legales
- [ ] **Antes de abrir al público:** completar en `/terminos` y `/privacidad` lo marcado con [Falta: ...] y que lo revise un abogado. Al terminar, cambiar `TERMS_VERSION` y quitar el aviso de borrador y el `noindex`.
- [ ] Cambiar las fotos de muestra (Pexels) por definitivas.
- [ ] Correo de contacto: falta el enlace "Contacto" del diseño.
- [ ] Pedir la aceptación de los términos al entrar con Google y al crear cuenta desde la app.
- [ ] Decidir cuántos años se guarda la aceptación de los términos.

## Resto de la app
- [ ] Pantallas del panel como coach **sin plan**: que no aparezcan botones que la base le niega. Se recorrieron como coach con plan, admin y atleta.
- [x] Web: ninguna página guardada incluye datos de usuarios (prerender).
- [ ] Guardar en el repo las pruebas de navegador del panel. Se corrieron a mano contra desarrollo.
- [ ] Crear cuenta, confirmar el correo y cambiar la contraseña con un correo real. Antes, poner en Supabase la dirección del sitio y la de regreso.
- [ ] Exigir los dos pasos a los coaches de pago también en la base (regla 14). Hoy solo se exige al admin.
- [ ] Cerrar cuenta y pedir copia de datos: no existen en la base, por eso no están en Configuración.
- [ ] App: registrar un entrenamiento sin señal y sincronizar al volver, también si la relación terminó mientras tanto.
- [ ] Por la API, que un atleta que vuelve con un coach puede anotar de nuevo. Probado en la base; la prueba por la API era débil.
- [ ] Carga: muchos coaches y atletas a la vez. Solo se midió el análisis de un coach.
