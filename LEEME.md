# Gestor escolar en la nube

Versión nueva del sistema de `inebdsaac`, que **no se modifica**. Maneja varias instituciones en la misma base.

- **Base de datos y seguridad:** Supabase (PostgreSQL). Funciona en el plan gratuito.
- **Página:** HTML, CSS y JavaScript sin compilar, para GitHub Pages.
- **Sin servidor Node propio:** las reglas y permisos viven en la base de datos.

```
gestor-nube/
├── index.html              entrada única del sistema
├── js/config.js            dirección y llave pública de tu Supabase  ← lo único que se llena
├── js/nucleo.js            funciones comunes, impresión, QR
├── js/app.js               entrada, menú y rutas
├── js/antiguo.js           para que abra en teléfonos y navegadores antiguos (desde Chrome 80)
├── js/fechas.js            campos de fecha en día/mes/año y su calendario, iguales en todo navegador
├── js/listas.js            listas largas que se despliegan y también se escriben para buscar
├── js/instalar.js, sw.js   instalar cada institución como app y recibir avisos
├── js/avisos.js            activar los avisos de cambio de clase
├── js/sire.js              lee el PDF de alumnos inscritos del SIRE, en el mismo equipo
├── js/horario-origen.js    lee los archivos de aSc (.xml y .roz) o un horario ya cargado
├── js/motor-horario.js     acomoda las fichas del horario en segundo plano
├── js/paginas/             una por módulo
├── styles/  images/  lib/
├── supabase/
│   ├── INSTALAR_TODO.sql   los cinco archivos 01 a 05 juntos
│   ├── SUPERADMIN.sql      te hace superadministrador
│   ├── FALTAS_MINEDUC.sql  29 tipos de falta según la normativa del Mineduc, para la institución que indiques
│   ├── ACTUALIZAR_01.sql   solo si instalaste antes del 29/12/2026 (Plataforma te avisa si falta)
│   └── functions/          gestor-usuarios (cuentas y claves) y gestor-avisos (avisos al teléfono)
├── herramientas/           servidor local: dev.mjs (npm run dev) y red.mjs (npm run movil)
└── docs/DIAGNOSTICO.md     qué se encontró en el sistema anterior
```

## 1. Supabase

1. **Proyecto.** Crea uno en <https://supabase.com>. El plan gratuito permite 2 activos. Si ya los usas, este sistema puede compartir proyecto porque guarda todo en su propio esquema `gestor`, pero es mejor darle uno propio: aquí hay datos de menores.
2. **Base de datos.** En **SQL Editor** pega todo `supabase/INSTALAR_TODO.sql` y presiona **Run**. Si algo falla no queda nada a medias.
3. **Publicar el esquema.** En **Integrations → Data API → Settings → Exposed schemas** agrega `gestor` y guarda. No ejecutes los `GRANT ALL` que sugiere la documentación de Supabase: el instalador ya dio los permisos justos.
4. **Cerrar el registro de Supabase.** En **Authentication → Sign In / Providers** desactiva **Allow new users to sign up** y deja apagado **Allow anonymous sign-ins**: las cuentas solo las crea el sistema. En la misma pantalla abre **Email** y activa **Require current password when updating**.
5. **Tu usuario.** En **Authentication → Users → Add user** crea el tuyo con tu correo y marca **Auto Confirm User**. Luego pon ese correo en `supabase/SUPERADMIN.sql` y ejecútalo.
6. **Función de usuarios.** Con la terminal, dentro de `gestor-nube`:

   ```bash
   npx supabase login
   npx supabase functions deploy gestor-usuarios --no-verify-jwt --use-api --project-ref TU-PROYECTO
   ```

   O desde el panel: **Edge Functions → Deploy a new function → Via Editor**, con el nombre exacto `gestor-usuarios` y el contenido de `supabase/functions/gestor-usuarios/index.ts`. Después, en los ajustes de esa función, desactiva la verificación de JWT. No hay que copiar ninguna llave: Supabase se las entrega.
7. **Avisos de cambio de clase.** Publica la función que los manda al teléfono:

   ```bash
   npx supabase functions deploy gestor-avisos --no-verify-jwt --use-api --project-ref TU-PROYECTO
   ```

   O desde el panel, igual que la anterior, con el nombre exacto `gestor-avisos` y el contenido de `supabase/functions/gestor-avisos/index.ts`. Después entra a **Plataforma → Estado técnico**: ahí se prepara sola y dice si falta algo. El instalador ya dejó programada la revisión del horario cada minuto con `pg_cron` y `pg_net`, incluidos en el plan gratuito.
8. **Límite de entradas.** Todo el establecimiento sale a internet con la misma dirección, y Supabase permite 150 entradas y renovaciones cada 5 minutos por dirección. En **Authentication → Rate Limits** súbelo, por ejemplo a 600.

## 2. Probar en tu computadora

1. Llena `js/config.js` con la dirección del proyecto y la llave **publishable** (Project Settings → API Keys). Nunca la secreta.
2. En la terminal, dentro de `gestor-nube`:

   ```bash
   npm run dev
   ```

   No necesita `npm install`. Se recarga solo al guardar.
3. Abre `http://localhost:5173/?i=plataforma` y entra con tu correo.

