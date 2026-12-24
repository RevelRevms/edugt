
-- ============================================================================
-- 11. SESIÓN, PORTADA E INICIO
-- ============================================================================
-- Lo único que se puede ver sin iniciar sesión: nombre, logo y colores.
-- Ciclo en el que está abierto el registro de nuevo ingreso (nulo si está cerrado)
create function gestor.registro_abierto(p_institucion bigint) returns bigint language sql stable security definer set search_path = '' as $$
  select r.ciclo_id from gestor.registro_config r join gestor.instituciones i on i.id = r.institucion_id and i.activa join gestor.ciclos c on c.id = r.ciclo_id and c.estado <> 'cerrado'
  where r.institucion_id = p_institucion and r.abierto and (now() at time zone i.zona)::date between coalesce(r.desde, '2000-01-01') and coalesce(r.hasta, '2999-01-01') $$;

create function gestor.institucion_publica(p_codigo text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('codigo', codigo, 'nombre', nombre, 'nombre_corto', nombre_corto, 'lugar', lugar, 'lema', lema, 'logo', logo, 'fondo', fondo, 'color', color, 'activa', activa, 'registro', gestor.registro_abierto(id) is not null)
  from gestor.instituciones where codigo = lower(trim(p_codigo)) $$;

create function gestor.mi_sesion() returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare p gestor.perfiles; i gestor.instituciones;
begin
  select * into p from gestor.perfiles where id = auth.uid();
  if p.id is null then return jsonb_build_object('error', 'Esta cuenta no pertenece al sistema.'); end if;
  if not p.activo then return jsonb_build_object('error', 'Tu cuenta está desactivada. Consulta con la administración.'); end if;
  update gestor.perfiles set ultimo_acceso = now() where id = p.id and (ultimo_acceso is null or ultimo_acceso < now() - interval '10 minutes');
  if p.tipo = 'superadmin' then
    return jsonb_build_object('tipo', p.tipo, 'nombre', p.nombre, 'usuario', p.usuario, 'debe_cambiar_clave', p.debe_cambiar_clave);
  end if;
  select * into i from gestor.instituciones where id = p.institucion_id;
  if not i.activa then return jsonb_build_object('error', 'El acceso de esta institución está suspendido.'); end if;
  return jsonb_build_object('tipo', p.tipo, 'id', p.id, 'nombre', p.nombre, 'usuario', p.usuario, 'debe_cambiar_clave', p.debe_cambiar_clave,
    'personal_id', p.personal_id, 'estudiante_id', p.estudiante_id, 'es_admin', gestor.es_admin(),
    'institucion', to_jsonb(i) - 'modulos_disponibles' || jsonb_build_object('modulos', i.modulos || coalesce((select jsonb_object_agg(k, false) from jsonb_each_text(i.modulos_disponibles) x(k, v) where v = 'false'), '{}')),
    'permisos', coalesce((select jsonb_agg(x) from gestor.permisos_de(p.id) x), '[]'),
    'roles', coalesce((select jsonb_agg(r.nombre order by r.nombre) from gestor.roles r where r.id in (select gestor.roles_de(p.id))), '[]'),
    'mis_secciones', case when p.tipo = 'personal' then coalesce((select jsonb_agg(x) from gestor.mis_secciones() x), '[]') end,
    'mis_guias', case when p.tipo = 'personal' then coalesce((select jsonb_agg(x) from gestor.mis_secciones_guia() x), '[]') end,
    'ciclos', case when p.tipo = 'personal' then coalesce((select jsonb_agg((to_jsonb(c) - 'institucion_id') || jsonb_build_object('horarios', (select count(*) from gestor.horarios h where h.ciclo_id = c.id)) order by c.anio desc, c.nombre) from gestor.ciclos c where c.institucion_id = i.id), '[]') end,
    'tiene_pin', exists (select 1 from gestor.personal_pin where personal_id = p.personal_id),
    'avisos', case when gestor.puede_avisos() then gestor.minutos_aviso(i.id) end,
    'hoy', gestor.hoy());
end $$;

create function gestor.modulo(p text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((modulos ->> p)::boolean, p <> 'chat') and coalesce((modulos_disponibles ->> p)::boolean, true) from gestor.instituciones where id = gestor.mi_institucion() $$;

-- Cuántas notas debe tener un bloque y cuántas ya tiene
create function gestor.avance_periodo(p_periodo bigint) returns table (esperadas bigint, ingresadas bigint) language sql stable security definer set search_path = '' as $$
  select (select count(*) from gestor.cursos k join gestor.secciones s on s.id = k.seccion_id join gestor.matriculas m on m.seccion_id = s.id and m.estado = 'activo' where s.ciclo_id = p.ciclo_id),
         (select count(*) from gestor.notas n join gestor.matriculas m on m.id = n.matricula_id and m.estado = 'activo' where n.periodo_id = p.id)
  from gestor.periodos p where p.id = p_periodo $$;
create function gestor.avance_bloques(p_ciclo bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not gestor.tiene_alguno('notas.bloques','notas.publicar','notas.verificar') then raise exception 'No tienes permiso para esta acción.' using errcode = '42501'; end if;
  return (select coalesce(jsonb_object_agg(p.id, jsonb_build_object('esperadas', a.esperadas, 'ingresadas', a.ingresadas)), '{}') from gestor.periodos p join lateral gestor.avance_periodo(p.id) a on true
    where p.ciclo_id = p_ciclo and p.institucion_id = gestor.mi_institucion());
end $$;

-- Panel de avisos: cada quien recibe solo lo que le corresponde.
create function gestor.panel_inicio() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v bigint := gestor.mi_institucion(); h date := gestor.hoy(); yo bigint := gestor.mi_personal(); c bigint; r jsonb := '{}';
  todas_inc boolean := gestor.tiene('incidencias.ver'); guia_inc boolean := gestor.tiene('guia.incidencias');
begin
  if v is null or not gestor.es_base() then return r; end if;
  select id into c from gestor.ciclos where institucion_id = v and estado = 'activo';

  r := r || jsonb_build_object('comunicados', coalesce((select jsonb_agg(x order by (x ->> 'importante')::boolean desc, (x ->> 'creado') desc) from (
      select to_jsonb(k) - 'creado_por' - 'institucion_id' || jsonb_build_object('leido', exists (select 1 from gestor.comunicados_leidos l where l.comunicado_id = k.id and l.perfil_id = auth.uid())) x
      from gestor.comunicados k where k.institucion_id = v and k.para in ('todos','personal','seccion') and k.desde <= h and (k.hasta is null or k.hasta >= h)
        and (k.para <> 'seccion' or k.seccion_id in (select gestor.mis_secciones()) or k.creado_por = auth.uid())
      order by k.importante desc, k.creado desc limit 20) z), '[]'));

  -- Tarjetas que decide cada rol (permisos inicio.*). Las demás son de la persona o pendientes que le toca resolver
  if gestor.tiene('inicio.permisos') then r := r || jsonb_build_object('permisos_hoy', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'nombre', a.nombre, 'salon', a.salon, 'descripcion', x.descripcion, 'autor', x.autor, 'hasta', x.hasta) order by a.salon_orden, a.nombre)
      from gestor.permisos_estudiantes x join gestor.v_alumnos a on a.matricula_id = x.matricula_id
      where x.institucion_id = v and h between x.desde and x.hasta and (gestor.tiene('inicio.permisos_todos') or a.seccion_id in (select gestor.mis_secciones()))), '[]')); end if;

  if gestor.tiene('inicio.personal') then
    r := r || jsonb_build_object('personal_hoy', jsonb_build_object(
      'total', (select count(*) from gestor.personal where institucion_id = v and activo and marca_asistencia),
      'marcados', (select count(*) from gestor.asistencias_personal x join gestor.personal p on p.id = x.personal_id and p.marca_asistencia where x.institucion_id = v and x.fecha = h and x.estado = 'LABORAL'),
      'novedades', coalesce((select jsonb_agg(jsonb_build_object('nombre', p.nombre, 'estado', x.estado) order by p.nombre) from gestor.asistencias_personal x join gestor.personal p on p.id = x.personal_id
        where x.institucion_id = v and x.fecha = h and x.estado not in ('LABORAL','FIN DE SEMANA','ASUETO')), '[]')));
  end if;
  if gestor.tiene('estudiantes.solicitudes') then
    r := r || jsonb_build_object('solicitudes', (select count(*) from gestor.solicitudes where institucion_id = v and estado = 'pendiente'));
  end if;
  if gestor.tiene('permisos_docente.gestionar') then
    r := r || jsonb_build_object('permisos_por_revisar', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'nombre', p.nombre, 'tipo', x.tipo, 'desde', x.desde, 'hasta', x.hasta) order by x.desde)
      from gestor.permisos_personal x join gestor.personal p on p.id = x.personal_id where x.institucion_id = v and x.estado = 'pendiente'), '[]'));
  end if;
  if yo is not null then
    r := r || jsonb_build_object('mis_permisos', coalesce((select jsonb_agg(z) from (select x.id, x.tipo, x.desde, x.hasta, x.estado, x.nota_revision from gestor.permisos_personal x
      where x.personal_id = yo and (x.estado = 'pendiente' or x.revisado_el > now() - interval '5 days') order by x.id desc limit 5) z), '[]'));
  end if;

  if c is not null then
    r := r || jsonb_build_object('incidencias_hoy', (select count(*) from gestor.incidencias i join gestor.matriculas m on m.id = i.matricula_id where m.ciclo_id = c and i.fecha = h and (todas_inc or (guia_inc and m.seccion_id in (select gestor.mis_secciones_guia())) or i.creado_por = auth.uid())));
    -- Faltas sin sanción que ya no atiende solo el docente (normativa del Mineduc, artículos 30 y 31): una grave, una muy grave o tres leves
    if gestor.tiene('inicio.atencion') then
      r := r || jsonb_build_object('atencion', coalesce((select jsonb_agg(z) from (
        select a.matricula_id, a.seccion_id, a.nombre, a.salon, a.salon_orden, a.clave, count(*) filter (where f.gravedad = 'leve') as leves, count(*) filter (where f.gravedad = 'grave') as graves,
          count(*) filter (where f.gravedad = 'muy grave') as muy_graves, max(i.fecha) as ultima
        from gestor.incidencias i join gestor.faltas f on f.id = i.falta_id join gestor.v_alumnos a on a.matricula_id = i.matricula_id
        where a.ciclo_id = c and a.institucion_id = v and a.estado = 'activo' and i.sancion_id is null and (gestor.tiene('inicio.atencion_todos') or a.seccion_id in (select gestor.mis_secciones_guia()))
        group by 1, 2, 3, 4, 5, 6 having count(*) filter (where f.gravedad <> 'leve') > 0 or count(*) >= 3) z), '[]'));
    end if;
    if gestor.tiene('inicio.inasistencias') then r := r || jsonb_build_object('inasistentes', coalesce((select jsonb_agg(z) from (
        select a.matricula_id, a.nombre, a.salon, count(distinct x.fecha) as faltas from gestor.asistencias x join gestor.v_alumnos a on a.matricula_id = x.matricula_id
        where a.ciclo_id = c and a.institucion_id = v and a.estado = 'activo' and x.estado = 'F' and x.fecha > h - 30 and (gestor.tiene('inicio.inasistencias_todos') or a.seccion_id in (select gestor.mis_secciones_guia()))
        group by 1, 2, 3 having count(distinct x.fecha) >= 3 order by 4 desc, a.nombre limit 12) z), '[]')); end if;
    if gestor.tiene('inicio.asistencia') then
      r := r || jsonb_build_object('asistencia_hoy', coalesce((select jsonb_agg(z) from (select j.nombre as jornada, count(*) filter (where x.estado = 'A') as a, count(*) filter (where x.estado = 'T') as t,
          count(*) filter (where x.estado = 'F') as f, count(*) filter (where x.estado = 'P') as p from gestor.asistencias x join gestor.jornadas j on j.id = x.jornada_id
          where x.institucion_id = v and x.fecha = h group by j.id order by j.orden) z), '[]'));
    end if;
    -- las clases de hoy del docente, según el horario cargado
    if yo is not null and gestor.tiene('inicio.clases') and coalesce(gestor.modulo('horarios'), true) then
      r := r || jsonb_build_object('sin_clases', gestor.sin_clases(v, h), 'clases_hoy', coalesce((select jsonb_agg(jsonb_build_object('m', z.m, 'salon', z.salon, 'aula', z.aula, 'i', to_char(z.i, 'FMHH24:MI'), 'f', to_char(z.f, 'FMHH24:MI'), 'pausa', case when z.sigue > z.f then gestor.tipo_pausa(z.horario_id, z.f, z.sigue) end) order by z.i, z.salon)
        from (select k.*, lead(k.i) over (order by k.i, k.salon) as sigue from gestor.clases_del_dia(c, h, yo) k) z where gestor.sin_clases(v, h) is null), '[]'));
    end if;
    -- bloques con notas que ya no se están ingresando y nadie ha autorizado
    if gestor.tiene('notas.publicar') and coalesce(gestor.modulo('portal'), true) then
      r := r || jsonb_build_object('por_autorizar', coalesce((select jsonb_agg(z order by z.numero) from (
        select p.id, p.numero, p.nombre, a.esperadas - a.ingresadas as faltan from gestor.periodos p join lateral gestor.avance_periodo(p.id) a on true
        where p.ciclo_id = c and not p.publicado and a.ingresadas > 0 and (not p.abierto or p.cierra_el < h)) z), '[]'));
    end if;
    -- notas que faltan en los bloques abiertos: las propias, y las de otros docentes según el rol
    if gestor.tiene_alguno('inicio.notas','inicio.notas_docentes') then
      r := r || jsonb_build_object('notas_pendientes', coalesce((select jsonb_agg(z) from (
        select k.id as curso_id, k.nombre as curso, s.id as seccion_id, g.nombre || ' ' || s.letra as salon, p.nombre as bloque, p.cierra_el, d.nombre as docente, (k.docente_id = yo) as mio,
          (select count(*) from gestor.matriculas m where m.seccion_id = s.id and m.estado = 'activo') -
          (select count(*) from gestor.notas n join gestor.matriculas m on m.id = n.matricula_id and m.estado = 'activo' where n.curso_id = k.id and n.periodo_id = p.id) as faltan
        from gestor.periodos p join gestor.secciones s on s.ciclo_id = p.ciclo_id join gestor.grados g on g.id = s.grado_id join gestor.cursos k on k.seccion_id = s.id
        left join gestor.personal d on d.id = k.docente_id
        where p.ciclo_id = c and p.abierto and not p.es_recuperacion and ((k.docente_id = yo and gestor.tiene('inicio.notas')) or (k.docente_id is distinct from yo and (gestor.tiene('inicio.notas_docentes_todos') or (gestor.tiene('inicio.notas_docentes') and s.id in (select gestor.mis_secciones_guia())))))
        order by (k.docente_id = yo) desc nulls last, p.cierra_el nulls last, g.orden, s.letra, k.nombre) z where z.faltan > 0), '[]'));
    end if;
    if gestor.tiene('inicio.cifras') then
      r := r || jsonb_build_object('totales', jsonb_build_object('alumnos', (select count(*) from gestor.matriculas where ciclo_id = c and estado = 'activo'), 'salones', (select count(*) from gestor.secciones where ciclo_id = c),
        'personal', (select count(*) from gestor.personal where institucion_id = v and activo), 'cursos', (select count(*) from gestor.cursos k join gestor.secciones s on s.id = k.seccion_id where s.ciclo_id = c)));
    end if;
    if gestor.tiene('inicio.cumple') then r := r || jsonb_build_object('cumpleanos', coalesce((select jsonb_agg(jsonb_build_object('nombre', nombre, 'detalle', detalle, 'dias', dias) order by dias, nombre) from (
        select a.nombre, a.salon as detalle, (make_date(2000, extract(month from d.fecha_nacimiento)::int, extract(day from d.fecha_nacimiento)::int) - make_date(2000, extract(month from h)::int, extract(day from h)::int) + 366) % 366 as dias
          from gestor.estudiante_datos d join gestor.v_alumnos a on a.estudiante_id = d.estudiante_id and a.ciclo_id = c and a.estado = 'activo'
          where d.institucion_id = v and d.fecha_nacimiento is not null and (gestor.tiene('inicio.cumple_todos') or a.seccion_id in (select gestor.mis_secciones()))
        union all
        select p.nombre, p.puesto, (make_date(2000, extract(month from d.fecha_nacimiento)::int, extract(day from d.fecha_nacimiento)::int) - make_date(2000, extract(month from h)::int, extract(day from h)::int) + 366) % 366
          from gestor.personal_datos d join gestor.personal p on p.id = d.personal_id and p.activo where d.institucion_id = v and d.fecha_nacimiento is not null) z where dias <= 3), '[]')); end if;
  end if;
  if gestor.tiene('respaldo.usar') then
    r := r || jsonb_build_object('dias_sin_respaldo', (select case when ultimo_respaldo is null then 999 else extract(day from now() - ultimo_respaldo)::int end from gestor.instituciones where id = v));
  end if;
  return r;
