
-- ============================================================================
-- 15. ASISTENCIA
-- ============================================================================
create function gestor.guardar_asistencia(p_seccion bigint, p_jornada bigint, p_fecha date, p_lista jsonb) returns integer language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); x jsonb; mat bigint; e text; n int := 0; k int;
begin
  if not (gestor.tiene('asistencia.todas') or (gestor.tiene('asistencia.tomar') and p_seccion in (select gestor.mis_secciones()))) then raise exception 'No puedes pasar asistencia en este salón.' using errcode = '42501'; end if;
  if p_fecha > gestor.hoy() then raise exception 'No se puede pasar asistencia de una fecha futura.'; end if;
  if p_fecha < gestor.hoy() - 7 and not gestor.tiene('asistencia.todas') then raise exception 'Solo puedes corregir los últimos 7 días.'; end if;
  if not exists (select 1 from gestor.jornadas where id = p_jornada and institucion_id = v) then raise exception 'Elige la jornada.'; end if;
  for x in select * from jsonb_array_elements(p_lista) loop
    mat := (x ->> 'matricula_id')::bigint; e := x ->> 'estado';
    if not exists (select 1 from gestor.matriculas where id = mat and seccion_id = p_seccion and institucion_id = v) then raise exception 'Hay un estudiante que no pertenece a este salón.'; end if;
    if e is null then
      delete from gestor.asistencias where matricula_id = mat and jornada_id = p_jornada and fecha = p_fecha;
    else
      insert into gestor.asistencias (institucion_id, matricula_id, jornada_id, fecha, estado, hora) values (v, mat, p_jornada, p_fecha, e, case when p_fecha = gestor.hoy() then gestor.ahora() end)
      on conflict (matricula_id, jornada_id, fecha) do update set estado = excluded.estado where gestor.asistencias.estado <> excluded.estado;
    end if;
    get diagnostics k = row_count; n := n + k;
  end loop;
  return n;
end $$;

-- Escaneo QR. La fecha y hora las pone el servidor; solo una lectura guardada sin internet trae la suya (máximo 3 días).
create function gestor.marcar_qr(p_codigo text, p_jornada bigint, p_estado text, p_momento timestamptz default null) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); a record; z text; f date; h time; ya gestor.asistencias;
begin
  perform gestor.exigir('asistencia.qr');
  if p_estado not in ('A','T') then raise exception 'Estado no válido.'; end if;
  select zona into z from gestor.instituciones where id = v;
  if p_momento is not null and (p_momento > now() + interval '10 minutes' or p_momento < now() - interval '3 days') then p_momento := null; end if;
  f := (coalesce(p_momento, now()) at time zone z)::date; h := date_trunc('second', coalesce(p_momento, now()) at time zone z)::time;
  select m.matricula_id, m.nombre, m.codigo, m.salon, m.clave, m.estado into a from gestor.v_alumnos m join gestor.ciclos c on c.id = m.ciclo_id and c.estado = 'activo'
    where m.institucion_id = v and m.codigo = upper(trim(p_codigo));
  if a.matricula_id is null then return jsonb_build_object('resultado', 'desconocido', 'codigo', upper(trim(p_codigo))); end if;
  if a.estado <> 'activo' then return to_jsonb(a) || jsonb_build_object('resultado', 'inactivo'); end if;
  select * into ya from gestor.asistencias where matricula_id = a.matricula_id and jornada_id = p_jornada and fecha = f;
  if ya.id is not null and ya.estado in ('A','T') then return to_jsonb(a) || jsonb_build_object('resultado', 'repetido', 'estado', ya.estado, 'hora', ya.hora); end if;
  insert into gestor.asistencias (institucion_id, matricula_id, jornada_id, fecha, estado, hora, metodo) values (v, a.matricula_id, p_jornada, f, p_estado, h, 'qr')
  on conflict (matricula_id, jornada_id, fecha) do update set estado = excluded.estado, hora = excluded.hora, metodo = 'qr';
  return to_jsonb(a) || jsonb_build_object('resultado', 'registrado', 'estado', p_estado, 'hora', h);
end $$;

create function gestor.asistencia_del_dia(p_jornada bigint, p_fecha date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not gestor.tiene_alguno('asistencia.qr','asistencia.reportes','asistencia.todas') then raise exception 'No tienes permiso para esta acción.' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('codigo', a.codigo, 'nombre', a.nombre, 'salon', a.salon, 'estado', x.estado, 'hora', x.hora, 'metodo', x.metodo) order by x.hora desc nulls last, a.nombre), '[]')
    from gestor.asistencias x join gestor.v_alumnos a on a.matricula_id = x.matricula_id where x.institucion_id = gestor.mi_institucion() and x.jornada_id = p_jornada and x.fecha = p_fecha);
end $$;

create function gestor.reporte_asistencia(p_seccion bigint, p_jornada bigint, p_desde date, p_hasta date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not (gestor.tiene_alguno('asistencia.reportes','asistencia.todas') or (gestor.tiene('asistencia.tomar') and p_seccion in (select gestor.mis_secciones()))) then raise exception 'No puedes ver la asistencia de este salón.' using errcode = '42501'; end if;
  if p_hasta - p_desde > 370 then raise exception 'El rango es demasiado largo.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('matricula_id', a.matricula_id, 'clave', a.clave, 'codigo', a.codigo, 'nombre', a.nombre, 'estado', a.estado, 'dias', coalesce((
      select jsonb_object_agg(x.fecha, x.estado) from gestor.asistencias x where x.matricula_id = a.matricula_id and x.jornada_id = p_jornada and x.fecha between p_desde and p_hasta), '{}')) order by a.clave nulls last, a.nombre), '[]')
    from gestor.v_alumnos a where a.seccion_id = p_seccion and a.institucion_id = gestor.mi_institucion());
end $$;

-- Kiosco: ve solo nombres y estado de hoy. El PIN se verifica aquí y se bloquea tras 5 intentos.
create function gestor.kiosco_lista() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform gestor.exigir('ingreso.kiosco');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'especialidad', p.especialidad, 'estado', x.estado, 'hora', x.hora, 'con_pin', k.personal_id is not null) order by p.nombre), '[]')
    from gestor.personal p left join gestor.asistencias_personal x on x.personal_id = p.id and x.fecha = gestor.hoy() left join gestor.personal_pin k on k.personal_id = p.id
    where p.institucion_id = gestor.mi_institucion() and p.activo and p.marca_asistencia);
end $$;
create function gestor.kiosco_marcar(p_personal bigint, p_pin text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); k gestor.personal_pin; ya gestor.asistencias_personal; nom text;
begin
  perform gestor.exigir('ingreso.kiosco');
  select nombre into nom from gestor.personal where id = p_personal and institucion_id = v and activo and marca_asistencia;
  if nom is null then raise exception 'Persona no encontrada.'; end if;
  select * into ya from gestor.asistencias_personal where personal_id = p_personal and fecha = gestor.hoy();
  if ya.id is not null then return jsonb_build_object('ok', false, 'mensaje', nom || ' ya tiene registro de hoy (' || ya.estado || ').'); end if;
  select * into k from gestor.personal_pin where personal_id = p_personal for update;
  if k.personal_id is null then return jsonb_build_object('ok', false, 'mensaje', 'Todavía no tiene PIN. Se crea en Mi perfil o lo asigna la administración.'); end if;
  if k.bloqueado_hasta > now() then return jsonb_build_object('ok', false, 'mensaje', 'Demasiados intentos. Prueba de nuevo en unos minutos.'); end if;
  if extensions.crypt(p_pin, k.pin_hash) <> k.pin_hash then
    update gestor.personal_pin set intentos = case when intentos >= 4 then 0 else intentos + 1 end, bloqueado_hasta = case when intentos >= 4 then now() + interval '10 minutes' end where personal_id = p_personal;
    return jsonb_build_object('ok', false, 'mensaje', 'PIN incorrecto.');
  end if;
  update gestor.personal_pin set intentos = 0, bloqueado_hasta = null where personal_id = p_personal;
  insert into gestor.asistencias_personal (institucion_id, personal_id, fecha, hora, estado, origen) values (v, p_personal, gestor.hoy(), gestor.ahora(), 'LABORAL', 'kiosco');
  return jsonb_build_object('ok', true, 'mensaje', 'Asistencia registrada', 'nombre', nom, 'hora', gestor.ahora());
end $$;

create function gestor.guardar_asistencia_personal(p_fecha date, p_lista jsonb) returns integer language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); x jsonb; n int := 0; k int;
begin
  perform gestor.exigir('asistencia_docente.editar');
  if p_fecha > gestor.hoy() then raise exception 'No se puede registrar una fecha futura.'; end if;
  for x in select * from jsonb_array_elements(p_lista) loop
    if x ->> 'estado' is null then delete from gestor.asistencias_personal where personal_id = (x ->> 'personal_id')::bigint and fecha = p_fecha and institucion_id = v;
    else
      insert into gestor.asistencias_personal (institucion_id, personal_id, fecha, estado) values (v, (x ->> 'personal_id')::bigint, p_fecha, x ->> 'estado')
      on conflict (personal_id, fecha) do update set estado = excluded.estado, origen = 'lista', permiso_id = null where gestor.asistencias_personal.estado <> excluded.estado;
    end if;
    get diagnostics k = row_count; n := n + k;
  end loop;
  return n;
end $$;
create function gestor.reporte_personal(p_desde date, p_hasta date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform gestor.exigir('asistencia_docente.ver');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'puesto', p.puesto, 'nivel', coalesce(n.nombre, 'Sin nivel'), 'nivel_orden', n.orden, 'dias', coalesce((
      select jsonb_object_agg(x.fecha, jsonb_build_object('e', x.estado, 'h', x.hora)) from gestor.asistencias_personal x where x.personal_id = p.id and x.fecha between p_desde and p_hasta), '{}')) order by n.orden nulls last, p.nombre), '[]')
    from gestor.personal p left join gestor.niveles n on n.id = p.nivel_id
    where p.institucion_id = gestor.mi_institucion() and p.marca_asistencia and (p.activo or exists (select 1 from gestor.asistencias_personal x where x.personal_id = p.id and x.fecha between p_desde and p_hasta)));
end $$;

