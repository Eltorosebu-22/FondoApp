# Requerimientos

Prioridades: **P0** = MVP esencial · **P2** = dentro del MVP, no esencial · **Fuera** = fuera del MVP.
Decisiones con su porqué: `docs/adr.md`. Detalle técnico: `docs/architecture.md`.

## 1. Visión

Plataforma donde coaches de cualquier disciplina (fuerza, funcional, running, HYROX/Hybrid, etc.) diseñan sesiones por bloques en minutos y se las asignan a sus atletas. El atleta las ve bloque por bloque, marca lo completado y registra sus resultados. Mercado inicial: **México** (MXN, español).

**Usuarios:** atleta (gratis), coach (prueba de 30 días y después plan de pago), admin de la plataforma.

## 2. Alcance

### P0
- Cuentas y roles (atleta, coach, admin). Una persona puede ser coach y atleta. Todo requiere sesión salvo la landing.
- Perfil profesional del coach (datos personales, marca, bio, especialidades, experiencia, certificaciones, metodología, redes, WhatsApp/correo de contacto).
- Directorio de coaches **aprobados** por el admin (insignia "verificado" aparte), visible para usuarios autenticados.
- Código/link del coach para invitar atletas; solicitud del atleta "quiero entrenar contigo" que el coach acepta o rechaza.
- Constructor de sesiones: info general (nombre, objetivo, disciplina, dificultad, duración, material, indicaciones) y bloques (en pantalla: Calentamiento, Movilidad y activación, Fuerza, Bloque principal, Cardio, Vuelta a la calma, personalizados).
- Prescripción completa por ejercicio: series y reps (número, rango o esquema), carga (kg, %1RM, RPE), RIR, RPE, tempo en 4 fases, técnicas (cluster, drop set, rest-pause, myo-reps), series distintas entre sí (calentar, normal, la más pesada, bajar peso, al fallo), carga en % del peso corporal, banda o nivel de máquina, ejercicio alternativo, descansos, distancia, tiempo, calorías, pace, zona de FC, unilateral, supersets, notas técnicas, video.
- Tipos de ítem: ejercicio, cardio, intervalo, estación y transición (Hybrid: carrera + estaciones, rondas, cargas, tiempos objetivo, transiciones).
- Biblioteca de formatos: tradicionales (Sets & Reps, Straight/Super/Tri/Giant/Drop/Pyramid Sets, Tempo, Eccentric, Isometric), funcionales (AMRAP, EMOM, E2MOM, For Time, Chipper, Tabata, Intervals, Ladders, Pyramids, Circuits, Team, Stations), Hybrid (Run + Station Intervals, Compromised Running, Race/Half/Full Simulation, Station Intervals, Strength + Conditioning, Engine, Aerobic Capacity, Mixed Modal, Partner, Doubles/Team) y **formatos personalizados** del coach.
- Biblioteca de ejercicios: catálogo global curado por el admin (con músculos primarios/secundarios y tipo de registro) + ejercicios privados del coach. Videos por enlace YouTube/Vimeo.
- Plantillas: sesiones guardadas para reutilizar y asignar.
- Asignación por fecha con calendario semanal y "repetir esta semana N semanas". Snapshot inmutable al asignar.
- Contenido del coach aparte del plan: sesiones sueltas, videos por enlace (YouTube/Vimeo) y consejos de texto, con borrador. El coach elige quién lo ve: **solo sus atletas** (cualquier coach) o **todos** en Explorar y su perfil (solo coach aprobado).
- Panel web interactivo: armar la sesión arrastrando ejercicios y asignar arrastrando la sesión al día del atleta, con deshacer. Los cambios del calendario se envían juntos al confirmar. Todo se puede hacer también sin arrastrar.
- Panel del coach con una tarea por página (ADR-034). En la ficha del atleta, el coach ve lo ya asignado y agrega sesiones a partir de una fecha, eligiendo días y semanas; también se asigna desde Calendario (ADR-073); los días ocupados no se tocan.
- Análisis del coach: cumplimiento, sesiones hechas, esfuerzo, atletas que necesitan atención, por atleta y por sesión. Progreso del atleta: 1RM y series por músculo. El coach ajusta cuándo un atleta necesita atención (ADR-050).
- 1RM de cada atleta por ejercicio: la app convierte los porcentajes a kilos.
- Atleta: ver por bloque, marcar completado, registrar resultados reales por serie, score (AMRAP/For Time), RPE y nota; historial. Funciona **offline** para la sesión del día.
- Al entrenar, el atleta elige anotar sus series o solo seguir los ejercicios uno por uno, y cambia cuando quiera (ADR-040).
- Mapa corporal: la sesión muestra en rojo los músculos que trabaja; el atleta marca en el cuerpo lo que sintió y el coach lo ve.
- Suscripción del coach por escalones (solo web) con prueba de 30 días con tarjeta en Starter mensual; Pro, Elite y los anuales se pagan desde el primer día (ADR-058), pago anual y códigos promocionales.
- Downgrade con congelamiento de atletas excedentes; 7 días de gracia si falla el cobro.
- Baja de atleta por el coach: se borran las rutinas puestas; el atleta conserva lo que anotó (ADR-048).
- Admin: aprobar/quitar coaches del directorio, verificar, gestionar planes, ejercicios globales, desactivar usuarios, versión mínima de la app.
- Contacto por WhatsApp entre coach y atleta, con control de quién ve el número (ADR-036).
- Configuración de la cuenta: datos, contacto, avisos, preferencias, seguridad y conexiones. Centro de avisos en el panel.
- Citas presenciales y videollamadas, con confirmación del atleta y aviso si el coach ya está ocupado (ADR-037).
- Disponibilidad del coach: horarios por semana, ubicaciones, tipos de cita, reglas y días libres (ADR-038).
- Reservas: el atleta reserva, cambia o cancela con cada uno de sus coaches en horas libres; la gente nueva puede pedir una cita inicial si el coach lo permite.
- Límite de citas por atleta en cada tipo (por día, semana, mes o una sola vez), con excepciones por atleta (ADR-039).
- Avisos en el teléfono y en la app, configurables por el coach; cada quien silencia los suyos (ADR-055).
- Conexiones: entrar con Google y con Apple, Google Calendar, enlace de Calendly o Cal.com, enlace de Zoom y calendario ICS.
- Correo solo para recordatorio de cita del atleta y próximos cobros del coach (ADR-055).
- Retención de inactivos (archivado y anonimización).

