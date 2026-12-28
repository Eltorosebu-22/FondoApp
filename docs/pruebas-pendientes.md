# Pruebas pendientes

Lo que **no** está probado todavía. Se palomea al probarlo; nada de aquí se da por bueno antes. Lo ya probado vive en `supabase/tests/security/`.

## Cobro (Stripe), en modo de prueba
Necesitan la pantalla de pago:
- [ ] Capturar una tarjeta en el componente de Stripe y empezar la prueba. Hasta hoy la suscripción se creó directo por la API.
- [ ] Tarjeta que pide confirmación del banco (3D Secure), al contratar y al subir de plan. Al subir, Stripe responde error si el banco pide confirmar: decidir qué ve el coach.
- [ ] Cambiar la tarjeta con un cobro pendiente: se reintenta y vuelve el plan. Solo probado con un Stripe simulado.
- [ ] Contratar sin prueba y con código: el descuento va en ese pago.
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
- [ ] El recordatorio de renovación sale al menos 5 días naturales antes, y el de fin de prueba también. En modo de prueba Stripe no los envía.
- [ ] Un abogado revisa términos, cancelación y "sin devoluciones" (LFPC). Un contador revisa IVA y CFDI.
- [ ] Llaves y webhook de cobro real en un proyecto de producción, con `STRIPE_ALLOW_LIVE=true`.
- [ ] Un cobro real pequeño, su recibo y su cancelación.

## Vitrina del coach
- [ ] Subir la foto y el archivo de una certificación desde la pantalla, y cambiar la foto sin seguir viendo la anterior.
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

## Resto de la app
- [ ] Pantallas: que nadie vea botones que la base le niega. Aún no hay pantallas.
- [ ] Web: que ninguna página guardada incluya datos de usuarios (prerender).
- [ ] App: registrar un entrenamiento sin señal y sincronizar al volver, también si la relación terminó mientras tanto.
- [ ] Por la API, que un atleta que vuelve con un coach puede anotar de nuevo. Probado en la base; la prueba por la API era débil.
- [ ] Carga: muchos coaches y atletas a la vez. Solo se midió el análisis de un coach.
