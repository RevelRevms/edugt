
-- ============================================================================
-- 21. IMPORTAR DEL SISTEMA ANTERIOR (respaldo .sql de phpMyAdmin leído por la página)
--     Se puede repetir: recuerda qué ya importó y no duplica.
-- ============================================================================
create function gestor.ant(p_tabla text, p_id text) returns bigint language sql stable security definer set search_path = '' as $$
  select nuevo from gestor.mapa_anterior where institucion_id = gestor.mi_institucion() and tabla = p_tabla and anterior = p_id $$;

create function gestor.importar_anterior(p_ciclo bigint, p_tabla text, p_filas jsonb) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v bigint := gestor.mi_institucion(); f jsonb; n int := 0; om int := 0; errs jsonb := '[]'; id_ant text; r bigint; q bigint; s bigint; mat bigint; pal text; t text; anio int; z text; quien text; per bigint; val numeric;
  jm bigint; jv bigint;
begin
  perform gestor.exigir('respaldo.usar');
  if not gestor.es_admin() then raise exception 'Solo un administrador puede importar.' using errcode = '42501'; end if;
  if jsonb_array_length(p_filas) > 500 then raise exception 'Máximo 500 filas por vez.'; end if;
  select c.anio into anio from gestor.ciclos c where c.id = p_ciclo and c.institucion_id = v and c.estado <> 'cerrado';
  if anio is null then raise exception 'Elige un ciclo abierto para importar.'; end if;
  select zona into z from gestor.instituciones where id = v;
  select id into jm from gestor.jornadas where institucion_id = v and gestor.sin_tildes(nombre) like 'matutina%' limit 1;
  select id into jv from gestor.jornadas where institucion_id = v and gestor.sin_tildes(nombre) like 'vespertina%' limit 1;
  perform gestor.activar_modo_sistema(true);

  for f in select * from jsonb_array_elements(p_filas) loop
    begin
      r := null;
      if p_tabla = 'niveles' then
        t := trim(f ->> 'descripcion');
        select id into r from gestor.niveles where institucion_id = v and gestor.sin_tildes(nombre) = gestor.sin_tildes(t);
        if r is null then insert into gestor.niveles (institucion_id, nombre, orden) values (v, t, (f ->> 'id_nivel')::int) returning id into r; end if;
        id_ant := f ->> 'id_nivel';

      elsif p_tabla = 'docentes' then
        id_ant := f ->> 'id'; r := gestor.ant('docentes', id_ant); t := regexp_replace(trim(f ->> 'nombre'), '\s+', ' ', 'g');
        if r is null then select id into r from gestor.personal where institucion_id = v and gestor.sin_tildes(nombre) = gestor.sin_tildes(t) limit 1; end if;
        if r is null then
          insert into gestor.personal (institucion_id, nombre, especialidad, nivel_id, usuario_sugerido, marca_asistencia, activo)
          values (v, t, nullif(nullif(trim(f ->> 'especialidad'), ''), '-'), gestor.ant('niveles', f ->> 'id_nivel'), nullif(gestor.normalizar_usuario(f ->> 'usuario'), ''), coalesce((f ->> 'marca')::boolean, true), coalesce((f ->> 'activo')::boolean, true)) returning id into r;
          insert into gestor.personal_datos (personal_id, institucion_id, telefono) values (r, v, nullif(regexp_replace(coalesce(f ->> 'contacto', ''), '[^0-9 +]', '', 'g'), '')) on conflict do nothing;
          -- las claves del sistema anterior no se traen: estuvieron expuestas en internet. Cada quien crea su PIN del kiosco.
        end if;

      elsif p_tabla = 'grados' then
        id_ant := f ->> 'id'; t := regexp_replace(trim(f ->> 'nombre_grado'), '\s+', ' ', 'g'); pal := split_part(gestor.sin_tildes(t), ' ', 1);
        select id into q from gestor.grados where institucion_id = v and gestor.sin_tildes(nombre) = gestor.sin_tildes(t);
        if q is null then
          insert into gestor.grados (institucion_id, nivel_id, nombre, orden) values (v, coalesce(gestor.ant('niveles', f ->> 'id_nivel'), (select id from gestor.niveles where institucion_id = v order by orden limit 1)), t,
            coalesce(array_position(array['primero','segundo','tercero','cuarto','quinto','sexto'], pal), 9) * 10) returning id into q;
        end if;
        select id into r from gestor.secciones where ciclo_id = p_ciclo and grado_id = q and letra = upper(trim(coalesce(nullif(f ->> 'seccion', ''), 'A')));
        if r is null then
          insert into gestor.secciones (institucion_id, ciclo_id, grado_id, letra, jornada_id, coordinador_id) values (v, p_ciclo, q, upper(trim(coalesce(nullif(f ->> 'seccion', ''), 'A'))), jv, gestor.ant('docentes', f ->> 'coordinador_id')) returning id into r;
        end if;
        if gestor.ant('docentes', f ->> 'maestro_guia_id') is not null then
          insert into gestor.seccion_guias (seccion_id, personal_id, institucion_id) values (r, gestor.ant('docentes', f ->> 'maestro_guia_id'), v) on conflict do nothing;
        end if;

      elsif p_tabla = 'estudiantes' then
        id_ant := trim(f ->> 'codigo_estudiante'); t := upper(id_ant);
        select id into r from gestor.estudiantes where institucion_id = v and codigo = t;
        if r is null then insert into gestor.estudiantes (institucion_id, codigo, nombre) values (v, t, regexp_replace(trim(f ->> 'nombre'), '\s+', ' ', 'g')) returning id into r; end if;
        s := gestor.ant('grados', f ->> 'grado');
        if s is null then raise exception 'sin grado'; end if;
        insert into gestor.matriculas (institucion_id, ciclo_id, estudiante_id, seccion_id) values (v, p_ciclo, r, s) on conflict (ciclo_id, estudiante_id) do nothing;

      elsif p_tabla = 'bloques_config' then
        id_ant := null; r := 0;
        update gestor.periodos set abierto = (f ->> 'habilitado') = '1' where ciclo_id = p_ciclo and ((f ->> 'bloque' ~ '^[1-4]$' and numero::text = f ->> 'bloque' and not es_recuperacion) or (f ->> 'bloque' = 'R' and es_recuperacion));

      elsif p_tabla = 'cursos' then
        id_ant := f ->> 'id'; s := gestor.ant('grados', f ->> 'grado_id'); t := regexp_replace(trim(f ->> 'nombre_curso'), '\s+', ' ', 'g');
        if s is null then raise exception 'sin grado'; end if;
        select id into r from gestor.cursos where seccion_id = s and nombre = t;
        if r is null then insert into gestor.cursos (institucion_id, seccion_id, nombre, descripcion, docente_id) values (v, s, t, nullif(trim(f ->> 'descripcion'), ''), gestor.ant('docentes', f ->> 'docente_id')) returning id into r; end if;

      elsif p_tabla = 'faltas' then
        id_ant := f ->> 'id_falta'; t := trim(f ->> 'descripcion');
        select id into r from gestor.faltas where institucion_id = v and descripcion = t;
        if r is null then insert into gestor.faltas (institucion_id, descripcion) values (v, t) returning id into r; end if;

      elsif p_tabla = 'recompensas' then
        id_ant := f ->> 'id'; t := trim(f ->> 'nombre');
        select id into r from gestor.recompensas where institucion_id = v and nombre = t;
        if r is null then insert into gestor.recompensas (institucion_id, nombre, puntos, activa) values (v, t, (f ->> 'puntos_requeridos')::int, coalesce(f ->> 'activa', '1') = '1') returning id into r; end if;

      elsif p_tabla in ('permisosasistenciadocentes','asistenciadocentes') then
        per := gestor.ant('docentes', f ->> 'id_docente');
        if per is null then raise exception 'docente no encontrado'; end if;
        t := upper(coalesce(f ->> 'tipo', f ->> 'asistencia', '')); t := case when t like 'SUSPENSI%' then 'SUSPENSIÓN' when t in ('IGSS','PERMISO','AUSENTE','LLEGADA TARDE','ASUETO','LABORAL','FIN DE SEMANA') then t else 'PERMISO' end;
        if p_tabla = 'asistenciadocentes' then
          id_ant := f ->> 'idasistencia';
          insert into gestor.asistencias_personal (institucion_id, personal_id, fecha, hora, estado, origen) values (v, per, (f ->> 'fecha')::date, nullif(f ->> 'hora', '')::time, t, 'importado') on conflict (personal_id, fecha) do nothing;
          r := 0;
        else
          id_ant := f ->> 'id_permiso'; r := gestor.ant(p_tabla, id_ant);
          if r is null then insert into gestor.permisos_personal (institucion_id, personal_id, desde, hasta, tipo, estado, revisado_por, autor) values (v, per, (f ->> 'fecha')::date, (f ->> 'fecha')::date, t, 'aprobado', 'Sistema anterior', (select nombre from gestor.personal where id = per)) returning id into r; end if;
        end if;

      else                                                          -- todo lo que depende de un estudiante matriculado en este ciclo
        select m.id, m.seccion_id into mat, s from gestor.matriculas m join gestor.estudiantes e on e.id = m.estudiante_id where m.ciclo_id = p_ciclo and e.institucion_id = v and e.codigo = upper(trim(coalesce(f ->> 'codigo_estudiante', f ->> 'estudiante_id')));
        if mat is null then raise exception 'estudiante no matriculado en este ciclo'; end if;
        select nombre into quien from gestor.personal where id = gestor.ant('docentes', coalesce(f ->> 'docente_id', f ->> 'id_docente'));

        if p_tabla = 'notas' then
          id_ant := null; r := 0;
          if (f ->> 'anio_lectivo')::int <> anio then raise exception 'nota de otro año'; end if;
          if coalesce(f ->> 'estado', 'activo') = 'activo' then
            q := gestor.ant('cursos', f ->> 'curso_id');
            if q is null then raise exception 'curso no encontrado'; end if;
            if (select seccion_id from gestor.cursos where id = q) <> s then raise exception 'el curso no es del salón del estudiante'; end if;
            for per, val in select p.id, case when p.es_recuperacion then coalesce((f ->> 'nota_recuperacion')::numeric, (f ->> 'calificacion')::numeric) else (f ->> 'calificacion')::numeric end
              from gestor.periodos p where p.ciclo_id = p_ciclo and ((not p.es_recuperacion and p.numero = (f ->> 'bimestre')::int and (f ->> 'bimestre')::int < 5) or (p.es_recuperacion and (f ->> 'nota_recuperacion' is not null or (f ->> 'bimestre')::int = 5))) loop
              insert into gestor.notas (institucion_id, matricula_id, curso_id, periodo_id, valor, autor, creado) values (v, mat, q, per, val, quien, coalesce((f ->> 'fecha_registro')::timestamp at time zone z, now())) on conflict (matricula_id, curso_id, periodo_id) do nothing;
              update gestor.instituciones set decimales = greatest(decimales, case when val = round(val) then 0 when val = round(val, 1) then 1 else 2 end) where id = v and decimales < 2;
            end loop;
          end if;
        elsif p_tabla in ('asistenciaestudiantes','asistenciaestudiantesjm') then
          id_ant := null; r := 0;
          insert into gestor.asistencias (institucion_id, matricula_id, jornada_id, fecha, estado, metodo, autor) values (v, mat, case when p_tabla = 'asistenciaestudiantes' then jv else jm end, (f ->> 'fecha')::date, upper(f ->> 'asistencia'), 'importado', quien)
          on conflict (matricula_id, jornada_id, fecha) do update set estado = excluded.estado where gestor.asistencias.metodo = 'importado';
        elsif p_tabla = 'sanciones' then
          id_ant := f ->> 'id_sancion'; r := gestor.ant(p_tabla, id_ant);
          if r is null then insert into gestor.sanciones (institucion_id, matricula_id, fecha, descripcion, autor) values (v, mat, (f ->> 'fecha_creacion')::date, nullif(trim(f ->> 'descripcion'), ''), quien) returning id into r; end if;
        elsif p_tabla = 'incidencias' then
          id_ant := f ->> 'id'; r := gestor.ant(p_tabla, id_ant);
          if r is null then insert into gestor.incidencias (institucion_id, matricula_id, fecha, falta_id, observaciones, sancion_id, autor) values (v, mat, (f ->> 'fecha')::date, gestor.ant('faltas', f ->> 'tipo_falta'), nullif(trim(f ->> 'observaciones'), ''), gestor.ant('sanciones', f ->> 'sancion'), quien) returning id into r; end if;
        elsif p_tabla = 'permisosautorizados' then
          id_ant := f ->> 'id'; r := gestor.ant(p_tabla, id_ant);
          if r is null then insert into gestor.permisos_estudiantes (institucion_id, matricula_id, desde, hasta, descripcion, autor) values (v, mat, (f ->> 'fecha')::date, (f ->> 'fecha')::date, coalesce(nullif(trim(coalesce(f ->> 'descripción', f ->> 'descripcion')), ''), 'Sin descripción'), quien) returning id into r; end if;
        elsif p_tabla = 'adecuaciones_curriculares' then
          id_ant := f ->> 'id'; r := gestor.ant(p_tabla, id_ant);
          if r is null then insert into gestor.adecuaciones (institucion_id, matricula_id, tipo, detalle) values (v, mat, f ->> 'tipo_adecuacion', nullif(trim(f ->> 'observaciones'), '')) returning id into r; end if;
        elsif p_tabla = 'meritos' then
          id_ant := f ->> 'id'; r := gestor.ant(p_tabla, id_ant);
          if r is null then
            t := case f ->> 'tipo_merito' when 'conducta' then 'Conducta positiva' when 'colaboracion' then 'Colaboración' when 'participacion' then 'Participación' when 'compromiso' then 'Compromiso' when 'tareas' then 'Tareas a tiempo' else 'Otro mérito' end;
            insert into gestor.meritos (institucion_id, matricula_id, tipo_id, puntos, autor, creado) values (v, mat, (select id from gestor.tipos_merito where institucion_id = v and nombre = t), (f ->> 'puntos')::int, quien, (f ->> 'fecha_hora')::timestamp at time zone z) returning id into r;
          end if;
        elsif p_tabla = 'canjes' then
          id_ant := f ->> 'id'; r := gestor.ant(p_tabla, id_ant);
          if r is null then
            q := gestor.ant('recompensas', f ->> 'id_recompensa');
            insert into gestor.canjes (institucion_id, matricula_id, recompensa_id, puntos, motivo, creado) values (v, mat, q, (f ->> 'puntos_usados')::int, coalesce((select nombre from gestor.recompensas where id = q), 'Reinicio de bloque'), (f ->> 'fecha_canje')::timestamp at time zone z) returning id into r;
          end if;
        else raise exception 'Tabla no reconocida'; end if;
      end if;
      if id_ant is not null and r is not null and r > 0 then insert into gestor.mapa_anterior values (v, p_tabla, id_ant, r) on conflict (institucion_id, tabla, anterior) do update set nuevo = excluded.nuevo; end if;
      n := n + 1;
    exception when others then
      om := om + 1;
      if jsonb_array_length(errs) < 8 then errs := errs || to_jsonb(coalesce(f ->> 'nombre', f ->> 'nombre_curso', f ->> 'codigo_estudiante', f ->> 'id', '?') || ': ' || sqlerrm); end if;
    end;
  end loop;
  perform gestor.activar_modo_sistema(false);
  return jsonb_build_object('importadas', n, 'omitidas', om, 'errores', errs);
