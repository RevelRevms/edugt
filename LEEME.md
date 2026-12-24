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
├── js/instalar.js, sw.js   instalar cada institución como app y recibir avisos
├── js/avisos.js            activar los avisos de cambio de clase
├── js/paginas/             una por módulo
├── styles/  images/  lib/
├── supabase/
│   ├── INSTALAR_TODO.sql   los cinco archivos 01 a 05 juntos
│   ├── SUPERADMIN.sql      te hace superadministrador
│   ├── FALTAS_MINEDUC.sql  29 tipos de falta según la normativa del Mineduc, para la institución que indiques
│   ├── ACTUALIZAR_01.sql   solo si instalaste antes del 24/12/2026 (Plataforma te avisa si falta)
│   └── functions/          gestor-usuarios (cuentas y claves) y gestor-avisos (avisos al teléfono)
├── herramientas/           servidor local: dev.mjs (npm run dev) y red.mjs (npm run movil)
└── docs/DIAGNOSTICO.md     qué se encontró en el sistema anterior
```

## 1. Supabase

1. **Proyecto.** Crea uno en <https://supabase.com>. El plan gratuito permite 2 activos. Si ya los usas, este sistema puede compartir proyecto porque guarda todo en su propio esquema `gestor`, pero es mejor darle uno propio: aquí hay datos de menores.
2. **Base de datos.** En **SQL Editor** pega todo `supabase/INSTALAR_TODO.sql` y presiona **Run**. Si algo falla no queda nada a medias.
3. **Publicar el esquema.** En **Integrations → Data API → Settings → Exposed schemas** agrega `gestor` y guarda. No ejecutes los `GRANT ALL` que sugiere la documentación de Supabase: el instalador ya dio los permisos justos.
4. **Cerrar el registro de Supabase.** En **Authentication → Sign In / Providers** desactiva **Allow new users to sign up**. Las cuentas solo las crea el sistema.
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
8. **Límite de entradas. Todo el establecimiento sale a internet con la misma dirección, y Supabase permite 150 entradas y renovaciones cada 5 minutos por dirección. En **Authentication → Rate Limits** súbelo, por ejemplo a 600.

## 2. Probar en tu computadora

1. Llena `js/config.js` con la dirección del proyecto y la llave **publishable** (Project Settings → API Keys). Nunca la secreta.
2. En la terminal, dentro de `gestor-nube`:

   ```bash
   npm run dev
   ```

   No necesita `npm install`. Se recarga solo al guardar.
3. Abre `http://localhost:5173/?i=plataforma` y entra con tu correo.

## 3. Primera institución

Para INEB INED hay un atajo: ejecuta `datos-privados/CARGAR_INED.sql` (fuera de esta carpeta, no va a GitHub). Crea la institución con sus grados, salones, guías, docentes, cursos y horarios de 2026. Después solo agrega a su administrador en Plataforma y sigue en el paso 3. Para cualquier otra institución:

1. En **Plataforma**: *Agregar institución*, con su código, por ejemplo `ined-saac`, y su primer administrador. Anota la clave temporal.
2. Entra en `http://localhost:5173/?i=ined-saac` con ese administrador. Te pide una clave nueva.
3. **Institución:** nombre, firmas, logo y fondo. Los tuyos están en `inebdsaac/public/images` (`logo-oro-512x512.png` y `fondo.jpg`).
4. **Ciclos escolares:** crea el de los datos que vas a traer, por ejemplo 2026.
5. **Importar del sistema anterior:** sube el último respaldo `.sql` del sistema anterior. El que está en la carpeta es del 25 de marzo de 2026 y no trae cursos ni notas: si se siguió usando después, exporta uno final de aquella computadora antes de borrarla. Puedes elegir *Todo* o *Solo grados, docentes activos y cursos*. Se puede repetir sin duplicar.
6. **Institución → Horarios:** sube cada XML de aSc Timetables, revisa a quién corresponde cada nombre y crea los cursos con su docente.
7. **Personal y usuarios → Crear cuentas:** elige roles e imprime los talones con la clave temporal de cada persona. Al entrar, cada quien crea también su PIN del kiosco; los del sistema anterior no se traen porque estuvieron expuestos.
8. **Ciclo nuevo:** crea 2027 copiando salones y cursos de 2026 (los docentes y guías quedan en blanco, salvo que marques copiarlos), sube el horario nuevo para asignar docentes, y usa *Pasar estudiantes al nuevo ciclo*. Al activarlo, 2026 queda cerrado y solo de consulta.
9. **Nuevo ingreso:** abre el registro, pon una palabra de inscripción e imprime el cartel con QR.

### Cuando cambian los docentes o los guías

Cada asignación pertenece a su ciclo: cambiarla en 2027 no toca 2026. Durante el año:

- **Un curso:** en *Cursos*, elige al nuevo docente.
- **Alguien se va o cubre un permiso:** *Cursos → Reemplazar docente* pasa todos sus cursos, y si quieres también sus salones guía y su horario.
- **Horario nuevo:** *Institución → Horarios → Reemplazar*. Muestra qué cursos cambian de docente antes de aplicarlo.
- **Maestros guías:** en *Salones*, agrega o quita los que haga falta.

El acceso cambia en el momento: quien sale deja de ver esos cursos y quien entra los ve. Las notas ya ingresadas no se tocan y la bitácora guarda quién tenía cada curso.

## 4. Publicar en GitHub Pages

Sube **el contenido de esta carpeta** a un repositorio y actívalo en **Settings → Pages**. El enlace del personal y los estudiantes es `https://TU-USUARIO.github.io/TU-REPO/?i=ined-saac`.