end $$;

create function gestor.marcar_leido(p_comunicado bigint) returns void language sql volatile security definer set search_path = '' as $$
  insert into gestor.comunicados_leidos (comunicado_id, perfil_id)
  select k.id, auth.uid() from gestor.comunicados k where k.id = p_comunicado and k.institucion_id = gestor.mi_institucion() on conflict do nothing $$;

-- ============================================================================
-- 12. ROLES Y CUENTAS
-- ============================================================================
-- Nadie puede dar un permiso que no tiene (evita que alguien se ascienda solo).
create function gestor.guardar_rol(p_id bigint, p_nombre text, p_descripcion text, p_color text, p_permisos text[]) returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); r bigint; actual gestor.roles; quiere text[];
begin
  perform gestor.exigir('roles.editar');
  -- cada acción incluye su pantalla, y "todos los salones" incluye los propios
  with recursive z as (select unnest(p_permisos) x union select c.padre from z join gestor.permisos_catalogo c on c.clave = z.x where c.padre is not null) select array_agg(distinct x) into quiere from z where x is not null;
  quiere := coalesce(quiere, '{}');
  if p_id is not null then
    select * into actual from gestor.roles where id = p_id and institucion_id = v;
    if actual.id is null then raise exception 'Ese rol no existe.'; end if;
    if actual.es_admin then raise exception 'El rol de administrador no se modifica.'; end if;
  end if;
  if not gestor.es_admin() and exists (
      (select unnest(quiere) except select permiso from gestor.rol_permisos where rol_id = p_id) union all (select permiso from gestor.rol_permisos where rol_id = p_id except select unnest(quiere))
      except all select gestor.permisos_de(auth.uid())) then
    raise exception 'Solo puedes dar o quitar permisos que tú tienes.' using errcode = '42501';
  end if;
  if p_id is null then
    insert into gestor.roles (institucion_id, nombre, descripcion, color) values (v, trim(p_nombre), p_descripcion, coalesce(p_color, '#005f99')) returning id into r;
  else
    update gestor.roles set nombre = trim(p_nombre), descripcion = p_descripcion, color = coalesce(p_color, color) where id = p_id returning id into r;
  end if;
  delete from gestor.rol_permisos where rol_id = r and permiso <> all (quiere);
  insert into gestor.rol_permisos (rol_id, permiso) select r, x from unnest(quiere) x on conflict do nothing;
  insert into gestor.bitacora (institucion_id, perfil_id, usuario, accion, tabla, registro, despues)
    values (v, auth.uid(), (select nombre from gestor.perfiles where id = auth.uid()), 'Cambió', 'rol_permisos', trim(p_nombre), to_jsonb(quiere));
  return r;
