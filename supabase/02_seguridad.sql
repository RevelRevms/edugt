
-- ============================================================================
-- 6. CATÁLOGO DE PERMISOS
--    Un cheque principal por pantalla y, debajo, cheques para acciones delicadas.
-- ============================================================================
insert into gestor.permisos_catalogo (orden, clave, grupo, etiqueta, ayuda, padre, modulo, base) values
 (10,'estudiantes.ver','Estudiantes','Estudiantes','Ver la lista de estudiantes por salón',null,null,true),
 (11,'guia.datos','Estudiantes','Ver datos personales y familiares','DPI, padres, teléfonos y fecha de nacimiento','estudiantes.ver',null,true),
 (12,'estudiantes.datos','Estudiantes','Datos personales de todos los salones',null,'guia.datos',null,true),
 (13,'estudiantes.editar','Estudiantes','Agregar, editar e importar',null,'estudiantes.ver',null,true),
 (14,'estudiantes.eliminar','Estudiantes','Eliminar definitivamente',null,'estudiantes.ver',null,true),
 (15,'estudiantes.accesos','Estudiantes','Dar acceso a la consulta en línea','Crea y restablece las claves de los estudiantes','estudiantes.ver','portal',true),
 (16,'estudiantes.solicitudes','Estudiantes','Autorizar registros de nuevo ingreso','Abre el registro, revisa cada solicitud y crea la cuenta al aprobarla','estudiantes.ver',null,true),
 (17,'guia.claves','Estudiantes','Ordenar las claves de sus salones','Donde es guía o coordinador','estudiantes.ver',null,true),
 (20,'carnets.ver','Estudiantes','Carnés y códigos QR',null,null,null,true),
 (30,'notas.ingresar','Notas','Ingreso de notas',null,null,null,true),
 (31,'notas.todas','Notas','Ingresar notas en cualquier curso',null,'notas.ingresar',null,true),
 (32,'guia.verificar','Notas','Verificar notas',null,null,null,true),
 (33,'notas.verificar','Notas','Verificar notas de todos los salones',null,'guia.verificar',null,true),
 (34,'guia.boletas','Notas','Boletas',null,null,null,true),
 (35,'notas.boletas','Notas','Boletas de todos los salones',null,'guia.boletas',null,true),
 (36,'notas.bloques','Notas','Abrir y cerrar bloques',null,null,null,true),
 (37,'notas.publicar','Notas','Autorizar notas para los estudiantes','Desde ese momento las ven en línea. Es de dirección y de la comisión de evaluación',null,'portal',true),
 (40,'asistencia.tomar','Asistencia','Pasar asistencia',null,null,null,true),
 (41,'asistencia.todas','Asistencia','Pasar asistencia en cualquier salón',null,'asistencia.tomar',null,true),
 (42,'asistencia.qr','Asistencia','Escanear asistencia con QR',null,null,null,true),
 (43,'asistencia.reporte','Asistencia','Reporte de asistencia',null,null,null,true),
 (44,'asistencia.reportes','Asistencia','Reporte de asistencia de todos los salones',null,'asistencia.reporte',null,true),
 (45,'permisos_estudiante.ver','Asistencia','Permisos de estudiantes','La lista completa. En Inicio cada docente siempre ve los de hoy de sus salones',null,null,true),
 (46,'permisos_estudiante.registrar','Asistencia','Autorizar permisos',null,'permisos_estudiante.ver',null,true),
 (47,'permisos_estudiante.eliminar','Asistencia','Eliminar permisos',null,'permisos_estudiante.ver',null,true),
 (50,'incidencias.registrar','Disciplina','Registrar incidencias','Quien registra siempre ve las suyas',null,null,true),
 (51,'guia.incidencias','Disciplina','Ver incidencias de otros','Con la sanción que tuvieron',null,null,true),
 (52,'incidencias.ver','Disciplina','Ver incidencias de todos los salones',null,'guia.incidencias',null,true),
 (53,'incidencias.editar','Disciplina','Editar o eliminar incidencias de otros',null,'incidencias.ver',null,true),
 (54,'faltas.editar','Disciplina','Tipos de falta',null,null,null,true),
 (55,'sanciones.ver','Disciplina','Sanciones',null,null,null,true),
 (56,'sanciones.registrar','Disciplina','Registrar sanciones',null,'sanciones.ver',null,true),
 (57,'sanciones.eliminar','Disciplina','Eliminar sanciones',null,'sanciones.ver',null,true),
 (58,'adecuaciones.ver','Disciplina','Adecuaciones curriculares','Todas. Es información sensible. Al ingresar notas, cada docente ve las de sus estudiantes',null,'adecuaciones',true),
 (59,'adecuaciones.editar','Disciplina','Registrar y editar adecuaciones',null,'adecuaciones.ver','adecuaciones',true),
 (60,'meritos.registrar','Méritos','Dar estrellas',null,null,'meritos',true),
 (61,'meritos.canjear','Méritos','Canjear recompensas',null,'meritos.registrar','meritos',true),
 (62,'meritos.administrar','Méritos','Administrar méritos, recompensas y reinicio de bloque',null,'meritos.registrar','meritos',true),
 (70,'asistencia_docente.ver','Personal','Asistencia del personal',null,null,null,true),
 (71,'asistencia_docente.editar','Personal','Corregir asistencia del personal',null,'asistencia_docente.ver',null,true),
 (72,'permisos_docente.propios','Personal','Solicitar permisos personales',null,null,null,true),
 (73,'permisos_docente.gestionar','Personal','Revisar permisos del personal',null,null,null,true),
 (74,'ingreso.kiosco','Personal','Kiosco de ingreso','Para la computadora de la entrada. No da acceso a nada más',null,'kiosco',false),
 (75,'personal.ver','Personal','Personal y usuarios',null,null,null,true),
 (76,'personal.editar','Personal','Agregar y editar personal',null,'personal.ver',null,true),
 (77,'personal.accesos','Personal','Crear cuentas, roles y claves del personal',null,'personal.ver',null,true),
 (80,'salones.editar','Organización','Salones y maestros guías',null,null,null,true),
 (81,'cursos.editar','Organización','Cursos',null,null,null,true),
 (82,'horarios.ver','Organización','Horarios',null,null,'horarios',true),
 (83,'horarios.editar','Organización','Cargar horarios',null,'horarios.ver','horarios',true),
 (84,'horarios.avisos','Organización','Avisos de cambio de clase en el teléfono','Unos minutos antes de terminar cada clase le dice a qué salón sigue. Cada quien lo activa en su teléfono',null,'horarios',false),
 (85,'estructura.editar','Organización','Niveles, grados y jornadas',null,null,null,true),
 (86,'ciclos.gestionar','Organización','Ciclos escolares y promoción',null,null,null,true),
 (90,'comunicados.publicar','Administración','Publicar avisos',null,null,null,true),
 (91,'estadisticas.ver','Administración','Estadísticas',null,null,null,true),
 (92,'institucion.editar','Administración','Datos y módulos de la institución',null,null,null,true),
 (93,'roles.editar','Administración','Roles y permisos',null,null,null,true),
 (94,'respaldo.usar','Administración','Respaldar, recuperar e importar',null,null,null,true),
 (95,'bitacora.ver','Administración','Bitácora de cambios',null,null,null,true),
 (99,'chat.usar','Administración','Chat del personal',null,null,'chat',true),
 -- Panel de inicio: qué tarjetas ve cada rol. No abren pestañas ni cuentan como acceso (base = false)
 (101,'inicio.clases','Panel de inicio','Sus clases de hoy',null,null,'horarios',false),
 (102,'inicio.notas','Panel de inicio','Notas que le faltan por ingresar',null,null,null,false),
 (103,'inicio.notas_docentes','Panel de inicio','Notas pendientes por docente',null,null,null,false),
 (104,'inicio.notas_docentes_todos','Panel de inicio','Notas pendientes por docente, de todos los salones',null,'inicio.notas_docentes',null,false),
 (105,'inicio.atencion','Panel de inicio','Estudiantes que necesitan atención','Por sus faltas sin sanción, según la normativa del Mineduc. No muestra las observaciones',null,null,false),
 (106,'inicio.atencion_todos','Panel de inicio','Estudiantes que necesitan atención, de todos los salones',null,'inicio.atencion',null,false),
 (107,'inicio.inasistencias','Panel de inicio','Estudiantes con tres o más ausencias','En los últimos 30 días',null,null,false),
 (108,'inicio.inasistencias_todos','Panel de inicio','Estudiantes con tres o más ausencias, de todos los salones',null,'inicio.inasistencias',null,false),
 (109,'inicio.permisos','Panel de inicio','Permisos de estudiantes de hoy',null,null,null,false),
 (110,'inicio.permisos_todos','Panel de inicio','Permisos de estudiantes de hoy, de todos los salones',null,'inicio.permisos',null,false),
 (111,'inicio.asistencia','Panel de inicio','Asistencia de hoy','Totales por jornada',null,null,false),
 (112,'inicio.personal','Panel de inicio','Personal que registró ingreso hoy','Con las ausencias y permisos del día',null,null,false),
 (113,'inicio.cifras','Panel de inicio','Cifras del ciclo','Cuántos estudiantes, salones, cursos y personal hay',null,null,false),
 (114,'inicio.cumple','Panel de inicio','Cumpleaños',null,null,null,false),
 (115,'inicio.cumple_todos','Panel de inicio','Cumpleaños de todos los salones',null,'inicio.cumple',null,false);