create function gestor.solicitar_permiso(p jsonb) returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); quien bigint := (p ->> 'personal_id')::bigint; gestiona boolean := gestor.tiene('permisos_docente.gestionar'); r bigint; directo boolean;
begin
  if quien is null then quien := gestor.mi_personal(); end if;
  if quien is null then raise exception 'Tu cuenta no está ligada a una ficha de personal.'; end if;
  if quien = gestor.mi_personal() then if not gestiona then perform gestor.exigir('permisos_docente.propios'); end if; else perform gestor.exigir('permisos_docente.gestionar'); end if;
  if exists (select 1 from gestor.permisos_personal where personal_id = quien and estado <> 'rechazado' and daterange(desde, hasta, '[]') && daterange((p ->> 'desde')::date, (p ->> 'hasta')::date, '[]')) then
    raise exception 'Ya hay un permiso que cubre alguna de esas fechas.'; end if;
  select coalesce((config ->> 'permisos_sin_revision')::boolean, false) or (gestiona and quien is distinct from gestor.mi_personal()) into directo from gestor.instituciones where id = v;
  insert into gestor.permisos_personal (institucion_id, personal_id, desde, hasta, tipo, motivo, archivo, estado, revisado_por, revisado_el)
  values (v, quien, (p ->> 'desde')::date, (p ->> 'hasta')::date, p ->> 'tipo', nullif(trim(p ->> 'motivo'), ''), nullif(p ->> 'archivo', ''), case when directo then 'aprobado' else 'pendiente' end,
    case when directo then coalesce((select nombre from gestor.perfiles where id = auth.uid() and gestiona), 'Automático') end, case when directo then now() end) returning id into r;
  return r;
end $$;
create function gestor.revisar_permiso(p_id bigint, p_estado text, p_nota text) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform gestor.exigir('permisos_docente.gestionar');
  if p_estado not in ('aprobado','rechazado') then raise exception 'Estado no válido.'; end if;
  if exists (select 1 from gestor.permisos_personal where id = p_id and personal_id = gestor.mi_personal()) and not gestor.es_admin() then raise exception 'No puedes revisar tu propio permiso.'; end if;
  update gestor.permisos_personal set estado = p_estado, nota_revision = nullif(trim(p_nota), ''), revisado_por = (select nombre from gestor.perfiles where id = auth.uid()), revisado_el = now() where id = p_id and institucion_id = gestor.mi_institucion();
  if not found then raise exception 'Ese permiso no existe.'; end if;
end $$;

-- ============================================================================
-- 16. SANCIONES Y MÉRITOS
-- ============================================================================
create function gestor.crear_sancion(p_matricula bigint, p_fecha date, p_descripcion text, p_incidencias bigint[]) returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); r bigint; n int;
begin
  perform gestor.exigir('sanciones.registrar');
  if not exists (select 1 from gestor.matriculas where id = p_matricula and institucion_id = v) then raise exception 'Estudiante no encontrado.'; end if;
  insert into gestor.sanciones (institucion_id, matricula_id, fecha, descripcion) values (v, p_matricula, p_fecha, nullif(trim(p_descripcion), '')) returning id into r;
  if coalesce(array_length(p_incidencias, 1), 0) > 0 then
    update gestor.incidencias set sancion_id = r where id = any (p_incidencias) and matricula_id = p_matricula and sancion_id is null;
    get diagnostics n = row_count;
    if n <> array_length(p_incidencias, 1) then raise exception 'Alguna incidencia ya fue sancionada. Actualiza la lista e inténtalo de nuevo.'; end if;
  end if;
  return r;
end $$;

create function gestor.puntos(p_matricula bigint) returns integer language sql stable security definer set search_path = '' as $$
  select (coalesce((select sum(puntos) from gestor.meritos where matricula_id = p_matricula), 0) - coalesce((select sum(puntos) from gestor.canjes where matricula_id = p_matricula), 0))::int $$;

create function gestor.registrar_merito(p_codigo text, p_tipo bigint) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); a record; t gestor.tipos_merito;
begin
  perform gestor.exigir('meritos.registrar');
  select * into t from gestor.tipos_merito where id = p_tipo and institucion_id = v and activo;
  if t.id is null then raise exception 'Elige un tipo de mérito.'; end if;
  select m.matricula_id, m.nombre, m.codigo, m.salon into a from gestor.v_alumnos m join gestor.ciclos c on c.id = m.ciclo_id and c.estado = 'activo' where m.institucion_id = v and m.codigo = upper(trim(p_codigo)) and m.estado = 'activo';
  if a.matricula_id is null then return jsonb_build_object('resultado', 'desconocido', 'codigo', upper(trim(p_codigo))); end if;
  if exists (select 1 from gestor.meritos where matricula_id = a.matricula_id and tipo_id = t.id and creado_por = auth.uid() and creado > now() - interval '5 seconds') then return to_jsonb(a) || jsonb_build_object('resultado', 'repetido'); end if;
  insert into gestor.meritos (institucion_id, matricula_id, tipo_id, puntos) values (v, a.matricula_id, t.id, t.puntos);      -- los puntos salen del catálogo, no del navegador
  return to_jsonb(a) || jsonb_build_object('resultado', 'registrado', 'puntos', t.puntos, 'merito', t.nombre, 'emoji', t.emoji, 'total', gestor.puntos(a.matricula_id));
end $$;
create function gestor.ranking_meritos(p_ciclo bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform gestor.exigir('meritos.registrar');
  return (select coalesce(jsonb_agg(z order by (z ->> 'puntos')::int desc, z ->> 'nombre'), '[]') from (
    select jsonb_build_object('matricula_id', a.matricula_id, 'codigo', a.codigo, 'nombre', a.nombre, 'salon', a.salon, 'seccion_id', a.seccion_id, 'ganados', m.s, 'puntos', m.s - coalesce((select sum(puntos) from gestor.canjes c where c.matricula_id = a.matricula_id), 0)) z
    from (select matricula_id, sum(puntos) s from gestor.meritos where institucion_id = gestor.mi_institucion() group by 1) m join gestor.v_alumnos a on a.matricula_id = m.matricula_id and a.ciclo_id = p_ciclo) q);
end $$;
create function gestor.canjear(p_matricula bigint, p_recompensa bigint) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); r gestor.recompensas;
begin
  perform gestor.exigir('meritos.canjear');
  perform 1 from gestor.matriculas where id = p_matricula and institucion_id = v for update;        -- evita gastar dos veces los mismos puntos
  if not found then raise exception 'Estudiante no encontrado.'; end if;
  select * into r from gestor.recompensas where id = p_recompensa and institucion_id = v and activa;
  if r.id is null then raise exception 'Esa recompensa no está disponible.'; end if;
  if gestor.puntos(p_matricula) < r.puntos then raise exception 'No le alcanzan las estrellas: tiene % y necesita %.', gestor.puntos(p_matricula), r.puntos; end if;
  insert into gestor.canjes (institucion_id, matricula_id, recompensa_id, puntos, motivo) values (v, p_matricula, r.id, r.puntos, r.nombre);
  return jsonb_build_object('quedan', gestor.puntos(p_matricula));
end $$;
create function gestor.reiniciar_meritos(p_ciclo bigint) returns integer language plpgsql volatile security definer set search_path = '' as $$
declare n int;
begin
  perform gestor.exigir('meritos.administrar');
  insert into gestor.canjes (institucion_id, matricula_id, puntos, motivo) select institucion_id, id, gestor.puntos(id), 'Reinicio de bloque' from gestor.matriculas where ciclo_id = p_ciclo and institucion_id = gestor.mi_institucion() and gestor.puntos(id) > 0;
  get diagnostics n = row_count; return n;
end $$;

-- ============================================================================
-- 17. ESTADÍSTICAS
-- ============================================================================
create function gestor.estadisticas(p_ciclo bigint, p_desde date, p_hasta date, p_seccion bigint default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); mn numeric;
begin
  perform gestor.exigir('estadisticas.ver');
  select nota_minima into mn from gestor.instituciones where id = v;
  return (with al as materialized (select * from gestor.v_alumnos where ciclo_id = p_ciclo and institucion_id = v and (p_seccion is null or seccion_id = p_seccion)),
    asi as materialized (select x.*, al.salon, al.salon_orden from gestor.asistencias x join al on al.matricula_id = x.matricula_id where x.fecha between p_desde and p_hasta),
    inc as materialized (select i.*, al.nombre, al.salon, f.descripcion falta from gestor.incidencias i join al on al.matricula_id = i.matricula_id join gestor.faltas f on f.id = i.falta_id where i.fecha between p_desde and p_hasta),
    pro as materialized (select n.matricula_id, n.curso_id, al.salon, al.salon_orden, c.nombre curso, avg(n.valor) p from gestor.notas n join al on al.matricula_id = n.matricula_id join gestor.periodos p on p.id = n.periodo_id and not p.es_recuperacion join gestor.cursos c on c.id = n.curso_id group by 1, 2, 3, 4, 5)
  select jsonb_build_object(
    'alumnos', (select count(*) from al where estado = 'activo'), 'retirados', (select count(*) from al where estado <> 'activo'), 'mujeres', (select count(*) from al where sexo = 'F' and estado = 'activo'), 'hombres', (select count(*) from al where sexo = 'M' and estado = 'activo'),
    'asistencia', (select jsonb_build_object('A', count(*) filter (where estado = 'A'), 'T', count(*) filter (where estado = 'T'), 'F', count(*) filter (where estado = 'F'), 'P', count(*) filter (where estado = 'P')) from asi),
    'asistencia_mes', (select coalesce(jsonb_agg(z order by z ->> 'mes'), '[]') from (select jsonb_build_object('mes', to_char(fecha, 'YYYY-MM'), 'pct', round(100.0 * count(*) filter (where estado in ('A','T')) / count(*), 1), 'registros', count(*)) z from asi group by to_char(fecha, 'YYYY-MM')) q),
    'asistencia_salon', (select coalesce(jsonb_agg(z order by o), '[]') from (select salon_orden o, jsonb_build_object('salon', salon, 'pct', round(100.0 * count(*) filter (where estado in ('A','T')) / count(*), 1), 'faltas', count(*) filter (where estado = 'F')) z from asi group by salon, salon_orden) q),
    'incidencias', (select count(*) from inc), 'sanciones', (select count(*) from gestor.sanciones s join al on al.matricula_id = s.matricula_id where s.fecha between p_desde and p_hasta),
    'incidencias_tipo', (select coalesce(jsonb_agg(z), '[]') from (select falta as nombre, count(*) as total from inc group by 1 order by 2 desc limit 10) z),
    'incidencias_docente', (select coalesce(jsonb_agg(z), '[]') from (select coalesce(autor, 'Sin dato') as nombre, count(*) as total from inc group by 1 order by 2 desc limit 15) z),
    'incidencias_alumno', (select coalesce(jsonb_agg(z), '[]') from (select nombre, salon, count(*) as total, max(fecha) as ultima from inc group by matricula_id, nombre, salon order by 3 desc, 1 limit 10) z),
    'permisos', (select count(*) from gestor.permisos_estudiantes x join al on al.matricula_id = x.matricula_id where x.desde between p_desde and p_hasta),
    'promedio', (select round(avg(p), 1) from pro),
    'notas_rangos', (select jsonb_build_object('menos', count(*) filter (where p < mn), 'justo', count(*) filter (where p >= mn and p < 70), 'medio', count(*) filter (where p >= greatest(mn, 70) and p < 80), 'bueno', count(*) filter (where p >= 80 and p < 90), 'alto', count(*) filter (where p >= 90)) from pro),
    'promedio_salon', (select coalesce(jsonb_agg(z order by o), '[]') from (select salon_orden o, jsonb_build_object('salon', salon, 'promedio', round(avg(p), 1), 'bajo', count(*) filter (where p < mn)) z from pro group by salon, salon_orden) q),
    'mejores', (select coalesce(jsonb_agg(z), '[]') from (select al.nombre, al.salon, round(avg(p), 1) as promedio from pro join al on al.matricula_id = pro.matricula_id group by pro.matricula_id, al.nombre, al.salon order by 3 desc, 1 limit 10) z)));