end $$;

create function gestor.eliminar_rol(p_id bigint) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform gestor.exigir('roles.editar');
  if exists (select 1 from gestor.roles where id = p_id and institucion_id = gestor.mi_institucion() and automatico is not null) then raise exception 'Este rol es automático y no se elimina. Si no lo quieres, quítale sus permisos.'; end if;
  if exists (select 1 from gestor.usuario_roles where rol_id = p_id and institucion_id = gestor.mi_institucion()) then raise exception 'Hay usuarios con este rol. Asígnales otro antes de eliminarlo.'; end if;
  if not gestor.es_admin() and exists (select permiso from gestor.rol_permisos where rol_id = p_id except select gestor.permisos_de(auth.uid())) then raise exception 'Este rol tiene permisos que tú no tienes.' using errcode = '42501'; end if;
  delete from gestor.roles where id = p_id and institucion_id = gestor.mi_institucion() and not es_admin;
  if not found then raise exception 'Ese rol no se puede eliminar.'; end if;
end $$;

-- ¿Puede quien consulta administrar esa cuenta? (no más poderosa que la suya)
create function gestor.domina(p_perfil uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from gestor.perfiles p where p.id = p_perfil and p.institucion_id = gestor.mi_institucion() and case p.tipo
    when 'estudiante' then gestor.tiene('estudiantes.accesos')
    when 'personal' then gestor.tiene('personal.accesos') and (gestor.es_admin() or not exists (
      select 1 from gestor.roles r left join gestor.rol_permisos rp on rp.rol_id = r.id
      where r.id in (select gestor.roles_de(p.id)) and (r.es_admin or (rp.permiso is not null and not gestor.tiene(rp.permiso)))))
    else false end) $$;