**Funciones agregadas al MVP el 30-dic-2026 (ADR-072):**
- **Autoguardado del borrador** en el editor de sesiones, con aviso de "Guardado". La sesión cambia solo con el botón y ahí se crea la versión (ADR-047 y 072).
- **Lo último que hizo el atleta:** al armar, el coach elige un atleta y ve su último resultado en cada ejercicio.
- **Programar desde el teléfono:** la app del coach crea, edita y asigna sesiones y programas, sin depender de arrastrar.
- **Programas por bloques y periodización:** varias semanas con fase opcional (Base, Construcción, Pico, Descarga o la que escriba el coach) y fecha meta opcional. Asignar, copiar una semana a otro atleta, recorrer, pausar y aviso de bloque por terminar.
- **Control de mensualidades** (ADR-069): el coach anota pagos y ve quién está al corriente, por vencer o debe. Recordatorio por WhatsApp. Afondo no cobra ni toca el dinero.
- **Revisión semanal:** el atleta contesta 3 preguntas cortas; el coach las revisa y ajusta.
- **Apuntes de técnica** (ADR-071): el video va por WhatsApp y el apunte queda en el ejercicio.
- **Reporte mensual** del atleta, que el coach revisa y comparte.
- **Cada sección hace solo lo suyo** (ADR-073): ejercicios en Ejercicios, sesiones y programas en Rutinas. Asignar se puede desde Calendario o desde la ficha del atleta.
- **Menú por jerarquía** (ADR-074): rutinas al frente; contenido y perfil público se abren desde Configuración.

**Pendiente de contenido: biblioteca propia de ejercicios.** Grabar videos propios, subirlos a YouTube y cargarlos como ejercicios globales, para que el coach no tenga que buscar enlaces. La función ya está en el MVP (catálogo global del admin); falta el contenido. Usar nombres comunes en México y sus sinónimos.

### P2
Servicios con precio en el perfil del coach, programas de Afondo a la venta, traer citas de Calendly, crear salas de Zoom o Meet automáticamente, velocidad de barra, carga excéntrica distinta, galería de fotos del coach, mensajes escritos por el coach a sus atletas, paquetes de citas y clases en grupo, recordatorios por WhatsApp, inglés, gestión de promociones desde el panel, CFDI automático, pruebas E2E móviles (Maestro).

### Después del MVP: rutinas con IA (ADR-042)
- El coach escribe la rutina en texto natural y la IA llena un borrador en el editor normal; el coach revisa y guarda.
- Usos al mes incluidos según el plan (sección 4). El coach ve cuántos le quedan.
- Si un ejercicio no existe: "No encontré *X*. Se parecen estos", con hasta 3 similares, o **Crear nuevo**, que llega prellenado (nombre, grupo y músculos) para que el coach lo confirme; el enlace de video es opcional.
- La API verifica, en este orden: sesión, que sea coach activo, límite de sesiones del plan, usos disponibles y tope de gasto global. Solo entonces llama a la IA.
- Se construye después del editor manual.