## 3. Primera institución

Para INEB INED hay un atajo: ejecuta `datos-privados/CARGAR_INED.sql` (fuera de esta carpeta, no va a GitHub). Crea la institución con sus grados, salones, guías, docentes, cursos y horarios de 2026. Después agrega a su administrador en Plataforma y ejecuta `datos-privados/ACTUALIZAR_DATOS_INED_2026.sql`: deja docentes, salones, cursos, maestros guías y horario como están en el aSc de 2026, y guarda antes una copia de lo que había. Luego sigue en el paso 3. Para cualquier otra institución:

1. En **Plataforma**: *Agregar institución*, con su código, por ejemplo `ined-saac`, y su primer administrador. Anota la clave temporal.
2. Entra en `http://localhost:5173/?i=ined-saac` con ese administrador. Te pide una clave nueva.
3. **Institución:** nombre, firmas, logo y fondo. Los tuyos están en `inebdsaac/public/images` (`logo-oro-512x512.png` y `fondo.jpg`).
4. **Ciclos escolares:** crea el de los datos que vas a traer, por ejemplo 2026.
5. **Importar del sistema anterior:** sube el último respaldo `.sql` del sistema anterior. El que está en la carpeta es del 25 de marzo de 2026 y no trae cursos ni notas: si se siguió usando después, exporta uno final de aquella computadora antes de borrarla. Puedes elegir *Todo* o *Solo grados, docentes activos y cursos*. Se puede repetir sin duplicar.
6. **El horario**, como prefieras: subes el XML de aSc en *Institución → Horarios*; lo armas en *Generador de horarios → Nuevo borrador*, desde cero o con el XML y su `.roz`; o subes el XML y lo sigues con *Modificar en el Generador*. Al publicarlo (con visto bueno, o directo si lo quitas en *Institución → Publicar horarios*) quedan el horario, los cursos con su docente y los maestros guías.
7. **Personal y usuarios → Crear cuentas:** elige roles e imprime los talones con la clave temporal de cada persona. Al entrar, cada quien crea también su PIN del kiosco; los del sistema anterior no se traen porque estuvieron expuestos.
8. **Ciclo nuevo:** crea 2027 copiando salones y cursos de 2026 (los docentes y guías quedan en blanco, salvo que marques copiarlos), arma el horario en el *Generador* partiendo de la última versión de 2026, y usa *Pasar estudiantes al nuevo ciclo*. Al activarlo, 2026 queda cerrado y solo de consulta.
9. **Nuevo ingreso:** abre el registro, pon una palabra de inscripción e imprime el cartel con QR.

### Cuando cambian los docentes o los guías

Cada asignación pertenece a su ciclo: cambiarla en 2027 no toca 2026. Durante el año:

- **Un curso:** en *Cursos*, elige al nuevo docente. El horario en uso cambia en el momento, y si a esa hora ya tiene otra clase, te lo dice.
- **Alguien se va o cubre un permiso:** *Cursos → Reemplazar docente* pasa todos sus cursos con su horario y, si quieres, sus salones guía. Al desmarcar *Trabaja actualmente aquí* en su ficha también te lo ofrece.
- **Horario nuevo:** envíalo a revisión desde el *Generador* o con *Institución → Horarios → Reemplazar*, y publícalo cuando tenga el visto bueno. Antes de aplicarlo muestra qué docentes cambian, qué cursos se crean, cuáles parecen ser uno que ya existe escrito distinto y cuáles ya no están, qué maestros guías se colocan y cuántos periodos lleva cada curso. Un curso con notas nunca se quita.
- **Maestros guías:** en *Salones*, agrega o quita los que haga falta.

El acceso cambia en el momento: quien sale deja de ver esos cursos y quien entra los ve. Las notas ya ingresadas no se tocan y la bitácora guarda quién tenía cada curso.

### Graduandos y recuperación

Un grado puede trabajar menos bloques que los del ciclo. En *Niveles, grados y jornadas*, edita el grado y elige *Bloques que trabaja*: lleva los primeros. Los graduandos suelen trabajar 3. Con esos salen su promedio final, su recuperación, su boleta, lo que falta por ingresar y lo que ve el estudiante. Si ya había notas en un bloque que dejan de llevar, no se borran, solo no cuentan. Los ciclos cerrados quedan como estaban.

La recuperación se activa sola para quien ya tiene la nota de todos sus bloques y un promedio final menor que la nota mínima. En *Ingreso de notas*, los demás salen como “No aplica” o “Faltan notas”, y la base rechaza la nota aunque se intente por otro lado. El promedio que cuenta es el que se ve, con los decimales que use la institución: sin decimales, 59.5 es 60 y ya ganó.

### Visto bueno de cada bloque

Las boletas llevan solo los bloques que ya tienen el visto bueno de **Comisión de evaluación** y de **Dirección**. Es otra autorización, distinta de *Autorizar notas*, que es la que las muestra en línea a los estudiantes y va después.