-- ============================================================================
-- 7. QUIÉN ES Y QUÉ PUEDE (la base decide, nunca el navegador)
-- ============================================================================
create function gestor.es_superadmin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from gestor.perfiles where id = auth.uid() and tipo = 'superadmin' and activo) $$;

-- Institución de quien consulta. Nula si la cuenta está inactiva, la institución suspendida
-- o todavía no cambia su clave temporal: en esos casos no se ve ni se toca nada.
create function gestor.mi_institucion() returns bigint language sql stable security definer set search_path = '' as $$
  select p.institucion_id from gestor.perfiles p join gestor.instituciones i on i.id = p.institucion_id
  where p.id = auth.uid() and p.activo and i.activa and not p.debe_cambiar_clave $$;

create function gestor.mi_personal() returns bigint language sql stable security definer set search_path = '' as $$
  select personal_id from gestor.perfiles where id = auth.uid() and activo and tipo = 'personal' and not debe_cambiar_clave $$;

-- Roles de una cuenta: los que se le dieron y los automáticos, que siguen a los salones de cada ciclo sin tocar la cuenta.
-- Los automáticos solo complementan: una cuenta que nada más abre el kiosco sigue abriendo nada más el kiosco.
create function gestor.roles_de(p_perfil uuid) returns setof bigint language sql stable security definer set search_path = '' as $$
  select rol_id from gestor.usuario_roles where perfil_id = p_perfil
  union
  select r.id from gestor.perfiles p join gestor.roles r on r.institucion_id = p.institucion_id and r.automatico is not null
  where p.id = p_perfil and p.tipo = 'personal'
    and exists (select 1 from gestor.usuario_roles ur join gestor.rol_permisos rp on rp.rol_id = ur.rol_id join gestor.permisos_catalogo c on c.clave = rp.permiso and c.base where ur.perfil_id = p.id)
    and exists (select 1 from gestor.secciones s join gestor.ciclos c on c.id = s.ciclo_id and c.estado <> 'cerrado' where s.institucion_id = p.institucion_id
      and case r.automatico when 'coordinador' then s.coordinador_id = p.personal_id else exists (select 1 from gestor.seccion_guias g where g.seccion_id = s.id and g.personal_id = p.personal_id) end) $$;