create function gestor.puede_dar_roles(p_roles bigint[]) returns boolean language sql stable security definer set search_path = '' as $$
  select gestor.tiene('personal.accesos') and coalesce(array_length(p_roles, 1), 0) > 0
    and (select count(*) from gestor.roles where id = any (p_roles) and institucion_id = gestor.mi_institucion()) = (select count(distinct x) from unnest(p_roles) x)
    and (gestor.es_admin() or not exists (select 1 from gestor.roles r left join gestor.rol_permisos rp on rp.rol_id = r.id
      where r.id = any (p_roles) and (r.es_admin or (rp.permiso is not null and not gestor.tiene(rp.permiso))))) $$;

create function gestor.asignar_roles(p_perfil uuid, p_roles bigint[]) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not gestor.domina(p_perfil) or not gestor.puede_dar_roles(p_roles) then raise exception 'No puedes asignar esos roles a esa cuenta.' using errcode = '42501'; end if;
  if (select tipo from gestor.perfiles where id = p_perfil) <> 'personal' then raise exception 'Los estudiantes no usan roles.'; end if;
  insert into gestor.usuario_roles (perfil_id, rol_id, institucion_id) select p_perfil, x, gestor.mi_institucion() from unnest(p_roles) x on conflict do nothing;
  delete from gestor.usuario_roles where perfil_id = p_perfil and rol_id <> all (p_roles);
end $$;

-- --- Pasos que usa la función "gestor-usuarios" (Edge Function) ---------------
-- A) Con la sesión de quien pide: valida y dice qué cuentas crear.
create function gestor.preparar_accesos(p_tipo text, p_ids bigint[], p_roles bigint[]) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); cod text;
begin
  if coalesce(array_length(p_ids, 1), 0) not between 1 and 30 then raise exception 'Se crean de 1 a 30 cuentas por vez.'; end if;
  select codigo into cod from gestor.instituciones where id = v;
  if p_tipo = 'personal' then
    if not gestor.puede_dar_roles(p_roles) then raise exception 'No puedes crear cuentas con esos roles.' using errcode = '42501'; end if;
    return jsonb_build_object('institucion_id', v, 'codigo', cod, 'cuentas', (select jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre,
        'usuario', coalesce(nullif(gestor.normalizar_usuario(p.usuario_sugerido), ''), left(gestor.normalizar_usuario(split_part(p.nombre, ' ', 1)), 1) || gestor.normalizar_usuario(split_part(p.nombre, ' ', greatest(2, array_length(string_to_array(p.nombre, ' '), 1) - 1)))) ))
      from gestor.personal p where p.id = any (p_ids) and p.institucion_id = v and p.activo and not exists (select 1 from gestor.perfiles f where f.personal_id = p.id)));
  elsif p_tipo = 'estudiante' then
    perform gestor.exigir('estudiantes.accesos');
    return jsonb_build_object('institucion_id', v, 'codigo', cod, 'cuentas', (select jsonb_agg(jsonb_build_object('id', e.id, 'nombre', e.nombre, 'usuario', lower(e.codigo)))
      from gestor.estudiantes e where e.id = any (p_ids) and e.institucion_id = v and not exists (select 1 from gestor.perfiles f where f.estudiante_id = e.id)));
  end if;
  raise exception 'Tipo de cuenta no válido.';
end $$;

-- B) Solo la función con llave de servicio: enlaza la cuenta creada.
create function gestor.registrar_acceso(p_id uuid, p_institucion bigint, p_tipo text, p_ficha bigint, p_usuario text, p_nombre text, p_roles bigint[]) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  insert into gestor.perfiles (id, institucion_id, tipo, usuario, nombre, personal_id, estudiante_id)
  values (p_id, p_institucion, p_tipo, p_usuario, p_nombre, case when p_tipo = 'personal' then p_ficha end, case when p_tipo = 'estudiante' then p_ficha end);
  insert into gestor.usuario_roles (perfil_id, rol_id, institucion_id) select p_id, x, p_institucion from unnest(p_roles) x;
end $$;

