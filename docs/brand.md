# Marca: Afondo

Fuente de verdad de nombre, voz, color, tipografía, logo, componentes y movimiento. Precedencia: Framework JL → `CLAUDE.md` y ADR → este documento.
Decidido por el autor el 2026-12-21. Diseños: https://claude.ai/artifact/XmzFfm44qN72avVcZybW14

## 1. Nombre
**Afondo.** Ir a fondo es darlo todo; el fondo también es resistencia. Cubre fuerza, carrera e híbrido.
- En texto: "Afondo", con mayúscula inicial. En el logo: AFONDO, con la A como pirámide.
- Frase descriptiva: **Software de entrenamiento**.
- "HYROX" es marca registrada de un tercero: no se usa en nombre, logo, ícono ni anuncios (ver §9).

## 2. Voz: directa
De tú, breve y clara. El atleta lee cansado y con prisa; el coach necesita precisión.

| Regla | Sí | No |
|---|---|---|
| Primero el dato o la acción | "Serie 3 lista. Descansa 2:30." | "¡Excelente trabajo, campeón!" |
| Verbo concreto en los botones | "Registrar serie 3" | "Continuar" |
| El error dice qué pasó y qué hacer | "Ese código no existe. Pídele uno nuevo a tu coach." | "Error 404" |
| Sin culpar | "No hay sesión hoy." | "No has entrenado." |
| Términos del glosario | "Mis atletas", "sesión", "bloque" | "clientes", "rutina" y "workout" mezclados |

- Sin signos de exclamación en mensajes de uso diario. Sin emojis.
- "Plan" solo significa la suscripción (`requirements.md` §3.11).
- La app móvil no menciona precios ni compra (ADR-014).
- Todo texto vive en i18n (ADR-022).

## 3. Logo
La pirámide es la A: base sólida y cima en color de acento. También remite al formato de entrenamiento en pirámide.

| Archivo (`coaches-docs/marca/`) | Uso |
|---|---|
| `logo-con-frase-fondo-claro` / `-oscuro` | Landing, tiendas, anuncios, correos |
| `logo-fondo-claro` / `-oscuro` | Dentro de la app y el panel |
| `icono` | Ícono de la app, favicon, avatar |

SVG con el texto en curvas; PNG de respaldo.
- Fondo claro: letras tinta, cima azul pista. Fondo azul o tinta: letras blancas, cima amarilla.
- Espacio libre alrededor: la altura de la cima (1/3 de la altura del logo).
- Ancho mínimo: 80 px sin frase, 160 px con frase. Más chico: solo el ícono.
- No: inclinar, cambiar colores, separar la A de FONDO, ponerlo sobre fotos sin fondo sólido.
- En texto accesible siempre es "Afondo".

## 4. Color
Contraste calculado con la fórmula de WCAG 2.x. Mínimo AA: 4.5:1 en texto normal, 3:1 en bordes de controles.

### Base
| Rol | Claro | Oscuro | Contraste claro / oscuro |
|---|---|---|---|
| `soft` fondo del panel y de la app, detrás de todo | #F4F6FD | #0B1126 | |
| `bg` tarjeta: lo que se lee o se llena. Fondo del sitio y del registro | #FFFFFF | #121935 (en el sitio #0B1126) | |
| `surface` suave: filtros, íconos, etiquetas, resúmenes | #E1E7FA | #222C57 | |
| `text` sobre `bg` | #0E1638 | #F2F4FD | 17.6 / 17.0 |
| `text-muted` sobre `surface` | #56607F | #A9B3D3 | 5.0 / 6.4 |
| `primary` relleno de botones, filtros e interruptores | #1B3FC4 | #1B3FC4 | |
| `on-primary` sobre `primary` | #FFFFFF | #FFFFFF | 8.2 / 8.2 |
| `link` texto, bordes, foco y gráficas en azul, sobre `bg` | #1B3FC4 | #93A9FF | 8.2 / 7.7 |
| `note` indicaciones, con texto normal | #FFF6D1 | #3B3414 | 16.3 / 11.3 |
| `now` (toca ahora) con texto #0E1638 | #FFD21F | #FFD21F | 12.1 / 12.1 |
| `border` sobre `bg` | #7480A5 | #7784B0 | 3.9 / 4.7 |