end $$;

-- Después de importar: encadena los grados (Primero → Segundo…) y pone claves alfabéticas donde falten.
create function gestor.finalizar_importacion(p_ciclo bigint) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v bigint := gestor.mi_institucion(); s record; ord text[] := array['primero','segundo','tercero','cuarto','quinto','sexto']; n int := 0; k int := 0;
begin
  perform gestor.exigir('respaldo.usar');
  update gestor.grados g set siguiente_id = d.id from gestor.grados d where g.institucion_id = v and d.institucion_id = v and g.siguiente_id is null and g.id <> d.id
    and array_position(ord, split_part(gestor.sin_tildes(d.nombre), ' ', 1)) = array_position(ord, split_part(gestor.sin_tildes(g.nombre), ' ', 1)) + 1
    and substr(gestor.sin_tildes(d.nombre), length(split_part(d.nombre, ' ', 1)) + 1) = substr(gestor.sin_tildes(g.nombre), length(split_part(g.nombre, ' ', 1)) + 1);
  get diagnostics n = row_count;
  for s in select x.id from gestor.secciones x where x.ciclo_id = p_ciclo and x.institucion_id = v and exists (select 1 from gestor.matriculas m where m.seccion_id = x.id and m.clave is null) loop
    k := k + gestor.asignar_claves(s.id, true);
  end loop;
  insert into gestor.bitacora (institucion_id, perfil_id, usuario, accion, tabla, registro) values (v, auth.uid(), (select nombre from gestor.perfiles where id = auth.uid()), 'Importó', 'sistema anterior', (select nombre from gestor.ciclos where id = p_ciclo));
  return jsonb_build_object('grados_encadenados', n, 'claves', k);