-- A) valida que se pueda tocar esa cuenta (restablecer clave, activar, eliminar)
create function gestor.autorizar_cuenta(p_perfil uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p gestor.perfiles;
begin
  select * into p from gestor.perfiles where id = p_perfil;
  if p.id is null or p.id = auth.uid() then raise exception 'Esa cuenta no se puede cambiar desde aquí.' using errcode = '42501'; end if;
  if not gestor.domina(p_perfil) and not (gestor.es_superadmin() and p.tipo = 'personal' and exists (
      select 1 from gestor.usuario_roles ur join gestor.roles r on r.id = ur.rol_id and r.es_admin where ur.perfil_id = p.id)) then
    raise exception 'No puedes cambiar esa cuenta.' using errcode = '42501';
  end if;
  return jsonb_build_object('id', p.id, 'nombre', p.nombre, 'usuario', p.usuario, 'tipo', p.tipo, 'institucion_id', p.institucion_id);
end $$;

-- B) deja anotado el cambio (solo llave de servicio)
create function gestor.aplicar_cuenta(p_perfil uuid, p_accion text, p_actor uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
declare f gestor.perfiles;
begin
  select * into f from gestor.perfiles where id = p_perfil;
  if p_accion = 'clave' then update gestor.perfiles set debe_cambiar_clave = true where id = p_perfil;
  elsif p_accion = 'clave_propia' then update gestor.perfiles set debe_cambiar_clave = false where id = p_perfil;
  elsif p_accion = 'activar' then update gestor.perfiles set activo = true where id = p_perfil;
  elsif p_accion = 'desactivar' then update gestor.perfiles set activo = false where id = p_perfil;
  elsif p_accion <> 'eliminar' then raise exception 'Acción no válida.'; end if;
  insert into gestor.bitacora (institucion_id, perfil_id, usuario, accion, tabla, registro)
  values (f.institucion_id, p_actor, (select nombre from gestor.perfiles where id = p_actor),
    case p_accion when 'clave' then 'Restableció la clave' when 'clave_propia' then 'Cambió su clave' when 'activar' then 'Activó' when 'desactivar' then 'Desactivó' else 'Eliminó' end, 'cuentas', f.nombre || ' (' || f.usuario || ')');
end $$;

-- Mis datos
create function gestor.mi_ficha() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('nombre', p.nombre, 'especialidad', p.especialidad, 'puesto', p.puesto, 'nivel', n.nombre, 'telefono', d.telefono, 'correo', d.correo, 'dpi', d.dpi, 'fecha_nacimiento', d.fecha_nacimiento, 'direccion', d.direccion)
  from gestor.personal p left join gestor.personal_datos d on d.personal_id = p.id left join gestor.niveles n on n.id = p.nivel_id where p.id = gestor.mi_personal() $$;
create function gestor.guardar_mi_ficha(p jsonb) returns void language plpgsql volatile security definer set search_path = '' as $$
declare yo bigint := gestor.mi_personal();
begin
  if yo is null then raise exception 'Tu cuenta no está ligada a una ficha de personal.'; end if;
  update gestor.personal set especialidad = nullif(trim(p ->> 'especialidad'), '') where id = yo;
  insert into gestor.personal_datos (personal_id, institucion_id, telefono, correo, dpi, fecha_nacimiento, direccion)
  values (yo, gestor.mi_institucion(), nullif(trim(p ->> 'telefono'), ''), nullif(trim(p ->> 'correo'), ''), nullif(regexp_replace(p ->> 'dpi', '\D', '', 'g'), ''), nullif(p ->> 'fecha_nacimiento', '')::date, nullif(trim(p ->> 'direccion'), ''))
  on conflict (personal_id) do update set telefono = excluded.telefono, correo = excluded.correo, dpi = excluded.dpi, fecha_nacimiento = excluded.fecha_nacimiento, direccion = excluded.direccion;
end $$;

create function gestor.guardar_pin(p_personal bigint, p_pin text) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_personal is distinct from gestor.mi_personal() then perform gestor.exigir('personal.editar'); end if;
  if p_pin !~ '^[0-9]{4,6}$' then raise exception 'El PIN debe tener de 4 a 6 números.'; end if;
  if p_pin ~ '^(\d)\1+$' or p_pin in ('1234','12345','123456','4321') then raise exception 'Ese PIN es muy fácil de adivinar. Elige otro.'; end if;
  insert into gestor.personal_pin (personal_id, institucion_id, pin_hash)
  select id, institucion_id, extensions.crypt(p_pin, extensions.gen_salt('bf', 8)) from gestor.personal where id = p_personal and institucion_id = gestor.mi_institucion()
  on conflict (personal_id) do update set pin_hash = excluded.pin_hash, intentos = 0, bloqueado_hasta = null;
  if not found then raise exception 'Persona no encontrada.'; end if;
end $$;

create function gestor.guardar_personal(p jsonb) returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); r bigint := (p ->> 'id')::bigint;
begin
  perform gestor.exigir('personal.editar');
  if r is null then
    insert into gestor.personal (institucion_id, nombre, especialidad, puesto, nivel_id, usuario_sugerido, marca_asistencia, activo)
    values (v, trim(p ->> 'nombre'), nullif(trim(p ->> 'especialidad'), ''), coalesce(nullif(trim(p ->> 'puesto'), ''), 'Docente'), (p ->> 'nivel_id')::bigint, nullif(gestor.normalizar_usuario(p ->> 'usuario_sugerido'), ''), coalesce((p ->> 'marca_asistencia')::boolean, true), true) returning id into r;
  else
    update gestor.personal set nombre = trim(p ->> 'nombre'), especialidad = nullif(trim(p ->> 'especialidad'), ''), puesto = coalesce(nullif(trim(p ->> 'puesto'), ''), 'Docente'), nivel_id = (p ->> 'nivel_id')::bigint,
      usuario_sugerido = coalesce(nullif(gestor.normalizar_usuario(p ->> 'usuario_sugerido'), ''), usuario_sugerido), marca_asistencia = coalesce((p ->> 'marca_asistencia')::boolean, marca_asistencia), activo = coalesce((p ->> 'activo')::boolean, activo)
      where id = r and institucion_id = v;
    if not found then raise exception 'Persona no encontrada.'; end if;
    update gestor.perfiles set nombre = trim(p ->> 'nombre') where personal_id = r;
  end if;
  insert into gestor.personal_datos (personal_id, institucion_id, telefono, correo, dpi, fecha_nacimiento, direccion)
  values (r, v, nullif(trim(p ->> 'telefono'), ''), nullif(trim(p ->> 'correo'), ''), nullif(regexp_replace(p ->> 'dpi', '\D', '', 'g'), ''), nullif(p ->> 'fecha_nacimiento', '')::date, nullif(trim(p ->> 'direccion'), ''))
  on conflict (personal_id) do update set telefono = excluded.telefono, correo = excluded.correo, dpi = excluded.dpi, fecha_nacimiento = excluded.fecha_nacimiento, direccion = excluded.direccion;
  return r;
end $$;

-- ============================================================================
-- 13. CICLOS, SALONES Y ESTUDIANTES
-- ============================================================================
-- Los docentes de cada curso y los maestros guías cambian de un año a otro: se copian solo si se pide.
create function gestor.crear_ciclo(p_anio int, p_nombre text, p_inicio date, p_fin date, p_copiar_de bigint, p_docentes boolean default false, p_guias boolean default false) returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); c bigint; s record; n bigint;
begin
  perform gestor.exigir('ciclos.gestionar');
  if p_copiar_de is not null and not exists (select 1 from gestor.ciclos where id = p_copiar_de and institucion_id = v) then raise exception 'El ciclo a copiar no existe.'; end if;
  insert into gestor.ciclos (institucion_id, anio, nombre, inicio, fin) values (v, p_anio, coalesce(nullif(trim(p_nombre), ''), p_anio::text), p_inicio, p_fin) returning id into c;
  if p_copiar_de is null then
    insert into gestor.periodos (institucion_id, ciclo_id, numero, nombre, abreviatura, es_recuperacion)
      select v, c, x, 'Bloque ' || x, 'B' || x, false from generate_series(1, 4) x union all select v, c, 5, 'Recuperación', 'Rec', true;
  else
    insert into gestor.periodos (institucion_id, ciclo_id, numero, nombre, abreviatura, es_recuperacion) select v, c, numero, nombre, abreviatura, es_recuperacion from gestor.periodos where ciclo_id = p_copiar_de;
    for s in select * from gestor.secciones where ciclo_id = p_copiar_de loop
      insert into gestor.secciones (institucion_id, ciclo_id, grado_id, letra, jornada_id, coordinador_id, aula) values (v, c, s.grado_id, s.letra, s.jornada_id, case when p_guias then s.coordinador_id end, s.aula) returning id into n;
      insert into gestor.seccion_guias (seccion_id, personal_id, institucion_id) select n, x.personal_id, v from gestor.seccion_guias x join gestor.personal y on y.id = x.personal_id and y.activo where x.seccion_id = s.id and p_guias;
      insert into gestor.cursos (institucion_id, seccion_id, nombre, descripcion, docente_id, orden) select v, n, k.nombre, k.descripcion, case when p_docentes then (select y.id from gestor.personal y where y.id = k.docente_id and y.activo) end, k.orden from gestor.cursos k where k.seccion_id = s.id;
    end loop;
  end if;
  return c;
end $$;