end $$;

-- ============================================================================
-- 18. CONSULTA EN LÍNEA DEL ESTUDIANTE
--     Es la única puerta del estudiante: no puede leer ninguna tabla directamente.
-- ============================================================================
-- Crea los cursos y les pone docente con lo que dice el horario de aSc. Nunca borra cursos ni toca notas.
-- Con p_actualizar, además cambia al docente de los cursos donde el horario nuevo trae a otro.
create function gestor.cursos_desde_horario(p_horario bigint, p_materias text[] default null, p_probar boolean default true, p_actualizar boolean default false) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare x gestor.horarios; t jsonb; n int := 0; d int := 0; k int := 0;
begin
  perform gestor.exigir('cursos.editar');
  select h.* into x from gestor.horarios h join gestor.ciclos c on c.id = h.ciclo_id and c.estado <> 'cerrado' where h.id = p_horario and h.institucion_id = gestor.mi_institucion();
  if x.id is null then raise exception 'Ese horario no existe o su ciclo está cerrado.'; end if;
  -- t: una fila por salón y curso, con el docente que más lecciones tiene y el curso que ya exista
  select coalesce(jsonb_agg(jsonb_build_object('s', u.seccion_id, 'n', u.nombre, 'd', u.docente_id, 'c', k2.id, 'a', k2.docente_id)), '[]') into t from (
    select distinct on (l.seccion_id, gestor.sin_tildes(l.nombre)) l.* from (
      select (x.salones ->> sal)::bigint as seccion_id, regexp_replace(trim(le ->> 'm'), '\s+', ' ', 'g') as nombre, (x.docentes ->> doc)::bigint as docente_id, count(*) as veces
      from jsonb_array_elements(x.datos -> 'lecciones') le cross join lateral jsonb_array_elements_text(le -> 'salones') sal
      left join lateral jsonb_array_elements_text(le -> 'docentes') doc on true
      where x.salones ? sal group by 1, 2, 3) l
    join gestor.secciones s on s.id = l.seccion_id and s.ciclo_id = x.ciclo_id and s.institucion_id = x.institucion_id
    order by l.seccion_id, gestor.sin_tildes(l.nombre), (l.docente_id is null), l.veces desc) u
  left join lateral (select c.id, c.docente_id from gestor.cursos c where c.seccion_id = u.seccion_id and gestor.sin_tildes(c.nombre) = gestor.sin_tildes(u.nombre) limit 1) k2 on true;
  if p_probar then
    return jsonb_build_object(
      'materias', (select coalesce(jsonb_agg(z order by z.nombre), '[]') from (select f ->> 'n' as nombre, count(*) as salones, count(*) filter (where f ->> 'c' is null) as nuevos,
          count(*) filter (where f ->> 'c' is not null and f ->> 'a' is null and f ->> 'd' is not null) as asignan, count(*) filter (where f ->> 'd' is null and f ->> 'a' is null) as sin_docente from jsonb_array_elements(t) f group by 1) z),
      'cambios', (select coalesce(jsonb_agg(jsonb_build_object('salon', g.nombre || ' ' || s.letra, 'curso', f ->> 'n', 'de', a.nombre, 'a', b.nombre) order by g.orden, g.nombre, s.letra, f ->> 'n'), '[]') from jsonb_array_elements(t) f
          join gestor.secciones s on s.id = (f ->> 's')::bigint join gestor.grados g on g.id = s.grado_id join gestor.personal a on a.id = (f ->> 'a')::bigint join gestor.personal b on b.id = (f ->> 'd')::bigint where f ->> 'a' <> f ->> 'd'));
  end if;
  update gestor.cursos c set docente_id = (f ->> 'd')::bigint from jsonb_array_elements(t) f where c.id = (f ->> 'c')::bigint and c.docente_id is null and f ->> 'd' is not null and (p_materias is null or f ->> 'n' = any (p_materias));
  get diagnostics d = row_count;
  if p_actualizar then
    update gestor.cursos c set docente_id = (f ->> 'd')::bigint from jsonb_array_elements(t) f where c.id = (f ->> 'c')::bigint and f ->> 'a' <> f ->> 'd';
    get diagnostics k = row_count;
  end if;
  insert into gestor.cursos (institucion_id, seccion_id, nombre, docente_id) select x.institucion_id, (f ->> 's')::bigint, f ->> 'n', (f ->> 'd')::bigint from jsonb_array_elements(t) f where f ->> 'c' is null and (p_materias is null or f ->> 'n' = any (p_materias)) order by 2, 3;
  get diagnostics n = row_count;
  return jsonb_build_object('creados', n, 'asignados', d, 'cambiados', k);
end $$;

-- Cambio durante el año: lo que tenía un docente pasa a otro. Las notas ya ingresadas se quedan con su autor.
create function gestor.reemplazar_docente(p_ciclo bigint, p_de bigint, p_a bigint, p_guias boolean default true) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); n int := 0; g int := 0; k int := 0; h int := 0;
begin
  perform gestor.exigir('cursos.editar');
  if p_guias then perform gestor.exigir('salones.editar'); end if;
  if p_de = p_a then raise exception 'Elige dos personas distintas.'; end if;
  if not exists (select 1 from gestor.ciclos where id = p_ciclo and institucion_id = v and estado <> 'cerrado') then raise exception 'Ese ciclo está cerrado.'; end if;
  if not exists (select 1 from gestor.personal where id = p_de and institucion_id = v) or not exists (select 1 from gestor.personal where id = p_a and institucion_id = v and activo) then raise exception 'Elige a dos personas de la institución; la que recibe debe estar activa.'; end if;
  update gestor.cursos c set docente_id = p_a from gestor.secciones s where s.id = c.seccion_id and s.ciclo_id = p_ciclo and c.docente_id = p_de; get diagnostics n = row_count;
  if p_guias then
    insert into gestor.seccion_guias (seccion_id, personal_id, institucion_id) select x.seccion_id, p_a, v from gestor.seccion_guias x join gestor.secciones s on s.id = x.seccion_id and s.ciclo_id = p_ciclo where x.personal_id = p_de on conflict do nothing;
    delete from gestor.seccion_guias x using gestor.secciones s where s.id = x.seccion_id and s.ciclo_id = p_ciclo and x.personal_id = p_de; get diagnostics g = row_count;
    update gestor.secciones set coordinador_id = p_a where ciclo_id = p_ciclo and coordinador_id = p_de; get diagnostics k = row_count;
  end if;
  update gestor.horarios x set docentes = (select jsonb_object_agg(e.key, case when e.value = p_de::text then to_jsonb(p_a) else to_jsonb(e.value::bigint) end) from jsonb_each_text(x.docentes) e)
    where x.ciclo_id = p_ciclo and x.institucion_id = v and exists (select 1 from jsonb_each_text(x.docentes) e where e.value = p_de::text); get diagnostics h = row_count;
  return jsonb_build_object('cursos', n, 'guias', g, 'coordinaciones', k, 'horarios', h);
end $$;

create function gestor.mi_portal(p_ciclo bigint default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p gestor.perfiles; i gestor.instituciones; e gestor.estudiantes; m gestor.matriculas; o jsonb; r jsonb;
begin
  select * into p from gestor.perfiles where id = auth.uid() and tipo = 'estudiante' and activo and not debe_cambiar_clave;
  if p.id is null then raise exception 'Esta consulta es solo para estudiantes.' using errcode = '42501'; end if;
  select * into i from gestor.instituciones where id = p.institucion_id and activa;
  if i.id is null or coalesce((i.modulos ->> 'portal')::boolean, true) is false or coalesce((i.modulos_disponibles ->> 'portal')::boolean, true) is false then raise exception 'La consulta en línea está desactivada por la institución.'; end if;
  o := '{"notas": true, "horario": true, "qr": true, "asistencia": false, "meritos": false, "incidencias": false}'::jsonb || coalesce(i.config -> 'portal', '{}');
  select * into e from gestor.estudiantes where id = p.estudiante_id;
  select x.* into m from gestor.matriculas x join gestor.ciclos c on c.id = x.ciclo_id where x.estudiante_id = e.id and (p_ciclo is null or c.id = p_ciclo) and c.estado <> 'preparacion' order by (c.estado = 'activo') desc, c.anio desc limit 1;
  r := jsonb_build_object('nombre', e.nombre, 'codigo', e.codigo, 'opciones', o, 'nota_minima', i.nota_minima, 'decimales', i.decimales,
    'ciclos', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre) order by c.anio desc), '[]') from gestor.matriculas x join gestor.ciclos c on c.id = x.ciclo_id where x.estudiante_id = e.id and c.estado <> 'preparacion'));
  if m.id is null then return r; end if;
  r := r || jsonb_build_object('ciclo_id', m.ciclo_id, 'clave', m.clave, 'salon', (select jsonb_build_object('nombre', s.salon, 'nivel', s.nivel, 'jornada', s.jornada, 'guias', (select jsonb_agg(g ->> 'nombre') from jsonb_array_elements(s.guias) g)) from gestor.v_secciones s where s.id = m.seccion_id),
    'comunicados', (select coalesce(jsonb_agg(z), '[]') from (select k.id, k.titulo, k.cuerpo, k.importante, k.desde from gestor.comunicados k where k.institucion_id = i.id and k.desde <= (now() at time zone i.zona)::date and (k.hasta is null or k.hasta >= (now() at time zone i.zona)::date)
      and (k.para in ('todos','estudiantes') or (k.para = 'seccion' and k.seccion_id = m.seccion_id)) order by k.importante desc, k.creado desc limit 15) z));
  if (o ->> 'notas')::boolean then
    r := r || jsonb_build_object('periodos', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nombre', x.nombre, 'abreviatura', x.abreviatura, 'es_recuperacion', x.es_recuperacion, 'publicado', x.publicado) order by x.numero), '[]') from gestor.periodos x where x.ciclo_id = m.ciclo_id),
      'cursos', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre, 'docente', c.docente, 'notas', (select coalesce(jsonb_object_agg(n.periodo_id, n.valor), '{}') from gestor.notas n join gestor.periodos x on x.id = n.periodo_id and x.publicado where n.curso_id = c.id and n.matricula_id = m.id)) order by c.orden, c.nombre), '[]') from gestor.v_cursos c where c.seccion_id = m.seccion_id));
  end if;
  if (o ->> 'asistencia')::boolean then
    r := r || jsonb_build_object('asistencia', (select jsonb_build_object('A', count(*) filter (where estado = 'A'), 'T', count(*) filter (where estado = 'T'), 'F', count(*) filter (where estado = 'F'), 'P', count(*) filter (where estado = 'P')) from gestor.asistencias where matricula_id = m.id),
      'novedades', (select coalesce(jsonb_agg(z), '[]') from (select x.fecha, x.estado, x.hora, j.nombre as jornada from gestor.asistencias x join gestor.jornadas j on j.id = x.jornada_id where x.matricula_id = m.id and x.estado <> 'A' order by x.fecha desc limit 60) z));
  end if;
  if (o ->> 'incidencias')::boolean then
    r := r || jsonb_build_object('incidencias', (select coalesce(jsonb_agg(z), '[]') from (select x.fecha, f.descripcion as falta, x.observaciones, x.sancion_id is not null as sancionada from gestor.incidencias x join gestor.faltas f on f.id = x.falta_id where x.matricula_id = m.id order by x.fecha desc limit 60) z));
  end if;
  if (o ->> 'meritos')::boolean and coalesce((i.modulos ->> 'meritos')::boolean, true) and coalesce((i.modulos_disponibles ->> 'meritos')::boolean, true) then
    r := r || jsonb_build_object('estrellas', gestor.puntos(m.id), 'meritos', (select coalesce(jsonb_agg(z), '[]') from (select (x.creado at time zone i.zona)::date as fecha, t.nombre, t.emoji, x.puntos from gestor.meritos x join gestor.tipos_merito t on t.id = x.tipo_id where x.matricula_id = m.id order by x.id desc limit 40) z),
      'recompensas', (select coalesce(jsonb_agg(jsonb_build_object('nombre', nombre, 'emoji', emoji, 'puntos', puntos) order by puntos), '[]') from gestor.recompensas where institucion_id = i.id and activa));
  end if;
  if (o ->> 'horario')::boolean and coalesce((i.modulos ->> 'horarios')::boolean, true) and coalesce((i.modulos_disponibles ->> 'horarios')::boolean, true) then
    r := r || jsonb_build_object('horarios', (select coalesce(jsonb_agg(jsonb_build_object('nombre', h.nombre, 'periodos', h.datos -> 'periodos', 'lecciones',
        (select coalesce(jsonb_agg(l), '[]') from jsonb_array_elements(h.datos -> 'lecciones') l where exists (select 1 from jsonb_array_elements_text(l -> 'salones') s where (h.salones ->> s)::bigint = m.seccion_id))) order by h.nombre), '[]')
      from gestor.horarios h where h.ciclo_id = m.ciclo_id and exists (select 1 from jsonb_each_text(h.salones) x where x.value = m.seccion_id::text)));
  end if;
  return r;