end $$;

-- ============================================================================
-- 22. ARCHIVOS (Storage)
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('gestor', 'gestor', false, 3145728, array['image/jpeg','image/png','image/webp','application/pdf']),
  ('gestor-publico', 'gestor-publico', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Rutas: institución/permisos-estudiantes/archivo  ·  institución/permisos-personal/cuenta/archivo  ·  (público) institución/logo…
create function gestor.puede_archivo(p_bucket text, p_ruta text, p_accion text) returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when p_bucket = 'gestor-publico' then gestor.es_superadmin() or (split_part(p_ruta, '/', 1) = gestor.mi_institucion()::text and gestor.tiene('institucion.editar'))
    when p_bucket <> 'gestor' or split_part(p_ruta, '/', 1) is distinct from gestor.mi_institucion()::text then false
    when split_part(p_ruta, '/', 2) = 'permisos-estudiantes' then gestor.tiene(case p_accion when 'leer' then 'permisos_estudiante.ver' else 'permisos_estudiante.registrar' end)
    when split_part(p_ruta, '/', 2) = 'permisos-personal' then gestor.tiene('permisos_docente.gestionar') or (split_part(p_ruta, '/', 3) = auth.uid()::text and gestor.tiene('permisos_docente.propios'))
    else false end $$;
create policy gestor_leer on storage.objects for select to authenticated using (bucket_id in ('gestor','gestor-publico') and gestor.puede_archivo(bucket_id, name, 'leer'));
create policy gestor_subir on storage.objects for insert to authenticated with check (bucket_id in ('gestor','gestor-publico') and gestor.puede_archivo(bucket_id, name, 'subir'));
create policy gestor_borrar on storage.objects for delete to authenticated using (bucket_id in ('gestor','gestor-publico') and gestor.puede_archivo(bucket_id, name, 'borrar'));

-- ============================================================================
-- 23. CHAT (apagado por defecto). Guarda solo los últimos 30 días.
-- ============================================================================
create function gestor.tg_chat_limpiar() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from gestor.chat_mensajes where institucion_id = new.institucion_id and creado < now() - interval '30 days';
  return null;
end $$;
create trigger z_limpiar after insert on gestor.chat_mensajes for each row execute function gestor.tg_chat_limpiar();
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then execute 'alter publication supabase_realtime add table gestor.chat_mensajes'; end if;
end $$;

-- La página la consulta para avisar al administrador cuando falta ejecutar una actualización.
create function gestor.version_base() returns int language plpgsql immutable set search_path = '' as $$
begin
  return 8;
end $$;

-- ============================================================================
-- 24. ACCESO A LA API
--     Todo cerrado; se abre solo lo que la página necesita.
-- ============================================================================
revoke all on schema gestor from public;
grant usage on schema gestor to anon, authenticated, service_role;
revoke all on all tables in schema gestor from public, anon, authenticated;
revoke all on all functions in schema gestor from public, anon, authenticated;
alter default privileges in schema gestor revoke execute on functions from public;

grant all on all tables in schema gestor to service_role;
grant usage, select on all sequences in schema gestor to service_role;
grant execute on all functions in schema gestor to service_role;

grant select on all tables in schema gestor to authenticated;       -- las reglas RLS deciden qué filas
revoke select on gestor.personal_pin, gestor.mapa_anterior, gestor.comunicados_leidos, gestor.dispositivos, gestor.avisos_clase, gestor.avisos_config from authenticated;
do $$
declare p record;
begin                                                               -- escribir: solo donde existe una regla
  for p in select distinct tablename, cmd from pg_policies where schemaname = 'gestor' and cmd <> 'SELECT' loop
    execute format('grant %s on gestor.%I to authenticated', p.cmd, p.tablename);
  end loop;
end $$;

-- Lo único que se puede llamar sin haber entrado:
grant execute on function gestor.institucion_publica(text), gestor.registro_publico(text), gestor.solicitar_ingreso(text, jsonb), gestor.estado_solicitud(text, text, text) to anon, authenticated;
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as firma, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'gestor' and p.proname in (
    -- usadas por las reglas
    'es_superadmin','mi_institucion','mi_personal','tiene','tiene_alguno','es_base','es_admin','mis_secciones_guia','mis_cursos','mis_secciones','matriculas_de','hoy','puede_archivo',
    -- usadas por la página
    'mi_sesion','panel_inicio','marcar_leido','guardar_rol','eliminar_rol','asignar_roles','preparar_accesos','autorizar_cuenta','mi_ficha','guardar_mi_ficha','guardar_pin','guardar_personal',
    'crear_ciclo','estado_ciclo','eliminar_ciclo','guardar_seccion','guardar_estudiante','asignar_claves','importar_estudiantes','guardar_notas','cuadro','sugerir_promocion','promover',
    'guardar_asistencia','marcar_qr','asistencia_del_dia','reporte_asistencia','kiosco_lista','kiosco_marcar','guardar_asistencia_personal','reporte_personal','solicitar_permiso','revisar_permiso',
    'crear_sancion','registrar_merito','ranking_meritos','canjear','reiniciar_meritos','estadisticas','mi_portal','sa_instituciones','sa_guardar_institucion','sa_preparar_admin','respaldar','recuperar','importar_anterior','finalizar_importacion',
    'avance_bloques','cursos_desde_horario','reemplazar_docente','guardar_registro','revisar_solicitud','aprobar_solicitud','rechazar_solicitud','version_base','mis_avisos','guardar_dispositivo','quitar_dispositivo','probar_aviso','estado_avisos','probar_todos') loop
    execute format('grant execute on function %s to authenticated', f.firma);
  end loop;
end $$;

-- Avisos de cambio de clase: una tarea que revisa el horario cada minuto. Si el proyecto no permite estas extensiones,
-- lo demás se instala igual y Plataforma → Estado técnico lo indica.
do $$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  create extension if not exists pg_net with schema extensions;
  perform cron.schedule('gestor-avisos', '* * * * *', 'select gestor.tocar_avisos()');
exception when others then raise notice 'Avisos de clase sin programar: %', sqlerrm;
end $$;

notify pgrst, 'reload schema';
commit;