create function gestor.estado_ciclo(p_ciclo bigint, p_estado text) returns void language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion();
begin
  perform gestor.exigir('ciclos.gestionar');
  if p_estado not in ('activo','cerrado','preparacion') then raise exception 'Estado no válido.'; end if;
  if not exists (select 1 from gestor.ciclos where id = p_ciclo and institucion_id = v) then raise exception 'Ese ciclo no existe.'; end if;
  if p_estado = 'activo' then update gestor.ciclos set estado = 'cerrado' where institucion_id = v and estado = 'activo' and id <> p_ciclo; end if;
  update gestor.ciclos set estado = p_estado where id = p_ciclo;
  if p_estado = 'cerrado' then
    perform gestor.activar_modo_sistema(true);
    update gestor.periodos set abierto = false where ciclo_id = p_ciclo;
    perform gestor.activar_modo_sistema(false);
  end if;
end $$;

create function gestor.eliminar_ciclo(p_ciclo bigint) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform gestor.exigir('ciclos.gestionar');
  if exists (select 1 from gestor.matriculas where ciclo_id = p_ciclo) then raise exception 'Este ciclo ya tiene estudiantes: no se puede eliminar.'; end if;
  delete from gestor.ciclos where id = p_ciclo and institucion_id = gestor.mi_institucion() and estado = 'preparacion';
  if not found then raise exception 'Solo se elimina un ciclo en preparación y sin estudiantes.'; end if;
end $$;

create function gestor.guardar_seccion(p jsonb) returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); r bigint := (p ->> 'id')::bigint; g bigint[];
begin
  perform gestor.exigir('salones.editar');
  if r is null then
    insert into gestor.secciones (institucion_id, ciclo_id, grado_id, letra, jornada_id, coordinador_id, aula)
    values (v, (p ->> 'ciclo_id')::bigint, (p ->> 'grado_id')::bigint, upper(trim(p ->> 'letra')), (p ->> 'jornada_id')::bigint, (p ->> 'coordinador_id')::bigint, nullif(trim(p ->> 'aula'), '')) returning id into r;
  else
    update gestor.secciones set grado_id = (p ->> 'grado_id')::bigint, letra = upper(trim(p ->> 'letra')), jornada_id = (p ->> 'jornada_id')::bigint, coordinador_id = (p ->> 'coordinador_id')::bigint, aula = nullif(trim(p ->> 'aula'), '')
      where id = r and institucion_id = v;
    if not found then raise exception 'Ese salón no existe.'; end if;
  end if;
  g := array(select x::bigint from jsonb_array_elements_text(coalesce(p -> 'guias', '[]')) x);
  delete from gestor.seccion_guias where seccion_id = r and personal_id <> all (g);
  insert into gestor.seccion_guias (seccion_id, personal_id, institucion_id) select r, x, v from unnest(g) x on conflict do nothing;
  return r;
end $$;

-- Al cambiar de salón dentro del ciclo, las notas siguen al estudiante al curso del mismo nombre.
create function gestor.mover_notas(p_matricula bigint, p_seccion bigint) returns void language sql volatile security definer set search_path = '' as $$
  update gestor.notas n set curso_id = d.id from gestor.cursos o, gestor.cursos d
  where n.matricula_id = p_matricula and o.id = n.curso_id and o.seccion_id <> p_seccion and d.seccion_id = p_seccion and gestor.sin_tildes(d.nombre) = gestor.sin_tildes(o.nombre) $$;

create function gestor.guardar_estudiante(p jsonb) returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); r bigint := (p ->> 'id')::bigint; s gestor.secciones; m gestor.matriculas; k smallint := (p ->> 'clave')::smallint; otro text;
begin
  perform gestor.exigir('estudiantes.editar');
  if r is null then
    insert into gestor.estudiantes (institucion_id, codigo, nombre, sexo) values (v, upper(trim(p ->> 'codigo')), trim(p ->> 'nombre'), nullif(p ->> 'sexo', '')) returning id into r;
  else
    update gestor.estudiantes set codigo = upper(trim(p ->> 'codigo')), nombre = trim(p ->> 'nombre'), sexo = nullif(p ->> 'sexo', '') where id = r and institucion_id = v;
    if not found then raise exception 'Ese estudiante no existe.'; end if;
    update gestor.perfiles set nombre = trim(p ->> 'nombre') where estudiante_id = r;
  end if;
  if p ? 'datos' then
    perform gestor.exigir('estudiantes.datos');
    insert into gestor.estudiante_datos (estudiante_id, institucion_id, dpi, fecha_nacimiento, telefono, correo, direccion, padre, telefono_padre, madre, telefono_madre, encargado, telefono_encargado, observaciones)
    select r, v, nullif(regexp_replace(d ->> 'dpi', '\D', '', 'g'), ''), nullif(d ->> 'fecha_nacimiento', '')::date, nullif(trim(d ->> 'telefono'), ''), nullif(trim(d ->> 'correo'), ''), nullif(trim(d ->> 'direccion'), ''),
      nullif(trim(d ->> 'padre'), ''), nullif(trim(d ->> 'telefono_padre'), ''), nullif(trim(d ->> 'madre'), ''), nullif(trim(d ->> 'telefono_madre'), ''), nullif(trim(d ->> 'encargado'), ''), nullif(trim(d ->> 'telefono_encargado'), ''), nullif(trim(d ->> 'observaciones'), '')
    from (select p -> 'datos' as d) z
    on conflict (estudiante_id) do update set dpi = excluded.dpi, fecha_nacimiento = excluded.fecha_nacimiento, telefono = excluded.telefono, correo = excluded.correo, direccion = excluded.direccion, padre = excluded.padre,
      telefono_padre = excluded.telefono_padre, madre = excluded.madre, telefono_madre = excluded.telefono_madre, encargado = excluded.encargado, telefono_encargado = excluded.telefono_encargado, observaciones = excluded.observaciones;
  end if;
  if (p ->> 'seccion_id') is not null then
    select * into s from gestor.secciones where id = (p ->> 'seccion_id')::bigint and institucion_id = v;
    if s.id is null then raise exception 'Ese salón no existe.'; end if;
    select * into m from gestor.matriculas where estudiante_id = r and ciclo_id = s.ciclo_id;
    if k is not null then
      select e.nombre into otro from gestor.matriculas x join gestor.estudiantes e on e.id = x.estudiante_id where x.seccion_id = s.id and x.clave = k and x.estudiante_id <> r;
      if otro is not null then raise exception 'La clave % de ese salón ya es de %.', k, otro; end if;
    end if;
    if m.id is null then
      insert into gestor.matriculas (institucion_id, ciclo_id, estudiante_id, seccion_id, clave) values (v, s.ciclo_id, r, s.id, coalesce(k, (select coalesce(max(clave), 0) + 1 from gestor.matriculas where seccion_id = s.id)));
      update gestor.estudiantes set estado = 'activo' where id = r and estado <> 'activo';
    else
      update gestor.matriculas set seccion_id = s.id, estado = coalesce(p ->> 'estado', estado),
        clave = case when k is not null then k when m.seccion_id <> s.id then (select coalesce(max(clave), 0) + 1 from gestor.matriculas where seccion_id = s.id) else null end where id = m.id;
      if m.seccion_id <> s.id then perform gestor.mover_notas(m.id, s.id); end if;
    end if;
  end if;
  return r;