end $$;

-- ============================================================================
-- 18B. REGISTRO DE NUEVO INGRESO
--      Lo único que puede hacer alguien sin sesión es dejar una solicitud, y todo se valida aquí.
--      El estado vive en la base: desde la página no se puede leer, cambiar ni saltar.
-- ============================================================================
create function gestor.registro_publico(p_codigo text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ciclo', c.nombre, 'aviso', r.aviso, 'pide_palabra', r.palabra is not null,
    'grados', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'nombre', g.nombre, 'nivel', n.nombre) order by n.orden, g.orden, g.nombre), '[]') from gestor.grados g join gestor.niveles n on n.id = g.nivel_id
      where g.institucion_id = i.id and exists (select 1 from gestor.secciones s where s.grado_id = g.id and s.ciclo_id = c.id)),
    'jornadas', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'nombre', j.nombre) order by j.orden), '[]') from gestor.jornadas j where j.institucion_id = i.id and exists (select 1 from gestor.secciones s where s.jornada_id = j.id and s.ciclo_id = c.id)))
  from gestor.instituciones i join gestor.registro_config r on r.institucion_id = i.id join gestor.ciclos c on c.id = gestor.registro_abierto(i.id)
  where i.codigo = lower(trim(p_codigo)) $$;

create function gestor.solicitar_ingreso(p_codigo text, p jsonb) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  i gestor.instituciones; r gestor.registro_config; ciclo bigint; cod text; nom text; cl text := p ->> 'clave'; d jsonb := '{}'; k text; t text; nac date; g bigint; j bigint; ip text; h text; f text; nuevo bigint;
begin
  if p is null or pg_column_size(p) > 8000 then raise exception 'La solicitud es demasiado grande.'; end if;
  select * into i from gestor.instituciones where codigo = lower(trim(p_codigo));
  ciclo := gestor.registro_abierto(i.id);
  if ciclo is null then raise exception 'El registro de nuevo ingreso está cerrado.'; end if;
  select * into r from gestor.registro_config where institucion_id = i.id;
  if r.palabra is not null and gestor.sin_tildes(r.palabra) is distinct from gestor.sin_tildes(p ->> 'palabra') then raise exception 'La palabra de inscripción no es correcta. Pídela en la institución.'; end if;

  -- Freno contra envíos masivos: por conexión y por institución
  begin
    ip := coalesce(current_setting('request.headers', true)::jsonb ->> 'cf-connecting-ip', split_part(current_setting('request.headers', true)::jsonb ->> 'x-forwarded-for', ',', 1));
  exception when others then ip := null; end;
  h := encode(extensions.digest(coalesce(ip, 'sin-ip') || i.id || current_date, 'sha256'), 'hex');   -- no se guarda la dirección, solo una huella que cambia cada día
  if (select count(*) from gestor.solicitudes where huella = h and creado > now() - interval '1 hour') >= 80
    or (select count(*) from gestor.solicitudes where institucion_id = i.id and creado > now() - interval '1 day') >= 600
    or (select count(*) from gestor.solicitudes where institucion_id = i.id and estado = 'pendiente') >= 2000 then raise exception 'Hay demasiadas solicitudes en este momento. Inténtalo más tarde.'; end if;

  cod := upper(regexp_replace(coalesce(p ->> 'codigo', ''), '\s', '', 'g'));
  if cod !~ '^[A-Z0-9-]{3,20}$' then raise exception 'Revisa tu código personal: solo lleva letras y números.'; end if;
  nom := regexp_replace(trim(coalesce(p ->> 'nombre', '')), '\s+', ' ', 'g');
  if nom !~ '^[[:alpha:]áéíóúüñÁÉÍÓÚÜÑ''. -]{5,120}$' or array_length(string_to_array(nom, ' '), 1) < 2 then raise exception 'Escribe tus apellidos y nombres completos.'; end if;
  if coalesce(p ->> 'sexo', '') not in ('F','M') then raise exception 'Indica el sexo.'; end if;
  -- solo se aceptan estos datos; cualquier otro se ignora
  foreach k in array array['dpi','fecha_nacimiento','telefono','correo','direccion','padre','telefono_padre','madre','telefono_madre','encargado','telefono_encargado'] loop
    t := nullif(regexp_replace(trim(coalesce(p -> 'datos' ->> k, '')), '[[:cntrl:]]+|\s+', ' ', 'g'), '');
    if t is null then continue; end if;
    if length(t) > (case when k = 'direccion' then 200 else 120 end) then raise exception 'Un dato es demasiado largo.'; end if;
    if k like 'telefono%' then t := regexp_replace(t, '[^0-9+ ]', '', 'g'); if length(regexp_replace(t, '\D', '', 'g')) not between 8 and 15 then raise exception 'Revisa los teléfonos: deben tener 8 números.'; end if; end if;
    if k = 'dpi' then t := regexp_replace(t, '\D', '', 'g'); if length(t) <> 13 then raise exception 'El DPI o CUI debe tener 13 números.'; end if; end if;
    if k = 'correo' and t !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Revisa el correo.'; end if;
    d := d || jsonb_build_object(k, t);
  end loop;
  begin nac := (d ->> 'fecha_nacimiento')::date; exception when others then nac := null; end;
  if nac is null or nac < '1950-01-01' or nac > current_date - 365 * 5 then raise exception 'Revisa la fecha de nacimiento.'; end if;
  if coalesce(d ->> 'padre', d ->> 'madre', d ->> 'encargado') is null then raise exception 'Escribe el nombre del padre, la madre o el encargado.'; end if;
  if coalesce(d ->> 'telefono_padre', d ->> 'telefono_madre', d ->> 'telefono_encargado') is null then raise exception 'Escribe al menos un teléfono del padre, la madre o el encargado.'; end if;
  select x.id into g from gestor.grados x where x.id = (p ->> 'grado_id')::bigint and x.institucion_id = i.id and exists (select 1 from gestor.secciones s where s.grado_id = x.id and s.ciclo_id = ciclo);
  if g is null then raise exception 'Elige el grado al que ingresas.'; end if;
  select x.id into j from gestor.jornadas x where x.id = nullif(p ->> 'jornada_id', '')::bigint and x.institucion_id = i.id;
  if cl is null or length(cl) < 8 or octet_length(cl) > 72 or cl !~ '[[:alpha:]]' or cl !~ '[0-9]' then raise exception 'La clave debe tener al menos 8 caracteres, con letras y números.'; end if;
  if position(lower(cod) in lower(cl)) > 0 or cl ~* '(12345|password|contrase|qwerty)' then raise exception 'Esa clave es muy fácil de adivinar. Elige otra.'; end if;

  delete from gestor.solicitudes where institucion_id = i.id and estado <> 'pendiente' and revisado_el < now() - interval '180 days';
  f := upper(substr(encode(extensions.gen_random_bytes(8), 'hex'), 1, 12));
  begin
    insert into gestor.solicitudes (institucion_id, ciclo_id, grado_id, jornada_id, codigo, nombre, sexo, datos, folio, huella) values (i.id, ciclo, g, j, cod, nom, p ->> 'sexo', d, f, h) returning id into nuevo;
  exception when unique_violation then raise exception 'Ya hay una solicitud en espera con ese código. Si no la enviaste tú, avisa en la institución.'; end;
  insert into gestor.solicitudes_clave (solicitud_id, hash) values (nuevo, extensions.crypt(cl, extensions.gen_salt('bf', 10)));
  return jsonb_build_object('folio', f);
end $$;