-- Permisos vigentes de una cuenta (une todos sus roles y descarta módulos apagados).
create function gestor.permisos_de(p_perfil uuid) returns setof text language sql stable security definer set search_path = '' as $$
  select distinct c.clave
  from gestor.perfiles p
  join gestor.instituciones i on i.id = p.institucion_id and i.activa
  join gestor.roles r on r.id in (select gestor.roles_de(p.id))
  join gestor.permisos_catalogo c on r.es_admin or exists (select 1 from gestor.rol_permisos rp where rp.rol_id = r.id and rp.permiso = c.clave)
  where p.id = p_perfil and p.activo and p.tipo = 'personal' and not p.debe_cambiar_clave
    and (c.modulo is null or (coalesce((i.modulos ->> c.modulo)::boolean, true) and coalesce((i.modulos_disponibles ->> c.modulo)::boolean, true))) $$;

create function gestor.tiene(p_permiso text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from gestor.permisos_de(auth.uid()) x where x = p_permiso) $$;

create function gestor.tiene_alguno(variadic p_permisos text[]) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from gestor.permisos_de(auth.uid()) x where x = any (p_permisos)) $$;

-- Personal que trabaja con salones y listas (el kiosco y los estudiantes no).
create function gestor.es_base() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from gestor.permisos_de(auth.uid()) x join gestor.permisos_catalogo c on c.clave = x where c.base) $$;

create function gestor.es_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from gestor.usuario_roles ur join gestor.roles r on r.id = ur.rol_id and r.es_admin
    where ur.perfil_id = auth.uid() and ur.institucion_id = gestor.mi_institucion()) $$;

create function gestor.mis_secciones_guia() returns setof bigint language sql stable security definer set search_path = '' as $$
  select g.seccion_id from gestor.seccion_guias g where g.personal_id = gestor.mi_personal()
  union select s.id from gestor.secciones s where s.coordinador_id = gestor.mi_personal() $$;
create function gestor.mis_cursos() returns setof bigint language sql stable security definer set search_path = '' as $$
  select id from gestor.cursos where docente_id = gestor.mi_personal() $$;
create function gestor.mis_secciones() returns setof bigint language sql stable security definer set search_path = '' as $$
  select gestor.mis_secciones_guia() union select seccion_id from gestor.cursos where docente_id = gestor.mi_personal() $$;
create function gestor.matriculas_de(p_guia boolean) returns setof bigint language sql stable security definer set search_path = '' as $$
  select m.id from gestor.matriculas m
  where m.seccion_id in (select gestor.mis_secciones_guia()) or (not p_guia and m.seccion_id in (select gestor.mis_secciones())) $$;

create function gestor.exigir(p_permiso text) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not gestor.tiene(p_permiso) then
    raise exception 'No tienes permiso para esta acción.' using errcode = '42501';
  end if;
end $$;

create function gestor.hoy() returns date language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce((select zona from gestor.instituciones where id = gestor.mi_institucion()), 'America/Guatemala'))::date $$;
create function gestor.ahora() returns time language sql stable security definer set search_path = '' as $$
  select date_trunc('second', now() at time zone coalesce((select zona from gestor.instituciones where id = gestor.mi_institucion()), 'America/Guatemala'))::time $$;

create function gestor.normalizar_usuario(p text) returns text language sql immutable set search_path = '' as $$
  select regexp_replace(translate(lower(trim(coalesce(p, ''))), 'áéíóúüñàèìòù', 'aeiouunaeiou'), '[^a-z0-9._-]', '', 'g') $$;
create function gestor.sin_tildes(p text) returns text language sql immutable set search_path = '' as $$
  select regexp_replace(translate(lower(trim(coalesce(p, ''))), 'áéíóúüñ', 'aeiouun'), '\s+', ' ', 'g') $$;

-- Las funciones del sistema activan este modo solo dentro de su transacción.
create function gestor.modo_sistema() returns boolean language sql stable set search_path = '' as $$
  select coalesce(current_setting('gestor.modo', true), '') = 'sistema' $$;
create function gestor.activar_modo_sistema(p boolean) returns void language sql volatile set search_path = '' as $$
  select set_config('gestor.modo', case when p then 'sistema' else '' end, true) $$;