end $$;

-- Claves en clase por orden alfabético. Con "solo_nuevos" respeta las que ya existen.
create function gestor.asignar_claves(p_seccion bigint, p_solo_nuevos boolean) returns integer language plpgsql volatile security definer set search_path = '' as $$
declare n int; base int := 0;
begin
  if not gestor.tiene_alguno('estudiantes.editar','ciclos.gestionar') and not (gestor.tiene('guia.claves') and p_seccion in (select gestor.mis_secciones_guia())) then raise exception 'No tienes permiso para esta acción.' using errcode = '42501'; end if;
  if not exists (select 1 from gestor.secciones where id = p_seccion and institucion_id = gestor.mi_institucion()) then raise exception 'Ese salón no existe.'; end if;
  if p_solo_nuevos then select coalesce(max(clave), 0) into base from gestor.matriculas where seccion_id = p_seccion;
  else update gestor.matriculas set clave = null where seccion_id = p_seccion and estado <> 'activo' and clave is not null; end if;
  with orden as (select m.id, base + row_number() over (order by gestor.sin_tildes(e.nombre)) as k from gestor.matriculas m join gestor.estudiantes e on e.id = m.estudiante_id
    where m.seccion_id = p_seccion and m.estado = 'activo' and (not p_solo_nuevos or m.clave is null))
  update gestor.matriculas m set clave = o.k from orden o where o.id = m.id and m.clave is distinct from o.k;
  get diagnostics n = row_count; return n;
end $$;

-- Carga desde Excel: valida fila por fila y devuelve qué pasó con cada una. Con p_probar no guarda nada.
create function gestor.importar_estudiantes(p_ciclo bigint, p_filas jsonb, p_probar boolean) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); f jsonb; i int := 0; sec bigint; est bigint; res jsonb := '[]'; msg text; ok boolean; existe boolean;
begin
  perform gestor.exigir('estudiantes.editar');
  if jsonb_array_length(p_filas) > 200 then raise exception 'Se importan hasta 200 filas por vez.'; end if;
  if not exists (select 1 from gestor.ciclos where id = p_ciclo and institucion_id = v) then raise exception 'Ese ciclo no existe.'; end if;
  for f in select * from jsonb_array_elements(p_filas) loop
    i := i + 1; ok := true; existe := false;
    begin
      if coalesce(trim(f ->> 'codigo'), '') = '' or coalesce(trim(f ->> 'nombre'), '') = '' then raise exception 'Falta el código o el nombre'; end if;
      if upper(trim(f ->> 'codigo')) !~ '^[A-Z0-9-]{3,20}$' then raise exception 'Código no válido'; end if;
      select s.id into sec from gestor.secciones s join gestor.grados g on g.id = s.grado_id where s.ciclo_id = p_ciclo and gestor.sin_tildes(g.nombre || ' ' || s.letra) = gestor.sin_tildes(f ->> 'salon');
      if sec is null then raise exception 'No existe el salón "%" en este ciclo', coalesce(f ->> 'salon', ''); end if;
      select id into est from gestor.estudiantes where institucion_id = v and codigo = upper(trim(f ->> 'codigo'));
      existe := est is not null;
      if existe and exists (select 1 from gestor.matriculas where estudiante_id = est and ciclo_id = p_ciclo and seccion_id <> sec) then raise exception 'Ya está inscrito en otro salón de este ciclo'; end if;
      perform gestor.guardar_estudiante(jsonb_strip_nulls(jsonb_build_object('id', est, 'codigo', f ->> 'codigo', 'nombre', f ->> 'nombre', 'sexo', coalesce(nullif(upper(left(f ->> 'sexo', 1)), ''), (select sexo from gestor.estudiantes where id = est)), 'clave', nullif(f ->> 'clave', ''), 'seccion_id', sec,
        'datos', case when gestor.tiene('estudiantes.datos') and f ->> 'con_datos' = 'true' then coalesce((select jsonb_strip_nulls(to_jsonb(d)) from gestor.estudiante_datos d where d.estudiante_id = est), '{}') || jsonb_strip_nulls(f -> 'datos') end)));
      msg := case when existe then 'Actualiza datos' else 'Nuevo' end;
      if p_probar then raise exception using errcode = 'P0099', message = msg; end if;       -- deshace la prueba
    exception
      when sqlstate 'P0099' then msg := sqlerrm;
      when unique_violation then ok := false; msg := case when sqlerrm like '%dpi%' then 'Ese DPI ya pertenece a otro estudiante' else 'Dato repetido' end;
      when check_violation then ok := false; msg := case when sqlerrm like '%dpi%' then 'El DPI debe tener 13 números' when sqlerrm like '%sexo%' then 'Sexo: escribe F o M' when sqlerrm like '%clave%' then 'Clave no válida' else 'Dato no válido' end;
      when others then ok := false; msg := sqlerrm;
    end;
    res := res || jsonb_build_object('fila', i, 'ok', ok, 'mensaje', msg);
  end loop;
  return res;
end $$;

-- ============================================================================
-- 14. NOTAS
-- ============================================================================
create function gestor.guardar_notas(p_curso bigint, p_periodo bigint, p_notas jsonb) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); k gestor.cursos; p gestor.periodos; c bigint; dec smallint; n jsonb; mat bigint; val numeric; guardadas int := 0; borradas int := 0; x int;
begin
  select * into k from gestor.cursos where id = p_curso and institucion_id = v;
  select * into p from gestor.periodos where id = p_periodo and institucion_id = v;
  if k.id is null or p.id is null then raise exception 'Curso o bloque no válido.'; end if;
  if not (gestor.tiene('notas.todas') or (gestor.tiene('notas.ingresar') and k.docente_id = gestor.mi_personal())) then raise exception 'Este curso no está asignado a ti.' using errcode = '42501'; end if;
  select ciclo_id into c from gestor.secciones where id = k.seccion_id;
  if c <> p.ciclo_id then raise exception 'El bloque no es del mismo ciclo que el curso.'; end if;
  if not p.abierto or (p.cierra_el is not null and p.cierra_el < gestor.hoy()) then raise exception '% está cerrado: ya no se pueden ingresar notas.', p.nombre; end if;
  select decimales into dec from gestor.instituciones where id = v;
  for n in select * from jsonb_array_elements(p_notas) loop
    mat := (n ->> 'matricula_id')::bigint;
    if not exists (select 1 from gestor.matriculas where id = mat and seccion_id = k.seccion_id) then raise exception 'Hay un estudiante que no pertenece a este salón.'; end if;
    if nullif(n ->> 'valor', '') is null then
      delete from gestor.notas where matricula_id = mat and curso_id = p_curso and periodo_id = p_periodo;
      get diagnostics x = row_count; borradas := borradas + x;
    else
      val := (n ->> 'valor')::numeric;
      if val < 0 or val > 100 then raise exception 'Las notas van de 0 a 100.'; end if;
      if val <> round(val, dec) then raise exception 'Las notas llevan máximo % decimales.', dec; end if;
      insert into gestor.notas (institucion_id, matricula_id, curso_id, periodo_id, valor) values (v, mat, p_curso, p_periodo, val)
      on conflict (matricula_id, curso_id, periodo_id) do update set valor = excluded.valor where gestor.notas.valor <> excluded.valor;
      get diagnostics x = row_count; guardadas := guardadas + x;
    end if;
  end loop;
  return jsonb_build_object('guardadas', guardadas, 'borradas', borradas);