1. Con el bloque abierto, en *Bloques* pulsan *Dar visto bueno*. También les aparece en su Inicio cuando el bloque ya tiene todas sus notas o venció su fecha. Puede darlo quien tenga el permiso *Visto bueno de cada bloque* en su rol; ser administrador no lo incluye.
2. Con la primera firma se cierra el ingreso de notas, para que ninguna cambie entre una y otra. Con las dos ya se imprimen las boletas de ese bloque.
3. Si firmaron en una hoja, quien abre y cierra los bloques pulsa *Registrar firma en papel* y escribe quién firmó y en qué fecha.

Un bloque cerrado que nadie firmó no lo ofrece: hay que abrirlo. Abrir uno que ya lo tenía lo anula y, si ya se veía en línea, deja de verse. Los bloques que ya estaban autorizados en línea y los ciclos cerrados no lo necesitan. En *Institución → Boletas* eliges si se piden los dos, uno o ninguno.

### Cursos, Generador y Horarios van juntos

*Cursos* decide quién da cada curso, qué salones lo reciben juntos y en cuántas sesiones. El *Generador* decide a qué hora, según el tiempo adecuado de cada docente, salón y curso. *Horarios* muestra el que está en uso: al pasar el ratón sobre una clase, o al tocarla en el teléfono, se marcan su día y sus horas de inicio y fin. Si dejas el ratón un momento, se lee a qué salón, docente y aula especial se refiere.

- **Varios docentes o salones juntos:** en *Cursos*, con el lápiz del curso o en *Asignar curso*. Una clase que reciben varios salones es la misma en todos: si la cambias en uno, cambia en los demás. Si unos periodos los da otro docente o van en otra aula, usa *Agregar otra parte*. Todos los docentes de un curso lo ven entre los suyos y pueden ingresar notas.
- **Lo que cambias en Cursos pasa al horario en uso** (docente, nombre, aula especial o un curso que se elimina), y con él a Inicio y a los avisos. No es otra versión: conserva su número y al pie dice, por ejemplo, “con cambios del 25/12/2026”. Un curso nuevo queda sin hora hasta que lo coloques en el Generador.
- **También llega a los borradores**, al abrirlos o al volver a esa ventana. Entra solo lo que ahí no se había tocado. Si también lo habías cambiado en el borrador, o si sacaría fichas de su lugar, lo pregunta arriba, en *Ver y elegir*.
- **Lo que cambias en un borrador pasa a Cursos cuando lo publicas.** Docente, periodos y sesiones, salones que lo reciben juntos, aula especial, nombre y cursos nuevos: una ventana muestra qué cambia y lo aplicas de una vez. Si ahí le cambiaste el nombre a un curso, sigue siendo el mismo, con sus notas. El tiempo adecuado y las reglas son solo del Generador.
- **Las aulas especiales son una sola lista.** Las que agregas en *Cursos*, al editar un curso o en el botón *Aulas especiales*, aparecen en el Generador, las use o no algún curso. Y las que agregas, cambias de nombre, unes o eliminas en un borrador pasan a la lista al guardarlo, sin esperar a publicar. El nombre nuevo llega a los cursos que la usan, al horario en uso y a los demás borradores; un ciclo cerrado se queda como estaba. Un borrador que empieza desde cero o desde un XML trae cada aula con las horas que le marcaste la última vez.
- **Si algo no coincide,** *Horarios* lo dice arriba. En *Ver* aparece qué es, y en los docentes eliges cuál vale. Ahí también avisa si un docente tiene dos clases a la misma hora o si dos grupos quedaron en la misma aula especial.
- **Personal y Salones:** un docente recién agregado ya se puede elegir. Quien llega a un borrador trae todas sus horas abiertas, y un aviso te lleva a marcar cuáles puede. Un salón nuevo entra con el tiempo adecuado de otro de su grado. Si alguien deja de trabajar, se avisa mientras tenga cursos.

### El XML de aSc y el Generador

Se sube en *Institución → Horarios*, para usarlo como viene, o en *Generador → Nuevo borrador → Archivos de aSc*, para trabajarlo antes. Puede ser un XML con las dos jornadas o uno por jornada: elige los dos a la vez, o sube uno y después el otro.

- **Seguir en el Generador:** *Modificar en el Generador*, en *Institución → Horarios* o en la página de una versión, abre un borrador con cada ficha en su lugar. También con una que está en revisión o que devolvieron: aparecen en la misma lista de *Institución*. Ahí funciona todo el Generador, igual que con un horario hecho desde cero. El que está en uso no cambia hasta que publicas el borrador.
- **Nombres:** si un salón, un docente o un curso no se escribe igual en el sistema, *Relacionar nombres* pregunta a cuál corresponde, con el más parecido ya puesto. El curso toma el nombre que tiene en *Cursos*, así no se crea dos veces.
- **Lo que no encaja aparece arriba del borrador**, con su botón para corregirlo. *Ver y elegir*: lo que no está igual en *Cursos* (docente, periodos, salones juntos, un curso que falta). *Relacionar*: nombres del archivo que no están en el sistema. *Agregarlo*: un salón tuyo que el archivo no trae.
- **Aulas:** cada clase entra con el aula que tiene en aSc. Si pide una y ahí quedó sin ella, la recibe cuando a esa hora está libre; si ya la usa otro grupo, se queda en su salón y te dice cuál es. Con el `.roz` también entra a qué horas se puede usar cada una. Si aquí ya le cambiaste el nombre a un aula, se reconoce por el de antes.
- **Una sola jornada:** si el archivo no trae la otra, pregunta si la conservas o la quitas. También se puede tener un horario por jornada, cada uno con su nombre; *Cursos* junta lo de los dos.

