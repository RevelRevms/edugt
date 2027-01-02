/* Entrada, menú, rutas y arranque. */
(function () {
  const { h, $, $$, i } = G;
  const app = $('#app');
  const GRUPOS = ['', 'Estudiantes', 'Notas', 'Laboratorios', 'Asistencia', 'Disciplina', 'Méritos', 'Personal', 'Organización', 'Administración'];
  G.vistas = G.vistas || {};

  const param = new URLSearchParams(location.search).get('i');
  G.codigo = (param || G.leerLocal('institucion', '') || '').toLowerCase().trim();
  if (param) G.guardarLocal('institucion', G.codigo);

  // Aspecto del fondo y de los paneles, a gusto de cada institución (Institución → Apariencia). Todo en porcentaje, salvo el difuminado.
  G.ASPECTO = { velo: 42, difuminado: 0, intensidad: 100, panel: 8 };
  G.aplicarAspecto = a => {
    const r = document.documentElement, p = (n, v) => r.style.setProperty(n, v); a = { ...G.ASPECTO, ...a };
    p('--fx-velo', a.velo / 100); p('--fx-foto', a.difuminado || a.intensidad !== 100 ? `blur(${a.difuminado}px) saturate(${a.intensidad}%)` : 'none'); p('--fx-borde', `-${a.difuminado * 2}px`); p('--panel', 1 - a.panel / 100); p('--panel-fx', a.panel ? 'blur(12px)' : 'none');
    r.classList.toggle('fondo-claro', a.velo > 60); r.classList.toggle('panel-fino', a.panel > 12);
  };
  // La entrada todavía no conoce la configuración: usa la última que se vio en este equipo
  G.aspecto = inst => { const k = 'aspecto-' + (inst?.codigo || G.codigo); if (inst?.config) G.guardarLocal(k, inst.config.aspecto || null); G.aplicarAspecto(inst?.config?.aspecto || G.leerLocal(k, null) || {}); };

  let fotoMedida = '';
  function vestir(inst) { // color, logo y fondo de la institución
    const color = G.leerLocal('color', null) && G.ses?.tipo === 'personal' ? G.leerLocal('color') : inst?.color || '#005f99';
    if (/^#[0-9a-f]{6}$/i.test(color)) { document.documentElement.style.setProperty('--marca', color); $('meta[name=theme-color]').content = color; }
    G.aspecto(inst); if (inst || G.codigo === 'plataforma') G.prepararApp(inst || { codigo: 'plataforma', nombre: 'Plataforma', nombre_corto: 'Plataforma' });
    const f = G.publico(inst?.fondo); $('#foto').style.backgroundImage = f ? `url("${encodeURI(f)}")` : `linear-gradient(115deg, ${color}, #7db9d8)`; document.title = inst?.nombre_corto || inst?.nombre || 'Gestor escolar';
    // Con una foto oscura (o sin foto) las tarjetas de vidrio se aclaran para que el texto se lea
    const oscura = v => document.documentElement.classList.toggle('foto-oscura', v); if (!f) { fotoMedida = ''; return oscura(true); } if (f === fotoMedida) return; fotoMedida = f; oscura(false);
    const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 24, 24); const p = x.getImageData(0, 0, 24, 24).data; let t = 0; for (let k = 0; k < p.length; k += 4) t += .2126 * p[k] + .7152 * p[k + 1] + .0722 * p[k + 2]; oscura(t / 576 < 105); } catch { /* se queda el vidrio normal */ } }; im.src = f;
  }

  G.vestir = vestir;

  // ---------- Entrada ----------
  async function entrada(mensaje) {
    G.chat.quitar(); G.ses = null; G.ciclo = null; G.olvidar(); document.body.className = '';
    if (!G.configurado) return G.pintar(app, h`<div class="entrada"><div class="entrada-caja"><img src="images/logo.png" alt="">${G.tecnico() || /^(localhost|127\.)/.test(location.hostname) ? h`<h1>Falta un paso</h1><p>Abre el archivo <b>js/config.js</b> y escribe la dirección y la llave publishable de tu proyecto de Supabase. La guía de instalación explica dónde están.</p>` : h`<h1>El sistema no está disponible</h1><p>Avisa a la administración de tu institución.</p>`}</div></div>`);
    const plataforma = G.codigo === 'plataforma'; let inst = null, err = mensaje;
    if (G.codigo && !plataforma) { try { inst = await G.rpc('institucion_publica', { p_codigo: G.codigo }); if (!inst) err = err || `No existe una institución con el código “${G.codigo}”.`; } catch (e) { err = e.message; } }
    vestir(inst); const conocida = inst || plataforma;
    if (location.hash === '#/registro' && inst) { if (inst.registro) return G.registro(app, inst); err = err || 'El registro de nuevo ingreso está cerrado.'; } const aviso = inst && !err ? await G.miSolicitud() : '';
    G.pintar(app, h`<div class="entrada"><div class="entrada-caja"><img src="${G.publico(inst?.logo) || 'images/logo.png'}" alt="">
      <h1>${plataforma ? 'Plataforma' : inst ? inst.nombre_corto || inst.nombre : 'Gestor escolar'}</h1><p class="lugar">${plataforma ? 'Administración de instituciones' : inst ? inst.lugar || inst.lema || '' : 'Escribe el código de tu institución'}</p>
      ${aviso}<form id="f-entrar" novalidate>
        ${conocida ? '' : G.campo({ n: 'codigo', t: 'Código de la institución', req: true, valor: '', autocapitalize: 'none', ayuda: 'Está en el enlace o en la hoja que te dieron.' })}
        ${conocida ? h`${G.campo({ n: 'usuario', t: plataforma ? 'Correo' : 'Usuario', req: true, autocapitalize: 'none', spellcheck: 'false', ayuda: plataforma ? '' : 'Estudiantes: tu código personal.' })}
        <div class="campo"><label for="clave">Contraseña</label><div class="con-ojo"><input id="clave" name="clave" type="password" autocomplete="current-password" required><button type="button" class="b-icono" data-a="ojo" aria-label="Mostrar u ocultar la contraseña">${i('ojo')}</button></div></div>
        <label class="campo-check"><input type="checkbox" name="recordar" ${G.leerLocal('recordar') === 1 ? h`checked` : ''}><span>Mantener la sesión en este equipo<small>No lo marques en computadoras compartidas.</small></span></label>` : ''}
        <p class="error" role="alert" ${err ? '' : h`hidden`}>${err || ''}</p>
        <button class="b b-1" type="submit">${conocida ? 'Iniciar sesión' : 'Continuar'}</button>
      </form>${inst?.registro ? h`<div class="pie nuevo"><a class="b" href="#/registro">Soy de nuevo ingreso</a></div>` : ''}${conocida ? h`<div class="pie solo-instalable"><button type="button" class="enlace" data-a="instalar">Instalar como app</button></div><div class="pie"><button type="button" class="enlace" data-a="otra">Entrar a otra institución</button></div>` : ''}</div></div>`);
    app._acciones = { instalar: G.instalar, ojo: b => { const c = $('#clave'); c.type = c.type === 'password' ? 'text' : 'password'; b.firstElementChild.style.opacity = c.type === 'text' ? .5 : 1; }, otra: () => { G.codigo = ''; G.guardarLocal('institucion', ''); history.replaceState(null, '', location.pathname); entrada(); } };
    const f = $('#f-entrar'), caja = $('.error', f); const malo = t => { caja.textContent = t; caja.hidden = false; };
    if (matchMedia('(min-width:821px)').matches) f.elements[0].focus();
    f.onsubmit = ev => { ev.preventDefault(); G.ocupar($('button[type=submit]', f), async () => {
      const d = G.leer(f); caja.hidden = true;
      if (!conocida) { if (!d.codigo) return malo('Escribe el código de tu institución.'); G.codigo = d.codigo.toLowerCase(); G.guardarLocal('institucion', G.codigo); return entrada(); }
      const clave = f.elements.clave.value; if (!d.usuario || !clave) return malo('Escribe tu usuario y tu contraseña.');
      G.guardarLocal('recordar', d.recordar ? 1 : 0);
      const u = G.plano(d.usuario).replace(/[^a-z0-9._@-]/g, ''); const { error } = await G.sb.auth.signInWithPassword({ email: plataforma ? d.usuario.trim() : `${u}@${G.codigo}.gestor.local`, password: clave });
      if (error) return malo(/invalid login/i.test(error.message) ? 'Usuario o contraseña incorrectos.' : /banned/i.test(error.message) ? 'Tu cuenta está desactivada. Consulta con la administración.' : /rate limit|too many/i.test(error.message) ? 'Demasiados intentos. Espera unos minutos.' : G.mensaje(error));
      await abrir();
    }); };
  }

  // ---------- Cambio de clave ----------
  // Con la sesión abierta se pide también la clave actual, para que nadie se quede con una cuenta que alguien dejó abierta
  G.camposClave = actual => h`${actual ? h`<div class="campo ancho"><label for="k0">Clave actual</label><input id="k0" name="k0" type="password" autocomplete="current-password" required><small>${G.ses?.tipo === 'superadmin' ? h`Si no la recuerdas, mira «Si algo falla» en <code>LEEME.md</code>.` : 'Si no la recuerdas, pide una nueva a quien administra las cuentas.'}</small></div>` : ''}<div class="campo"><label for="k1">Clave nueva</label><input id="k1" name="k1" type="password" autocomplete="new-password" required minlength="8"><small>Al menos 8 caracteres, con letras y números.</small></div><div class="campo"><label for="k2">Repite la clave nueva</label><input id="k2" name="k2" type="password" autocomplete="new-password" required></div>`;
  G.cambiarClave = async f => { const a = f.elements.k1.value, b = f.elements.k2.value, actual = f.elements.k0?.value; if (actual === '') throw new Error('Escribe tu clave actual.'); if (a !== b) throw new Error('Las dos claves no coinciden.');
    if (actual) { const mal = await G.comprobarClave(actual); if (mal) throw new Error(/invalid login/i.test(mal.message) ? 'Tu clave actual no es correcta.' : /rate limit|too many/i.test(mal.message) ? 'Demasiados intentos. Espera unos minutos.' : G.mensaje(mal)); }
    // El cambio cierra la sesión actual: se entra de nuevo con la clave recién creada. Lo que la página pida mientras tanto espera a que termine
    let listo; G.cambiandoClave = new Promise(r => { listo = r; });
    try { await G.invocar(CONFIG.funcion || 'gestor-usuarios', { accion: 'mi_clave', clave: a, ...(actual ? { actual } : {}) }, true);
      const { error } = await G.sb.auth.signInWithPassword({ email: G.correo, password: a }); const falta = !error && G.ses?.tipo === 'superadmin' && (await G.sb.rpc('mi_sesion')).data?.falta_codigo; listo(!error && !falta); if (!error && !falta) return true; } finally { listo(false); G.cambiandoClave = null; }
    await G.cerrarSesion(); entrada('Tu clave ya cambió. Entra de nuevo con la clave nueva.'); return false; };
  // Solo cierra la sesión de este equipo; las de otros equipos siguen abiertas
  G.cerrarSesion = async () => { G.saliendo = true; try { await G.sb.auth.signOut({ scope: 'local' }); } catch { /* */ } G.ses = null; G.correo = G.uid = ''; G.saliendo = false; };
  // Confirma la contraseña de la cuenta que está abierta con una conexión aparte, para no tocar la sesión en uso. Devuelve el error, o nada si es correcta
  G.comprobarClave = async clave => {
    const c = window.supabase.createClient(G.cfg.url, G.cfg.llave, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'gestor-comprobar' } }), { error } = await c.auth.signInWithPassword({ email: G.correo, password: clave });
    if (!error) await c.auth.signOut({ scope: 'local' }).catch(() => {}); return error;
  };
  // ---------- Verificación en dos pasos ----------
  // El código lo comprueba Supabase, que entonces firma un pase nuevo; sin ese pase la base no entrega nada. Con varios teléfonos sirve el de cualquiera
  G.telefonos = async () => { const { data, error } = await G.sb.auth.mfa.listFactors(); if (error) throw new Error(G.mensaje(error)); return data.all.filter(x => x.factor_type === 'totp'); };
  G.campoCodigo = () => h`<div class="campo ancho"><label for="codigo">Código de 6 números</label><input id="codigo" name="codigo" class="codigo" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="7" required></div>`;
  G.verificar = async (ids, escrito) => {
    const code = String(escrito).replace(/\D/g, ''); if (code.length !== 6) throw new Error('El código tiene 6 números.'); let mal;
    for (const factorId of ids) { const { error } = await G.sb.auth.mfa.challengeAndVerify({ factorId, code }); if (!error) return; mal = error; if (!/invalid totp/i.test(error.message)) break; }
    throw new Error(/invalid totp/i.test(mal.message) ? 'Ese código no es correcto o ya cambió. Escribe el que se ve ahora; si sigue igual, revisa que el teléfono tenga la hora automática.' : /rate limit|too many/i.test(mal.message) ? 'Demasiados intentos. Espera unos minutos.' : G.mensaje(mal));
  };
  function pedirCodigo() {
    G.pintar(app, h`<div class="entrada"><div class="entrada-caja"><img src="images/logo.png" alt=""><h1>Verificación en dos pasos</h1><p class="lugar">Abre tu app de autenticación y escribe el código de Gestor escolar.</p><form id="f-codigo" novalidate>${G.campoCodigo()}<p class="error" role="alert" hidden></p><button class="b b-1" type="submit">Continuar</button></form><div class="pie"><button type="button" class="enlace" data-a="salir">Entrar con otra cuenta</button></div><details class="pie-ayuda"><summary>No tengo mi teléfono</summary><p>Usa el otro teléfono que hayas registrado. Si no tienes ninguno, se quita desde tu proyecto de Supabase: los pasos están en <code>LEEME.md</code>, en «Si algo falla».</p></details></div></div>`);
    const f = $('#f-codigo'), e = f.elements.codigo, c = $('.error', f); e.focus(); let va = false;
    app._acciones = { salir: async () => { await G.cerrarSesion(); await entrada(); } };
    const seguir = () => { if (va) return; va = true; return G.ocupar($('button[type=submit]', f), async () => {
      c.hidden = true; try { await G.verificar((await G.telefonos()).filter(x => x.status === 'verified').map(x => x.id), e.value); } catch (x) { c.textContent = x.message; c.hidden = false; e.value = ''; e.focus(); return; } finally { va = false; }
      await abrir(); }); };
    f.onsubmit = ev => { ev.preventDefault(); seguir(); }; e.oninput = () => { if (e.value.replace(/\D/g, '').length === 6) seguir(); };
  }
  function primeraClave(ses) {
    G.pintar(app, h`<div class="entrada"><div class="entrada-caja"><h1>Crea tu clave</h1><p class="lugar">Hola, ${ses.nombres || ses.nombre}. La clave que te dieron es temporal; escribe una que solo tú conozcas.</p><form id="f-clave" novalidate>${G.camposClave()}<p class="error" role="alert" hidden></p><button class="b b-1" type="submit">Guardar y entrar</button></form><div class="pie"><button type="button" class="enlace" data-a="salir">Salir</button></div></div></div>`);
    app._acciones = { salir: () => G.salir() };
    $('#f-clave').onsubmit = ev => { ev.preventDefault(); const f = ev.target, c = $('.error', f); G.ocupar($('button[type=submit]', f), async () => { try { c.hidden = true; if (await G.cambiarClave(f)) await abrir(); } catch (e) { c.textContent = e.message; c.hidden = false; } }); };
  }

  // ---------- Armazón ----------
  // Una pestaña se abre solo con sus permisos: los de "guia" cuentan únicamente para quien es guía o coordinador de un salón
  const existe = v => (!v.modulo || G.modulo(v.modulo)) && (!v.si || v.si()), abre = (v, tiene, admin, guia) => (!v.admin || admin) && ((!v.permisos && !v.guia) || (v.permisos || []).some(tiene) || (guia && (v.guia || []).some(tiene)));
  const disponible = v => existe(v) && abre(v, p => G.puede(p), G.ses.es_admin, G.ses.mis_guias.length > 0);
  // El menú que vería otra persona. guia: true, false o null si no se sabe (entonces esas pestañas se marcan)
  G.vistaMenu = (permisos, { admin = false, guia = null, titulo = 'Así verá su menú' } = {}) => {
    const p = new Set(permisos), tiene = x => admin || p.has(x), trabajo = G.trabajo([...p]), solo = trabajo.length > 0 && trabajo.every(x => x === 'ingreso.kiosco') && !admin, l = Object.values(G.vistas).filter(v => !v.oculta && existe(v) && abre(v, tiene, admin, guia !== false)).map(v => ({ v, nota: guia === null && !abre(v, tiene, admin, false) ? 'Solo si es guía de un salón' : v.nota?.(tiene) }));
    const cartas = G.TARJETAS.filter(t => (!t.modulo || G.modulo(t.modulo)) && tiene(t.p)).map(t => h`<li data-p="inicio ${t.t}">${i(t.icono)}<b>${t.t}${t.todos && !tiene(t.todos) ? h`<small>${t.propio}</small>` : ''}</b></li>`), panel = h`<div class="cartas"><h4>En su Inicio</h4>${cartas.length ? h`<ul>${cartas}</ul>` : h`<p>Solo los avisos y sus pendientes.</p>`}</div>`;
    if (!trabajo.length && !admin) return h`<h4>${titulo}</h4><p>Todavía nada.</p>`; if (solo) return h`<h4>${titulo}</h4><p>Solo la pantalla del kiosco, sin menú.</p>`;
    return h`<h4>${titulo}</h4>${GRUPOS.map(g => { const m = l.filter(x => (x.v.grupo || '') === g); return m.length ? h`<div>${g ? h`<h5>${g}</h5>` : ''}${m.map(({ v, nota }) => h`<span data-p="${v.titulo}">${i(v.icono)}<b>${v.titulo}${nota ? h`<small>${nota}</small>` : ''}</b></span>`)}</div>` : ''; })}${panel}`;
  };
  // Vuelve a dibujar esa vista previa y resalta lo que acaba de aparecer
  G.pintarVistaMenu = (caja, ...a) => { const antes = new Set($$('[data-p]', caja).map(x => x.dataset.p)), estaba = caja.childElementCount > 0; G.pintar(caja, G.vistaMenu(...a)); if (estaba) $$('[data-p]', caja).forEach(x => x.classList.toggle('nueva', !antes.has(x.dataset.p))); };
  // Mientras se abre la sesión, un cambio de dirección no hace nada: al terminar se va a la que haya. Si no, saldría la entrada encima con la sesión abierta
  let abriendo = true; async function abrir() { abriendo = true; try { await abrirSesion(); } finally { abriendo = false; } }
  async function abrirSesion() {
    let ses; try { ses = await G.rpc('mi_sesion'); } catch (e) { if (e.red) return sinRed(e); if (e.codigo === 'PT401') await G.cerrarSesion(); return entrada(e.message); }
    if (ses.error) { await G.cerrarSesion(); return entrada(ses.error); }
    const yo = (await G.sb.auth.getSession()).data.session?.user; G.correo = yo?.email || G.correo; G.uid = yo?.id || G.uid; if (ses.falta_codigo) return pedirCodigo(); G.ses = ses; if (ses.debe_cambiar_clave) return primeraClave(ses);
    if (ses.tipo === 'superadmin') { vestir(null); return G.plataforma(app); }
    G.codigo = ses.institucion?.codigo || G.codigo; G.guardarLocal('institucion', G.codigo); vestir(ses.institucion);
    if (ses.tipo === 'estudiante') return G.portal(app);
    const previo = G.leerLocal('ciclo-' + ses.institucion.id, null); G.ciclo = ses.ciclos.find(c => c.id === previo && c.estado !== 'cerrado') || ses.ciclos.find(c => c.estado === 'activo') || ses.ciclos[0] || null;
    const trabajo = G.trabajo(ses.permisos); if (trabajo.length && trabajo.every(p => p === 'ingreso.kiosco')) return G.kiosco(app);
    G.avisosAlEntrar(); armazon(); ruta(); if (!/^#?\/?(inicio)?$/.test(location.hash)) Promise.all([G.rpc('panel_inicio'), G.ses.es_admin ? G.alertas() : []]).then(([p, al]) => { const n = al.length + (p.comunicados || []).filter(c => !c.leido).length + (p.permisos_por_revisar || []).length + (p.por_autorizar || []).length + (p.bloques_visto || []).length + (p.labs_visto || []).length + (p.labs_por_autorizar || []).length + (p.versiones || []).length + (p.solicitudes ? 1 : 0), t = $('#campana .punto'); if (t && n) { t.textContent = n; t.hidden = false; } }).catch(() => {});
  }
  const sinRed = e => { G.pintar(app, h`<div class="entrada"><div class="entrada-caja"><h1>Sin conexión</h1><p class="lugar">${e.message}</p><button class="b b-1" type="button" data-a="otra">Reintentar</button></div></div>`); app._acciones = { otra: abrir }; };
  G.elegirCiclo = id => { G.ciclo = { ...(G.ses.ciclos.find(c => c.id === id) || {}), id }; G.guardarLocal('ciclo-' + G.ses.institucion.id, id); };
  G.recargarSesion = async () => { const c = G.ciclo?.id; G.ses = await G.rpc('mi_sesion'); G.ciclo = G.ses.ciclos.find(x => x.id === c) || G.ses.ciclos.find(x => x.estado === 'activo') || G.ses.ciclos[0] || null; G.olvidar(); vestir(G.ses.institucion); armazon(); };
  G.cambiarCiclo = (id, destino) => { G.elegirCiclo(id); armazon(); if (destino && location.hash !== '#/' + destino) G.ir(destino); else ruta(); };
  G.soloLectura = () => G.ciclo?.estado === 'cerrado';
  G.salir = async () => { let guarda; if (G.alSalir) { try { guarda = G.alSalir(); } catch { /* */ } G.alSalir = null; } await G.terminar(guarda); await G.cerrarSesion(); history.replaceState(null, '', location.pathname + location.search); entrada(); };

  // Las pantallas ocultas (perfil, pasar de ciclo) también van en el menú, pero solo se ven al buscar
  const opciones = () => Object.entries(G.vistas).filter(([, v]) => disponible(v));
  function lateral() { const vs = opciones(); return h`${GRUPOS.map(g => { const l = vs.filter(([, v]) => (v.grupo || '') === g); return l.length ? h`${g ? h`<h3>${g}</h3>` : ''}${l.map(([k, v]) => h`<a href="#/${k}" title="${v.titulo}" data-t="${letras(`${PALABRAS[k] || ''} ${v.titulo} ${g}`)}" ${v.oculta ? h`data-extra hidden` : ''}>${i(v.icono)}<span>${v.titulo}</span></a>`)}` : ''; })}`; }

  // ---------- Buscador del menú: por nombre o por lo que se quiere hacer ----------
  // En cada pantalla van primero las palabras que más la describen: ese orden decide cuál se propone con Enter
  const PALABRAS = {
    inicio: 'panel resumen cumpleaños', perfil: 'pin claves contraseñas cambiar cuenta',
    estudiantes: 'alumnos excel importar listado fichas dpi padres madres encargados teléfonos códigos inscribir agregar acceso en línea', carnes: 'tarjetas códigos credenciales imprimir', solicitudes: 'solicitudes registro inscripciones alumnos autorizar aprobar',
    notas: 'calificaciones punteos cuadros', verificar: 'revisar calificaciones cuadros pendientes faltantes', boletas: 'calificaciones tarjetas libretas imprimir', bloques: 'bimestres unidades periodos autorizar publicar abrir cerrar visto bueno aprobar firmar',
    'lab-notas': 'graduandos pregraduandos calificaciones punteos áreas recuperación', 'lab-boletas': 'graduandos pregraduandos calificaciones imprimir cuadro resultados', 'lab-aplicaciones': 'graduandos pregraduandos autorizar publicar abrir cerrar visto bueno aprobar firmar evaluaciones', 'lab-asignaciones': 'graduandos pregraduandos cursos áreas encargados evaluaciones notas mínimas agregar',
    asistencia: 'ausencias faltas tarde lista', 'asistencia-qr': 'cámara escanear lector código', 'reporte-asistencia': 'ausencias faltas mensual imprimir excel', 'permisos-estudiantes': 'alumnos ausencias salidas autorizar',
    incidencias: 'conducta comportamiento reportes faltas guía normativa', sanciones: 'conducta castigos suspensiones', faltas: 'conducta catálogo normativa', adecuaciones: 'curriculares apoyo', meritos: 'méritos puntos ranking canjes premios', recompensas: 'estrellas puntos premios catálogo',
    'asistencia-personal': 'entrada hora docentes maestros profesores reporte mensual', 'mis-permisos': 'solicitar ausencias igss', 'permisos-personal': 'ausencias igss docentes maestros profesores autorizar', kiosco: 'pin marcar entrada docentes maestros', personal: 'docentes maestros profesores cuentas accesos claves contraseñas administradores',
    salones: 'secciones aulas guías maestros grados', cursos: 'materias asignaturas docentes maestros profesores asignar reemplazar periodos sesiones', estructura: 'carreras secciones matutina vespertina', horarios: 'asc timetables xml clases imprimir', versiones: 'historial horarios visto bueno aprobar firmar revisión publicar comisión evaluación dirección', generador: 'horario armar asc timetables fichas recreos disponibilidad docentes automático roz', ciclos: 'año nuevo activar cerrar', promocion: 'promover grado siguiente año',
    comunicados: 'anuncios noticias circulares publicar', estadisticas: 'gráficas promedios mejores reportes', institucion: 'configuración ajustes logo foto fondo color firmas módulos chat portal en línea enlace horario subir asc nota mínima', roles: 'accesos privilegios director comisión',
    respaldo: 'copia seguridad descargar exportar recuperar restaurar', importar: 'datos antiguos migrar', bitacora: 'historial cambios movimientos auditoría',
  };
  const letras = t => G.plano(t).replace(/[^a-z0-9]+/g, ' ').trim(), SUELTAS = new Set('a al con de del el en la las los para por un una y'.split(' ')); let replegar = false;
  function filtrar() {
    const c = $('#busca-menu'); if (!c) return; const ps = letras(c.value).split(' ').filter(Boolean), q = ps.filter((p, n) => n === ps.length - 1 || !SUELTAS.has(p)).map(p => ' ' + (p.length > 4 ? p.replace(/e?s$/, '') : p)); let grupo = null, mejor = null, puntos = 0, hay = 0;
    for (const x of $('.menu nav').children) {
      if (x.tagName === 'H3') { grupo = x; x.hidden = q.length > 0; continue; }
      x.classList.remove('elegida'); x.hidden = q.length ? !q.every(p => (' ' + x.dataset.t).includes(p)) : 'extra' in x.dataset; if (x.hidden || !q.length) continue;
      hay++; if (grupo) grupo.hidden = false; const t = ' ' + letras(x.title), n = x.getAttribute('href') === '#/' + ps.join('-') ? 4 /* «notas» es Ingreso de notas, aunque otras empiecen con esa palabra */ : !q.every(p => t.includes(p)) ? 1 - (' ' + x.dataset.t).indexOf(q[0]) / 1000 : t.startsWith(q[0]) ? 3 : 2; if (n > puntos) { puntos = n; mejor = x; }
    }
    mejor?.classList.add('elegida'); const nada = $('#busca-nada'); nada.classList.toggle('oculto', hay > 0 || !q.length); nada.textContent = !q.length ? '' : hay ? `${G.pl(hay, 'opción', 'opciones')}. Enter abre ${mejor.title}.` : `Nada con “${c.value.trim()}”. Prueba con otra palabra.`;
  }
  const abrirBusca = () => { const c = $('#busca-menu'), b = document.body; if (!c) return; if (matchMedia('(max-width:820px)').matches) b.classList.add('menu-abierto'); else if (b.classList.contains('solo-iconos')) { b.classList.remove('solo-iconos'); replegar = true; } c.focus(); c.select(); };
  const cerrarBusca = () => { const c = $('#busca-menu'); if (!c) return; if (c.value) { c.value = ''; filtrar(); } if (replegar) { replegar = false; document.body.classList.add('solo-iconos'); } $('.menu a[aria-current]')?.scrollIntoView({ block: 'nearest' }); };
  function teclasBusca(e) {
    const c = e.target; if (e.key === 'Escape') { e.preventDefault(); if (!c.value) c.blur(); return cerrarBusca(); }
    const l = $$('.menu nav a').filter(a => !a.hidden), k = l.findIndex(a => a.classList.contains('elegida')); if (!l.length) return;
    if (e.key === 'Enter') { e.preventDefault(); if (k >= 0) { l[k].click(); c.blur(); } }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = k < 0 ? (e.key === 'ArrowDown' ? 0 : l.length - 1) : (k + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length; l[k]?.classList.remove('elegida'); l[n].classList.add('elegida'); l[n].scrollIntoView({ block: 'nearest' }); $('#busca-nada').textContent = l[n].title; }
  }
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k' && $('#busca-menu') && !$('dialog[open]')) { e.preventDefault(); abrirBusca(); } });
  document.addEventListener('pointerdown', e => { if (replegar && !e.target.closest('.menu')) cerrarBusca(); });

  const marcar = k => $$('.menu a').forEach(a => { if (a.getAttribute('href') === '#/' + k) { a.setAttribute('aria-current', 'page'); a.scrollIntoView({ block: 'nearest' }); } else a.removeAttribute('aria-current'); });
  // Actualiza ciclos y menú sin redibujar la pantalla (por ejemplo, al subir el primer horario aparece su pestaña)
  G.actualizarMenu = async () => { const s = await G.rpc('mi_sesion'); G.ses.ciclos = s.ciclos; G.ciclo = s.ciclos.find(c => c.id === G.ciclo?.id) || G.ciclo; G.pintar($('.menu nav'), lateral()); filtrar(); marcar(location.hash.replace(/^#\/?/, '').split('?')[0] || 'inicio'); };

  // Botón con el nombre de quien entró y su menú. El kiosco usa el mismo, solo con la opción de salir
  G.menuPerfil = (opciones = '') => h`<div style="position:relative"><button type="button" class="b-banner" data-a="usuario" aria-haspopup="true" aria-expanded="false" aria-label="Perfil de ${G.ses.nombre}">${i('perfil')}<span class="quien">${G.ses.nombre}</span></button><div class="flotante-menu" id="menu-usuario" hidden><p><strong>${G.ses.nombre}</strong><small>${G.ses.roles.join(', ')}</small></p>
        ${opciones}<button type="button" data-a="salir">${i('salir')} Cerrar sesión</button></div></div>`;
  G.abrirPerfil = (b = $('[data-a=usuario]'), si = $('#menu-usuario').hidden) => { $('#menu-usuario').hidden = !si; b.setAttribute('aria-expanded', String(si)); };

  function armazon() {
    const s = G.ses, inst = s.institucion; replegar = false; document.body.className = G.leerLocal('iconos', false) ? 'solo-iconos' : '';
    G.pintar(app, h`<header class="banner"><div class="banner-izq"><button type="button" class="b-banner" data-a="menu" aria-label="Mostrar u ocultar el menú">${i('menu')}</button><a href="#/inicio" aria-label="Ir al inicio"><img src="${G.publico(inst.logo) || 'images/logo.png'}" alt=""></a>
        ${s.ciclos.length ? h`<span class="ciclo ${G.soloLectura() ? 'cerrado' : ''}" title="${G.soloLectura() ? 'Ciclo cerrado: solo se consulta' : 'Ciclo escolar'}">${i(G.soloLectura() ? 'candado' : 'calendario')}<small>${{ cerrado: 'Cerrado', preparacion: 'Nuevo' }[G.ciclo?.estado] || 'Ciclo'}</small>${s.ciclos.length > 1 ? h`<select id="sel-ciclo" aria-label="Ciclo escolar">${[['activo', 'Activo'], ['preparacion', 'En preparación'], ['cerrado', 'Cerrados, solo consulta']].map(([e, t]) => { const l = s.ciclos.filter(c => c.estado === e); return l.length ? h`<optgroup label="${t}">${l.map(c => h`<option value="${c.id}" ${c.id === G.ciclo?.id ? h`selected` : ''}>${c.nombre}</option>`)}</optgroup>` : ''; })}</select>${i('abajo')}` : h`<b>${s.ciclos[0].nombre}</b>`}</span>` : ''}</div>
      <div class="nombre">${inst.nombre_corto || inst.nombre}</div>
      <div class="banner-der"><a class="b-banner" href="#/inicio" aria-label="Avisos" id="campana">${i('campana')}<span class="punto" hidden></span></a>${G.menuPerfil(h`<a href="#/perfil">${i('perfil')} Mi perfil y clave</a>${s.avisos ? h`<button type="button" data-a="avisos">${i('campana')} Avisos de cambio de clase</button>` : ''}<button type="button" data-a="color">${i('color')} Color del sistema</button>`)}</div></header>
      <div class="marco"><aside class="menu" aria-label="Menú principal">${opciones().filter(([, v]) => !v.oculta).length > 15 ? h`<div class="menu-busca"><button type="button" data-a="buscar" aria-label="Buscar en el menú" title="Buscar en el menú (Ctrl + K)">${i('buscar')}</button><input type="search" id="busca-menu" placeholder="Buscar…" aria-label="Buscar en el menú" autocomplete="off" spellcheck="false" enterkeyhint="go"><kbd aria-hidden="true">Ctrl K</kbd></div><p id="busca-nada" class="oculto" role="status"></p>` : ''}<nav>${lateral()}</nav><div class="menu-pie"><button type="button" class="solo-instalable" data-a="instalar">${i('bajar')}<span>Instalar como app</span></button><button type="button" data-a="iconos">${i('lista')}<span>Solo íconos</span></button></div></aside><div class="velo-menu" data-a="menu"></div><main id="main" tabindex="-1"></main></div>`);
    app._acciones = {
      menu: () => { if (matchMedia('(max-width:820px)').matches) document.body.classList.toggle('menu-abierto'); else app._acciones.iconos(); }, iconos: () => { replegar = false; G.guardarLocal('iconos', document.body.classList.toggle('solo-iconos')); }, buscar: abrirBusca, instalar: G.instalar,
      usuario: b => G.abrirPerfil(b), avisos: G.verAvisos, salir: async () => { if (!(await G.dejar())) return; await G.avisosAlSalir(); return G.salir(); },
      color: () => { const v = G.ventana({ titulo: 'Color del sistema', ancho: 'chica', cuerpo: h`<p>Solo cambia en este equipo.</p><div class="campo" style="margin-top:12px"><label for="col">Color</label><input type="color" id="col" value="${G.leerLocal('color', null) || inst.color}"></div>`, botones: h`<button type="button" class="b" data-a="quitar">Usar el de la institución</button><button type="button" class="b b-1" data-a="ok">Guardar</button>`, acciones: { quitar: () => { G.guardarLocal('color', null); vestir(inst); v.cerrar(); }, ok: () => { G.guardarLocal('color', $('#col', v.el).value); vestir(inst); v.cerrar(); } } }); },
    };
    const bm = $('#busca-menu'); if (bm) { bm.oninput = filtrar; bm.onkeydown = teclasBusca; }
    G.chat.montar();
    const sc = $('#sel-ciclo'); if (sc) sc.onchange = async () => { const a = +sc.value; if (!(await G.dejar())) { sc.value = G.ciclo.id; return; } G.cambiarCiclo(a); };
  }
  document.addEventListener('click', e => { const m = $('#menu-usuario'); if (m && !m.hidden && !e.target.closest('[data-a=usuario]')) G.abrirPerfil(undefined, false); if (e.target.closest('.menu a')) { document.body.classList.remove('menu-abierto'); cerrarBusca(); } });

  // ---------- Rutas: #/vista?dato=valor ----------
  let turno = 0; G.cambios = false; let hashAnterior = '';
  // Antes de dejar una pantalla con cambios sin guardar. La que sabe guardarlos pone en G.cambios { texto, guardar, soltar, queda } y se ofrece hacerlo ahí mismo
  G.dejar = () => new Promise(ok => {
    const q = G.cambios; if (!q) return ok(true); let r = false; const irse = () => { r = true; G.cambios = false; v.cerrar(); };
    const v = G.ventana({ titulo: 'Hay cambios sin guardar', ancho: q.guardar ? 'corta' : 'chica', cuerpo: h`<p>${q.texto || 'Si sales de esta pantalla se pierden.'}</p>`,
      botones: h`<button type="button" class="b" data-a="cerrar">${q.guardar ? 'Seguir aquí' : 'Cancelar'}</button><button type="button" class="b b-peligro ${q.guardar ? '' : 'b-1'}" data-a="sin">Salir sin guardar</button>${q.guardar ? h`<button type="button" class="b b-1" data-a="con">Guardar y salir</button>` : ''}`,
      acciones: { sin: () => { q.soltar?.(); irse(); }, con: async () => { if (await q.guardar()) irse(); } }, alCerrar: () => ok(r) });
  });
  async function ruta() {
    if (!G.ses || G.ses.tipo !== 'personal' || !$('#main')) return;
    if (G.cambios && location.hash !== hashAnterior) { const destino = location.hash; history.replaceState(null, '', hashAnterior || '#/inicio'); if (!(await G.dejar())) return; history.replaceState(null, '', destino); }
    G.cambios = false; hashAnterior = location.hash; const [k0, q] = location.hash.replace(/^#\/?/, '').split('?'); const k = G.vistas[k0] ? k0 : 'inicio', v = G.vistas[k], main = $('#main'), mio = ++turno;
    if (G.alSalir) { try { G.alSalir(); } catch { /* */ } G.alSalir = null; }
    if (!disponible(v)) { G.pintar(main, h`<div class="hoja-t">${G.vacio('candado', 'No tienes acceso a esta pantalla', 'Si la necesitas, pide a la administración que la agregue a tu rol.')}</div>`); return; }
    marcar(k); document.body.classList.toggle('en-inicio', k === 'inicio');
    const caja = document.createElement('div'); G.pintar(caja, h`${G.soloLectura() && v.ciclo ? h`<div class="solo-lectura">${i('candado')} El ciclo ${G.ciclo.nombre} está cerrado: puedes consultar e imprimir, pero no cambiar nada.</div>` : ''}<div class="lienzo"></div>`); main.replaceChildren(caja); const l = $('.lienzo', caja);
    if (v.ciclo && !G.ciclo) { G.pintar(l, h`<div class="hoja-t">${G.vacio('ciclo', 'Primero crea un ciclo escolar', 'Los salones, estudiantes y notas se organizan por ciclo.', G.puede('ciclos.gestionar') ? h`<a class="b b-1" href="#/ciclos">Ir a Ciclos escolares</a>` : '')}</div>`); return; }
    G.cargando(l); const salones = G.ciclo ? G.cat.secciones().catch(() => {}) : null; try { if (k !== 'inicio') await salones; await v.montar(l, Object.fromEntries(new URLSearchParams(q || ''))); if (mio !== turno) return; scrollTo(0, 0); main.focus({ preventScroll: true }); } catch (e) { console.error(e); if (mio === turno) { G.pintar(l, h`<div class="hoja-t">${G.vacio('alerta', 'No se pudo abrir esta pantalla', G.mensaje(e), h`<button type="button" class="b" data-a="otra">Reintentar</button>`)}</div>`); l._acciones = { otra: ruta }; } }
  }
  G.refrescar = ruta; G.ir = r => { location.hash = '#/' + r; }; addEventListener('hashchange', () => { if (G.ses) ruta(); else if (G.configurado && !abriendo) entrada(); });
  addEventListener('beforeunload', e => { if (G.cambios) e.preventDefault(); });

  // Cierre por inactividad en equipos compartidos (45 minutos)
  let ultimo = Date.now(); ['pointerdown', 'keydown'].forEach(t => addEventListener(t, () => { ultimo = Date.now(); }, { passive: true }));
  setInterval(() => { if (G.ses && !G.sinCierre && G.leerLocal('recordar') !== 1 && Date.now() - ultimo > 45 * 60000) { const queda = G.cambios?.queda; G.cambios = false; G.salir().then(() => G.aviso(`Se cerró la sesión por inactividad.${queda ? ' ' + queda : ''}`, '', queda && 15000)); } }, 60000);

  (async () => {
    try { $('#avisos-flotantes').showPopover(); } catch { /* navegador sin popover */ }
    if (!G.configurado) return entrada();
    // Si la sesión se pierde con la página abierta se pide la contraseña; si en otra pestaña entró otra persona, se recarga con ella
    G.sb.auth.onAuthStateChange((que, s) => { if (que === 'SIGNED_OUT' && G.ses && !G.saliendo) setTimeout(() => G.ses && G.reentrar(), 0); else if (s?.user && G.ses && G.uid && s.user.id !== G.uid) location.reload(); });
    const { data } = await G.sb.auth.getSession(); if (data.session) return abrir(); abriendo = false; await entrada();
  })();
})();