end $$;

-- Cuadro completo de un salón en una sola consulta (las reglas de notas siguen aplicando).
create function gestor.cuadro(p_seccion bigint, p_curso bigint default null) returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'seccion', (select to_jsonb(s) from gestor.v_secciones s where s.id = p_seccion),
    'periodos', (select coalesce(jsonb_agg(to_jsonb(p) order by p.numero), '[]') from gestor.periodos p join gestor.secciones s on s.ciclo_id = p.ciclo_id where s.id = p_seccion),
    'cursos', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre, 'descripcion', c.descripcion, 'docente', c.docente, 'docente_id', c.docente_id) order by c.orden, c.nombre), '[]') from gestor.v_cursos c where c.seccion_id = p_seccion and (p_curso is null or c.id = p_curso)),
    'alumnos', (select coalesce(jsonb_agg(jsonb_build_object('matricula_id', a.matricula_id, 'clave', a.clave, 'codigo', a.codigo, 'nombre', a.nombre, 'estado', a.estado) order by a.clave nulls last, a.nombre), '[]') from gestor.v_alumnos a where a.seccion_id = p_seccion),
    'notas', (select coalesce(jsonb_agg(jsonb_build_array(n.matricula_id, n.curso_id, n.periodo_id, n.valor)), '[]') from gestor.notas n join gestor.cursos c on c.id = n.curso_id where c.seccion_id = p_seccion and (p_curso is null or c.id = p_curso)),
    'adecuaciones', (select coalesce(jsonb_agg(jsonb_build_object('matricula_id', x.matricula_id, 'tipo', x.tipo, 'detalle', x.detalle)), '[]') from gestor.v_adecuaciones x where x.seccion_id = p_seccion)) $$;

create function gestor.resultados(p_seccion bigint) returns table (matricula_id bigint, cursos int, ganados int, perdidos int, incompletos int, promedio numeric) language sql stable security definer set search_path = '' as $$
  with inst as (select i.* from gestor.instituciones i join gestor.secciones s on s.institucion_id = i.id where s.id = p_seccion),
  bloques as (select count(*) n from gestor.periodos p join gestor.secciones s on s.ciclo_id = p.ciclo_id where s.id = p_seccion and not p.es_recuperacion),
  x as (select m.id mat, c.id cur, count(n.valor) filter (where not p.es_recuperacion) hechas, avg(n.valor) filter (where not p.es_recuperacion) prom, max(n.valor) filter (where p.es_recuperacion) rec
    from gestor.matriculas m join gestor.cursos c on c.seccion_id = m.seccion_id left join gestor.notas n on n.matricula_id = m.id and n.curso_id = c.id left join gestor.periodos p on p.id = n.periodo_id
    where m.seccion_id = p_seccion group by 1, 2)
  select mat, count(*)::int, count(*) filter (where round(prom, inst.decimales) >= inst.nota_minima or rec >= inst.nota_minima)::int,
    count(*) filter (where hechas > 0 and round(prom, inst.decimales) < inst.nota_minima and coalesce(rec, 0) < inst.nota_minima)::int, count(*) filter (where hechas < bloques.n)::int, round(avg(prom), 2)
  from x, inst, bloques group by mat $$;

create function gestor.sugerir_promocion(p_seccion bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform gestor.exigir('ciclos.gestionar');
  return (select coalesce(jsonb_agg(jsonb_build_object('matricula_id', a.matricula_id, 'estudiante_id', a.estudiante_id, 'codigo', a.codigo, 'nombre', a.nombre, 'clave', a.clave, 'estado', a.estado, 'resultado', a.resultado,
      'cursos', r.cursos, 'ganados', r.ganados, 'perdidos', r.perdidos, 'incompletos', r.incompletos, 'promedio', r.promedio) order by a.nombre), '[]')
    from gestor.v_alumnos a left join gestor.resultados(p_seccion) r on r.matricula_id = a.matricula_id where a.seccion_id = p_seccion and a.institucion_id = gestor.mi_institucion());
end $$;

-- Pasa estudiantes a otro ciclo. Cada uno lleva su resultado y su salón de destino (o ninguno si egresa o se retira).
create function gestor.promover(p_ciclo_destino bigint, p_lista jsonb) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); d gestor.ciclos; x jsonb; m gestor.matriculas; r text; s bigint; n int := 0; eg int := 0; ya int := 0; secs bigint[] := '{}';
begin
  perform gestor.exigir('ciclos.gestionar');
  select * into d from gestor.ciclos where id = p_ciclo_destino and institucion_id = v;
  if d.id is null or d.estado = 'cerrado' then raise exception 'El ciclo de destino no existe o está cerrado.'; end if;
  for x in select * from jsonb_array_elements(p_lista) loop
    select * into m from gestor.matriculas where id = (x ->> 'matricula_id')::bigint and institucion_id = v;
    if m.id is null or m.ciclo_id = d.id then raise exception 'Hay un estudiante que no es válido para la promoción.'; end if;
    r := x ->> 'resultado'; s := (x ->> 'seccion_id')::bigint;
    if r not in ('promovido','no_promovido','egresado','retirado') then raise exception 'Resultado no válido.'; end if;
    if r in ('promovido','no_promovido') and not exists (select 1 from gestor.secciones where id = s and ciclo_id = d.id and institucion_id = v) then raise exception 'Falta el salón de destino de un estudiante.'; end if;
    perform gestor.activar_modo_sistema(true);                     -- el ciclo de origen puede estar cerrado
    update gestor.matriculas set resultado = r where id = m.id;
    perform gestor.activar_modo_sistema(false);
    if r in ('egresado','retirado') then
      update gestor.estudiantes set estado = r where id = m.estudiante_id; eg := eg + 1;
    else
      insert into gestor.matriculas (institucion_id, ciclo_id, estudiante_id, seccion_id) values (v, d.id, m.estudiante_id, s) on conflict (ciclo_id, estudiante_id) do nothing;
      if found then n := n + 1; secs := secs || s; else ya := ya + 1; end if;
      update gestor.estudiantes set estado = 'activo' where id = m.estudiante_id and estado <> 'activo';
    end if;
  end loop;
  foreach s in array array(select distinct unnest(secs)) loop perform gestor.asignar_claves(s, true); end loop;
  return jsonb_build_object('inscritos', n, 'ya_estaban', ya, 'no_continuan', eg);
end $$;
