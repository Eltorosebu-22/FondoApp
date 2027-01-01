# Pruebas pendientes

Lo que **no** está probado todavía. Se palomea al probarlo; nada de aquí se da por bueno antes. Lo ya probado vive en `supabase/tests/security/`.

## Cobro (Stripe), en modo de prueba
Probado en pantalla con Stripe real el 2026-12-29: contratar Pro con tarjeta, tarjeta rechazada, cambiar tarjeta con confirmación del banco, ver recibos y cancelar. Falta:
- [ ] Empezar la prueba de 30 días de Starter con tarjeta desde `/plan/pagar`.
- [ ] Subir y bajar de plan, y seguir después de cancelar, en pantalla.
- [ ] Tarjeta que pide confirmación del banco (3D Secure) al contratar y al subir de plan. Al subir, Stripe responde error si el banco pide confirmar: decidir qué ve el coach.
- [ ] Cambiar la tarjeta con un cobro pendiente: se reintenta y vuelve el plan. Solo probado con un Stripe simulado.
- [ ] Contratar con código: el descuento va en ese pago (ADR-058). Sin código ya se probó.
- [ ] Apple Pay y Google Pay: su huella puede ser distinta a la de la tarjeta física y permitir otra prueba.

Se pueden probar con relojes de prueba:
- [ ] Llega el final de lo pagado tras cancelar: queda sin plan.
- [ ] Llega el final de lo pagado tras bajar de plan: cambia a Starter y se congelan los que sobran.
- [ ] Renovación anual, y pasar de mensual a anual.
- [ ] Se acaban los 7 días de gracia sin pagar. La regla está probada en la base, no con el cobro real.
- [ ] Devolución hecha desde Stripe, y contracargo resuelto a favor. Solo con un Stripe simulado.
- [ ] Se pierde un aviso de Stripe y la revisión de cada minuto lo corrige.

## Antes de cobrar de verdad
- [ ] Poner en Stripe el nombre público "Afondo": hoy el formulario de tarjeta muestra el de la cuenta de Stripe.
- [ ] Configurar en Stripe: reintentos durante 1 semana y después cancelar la suscripción.
- [ ] Apagar en Stripe los recordatorios de fin de prueba y de renovación: ya los manda Afondo 7 días antes (ADR-055).
- [ ] Un abogado revisa términos, cancelación y "sin devoluciones" (LFPC). Un contador revisa IVA y CFDI.
- [ ] Llaves y webhook de cobro real en un proyecto de producción, con `STRIPE_ALLOW_LIVE=true`.
- [ ] Un cobro real pequeño, su recibo y su cancelación.
- [ ] **Antes de subir un precio:** construir el aviso por correo con al menos 2 meses, el botón para aceptarlo y el fin de la suscripción de quien no acepta (ADR-060). Hoy cambiar `billing.plans` solo afecta a quien contrata después.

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
- [x] Cuántos años se guarda la prueba de los avisos de cobro: 10 (ADR-060).

## Página de inicio y textos legales
- [ ] **Antes de abrir al público:** completar en `/terminos` y `/privacidad` lo marcado con [Falta: ...] y que lo revise un abogado. Al terminar, cambiar `TERMS_VERSION` y quitar el aviso de borrador y el `noindex`.
- [ ] Cambiar las fotos de muestra (Pexels) por definitivas.
- [ ] Correo de contacto: falta el enlace "Contacto" del diseño.
- [ ] Pedir la aceptación de los términos al entrar con Google. Al crear cuenta desde la app ya se pide.
- [x] Cuántos años se guarda la aceptación de los términos: 10 (ADR-060).

## Lo que prometen los textos legales
Los textos ya lo dicen, pero **todavía no existe o no se ha comprobado**. No se abre al público sin esto:
- [ ] Datos del responsable: nombre o razón social, domicilio, teléfono, correo de contacto, correo de privacidad y quién lo atiende. La ley los exige antes de cobrar.
- [x] Consentimiento expreso para datos sensibles, aparte de los términos (ADR-088).
- [ ] Correos de cobro funcionando: el aviso 7 días antes de cada renovación (subir `notifications-worker`).
- [ ] Cerrar cuenta de coach: qué se borra, qué queda bloqueado y su borrado al vencer el plazo. La del atleta ya se cierra en la app (ADR-088).
- [x] Copia de datos del coach en un archivo (ADR-062).
- [ ] Copia de datos del atleta desde la app, y cómo se atiende y registra una solicitud en 20 y 15 días hábiles.
- [ ] Volver a pedir la aceptación cuando cambie la versión de los textos, y mandar el correo que lo avisa.
- [ ] Las cuentas creadas con Google también declaran 18 años y aceptan los textos.
- [ ] Decidir cuánto se guarda la bitácora (`audit.log`). Hoy no se borra nunca.
- [ ] Plan escrito para avisar a las personas afectadas si hay un acceso no autorizado.
- [ ] Devoluciones: probar desde Stripe a la misma tarjeta, y cómo se calcula la parte no usada y el 20% de compensación.
- [ ] Botones de reportar en la app, y que alguien los atienda.
- [ ] En producción: respaldos de 7 días (plan de pago de Supabase) y región de la base.
- [ ] Aceptar los contratos de tratamiento de datos de Supabase, Vercel, Stripe, Resend y Expo.

