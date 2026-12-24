/* Chat del personal: un globo que acompaña todas las pantallas. Clic para abrir, arrastrar para moverlo. */
(function () {
  const { h, $, i } = G; let raiz = null, dueno = null, desmontar = () => {};
  const permitido = () => G.ses?.tipo === 'personal' && G.modulo('chat') && G.puede('chat.usar');

  G.chat = {
    quitar() { desmontar(); desmontar = () => {}; raiz?.remove(); raiz = null; dueno = null; document.documentElement.classList.remove('chat-en-esquina'); },
    // Se llama cada vez que se dibuja el sistema: aparece, sigue igual o se quita según el módulo y el permiso
    montar() { if (!permitido()) return this.quitar(); if (raiz && dueno === G.ses.id) return; this.quitar(); dueno = G.ses.id; crear(); },
  };

  function crear() {
    const yo = G.ses.id, K = { visto: `chat-visto-${yo}`, lugar: 'chat-lugar' }; let ultimo = 0, visto = G.leerLocal(K.visto, null), sin = 0, abierto = false, vivo = false, turno = 0, trayendo = null;
    raiz = document.createElement('div'); raiz.id = 'chat-flotante';
    G.pintar(raiz, h`<section class="chat-panel" role="dialog" aria-label="Chat del personal" hidden><header><strong>Chat del personal</strong><small role="status">Conectando…</small><button type="button" class="b-icono" aria-label="Cerrar chat">${i('x')}</button></header><div class="chat-lista" aria-live="polite" tabindex="0"><p class="tenue">Todavía no hay mensajes.</p></div><form><input type="text" name="texto" maxlength="1000" placeholder="Escribe un mensaje" aria-label="Mensaje" autocomplete="off"><button class="b b-1" type="submit" aria-label="Enviar">${i('enviar')}</button></form></section><button type="button" class="chat-boton" aria-expanded="false" title="Clic para abrir. Arrástralo para moverlo.">${i('chat')}<span class="punto" hidden></span></button>`);
    document.body.append(raiz); const boton = $('.chat-boton', raiz), panel = $('.chat-panel', raiz), lista = $('.chat-lista', raiz), f = $('form', raiz), punto = $('.punto', raiz), estado = $('small', raiz);

    // ---------- Lugar: distancia a la esquina de abajo a la derecha, siempre dentro de la pantalla ----------
    let lugar = { d: 22, b: 22, ...(G.leerLocal(K.lugar, null) || {}) }; const LADO = 58, entre = (v, a, b) => Math.min(Math.max(v, a), Math.max(a, b));
    const colocar = () => {
      const W = innerWidth, H = innerHeight, d = entre(lugar.d, 8, W - LADO - 8), b = entre(lugar.b, 8, H - LADO - 60), x = W - d - LADO, y = H - b - LADO; boton.style.left = x + 'px'; boton.style.top = y + 'px'; document.documentElement.classList.toggle('chat-en-esquina', d < 110 && b < 110);
      if (!abierto) return; const w = panel.offsetWidth, a = panel.offsetHeight, izq = x + LADO / 2 > W / 2; let px = izq ? x + LADO - w : x, py = y - a - 10;
      if (py < 58) { if (y + LADO + 10 + a <= H - 8) py = y + LADO + 10; else { px = izq ? x - w - 10 : x + LADO + 10; py = y + LADO - a; } } // arriba, abajo o al lado del globo
      panel.style.left = entre(px, 8, W - w - 8) + 'px'; panel.style.top = entre(py, 58, H - a - 8) + 'px';
    };
    let ini = null, movio = false;
    boton.addEventListener('pointerdown', e => { if (e.button) return; ini = { x: e.clientX, y: e.clientY, d: innerWidth - boton.offsetLeft - LADO, b: innerHeight - boton.offsetTop - LADO }; movio = false; boton.setPointerCapture(e.pointerId); });
    boton.addEventListener('pointermove', e => { if (!ini) return; const dx = e.clientX - ini.x, dy = e.clientY - ini.y; if (!movio && Math.hypot(dx, dy) < 6) return; movio = true; boton.classList.add('arrastrando'); lugar = { d: ini.d - dx, b: ini.b - dy }; colocar(); });
    const soltar = () => { if (!ini) return; ini = null; boton.classList.remove('arrastrando'); if (movio) { lugar = { d: innerWidth - boton.offsetLeft - LADO, b: innerHeight - boton.offsetTop - LADO }; G.guardarLocal(K.lugar, lugar); } }; boton.addEventListener('pointerup', soltar); boton.addEventListener('pointercancel', soltar);
    boton.addEventListener('click', () => { if (movio) { movio = false; return; } abrir(!abierto); });
    boton.addEventListener('keydown', e => { const p = { ArrowLeft: [24, 0], ArrowRight: [-24, 0], ArrowUp: [0, 24], ArrowDown: [0, -24] }[e.key]; if (!p) return; e.preventDefault(); lugar = { d: innerWidth - boton.offsetLeft - LADO + p[0], b: innerHeight - boton.offsetTop - LADO + p[1] }; colocar(); soltar(); G.guardarLocal(K.lugar, lugar); });

    // ---------- Mensajes ----------
    const cuando = t => { const x = G.momento(t), hoy = G.fecha(G.hoy()); return x.startsWith(hoy) ? x.slice(hoy.length).trim() : x; };
    const contar = () => { if (abierto && !document.hidden) { sin = 0; if (ultimo && visto !== ultimo) { visto = ultimo; G.guardarLocal(K.visto, visto); } } punto.hidden = !sin; punto.textContent = sin > 99 ? '99+' : sin; boton.setAttribute('aria-label', `${abierto ? 'Cerrar' : 'Abrir'} chat${sin ? `, ${G.pl(sin, 'mensaje sin leer', 'mensajes sin leer')}` : ''}`); };
    const traer = () => (trayendo = trayendo || (async () => {
      const q = () => G.sb.from('chat_mensajes').select(), n = ultimo ? await G.q(q().gt('id', ultimo).order('id').limit(200)) : (await G.q(q().order('id', { ascending: false }).limit(80))).reverse(); if (!raiz) return;
      if (visto === null) { visto = n.at(-1)?.id || 0; G.guardarLocal(K.visto, visto); } if (!n.length) return; if (!ultimo) lista.replaceChildren(); const abajo = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 80; let nuevos = 0, mio = false;
      for (const m of n) { if (m.id <= ultimo) continue; ultimo = m.id; const propio = m.creado_por === yo; mio = mio || propio; if (!propio && m.id > visto) nuevos++; const d = document.createElement('div'); d.className = 'globo' + (propio ? ' mio' : ''); G.pintar(d, h`<b class="de">${propio ? 'Tú' : m.autor}</b>${m.texto}<small>${cuando(m.creado)}</small>`); lista.append(d); }
      sin += nuevos; if (abajo || mio) lista.scrollTop = lista.scrollHeight; if (nuevos && !abierto) { boton.classList.remove('late'); void boton.offsetWidth; boton.classList.add('late'); } contar();
    })().finally(() => { trayendo = null; }));
    const callado = () => traer().catch(() => {});
    const abrir = v => { abierto = v; panel.hidden = !v; raiz.classList.toggle('abierto', v); boton.setAttribute('aria-expanded', String(v)); colocar(); contar(); if (v) { lista.scrollTop = lista.scrollHeight; f.texto.focus(); callado(); } else boton.focus({ preventScroll: true }); };
    $('header .b-icono', panel).onclick = () => abrir(false); panel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); abrir(false); } });
    f.onsubmit = e => { e.preventDefault(); const t = f.texto.value.trim(); if (!t) return; G.ocupar($('button', f), async () => { await G.q(G.sb.from('chat_mensajes').insert({ texto: t })); f.texto.value = ''; f.texto.focus(); await trayendo; await traer(); }); };

    // En vivo mientras haya conexión. Si se corta, pregunta cada 20 segundos con el chat abierto y cada minuto cerrado.
    const canal = G.sb.channel('chat-' + G.ses.institucion.id).on('postgres_changes', { event: 'INSERT', schema: 'gestor', table: 'chat_mensajes' }, async () => { await trayendo; callado(); }).subscribe(e => { vivo = e === 'SUBSCRIBED'; estado.textContent = vivo ? 'En vivo' : 'Se actualiza cada 20 s'; if (vivo) callado(); });
    const reloj = setInterval(() => { turno++; if (!vivo && !document.hidden && (abierto || turno % 3 === 0)) callado(); }, 20000), volver = () => { if (!document.hidden) callado(); };
    addEventListener('resize', colocar); document.addEventListener('visibilitychange', volver);
    desmontar = () => { clearInterval(reloj); removeEventListener('resize', colocar); document.removeEventListener('visibilitychange', volver); G.sb.removeChannel(canal); };
    colocar(); contar(); callado();
  }
})();