El amarillo nunca es texto ni borde sobre fondo claro: no alcanza contraste. La excepción es el borde de lo que está por agregarse o por aceptarse, que además lo dice con texto.

**Claro y oscuro son el mismo diseño.** En oscuro cambian fondos, textos y líneas; los controles conservan su azul, su amarillo y su círculo blanco. Sigue al equipo, o la persona fija Claro u Oscuro en Configuración, Preferencias (se guarda en ese dispositivo).

**Citas:** agenda con presencial `primary` y videollamada `now`; horarios libres presencial #C9D4FA y videollamada #FFE98A; el día de hoy #FFFBEB (oscuro #1D2136). **Sin leer:** punto #FF8A3D.

### Estados (siempre con icono o texto, nunca solo color)
| Estado | Claro fondo / texto | Oscuro fondo / texto | Contraste |
|---|---|---|---|
| Completado | #DDF3E7 / #0A5C3B | #0F3D2C / #A6E8C8 | 6.9 / 8.6 |
| Aviso | #FFE8CC / #7A3D00 | #4A2A06 / #FFD3A1 | 7.0 / 9.2 |
| Error | #F9DDF0 / #8A1460 | #4B1239 / #FFB8E3 | 7.0 / 9.1 |
| Desactivado | #E3E5EB / #5B6170 | #262C42 / #A3A9BD | 4.9 / 5.9 |

### Campos y controles
Valores del modo claro. En oscuro mandan las variables de `globals.css`.

| Elemento | Estado | Fondo | Texto | Borde |
|---|---|---|---|---|
| Campo | Vacío | #FFFFFF | #56607F | #7480A5, 1 px |
| Campo | Escribiendo | #FFFFFF | #0E1638 | #1B3FC4, 2 px, y contorno #C9D4FA de 3 px |
| Campo | Lleno | #FFFFFF | #0E1638 | #7480A5, 1 px |
| Campo | Error | #FFFFFF | #0E1638 | #8A1460, 2 px; mensaje #8A1460 |
| Campo | Desactivado | #E3E5EB | #5B6170 | sin borde |
| Filtro | Elegido | #1B3FC4 | #FFFFFF | sin borde |
| Filtro | Sin elegir | #E1E7FA | #0E1638 | sin borde |
| Filtro | Desactivado | #E3E5EB | #5B6170 | sin borde |
| Interruptor | Encendido | #1B3FC4 | círculo #FFFFFF | sin borde |
| Interruptor | Apagado | #7480A5 | círculo #FFFFFF | sin borde |
| Interruptor | Desactivado | #E3E5EB | círculo #F7F8FA | sin borde |
| Casilla | Marcada | #1B3FC4 | palomita #FFFFFF | sin borde |
| Casilla | Sin marcar | #FFFFFF | | #7480A5, 2 px |
| Casilla | Desactivada | #E3E5EB | | sin borde |

### Otros usos
| Uso | Color | Texto encima |
|---|---|---|
| Serie pendiente en la pirámide, sobre azul | #5F7AE0 | |
| Ocupado en el calendario | #D9DEEF | #0E1638 |
| Rutinas asignadas en gráficas | #C3CCF2 | |

### Fases de un programa
Los mismos tonos en claro y en oscuro. Solo la que escribe el coach se invierte en oscuro: fondo claro (`--ink`) y texto oscuro (`--bg`).

| Fase | Fondo | Texto |
|---|---|---|
| Base | #C9D4FA | #0E1638 |
| Construcción | #1B3FC4 | #FFFFFF |
| Pico | #FFD21F | #0E1638 |
| Descarga | #D9DEEF | #0E1638 |
| La que escribe el coach | #0E1638 | #FFFFFF |