### Generador de horarios

En **Organización → Generador de horarios**. Un *salón* es el grupo de estudiantes de un grado y sección, como Primero Básico A; en aSc se llama *clase*. Un *periodo* es una casilla del horario y una *sesión* son los periodos seguidos de un curso: 2+2+1 son dos sesiones de 2 periodos y una de 1. Cada ficha del tablero es una sesión. Un borrador puede partir de la última versión de otro ciclo, aunque ya esté cerrado, del horario en uso, de un borrador, de los archivos de aSc o de los cursos, desde cero. Guarda todo: horas, recesos, asignaciones, disponibilidad, reglas, fichas bloqueadas y el lugar de cada una. Nadie lo ve hasta que lo publicas. *Guardar copia* deja un avance en la lista de borradores, al que puedes volver; los borradores también van en el respaldo. Si dejas el ratón un momento sobre un botón, dice qué hace; sobre un salón, un docente, una ficha, una hora o una casilla, dice qué es y a qué se refiere.

- **Guardar, Cancelar y Autoguardado:** con el autoguardado apagado, que es como viene, los cambios de todas las pestañas esperan a que toques *Guardar* (o **Ctrl + S**). *Cancelar* los descarta y el horario vuelve a como lo abriste, o a la última vez que guardaste. Con el deslizable encendido, cada cambio se guarda solo; esa preferencia se recuerda en cada equipo. Si sales con cambios pendientes, pregunta si los guardas. Si se va la luz o la sesión se cierra sola, siguen en ese equipo y aparecen al volver a abrir el borrador. Al imprimir una prueba, el pie dice que tiene cambios sin guardar.
- **Partir de otro ciclo:** *Nuevo borrador → Última versión de 2026* trae el horario que se usó, con sus horas, disponibilidad, reglas, fichas bloqueadas y el lugar de cada ficha. El de 2026 no se toca. Si alguien ya no está en el personal activo, pregunta quién toma sus cursos; si un salón no existe en el ciclo nuevo, lo deja pendiente, lo quita o lo pasa a otro. Lo que no se decida ahí queda señalado en el borrador.
- **Horas:** las casillas de cada jornada, con su hora. Se escribe 1:05 pm, y también entiende 1:05, 105 o 13:05. Un mismo horario puede tener las dos jornadas, y en cada una se marca el receso de cada ciclo (básico, diversificado). El de cada docente sale de los salones a los que va ese día; a quien da en los dos ciclos, *Generar* le deja libre al menos uno. Cada jornada tiene su tamaño usual de sesión (por la mañana de 2 a 4 periodos, por la tarde de 1 a 2): así se evita que alguien llegue por la mañana a un solo periodo.
- **Cursos:** en *Asignar curso* eliges el curso, el salón (o varios, juntos o cada uno con su clase), el docente (o varios), cuántas sesiones lleva y de cuántos periodos cada una, la jornada y el aula especial. En la tabla también puedes escribir solo los periodos y propone las sesiones.
- **Aulas especiales:** laboratorios, talleres y otros lugares que solo usa un grupo a la vez. Nunca quedan dos clases ahí a la misma hora: ni al generar, ni al mover fichas, ni con otro horario que ya esté en uso. En *Agregar aula* escribes su nombre, eliges los cursos que la usan y marcas a qué horas se puede usar. Al tocar una cambias lo mismo, o la eliminas: sus cursos quedan en su salón. Si le pones el nombre de otra que ya está, ofrece unirlas en una sola. Cuando un curso empieza a usar un aula y a esa hora ya hay otro grupo, su ficha pasa a la bandeja.
- **Tiempo adecuado:** a qué horas sí, cuáles mejor evitar y cuáles no. Se marca para cada docente en *Docentes*, para cada salón en *Salones*, para cada aula en *Aulas especiales* y para cada curso con el reloj de la tabla de *Cursos*. A un docente también se le pone un máximo de horas al día o seguidas. Al generar se respeta todo.
- **Generar:** primero avisa qué no va a caber y por qué. *Generar* acomoda todo de nuevo; *Mejorar* parte de como está. Las fichas bloqueadas no se mueven.
- **Tablero:** se mueven las fichas a mano. *Semana* muestra a todos en un solo cuadro, como aSc: un renglón por salón (o por docente) y arriba los días con sus horas; también está por día, por salón, por docente y por aula especial, y en todas se elige jornada. Al elegir una ficha se pinta dónde queda libre, dónde se cambia con otra y dónde dejaría a otra sin lugar; si dejas el ratón ahí, dice cuál se mueve o por qué no puede ir. Al pasar el ratón sobre una ficha se lee completa y se marcan las demás de ese docente. **+** y **−** cambian el ancho. **Ctrl + Z** deshace.
  - *Bloquear* y *Liberar*: pulsa el botón, marca fichas, salones, días u horas completas, y *Aceptar*. Si tocas el nombre de un salón, un día o una hora sin pulsar el botón, ofrece lo mismo para todo lo que lleva. Las bloqueadas llevan una franja oscura con un candado; el contador *73 bloqueadas* las resalta y apaga las demás.
  - *Generar* desde ahí mismo vuelve a acomodar todo menos lo bloqueado. Mientras más bloquees, menos opciones le quedan.
  - *Pantalla completa* esconde el menú y las barras. Se sale con **Esc** o con *Salir*.