-- El estudiante consulta cómo va su solicitud con su código y su folio
create function gestor.estado_solicitud(p_codigo text, p_estudiante text, p_folio text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('estado', s.estado, 'motivo', s.motivo) from gestor.solicitudes s join gestor.instituciones i on i.id = s.institucion_id
  where i.codigo = lower(trim(p_codigo)) and s.codigo = upper(trim(p_estudiante)) and s.folio = upper(trim(p_folio)) and length(p_folio) = 12 $$;

create function gestor.guardar_registro(p jsonb) returns void language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); c bigint;
begin
  perform gestor.exigir('estudiantes.solicitudes');
  select id into c from gestor.ciclos where id = (p ->> 'ciclo_id')::bigint and institucion_id = v and estado <> 'cerrado';
  if (p ->> 'abierto')::boolean and c is null then raise exception 'Elige un ciclo que no esté cerrado.'; end if;
  insert into gestor.registro_config (institucion_id, abierto, desde, hasta, ciclo_id, palabra, aviso)
  values (v, coalesce((p ->> 'abierto')::boolean, false), nullif(p ->> 'desde', '')::date, nullif(p ->> 'hasta', '')::date, c, nullif(trim(p ->> 'palabra'), ''), nullif(trim(p ->> 'aviso'), ''))
  on conflict (institucion_id) do update set abierto = excluded.abierto, desde = excluded.desde, hasta = excluded.hasta, ciclo_id = excluded.ciclo_id, palabra = excluded.palabra, aviso = excluded.aviso;
end $$;

-- Avisa si ya existe alguien con ese código, DPI o nombre
create function gestor.revisar_solicitud(p_id bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s gestor.solicitudes;
begin
  perform gestor.exigir('estudiantes.solicitudes');
  select * into s from gestor.solicitudes where id = p_id and institucion_id = gestor.mi_institucion();
  return (select coalesce(jsonb_agg(jsonb_build_object('por', z.por, 'nombre', z.nombre, 'codigo', z.codigo)), '[]') from (
    select case when e.codigo = s.codigo then 'codigo' when dt.dpi = s.datos ->> 'dpi' then 'dpi' else 'nombre' end as por, e.nombre, e.codigo from gestor.estudiantes e left join gestor.estudiante_datos dt on dt.estudiante_id = e.id
    where e.institucion_id = s.institucion_id and (e.codigo = s.codigo or dt.dpi = s.datos ->> 'dpi' or gestor.sin_tildes(e.nombre) = gestor.sin_tildes(s.nombre)) limit 5) z);
end $$;

-- Aprobar: crea la ficha y la inscripción. La cuenta la crea después la función "gestor-usuarios", que llama a esta con la sesión de quien aprueba.
create function gestor.aprobar_solicitud(p_id bigint, p_seccion bigint, p_clave smallint default null) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); s gestor.solicitudes; x gestor.secciones; e bigint; otro text; d jsonb; acceso boolean := gestor.modulo('portal');
begin
  perform gestor.exigir('estudiantes.solicitudes');
  select * into s from gestor.solicitudes where id = p_id and institucion_id = v for update;
  if s.id is null then raise exception 'Esa solicitud no existe.'; end if;
  if s.estado <> 'pendiente' then raise exception 'Esa solicitud ya fue %.', s.estado; end if;
  select nombre into otro from gestor.estudiantes where institucion_id = v and codigo = s.codigo;
  if otro is not null then raise exception 'El código % ya es de %. No se aprueba, para que nadie entre a una ficha ajena. Usa su ficha para inscribirlo o darle acceso.', s.codigo, otro; end if;
  d := s.datos;
  select z.nombre into otro from gestor.estudiante_datos y join gestor.estudiantes z on z.id = y.estudiante_id where y.institucion_id = v and y.dpi = d ->> 'dpi';
  if otro is not null then raise exception 'Ese DPI ya es de %. Revisa si es la misma persona.', otro; end if;
  select * into x from gestor.secciones where id = p_seccion and institucion_id = v and ciclo_id = s.ciclo_id;
  if x.id is null then raise exception 'Elige un salón del ciclo de la solicitud.'; end if;
  if p_clave is not null then
    select z.nombre into otro from gestor.matriculas y join gestor.estudiantes z on z.id = y.estudiante_id where y.seccion_id = x.id and y.clave = p_clave;
    if otro is not null then raise exception 'La clave % de ese salón ya es de %.', p_clave, otro; end if;
  end if;
  insert into gestor.estudiantes (institucion_id, codigo, nombre, sexo) values (v, s.codigo, s.nombre, s.sexo) returning id into e;
  insert into gestor.estudiante_datos (estudiante_id, institucion_id, dpi, fecha_nacimiento, telefono, correo, direccion, padre, telefono_padre, madre, telefono_madre, encargado, telefono_encargado)
  values (e, v, d ->> 'dpi', (d ->> 'fecha_nacimiento')::date, d ->> 'telefono', d ->> 'correo', d ->> 'direccion', d ->> 'padre', d ->> 'telefono_padre', d ->> 'madre', d ->> 'telefono_madre', d ->> 'encargado', d ->> 'telefono_encargado');
  insert into gestor.matriculas (institucion_id, ciclo_id, estudiante_id, seccion_id, clave) values (v, s.ciclo_id, e, x.id, coalesce(p_clave, (select coalesce(max(clave), 0) + 1 from gestor.matriculas where seccion_id = x.id)));
  update gestor.solicitudes set estado = 'aprobada', datos = '{}', estudiante_id = e, revisado_el = now(), revisado_por = (select nombre from gestor.perfiles where id = auth.uid()) where id = s.id;
  if not acceso then delete from gestor.solicitudes_clave where solicitud_id = s.id; end if;
  return jsonb_build_object('institucion_id', v, 'codigo', (select codigo from gestor.instituciones where id = v), 'id', e, 'usuario', lower(s.codigo), 'nombre', s.nombre, 'acceso', acceso);
end $$;

-- Solo la función con llave de servicio: entrega la clave cifrada una única vez y la borra.
create function gestor.tomar_clave_solicitud(p_id bigint) returns text language sql volatile security definer set search_path = '' as $$
  delete from gestor.solicitudes_clave k using gestor.solicitudes s where k.solicitud_id = p_id and s.id = k.solicitud_id and s.estado = 'aprobada' returning k.hash $$;

create function gestor.rechazar_solicitud(p_id bigint, p_motivo text) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform gestor.exigir('estudiantes.solicitudes');
  update gestor.solicitudes set estado = 'rechazada', motivo = nullif(left(trim(p_motivo), 300), ''), datos = '{}', revisado_el = now(), revisado_por = (select nombre from gestor.perfiles where id = auth.uid())
    where id = p_id and institucion_id = gestor.mi_institucion() and estado = 'pendiente';
  if not found then raise exception 'Esa solicitud ya no está pendiente.'; end if;
  delete from gestor.solicitudes_clave where solicitud_id = p_id;
end $$;

-- Panel de inicio con el que nace cada rol, según lo que ya puede hacer. Después cada institución lo cambia en Roles y permisos
create function gestor.panel_de_fabrica(p_institucion bigint) returns void language sql volatile security definer set search_path = '' as $$
  insert into gestor.rol_permisos (rol_id, permiso)
  select r.id, t.tarjeta from gestor.roles r cross join lateral (select array(select permiso from gestor.rol_permisos where rol_id = r.id) p) x
  cross join lateral (values
    ('inicio.clases', x.p && array['notas.ingresar','asistencia.tomar']),
    ('horarios.avisos', x.p && array['notas.ingresar','asistencia.tomar']),
    ('inicio.notas', x.p && array['notas.ingresar']),
    ('inicio.notas_docentes_todos', x.p && array['notas.verificar']),
    ('inicio.atencion', r.automatico is not null or x.p && array['guia.incidencias']),
    ('inicio.atencion_todos', r.nombre in ('Dirección','Secretaría','Comisión de disciplina') or x.p && array['incidencias.ver']),
    ('inicio.inasistencias', r.automatico is not null),
    ('inicio.inasistencias_todos', x.p && array['asistencia.todas','asistencia.reportes']),
    ('inicio.permisos', x.p && array['asistencia.tomar']),
    ('inicio.permisos_todos', x.p && array['permisos_estudiante.ver']),
    ('inicio.asistencia', x.p && array['asistencia.todas','asistencia.reportes']),
    ('inicio.personal', x.p && array['asistencia_docente.ver']),
    ('inicio.cifras', x.p && array['estadisticas.ver','estudiantes.editar']),
    ('inicio.cumple', x.p && array['estudiantes.ver']),
    ('inicio.cumple_todos', x.p && array['estudiantes.datos'])) t(tarjeta, toca)
  where r.institucion_id = p_institucion and not r.es_admin and t.toca on conflict do nothing $$;

-- ============================================================================
-- 19. PLATAFORMA (SUPERADMINISTRADOR)
--     Administra instituciones y sus administradores. No ve notas ni datos de estudiantes.
-- ============================================================================
create function gestor.sembrar_institucion(p_id bigint) returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare adm bigint; r bigint; x record;
begin
  insert into gestor.roles (institucion_id, nombre, descripcion, color, es_admin) values (p_id, 'Administrador', 'Acceso completo a la institución', '#8a1c1c', true) returning id into adm;
  for x in select * from (values
    ('Dirección', 'Ve todo, autoriza notas, revisa permisos y publica avisos', '#6b3fa0', array['estudiantes.ver','estudiantes.datos','notas.verificar','notas.boletas','notas.bloques','notas.publicar','asistencia.reportes','permisos_estudiante.ver','permisos_estudiante.registrar','incidencias.ver','sanciones.ver','adecuaciones.ver','asistencia_docente.ver','permisos_docente.gestionar','personal.ver','horarios.ver','comunicados.publicar','estadisticas.ver','chat.usar'], null),
    ('Secretaría', 'Inscripción, datos, carnés, boletas y asistencia del personal', '#0b6e6e', array['estudiantes.ver','estudiantes.datos','estudiantes.editar','estudiantes.accesos','carnets.ver','notas.verificar','notas.boletas','asistencia.reportes','permisos_estudiante.ver','permisos_estudiante.registrar','asistencia_docente.ver','asistencia_docente.editar','permisos_docente.gestionar','personal.ver','personal.editar','salones.editar','cursos.editar','horarios.ver','horarios.editar','comunicados.publicar','chat.usar'], null),
    ('Docente', 'Sus cursos y sus salones', '#005f99', array['estudiantes.ver','notas.ingresar','asistencia.tomar','incidencias.registrar','permisos_docente.propios','horarios.ver','meritos.registrar','chat.usar'], null),
    ('Maestro guía', 'Lo que se agrega a quien es guía de un salón', '#00737a', array['estudiantes.ver','guia.datos','guia.claves','guia.incidencias'], 'guia'),
    ('Coordinador', 'Seguimiento de los salones a su cargo', '#b3630b', array['estudiantes.ver','guia.datos','guia.claves','guia.verificar','guia.boletas','asistencia.tomar','asistencia.reporte','incidencias.registrar','guia.incidencias','horarios.ver','chat.usar'], 'coordinador'),
    ('Comisión de disciplina', 'Incidencias y sanciones', '#a3324a', array['estudiantes.ver','incidencias.registrar','incidencias.ver','incidencias.editar','faltas.editar','sanciones.ver','sanciones.registrar','sanciones.eliminar'], null),
    ('Comisión de evaluación', 'Verifica y autoriza notas, bloques y boletas', '#1f7a4d', array['estudiantes.ver','notas.verificar','notas.boletas','notas.bloques','notas.publicar','estadisticas.ver'], null),
    ('Asistencia QR', 'Escanear el ingreso de estudiantes', '#4a5a68', array['asistencia.qr'], null),
    ('Kiosco', 'Computadora de la entrada para el personal', '#4a5a68', array['ingreso.kiosco'], null)) z(n, d, c, ps, aut) loop
    insert into gestor.roles (institucion_id, nombre, descripcion, color, automatico) values (p_id, x.n, x.d, x.c, x.aut) returning id into r;
    insert into gestor.rol_permisos (rol_id, permiso) select r, y from unnest(x.ps) y;
  end loop;
  perform gestor.panel_de_fabrica(p_id);
  with recursive z as (select rp.rol_id, c.padre from gestor.rol_permisos rp join gestor.roles r on r.id = rp.rol_id and r.institucion_id = p_id join gestor.permisos_catalogo c on c.clave = rp.permiso where c.padre is not null
    union select z.rol_id, c.padre from z join gestor.permisos_catalogo c on c.clave = z.padre where c.padre is not null) insert into gestor.rol_permisos (rol_id, permiso) select rol_id, padre from z on conflict do nothing; -- cada acción incluye su pantalla
  insert into gestor.niveles (institucion_id, nombre, orden) values (p_id, 'Básico', 1), (p_id, 'Diversificado', 2);
  insert into gestor.jornadas (institucion_id, nombre, abreviatura, color, orden) values (p_id, 'Matutina', 'JM', '#d9822b', 1), (p_id, 'Vespertina', 'JV', '#005f99', 2);
  insert into gestor.tipos_merito (institucion_id, nombre, emoji, puntos, orden) values (p_id, 'Conducta positiva', '✅', 5, 1), (p_id, 'Colaboración', '🤝', 4, 2), (p_id, 'Participación', '🗣️', 3, 3), (p_id, 'Compromiso', '📌', 3, 4), (p_id, 'Tareas a tiempo', '📚', 2, 5), (p_id, 'Otro mérito', '✨', 1, 6);
  return adm;