## Resto de la app
- [ ] Pantallas del panel como coach **sin plan**: que no aparezcan botones que la base le niega. Se recorrieron como coach con plan, admin y atleta.
- [x] Web: ninguna página guardada incluye datos de usuarios (prerender).
- [ ] Guardar en el repo las pruebas de navegador del panel. Se corrieron a mano contra desarrollo.
- [ ] Crear cuenta, confirmar el correo y cambiar la contraseña con un correo real. Antes, poner en Supabase la dirección del sitio y la de regreso.
- [ ] Exigir los dos pasos a los coaches de pago también en la base (regla 14). Hoy solo se exige al admin.
- [ ] App en iPhone real: crear cuenta con un correo real y escribir el código, recuperar la contraseña, y que el teclado ofrezca el código. Antes, pegar las dos plantillas de `supabase/templates` y poner `EXPO_PUBLIC_SITE_URL` con una dirección que el teléfono pueda abrir.
- [ ] Importar: invitar atletas por lista y marcas anteriores que acepta el atleta (ADR-062). Necesitan migración.
- [ ] Memoria del navegador (`staleTimes`, 5 min): decidir si basta, cuando la app del atleta mande resultados en vivo. Next la marca como experimental: revisarla al actualizar.
- [ ] Repetir la prueba de 3,000 coaches desde varias máquinas en la nube, con el panel en Vercel y también guardando datos. Desde una sola computadora, con la base de desarrollo (256 MB): 280 solicitudes por segundo con fluidez; a 525 responde lento a ratos, sin fallas y con la base casi desocupada. El tope real no se conoce: no agrandar la base antes de medirlo.
- [ ] Muchos enlaces de correo abiertos a la vez en Vercel: esa sesión sí la crea el servidor y comparte conexión.
- [ ] Importar y descargar con una cuenta grande (500 ejercicios, 100 atletas). Se probó con archivos chicos.
- [ ] Abrir la plantilla y la copia en Excel real. Se comprobaron con una librería que lee Excel.
- [ ] App en un iPhone real: letra, zonas seguras, modo oscuro, letra grande, VoiceOver, abrir un video y entrar en modo avión. Hasta ahora solo se probó en navegador.
- [ ] App en iPhone real: citas. «Cómo llegar» abre el mapa, «Agregar a mi calendario» abre el evento ya lleno y sin pedir permiso, la videollamada abre su enlace, y al coach le llega el aviso de «No puedo ir» y de «Pedir otra hora».
- [ ] App en iPhone real: «Mandar mi video» abre WhatsApp con el mensaje escrito y el coach correcto.
- [ ] App en iPhone real: el descanso vibra al terminar y la pantalla no se apaga mientras corre; tocar el músculo correcto en el cuerpo.
- [ ] App en iPhone real: cerrar la app a media rutina y seguir; teclado numérico con coma; que se envíe al volver del modo avión.
- [ ] App: registrar un entrenamiento sin señal y sincronizar al volver, también si la relación terminó mientras tanto.
- [ ] Por la API, que un atleta que vuelve con un coach puede anotar de nuevo. Probado en la base; la prueba por la API era débil.
- [ ] Carga: muchos coaches y atletas a la vez. Solo se midió el análisis de un coach.
- [ ] Rutinas con IA: comparar modelos con 30 a 50 textos reales (`nextjs-app/tests/ai-compare.mjs`). Con Haiku 5.5 solo se probaron 5 textos nuestros.
- [ ] Rutinas con IA: poner límite de US$25 al mes en la cuenta de Claude. Es el freno del gasto real.
- [ ] Rutinas con IA: probar con una biblioteca de 500 ejercicios y hacer la pantalla en la app, sin precios.