- **Enviar a revisión:** el horario queda guardado tal como está, con su número de versión. El borrador se puede seguir cambiando.
- **Publicar:** desde ese momento lo ven docentes y estudiantes, y de ahí salen los avisos de cambio de clase. También puede pasar a *Cursos* los docentes, los maestros guías y las sesiones: con eso empieza el horario del siguiente ciclo.

### Versiones del horario y visto bueno

Todo horario que se envía a revisión o se publica queda guardado con un número: 2026-01, 2026-02… Está en *Horarios → Versiones*, con su estado, quién dio el visto bueno y desde cuándo se usa. Un borrador se reconoce por su número de cambio, que sube cada vez que se guarda. Con cada versión se guardan también sus reglas, disponibilidad y fichas bloqueadas: solo las lee quien usa el *Generador*, y sirven para partir de ella en otro ciclo. A las que se publicaron antes de esta actualización se les completan con el borrador de su ciclo que más se les parece.

Para publicar hace falta el visto bueno de **Comisión de evaluación** y de **Dirección**. En *Institución → Publicar horarios* eliges si se piden los dos, uno o ninguno; sin ninguno se publica directo, y también queda numerado.

1. *Generador → Enviar a revisión* (o sube el XML en *Institución → Horarios*). Lo enviado ya no cambia: lo que se aprueba es lo que se publica.
2. A quien le toca le aparece en su Inicio. Lo revisa en pantalla y pulsa *Dar visto bueno*, o *Devolver* con lo que hay que corregir. Puede hacerlo quien tenga el permiso *Visto bueno del horario* en su rol; ser administrador no lo incluye. Una devuelta se arregla con *Corregir en el Generador*, que abre una copia, y se envía de nuevo.
3. Si prefieren revisarlo en papel, imprime la versión: sale con el sello “En revisión, sin publicar” y una hoja al inicio para observaciones y firmas. Después *Registrar firma en papel* anota quién firmó, la fecha y quién lo registró.
4. Con los vistos buenos completos, *Publicar*. También se puede volver a una versión de antes.

La base lo comprueba en cada paso; no depende de lo que muestre la página.

### Imprimir horarios

*Imprimir* está en *Horarios*, en cada versión y en el *Generador*, donde empieza con lo que se ve en el tablero. En la ventana eliges:

- **Qué imprimir:** salones, docentes o aulas especiales (solo las que tienen clases); una o las dos jornadas; uno o varios niveles, y todos los que cumplan con eso o uno solo. La frase de abajo dice cuántas hojas salen. Si eliges solo una parte, cada hoja dice cuántos periodos más tiene esa persona o ese salón.
- **Hoja:** carta (21.59 × 27.94 cm) u oficio (21.59 × 33.02 cm). Si imprimes en oficio, elige ese mismo papel en la ventana de la impresora. Las demás impresiones (listas, cuadros, asistencia, reportes, carnés) también permiten elegir la hoja, arriba en la vista previa.
- **Posición:** horizontal, vertical o dos por hoja. El horario llena la hoja: todos los periodos miden lo mismo y cada cuadro lleva la letra más grande que le cabe.

Cada hoja lleva el establecimiento, el maestro guía, la jornada, el ciclo escolar y los periodos a la semana. Al pie va siempre la versión, el visto bueno y la fecha y hora de impresión. Se puede pedir con espacio para firmas y sin fondos de color. Un borrador se imprime igual desde el *Generador*, con el sello “Borrador, sin publicar”.

El trabajo pesado lo hace la computadora de quien lo usa, no la base. Lo puede usar quien tenga el permiso *Generador de horarios* en su rol.

### Notas por actividad

Es opcional: la nota de cada bloque se puede seguir ingresando a mano, como siempre.

1. **Comisión de evaluación** entra a *Notas → Actividades por bloque*, agrega las actividades de cada bloque (nombre, descripción, puntos y fecha) y las autoriza. Tienen que sumar 100. Hay una estructura general y, si hace falta, otras para ciertas jornadas, niveles, carreras, grados, salones o cursos; si a un curso le tocan varias, usa la más específica. Las carreras salen del nombre de los grados (*Cuarto Electrónica* y *Quinto Electrónica* son la carrera Electrónica). Se pueden copiar de otro bloque o del ciclo anterior.
2. **Cada docente** ingresa sus notas en *Notas → Notas por actividad*, aunque el bloque todavía no se abra. Puede cambiar el nombre, la descripción y la fecha en su curso, no los puntos. Se imprime con su clave de actividades.
3. **Con el bloque abierto**, *Enviar al bloque* pasa los totales a las notas del bloque, redondeados como lo pide el establecimiento. Antes muestra a quién le falta alguna actividad (cuenta como 0) y qué notas del bloque cambian.
4. **Al cerrar el bloque** ya no se cambia nada. Si se reabre, se puede corregir y volver a enviar.