-- ============================================================================
-- 8. INTEGRIDAD AUTOMÁTICA
-- ============================================================================
-- La institución siempre es la de quien escribe, aunque el navegador mande otra.
create function gestor.tg_institucion() returns trigger language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if gestor.modo_sistema() then return new; end if;
  if tg_op = 'UPDATE' then new.institucion_id := old.institucion_id; return new; end if;
  v := gestor.mi_institucion();
  if v is not null then new.institucion_id := v; end if;
  return new;
end $$;

-- Firma de quien registra. No se puede falsificar ni cambiar después.
create function gestor.tg_autor() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if gestor.modo_sistema() then return new; end if;
  if tg_op = 'INSERT' then
    new.creado_por := auth.uid();
    new.autor := coalesce((select nombre from gestor.perfiles where id = auth.uid()), new.autor);
  else
    new.creado_por := old.creado_por; new.autor := old.autor;
  end if;
  return new;
end $$;

-- Un ciclo cerrado es solo de consulta.
create function gestor.tg_ciclo_abierto() returns trigger language plpgsql security definer set search_path = '' as $$
declare f jsonb; c bigint; e text;
begin
  if gestor.modo_sistema() then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op = 'DELETE' then f := to_jsonb(old); else f := to_jsonb(new); end if;
  c := case tg_argv[0]
    when 'ciclo' then (f ->> 'ciclo_id')::bigint
    when 'seccion' then (select ciclo_id from gestor.secciones where id = (f ->> 'seccion_id')::bigint)
    when 'matricula' then (select ciclo_id from gestor.matriculas where id = (f ->> 'matricula_id')::bigint) end;
  select estado into e from gestor.ciclos where id = c;
  if e = 'cerrado' then
    raise exception 'Este ciclo escolar está cerrado: solo se puede consultar.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create function gestor.nombre_registro(p_tabla text, f jsonb) returns text language plpgsql stable security definer set search_path = '' as $$
declare al text; pe text; sal text; r text;                         -- a quién o a qué se refiere un movimiento, con nombres y no con números
begin
  if f ->> 'seccion_id' is not null then
    select g.nombre || ' ' || s.letra into sal from gestor.secciones s join gestor.grados g on g.id = s.grado_id where s.id = (f ->> 'seccion_id')::bigint;
  end if;
  if f ->> 'personal_id' is not null then select nombre into pe from gestor.personal where id = (f ->> 'personal_id')::bigint; end if;
  if f ->> 'matricula_id' is not null then
    select e.nombre || ' (' || g.nombre || ' ' || s.letra || ')' into al from gestor.matriculas m join gestor.estudiantes e on e.id = m.estudiante_id
      join gestor.secciones s on s.id = m.seccion_id join gestor.grados g on g.id = s.grado_id where m.id = (f ->> 'matricula_id')::bigint;
  elsif p_tabla in ('matriculas', 'estudiante_datos') then
    select nombre || coalesce(' (' || sal || ')', '') into al from gestor.estudiantes where id = (f ->> 'estudiante_id')::bigint;
  end if;
  r := case p_tabla
    when 'cursos' then (f ->> 'nombre') || coalesce(' (' || sal || ')', '')
    when 'secciones' then (select nombre from gestor.grados where id = (f ->> 'grado_id')::bigint) || ' ' || (f ->> 'letra')
    when 'seccion_guias' then pe || coalesce(' (' || sal || ')', '')
    when 'usuario_roles' then (select nombre from gestor.perfiles where id = (f ->> 'perfil_id')::uuid) || coalesce(': ' || (select nombre from gestor.roles where id = (f ->> 'rol_id')::bigint), '')
    when 'notas' then al || coalesce(', ' || (select nombre from gestor.cursos where id = (f ->> 'curso_id')::bigint), '') || coalesce(', ' || (select nombre from gestor.periodos where id = (f ->> 'periodo_id')::bigint), '')
    when 'asistencias' then al || ', ' || to_char((f ->> 'fecha')::date, 'DD/MM/YYYY')
    when 'asistencias_personal' then pe || ', ' || to_char((f ->> 'fecha')::date, 'DD/MM/YYYY')
    when 'permisos_personal' then pe
    when 'personal_datos' then pe
    when 'faltas' then f ->> 'descripcion' end;
  return coalesce(r, al, f ->> 'nombre', f ->> 'id', f ->> 'estudiante_id', f ->> 'personal_id');
end $$;

