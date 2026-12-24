-- ============================================================================
-- TIPOS DE FALTA SEGÚN LA NORMATIVA DE CONVIVENCIA DEL MINEDUC
-- Acuerdo Ministerial 01-2011 y sus reformas (1505-2013, 2718 y 3553-2019), artículos 29, 30 y 31.
--
-- Cómo usarlo: Supabase → SQL Editor → pega todo → Run.
--  - Carga 29 tipos con su gravedad, su artículo y una explicación para los docentes.
--  - No borra nada. Se puede repetir: los que ya tengan explicación se respetan como los hayas dejado.
--  - Para otra institución cambia el código de abajo y ejecútalo otra vez.
-- ============================================================================
begin;

alter table gestor.faltas add column if not exists explicacion text, add column if not exists articulo text, add column if not exists protocolo boolean not null default false;

do $$
declare
  codigo_institucion text := 'ined-saac';   -- ← el mismo que va en la dirección: ?i=ined-saac
  ocultar_los_demas boolean := false;       -- ← true: los tipos que ya tenías y no están aquí dejan de salir al registrar (no se borran)

  v bigint; f record; r bigint; ids bigint[] := '{}';
begin
  select id into v from gestor.instituciones where codigo = codigo_institucion;
  if v is null then raise exception 'No existe la institución "%". Códigos que hay: %', codigo_institucion, (select string_agg(codigo, ', ' order by codigo) from gestor.instituciones); end if;

  for f in select * from (values
    -- LEVES: las atiende el docente
    ('Llegar tarde al establecimiento o a un período', 'leve', 'Art. 29 f', false, 'Entra después de la hora, sin permiso ni justificación.'),
    ('Salir del aula sin permiso', 'leve', 'Art. 29 f', false, 'Deja la clase sin autorización del docente, pero sigue dentro del establecimiento. Si se va del establecimiento, usa «Faltar sin justificación».'),
    ('Interrumpir la clase', 'leve', 'Art. 29 c', false, 'Grita, juega o distrae tanto que la clase no avanza, dentro o fuera del aula. Una distracción pasajera se corrige sin registrarla.'),
    ('Usar el celular sin autorización', 'leve', 'Art. 29 e y art. 12', false, 'Lo usa en clase sin que el docente lo haya pedido. La normativa lo deja solo para emergencias: guardado, y con una carta firmada por los padres.'),
    ('Usar lenguaje vulgar', 'leve', 'Art. 29 d', false, 'Dice palabras soeces sin dirigirlas a nadie. Si son contra una persona, usa «Insultar, amenazar o faltar el respeto».'),
    ('Comer o beber en clase', 'leve', 'Art. 29 b', false, 'Come o bebe en clase o en otro lugar donde no está permitido.'),
    ('No portar el carné', 'leve', 'Art. 29 a y art. 7', false, 'No lo lleva visible dentro del establecimiento.'),
    ('Descuidar el uniforme o la presentación personal', 'leve', 'Art. 29 l y art. 14', false, 'No cumple el vestuario acordado. Antes de registrar, pregunta si es por falta de recursos. El traje y la identidad cultural nunca son falta.'),
    ('Usar mal laboratorios, equipo o instalaciones', 'leve', 'Art. 29 m', false, 'Usa computadoras, herramientas, canchas o sanitarios sin cuidado o para otra cosa, sin llegar a dañarlos.'),
    ('No devolver firmado un aviso a los padres', 'leve', 'Art. 29 i', false, 'No regresa firmada una nota, circular o citación, o la firma alguien que no es su encargado.'),
    ('Vender o recaudar dinero sin autorización', 'leve', 'Art. 29 h y j', false, 'Vende, rifa o pide dinero dentro del establecimiento sin permiso de la dirección.'),
    ('Manifestaciones de noviazgo', 'leve', 'Art. 29 o', false, 'Muestras de afecto de pareja dentro del establecimiento. Se corrige en privado y con respeto. Si alguno no quiere o hay presión, usa «Violencia o acoso sexual».'),
    -- GRAVES: pasan a la Comisión de Disciplina
    ('Faltar sin justificación', 'grave', 'Art. 30 d', false, 'Falta a clases o a una actividad programada, o se retira antes de la salida, y sus padres no lo justifican.'),
    ('Insultar, amenazar o faltar el respeto', 'grave', 'Art. 30 e', false, 'Ofende, amenaza o difama a un compañero, a un docente o a cualquier persona del establecimiento, de palabra, por escrito o en redes.'),
    ('Acoso escolar o ciberacoso', 'grave', 'Art. 30 l', false, 'Molesta, intimida, excluye o presiona a la misma persona una y otra vez, en persona o por mensajes y redes. Protege a quien lo sufre y no los enfrentes en público.'),
    ('Discriminar', 'grave', 'Art. 30 m', false, 'Rechaza o trata mal a alguien por su origen, idioma, traje, religión, sexo, discapacidad o situación económica.'),
    ('Copiar o hacer trampa en una evaluación', 'grave', 'Art. 30 c', false, 'Copia, pasa respuestas, usa material no permitido o entrega como suyo un trabajo ajeno que se evalúa.'),
    ('Dañar mobiliario, equipo o paredes', 'grave', 'Art. 30 a', false, 'Raya, rompe o descompone algo que se puede reparar. Sus padres responden por la reparación.'),
    ('Hurtar o robar', 'grave', 'Art. 30 f', false, 'Toma dinero o cosas de otra persona o del establecimiento. Anota los hechos; no acuses sin confirmarlo.'),
    ('Llevar material violento o pornográfico', 'grave', 'Art. 30 b y art. 16', false, 'Lleva, muestra o comparte material pornográfico o que incita a la violencia. Si aparece un menor de edad, no lo guardes ni lo reenvíes: avisa de inmediato a la dirección.'),
    ('Escribir o dibujar vulgaridades', 'grave', 'Art. 30 h', false, 'Hace o difunde mensajes y dibujos vulgares en paredes, cuadernos, sanitarios o redes.'),
    ('Quemar cohetes sin autorización', 'grave', 'Art. 30 g', false, 'Quema cohetes u otra pirotecnia sin permiso de la dirección.'),
    -- MUY GRAVES: la normativa las llama faltas que ameritan suspensión temporal
    ('Agredir físicamente o pelear', 'muy grave', 'Art. 31 a', false, 'Golpea a alguien o participa en una pelea. Primero sepáralos, atiende a quien esté lastimado y avisa a la dirección.'),
    ('Violencia o acoso sexual', 'muy grave', 'Art. 31 a', true, 'Tocamientos, propuestas, presión o difusión de contenido íntimo, en persona o en línea. Avisa de inmediato a la dirección, cuida la identidad de la víctima y no la interrogues.'),
    ('Portar armas u objetos para dañar', 'muy grave', 'Art. 31 g y art. 15', true, 'Lleva un arma u otro objeto hecho para lastimar. No se lo quites por la fuerza: aleja a los demás y avisa a la dirección.'),
    ('Vender o consumir alcohol, cigarros o drogas', 'muy grave', 'Art. 31 c y art. 16', true, 'Lleva, ofrece, vende o consume alcohol, cigarros, vapeadores o drogas. Si se siente mal, lo primero es la atención médica.'),
    ('Destruir bienes o vandalismo', 'muy grave', 'Art. 31 b', false, 'Destruye instalaciones, equipo o bienes, o causa un daño mayor.'),
    ('Falsificar documentos', 'muy grave', 'Art. 31 h', false, 'Altera o inventa constancias, certificados, notas u otros documentos.'),
    ('Extorsión u otro posible delito', 'muy grave', 'Art. 31 d', true, 'Extorsiona o comete otro hecho que puede ser delito, dentro o fuera del establecimiento. No lo investigues por tu cuenta: avisa a la dirección para que se denuncie si corresponde.')
  ) x(descripcion, gravedad, articulo, protocolo, explicacion) loop
    r := null; select id into r from gestor.faltas where institucion_id = v and lower(trim(descripcion)) = lower(f.descripcion) limit 1;
    if r is null then
      insert into gestor.faltas (institucion_id, descripcion, gravedad, articulo, protocolo, explicacion) values (v, f.descripcion, f.gravedad, f.articulo, f.protocolo, f.explicacion) returning id into r;
    else
      update gestor.faltas set descripcion = f.descripcion, gravedad = f.gravedad, articulo = f.articulo, protocolo = f.protocolo, explicacion = f.explicacion where id = r and explicacion is null;
    end if;
    ids := ids || r;
  end loop;
  if ocultar_los_demas then update gestor.faltas set activa = false where institucion_id = v and activa and id <> all (ids); end if;
end $$;

notify pgrst, 'reload schema';
commit;

select i.nombre as institucion, f.gravedad, count(*) as tipos, count(*) filter (where f.activa) as en_uso
from gestor.faltas f join gestor.instituciones i on i.id = f.institucion_id
group by i.nombre, f.gravedad order by i.nombre, array_position(array['leve','grave','muy grave'], f.gravedad);