Si la comisión modifica una estructura autorizada, los docentes esperan hasta que la autorice otra vez; sus notas se conservan. Los permisos son *Notas por actividad* y *Definir y autorizar las actividades de cada bloque*, en *Roles y permisos*.

### Ciclos cerrados

Al cerrar un ciclo se guarda una foto de lo que después puede cambiar: nombres de docentes, estudiantes, grados, jornadas y faltas, y el nombre, logo, firmas, nota mínima y decimales del establecimiento. Sus boletas, cuadros, horarios y reportes salen siempre de esa foto. Quien aparece en un ciclo cerrado no se puede eliminar; se desactiva. Los datos de contacto de la ficha de una persona son siempre los actuales. Si reabres un ciclo anterior y lo vuelves a cerrar, conserva la foto que tenía.

### Importar estudiantes

En *Estudiantes → Importar* se sube el PDF **Listado de alumnos inscritos** del SIRE, o la plantilla de Excel. El PDF puede traer varios salones; se lee en el mismo equipo y no se envía a ningún lado: a la base solo van los datos de los estudiantes.

- El sistema propone el salón de cada sección y muestra nuevos, cambios, errores y quiénes están en el sistema pero no en el PDF. No guarda nada hasta presionar *Importar*.
- La llave es el código personal. Trae nombre, sexo, fecha de nacimiento y CUI (va en DPI). El listado no trae teléfonos, dirección ni encargados.
- El PDF no dice de qué año es: antes de subirlo elige arriba el ciclo escolar que corresponde.
- Si los estudiantes leídos no suman lo que dice el resumen de la sección, esa sección no se importa. El lector está en `js/sire.js` y usa `lib/pdf.min.js` (PDF.js, de Mozilla).

### Imprimir listas y boletas

- **Asistencia del personal, asistencia de estudiantes y cuadro de notas:** la tabla va de orilla a orilla, en carta y en oficio. Los renglones y la letra se acomodan a cuántas personas hay; si no caben en una hoja, se reparten por igual en hojas completas, cada una con su encabezado y su pie. Con más de ocho cursos, sus nombres van parados.
- **Firmas:** los nombres y cargos de dirección y de supervisión se escriben en *Institución → Firmas en reportes*; el maestro guía y el coordinador salen de *Salones*, según el ciclo. La asistencia del personal lleva supervisión y dirección; la de estudiantes, el cuadro de notas y las boletas, maestro guía y dirección; el reporte de incidencias, también al coordinador. Si falta un nombre, queda la línea con el cargo.
- **Reporte mensual del personal:** las casillas y su leyenda llevan los colores exactos del sistema anterior, en pantalla, en papel y en Excel. Están al inicio de `js/paginas/personal.js`.
- **Boletas:** media carta, o dos por hoja carta. Las notas aprobadas van en azul oscuro y las reprobadas en rojo. Se imprimen por salón, por nivel o de todos los salones a la vez; cada salón empieza en su hoja. Cuando en lo que elegiste ya hay notas de recuperación, y ese bloque ya tiene su visto bueno, *Imprimir todas* pregunta si salen todos o solo quienes la hicieron.

## 4. Publicar en GitHub Pages

Sube **el contenido de esta carpeta** a un repositorio y actívalo en **Settings → Pages**. El enlace del personal y los estudiantes es `https://TU-USUARIO.github.io/TU-REPO/?i=ined-saac`.

El `.gitignore` deja fuera respaldos, Excel y horarios si usas git. Si subes los archivos a mano desde la página de GitHub, no se aplica: revisa que no vaya ninguno.

## 5. Mantenimiento