create function gestor.tg_bitacora() returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb; d jsonb; f jsonb; quien text;
begin
  if gestor.modo_sistema() then return null; end if;
  if tg_op <> 'INSERT' then a := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then d := to_jsonb(new); end if;
  f := coalesce(d, a);
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, a -> k), jsonb_object_agg(k, d -> k) into a, d
      from jsonb_object_keys(f) k where a -> k is distinct from d -> k and k not in ('modificado','ultimo_acceso','ultimo_respaldo','orden');
    if a is null then return null; end if;
  end if;
  if tg_argv[0] = 'privado' then                                   -- anota qué campo cambió, no el dato
    a := (select jsonb_object_agg(k, '•••') from jsonb_object_keys(a) k where a ->> k is not null);
    d := (select jsonb_object_agg(k, '•••') from jsonb_object_keys(d) k where d ->> k is not null);
  end if;
  select nombre into quien from gestor.perfiles where id = auth.uid();
  insert into gestor.bitacora (institucion_id, perfil_id, usuario, accion, tabla, registro, antes, despues)
  values (case when tg_table_name = 'instituciones' then (f ->> 'id')::bigint else (f ->> 'institucion_id')::bigint end, auth.uid(), coalesce(quien, 'Sistema'),
          case tg_op when 'INSERT' then 'Creó' when 'UPDATE' then 'Cambió' else 'Eliminó' end, tg_table_name,
          gestor.nombre_registro(tg_table_name, f), a, d);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['niveles','jornadas','grados','personal','personal_datos','estudiantes','estudiante_datos','ciclos','secciones','seccion_guias',
    'matriculas','cursos','periodos','notas','asistencias','permisos_personal','asistencias_personal','permisos_estudiantes','faltas','sanciones','incidencias',
    'adecuaciones','tipos_merito','recompensas','meritos','canjes','horarios','comunicados','chat_mensajes','roles','usuario_roles'] loop
    execute format('create trigger a_institucion before insert or update on gestor.%I for each row execute function gestor.tg_institucion()', t);
  end loop;
  foreach t in array array['notas','asistencias','permisos_personal','asistencias_personal','permisos_estudiantes','sanciones','incidencias','adecuaciones','meritos','canjes','comunicados','chat_mensajes'] loop
    execute format('create trigger b_autor before insert or update on gestor.%I for each row execute function gestor.tg_autor()', t);
  end loop;
  foreach t in array array['secciones','matriculas','periodos','horarios'] loop
    execute format('create trigger c_ciclo before insert or update or delete on gestor.%I for each row execute function gestor.tg_ciclo_abierto(''ciclo'')', t);
  end loop;
  foreach t in array array['cursos','seccion_guias'] loop
    execute format('create trigger c_ciclo before insert or update or delete on gestor.%I for each row execute function gestor.tg_ciclo_abierto(''seccion'')', t);
  end loop;
  foreach t in array array['notas','asistencias','permisos_estudiantes','sanciones','incidencias','adecuaciones','meritos','canjes'] loop
    execute format('create trigger c_ciclo before insert or update or delete on gestor.%I for each row execute function gestor.tg_ciclo_abierto(''matricula'')', t);
  end loop;
  foreach t in array array['instituciones','ciclos','secciones','seccion_guias','cursos','periodos','personal','estudiantes','matriculas','permisos_personal','permisos_estudiantes',
    'sanciones','incidencias','adecuaciones','canjes','roles','usuario_roles','perfiles','faltas','grados'] loop
    execute format('create trigger z_bitacora after insert or update or delete on gestor.%I for each row execute function gestor.tg_bitacora(''normal'')', t);
  end loop;
  foreach t in array array['estudiante_datos','personal_datos','solicitudes'] loop
    execute format('create trigger z_bitacora after update or delete on gestor.%I for each row execute function gestor.tg_bitacora(''privado'')', t);
  end loop;
  foreach t in array array['notas','asistencias','asistencias_personal','meritos'] loop       -- de estas, solo correcciones y borrados
    execute format('create trigger z_bitacora after update or delete on gestor.%I for each row execute function gestor.tg_bitacora(''normal'')', t);
  end loop;
end $$;

-- El administrador edita los datos de su institución, pero no su código, estado ni módulos contratados.
create function gestor.tg_proteger_institucion() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or gestor.es_superadmin() or gestor.modo_sistema() then return new; end if;
  new.id := old.id; new.codigo := old.codigo; new.activa := old.activa; new.modulos_disponibles := old.modulos_disponibles;
  new.creado := old.creado; new.ultimo_respaldo := old.ultimo_respaldo;
  return new;
end $$;
create trigger a_proteger before update on gestor.instituciones for each row execute function gestor.tg_proteger_institucion();

-- Siempre queda al menos un administrador con acceso.
create function gestor.tg_ultimo_admin() returns trigger language plpgsql security definer set search_path = '' as $$
declare v bigint := old.institucion_id;
begin
  if v is null or not exists (select 1 from gestor.instituciones where id = v) then return null; end if;
  if exists (select 1 from gestor.usuario_roles ur join gestor.roles r on r.id = ur.rol_id and r.es_admin where ur.institucion_id = v)
     or tg_table_name = 'usuario_roles' then
    if not exists (select 1 from gestor.perfiles p join gestor.usuario_roles ur on ur.perfil_id = p.id join gestor.roles r on r.id = ur.rol_id and r.es_admin
                   where p.institucion_id = v and p.activo) then
      raise exception 'Debe quedar al menos un administrador activo en la institución.' using errcode = 'P0001';
    end if;
  end if;
  return null;
end $$;
create constraint trigger y_ultimo_admin after delete on gestor.usuario_roles deferrable initially deferred for each row execute function gestor.tg_ultimo_admin();
create constraint trigger y_ultimo_admin after update of activo on gestor.perfiles deferrable initially deferred for each row execute function gestor.tg_ultimo_admin();