end $$;

create function gestor.sa_instituciones() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not gestor.es_superadmin() then raise exception 'Solo para el superadministrador.' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(i) - 'config' || jsonb_build_object(
      'estudiantes', (select count(*) from gestor.estudiantes e where e.institucion_id = i.id and e.estado = 'activo'), 'personal', (select count(*) from gestor.personal e where e.institucion_id = i.id and e.activo),
      'cuentas', (select count(*) from gestor.perfiles f where f.institucion_id = i.id and f.activo), 'ultimo_uso', (select max(ultimo_acceso) from gestor.perfiles f where f.institucion_id = i.id),
      'administradores', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'nombre', f.nombre, 'usuario', f.usuario, 'activo', f.activo, 'ultimo_acceso', f.ultimo_acceso) order by f.nombre), '[]') from gestor.perfiles f join gestor.usuario_roles ur on ur.perfil_id = f.id join gestor.roles r on r.id = ur.rol_id and r.es_admin where f.institucion_id = i.id)) order by i.nombre), '[]')
    from gestor.instituciones i);
end $$;
create function gestor.sa_guardar_institucion(p jsonb) returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare r bigint := (p ->> 'id')::bigint;
begin
  if not gestor.es_superadmin() or (select debe_cambiar_clave from gestor.perfiles where id = auth.uid()) then raise exception 'Solo para el superadministrador.' using errcode = '42501'; end if;
  if r is null then
    insert into gestor.instituciones (codigo, nombre, nombre_corto, lugar) values (lower(trim(p ->> 'codigo')), trim(p ->> 'nombre'), nullif(trim(p ->> 'nombre_corto'), ''), nullif(trim(p ->> 'lugar'), '')) returning id into r;
    perform gestor.sembrar_institucion(r);
  else
    update gestor.instituciones set nombre = coalesce(trim(p ->> 'nombre'), nombre), nombre_corto = case when p ? 'nombre_corto' then nullif(trim(p ->> 'nombre_corto'), '') else nombre_corto end, lugar = case when p ? 'lugar' then nullif(trim(p ->> 'lugar'), '') else lugar end,
      activa = coalesce((p ->> 'activa')::boolean, activa), modulos_disponibles = coalesce(p -> 'modulos_disponibles', modulos_disponibles) where id = r;
  end if;
  return r;
end $$;
-- Primer administrador (o uno adicional) de una institución: valida y crea su ficha.
create function gestor.sa_preparar_admin(p_institucion bigint, p_nombre text, p_usuario text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare f bigint; cod text;
begin
  if not gestor.es_superadmin() or (select debe_cambiar_clave from gestor.perfiles where id = auth.uid()) then raise exception 'Solo para el superadministrador.' using errcode = '42501'; end if;
  select codigo into cod from gestor.instituciones where id = p_institucion;
  if cod is null then raise exception 'Esa institución no existe.'; end if;
  if length(gestor.normalizar_usuario(p_usuario)) < 3 then raise exception 'El usuario debe tener al menos 3 letras.'; end if;
  if exists (select 1 from gestor.perfiles where institucion_id = p_institucion and usuario = gestor.normalizar_usuario(p_usuario)) then raise exception 'Ese usuario ya existe en la institución.'; end if;
  -- si ya está en el personal y no tiene cuenta, se usa su misma ficha: así conserva sus cursos y su horario
  select p.id into f from gestor.personal p where p.institucion_id = p_institucion and p.activo and gestor.sin_tildes(p.nombre) = gestor.sin_tildes(p_nombre) and not exists (select 1 from gestor.perfiles x where x.personal_id = p.id) order by p.id limit 1;
  if f is null then
    insert into gestor.personal (institucion_id, nombre, puesto, usuario_sugerido, marca_asistencia) values (p_institucion, trim(p_nombre), 'Administrador', gestor.normalizar_usuario(p_usuario), false) returning id into f;
  end if;
  return jsonb_build_object('institucion_id', p_institucion, 'codigo', cod, 'id', f, 'nombre', (select nombre from gestor.personal where id = f), 'usuario', gestor.normalizar_usuario(p_usuario), 'rol', (select id from gestor.roles where institucion_id = p_institucion and es_admin limit 1));
end $$;

-- ============================================================================
-- 20. RESPALDO Y RECUPERACIÓN POR INSTITUCIÓN
-- ============================================================================
create function gestor.tablas_respaldo() returns text[] language sql immutable set search_path = '' as $$
  select array['niveles','jornadas','grados','personal','personal_datos','estudiantes','estudiante_datos','ciclos','secciones','seccion_guias','matriculas','cursos','periodos','notas','asistencias','permisos_personal','asistencias_personal',
    'permisos_estudiantes','faltas','sanciones','incidencias','adecuaciones','tipos_merito','recompensas','meritos','canjes','horarios','comunicados'] $$;
create function gestor.respaldar(p_tabla text, p_desde int, p_cuantos int) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare r jsonb; v bigint := gestor.mi_institucion();
begin
  perform gestor.exigir('respaldo.usar');
  if not gestor.es_admin() then raise exception 'El respaldo completo solo lo descarga un administrador.' using errcode = '42501'; end if;
  if p_tabla = 'instituciones' then return (select jsonb_agg(to_jsonb(i)) from gestor.instituciones i where id = v); end if;
  if p_tabla = 'listo' then update gestor.instituciones set ultimo_respaldo = now() where id = v; return '[]';  end if;
  if p_tabla <> all (gestor.tablas_respaldo()) then raise exception 'Tabla no válida.'; end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]'') from (select * from gestor.%I where institucion_id = $1 order by 1, 2 offset $2 limit $3) t', p_tabla) into r using v, greatest(p_desde, 0), least(p_cuantos, 2000);
  return r;
end $$;
-- Recuperar: agrega solo lo que falta. Nunca pisa ni borra lo que ya está.
create function gestor.recuperar(p_tabla text, p_filas jsonb) returns integer language plpgsql volatile security definer set search_path = '' as $$
declare n int; v bigint := gestor.mi_institucion();
begin
  if not gestor.es_admin() then raise exception 'Solo un administrador puede recuperar un respaldo.' using errcode = '42501'; end if;
  if p_tabla <> all (gestor.tablas_respaldo()) then raise exception 'Tabla no válida.'; end if;
  if jsonb_array_length(p_filas) > 1000 then raise exception 'Máximo 1000 filas por vez.'; end if;
  if exists (select 1 from jsonb_array_elements(p_filas) f where (f ->> 'institucion_id')::bigint is distinct from v) then raise exception 'Este respaldo es de otra institución.'; end if;
  perform gestor.activar_modo_sistema(true);
  if p_tabla = 'matriculas' then                                    -- si la clave en clase ya la tiene otro, entra sin clave
    insert into gestor.matriculas select (x).* from (select jsonb_populate_record(null::gestor.matriculas, case when exists (
        select 1 from gestor.matriculas o where o.seccion_id = (f ->> 'seccion_id')::bigint and o.clave = (f ->> 'clave')::int) then f || '{"clave": null}' else f end) x from jsonb_array_elements(p_filas) f
      where not exists (select 1 from gestor.matriculas o where o.id = (f ->> 'id')::bigint or (o.ciclo_id = (f ->> 'ciclo_id')::bigint and o.estudiante_id = (f ->> 'estudiante_id')::bigint))) z;
  else
    execute format('insert into gestor.%I select * from jsonb_populate_recordset(null::gestor.%I, $1) on conflict do nothing', p_tabla, p_tabla) using p_filas;
  end if;
  get diagnostics n = row_count;
  perform gestor.activar_modo_sistema(false);
  if n > 0 then
    if exists (select 1 from information_schema.columns where table_schema = 'gestor' and table_name = p_tabla and column_name = 'id') then
      execute format('select setval(pg_get_serial_sequence(''gestor.%I'', ''id''), greatest((select max(id) from gestor.%I), nextval(pg_get_serial_sequence(''gestor.%I'', ''id''))))', p_tabla, p_tabla, p_tabla);
    end if;
    insert into gestor.bitacora (institucion_id, perfil_id, usuario, accion, tabla, registro) values (v, auth.uid(), (select nombre from gestor.perfiles where id = auth.uid()), 'Recuperó', p_tabla, n || ' filas del respaldo');
  end if;
  return n;
end $$;

-- ============================================================================
-- 20-B. AVISOS DE CAMBIO DE CLASE EN EL TELÉFONO
--   Cada minuto la base revisa el horario (tocar_avisos). Si a alguien le toca aviso, lo anota y despierta a la
--   función gestor-avisos, que lo cifra y lo manda. Se usa solo cuando hay algo que enviar.
-- ============================================================================
create function gestor.minutos_aviso(p_institucion bigint) returns int language sql stable security definer set search_path = '' as $$
  select case when config ->> 'aviso_min' ~ '^[0-9]{1,2}$' then least(greatest((config ->> 'aviso_min')::int, 1), 20) else 5 end from gestor.instituciones where id = p_institucion $$;

