/* Base de la aplicación: conexión, plantillas seguras, avisos, ventanas, tablas, impresión y Excel. */
(function () {
  // Dentro de otra página no se abre: así nadie puede taparlo con la suya para que alguien toque aquí sin darse cuenta
  if (window.top !== window.self && !/^(localhost|127\.|10\.|192\.168\.)/.test(location.hostname)) {
    document.body.innerHTML = '<div class="entrada"><div class="entrada-caja"><h1>Ábrelo en su propia ventana</h1><p class="lugar">Por seguridad, este sistema no funciona dentro de otra página.</p><a class="b b-1" style="width:100%;text-decoration:none" target="_blank" rel="noopener">Abrir</a></div></div>';
    document.querySelector('a.b').href = location.href; window.stop(); throw new Error('Abierto dentro de otra página.');
  }
  const G = (window.G = window.G || {});
  const cfg = window.CONFIG || {};
  G.cfg = cfg;

  // ---------- Conexión ----------
  const recordar = () => { try { return localStorage.getItem('gestor-recordar') === '1'; } catch { return false; } };
  const almacen = { // por defecto la sesión termina al cerrar el navegador (computadoras compartidas)
    getItem: k => { try { return (recordar() ? localStorage : sessionStorage).getItem(k); } catch { return null; } },
    setItem: (k, v) => { try { (recordar() ? localStorage : sessionStorage).setItem(k, v); } catch { /* sin almacenamiento */ } },
    removeItem: k => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch { /* */ } },
  };
  G.guardarLocal = (k, v) => { try { localStorage.setItem('gestor-' + k, JSON.stringify(v)); } catch { /* */ } };
  G.leerLocal = (k, d) => { try { const v = localStorage.getItem('gestor-' + k); return v === null ? d : JSON.parse(v); } catch { return d; } };
  G.borrarLocal = k => { try { localStorage.removeItem('gestor-' + k); } catch { /* */ } };
  G.configurado = /^https?:\/\//.test(cfg.url || '') && !!cfg.llave && !/TU-/.test(cfg.url + cfg.llave);
  if (G.configurado) G.sb = window.supabase.createClient(cfg.url, cfg.llave, { db: { schema: 'gestor' }, auth: { storage: almacen, storageKey: /[?&]i=plataforma\b/i.test(location.search) ? 'gestor-plataforma' : 'gestor-sesion' /* así el superadministrador y una institución pueden estar abiertos a la vez */, detectSessionInUrl: false } });

  // Lo técnico (con qué está hecho el sistema, qué archivo ejecutar) solo lo ve el superadministrador.
  // A los demás se les dice qué pasa y a quién avisar; el detalle queda en la consola para poder diagnosticar.
  G.tecnico = () => G.ses ? G.ses.tipo === 'superadmin' : G.codigo === 'plataforma';
  const avisa = () => G.ses?.es_admin ? 'al administrador de la plataforma' : 'a la administración de tu institución', solo = (detalle, demas = 'Esta opción no está disponible por ahora.') => () => G.tecnico() ? detalle : `${demas} Avisa ${avisa()}.`;
  const INTERNO = /\b(the|is not|are not|cannot|could not|does not|not found|undefined|failed|unexpected|relation|schema|bucket|payload|mime|request|timeout|invalid|database|violates|should be|must be|supabase|postgres\w*)\b/i;
  const TRADUCIR = [
    [/Failed to fetch|NetworkError|Load failed|fetch failed/i, 'No hay conexión. Revisa tu internet e inténtalo de nuevo.'],
    [/schema must be one of|Invalid schema/i, solo('Falta exponer el esquema "gestor" en Supabase (Integrations → Data API → Settings → Exposed schemas).', 'El sistema no está disponible por ahora.')],
    [/Could not find the function|PGRST202/i, solo('La base de datos es de una versión anterior: ejecuta en Supabase el archivo ACTUALIZAR más reciente de la carpeta supabase.')],
    [/JWT expired|invalid JWT|JWSError|JWSInvalid/i, 'Tu sesión venció. Vuelve a entrar.'],
    [/row-level security|permission denied/i, 'No tienes permiso para esta acción.'],
    [/statement timeout/i, 'La consulta tardó demasiado. Prueba con un rango o salón más pequeño.'],
    [/violates foreign key.*(update or delete)|update or delete on table/i, 'No se puede eliminar: hay registros que dependen de este.'],
    [/duplicate key.*codigo/i, 'Ya existe un registro con ese código.'], [/duplicate key.*dpi/i, 'Ese DPI ya pertenece a otra persona.'], [/duplicate key/i, 'Ya existe un registro igual.'],
    [/_dpi_check/i, 'El DPI debe tener 13 números.'], [/codigo_check/i, 'El código solo lleva letras, números y guiones (de 3 a 20).'], [/nombre_check/i, 'Escribe el nombre completo.'],
    [/fecha_nacimiento_check/i, 'Revisa la fecha de nacimiento.'], [/violates check|violates not-null|invalid input/i, 'Hay un dato que falta o no es válido. Revísalo e inténtalo de nuevo.'],
  ];
  G.mensaje = e => { const m = (e && e.message) || String(e); const t = TRADUCIR.find(([r]) => r.test(m)); if (t) return typeof t[1] === 'function' ? (G.tecnico() || console.warn(m), t[1]()) : t[1];
    if (G.tecnico() || !INTERNO.test(m)) return m; console.warn(m); return `No se pudo completar. Inténtalo de nuevo y, si sigue igual, avisa ${avisa()}.`; };
  const fallar = e => { const x = new Error(G.mensaje(e)); x.codigo = e.code; x.sesion = /^(PGRST30[1-3]|PT401)$/.test(e.code || ''); x.red = /Failed to fetch|NetworkError|Load failed|fetch failed/i.test(e.message || ''); return x; };
  // ---------- Sesión ----------
  // Cambiar una clave cierra todas las sesiones de esa cuenta. Si la de esta página se cerró, se pide la contraseña
  // aquí mismo y la operación que estaba en curso se repite: no se pierde lo que la persona estaba haciendo.
  const cerrada = async e => /^(PGRST30[1-3]|PT401)$/.test(e.code) || /JWT expired|invalid JWT|JWSError|JWSInvalid/i.test(e.message || '') || (e.code === '42501' && /permission denied/i.test(e.message || '') && !(await G.sb.auth.getSession()).data.session);
  let volviendo = null; G.saliendo = false;
  G.reentrar = () => volviendo = volviendo || (async () => {
    if (G.cambiandoClave && await G.cambiandoClave) return true; // la cerró su propio cambio de clave, que ya entró de nuevo
    const { data, error } = await G.sb.auth.refreshSession().catch(e => ({ data: {}, error: e })); if (data?.session) return true; if (error && /fetch|network|load failed/i.test(error.message || '')) return false;
    if (!G.ses || !G.correo || G.saliendo) return false;
    return new Promise(ok => { let listo = false; const v = G.ventana({ titulo: 'Tu sesión se cerró', ancho: 'chica', cuerpo: h`<p>Suele pasar cuando se cambia la clave en otro equipo. Escribe tu contraseña y sigues donde estabas.</p><div class="campos" style="margin-top:12px">${G.campo({ n: 'clave', t: `Contraseña de ${G.ses.nombre}`, tipo: 'password', req: true, ancho: 'ancho', autocomplete: 'current-password' })}</div><p class="error" role="alert" hidden></p>`,
      botones: h`<button type="button" class="b" data-a="salir">Salir</button><button type="button" class="b b-1" data-a="seguir">Continuar</button>`, alAbrir: x => x.form.elements.clave.focus(), alCerrar: () => ok(listo),
      acciones: { salir: () => { v.cerrar(); return G.salir(); }, seguir: async () => { const c = G.$('.error', v.el), clave = v.form.elements.clave.value; if (!clave) return; const { error: mal } = await G.sb.auth.signInWithPassword({ email: G.correo, password: clave }); if (mal) { c.textContent = /invalid login/i.test(mal.message) ? 'Contraseña incorrecta.' : G.mensaje(mal); c.hidden = false; return; } const { data: s } = await G.sb.rpc('mi_sesion'); if (s?.error || s?.debe_cambiar_clave || s?.falta_codigo) return location.reload(); /* al recargar pide lo que falte: la clave nueva o el código */ listo = true; v.cerrar(); } } }); });
  })().finally(() => { volviendo = null; });
  const enCurso = new Set(), anotar = p => { const fin = () => enCurso.delete(p); enCurso.add(p); p.then(fin, fin); return p; }; // lo que ya se envió a la base y todavía no contesta
  const pedir = hacer => anotar((async () => { let r = await hacer(); if (r.error && G.ses && await cerrada(r.error) && await G.reentrar()) r = await hacer(); if (r.error) throw fallar(r.error); return r.data; })());
  // Al cerrar la sesión la base deja de aceptar lo suyo en ese momento: antes se espera lo que falte por guardar, unos segundos como máximo
  G.terminar = async (tambien, tope = 5000) => { const fin = Date.now() + tope; let p = [tambien]; do { await Promise.race([Promise.allSettled([...p, ...enCurso]), new Promise(r => setTimeout(r, Math.max(0, fin - Date.now())))]); p = []; } while (enCurso.size && Date.now() < fin); };
  G.rpc = (f, a) => pedir(() => G.sb.rpc(f, a || {}));
  G.q = consulta => pedir(() => consulta); // la consulta se puede volver a enviar: cada espera hace una petición nueva
  // Trae todas las filas aunque pasen de 1000 (límite de Supabase por consulta)
  G.todo = async armar => { const r = []; for (let i = 0; ; i += 1000) { const p = await G.q(armar().range(i, i + 999)); r.push(...p); if (p.length < 1000) return r; } };
  // Actividad inusual: lo que dice cada alerta, igual en Inicio y en Plataforma. Con la base anterior no hay ninguna
  G.alertas = () => G.rpc('alertas_de_cuentas').catch(e => { if (e.codigo !== 'PGRST202') console.warn(e.message); return []; });
  G.diceAlerta = x => (x.tipo === 'prohibido' ? `Intentó ${G.pl(x.veces, 'vez', 'veces')} usar funciones que son solo del personal. Fue rechazado y no cambió nada.` : `Envió unas ${x.veces.toLocaleString('es-GT')} solicitudes ${new Date(x.hasta) - new Date(x.desde) < 60000 ? 'en un minuto' : `entre ${G.momento(x.desde)} y ${G.hora(new Date(x.hasta).toTimeString())}`}, mucho más de lo normal.`);
  G.bloquearPorAlerta = async x => { if (!await G.confirmar('Bloquear cuenta', `${x.nombre || 'La cuenta'} no podrá entrar y lo que tenga abierto deja de servir en este momento. Puedes desbloquearla después desde su ficha.`, 'Bloquear', true)) return false; await G.cuentas({ accion: 'desactivar', perfil_id: x.perfil_id }); await G.rpc('revisar_alerta', { p_id: x.id }); G.aviso('Cuenta bloqueada.'); return true; };
  G.cuentas = cuerpo => G.invocar(CONFIG.funcion || 'gestor-usuarios', cuerpo);
  G.invocar = async (cual, cuerpo, repetida) => {
    const { data, error } = await anotar(G.sb.functions.invoke(cual, { body: cuerpo }));
    if (error?.context?.status === 401 && !repetida && G.ses && await G.reentrar()) return G.invocar(cual, cuerpo, true);
    if (error) {
      let m = null; try { m = (await error.context.json()).error; } catch { /* */ }
      const falta = /not found|404/i.test(error.message) || error.context?.status === 404, rechazo = error.context?.status === 401; if (!m && (falta || rechazo)) console.warn(error.message);
      throw new Error(m ? G.mensaje(m) : falta ? solo(`Falta publicar la función "${cual}" en Supabase.`)() : rechazo ? solo(`Supabase rechazó la llamada: desactiva la verificación de JWT en la función "${cual}".`)() : G.mensaje(error));
    }
    if (data && data.error) throw new Error(G.mensaje(data.error));
    return data;
  };

  // ---------- Plantillas: todo lo que se inserta va escapado ----------
  class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pasar = v => v === null || v === undefined || v === false || v === true ? '' : v instanceof Html ? v.s : Array.isArray(v) ? v.map(pasar).join('') : esc(v);
  const h = (t, ...v) => new Html(t.reduce((a, x, i) => a + x + (i < v.length ? pasar(v[i]) : ''), ''));
  G.h = h; G.esc = esc; G.crudo = s => new Html(s);
  G.pintar = (el, html) => { el.innerHTML = pasar(html); G.conFechas?.(el); return el; }; // las fechas, en js/fechas.js
  G.$ = (s, e) => (e || document).querySelector(s); G.$$ = (s, e) => [...(e || document).querySelectorAll(s)];
  G.i = (n, t) => h`<i class="i i-${n}" ${t ? h`title="${t}"` : h`aria-hidden="true"`}></i>`;

  // Clics por delegación: <button data-a="guardar"> busca la acción en la vista o ventana que lo contiene
  document.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-a]'); if (!b || b.disabled) return;
    let p = b; while (p && !(p._acciones && p._acciones[b.dataset.a])) p = p.parentElement;
    if (!p) return; ev.preventDefault();
    await G.ocupar(b, () => p._acciones[b.dataset.a](b, ev));
  });
  G.ocupar = async (b, fn) => { // evita el doble clic y muestra los errores en un solo lugar
    if (b.classList.contains('ocupado')) return; b.classList.add('ocupado');
    try { return await fn(); } catch (e) { G.aviso(G.mensaje(e), 'mal'); } finally { b.classList.remove('ocupado'); }
  };

  // ---------- Ayuda al dejar el ratón sobre un botón ----------
  // La vista o ventana que la ofrece pone _ayuda(elemento) en su contenedor: devuelve el texto, o [título, texto] si el botón es solo un ícono. También sale
  // al llegar con el teclado. Con el dedo no: ahí tocar ya es usarlo. Después de pulsar un botón no se repite hasta pasar a otro. Lo que se dibuja con su texto
  // lo lleva en data-ayuda, y su título en data-titulo. Con data-calma (las clases de un horario) espera más, para no tapar a las demás mientras se busca una
  const CON_AYUDA = 'button,a,label,select,input,[data-ayuda],[data-calma]'; let burbuja = null, espera, sobre = null, callada = '', visto = 0, dedo = matchMedia('(hover:none)').matches; // al tocar, el navegador también inventa un ratón en ese lugar
  const ayudaDe = b => { if (b.dataset.ayuda) return b.dataset.titulo ? [b.dataset.titulo, b.dataset.ayuda] : [b.dataset.ayuda]; let p = b; while (p && !p._ayuda) p = p.parentElement; const x = p && p._ayuda(b); return x ? [].concat(x) : null; };
  const cierraBurbuja = () => { clearTimeout(espera); if (burbuja?.classList.contains('si')) { visto = Date.now(); burbuja.classList.remove('si'); try { burbuja.hidePopover(); } catch { /* navegador sin popover */ } } sobre?.removeAttribute('aria-describedby'); sobre = null; };
  const abreBurbuja = (b, x) => { cierraBurbuja(); sobre = b; const ms = b.hasAttribute('data-calma') ? 800 : Date.now() - visto < 500 ? 90 : 450; /* de un botón al de al lado no se espera */ espera = setTimeout(() => { if (!b.isConnected) return; if (!burbuja) { burbuja = document.createElement('div'); burbuja.id = 'burbuja'; burbuja.className = 'burbuja'; burbuja.setAttribute('role', 'tooltip'); burbuja.setAttribute('popover', 'manual'); document.body.append(burbuja); }
    if (b.hasAttribute('data-calma')) x = ayudaDe(b) || x; /* en lo que esperó pudo moverse dentro de la misma ficha */ const l = x.at(-1).split('\n'); burbuja.classList.toggle('datos', l.length > 1);
    G.pintar(burbuja, h`${x[1] ? h`<strong>${x[0]}</strong>` : ''}${l.length > 1 ? l.map(t => { const m = /^([^:.]{3,18}:) (.+)$/.exec(t); return h`<span>${m ? h`<em>${m[1]}</em> ${m[2]}` : t}</span>`; }) : l[0]}`); try { burbuja.showPopover(); } catch { /* */ } burbuja.classList.add('si'); const r = b.getBoundingClientRect(), w = burbuja.offsetWidth, a = burbuja.offsetHeight; burbuja.style.left = `${Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8))}px`; burbuja.style.top = `${r.bottom + 8 + a < innerHeight ? r.bottom + 8 : Math.max(8, r.top - a - 8)}px`; b.setAttribute('aria-describedby', 'burbuja'); }, ms); };
  document.addEventListener('pointerover', e => { if (dedo || e.pointerType === 'touch' || e.buttons) return; const b = e.target.closest?.(CON_AYUDA); if (b && b === sobre) return; const x = b && ayudaDe(b); if (!x) { cierraBurbuja(); callada = ''; } else if (x.join() === callada) cierraBurbuja(); else { callada = ''; abreBurbuja(b, x); } });
  document.addEventListener('focusin', e => { const b = e.target.matches?.('[type=radio],[type=checkbox]') ? e.target.closest('label') : e.target; if (!b?.matches?.('button,a,label')) return; try { if (!e.target.matches(':focus-visible')) return; } catch { return; } /* antes de Chrome 86 */ const x = ayudaDe(b); if (x) abreBurbuja(b, x); });
  document.addEventListener('pointermove', e => { if (dedo && e.pointerType === 'mouse' && (e.movementX || e.movementY)) dedo = false; }, { passive: true });
  document.addEventListener('pointerdown', e => { dedo = e.pointerType === 'touch'; const b = e.target.closest?.(CON_AYUDA), x = b && ayudaDe(b); callada = x ? x.join() : ''; cierraBurbuja(); }, true); document.addEventListener('keydown', cierraBurbuja, true); document.addEventListener('focusout', cierraBurbuja); addEventListener('scroll', cierraBurbuja, { capture: true, passive: true }); addEventListener('blur', cierraBurbuja);

  // Un salón no es un lugar: es un grupo de estudiantes. Así lo dicen las ayudas del horario. s: como viene de G.cat.secciones()
  G.queEsSalon = s => `el grupo de estudiantes de un grado y sección${s ? `, como ${s.salon}` : ''}`; G.deSalon = s => `estudiantes de ${s.grado}, sección ${s.letra}`;

  // ---------- Avisos y ventanas ----------
  G.aviso = (t, tipo, ms) => {
    let c = G.$('#avisos-flotantes'); const d = document.createElement('div'); d.className = 'flotante ' + (tipo || 'bien'); d.setAttribute('role', tipo === 'mal' ? 'alert' : 'status');
    G.pintar(d, h`${G.i(tipo === 'mal' ? 'alerta' : 'check')}<span>${t}</span>`); c.append(d); while (c.childElementCount > 3) c.firstElementChild.remove(); try { c.hidePopover(); c.showPopover(); } catch { /* queda sobre las ventanas abiertas */ } setTimeout(() => { d.classList.add('fuera'); setTimeout(() => d.remove(), 250); }, ms || (tipo === 'mal' ? 6500 : 3200));
  };
  G.ventana = ({ titulo, cuerpo, botones, ancho, acciones, alAbrir, alCerrar }) => {
    const d = document.createElement('dialog'); d.className = 'ventana ' + (ancho || '');
    G.pintar(d, h`<form class="ventana-caja" method="dialog" novalidate><header><h2>${titulo}</h2><button type="button" class="b-icono" data-a="cerrar" aria-label="Cerrar">${G.i('x')}</button></header>
      <div class="ventana-cuerpo">${cuerpo}</div>${botones ? h`<footer>${botones}</footer>` : ''}</form>`);
    const cerrar = v => { if (!d.isConnected) return; d.close(); d.remove(); alCerrar && alCerrar(v); };
    d._acciones = { cerrar: () => cerrar(), ...(acciones || {}) };
    d.addEventListener('cancel', e => { e.preventDefault(); cerrar(); });
    const f = G.$('form', d); f.addEventListener('submit', e => { e.preventDefault(); const p = G.$('footer .b-1', d); p && p.click(); });
    document.body.append(d); d.showModal(); const v = { el: d, form: f, cerrar }; alAbrir && alAbrir(v); return v;
  };
  G.confirmar = (titulo, texto, si, peligro, no) => new Promise(ok => {
    let r = false; const v = G.ventana({ titulo, ancho: 'chica', cuerpo: h`<p>${texto}</p>`, botones: h`<button type="button" class="b" data-a="cerrar">${no || 'Cancelar'}</button><button type="button" class="b ${peligro ? 'b-peligro' : ''} b-1" data-a="si">${si || 'Aceptar'}</button>`,
      acciones: { si: () => { r = true; v.cerrar(); } }, alCerrar: () => ok(r) });
  });
  // Ventana con formulario que se cierra solo si se guardó
  G.formulario = ({ titulo, campos, boton, guardar, ancho, alAbrir, alCerrar, extra, acciones }) => {
    const v = G.ventana({ titulo, ancho, cuerpo: h`<div class="campos">${campos}</div>${extra || ''}`, botones: h`<button type="button" class="b" data-a="cerrar">Cancelar</button><button type="button" class="b b-1" data-a="guardar">${boton || 'Guardar'}</button>`, alAbrir, alCerrar,
      acciones: { ...(acciones || {}), guardar: async () => { if (!G.validar(v.form)) return; if ((await guardar(G.leer(v.form), v)) !== false) v.cerrar(); } } });
    return v;
  };

  // ---------- Formularios ----------
  G.opciones = (lista, valor, vacio) => h`${vacio !== undefined ? h`<option value="">${vacio}</option>` : ''}${lista.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return h`<option value="${v}" ${String(v) === String(valor ?? '') ? h`selected` : ''}>${t}</option>`; })}`;
  G.campo = ({ n, t, tipo = 'text', valor, ops, vacio, req, ayuda, ancho, ...mas }) => {
    const id = 'c-' + n + '-' + Math.random().toString(36).slice(2, 7);
    const attrs = h`id="${id}" name="${n}" ${req ? h`required` : ''} ${Object.entries(mas).map(([k, v]) => v === true ? h` ${G.crudo(k)}` : v === false || v == null ? '' : h` ${G.crudo(k)}="${v}"`)}`;
    if (tipo === 'check') return h`<label class="campo-check ${ancho || ''}"><input type="checkbox" ${attrs} ${valor ? h`checked` : ''}><span>${t}${ayuda ? h`<small>${ayuda}</small>` : ''}</span></label>`;
    const c = tipo === 'select' ? h`<select ${attrs}>${G.opciones(ops, valor, vacio)}</select>` : tipo === 'area' ? h`<textarea rows="3" ${attrs}>${valor ?? ''}</textarea>` : tipo === 'time' ? h`<input ${G.campoHora(valor)} ${attrs}>` : h`<input type="${tipo}" ${attrs} value="${valor ?? ''}" autocomplete="off">`;
    return h`<div class="campo ${ancho || ''}"><label for="${id}">${t}${req ? h` <b class="req" title="Obligatorio">*</b>` : ''}</label>${c}${ayuda ? h`<small>${ayuda}</small>` : ''}</div>`;
  };
  G.leer = f => { const r = {}; for (const e of f.elements) { if (!e.name || e.disabled) continue; if (e.type === 'checkbox') { if (e.dataset.lista !== undefined) { (r[e.name] = r[e.name] || []); if (e.checked) r[e.name].push(e.value); } else r[e.name] = e.checked; } else if (e.type === 'radio') { if (e.checked) r[e.name] = e.value; } else if (e.type === 'file') r[e.name] = e.files[0] || null; else if (e.dataset.hora !== undefined) r[e.name] = G.leerHora(e.value, e.dataset.hora); else r[e.name] = e.value.trim() === '' ? null : e.value.trim(); } return r; };
  // Al terminar de escribir una hora queda como 1:05 pm; si no se entiende, lo dice
  const cuadraHora = e => { const v = G.leerHora(e.value, e.dataset.hora); if (v) { e.dataset.hora = v; e.value = G.hora(v); } e.setCustomValidity(v || !e.value.trim() ? '' : 'Escribe la hora así: 1:05 pm'); };
  document.addEventListener('change', e => { if (e.target.dataset?.hora !== undefined) cuadraHora(e.target); }, true);
  G.validar = f => { for (const e of f.elements) { if (e.dataset.hora !== undefined) cuadraHora(e); } for (const e of f.elements) if (e.willValidate && !e.checkValidity()) { const l = e.id && G.$(`label[for="${e.id}"]`, f); e.reportValidity(); e.focus(); G.aviso((e.validity.valueMissing ? 'Falta: ' : 'Revisa: ') + (l ? l.textContent.replace('*', '').trim() : e.getAttribute('aria-label') || e.name), 'mal'); return false; } return true; };
  // Sesiones de un curso: cuántas y de cuántos periodos cada una, un renglón por tamaño. [2, 2, 1] son 2 sesiones de 2 periodos y 1 de 1
  const filaSes = (c, p) => h`<div class="c-fila"><input type="number" min="1" max="20" value="${c || ''}" aria-label="Número de sesiones"><span>sesiones de</span><input type="number" min="1" max="12" value="${p || ''}" aria-label="Periodos por sesión"><span>periodos</span><button type="button" class="b-icono" data-quita aria-label="Quitar este renglón" title="Quitar">${G.i('x')}</button></div>`;
  // Elegir uno o varios: lo elegido en etiquetas y una lista para agregar. l se modifica; los de fijos no se quitan
  G.varios = (z, l, lista, nom, cual, alCambiar, fijos = []) => { const ver = () => { G.pintar(z, h`${l.length ? h`<div class="chips" style="margin-bottom:6px">${l.map(k => h`<span class="chip">${nom(k)}${fijos.includes(k) ? '' : h` <button type="button" class="b-icono" data-q="${k}" aria-label="Quitar ${nom(k)}">${G.i('x')}</button>`}</span>`)}</div>` : ''}<select aria-label="${l.length ? `Agregar otro ${cual}` : `Elige el ${cual}`}">${G.opciones(lista.filter(k => !l.includes(k)).map(k => [k, nom(k)]), '', l.length ? `Agregar otro ${cual}…` : `Elige el ${cual}`)}</select>`); alCambiar?.(); };
    z.onchange = e => { const v = e.target.value, k = lista.find(x => String(x) === v); if (k !== undefined) { l.push(k); ver(); G.$('select', z).focus(); } }; z.onclick = e => { const b = e.target.closest('[data-q]'); if (b) { l.splice(l.findIndex(x => String(x) === b.dataset.q), 1); ver(); } }; ver(); };
  // Aula especial de un curso: se elige de las que ya hay, para que la misma no quede escrita de dos maneras, o se agrega otra. nombres: las que hay
  G.campoAula = (id, v, nombres) => h`<div class="campo c-aula"><label for="${id}">Aula especial</label><select id="${id}">${G.opciones(G.unaDeCada([...nombres, v]).sort((a, b) => a.localeCompare(b, 'es', { numeric: true })), nombres.find(n => G.plano(n) === G.plano(v)) || v, 'En su salón')}<option value="+">Agregar otra…</option></select><input maxlength="60" placeholder="Laboratorio de Ciencias" aria-label="Nombre del aula" autocomplete="off" hidden><small>Laboratorio o taller que solo usa un grupo a la vez</small></div>`;
  G.unaDeCada = l => [...new Map(l.filter(Boolean).map(n => [G.plano(n), n]).reverse()).values()]; // la misma escrita con o sin tildes es una: queda como está la primera
  G.leerAula = z => { const s = G.$('.c-aula select', z), t = (s.value === '+' ? G.$('.c-aula input', z).value : s.value).replace(/\s+/g, ' ').trim(); return [...s.options].map(o => o.value).find(x => x && x !== '+' && G.plano(x) === G.plano(t)) || t; };
  document.addEventListener('change', e => { const x = e.target.closest?.('.c-aula'); if (!x || e.target.tagName !== 'SELECT') return; const n = G.$('input', x); n.hidden = !(n.required = e.target.value === '+'); if (n.required) n.focus(); });
  G.campoSesiones = (t, b) => { const m = new Map(); [...b].sort((x, y) => y - x).forEach(p => m.set(p, (m.get(p) || 0) + 1)); return h`<fieldset class="ancho c-ses"><legend class="et">${t}</legend><div>${m.size ? [...m].map(([p, c]) => filaSes(c, p)) : filaSes()}</div><p><button type="button" class="b b-chico" data-otra>${G.i('mas')} Sesiones de otro tamaño</button><span class="tenue" role="status"></span></p></fieldset>`; };
  G.leerSesiones = z => { const r = []; for (const f of G.$$('.c-fila', z)) { const [c, p] = G.$$('input', f).map(x => Math.round(+x.value) || 0); if (!c && !p) continue; if (c < 1 || c > 20 || p < 1 || p > 12) return null; r.push(...Array(c).fill(p)); } return r.sort((a, b) => b - a); };
  G.activarSesiones = el => G.$$('.c-ses', el).forEach(z => {
    const ver = () => { G.$$('.c-fila', z).forEach(f => { const [c, p] = G.$$('input', f), [a, b] = G.$$('span', f); a.textContent = +c.value === 1 ? 'sesión de' : 'sesiones de'; b.textContent = +p.value === 1 ? 'periodo' : 'periodos'; }); const l = G.leerSesiones(z); G.$('[role=status]', z).textContent = l?.length ? `${G.pl(l.reduce((a, b) => a + b, 0), 'periodo')} a la semana` : ''; };
    z.addEventListener('input', ver); z.addEventListener('click', e => { if (e.target.closest('[data-otra]')) { const d = document.createElement('div'); G.pintar(d, filaSes(1)); G.$('.c-fila', z).parentNode.append(d.firstElementChild); G.$$('.c-fila', z).at(-1).querySelectorAll('input')[1].focus(); } else if (e.target.closest('[data-quita]')) { if (G.$$('.c-fila', z).length > 1) e.target.closest('.c-fila').remove(); else G.$$('input', z).forEach(x => { x.value = ''; }); } else return; ver(); }); ver(); });
  G.imparte = (c, id) => c.docente_id === id || !!c.sesiones?.some(y => y.t?.includes(id)); // da ese curso, solo o con otros docentes
  G.num = v => (v === null || v === undefined || v === '' ? null : Number(v));

  // ---------- Fechas y textos ----------
  const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'], DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  G.MES = MES; G.DIA = DIA; const partes = f => String(f).slice(0, 10).split('-').map(Number);
  G.aFecha = f => { const [a, m, d] = partes(f); return new Date(a, m - 1, d); };
  G.iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  G.sumar = (f, n) => { const d = G.aFecha(f); d.setDate(d.getDate() + n); return G.iso(d); };
  G.fecha = f => { if (!f) return ''; if (/^\d{4}-\d\d-\d\dT/.test(f)) f = G.iso(new Date(f)); /* momento de la base (UTC) a fecha local */ const [a, m, d] = partes(f); return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${a}`; };
  G.fechaCorta = f => { const [, m, d] = partes(f); return `${d} ${MES[m - 1].slice(0, 3)}`; };
  G.fechaLarga = f => { const d = G.aFecha(f); return `${DIA[d.getDay()]} ${d.getDate()} de ${MES[d.getMonth()]} de ${d.getFullYear()}`; };
  G.rango = (a, b) => a === b ? G.fecha(a) : `${G.fecha(a)} al ${G.fecha(b)}`;
  G.momento = t => { if (!t) return ''; const d = new Date(t); return `${G.fecha(G.iso(d))} ${G.hora(d.toTimeString())}`; };
  // Las horas se guardan como 13:05 y se muestran como 1:05 pm. Un rato en la misma mitad del día lo dice una sola vez: 1:05 a 1:40 pm
  G.hora = t => { const m = /^(\d{1,2}):(\d\d)/.exec(t || ''); return m ? `${+m[1] % 12 || 12}:${m[2]} ${+m[1] % 24 < 12 ? 'am' : 'pm'}` : ''; };
  G.alas = t => { const x = G.hora(t); return x && `a la${x.startsWith('1:') ? '' : 's'} ${x}`; }; // a la 1:05 pm, a las 2:15 pm
  G.horas = (i, f, entre = ' a ') => { const a = G.hora(i), b = G.hora(f); return !a || !b ? a || b : (a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a) + entre + b; };
  // Lee la que se escribe: 1:05 pm, 105 p, 1:05, 13:05. Si no dice am ni pm es la más cercana a la que había; si no había, de 6 a 11 es de la mañana y lo demás, de la tarde. null si no se entiende
  G.leerHora = (t, antes) => { const m = /^(\d{1,2})[:.h ]?(\d\d)?\s*(?:([ap])\.?\s*(?:m\.?)?)?$/i.exec(String(t ?? '').trim()); if (!m) return null; let h1 = +m[1]; const min = +(m[2] || 0), ap = (m[3] || '').toLowerCase(), de = x => x * 60 + min; if (h1 > 23 || min > 59 || (ap === 'a' && h1 > 12) || (ap && !h1)) return null;
    if (h1 && h1 < 13) { const am = h1 % 12, pm = am + 12, y = /^(\d{1,2}):(\d\d)/.exec(antes || ''), va = y && +y[1] * 60 + +y[2]; h1 = ap ? (ap === 'a' ? am : pm) : y ? (Math.abs(de(am) - va) <= Math.abs(de(pm) - va) ? am : pm) : h1 > 5 && h1 < 12 ? am : pm; } return `${String(h1).padStart(2, '0')}:${String(min).padStart(2, '0')}`; };
  G.campoHora = valor => h`type="text" data-hora="${valor ? String(valor).slice(0, 5).padStart(5, '0') : ''}" value="${G.hora(valor)}" placeholder="7:30 am" maxlength="12" autocomplete="off" spellcheck="false"`;
  G.hoy = () => (G.ses && G.ses.hoy) || G.iso(new Date());
  G.plano = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  G.pl = (n, uno, varios) => `${n} ${n === 1 ? uno : varios || uno + 's'}`;
  // Primer nombre y primer apellido: María Catalina del Rosario Alvarado Hurtarte → María Alvarado; Ana de León Pérez → Ana de León
  G.breve = n => { const w = String(n || '').trim().split(/\s+/), une = k => { while (k > 1 && /^(de|del|la|las|los|y)$/i.test(w[k - 1])) k--; return k; }, fin = une(w.length - 1), k = une(fin - 1); return w.length < 3 || fin < 2 ? w.join(' ') : [w[0], ...w.slice(k, fin)].join(' '); };
  G.edad = f => { if (!f) return null; const n = G.aFecha(f), h0 = G.aFecha(G.hoy()); let e = h0.getFullYear() - n.getFullYear(); if (h0 < new Date(h0.getFullYear(), n.getMonth(), n.getDate())) e--; return e; };
  // Verificador del CUI/DPI de Guatemala (módulo 11). Solo advierte, no bloquea.
  G.dpiValido = t => { const c = String(t || '').replace(/\D/g, ''); if (c.length !== 13) return false; const d = +c.slice(9, 11); if (d < 1 || d > 22 || +c.slice(11) < 1) return false; let s = 0; for (let i = 0; i < 8; i++) s += +c[i] * (i + 2); return s % 11 === +c[8]; };

  // ---------- Tabla con búsqueda, orden y vista de tarjetas en el teléfono ----------
  // cols: [{ t: título, v: fila => texto/HTML, o: fila => valor para ordenar y buscar, c: clase }]
  G.tabla = (el, { cols, filas, vacio, buscar = true, placeholder, herramientas, orden, claseFila, pie, tope = 150, clave }) => {
    cols.forEach(c => { if (c.t === 'Salón' && !/nw/.test(c.c || '')) c.c = `${c.c || ''} nw`; }); let texto = '', ord = orden || null, cuantas = tope, datos = filas;
    G.pintar(el, h`${buscar || herramientas ? h`<div class="barra">${buscar ? h`<label class="buscador">${G.i('buscar')}<input type="search" placeholder="${placeholder || 'Buscar…'}" aria-label="Buscar"></label>` : ''}${herramientas || ''}<span class="cuenta" aria-live="polite"></span></div>` : ''}<div class="tabla-caja"><table class="tabla"><thead></thead><tbody></tbody></table></div><div class="mas"></div>`);
    const val = (c, f) => { const x = c.o ? c.o(f) : pasar(c.v(f)).replace(/<[^>]+>/g, ''); return x ?? ''; };
    const visibles = () => { const p = G.plano(texto).split(/\s+/).filter(Boolean); let r = p.length ? datos.filter(f => { const s = G.plano(cols.map(c => val(c, f)).join(' ')); return p.every(x => s.includes(x)); }) : [...datos];
      if (ord) { const c = cols[ord.i], p = c.p || (c.t === 'Salón' ? G.puesto : null); // p: puesto propio de la columna; los salones siguen el orden de los grados y no el alfabeto
        r.sort((a, b) => { const x = p ? p(a) : val(c, a), y = p ? p(b) : val(c, b), n = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es', { numeric: true }); return n ? n * (ord.d ? -1 : 1) : p === G.puesto ? G.enSalon(a, b) : 0; }); } return r; };
    const pinta = () => {
      const r = visibles(); G.pintar(G.$('thead', el), h`<tr>${cols.map((c, i) => c.t ? h`<th class="${c.c || ''}" ${ord && ord.i === i ? h`aria-sort="${ord.d ? 'descending' : 'ascending'}"` : ''}>${c.fijo ? c.t : h`<button type="button" data-orden="${i}">${c.t}${ord && ord.i === i ? G.i(ord.d ? 'abajo' : 'arriba') : ''}</button>`}</th>` : h`<th class="${c.c || ''}"><span class="oculto">Acciones</span></th>`)}</tr>`);
      G.pintar(G.$('tbody', el), r.length ? r.slice(0, cuantas).map(f => h`<tr class="${claseFila ? claseFila(f) : ''}" ${clave ? h`data-id="${clave(f)}"` : ''}>${cols.map(c => h`<td class="${c.c || ''}" data-t="${c.t}">${c.v(f)}</td>`)}</tr>`) : h`<tr class="sin"><td colspan="${cols.length}">${texto ? 'Ningún registro coincide con la búsqueda.' : vacio || 'Todavía no hay registros.'}</td></tr>`);
      G.pintar(G.$('.mas', el), r.length > cuantas ? h`<button type="button" class="b" data-mas>Mostrar más (${r.length - cuantas})</button>` : pie ? pie(r) : '');
      const n = G.$('.cuenta', el); if (n) n.textContent = r.length === datos.length ? G.pl(r.length, 'registro') : `${r.length} de ${datos.length}`;
    };
    el.oninput = e => { if (e.target.type === 'search' && e.target.closest('.buscador')) { texto = e.target.value; cuantas = tope; pinta(); } };
    el.onclick = e => { const o = e.target.closest('[data-orden]'); if (o) { const i = +o.dataset.orden; ord = ord && ord.i === i ? { i, d: !ord.d } : { i, d: false }; pinta(); } if (e.target.closest('[data-mas]')) { cuantas += 300; pinta(); } };
    pinta(); return { datos: d => { datos = d; pinta(); }, visibles, pinta, buscarTexto: t => { texto = t; const s = G.$('.buscador input', el); if (s) s.value = t; pinta(); } };
  };
  G.cargando = el => G.pintar(el, h`<div class="cargando" role="status"><span></span>Cargando…</div>`);
  G.vacio = (icono, titulo, texto, boton) => h`<div class="vacio">${G.i(icono)}<h3>${titulo}</h3><p>${texto || ''}</p>${boton || ''}</div>`;
  // Colores para distinguir cursos, docentes o salones: claros, con letra oscura, y ordenados para que los primeros se parezcan lo menos posible
  const COLORES = '#ffd54f #de99fd #64d0af #d2ddfe #fe9d70 #aaf2bf #ffb4d5 #71e0fb #b5df6d #fed7a7 #fb8ed5 #55cbe6 #fed0d7 #ff95a8 #f5a62e #77ea9e #76d276 #a5edef #febe94 #e4e495 #7ee5c4 #d8d552 #84bdfe #feaff0 #ffc34d #feb9ba #ff988d #ffcbf5 #c1a8fe #94d8fe #d3c3ff #51d0c7 #fed3c0 #aab2ff #6ee5dc #fec171 #aeeed8 #c2edaa #e9b8ff #b3cffe'.split(' ');
  G.colores = l => new Map(l.map((k, n) => [k, COLORES[n % COLORES.length]]));
  G.chip = (t, c) => h`<span class="chip ${c || ''}">${t}</span>`;

  // ---------- Librerías que se cargan solo al usarse ----------
  const cargadas = {}; G.libreria = src => (cargadas[src] = cargadas[src] || new Promise((ok, mal) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete cargadas[src]; mal(new Error('No se pudo cargar una parte de la página. Revisa tu internet e inténtalo de nuevo.')); }; document.head.append(s); }));

  // ---------- Archivos ----------
  G.bajar = (nombre, contenido, tipo) => { const u = URL.createObjectURL(contenido instanceof Blob ? contenido : new Blob([contenido], { type: tipo || 'application/json' })); const a = document.createElement('a'); a.href = u; a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
  G.excel = async (nombre, hojas) => { // hojas: [{ nombre, cols: [{t, w}], filas: [[…]] , titulo }]. Una celda con color va como { v, fondo, tinta }, en #rrggbb
    await G.libreria('lib/exceljs.min.js'); const wb = new window.ExcelJS.Workbook(); const color = 'FF' + ((G.ses?.institucion?.color) || '#005f99').slice(1).toUpperCase();
    for (const x of hojas) { const ws = wb.addWorksheet(x.nombre.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31), { views: [{ state: 'frozen', ySplit: x.titulo ? 2 : 1 }] }); if (x.titulo) { ws.addRow([x.titulo]).font = { bold: true, size: 13 }; }
      const r = ws.addRow(x.cols.map(c => c.t)); r.eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } }; c.alignment = { vertical: 'middle', wrapText: true }; }); x.filas.forEach(f => { const y = ws.addRow(f.map(v => (v?.fondo ? v.v : v))); f.forEach((v, k) => { if (v?.fondo) Object.assign(y.getCell(k + 1), { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + v.fondo.slice(1).toUpperCase() } }, font: { bold: true, color: { argb: 'FF' + v.tinta.slice(1).toUpperCase() } }, alignment: { horizontal: 'center' } }); }); }); x.cols.forEach((c, i) => { ws.getColumn(i + 1).width = c.w || Math.max(8, c.t.length + 3); }); }
    G.bajar(nombre.replace(/[^\p{L}\d ._-]/gu, '') + '.xlsx', new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  };
  G.leerExcel = async archivo => { // devuelve filas de texto
    const limpia = v => v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === 'object' ? (v.text ?? v.result ?? (v.richText || []).map(t => t.text).join('')) + '' : String(v).trim();
    if (/\.(csv|txt)$/i.test(archivo.name)) return G.leerPegado(await archivo.text());
    if (!/\.xlsx$/i.test(archivo.name)) throw new Error('Usa un archivo .xlsx o .csv. Si es .xls, guárdalo como .xlsx desde Excel.');
    await G.libreria('lib/exceljs.min.js'); const wb = new window.ExcelJS.Workbook(); try { await wb.xlsx.load(await archivo.arrayBuffer()); } catch { throw new Error('No se pudo leer el archivo. Guárdalo de nuevo como .xlsx desde Excel.'); }
    const r = []; wb.worksheets[0].eachRow(f => { const a = []; for (let i = 1; i <= f.cellCount; i++) a.push(limpia(f.getCell(i).value)); r.push(a); }); return r;
  };
  G.leerPegado = t => { const sep = t.includes('\t') ? '\t' : (t.split('\n')[0].match(/;/g) || []).length > (t.split('\n')[0].match(/,/g) || []).length ? ';' : ','; return t.replace(/\r/g, '').split('\n').filter(x => x.trim()).map(l => { if (sep === '\t') return l.split('\t').map(x => x.trim()); const r = []; let v = '', c = false; for (let i = 0; i < l.length; i++) { const x = l[i]; if (x === '"') { if (c && l[i + 1] === '"') { v += '"'; i++; } else c = !c; } else if (x === sep && !c) { r.push(v.trim()); v = ''; } else v += x; } r.push(v.trim()); return r; }); };
  G.comprimir = async (archivo, lado = 1400, tipo = 'image/jpeg') => { // reduce fotos antes de subirlas (el plan gratis tiene 1 GB)
    if (!/^image\//.test(archivo.type)) return archivo; let img; try { img = await createImageBitmap(archivo, { imageOrientation: 'from-image' }); } catch { throw new Error('No se pudo leer la imagen. Usa JPG, PNG o PDF.'); }
    const k = Math.min(1, lado / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); const x = c.getContext('2d'); if (tipo === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(img, 0, 0, c.width, c.height);
    return new Promise(ok => c.toBlob(ok, tipo, 0.78));
  };
  G.subir = async (carpeta, archivo) => {
    if (!archivo) return null; if (!/^(image\/|application\/pdf)/.test(archivo.type)) throw new Error('Solo se aceptan fotos (JPG, PNG) o PDF.'); const b = await G.comprimir(archivo); if (b.size > 3 * 1048576) throw new Error('El archivo pesa más de 3 MB. Redúcelo o toma una foto.');
    const ruta = `${G.ses.institucion.id}/${carpeta}/${crypto.randomUUID()}.${b.type === 'application/pdf' ? 'pdf' : 'jpg'}`; const { error } = await G.sb.storage.from('gestor').upload(ruta, b, { contentType: b.type }); if (error) throw fallar(error); return ruta;
  };
  G.verArchivo = async ruta => {
    const { data, error } = await G.sb.storage.from('gestor').createSignedUrl(ruta, 300); if (error) throw new Error('No se pudo abrir el archivo.');
    G.ventana({ titulo: 'Constancia', ancho: 'grande', cuerpo: /\.pdf$/.test(ruta) ? h`<p>El documento es un PDF.</p><p><a class="b b-1" href="${data.signedUrl}" target="_blank" rel="noopener">Abrir PDF</a></p>` : h`<img class="constancia" src="${data.signedUrl}" alt="Constancia adjunta">` });
  };
  G.publico = ruta => (ruta ? (/^(https?:|img\/|data:)/.test(ruta) ? ruta : `${cfg.url}/storage/v1/object/public/gestor-publico/${ruta}`) : null);

  // ---------- Impresión: vista previa y luego imprimir o guardar como PDF ----------
  // Hojas en pulgadas: [ancho, alto]. El oficio de Guatemala mide 21.59 x 33.02 cm
  const PAPEL = { carta: [8.5, 11], oficio: [8.5, 13], media: [8.5, 5.5] };
  // hojas puede ser una función: recibe la hoja elegida, para lo que se reparte según cuánto cabe. fija: esa impresión tiene su propio tamaño
  G.imprimir = o => {
    const { titulo, hoja = 'carta', horizontal, margen = '12mm', hojas, clase, cambiar, fija } = o;
    const [an, al] = horizontal ? [...PAPEL[hoja]].reverse() : PAPEL[hoja], papel = hoja === 'carta' ? `letter ${horizontal ? 'landscape' : 'portrait'}` : `${an}in ${al}in`;
    let p = G.$('#impresion'); if (p) p.remove(); const abiertas = G.$$('dialog[open]'); abiertas.forEach(d => d.close()); p = document.createElement('div'); p.id = 'impresion'; const est = document.createElement('style'); est.textContent = `@page { size: ${papel}; margin: ${margen}; }`;
    G.pintar(p, h`<div class="imp-barra"><strong>${titulo}</strong><span>${hoja === 'oficio' ? 'Al imprimir, elige papel oficio: 21.59 × 33.02 cm (8.5 × 13 pulgadas). También puedes “Guardar como PDF”.' : 'En la ventana de impresión puedes elegir “Guardar como PDF”.'}</span>${cambiar ? h`<button type="button" class="b" data-a="cambiar">Cambiar opciones</button>` : fija ? '' : h`<label class="imp-hoja">Hoja <select>${G.opciones([['carta', 'Carta'], ['oficio', 'Oficio']], hoja)}</select></label>`}<button type="button" class="b" data-a="cerrar">Cerrar</button><button type="button" class="b b-1" data-a="imprimir">${G.i('impresora')} Imprimir o guardar PDF</button></div><div class="imp-hojas ${clase || ''}" style="--an:${an}in;--al:${al}in;--mg:${margen}">${typeof hojas === 'function' ? hojas(hoja) : hojas}</div>`);
    p.prepend(est); const t0 = document.title; const cerrar = () => { p.remove(); document.title = t0; document.body.classList.remove('imprimiendo'); abiertas.forEach(d => d.isConnected && d.showModal()); };
    p._acciones = { cerrar, cambiar: () => { cerrar(); cambiar(); }, imprimir: async () => { await Promise.all(G.$$('img', p).map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))); document.title = titulo; window.print(); } };
    const sh = G.$('.imp-hoja select', p); if (sh) sh.onchange = () => { cerrar(); G.imprimir({ ...o, hoja: sh.value }); };
    document.body.append(p); document.body.classList.add('imprimiendo'); G.$('[data-a=imprimir]', p).focus();
    // En las listas la letra sale del alto que le toca a cada renglón. Un nombre que no cabe en su columna se achica para no partirse, solo uno larguísimo va en dos líneas; y si algo no cabe todavía, baja toda la letra
    const caben = l => { l.forEach(s => { s.style.cssText = ''; }); l.map(s => { const c = s.parentElement; return [s, (c.clientWidth - 2 * parseFloat(getComputedStyle(c).paddingLeft)) / s.offsetWidth, c.matches('.parado')]; }).forEach(([s, k, parado]) => { if (k < 1) s.style.cssText = `font-size:${Math.floor((parado ? k : Math.max(k, .7)) * 100)}%;white-space:${parado || k < .7 ? 'normal' : 'nowrap'}`; }); };
    const ajustar = () => G.$$('.imp-lista table', p).forEach(t => { const z = t.parentElement, l = G.$$(':is(.nom,.parado) span', t); t.style.fontSize = ''; let f = Math.min(12, .7 * (z.clientHeight - t.tHead.offsetHeight) / t.tBodies[0].rows.length); do { t.style.fontSize = `${f}px`; caben(l); f -= .5; } while (f > 6 && t.offsetHeight > z.clientHeight + 1); });
    ajustar(); if (document.fonts?.status === 'loading') document.fonts.ready.then(ajustar);
  };
  // Listas en papel: la tabla ocupa todo el ancho y sus renglones se reparten el alto que quede (.imp-lista). Si no caben en una hoja se reparten por igual, y cada una va completa, con su encabezado y su pie
  G.hojasLista = ({ titulo, sub, filas, tope, tabla, pie, estilo = '', inst }) => { const k = Math.ceil(filas.length / tope) || 1, t = Math.ceil(filas.length / k); return Array.from({ length: k }, (_, n) => { const l = filas.slice(n * t, n * t + t); return h`<section class="hoja hoja-h">${G.encabezado(titulo, k > 1 ? `${sub}, hoja ${n + 1} de ${k}` : sub, inst)}<div class="imp-lista" style="--n:${l.length || 1};${estilo}"><table>${tabla(l)}</table></div>${pie}</section>`; }); };
  // Firmas al pie de una lista del salón: su maestro guía (de Salones) y dirección (de Institución). Sin nombre queda la línea con el cargo
  // El establecimiento según el ciclo: uno cerrado se consulta e imprime con el nombre, las firmas y la nota mínima que tenía al cerrarlo
  G.inst = (c = G.ciclo) => { const i = G.ses.institucion; return c?.estado === 'cerrado' && c.foto ? { ...i, ...c.foto, config: { ...i.config, ...c.foto.config } } : i; };
  G.instDe = anio => G.inst(G.ses.ciclos?.find(c => c.anio === +anio && c.estado === 'cerrado') || null);
  G.firmasSalon = (guias, alto = 46) => { const d = G.inst().config?.director, una = (nombre, cargo) => h`<div>${nombre ? h`${nombre}<br>` : ''}<small>${cargo}</small></div>`; return h`<div class="firmas" style="padding-top:${alto}px">${una((guias || []).map(g => g.nombre).join(' / '), 'Maestro guía')}${una(d?.nombre, d?.cargo || 'Dirección')}</div>`; };
  G.encabezado = (titulo, sub, i = G.inst()) => { return h`<header class="imp-enc"><img src="${G.publico(i.logo) || 'images/logo.png'}" alt=""><div><strong>${i.nombre}</strong><span>${i.lugar || ''}</span></div><div class="imp-tit"><strong>${titulo}</strong><span>${sub || ''}</span></div></header>`; };

  // ---------- QR en SVG (nítido a cualquier tamaño) ----------
  G.qr = (texto, borde = 0) => { const q = window.qrcode(0, 'M'); q.addData(String(texto)); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) { let w = 1; while (x + w < n && q.isDark(y, x + w)) w++; d += `M${x + borde} ${y + borde}h${w}v1h-${w}z`; x += w - 1; } const t = n + borde * 2; return G.crudo(`<svg class="qr" viewBox="0 0 ${t} ${t}" shape-rendering="crispEdges" role="img" aria-label="Código QR"><rect width="${t}" height="${t}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`); };

  // ---------- Nombres y apellidos ----------
  // La base los guarda por separado y manda el nombre completo ya armado, en el orden que el establecimiento eligió en Institución: aparte para los estudiantes y para el
  // personal. Aquí solo se arma el de los catálogos, que vienen directo de su tabla. llave: siempre nombres y apellidos; con ella se reconoce a cada docente en un horario
  G.porApellidos = de => (G.ses?.institucion?.config?.nombres?.[de] || (de === 'estudiantes' ? 'apellidos' : 'nombres')) === 'apellidos';
  G.separados = () => G.ses?.nombres !== undefined; // una base anterior al 31 de diciembre de 2026 todavía los guarda juntos; las pantallas funcionan con las dos
  const juntos = (...p) => p.filter(Boolean).join(' '); G.unirNombre = (de, x) => (x.nombres === undefined ? x.nombre : G.porApellidos(de) ? juntos(x.apellidos, x.nombres) : juntos(x.nombres, x.apellidos));
  const conNombre = p => ({ ...p, nombre: G.unirNombre('personal', p), llave: p.nombres === undefined ? p.nombre : juntos(p.nombres, p.apellidos) });
  // Los campos de una ficha, y lo que se manda a guardar
  G.camposNombre = (de, x, mas = {}) => { const est = de === 'estudiantes'; if (!G.separados()) return G.campo({ n: 'nombre', t: est ? 'Apellidos y nombres' : 'Nombre completo', valor: x?.nombre, req: true, ancho: 'ancho', minlength: 3, ...mas });
    const l = [G.campo({ n: 'apellidos', t: 'Apellidos', valor: x?.apellidos, req: est, maxlength: 80, ...(est ? {} : { ayuda: x && !x.apellidos ? 'Faltan. Solo déjalos vacíos si no es una persona, como la cuenta del kiosco' : '' }), ...mas }), G.campo({ n: 'nombres', t: 'Nombres', valor: x?.nombres, req: true, maxlength: 80, ...mas })]; return h`${G.porApellidos(de) ? l : l.reverse()}`; };
  G.leerNombre = d => (G.separados() ? { apellidos: d.apellidos || '', nombres: d.nombres || '' } : { nombre: d.nombre });

  // Carné con QR (tamaño de tarjeta). Lo usan la administración y el estudiante en su consulta.
  // Los apellidos en un renglón y los nombres en otro, en el mismo orden en que se muestran. Si la base todavía los tiene juntos, van seguidos
  G.carne = a => { const inst = G.ses.institucion, l = a.apellidos && a.nombres ? [a.apellidos, a.nombres] : [a.nombre], dos = l.join(' ') === a.nombre ? l : l.reverse(), largo = dos[1] ? Math.max(...dos.map(x => x.length)) : 0; return h`<article class="carne"><header><img src="${G.publico(inst.logo) || 'images/logo.png'}" alt=""><div><strong>${inst.nombre_corto || inst.nombre}</strong>${inst.lugar || ''}</div></header><div class="quien"><strong ${largo > 22 ? h`style="font-size:${Math.max(9, Math.floor(616 / largo) / 2)}px"` : ''}>${dos[0]}${dos[1] ? h`<br>${dos[1]}` : ''}</strong><span>${a.salon}</span><span>${a.clave ? `Clave ${a.clave}. ` : ''}Ciclo ${a.ciclo}${a.jornada ? `, ${a.jornada.toLowerCase()}` : ''}</span><span class="cod">${a.codigo}</span></div><div class="codigo">${G.qr(a.codigo)}</div></article>`; };

  // ---------- Sonidos del lector ----------
  let ac; G.sonido = bien => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); (bien ? [[880, 0, .1], [1320, .1, .16]] : [[300, 0, .18], [220, .18, .28]]).forEach(([f, t, d]) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(.35, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + t + d); o.connect(g).connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + d); }); } catch { /* sin audio */ } };

  // ---------- Catálogos en memoria ----------
  let memo = {}; G.olvidar = (...k) => { if (!k.length) memo = {}; else k.forEach(x => Object.keys(memo).filter(m => m.startsWith(x)).forEach(m => delete memo[m])); };
  const porNombre = (G.porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const guardado = (k, f) => (memo[k] = memo[k] || f().catch(e => { delete memo[k]; throw e; }));
  // ---------- Orden de grados, salones y estudiantes: el mismo en listas, tablas, gráficas, impresiones y Excel ----------
  // Grados: como están en la tabla de Niveles, grados y jornadas. Salones: como sus grados y luego por sección.
  // Estudiantes: por salón; dentro del salón por clave, y quien no tiene clave va después en orden alfabético de apellidos, se muestre como se muestre su nombre.
  const puestos = {}, texto = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'es', { numeric: true });
  G.puesto = x => { const p = puestos[G.ciclo?.id] || {}, s = x && typeof x === 'object' ? x : { salon: x }; return p[s.seccion_id] ?? p[s.salon] ?? 99999; };
  G.porSalon = (a, b) => G.puesto(a) - G.puesto(b);
  const claves = {}, claveDe = x => x.clave ?? claves[x.matricula_id] ?? 99999; // los registros sin clave (permisos, sanciones…) la toman de la lista del salón
  G.enSalon = (a, b) => claveDe(a) - claveDe(b) || (a.apellidos !== undefined && b.apellidos !== undefined ? texto(a.apellidos, b.apellidos) || texto(a.nombres, b.nombres) : texto(a.nombre, b.nombre));
  G.porLista = (a, b) => G.porSalon(a, b) || G.enSalon(a, b);
  // Cursos: por salón, dentro del salón por su orden en la boleta y, si es el mismo, alfabético (la base pone al final los que empiezan con tilde)
  G.enCurso = (a, b) => (a.orden ?? 0) - (b.orden ?? 0) || texto(a.nombre, b.nombre); G.porCurso = (a, b) => G.porSalon(a, b) || G.enCurso(a, b);
  G.GRAVEDAD = ['leve', 'grave', 'muy grave'];
  G.cat = {
    secciones: (c = G.ciclo?.id) => guardado('secciones' + c, async () => { if (!c) return []; const [l, gr] = await Promise.all([G.q(G.sb.from('v_secciones').select().eq('ciclo_id', c)), G.cat.grados()]), p = new Map(gr.map((g, k) => [g.id, k])); l.sort((a, b) => p.get(a.grado_id) - p.get(b.grado_id) || texto(a.letra, b.letra)); puestos[c] = Object.fromEntries(l.flatMap((s, k) => [[s.salon, k], [s.id, k]])); return l; }),
    niveles: () => guardado('niveles', () => G.q(G.sb.from('niveles').select().order('orden'))), jornadas: () => guardado('jornadas', () => G.q(G.sb.from('jornadas').select().order('orden'))),
    grados: () => guardado('grados', async () => G.ordenarGrados(await G.q(G.sb.from('grados').select()), await G.cat.niveles())), personal: () => guardado('personal', async () => (await G.todo(() => G.sb.from('personal').select().order('id'))).map(conNombre).sort(porNombre)),
    // El personal con el nombre que tenía en el ciclo que se está viendo, si ya está cerrado
    personalCiclo: async (c = G.ciclo) => { const l = await G.cat.personal(); if (c?.estado !== 'cerrado' || !c.foto) return l; const f = await guardado('foto' + c.id, async () => (await G.q(G.sb.from('ciclos').select('p:foto->personal').eq('id', c.id)))[0]?.p || {}); return l.map(p => { const x = f[p.id]; return x ? conNombre({ ...p, ...(x.nombres === undefined ? { nombre: x.n } : { nombres: x.nombres, apellidos: x.apellidos }) }) : p; }).sort(porNombre); },
    alumnos: (c = G.ciclo?.id) => guardado('alumnos' + c, async () => { if (!c) return []; const [l, s] = await Promise.all([G.todo(() => G.sb.from('v_alumnos').select().eq('ciclo_id', c).order('matricula_id')), G.cat.secciones(c)]), p = new Map(s.map((x, k) => [x.id, k])); l.forEach(x => { claves[x.matricula_id] = x.clave; }); return l.sort((a, b) => p.get(a.seccion_id) - p.get(b.seccion_id) || G.enSalon(a, b)); }),
    faltas: () => guardado('faltas', async () => { const l = await G.q(G.sb.from('faltas').select().order('descripcion')); return l.sort((a, b) => G.GRAVEDAD.indexOf(a.gravedad) - G.GRAVEDAD.indexOf(b.gravedad) || texto(a.descripcion, b.descripcion)); }), roles: () => guardado('roles', () => G.q(G.sb.from('roles').select().order('id'))),
    aulas: () => guardado('aulas', () => G.q(G.sb.from('aulas').select('id,nombre,antes,unidas,horas,activa').order('nombre')).then(l => l.sort(porNombre)).catch(e => { if (/^(PGRST205|42P01)$/.test(e.codigo)) return null; throw e; })), // especiales. Nulo: la base todavía no tiene la lista (es del 28 de diciembre de 2026)
  };
  // Versión que necesita esta página y la que tiene la base (0 si es anterior a que existiera el número)
  G.VERSION_BASE = 27; let version; G.versionBase = async () => { if (!version) try { version = await G.rpc('version_base'); } catch (e) { if (e.codigo !== 'PGRST202') return G.VERSION_BASE; version = 1; } return version; };
  // Si dos grados tienen el mismo número, primero el que continúa una carrera y después el que la empieza
  G.ordenarGrados = (l, niveles) => { const n = new Map(niveles.map((x, k) => [x.id, k])), sigue = new Set(l.map(g => g.siguiente_id)); return l.sort((a, b) => n.get(a.nivel_id) - n.get(b.nivel_id) || a.orden - b.orden || sigue.has(b.id) - sigue.has(a.id) || texto(a.nombre, b.nombre)); };
  G.trabajo = l => l.filter(p => !/^inicio\.|^horarios\.avisos$/.test(p)); // permisos que abren algo: los del panel y los avisos solo muestran
  G.puede = (...p) => p.some(x => G.ses?.permisos?.includes(x));
  G.modulo = m => G.ses?.institucion?.modulos?.[m] !== false;
  // Salones de los ciclos abiertos: de ahí salen los roles automáticos de maestro guía y coordinador
  G.mando = async () => { const c = G.ses.ciclos.filter(x => x.estado !== 'cerrado').map(x => x.id); return c.length ? G.q(G.sb.from('v_secciones').select('id,salon,guias,coordinador_id').in('ciclo_id', c).order('id')) : []; };
  G.enGuia = (p, seccion) => G.puede(p) && (seccion ? G.ses.mis_guias.includes(seccion) : G.ses.mis_guias.length > 0); // permisos que solo valen en los salones donde es guía o coordinador
  G.opsSalon = (lista, valor, vacio) => { const g = {}; lista.forEach(s => (g[s.nivel] = g[s.nivel] || []).push(s)); return h`${vacio !== undefined ? h`<option value="">${vacio}</option>` : ''}${Object.entries(g).map(([n, l]) => h`<optgroup label="${n}">${l.map(s => h`<option value="${s.id}" ${String(s.id) === String(valor) ? h`selected` : ''}>${s.salon}</option>`)}</optgroup>`)}`; };
  // Buscador de estudiante con sugerencias (reemplaza elegir nivel → grado → alumno)
  G.buscaAlumno = async (el, { alElegir, filtro, valor }) => {
    let al = (await G.cat.alumnos()).filter(a => a.estado === 'activo'); if (filtro) al = al.filter(filtro); let elegido = null;
    G.pintar(el, h`<div class="campo ancho busca-alumno"><label>Estudiante <b class="req">*</b></label><input type="text" placeholder="Escribe el nombre, el código o el salón" autocomplete="off" role="combobox" aria-expanded="false"><div class="sugerencias" role="listbox" hidden></div></div>`);
    const inp = G.$('input', el), s = G.$('.sugerencias', el); let ops = [], foco = 0;
    const elegir = a => { elegido = a; inp.value = `${a.nombre}, ${a.salon}`; s.hidden = true; inp.setAttribute('aria-expanded', 'false'); alElegir && alElegir(a); };
    const pinta = () => { const p = G.plano(inp.value).split(/\s+/).filter(Boolean); ops = p.length ? al.filter(a => { const t = G.plano(`${a.nombre} ${a.codigo} ${a.salon}`); return p.every(x => t.includes(x)); }).slice(0, 12) : []; foco = 0; G.pintar(s, ops.length ? ops.map((a, i) => h`<button type="button" role="option" class="${i === foco ? 'foco' : ''}" data-i="${i}"><strong>${a.nombre}</strong><span>${a.salon}, ${a.codigo}</span></button>`) : p.length ? h`<p>Nadie coincide en este ciclo.</p>` : ''); s.hidden = !p.length; inp.setAttribute('aria-expanded', String(!s.hidden)); };
    inp.oninput = () => { if (elegido) { elegido = null; alElegir && alElegir(null); } pinta(); }; s.onmousedown = e => { const b = e.target.closest('[data-i]'); if (b) { e.preventDefault(); elegir(ops[+b.dataset.i]); } }; inp.onblur = () => setTimeout(() => { s.hidden = true; }, 150);
    inp.onkeydown = e => { if (s.hidden || !ops.length) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); foco = (foco + (e.key === 'ArrowDown' ? 1 : ops.length - 1)) % ops.length; G.$$('button', s).forEach((b, i) => b.classList.toggle('foco', i === foco)); G.$$('button', s)[foco].scrollIntoView({ block: 'nearest' }); } if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); elegir(ops[foco]); } };
    const a0 = valor && al.find(a => a.matricula_id === valor); if (a0) elegir(a0); return { valor: () => elegido, limpiar: () => { elegido = null; inp.value = ''; alElegir && alElegir(null); }, foco: () => inp.focus() };
  };
  // Hoja con usuarios y claves recién creados: se muestra una sola vez
  G.mostrarClaves = (cuentas, titulo) => {
    const bien = cuentas.filter(c => c.clave), mal = cuentas.filter(c => c.error), dir = location.href.split('#')[0].split('?')[0] + '?i=' + G.ses.institucion?.codigo;
    G.ventana({ titulo: titulo || 'Claves temporales', ancho: 'media', cuerpo: h`${bien.length ? h`<p class="nota">Anótalas o imprímelas ahora: por seguridad no se vuelven a mostrar. Cada persona la cambia al entrar por primera vez.</p><div class="tabla-caja"><table class="tabla"><thead><tr><th>Nombre</th><th>Usuario</th><th>Clave temporal</th></tr></thead><tbody>${bien.map(c => h`<tr><td data-t="Nombre">${c.nombre}</td><td data-t="Usuario"><code>${c.usuario}</code></td><td data-t="Clave"><code>${c.clave}</code></td></tr>`)}</tbody></table></div>` : ''}${mal.length ? h`<div class="nota mal"><strong>No se crearon ${mal.length}:</strong><ul>${mal.map(c => h`<li>${c.nombre}: ${G.mensaje({ message: c.error })}</li>`)}</ul></div>` : ''}${!cuentas.length ? h`<p>Todas esas personas ya tenían cuenta.</p>` : ''}`,
      botones: h`<button type="button" class="b" data-a="cerrar">Cerrar</button>${bien.length ? h`<button type="button" class="b b-1" data-a="hoja">${G.i('impresora')} Imprimir para repartir</button>` : ''}`,
      acciones: { hoja: () => G.imprimir({ titulo: 'Accesos', hojas: h`<section class="hoja talones">${bien.map(c => h`<article><img src="${G.publico(G.ses.institucion?.logo) || 'images/logo.png'}" alt=""><div><strong>${c.nombre}</strong>${c.salon ? h`<span>${c.salon}</span>` : ''}<p>Usuario: <code>${c.usuario}</code><br>Clave temporal: <code>${c.clave}</code></p><small>Entra con el código QR o en ${dir}. Al entrar te pedirá una clave nueva. No la compartas.</small></div>${G.qr(dir)}</article>`)}</section>` }) } });
  };
})();