create function gestor.tg_modificado() returns trigger language plpgsql set search_path = '' as $$ begin new.modificado := now(); return new; end $$;
-- Autorizar notas: solo quien tiene ese permiso. Al autorizar se cierra el ingreso; al reabrir, se ocultan hasta autorizarlas otra vez.
create function gestor.tg_autorizar_notas() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or gestor.modo_sistema() then return new; end if;
  if tg_op = 'INSERT' then
    new.publicado := false; new.autorizado_por := null; new.autorizado_el := null; return new;
  end if;
  new.autorizado_por := old.autorizado_por; new.autorizado_el := old.autorizado_el;
  if not gestor.tiene('notas.bloques') and (to_jsonb(new) - 'publicado') is distinct from (to_jsonb(old) - 'publicado') then
    raise exception 'Solo puedes autorizar o retirar las notas de este bloque.' using errcode = '42501';
  end if;
  if new.publicado is distinct from old.publicado and not gestor.tiene('notas.publicar') then
    raise exception 'Solo dirección o la comisión de evaluación pueden autorizar las notas.' using errcode = '42501';
  end if;
  if new.publicado and not old.publicado then
    new.abierto := false; new.autorizado_el := now(); new.autorizado_por := (select nombre from gestor.perfiles where id = auth.uid());
  elsif new.abierto and not old.abierto and old.publicado then
    new.publicado := false;
  end if;
  if not new.publicado then new.autorizado_por := null; new.autorizado_el := null; end if;
  return new;
end $$;
create trigger d_autorizar before insert or update on gestor.periodos for each row execute function gestor.tg_autorizar_notas();

create trigger d_modificado before update on gestor.notas for each row execute function gestor.tg_modificado();

-- Los permisos aprobados del personal se reflejan solos en su asistencia (como antes), y se quitan si se anulan.
create function gestor.tg_permiso_personal() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then return old; end if;                     -- las asistencias ligadas se van en cascada
  if tg_op = 'UPDATE' and old.estado = 'aprobado' and new.estado <> 'aprobado' then
    delete from gestor.asistencias_personal where permiso_id = new.id;
  end if;
  if new.estado = 'aprobado' and (tg_op = 'INSERT' or old.estado <> 'aprobado') then
    insert into gestor.asistencias_personal (institucion_id, personal_id, fecha, estado, origen, permiso_id)
    select new.institucion_id, new.personal_id, d::date, new.tipo, 'permiso', new.id
      from generate_series(new.desde, new.hasta, interval '1 day') d
      where new.desde = new.hasta or extract(isodow from d) < 6     -- en rangos, solo lunes a viernes
    on conflict (personal_id, fecha) do update set estado = excluded.estado, origen = 'permiso', permiso_id = excluded.permiso_id;
  end if;
  return new;
end $$;
create trigger e_reflejar after insert or update on gestor.permisos_personal for each row execute function gestor.tg_permiso_personal();

-- ============================================================================
-- 9. VISTAS (respetan las reglas de quien consulta)
-- ============================================================================
create view gestor.v_secciones with (security_invoker = true) as
  select s.id, s.institucion_id, s.ciclo_id, s.grado_id, s.letra, s.jornada_id, s.coordinador_id, s.aula,
    g.nombre as grado, g.nombre || ' ' || s.letra as salon, g.orden as grado_orden, g.siguiente_id, n.id as nivel_id, n.nombre as nivel, n.orden as nivel_orden,
    j.nombre as jornada, c.nombre as coordinador,
    coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre) order by p.nombre)
      from gestor.seccion_guias sg join gestor.personal p on p.id = sg.personal_id where sg.seccion_id = s.id), '[]') as guias,
    (select count(*) from gestor.matriculas m where m.seccion_id = s.id and m.estado = 'activo') as alumnos,
    (select count(*) from gestor.cursos k where k.seccion_id = s.id) as cursos
  from gestor.secciones s join gestor.grados g on g.id = s.grado_id join gestor.niveles n on n.id = g.nivel_id
  left join gestor.jornadas j on j.id = s.jornada_id left join gestor.personal c on c.id = s.coordinador_id;

create view gestor.v_alumnos with (security_invoker = true) as
  select m.id as matricula_id, m.institucion_id, m.ciclo_id, m.estudiante_id, m.seccion_id, m.clave, m.estado, m.resultado, m.observaciones,
    e.codigo, e.nombre, e.sexo, e.estado as estado_estudiante, g.nombre || ' ' || s.letra as salon, g.id as grado_id, g.nombre as grado, s.letra, s.jornada_id,
    n.id as nivel_id, n.nombre as nivel, n.orden * 10000 + g.orden * 100 + ascii(s.letra) as salon_orden
  from gestor.matriculas m join gestor.estudiantes e on e.id = m.estudiante_id join gestor.secciones s on s.id = m.seccion_id
  join gestor.grados g on g.id = s.grado_id join gestor.niveles n on n.id = g.nivel_id;

create view gestor.v_cursos with (security_invoker = true) as
  select c.*, p.nombre as docente, s.ciclo_id, g.nombre || ' ' || s.letra as salon, n.orden * 10000 + g.orden * 100 + ascii(s.letra) as salon_orden
  from gestor.cursos c join gestor.secciones s on s.id = c.seccion_id join gestor.grados g on g.id = s.grado_id join gestor.niveles n on n.id = g.nivel_id
  left join gestor.personal p on p.id = c.docente_id;

create view gestor.v_incidencias with (security_invoker = true) as
  select i.id, i.institucion_id, i.matricula_id, i.fecha, i.falta_id, f.descripcion as falta, f.gravedad, i.observaciones, i.sancion_id, i.autor, i.creado_por, i.creado,
    a.nombre, a.codigo, a.clave, a.salon, a.seccion_id, a.ciclo_id, a.salon_orden
  from gestor.incidencias i join gestor.faltas f on f.id = i.falta_id join gestor.v_alumnos a on a.matricula_id = i.matricula_id;