La barra de semanas siempre va con el texto "Semana 3 de 8 · Construcción". La semana actual lleva borde de 2 px en #0E1638.

### Mapa corporal
**El rojo está reservado para músculos.** Por eso el error es ciruela y ningún botón es rojo.

| Intensidad | Color | Texto encima | Contraste |
|---|---|---|---|
| 1 Poco | #F6B0A8 | #0E1638 | 9.8 |
| 2 Medio | #D13A2C | #FFFFFF | 4.8 |
| 3 Mucho | #8A140C | #FFFFFF | 9.6 |

El cuerpo es de puntos y siempre va sobre tinta (#0E1638), también en modo claro. Al tocar un músculo, se acerca y sus puntos se encienden y crecen.

| Puntos sobre tinta | Color |
|---|---|
| Apagado | #5F6CA8 |
| Contorno | #C3CCF2 |
| 1 Poco | #F6B0A8 |
| 2 Medio | #FF8A7C |
| 3 Mucho | #FF4A38 |

La tabla de arriba se usa en etiquetas y números. La intensidad siempre se lee también como número, palabra o lista. "Hoy trabajaste" se llena solo, según los ejercicios de la rutina; lo que sintió lo marca el atleta.

## 5. Tipografía: Archivo
Google Fonts, licencia OFL. Ancha (125 %, peso 850) solo en títulos y logo; normal (100 %) en lo demás.

| Estilo | Tamaño / línea | Peso |
|---|---|---|
| Título grande | 40 / 42 | 850 ancha |
| Título | 28 / 32 | 850 ancha |
| Subtítulo | 20 / 26 | 700 |
| Botón | 17 / 24 | 700 |
| Texto | 16 / 24 | 400 |
| Etiqueta | 14 / 20 | 600 |

- Mínimo 14 px. Respetar el tamaño de letra del sistema en móvil.
- Cargas, tiempos y tablas con cifras tabulares.
- **Expo:** desde SDK 58 acepta fuentes variables, pero Android solo lee el eje de peso, no el de ancho (docs.expo.dev/develop/user-interface/fonts). Usar archivos estáticos: Archivo ancha 850, y normal 400, 600 y 700.

## 6. Forma y componentes
Espacios en múltiplos de 4. Esquinas redondas: botones, etiquetas y filtros en píldora (999 px); tarjetas 24 a 28 px; campos y miniaturas 16 a 18 px. Solo llevan sombra la barra de abajo y la barra lateral del panel cuando está abierta, porque queda encima del contenido.

### Atleta y coach no se confunden
| | App del atleta | App del coach |
|---|---|---|
| Barra de abajo | Blanca, pestaña activa azul | Tinta, pestaña activa amarilla |
| Pestañas | Hoy, Rutinas, Explorar, Historial | Hoy, Rutinas, Ejercicios, Calendario, Atletas |
| Arriba | Logo | Logo y etiqueta "Coach" |

### Menú del panel
Lo de todos los días va arriba y lo demás no estorba (ADR-074):

1. **Inicio, Rutinas, Ejercicios, Calendario, Atletas.**
2. **Tu negocio:** Citas, Mensualidades, Análisis.
3. **Abajo:** Avisos y Configuración. Contenido y Mi perfil público se abren desde Configuración, en "Lo que otros ven de ti". En el celular, desde Tu cuenta.

Revisiones es una pestaña de Atletas; Programas, una pestaña de Rutinas (propuesta, igual que las pestañas del teléfono). Una función nueva entra en la sección que ya existe; solo crea una entrada en el menú si se usa todos los días.

### Cada sección hace solo lo suyo
| Para | Se hace solo en | En las demás |
|---|---|---|
| Crear o editar un ejercicio | Ejercicios | Se elige de la lista, con enlace "Crearlo en Ejercicios" |
| Armar rutinas y programas | Rutinas | Enlace para abrirlos |
| Asignar una rutina | Calendario y la ficha del atleta | Enlace a cualquiera de los dos |
| Copiar semanas, recorrer o pausar un programa | Calendario | Enlace a Calendario con ese atleta |
| Ver cómo va alguien | Atletas | Enlace a su ficha |

Otra excepción: "Crear con IA" confirma ahí mismo los ejercicios que faltan.

### Fotos
- La foto acompaña, el entrenamiento manda. Solo llevan foto: la tarjeta de **Hoy**, los **coaches** (Explorar y perfil público), los **videos** y la página de inicio.
- Rutinas, ejercicios, entrenar y todo el panel de armar y asignar van **sin foto**: ícono del tipo de entrenamiento, nombre y números grandes. Ninguna pantalla depende de que alguien suba una imagen (ADR-041).
- La foto de Hoy la pone Afondo según el tipo de entrenamiento; el coach no tiene que subirla.
- En Rutinas, la de hoy va primero, en una tarjeta azul con "Empezar". Las demás van debajo, por fecha.
- Sobre una foto va un degradado de tinta (90 % abajo) y el texto blanco abajo.
- La foto del coach aparece solo en Explorar y en su perfil público. En lo demás se usan iniciales; los atletas siempre con iniciales.
- Mostrar variedad de personas y disciplinas. Las fotos actuales son de Pexels y solo de muestra.

### Página de inicio
Orden: demo, el problema de hoy, coach (4 pasos), formas de entrenar, atleta, todo lo que incluye, precios, tres pasos, dudas y cierre. Cada parte explica qué gana la persona, con un párrafo corto y de 3 a 4 puntos. Solo se prometen funciones que estén en `requirements.md`; antes de lanzar se quita lo que no haya salido.

Se prueba antes de crear cuenta: el visitante arma una rutina y la ve llegar al teléfono, registra series y mueve cuántos atletas tiene para ver su plan. Sin testimonios ni cifras de uso hasta tener reales. Las animaciones se apagan con "reducir movimiento". Los planes salen de `billing.plans`.

### Íconos
Propios (`coaches-docs/marca/iconos/`). Salen de la pirámide del logo: formas llenas, esquinas rectas, la misma inclinación y siempre una pieza en color (azul sobre claro o amarillo, amarilla sobre tinta o azul). Las flechas y acciones simples son de línea gruesa, sin puntas redondas.

### Rutinas con IA
Entrada: "Crear con IA" en Rutinas. Así está en la web (ADR-066 y 067):

1. **Escribir.** Un solo campo de hasta 5,000 letras, ejemplos para probar, cuántas lleva del mes y qué puede escribir.
2. **Revisar, en el editor normal.** Lo que no existe va en color de aviso con "No está en tus ejercicios" y muestra hasta 3 parecidos, con el músculo que trabajan. Al resolver uno se pasa al siguiente.
3. **Ejercicio nuevo.** Llega con nombre, grupo y músculos sugeridos para que el coach los confirme. El video es opcional y siempre lo pone el coach; la IA nunca inventa enlaces.
4. **Terminar.** Mientras falte alguno no se puede guardar y se dice cuántos faltan.

Si el texto no se entiende, se dice por qué, no se borra y el uso regresa solo. Sin usos: cuándo se renuevan y "Armarla a mano"; "Ver planes" solo en la web (ADR-014). En la app del coach, pendiente.

### Armar una rutina
Igual en panel y celular; en el celular cada ejercicio se abre en una hoja desde abajo.

- **Borrador solo, rutina con botón (ADR-072).** Lo que lleva el coach se guarda solo como borrador. La rutina cambia hasta que toca el botón (**Listo**), y ahí se crea la versión. Junto al título: "Guardando…", "Borrador guardado", "Sin señal. Se guarda en este equipo" o "No se pudo guardar" con "Intentar otra vez". Si hay cambios más nuevos en otro equipo, se elige: "Abrir los nuevos" o "Quedarme con estos" (ADR-075).
- **Lo último que hizo.** En "Ver datos de" se elige un atleta. Cada ejercicio muestra "Último: 5 × 5, 97.5 kg, lun 14 dic" y, al abrirlo, sus 3 últimas veces con "Usar 97.5 kg". Un % del 1RM dice cuántos kilos son para esa persona.
- **Tempo.** Cuatro opciones: Normal, Lento, Con pausa y Explosivo, más "A mi manera". Siempre se traduce: "Baja en 3 s, pausa 1 s, sube rápido".
- **Ritmo.** En cardio: Suave, Medio, Fuerte o Exacto ("2:05 por 500 m").
- **Siguiente ejercicio** pasa al que sigue sin cerrar.

### Programas, revisiones, reporte y mensualidades
- **Programa:** una fila por semana y una columna por día. Cada semana lleva su fase. "Termina en" es opcional. El atleta ve la semana en que va, no toda la tabla.
- **Tempo para el atleta:** tres cajas (Baja, Pausa, Sube) y "Seguir el tempo", que las enciende con el conteo.
- **Apunte de técnica:** nota amarilla; la escribe el coach en Resultados y el atleta la ve en ese ejercicio. El video va por WhatsApp (ADR-071).
- **Revisión semanal:** 3 preguntas, una pantalla, sin configurar nada. Si un día que no puede ya tiene rutina, se avisa al coach con enlace a Calendario.
- **Reporte del mes:** se arma solo; el coach agrega un mensaje y elige qué incluye. Se usa el dato real, sin calificar a la persona.
- **Mensualidades:** solo registro. Dice "Afondo no cobra". Deber no bloquea las rutinas. Solo las ve el coach. Se dice "mensualidad", nunca "plan" ni "suscripción".

### Vacíos y errores
Lámina "Vacíos y errores" (`#play-Vacios`).

- **Vacío:** ícono, qué falta en una línea y una sola acción. Sin acción si no depende de quien lo ve.
- **Error:** qué pasó, qué pasó con sus datos y qué hacer. Lo escrito nunca se borra.
- **Sin señal** es aviso, no error. **Dos equipos:** se pide abrir la última versión antes de editar.
- Borrar, quitar, mover, recorrer y pausar se pueden deshacer.

### Varios coaches
Las rutinas se ordenan por fecha y cada una dice qué coach la puso; un filtro muestra solo las de un coach. Si dos coaches ponen algo el mismo día, Hoy muestra las dos.

| Componente | Reglas |
|---|---|
| Botón | Alto mínimo 48 px (filtros 44 px); 56 px para registrar una serie. Un solo botón principal por pantalla. |
| Botón de baja | Borde y texto ciruela, con confirmación. |
| Campo | Etiqueta visible arriba, 52 px de alto, borde de 1 px en `border`. Al escribir, borde `primary`. Con error, borde ciruela de 2 px y el mensaje debajo, con la palabra "Error". Desactivado: gris, sin borde. |
| Avance de la serie | Pirámide que se llena de abajo hacia arriba, un escalón por serie; la última es amarilla. Siempre junto a "Serie 3 de 5". Con más de 8 series, solo el texto. |
| Etiqueta de estado | "Toca ahora", "Completada", "Sin señal", "Error al enviar". |
| Fila de lista | Mínimo 60 px: nombre, detalle y estado o acción. |
| Aviso sin señal | "Sin señal. Tu serie se guardó en el teléfono. Se envía sola al volver la conexión." |

### Estados de los controles
Vienen del tablero "Superficies y estados". En el código son variables de `globals.css`.

| Botón | Normal | Encima | Presionado |
|---|---|---|---|
| Principal (uno por pantalla) | #1B3FC4 | #1635A8 | #112A87 |
| Ahora | #FFD21F | #F2C200 | #DDB000 |
| Secundario (borde y texto azul) | #FFFFFF | #EEF2FE | #E1E7FA |
| Suave | #E1E7FA | #D3DCF7 | #C3CFF3 |
| Oscuro (sobre amarillo) | #0E1638 | #1D2750 | #2A3568 |
| De baja (borde y texto ciruela) | #FFFFFF | #F9DDF0 | #F2C4E3 |

- **Desactivado** es siempre gris, sin importar el tipo, y al lado se dice qué falta: "Acepta el cobro para continuar". **Ocupado** conserva su color y gira.
- **Campo:** borde de 1 px; escribiendo, 2 px azul con halo; con error, 2 px ciruela.
- **Casilla** redonda de 32 px; **interruptor** de 56 × 34.
- **Aviso en la página:** siempre con ícono (`Note`).
- **Fila de ajuste** (`SettingRow`, `Switch`): 76 px, línea divisoria arriba, sin ícono, qué es, detalle de 16 px y el control a la derecha.
- **Ícono en recuadro** (`IconTile`): 40, 44 o 52 px, fondo `surface`; en Citas, azul claro si es presencial y amarillo claro si es videollamada. En Avisos es un círculo. Va en listas para decir de qué es cada cosa, no en ajustes.
- **Pestañas:** en píldora dentro de Citas; subrayadas en la ficha del atleta y en Análisis.
- **Acciones dentro de una lista:** texto azul. En ajustes llevan borde.
- **Tarjeta:** borde de 1 px en `surface`. Configuración va sin tarjeta, directo sobre el fondo, y se guarda desde el encabezado.
- **Lista con editor** (`PickRow`, `SidePanel`): lo elegido lleva borde azul de 2 px y se edita al lado; en pantallas chicas, encima.
- **Plan:** la pirámide llena 1, 2 o 3 escalones (Starter, Pro, Elite).

Foco de teclado: contorno de 3 px en `link`, separado 2 px. Sobre azul, contorno blanco.

## 7. Movimiento
Curva `cubic-bezier(.2, .8, .2, 1)`.

| Momento | Duración |
|---|---|
| Pulsar un botón | 120 ms |
| Llenar un escalón o cambiar un estado | 200 ms |
| Cambiar de pantalla o abrir un panel | 280 ms |

- El movimiento nunca retrasa el registro de una serie.
- Con movimiento reducido activado: cambio inmediato, sin animación.

## 8. Revisión antes de aprobar una pantalla
- [ ] Contraste AA en claro y oscuro.
- [ ] Ningún rojo fuera del mapa corporal.
- [ ] Ningún estado comunicado solo con color.
- [ ] Zonas táctiles de 48 px o más (filtros 44 px).
- [ ] Funciona con texto grande y con movimiento reducido.
- [ ] Un solo botón principal.

## 9. Pendientes y contradicciones reportadas
1. **Registro del nombre:** solo se hizo una búsqueda web. Falta revisar Afondo en el IMPI, las tiendas y el dominio antes de publicar.
2. **Bloques:** en la interfaz van en español (Calentamiento, Fuerza, Bloque principal, Vuelta a la calma). El MVP es solo en español y el inglés llega en P2 (ADR-022).
3. **Híbrido:** decidido por el autor. Es una disciplina más; la app cubre todo tipo de entrenamiento, y las pantallas y anuncios deben mostrar variedad (fuerza, carrera, movilidad, funcional).
4. **Menú por jerarquía (ADR-074):** aceptado para el panel; faltan pestañas y teléfono.
5. **Cuerpo de puntos:** medir su rendimiento en Android de gama baja (ADR-032).
6. **1RM:** confirmar que lo capturan atleta y coach, y el redondeo a 2.5 kg (ADR-031).
7. **"Rutina" y "sesión":** en pantalla se dice "rutina"; en los docs y el código sigue siendo sesión (`workout`).
