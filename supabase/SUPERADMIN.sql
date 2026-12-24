-- Convierte tu usuario en superadministrador.
-- Antes: Authentication → Users → Add user → Create new user, con tu correo real, una contraseña segura y "Auto Confirm User" marcado.
-- Después cambia TU-CORREO aquí abajo y ejecuta esto en el SQL Editor.
do $$
declare correo text := 'TU-CORREO'; u uuid;
begin
  select id into u from auth.users where lower(email) = lower(trim(correo));
  if u is null then raise exception 'No existe un usuario con el correo %. Créalo primero en Authentication → Users.', correo; end if;
  if exists (select 1 from gestor.perfiles where id = u and tipo <> 'superadmin') then raise exception 'Ese correo ya es de una cuenta de una institución. Usa otro.'; end if;
  insert into gestor.perfiles (id, tipo, usuario, nombre, debe_cambiar_clave) values (u, 'superadmin', lower(trim(correo)), 'Wilver', false)
  on conflict (id) do update set activo = true;
end $$;