create view gestor.v_sanciones with (security_invoker = true) as
  select x.*, a.nombre, a.codigo, a.salon, a.seccion_id, a.ciclo_id,
    (select count(*) from gestor.incidencias i where i.sancion_id = x.id) as incidencias
  from gestor.sanciones x join gestor.v_alumnos a on a.matricula_id = x.matricula_id;

create view gestor.v_permisos_estudiantes with (security_invoker = true) as
  select x.*, a.nombre, a.codigo, a.salon, a.seccion_id, a.ciclo_id from gestor.permisos_estudiantes x join gestor.v_alumnos a on a.matricula_id = x.matricula_id;
create view gestor.v_adecuaciones with (security_invoker = true) as
  select x.*, a.nombre, a.codigo, a.salon, a.seccion_id, a.ciclo_id from gestor.adecuaciones x join gestor.v_alumnos a on a.matricula_id = x.matricula_id;
create view gestor.v_meritos with (security_invoker = true) as
  select x.*, t.nombre as merito, t.emoji, a.nombre, a.codigo, a.salon, a.seccion_id, a.ciclo_id
  from gestor.meritos x join gestor.tipos_merito t on t.id = x.tipo_id join gestor.v_alumnos a on a.matricula_id = x.matricula_id;
create view gestor.v_canjes with (security_invoker = true) as
  select x.*, a.nombre, a.codigo, a.salon, a.seccion_id, a.ciclo_id from gestor.canjes x join gestor.v_alumnos a on a.matricula_id = x.matricula_id;
create view gestor.v_permisos_personal with (security_invoker = true) as
  select x.*, p.nombre from gestor.permisos_personal x join gestor.personal p on p.id = x.personal_id;
create view gestor.v_personal with (security_invoker = true) as
  select p.*, n.nombre as nivel, f.id as perfil_id, f.usuario, f.activo as cuenta_activa, f.debe_cambiar_clave, f.ultimo_acceso,
    coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'nombre', r.nombre, 'color', r.color) order by r.nombre)
      from gestor.usuario_roles ur join gestor.roles r on r.id = ur.rol_id where ur.perfil_id = f.id), '[]') as roles
  from gestor.personal p left join gestor.niveles n on n.id = p.nivel_id left join gestor.perfiles f on f.personal_id = p.id;

-- ============================================================================
-- 10. REGLAS DE ACCESO POR FILA (RLS)
-- ============================================================================
do $$
declare
  inst constant text := 'institucion_id = (select gestor.mi_institucion())';
  r record; t text;
