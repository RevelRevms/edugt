/* Avisos de cambio de clase: llegan al teléfono aunque la página esté cerrada.
   La base decide a quién avisar y la función gestor-avisos los manda; aquí solo se registra este equipo. */
(function () {
  const { h, $, i } = G; const movil = G.esApple || /android|mobile/i.test(navigator.userAgent), AQUI = movil ? 'este teléfono' : 'esta computadora';
  const puede = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window, bloqueado = () => puede() && Notification.permission === 'denied';
  const marca = () => 'avisos-' + G.uid; // recuerda que esta persona los activó aquí, para volver a registrarlos cuando entre
  const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), igual = (a, b) => a && a.byteLength === b.length && new Uint8Array(a).every((x, k) => x === b[k]);
  const equipo = () => (G.esApple ? 'iPhone o iPad' : /android/i.test(navigator.userAgent) ? 'Teléfono Android' : 'Computadora') + (G.esApp() ? ', como app' : '');
  const servidor = () => G.invocar('gestor-avisos', {});
  async function actual() { if (!puede() || Notification.permission !== 'granted') return null; const r = await navigator.serviceWorker.getRegistration(); return r ? r.pushManager.getSubscription() : null; }

  async function registrar(alEntrar) {
    const { clave } = await servidor(), k = bytes(clave); let r;
    try { await navigator.serviceWorker.register('sw.js'); r = await navigator.serviceWorker.ready; } catch { throw new Error('Los avisos solo funcionan en la dirección publicada de la página, que empieza con https.'); }
    let s = await r.pushManager.getSubscription(); if (s && !igual(s.options.applicationServerKey, k)) { await s.unsubscribe(); s = null; }
    if (!s) try { s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k }); } catch (e) { console.warn(e); throw new Error(Notification.permission === 'denied' ? BLOQUEO : 'Este navegador no pudo activar los avisos. Prueba con Chrome y revisa tu internet.'); }
    const j = s.toJSON(), d = await G.rpc('guardar_dispositivo', { p: { destino: s.endpoint, llave: j.keys.p256dh, secreto: j.keys.auth, nombre: equipo(), al_entrar: !!alEntrar } });
    G.guardarLocal(marca(), { al_entrar: !!alEntrar, dia: G.hoy() }); return d;
  }
  const BLOQUEO = 'Los avisos de esta página están bloqueados. Toca el ícono a la izquierda de la dirección, entra a Permisos y permite las notificaciones.';
  async function activar(alEntrar) { // el permiso se pide de inmediato, mientras cuenta como respuesta al toque
    const p = await Notification.requestPermission(); if (p === 'denied') throw new Error(BLOQUEO); if (p !== 'granted') throw new Error('Para activarlos, elige Permitir cuando el navegador pregunte.'); return registrar(alEntrar);
  }

  // Al entrar: si esta persona ya los tenía aquí se renuevan; si eran de otra persona, dejan de llegar a este equipo
  G.avisosAlEntrar = async () => {
    try { const s = await actual(), m = G.leerLocal(marca(), null); if (!G.ses?.avisos || !m) { if (s) await s.unsubscribe(); return; } if (m.dia !== G.hoy() && Notification.permission === 'granted') await registrar(m.al_entrar); } catch (e) { console.warn(e); }
  };
  // Al cerrar la sesión a mano dejan de llegar aquí. Vuelven solos cuando la misma persona entre otra vez
  G.avisosAlSalir = async () => { try { const m = G.leerLocal(marca(), null); if (!m) return; const s = await actual(); if (s) await G.sb.rpc('quitar_dispositivo', { p_destino: s.endpoint }); G.guardarLocal(marca(), { ...m, dia: '' }); } catch (e) { console.warn(e); } };

  // ---------- Renglón en la tarjeta de clases de Inicio ----------
  G.avisosPie = async caja => {
    if (!caja || !G.ses.avisos || (!puede() && !G.esApple)) return; const s = await actual().catch(() => null), si = s && G.leerLocal(marca(), null), prueba = G.puede('institucion.editar') ? h`<button type="button" class="b b-chico" data-a="probaraviso" title="Envía a cada docente su próximo aviso, marcado como prueba">Probar</button>` : '';
    G.pintar(caja, si ? h`<p class="corto">${i('campana')}<span>Los avisos llegan a ${AQUI}</span></p><span class="par">${prueba}<button type="button" class="b b-chico" data-a="avisos">Ver</button></span>`
      : h`<p>${i('campana')}<span>Te avisamos en ${AQUI} ${G.pl(G.ses.avisos, 'minuto')} antes de terminar cada clase y te decimos a qué salón sigues.</span></p><span class="par">${prueba}<button type="button" class="b b-1 b-chico" data-a="avisos">Activar</button></span>`); caja.hidden = false;
  };

  // ---------- Ventana ----------
  G.verAvisos = async () => {
    const s = await actual(); let d = await G.rpc('mis_avisos', { p_destino: s?.endpoint || null });
    const v = G.ventana({ titulo: 'Avisos de cambio de clase', cuerpo: h`<div id="av"></div>`, botones: h`<span id="ab"></span>`, alCerrar: () => G.avisosPie($('#pie-avisos')),
      acciones: {
        activar: async () => { d = await activar($('[name=ae]', v.el)?.checked); G.aviso(`Listo. Los avisos llegarán a ${AQUI}.`); pinta(); },
        probar: async () => { const x = (await actual())?.endpoint; await G.rpc('probar_aviso', { p_destino: x }); await servidor(); d = await G.rpc('mis_avisos', { p_destino: x }); if (!d.este) { pinta(); throw new Error('El registro de este equipo ya no servía. Actívalo de nuevo.'); } if (d.este.error) throw new Error('El aviso no se pudo entregar. Intenta de nuevo en un momento.'); G.aviso('Enviado. Debe aparecer en unos segundos.'); },
        quitar: async () => { const x = await actual(); if (x) { await G.rpc('quitar_dispositivo', { p_destino: x.endpoint }); await x.unsubscribe(); } G.guardarLocal(marca(), null); d = await G.rpc('mis_avisos'); G.aviso(`Ya no llegarán a ${AQUI}.`); pinta(); },
        instalar: () => { v.cerrar(); return G.instalar(); } } });
    function pinta() {
      const on = !!d.este, sin = !puede(), iphone = sin && G.esApple && !G.esApp();
      G.pintar($('#av', v.el), h`<p>${G.pl(d.minutos, 'minuto')} antes de terminar cada clase te decimos a qué salón sigues, aunque el teléfono esté bloqueado o la página cerrada.</p>
        ${iphone ? h`<p class="nota ojo">En iPhone y iPad los avisos solo llegan a la app instalada. Instálala, ábrela desde su ícono y actívalos ahí.</p>` : sin ? h`<p class="nota ojo">Este navegador no permite avisos. Prueba con Chrome.</p>` : !on && bloqueado() ? h`<p class="nota ojo">${BLOQUEO}</p>` : ''}
        ${on && !d.programado ? h`<p class="nota ojo">Por ahora los avisos no están saliendo. ${G.ses.es_admin ? 'Avisa al administrador de la plataforma.' : 'Avisa a la administración.'}</p>` : ''}
        ${sin ? '' : G.campo({ n: 'ae', t: 'Avisarme también antes de entrar', tipo: 'check', valor: on ? d.este.al_entrar : false, ayuda: 'Para la primera clase del día' })}
        <h3>Hoy</h3>${d.hoy.length ? h`<ul class="lineas avisos-hoy"></ul>` : h`<p class="tenue">${d.motivo}</p>`}${on && d.otros ? h`<p class="tenue">También los tienes activados en ${G.pl(d.otros, 'equipo')} más.</p>` : ''}`);
      const c = $('[name=ae]', v.el), lista = $('.avisos-hoy', v.el), ver = () => { if (!lista) return; const l = d.hoy.filter(x => x.tipo === 'salida' || c?.checked); G.pintar(lista, l.map(x => h`<li class="${x.paso ? 'paso' : ''}"><span class="num nw">${G.hora(x.hora)}</span><div><strong>${x.titulo}</strong><p>${x.cuerpo.replace(/(\d) ([ap]m)/g, '$1\u00a0$2')}</p></div></li>`)); }; ver();
      if (c) c.onchange = () => { ver(); if (on) G.ocupar(c, async () => { d = await registrar(c.checked); }); };
      G.pintar($('#ab', v.el), on ? h`<button type="button" class="b" data-a="quitar">Desactivar</button><button type="button" class="b b-1" data-a="probar">Enviar prueba</button>` : iphone ? h`<button type="button" class="b" data-a="cerrar">Cerrar</button><button type="button" class="b b-1" data-a="instalar">Cómo instalarla</button>` : sin || bloqueado() ? h`<button type="button" class="b b-1" data-a="cerrar">Entendido</button>` : h`<button type="button" class="b" data-a="cerrar">Ahora no</button><button type="button" class="b b-1" data-a="activar">Activar en ${AQUI}</button>`);
    }
    pinta();
  };

  // ---------- Botón "Probar" de Inicio, para quien administra: a cada docente la suya, y a uno mismo la propia ----------
  // El servicio de la página avisa cuando muestra una notificación: así se distingue si no llegó o si el equipo la oculta
  const mostrada = ms => new Promise(ok => { const fin = v => { clearTimeout(t); navigator.serviceWorker.removeEventListener('message', oye); ok(v); }, oye = e => { if (e.data?.aviso) fin(true); }, t = setTimeout(() => fin(false), ms); navigator.serviceWorker.addEventListener('message', oye); navigator.serviceWorker.startMessages(); });
  G.probarAviso = async () => {
    let x = (await actual())?.endpoint, d = x && await G.rpc('mis_avisos', { p_destino: x }); if (!d?.este) { d = await activar(false); x = (await actual()).endpoint; G.avisosPie($('#pie-avisos')); } // la primera vez se activa aquí mismo
    if (d.docentes && !(await G.confirmar('Probar los avisos', `Le llegará su próximo aviso, marcado como prueba, a ti y a ${G.pl(d.docentes, 'persona')} más que los ${d.docentes === 1 ? 'activó' : 'activaron'}.`, 'Enviar'))) return;
    const llego = mostrada(12000), r = await G.rpc('probar_todos'); await servidor(); const { este } = await G.rpc('mis_avisos', { p_destino: x }); if (!este || este.error) throw new Error('La notificación no se pudo entregar. Intenta de nuevo.');
    const otros = r.enviados > 1 ? ` También se envió a ${G.pl(r.enviados - 1, 'docente')}.` : ''; if (!(await llego)) throw new Error(`Se envió, pero todavía no llega a este navegador. Revisa tu internet, recarga la página y prueba otra vez.${otros}`);
    G.aviso(`El navegador ya mostró tu notificación. Si no la ves, ${movil ? 'permite las notificaciones del navegador en los ajustes del teléfono' : 'actívalas en Windows: Configuración, Sistema, Notificaciones'}.${otros}`, 'bien', 11000);
  };
})();