- **Respaldo semanal:** en **Respaldo → Descargar**. El plan gratuito no guarda copias. El archivo tiene datos personales: fuera de GitHub.
- **Pausa por inactividad:** el plan gratuito pausa el proyecto tras una semana sin uso, algo probable en vacaciones. Se reactiva desde el panel de Supabase, sin perder datos.
- **Elegir cámara:** con más de dos cámaras sale una lista junto al botón de voltear, y se recuerda la elegida en ese equipo. Vale para toda pantalla que lee códigos QR (`G.lector` en `js/paginas/asistencia.js`).
- **Probar en el celular:** `npm run movil` (o `npm run movil CODIGO` para abrir directo tu institución) muestra un QR que se escanea con el teléfono, conectado al mismo wifi. Usa https con un certificado de prueba, porque sin https el teléfono no permite la cámara; por eso avisa la primera vez. Al cerrarlo se corta el acceso. No hay que quitar nada antes de subir a GitHub: la carpeta `herramientas` no participa en el sitio publicado.
- **Listas largas:** se abren como siempre y, si escribes, se filtran; no importan los acentos ni el orden de las palabras.
- **Orden:** grados, niveles y jornadas se ordenan con las flechas en **Niveles, grados y jornadas**, y ese orden vale para todas las pantallas. Los estudiantes van por clave; quien no tiene clave sale después, en orden alfabético.
- **Sesiones:** cambiar una clave, que pide la actual, cierra las sesiones de esa cuenta en los demás equipos; ahí se pide la contraseña en una ventana y la persona sigue donde estaba. **Salir** solo cierra el equipo donde se pulsa. Sin marcar *Mantener la sesión en este equipo*, se cierra tras 45 minutos sin uso.
- **Kiosco:** la cuenta con solo el rol *Kiosco* abre directo el registro de ingreso. Para cerrar su sesión pide su contraseña, y tras cinco intentos malos hace esperar un minuto. Al entrar en esa tableta marca *Mantener la sesión en este equipo*: si alguien cierra el navegador, al abrirlo vuelve el kiosco. Al marcar, la ficha de esa persona cambia al color de su estado, el mismo del reporte mensual, se queda dos minutos y se quita sola; la barra de abajo muestra cuánto le falta.
- **Instalar como app:** en la entrada y en el menú sale *Instalar como app* (en iPhone explica los pasos). Cada institución queda con su nombre, logo y color; si cambias el logo, la app instalada lo toma sola con los días. Necesita https válido: funciona en GitHub Pages y en `localhost`, pero no con `npm run movil`, porque su certificado es de prueba. Lo hacen `js/instalar.js` y `sw.js`, que no guarda páginas ni datos.
- **Aspecto del fondo:** Institución → Apariencia tiene deslizables para la transparencia, el difuminado y la intensidad de la foto, y para la transparencia de los paneles.
- **Clase en curso:** en Inicio se resalta sola según el horario cargado y la hora de la institución.
- **Avisos de cambio de clase:** minutos antes de cada cambio, el teléfono del docente dice solo lo que sigue: el salón, la hora y el aula; receso, descanso entre jornadas o periodo libre, y hasta qué hora; o que es su última clase. Al terminar avisa de nuevo a qué salón va. Salen del horario cargado; al reemplazarlo cambian solos.
  - Cada docente los activa en Inicio (tarjeta *Tus clases de hoy*) o en el menú de su nombre, y ahí mismo ve los de hoy y manda uno de prueba. En iPhone hay que instalar primero la app.
  - En **Institución** se elige con cuántos minutos y se anotan los *Días sin clases*. Tampoco se avisa fuera de las fechas del ciclo, ni a quien ese día está ausente o con permiso.
  - Para probar sin esperar la hora: el administrador tiene el botón **Probar** en Inicio, junto a *Ver*. A cada docente que los activó le llega su próximo aviso, marcado como prueba. Después dice si el navegador la mostró: si dice que sí y no se ve, el equipo la oculta (en Windows: Configuración → Sistema → Notificaciones → Google Chrome).
  - Qué roles pueden usarlos: **Roles y permisos → Organización → Avisos de cambio de clase en el teléfono**.
  - Necesitan https válido: funcionan en GitHub Pages y en `localhost`, no con `npm run movil`.
- **Tecnología:** las instituciones no ven con qué está hecho el sistema, ni en las pantallas ni en los errores. Eso solo sale en **Plataforma → Estado técnico** (superadministrador). El detalle de un error queda en la consola del navegador (F12). Al agregar un texto nuevo, revisa que no lo mencione.
- **Buscador del menú:** sale cuando el usuario tiene más de 15 opciones. **Ctrl + K** para escribir, **Enter** para abrir la marcada. Las palabras con las que se encuentra cada pantalla están en `PALABRAS`, en `js/app.js`.
- **Faltas:** `supabase/FALTAS_MINEDUC.sql` carga 29 tipos con su gravedad, su artículo y una explicación (cambia el código de la institución al inicio). Los docentes la leen con la **i** de *Incidencias* y al elegir la falta. Los textos se editan en **Tipos de falta**. El sistema avisa cuando un estudiante acumula tres leves o dos graves sin sanción.
- **Incidencias a varios estudiantes:** en *Registrar incidencia* se agregan buscándolos o escaneando sus códigos QR. Se guarda una incidencia por cada uno, así que cada quien conserva su historial, su reporte y su sanción.
- **Chat:** es un globo verde que acompaña todas las pantallas del personal: clic para abrirlo, arrastrar para moverlo, y un número rojo con los mensajes sin leer. Viene apagado.

## Módulos

Cada institución usa solo las partes que necesita. Hay dos lugares, y tienen que estar marcados los dos:

- **Plataforma → Editar → Módulos disponibles:** tú decides qué puede usar esa institución.
- **Institución → Módulos:** de lo disponible, su administrador elige qué usan.

| Módulo | Qué incluye |
|---|---|
| Consulta en línea para estudiantes | La entrada de los estudiantes, sus cuentas y autorizar las notas que ven |
| Asistencia de estudiantes | Pasar asistencia, con QR, reporte y permisos de estudiantes |
| Disciplina | Incidencias, sanciones, tipos de falta y estudiantes que necesitan atención |
| Adecuaciones curriculares | La lista de adecuaciones y su señal en las notas |
| Estrellas y recompensas | Dar estrellas, canjear y el catálogo |
| Horarios | Horarios, versiones, clases de hoy y avisos de cambio de clase |
| Generador de horarios | Armar o modificar el horario en el sistema. Necesita *Horarios* |
| Asistencia y permisos del personal | Asistencia del personal, solicitar y revisar permisos |
| Kiosco de ingreso del personal | Marcar el ingreso con PIN. Necesita *Asistencia y permisos del personal* |
| Chat del personal | Viene apagado |
| Importar del sistema anterior | Solo se elige en Plataforma |