begin
  for t in select tablename from pg_tables where schemaname = 'gestor' loop
    execute format('alter table gestor.%I enable row level security', t);
  end loop;
  -- tabla | leer | agregar | modificar | eliminar     ({x} = tiene ese permiso;  no = nadie desde la web)
  for r in select * from (values
    ('niveles',      'BASE', '{estructura.editar}', '{estructura.editar}', '{estructura.editar}'),
    ('jornadas',     'BASE or (select gestor.tiene(''ingreso.kiosco''))', '{estructura.editar}', '{estructura.editar}', '{estructura.editar}'),
    ('grados',       'BASE', '{estructura.editar}', '{estructura.editar}', '{estructura.editar}'),
    ('ciclos',       'BASE', 'no', '{ciclos.gestionar}', 'no'),
    ('secciones',    'BASE', 'no', 'no', '{salones.editar}'),
    ('seccion_guias','BASE', 'no', 'no', 'no'),
    ('personal',     'BASE', '{personal.editar}', '{personal.editar}', '{personal.editar}'),
    ('personal_datos','{personal.editar} or personal_id = (select gestor.mi_personal())', '{personal.editar}', '{personal.editar}', 'no'),
    ('estudiantes',  'BASE', 'no', 'no', '{estudiantes.eliminar}'),
    ('estudiante_datos','{estudiantes.datos} or ({guia.datos} and estudiante_id in (select m.estudiante_id from gestor.matriculas m where m.id in (select gestor.matriculas_de(true))))', 'no', 'no', 'no'),
    ('registro_config','{estudiantes.solicitudes}', 'no', 'no', 'no'),
    ('solicitudes',  '{estudiantes.solicitudes}', 'no', 'no', 'no'),
    ('matriculas',   'BASE', 'no', '{estudiantes.editar}', '{estudiantes.eliminar}'),
    ('cursos',       'BASE', '{cursos.editar}', '{cursos.editar}', '{cursos.editar}'),
    ('periodos',     'BASE', '{notas.bloques}', '{notas.bloques} or {notas.publicar}', '{notas.bloques}'),
    ('notas',        '(select gestor.tiene_alguno(''notas.todas'',''notas.verificar'',''notas.boletas'')) or curso_id in (select gestor.mis_cursos()) or ((select gestor.tiene_alguno(''guia.verificar'',''guia.boletas'')) and matricula_id in (select gestor.matriculas_de(true)))', 'no', 'no', 'no'),
    ('asistencias',  '(select gestor.tiene_alguno(''asistencia.todas'',''asistencia.reportes'',''asistencia.qr'')) or ({asistencia.tomar} and matricula_id in (select gestor.matriculas_de(false)))', 'no', 'no', 'no'),
    ('asistencias_personal','{asistencia_docente.ver} or personal_id = (select gestor.mi_personal())', 'no', 'no', 'no'),
    ('permisos_personal','{permisos_docente.gestionar} or personal_id = (select gestor.mi_personal())', 'no', 'no', '{permisos_docente.gestionar} or (personal_id = (select gestor.mi_personal()) and estado = ''pendiente'')'),
    ('permisos_estudiantes','{permisos_estudiante.ver} or ((select gestor.es_base()) and matricula_id in (select gestor.matriculas_de(false)))', '{permisos_estudiante.registrar}', '{permisos_estudiante.registrar} and (creado_por = (select auth.uid()) or {permisos_estudiante.eliminar})', '{permisos_estudiante.eliminar}'),
    ('faltas',       'BASE', '{faltas.editar}', '{faltas.editar}', '{faltas.editar}'),
    ('incidencias',  '{incidencias.ver} or {sanciones.registrar} or creado_por = (select auth.uid()) or ({guia.incidencias} and matricula_id in (select gestor.matriculas_de(true)))', '{incidencias.registrar} and sancion_id is null', '{incidencias.editar} or (creado_por = (select auth.uid()) and sancion_id is null)', '{incidencias.editar} or (creado_por = (select auth.uid()) and sancion_id is null and creado > now() - interval ''1 day'')'),
    ('sanciones',    '{sanciones.ver} or ({guia.incidencias} and matricula_id in (select gestor.matriculas_de(true)))', 'no', 'no', '{sanciones.eliminar}'),
    ('adecuaciones', '{adecuaciones.ver} or matricula_id in (select gestor.matriculas_de(false))', '{adecuaciones.editar}', '{adecuaciones.editar}', '{adecuaciones.editar}'),
    ('tipos_merito', 'BASE', '{meritos.administrar}', '{meritos.administrar}', '{meritos.administrar}'),
    ('recompensas',  'BASE', '{meritos.administrar}', '{meritos.administrar}', '{meritos.administrar}'),
    ('meritos',      '{meritos.registrar}', 'no', 'no', '{meritos.administrar} or ({meritos.registrar} and creado_por = (select auth.uid()) and creado > now() - interval ''1 day'')'),
    ('canjes',       '{meritos.registrar}', 'no', 'no', '{meritos.administrar}'),
    ('horarios',     'BASE', '{horarios.editar}', '{horarios.editar}', '{horarios.editar}'),
    ('comunicados',  '{comunicados.publicar} or (BASE and para in (''todos'',''personal'',''seccion'') and desde <= (select gestor.hoy()) and (hasta is null or hasta >= (select gestor.hoy())))', '{comunicados.publicar}', '{comunicados.publicar}', '{comunicados.publicar}'),
    ('chat_mensajes','{chat.usar}', '{chat.usar}', 'no', '{chat.usar} and (creado_por = (select auth.uid()) or (select gestor.es_admin()))'),
    ('bitacora',     '{bitacora.ver}', 'no', 'no', 'no'),
    ('roles',        '(select gestor.tiene_alguno(''roles.editar'',''personal.ver''))', 'no', 'no', 'no'),
    ('usuario_roles','(select gestor.tiene_alguno(''roles.editar'',''personal.ver'')) or perfil_id = (select auth.uid())', 'no', 'no', 'no'),
    ('perfiles',     '(tipo = ''personal'' and {personal.ver}) or (tipo = ''estudiante'' and {estudiantes.accesos})', 'no', 'no', 'no')
  ) x(tabla, leer, agregar, modificar, eliminar) loop
    for t in select unnest(array['leer','agregar','modificar','eliminar']) loop
      declare
        regla text := case t when 'leer' then r.leer when 'agregar' then r.agregar when 'modificar' then r.modificar else r.eliminar end;
      begin
        continue when regla = 'no';
        regla := replace(regexp_replace(regla, '\{([a-z_.]+)\}', '(select gestor.tiene(''\1''))', 'g'), 'BASE', '(select gestor.es_base())');
        regla := inst || ' and (' || regla || ')';
        execute format('create policy %I on gestor.%I for %s to authenticated %s', t, r.tabla,
          case t when 'leer' then 'select' when 'agregar' then 'insert' when 'modificar' then 'update' else 'delete' end,
          case t when 'agregar' then 'with check (' || regla || ')' when 'modificar' then 'using (' || regla || ') with check (' || regla || ')' else 'using (' || regla || ')' end);
      end;
    end loop;
  end loop;
end $$;
create policy leer on gestor.instituciones for select to authenticated using (id = (select gestor.mi_institucion()) and ((select gestor.es_base()) or (select gestor.tiene('ingreso.kiosco'))));
create policy modificar on gestor.instituciones for update to authenticated using (id = (select gestor.mi_institucion()) and (select gestor.tiene('institucion.editar'))) with check (id = (select gestor.mi_institucion()));
create policy leer on gestor.permisos_catalogo for select to authenticated using ((select gestor.tiene('roles.editar')));
create policy leer on gestor.rol_permisos for select to authenticated using ((select gestor.tiene_alguno('roles.editar','personal.accesos')) and rol_id in (select id from gestor.roles));
-- comunicados_leidos, personal_pin, solicitudes_clave, mapa_anterior, dispositivos, avisos_clase y avisos_config no tienen reglas: solo se usan desde funciones.