-- Quién puede registrar un equipo: quien tiene el permiso y da clases, y quien administra la institución, para hacer pruebas.
create function gestor.puede_avisos() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(gestor.modulo('horarios'), false) and ((gestor.tiene('horarios.avisos') and gestor.mi_personal() is not null) or gestor.tiene('institucion.editar')) $$;

-- Motivo por el que un día no hay clases (asueto, Semana Santa…), según lo que anotó la institución. Nulo si es un día normal.
create function gestor.sin_clases(p_institucion bigint, p_dia date) returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(trim(x ->> 't'), ''), 'Día sin clases') from gestor.instituciones i cross join lateral jsonb_array_elements(case when jsonb_typeof(i.config -> 'sin_clases') = 'array' then i.config -> 'sin_clases' else '[]' end) x
  where i.id = p_institucion and to_char(p_dia, 'YYYY-MM-DD') between x ->> 'd' and x ->> 'h' limit 1 $$;

-- Clases de un día según los horarios cargados. Los periodos seguidos del mismo curso y salón son una sola clase.
create function gestor.clases_del_dia(p_ciclo bigint, p_dia date, p_personal bigint default null)
returns table (personal_id bigint, horario_id bigint, m text, salon text, aula text, i time, f time) language sql stable security definer set search_path = '' as $$
  with leccion as (
    select distinct (x.docentes ->> d.n)::bigint as personal_id, x.id as horario_id, l ->> 'm' as m, s.salon, coalesce(l ->> 'a', s.aula) as aula, nullif(per ->> 'i', '')::time as i, nullif(per ->> 'f', '')::time as f
    from gestor.horarios x cross join lateral jsonb_array_elements(x.datos -> 'lecciones') l
    join lateral jsonb_array_elements(x.datos -> 'periodos') per on per ->> 'n' = l ->> 'p'
    cross join lateral jsonb_array_elements_text(l -> 'docentes') d(n)
    cross join lateral (select string_agg(coalesce(g.nombre || ' ' || c.letra, t.n), ', ') as salon, string_agg(distinct nullif(trim(c.aula), ''), ', ') as aula
      from jsonb_array_elements_text(l -> 'salones') t(n) left join gestor.secciones c on c.id = (x.salones ->> t.n)::bigint left join gestor.grados g on g.id = c.grado_id) s
    where x.ciclo_id = p_ciclo and (l ->> 'd')::int = extract(isodow from p_dia)::int - 1 and x.docentes ->> d.n is not null and (p_personal is null or (x.docentes ->> d.n)::bigint = p_personal)
  ), marca as (select z.*, case when lag(z.f) over w = z.i then 0 else 1 end as nuevo from leccion z window w as (partition by z.personal_id, z.horario_id, z.m, z.salon order by z.i)),
  tramo as (select y.*, sum(y.nuevo) over (partition by y.personal_id, y.horario_id, y.m, y.salon order by y.i) as n from marca y)
  select t.personal_id, t.horario_id, t.m, t.salon, min(t.aula), min(t.i), max(t.f) from tramo t group by t.personal_id, t.horario_id, t.m, t.salon, t.n $$;

-- Rato sin clase entre dos clases. Descanso: ese horario no tiene ningún periodo ahí. Si los demás sí tienen clase, es un periodo libre.
create function gestor.tipo_pausa(p_horario bigint, p_desde time, p_hasta time) returns text language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from gestor.horarios x cross join lateral jsonb_array_elements(x.datos -> 'periodos') per
    where x.id = p_horario and per ->> 'i' <> '' and (per ->> 'i')::time >= p_desde and (per ->> 'i')::time < p_hasta) then 'periodo libre' else 'descanso' end $$;

-- Todos los avisos de un día, ya redactados. Cada uno dice solo lo que sigue. hora = cuando cambia la clase o termina la pausa (salida), o cuando empieza la primera (entrada).
-- No avisa fuera del ciclo, en días sin clases ni a quien ese día está ausente, suspendido o con permiso. En una prueba se ignora todo eso.
create function gestor.avisos_del_dia(p_institucion bigint, p_dia date, p_personal bigint default null, p_prueba boolean default false)
returns table (personal_id bigint, tipo text, hora time, titulo text, cuerpo text) language sql stable security definer set search_path = '' as $$
  with k as (
    select z.personal_id, z.horario_id, z.m, z.salon, z.i, z.f, gestor.minutos_aviso(p_institucion) as antes, case when z.aula ~ '^[0-9A-Za-z-]{1,4}$' then 'aula ' || z.aula else z.aula end as aula
    from gestor.ciclos c cross join lateral gestor.clases_del_dia(c.id, p_dia, p_personal) z
    where c.institucion_id = p_institucion and c.estado = 'activo' and (p_prueba or (p_dia between coalesce(c.inicio, p_dia) and coalesce(c.fin, p_dia) and gestor.sin_clases(p_institucion, p_dia) is null
      and not exists (select 1 from gestor.asistencias_personal a where a.personal_id = z.personal_id and a.fecha = p_dia and a.estado not in ('LABORAL','LLEGADA TARDE'))))
  ), sale as (select k.personal_id, k.antes, k.f as hora, min(k.horario_id) as horario_id, string_agg(distinct k.salon, ' y ') as salon from k group by 1, 2, 3
  ), entra as (select k.personal_id, k.antes, k.i as hora, string_agg(distinct k.m, ' y ') as m, string_agg(distinct k.salon, ' y ') as salon, string_agg(distinct k.aula, ' y ') as aula from k group by 1, 2, 3)
  select s.personal_id, 'salida', s.hora,
    case when n.hora is null then format('En %s min termina tu última clase', s.antes) when n.hora > s.hora then format('En %s min: %s', s.antes, gestor.tipo_pausa(s.horario_id, s.hora, n.hora))
      when n.salon = s.salon then format('En %s min: %s', s.antes, n.m) else format('En %s min: %s', s.antes, n.salon) end,
    case when n.hora is null then 'Hoy no tienes más clases.'
      when n.hora > s.hora then format('Hasta las %s.', to_char(n.hora, 'FMHH24:MI'))
      when n.salon = s.salon then format('A las %s, en el mismo salón.', to_char(n.hora, 'FMHH24:MI'))
      else format('%s a las %s%s.', n.m, to_char(n.hora, 'FMHH24:MI'), coalesce(', ' || n.aula, '')) end
  from sale s left join lateral (select * from entra e where e.personal_id = s.personal_id and e.hora >= s.hora order by e.hora limit 1) n on true
  union all
  select e.personal_id, case when exists (select 1 from sale s where s.personal_id = e.personal_id and s.hora < e.hora) then 'salida' else 'entrada' end, e.hora, format('En %s min: %s', e.antes, e.salon), format('%s a las %s%s.', e.m, to_char(e.hora, 'FMHH24:MI'), coalesce(', ' || e.aula, ''))
  from entra e where not exists (select 1 from sale s where s.personal_id = e.personal_id and s.hora = e.hora) $$;

-- Anota los avisos que tocan en este minuto. Se puede llamar varias veces: cada aviso se anota una sola vez.
create function gestor.preparar_avisos(p_ahora timestamptz default now()) returns integer language plpgsql volatile security definer set search_path = '' as $$
declare i record; n int := 0; k int; dia date; t time; a interval;
begin
  delete from gestor.avisos_clase where vence < p_ahora - interval '1 day';
  for i in select x.id, x.zona from gestor.instituciones x where x.activa and exists (select 1 from gestor.dispositivos d where d.institucion_id = x.id) loop
    begin                                                          -- un horario con datos malos no deja sin avisos a las demás instituciones
      dia := (p_ahora at time zone i.zona)::date; t := date_trunc('minute', p_ahora at time zone i.zona)::time; a := make_interval(mins => gestor.minutos_aviso(i.id));
      continue when not exists (select 1 from gestor.horarios h join gestor.ciclos c on c.id = h.ciclo_id and c.institucion_id = i.id and c.estado = 'activo'
        cross join lateral jsonb_array_elements(h.datos -> 'periodos') per cross join lateral (values (per ->> 'i'), (per ->> 'f')) y(x) where y.x <> '' and y.x::time > t + a - interval '2 minutes' and y.x::time <= t + a);
      insert into gestor.avisos_clase (perfil_id, fecha, hora, tipo, titulo, cuerpo, vence)
        select p.id, dia, z.hora, z.tipo, z.titulo, z.cuerpo, ((dia + z.hora) at time zone i.zona) + interval '2 minutes'
        from gestor.avisos_del_dia(i.id, dia) z join gestor.perfiles p on p.personal_id = z.personal_id and p.institucion_id = i.id
        where z.hora > t + a - interval '2 minutes' and z.hora <= t + a
          and exists (select 1 from gestor.dispositivos d where d.perfil_id = p.id and (z.tipo = 'salida' or d.al_entrar))
          and exists (select 1 from gestor.permisos_de(p.id) x where x = 'horarios.avisos')
        on conflict do nothing;
      get diagnostics k = row_count; n := n + k;
    exception when others then raise warning 'Avisos de la institución %: %', i.id, sqlerrm;
    end;
  end loop;
  return n;
end $$;

-- La llama el programador de tareas cada minuto.
create function gestor.tocar_avisos() returns void language plpgsql volatile security definer set search_path = '' as $$
declare c gestor.avisos_config; r bigint;
begin
  perform gestor.preparar_avisos();
  select * into c from gestor.avisos_config;
  if c.url is null then return; end if;
  if exists (select 1 from gestor.avisos_clase where tomado is null and vence > now()) then
    r := net.http_post(url := c.url || '/functions/v1/gestor-avisos', body := '{}'::jsonb, timeout_milliseconds := 15000,
      headers := jsonb_strip_nulls(jsonb_build_object('Content-Type', 'application/json', 'apikey', c.api, 'Authorization', 'Bearer ' || c.api)));
  end if;
  update gestor.avisos_config set revisado = now(), peticion = coalesce(r, peticion);
  if extract(hour from now()) = 8 and extract(minute from now()) = 0 then -- de madrugada: el historial del programador no debe llenar la base
    begin execute 'delete from cron.job_run_details where end_time < now() - interval ''2 days'''; exception when others then null; end;
  end if;
end $$;