### Fuera del MVP
Cobros de coach a atleta dentro de la plataforma (marketplace), chat, nutrición, condiciones de salud/lesiones (datos sensibles), sincronización con relojes (será para atletas **Premium**), workouts de equipo en tiempo real, gyms con varios coaches (el modelo ya lo soporta).

## 3. Políticas de negocio

1. Los coaches **solo le pagan a la plataforma**. No hay cobros de coach a atleta dentro de Afondo; el coach solo puede anotar lo que le pagan por fuera (ADR-069). El atleta no paga nada en el MVP.
2. Cualquiera puede registrarse como coach y usar las herramientas en privado. Para aparecer en el directorio y publicar contenido para todos (sesiones públicas, videos y consejos), el admin debe aprobarlo (la solicitud puede llegar por correo).
3. Un atleta puede tener varios coaches. Su historial es suyo: lo conserva aunque la relación termine.
4. El coach puede dar de baja a un atleta: la relación termina y se borran las rutinas puestas, para los dos. El atleta conserva solo lo que anotó; el coach deja de verlo. Si regresa, el calendario empieza de cero (ADR-048).
5. Una sesión asignada no cambia aunque el coach edite la original (snapshot).
6. El atleta puede editar o borrar un registro durante **7 días**; después es solo lectura. Una rutina a medias cuenta como hecha y muestra el avance. Un coach solo ve lo hecho con él en la relación actual; los 1RM viajan con el atleta. Sin coach, el atleta solo ve lo suyo y no anota nada nuevo (ADR-049).
7. Límites del plan: atletas activos y sesiones creadas por el coach (los logs del atleta no cuentan).
8. No hay plan gratis. Sin plan, el coach solo ve su cuenta y todos sus atletas quedan congelados. Si falla el cobro hay 7 días de gracia, salvo en el primero; si cancela, queda sin plan al terminar lo que pagó. Al bajar de plan: el coach elige qué atletas siguen activos dentro del límite, antes o hasta 7 días después, una sola vez (ADR-051); el resto queda congelado (solo ve lo que anotó; todas sus rutinas quedan en pausa, también las hechas, y no recibe nuevas). Se reactivan al subir de plan.
9. Retención: inactivo = 12 meses sin entrar. Aviso al mes 11; al mes 12 se archiva el detalle y queda el resumen (restaurable); anonimización a los 36 meses. Coaches de pago no se archivan.
10. La suscripción se compra solo en la web; las apps no muestran precios ni botones de compra.
11. "Plan" significa solo la suscripción a la plataforma. Los atletas de un coach son "Mis atletas" (`roster`).

## 4. Planes y precios

MXN, **IVA (16%) incluido**. Regla: ningún plan cuesta más que la opción popular equivalente.

| Plan | Atletas activos | Sesiones | Rutinas con IA al mes* | Mensual | Anual (2 meses gratis) |
|---|---|---|---|---|---|
| Prueba, 30 días con tarjeta (ADR-051) | 15 | ilimitadas | 0 | MX$0 | — |
| Starter | 15 | ilimitadas | 15 | MX$249 | MX$2,490 |
| Pro | 40 | ilimitadas | 40 | MX$549 | MX$5,490 |
| Elite | 100 | ilimitadas | 100 | MX$749 | MX$7,490 |

\* ADR-042. La función llega después del MVP.

Promociones con códigos de Stripe (porcentaje o monto), creados por el admin y ligados a quien recomienda: solo primera compra, una vez por coach, descuentan solo el primer pago, con vencimiento y máximo de usos. El admin también puede regalar un plan con fecha de fin (ADR-051). Los precios viven en `billing.plans`, nunca en código.

### Competencia (dic-2026)
| App | Precio | Fuente |
|---|---|---|
| Kaizer (México) | MX$95 (3) / MX$350 (15) / MX$900 (50) / MX$2,800 (500) | comparasoftware.com |
| QuickCoach | Gratis hasta 20 activos / Pro US$39 ilimitado | help.quickcoach.fit |
| Hevy Coach | US$25 (10) / US$50 (25) / US$90 (50) | coachway.io (competidor) |
| Everfit | Gratis 5 / US$29 (10) / US$49 (20) / US$95 (50) | quickcoach.fit (competidor) |
| TrueCoach | US$29.98 (5) / US$69.98 (20) / US$164.98 (50) | quickcoach.fit (competidor) |
| TrainingPeaks Coach | desde US$21.99 + US$9 por atleta premium + activación US$99 | trainingpeaks.com |

## 5. Costos y punto de equilibrio