Con un módulo apagado, sus pantallas, tarjetas y estadísticas no salen para nadie, tampoco para el administrador, y la base de datos no da esos permisos ni esos datos. No se borra nada: al encenderlo vuelve como estaba, y mientras tanto el respaldo lo sigue incluyendo. Estudiantes, notas, personal, salones, cursos, ciclos, avisos, estadísticas, roles y respaldo están siempre.

Para agregar otro: su clave en `modulos_de` y en la columna `modulo` de sus permisos (`supabase/02_seguridad.sql`), en `MODULOS` (`js/paginas/administracion.js`) y como `modulo: 'clave'` en sus pantallas.

## Quién puede qué

| Rol | En resumen |
|---|---|
| Superadministrador | Agrega y suspende instituciones y administradores. No ve notas ni datos de estudiantes |
| Administrador | Todo dentro de su institución, incluido autorizar nuevo ingreso |
| Dirección | Consulta general, **autoriza notas**, revisa permisos, publica avisos |
| Comisión de evaluación | Verifica y **autoriza notas**, abre y cierra bloques, da su visto bueno para las boletas y las imprime |
| Secretaría | Inscripción, datos, carnés, accesos, salones, cursos y horarios |
| Docente | Sus cursos, sus salones, su horario y sus permisos |
| Maestro guía | *Automático* para quien es guía de un salón: datos familiares, incidencias y claves de ese salón. Ver notas y boletas se activa en el rol |
| Coordinador | *Automático* para quien coordina un salón: notas, boletas, asistencia e incidencias de sus salones |
| Comisión de disciplina, Asistencia QR, Kiosco | Lo propio de cada uno |
| Estudiante | Sus notas autorizadas, su horario y su tarjeta QR. Lo demás lo activa el administrador |

Los roles se cambian, duplican o crean en **Roles y permisos → Pestañas y permisos**. Una persona puede tener varios y se suman.

- **Lo que no está marcado no se ve**, ni en el menú ni escribiendo la dirección. Al lado aparece cómo queda el menú, igual que en la ventana *Cuenta* de cada persona.
- **Lo que depende del salón se elige en una lista:** *No*, *Solo donde es guía o coordinador* o *Todos los salones*. Por ejemplo, para que los guías vean las notas de su salón: rol *Maestro guía* → *Verificar notas*.
- **Panel de inicio:** es la primera sección de cada rol. Ahí se elige qué tarjetas ve al entrar y de qué salones: estudiantes que necesitan atención, notas pendientes, ausencias, permisos, cumpleaños y cifras. Una tarjeta no abre ninguna pestaña. Los avisos, los permisos propios y los pendientes que le toca resolver salen siempre.
- **Maestro guía y Coordinador son automáticos:** siguen lo que diga *Salones* en los ciclos abiertos. Al cambiar de guía no hay que tocar cuentas.

## Seguridad

- **Al entrar** se envían el usuario con el código de la institución y la contraseña, cifrados por HTTPS y nunca en la dirección de la página. La contraseña no se guarda en el navegador. Supabase la compara con una huella cifrada y devuelve un pase temporal; con él se hace todo lo demás.
- **La base decide.** Cada petición lleva el pase, y la base saca de ahí quién es, de qué institución y qué permisos tiene. Los números de registro que viajan solo dicen cuál se pide: cambiarlos a mano no abre nada que esa cuenta no pudiera ver.
- **El pase** vence solo. Al cerrar la sesión, cambiar la clave o bloquear la cuenta deja de servir en ese momento, aunque alguien lo hubiera copiado.
- **La llave de `js/config.js`** es pública a propósito: sin una cuenta solo permite ver el nombre y logo de la institución y enviar una solicitud de nuevo ingreso. La secreta nunca sale de Supabase.
- **Lo que depende de ti:** los ajustes del paso 1.4, que **Plataforma → Estado técnico** revisa; verificación en dos pasos en tus cuentas de Supabase, GitHub y correo; no subir a GitHub respaldos ni archivos con datos; y en computadoras compartidas no marcar *Mantener la sesión en este equipo*.

## Si algo falla

| Mensaje | Qué revisar |
|---|---|
| La base de datos es de una versión anterior | Ejecuta `supabase/ACTUALIZAR_01.sql` |
| Falta exponer el esquema "gestor" | Paso 1.3 |
| Falta publicar la función "gestor-usuarios" | Paso 1.6. Si quedó con otro nombre en su URL, ponlo en `funcion` de `js/config.js` |
| Falta publicar la función "gestor-avisos" | Paso 1.7 |
| Desactiva la verificación de JWT | Pasos 1.6 y 1.7 |
| Los avisos de cambio de clase no llegan | **Plataforma → Estado técnico** dice qué parte falta. En el teléfono, *Avisos de cambio de clase → Enviar prueba* |
| Esta cuenta no pertenece al sistema | Paso 1.5: falta ejecutar `SUPERADMIN.sql` |
| Demasiados intentos | Paso 1.8 |
| El superadministrador olvidó su clave | En **SQL Editor**: `update auth.users set encrypted_password = extensions.crypt('UnaClaveNueva1', extensions.gen_salt('bf')) where email = 'tu-correo';`. Entra con ella y cámbiala en **Mi clave** |