El `.gitignore` deja fuera respaldos, Excel y horarios si usas git. Si subes los archivos a mano desde la página de GitHub, no se aplica: revisa que no vaya ninguno.

## 5. Mantenimiento

- **Respaldo semanal:** en **Respaldo → Descargar**. El plan gratuito no guarda copias. El archivo tiene datos personales: fuera de GitHub.
- **Pausa por inactividad:** el plan gratuito pausa el proyecto tras una semana sin uso, algo probable en vacaciones. Se reactiva desde el panel de Supabase, sin perder datos.
- **Probar en el celular:** `npm run movil` (o `npm run movil CODIGO` para abrir directo tu institución) muestra un QR que se escanea con el teléfono, conectado al mismo wifi. Usa https con un certificado de prueba, porque sin https el teléfono no permite la cámara; por eso avisa la primera vez. Al cerrarlo se corta el acceso. No hay que quitar nada antes de subir a GitHub: la carpeta `herramientas` no participa en el sitio publicado.
- **Orden:** grados, niveles y jornadas se ordenan con las flechas en **Niveles, grados y jornadas**, y ese orden vale para todas las pantallas. Los estudiantes van por clave; quien no tiene clave sale después, en orden alfabético.
- **Sesiones:** cambiar una clave cierra las sesiones de esa cuenta en los demás equipos; ahí se pide la contraseña en una ventana y la persona sigue donde estaba. **Salir** solo cierra el equipo donde se pulsa. Sin marcar *Mantener la sesión en este equipo*, se cierra tras 45 minutos sin uso.
- **Instalar como app:** en la entrada y en el menú sale *Instalar como app* (en iPhone explica los pasos). Cada institución queda con su nombre, logo y color; si cambias el logo, la app instalada lo toma sola con los días. Necesita https válido: funciona en GitHub Pages y en `localhost`, pero no con `npm run movil`, porque su certificado es de prueba. Lo hacen `js/instalar.js` y `sw.js`, que no guarda páginas ni datos.
- **Aspecto del fondo:** Institución → Apariencia tiene deslizables para la transparencia, el difuminado y la intensidad de la foto, y para la transparencia de los paneles.
- **Clase en curso:** en Inicio se resalta sola según el horario cargado y la hora de la institución.
- **Avisos de cambio de clase:** minutos antes de cada cambio, el teléfono del docente dice solo lo que sigue: el salón, la hora y el aula; descanso o periodo libre y hasta qué hora; o que es su última clase. Al terminar un descanso o periodo libre avisa de nuevo a qué salón va. Salen del horario cargado; al reemplazarlo cambian solos.
  - Cada docente los activa en Inicio (tarjeta *Tus clases de hoy*) o en el menú de su nombre, y ahí mismo ve los de hoy y manda uno de prueba. En iPhone hay que instalar primero la app.
  - En **Institución** se elige con cuántos minutos y se anotan los *Días sin clases*. Tampoco se avisa fuera de las fechas del ciclo, ni a quien ese día está ausente o con permiso.
  - Para probar sin esperar la hora: el administrador tiene el botón **Probar** en Inicio, junto a *Ver*. A cada docente que los activó le llega su próximo aviso, marcado como prueba. Después dice si el navegador la mostró: si dice que sí y no se ve, el equipo la oculta (en Windows: Configuración → Sistema → Notificaciones → Google Chrome).
  - Qué roles pueden usarlos: **Roles y permisos → Organización → Avisos de cambio de clase en el teléfono**.
  - Necesitan https válido: funcionan en GitHub Pages y en `localhost`, no con `npm run movil`.
- **Tecnología:** las instituciones no ven con qué está hecho el sistema, ni en las pantallas ni en los errores. Eso solo sale en **Plataforma → Estado técnico** (superadministrador). El detalle de un error queda en la consola del navegador (F12). Al agregar un texto nuevo, revisa que no lo mencione.
- **Importar del sistema anterior:** solo aparece en las instituciones donde lo marques, en **Plataforma → Editar**.
- **Buscador del menú:** sale cuando el usuario tiene más de 15 opciones. **Ctrl + K** para escribir, **Enter** para abrir la marcada. Las palabras con las que se encuentra cada pantalla están en `PALABRAS`, en `js/app.js`.
- **Faltas:** `supabase/FALTAS_MINEDUC.sql` carga 29 tipos con su gravedad, su artículo y una explicación (cambia el código de la institución al inicio). Los docentes la leen con la **i** de *Incidencias* y al elegir la falta. Los textos se editan en **Tipos de falta**. El sistema avisa cuando un estudiante acumula tres leves o dos graves sin sanción.
- **Incidencias a varios estudiantes:** en *Registrar incidencia* se agregan buscándolos o escaneando sus códigos QR. Se guarda una incidencia por cada uno, así que cada quien conserva su historial, su reporte y su sanción.
- **Chat:** viene apagado. Se enciende en **Institución → Módulos**. Es un globo verde que acompaña todas las pantallas del personal: clic para abrirlo, arrastrar para moverlo, y un número rojo con los mensajes sin leer. Tú puedes quitárselo a una institución desde Plataforma.

## Quién puede qué

| Rol | En resumen |
|---|---|
| Superadministrador | Agrega y suspende instituciones y administradores. No ve notas ni datos de estudiantes |
| Administrador | Todo dentro de su institución, incluido autorizar nuevo ingreso |
| Dirección | Consulta general, **autoriza notas**, revisa permisos, publica avisos |
| Comisión de evaluación | Verifica y **autoriza notas**, abre y cierra bloques, boletas |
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