Tipo de cambio: 1 USD = MX$20.09 (FIX Banxico, 18-dic-2026).

| Concepto | Beta | Lanzamiento | Escala (300 coaches / 6k atletas) | Fuente |
|---|---|---|---|---|
| Supabase | Free | Pro US$25 | Pro US$25 + cómputo + PITR US$100 cuando el MRR lo pague | supabase.com/pricing |
| Vercel | Hobby | Pro US$25 (uso comercial, conservador) | US$25 | vercel.com/pricing |
| Resend | Free (3,000/mes, 100/día) | Free | Pro US$20 | resend.com/pricing |
| Sentry | Developer US$0 | US$0 | Team US$29 | sentry.io/pricing |
| Expo EAS | Free (15 + 15 builds) | Free | Free / Starter US$19 | expo.dev/pricing |
| Apple Developer | US$99/año | igual | igual | developer.apple.com |
| Google Play | US$25 una vez | — | — | |
| **Total mensual** | **≈ MX$200** | **≈ MX$1,200** | **≈ MX$2,700 sin PITR / MX$4,700 con PITR** | |

Cobro Stripe MX: 3.6% + MX$3 por cobro + 0.7% Billing (stripe.com/en-mx/pricing), más IVA sobre comisiones.
Neto aproximado por plan (sin IVA ni comisiones): Starter ≈ MX$199 · Pro ≈ MX$442 · Elite ≈ MX$605.

**Punto de equilibrio (solo costos operativos, sin sueldos ni ISR):** 3 coaches Pro o 7 Starter en lanzamiento; 12 Pro en escala con PITR.
**Escenario primeros meses (100 coaches, conversión supuesta):** 10% pagan → utilidad ≈ MX$1,900/mes; 20% pagan → ≈ MX$5,050/mes.

### Costo de las rutinas con IA (estimado, ADR-042)
Supuesto por uso: 10,000 tokens de entrada (instrucciones, formato y unos 500 ejercicios) y 3,000 de salida. Sin contar fallos ni descuentos por caché. Falta medirlo con textos reales. Precios por millón de tokens (entrada / salida): platform.claude.com/docs/en/about-claude/pricing.

| Modelo | Precio (USD) | Por uso | Starter, 15 usos | Pro, 40 usos | Elite, 100 usos | 90 coaches gratis, 3 usos |
|---|---|---|---|---|---|---|
| Claude Haiku 5.5 | 0.10 / 0.50 | MX$0.05 | MX$0.80 (0.4%) | MX$2 (0.5%) | MX$5 (0.8%) | MX$14 |
| Claude Sonnet 5.6 | 2 / 10 | MX$1.00 | MX$15 (8%) | MX$40 (9%) | MX$100 (17%) | MX$271 |
| Claude Opus 5.6 | 4 / 20 | MX$2.01 | MX$30 (15%) | MX$80 (18%) | MX$201 (33%) | MX$542 |

Montos al mes si se gastan **todos** los usos; el porcentaje es sobre el neto del plan. luis prefiere Claude. Propuesta sin confirmar: empezar con Haiku 5.5, comparar su calidad contra Opus 5.6 en la prueba y, si no alcanza, pasar a Sonnet 5.6 antes que a Opus.

Pendientes con contador: IVA aplicable, emisión de CFDI (manual hasta P2).

## 6. No funcionales

| Pregunta | Respuesta |
|---|---|
| ¿Para cuántos? | 100 coaches los primeros meses; 300 coaches / ~6,000 atletas a 12 meses; diseño para 50k MAU. |
| ¿Read o write heavy? | Read-heavy por volumen (~10:1). Escrituras críticas: suscripción y límites, logs del atleta, asignaciones, aprobación pública. Picos de logs mañana y tarde. |
| ¿ACID o eventual? | ACID: límites del plan, asignación con snapshot, guardar log, aceptar invitación/solicitud, aprobar visibilidad, auditoría. Eventual: correos/push, directorio, métricas, sincronización con Stripe. |
| ¿Qué siempre disponible? | Login, ver la sesión del día y registrar resultados (offline). Puede degradarse: directorio, admin, métricas, facturación. |
| ¿Latencia (p95)? | Lecturas < 300 ms · guardar log < 500 ms · autoguardado < 1 s · webhook responde < 2 s · notificaciones < 1 min. |
| ¿Cuánto cuesta? | Ver sección 5. |

Además: todo tipo de entrenamiento (catálogo de disciplinas extensible); tiempo objetivo de creación de rutina 3–5 min (sencilla), 5–10 min (estructurada), 10–15 min (Hybrid compleja), a validar con pruebas reales; protección de datos conforme a la LFPDPPP 2025.