-- Solo para la función gestor-avisos (llave de servicio). Entrega una única vez lo pendiente, con las llaves para firmar.
create function gestor.avisos_tomar(p jsonb) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare c gestor.avisos_config; l jsonb;
begin
  if p ->> 'publica' is not null then insert into gestor.avisos_config (publica, privada, url, api) values (p ->> 'publica', p ->> 'privada', p ->> 'url', p ->> 'api') on conflict (uno) do nothing; end if;
  select * into c from gestor.avisos_config;
  if c.uno is null then return jsonb_build_object('falta', true); end if;
  if (c.url, c.api) is distinct from (p ->> 'url', p ->> 'api') then update gestor.avisos_config set url = p ->> 'url', api = p ->> 'api'; end if;
  with t as (update gestor.avisos_clase set tomado = now() where id in (select id from gestor.avisos_clase where tomado is null and vence > now() order by id limit 1000 for update skip locked) returning *)
  select jsonb_agg(jsonb_build_object('id', d.id, 'destino', d.destino, 'llave', d.llave, 'secreto', d.secreto, 'vida', greatest(60, extract(epoch from t.vence - now())::int),
      'datos', jsonb_strip_nulls(jsonb_build_object('titulo', t.titulo, 'cuerpo', t.cuerpo, 'codigo', i.codigo, 'icono', (p ->> 'url') || '/storage/v1/object/public/gestor-publico/' || i.logo)))) into l
    from t join gestor.dispositivos d on d.perfil_id = t.perfil_id and (t.dispositivo_id is null or d.id = t.dispositivo_id) and (t.tipo <> 'entrada' or d.al_entrar) join gestor.instituciones i on i.id = d.institucion_id;
  return jsonb_build_object('publica', c.publica, 'privada', c.privada, 'lista', coalesce(l, '[]'));
end $$;
-- Resultado de cada envío. Un teléfono que ya no existe (404 o 410) se quita solo.
create function gestor.avisos_resultado(p jsonb) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from gestor.dispositivos d using jsonb_array_elements(p) x where d.id = (x ->> 'id')::bigint and (x ->> 'estado')::int in (404, 410);
  update gestor.dispositivos d set ultimo = case when (x ->> 'estado')::int between 200 and 299 then now() else ultimo end, error = case when (x ->> 'estado')::int between 200 and 299 then null else left(concat_ws(' ', x ->> 'estado', x ->> 'error'), 200) end
    from jsonb_array_elements(p) x where d.id = (x ->> 'id')::bigint;
  update gestor.avisos_config set enviado = now() where exists (select 1 from jsonb_array_elements(p) x where (x ->> 'estado')::int between 200 and 299);
end $$;

-- Lo que ve cada quien: si este equipo está activado, los avisos que le tocan hoy y, si no hay, por qué.
create function gestor.mis_avisos(p_destino text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare yo bigint := gestor.mi_personal(); v bigint := gestor.mi_institucion(); h date := gestor.hoy(); c gestor.ciclos; l jsonb; m text; e text; a int := gestor.minutos_aviso(v);
begin
  if not gestor.puede_avisos() then raise exception 'No tienes permiso para esta acción.' using errcode = '42501'; end if;
  select * into c from gestor.ciclos where institucion_id = v and estado = 'activo';
  select jsonb_agg(jsonb_build_object('hora', to_char(z.hora - make_interval(mins => a), 'FMHH24:MI'), 'tipo', z.tipo, 'titulo', z.titulo, 'cuerpo', z.cuerpo, 'paso', z.hora - make_interval(mins => a) < gestor.ahora()) order by z.hora, z.tipo desc) into l from gestor.avisos_del_dia(v, h, yo) z where yo is not null and gestor.tiene('horarios.avisos');
  if l is null then
    select estado into e from gestor.asistencias_personal where personal_id = yo and fecha = h;
    m := case when yo is null then 'Tu cuenta no tiene ficha de personal: aquí solo te llegarán las pruebas.' when c.id is null then 'No hay un ciclo escolar activo.'
      when h < c.inicio then 'Las clases empiezan el ' || to_char(c.inicio, 'DD/MM/YYYY') || '.'
      when h > c.fin then 'Las clases del ciclo ' || c.nombre || ' terminaron el ' || to_char(c.fin, 'DD/MM/YYYY') || '.'
      when gestor.sin_clases(v, h) is not null then 'Hoy no hay clases: ' || gestor.sin_clases(v, h) || '.'
      when not exists (select 1 from gestor.horarios where ciclo_id = c.id) then 'Todavía no hay un horario cargado.'
      when not exists (select 1 from gestor.horarios x cross join lateral jsonb_each_text(x.docentes) d where x.ciclo_id = c.id and d.value = yo::text) then 'No apareces en el horario cargado. Avisa a la administración.'
      when e not in ('LABORAL','LLEGADA TARDE') then 'Hoy tu asistencia dice “' || lower(e) || '”, así que no se te avisa.'
      else 'Hoy no tienes clases.' end;
  end if;
  return jsonb_build_object('minutos', a, 'hoy', coalesce(l, '[]'), 'motivo', m, 'otros', (select count(*) from gestor.dispositivos where perfil_id = auth.uid() and destino is distinct from p_destino),
    'este', (select jsonb_build_object('al_entrar', al_entrar, 'ultimo', ultimo, 'error', error is not null) from gestor.dispositivos where destino = p_destino and perfil_id = auth.uid()),
    'docentes', case when gestor.tiene('institucion.editar') then (select count(distinct perfil_id) from gestor.dispositivos where institucion_id = v and perfil_id <> auth.uid()) end,
    'programado', coalesce((select coalesce(revisado, creado) > now() - interval '5 minutes' from gestor.avisos_config), false));
end $$;
create function gestor.guardar_dispositivo(p jsonb) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  if not gestor.puede_avisos() then raise exception 'No tienes permiso para esta acción.' using errcode = '42501'; end if;
  insert into gestor.dispositivos (institucion_id, perfil_id, destino, llave, secreto, nombre, al_entrar)
    values (gestor.mi_institucion(), auth.uid(), p ->> 'destino', p ->> 'llave', p ->> 'secreto', left(p ->> 'nombre', 60), coalesce((p ->> 'al_entrar')::boolean, false))
    on conflict (destino) do update set institucion_id = excluded.institucion_id, perfil_id = excluded.perfil_id, llave = excluded.llave, secreto = excluded.secreto, nombre = excluded.nombre, al_entrar = excluded.al_entrar, creado = now(), error = null;
  delete from gestor.dispositivos where perfil_id = auth.uid() and id not in (select id from gestor.dispositivos where perfil_id = auth.uid() order by creado desc, id desc limit 5);
  return gestor.mis_avisos(p ->> 'destino');
end $$;
create function gestor.quitar_dispositivo(p_destino text) returns void language sql volatile security definer set search_path = '' as $$
  delete from gestor.dispositivos where destino = p_destino and perfil_id = auth.uid() $$;
create function gestor.probar_aviso(p_destino text) returns void language plpgsql volatile security definer set search_path = '' as $$
declare d bigint; v bigint := gestor.mi_institucion();
begin
  if not gestor.puede_avisos() then raise exception 'No tienes permiso para esta acción.' using errcode = '42501'; end if;
  select id into d from gestor.dispositivos where destino = p_destino and perfil_id = auth.uid();
  if d is null then raise exception 'Los avisos no están activados en este equipo.'; end if;
  if exists (select 1 from gestor.avisos_clase where perfil_id = auth.uid() and tipo = 'prueba' and vence > now() + interval '290 seconds') then raise exception 'Espera unos segundos antes de probar otra vez.'; end if;
  insert into gestor.avisos_clase (perfil_id, dispositivo_id, fecha, hora, tipo, titulo, cuerpo, vence)
    values (auth.uid(), d, gestor.hoy(), clock_timestamp()::time, 'prueba', 'Los avisos funcionan', format('Así te diremos a qué salón sigues, %s minutos antes de que termine cada clase.', gestor.minutos_aviso(v)), now() + interval '5 minutes');
end $$;

-- Botón "Probar" de Inicio: a cada docente que activó los avisos le manda el suyo más próximo, marcado como prueba y aunque hoy no haya clases.
-- A quien lo pide y no da clases le llega una prueba general.
create function gestor.probar_todos() returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); a interval := make_interval(mins => gestor.minutos_aviso(v)); h date := gestor.hoy(); n int;
begin
  perform gestor.exigir('institucion.editar');
  if exists (select 1 from gestor.avisos_clase c join gestor.perfiles p on p.id = c.perfil_id and p.institucion_id = v where c.tipo = 'prueba' and c.vence > now() + interval '290 seconds') then raise exception 'Espera unos segundos antes de probar otra vez.'; end if;
  insert into gestor.avisos_clase (perfil_id, fecha, hora, tipo, titulo, cuerpo, vence)
    select p.id, h, clock_timestamp()::time, 'prueba', 'Prueba: ' || coalesce(x.titulo, 'los avisos funcionan'),
      coalesce(x.cuerpo || ' Es tu aviso ' || case x.g when 0 then 'de hoy' when 1 then 'de mañana' else 'del ' || (array['lunes','martes','miércoles','jueves','viernes','sábado','domingo'])[extract(isodow from h + x.g)::int] end || ' a las ' || to_char(x.hora - a, 'FMHH24:MI') || '.', 'No tienes clases en el horario cargado.'), now() + interval '5 minutes'
    from gestor.perfiles p left join lateral (select g, z.hora, z.titulo, z.cuerpo from generate_series(0, 7) g cross join lateral gestor.avisos_del_dia(v, h + g, p.personal_id, true) z
      where p.personal_id is not null and z.tipo = 'salida' and (g > 0 or z.hora - a >= gestor.ahora()) order by g, z.hora limit 1) x on true
    where p.institucion_id = v and exists (select 1 from gestor.dispositivos d where d.perfil_id = p.id)
      and (p.id = auth.uid() or (x.titulo is not null and exists (select 1 from gestor.permisos_de(p.id) y where y = 'horarios.avisos')));
  get diagnostics n = row_count;
  return jsonb_build_object('enviados', n);
end $$;

-- Para el superadministrador: qué parte falta si los avisos no salen.
create function gestor.estado_avisos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c gestor.avisos_config; tarea boolean := false; r int; e text;
begin
  if not gestor.es_superadmin() then raise exception 'Solo el superadministrador.' using errcode = '42501'; end if;
  select * into c from gestor.avisos_config;
  begin execute 'select exists (select 1 from cron.job where jobname = ''gestor-avisos'' and active)' into tarea; exception when others then null; end;
  begin execute 'select status_code, error_msg from net._http_response where id = $1' into r, e using c.peticion; exception when others then null; end;
  return jsonb_build_object('extensiones', (select count(*) = 2 from pg_catalog.pg_extension where extname in ('pg_cron','pg_net')), 'tarea', tarea, 'funcion', c.uno is not null, 'revisado', c.revisado, 'al_dia', coalesce(c.revisado > now() - interval '5 minutes', false),
    'enviado', c.enviado, 'respuesta', r, 'error', e, 'equipos', (select count(*) from gestor.dispositivos), 'con_error', (select count(*) from gestor.dispositivos where error is not null));
end $$;
