/* Fechas como se escriben en Guatemala: día/mes/año, en cualquier navegador.
   El campo de fecha del navegador usa el orden del idioma en que está instalado (en inglés, mes/día/año) y eso no se puede cambiar desde la página.
   Por eso cada <input type="date"> o type="month"> que dibuja G.pintar se convierte aquí: se escribe 30/12/2026 o se elige en un calendario en español.
   Para el resto del código no cambia nada: .value sigue siendo 2026-12-30 (o 2026-12), vacío si no hay fecha, y avisa con «input» y «change». */
(function () {
  const { h, $, $$ } = G, texto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value'), leer = x => texto.get.call(x), poner = (x, t) => texto.set.call(x, t), dos = n => String(n).padStart(2, '0');
  const esMes = x => x.dataset.fecha === 'mes', nombreMes = f => `${G.MES[+f.slice(5, 7) - 1]} ${f.slice(0, 4)}`, muestra = (x, f) => (!f ? '' : esMes(x) ? nombreMes(f) : G.fecha(f));
  // Lo escrito, como lo guarda la base. '' si está vacío, a medias o si ese día no existe
  const aIso = t => { let m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(t = t.trim()); if (m) m = [0, m[3], m[2], m[1]]; else m = /^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4}|\d\d)$/.exec(t); if (!m) return ''; let a = +m[3]; if (m[3].length === 2) { a += 2000; if (a > new Date().getFullYear() + 10) a -= 100; } const f = `${a}-${dos(m[2])}-${dos(m[1])}`; return a >= 1900 && G.iso(new Date(a, m[2] - 1, +m[1])) === f ? f : ''; };
  const valor = x => (esMes(x) ? x._mes || '' : aIso(leer(x))), fuera = (x, f) => { const a = x.getAttribute('min'), b = x.getAttribute('max'); return a && f < a ? `No puede ser antes del ${G.fecha(a)}` : b && f > b ? `No puede ser después del ${G.fecha(b)}` : ''; };
  const revisa = x => { const t = leer(x).trim(), f = valor(x), e = !t || esMes(x) ? '' : f ? fuera(x, f) : /^\d\d\/\d\d\/\d{4}$/.test(t) ? 'Esa fecha no existe' : 'Escribe la fecha así: día/mes/año'; x.setCustomValidity(e); return e; };
  const fijar = (x, f) => { if (esMes(x)) x._mes = /^\d{4}-\d\d/.test(f) ? f.slice(0, 7) : ''; poner(x, muestra(x, esMes(x) ? x._mes : aIso(String(f || '').slice(0, 10)))); x._ult = valor(x); revisa(x); };
  const avisar = (x, t) => { const e = new Event(t, { bubbles: true }); e._fecha = true; x.dispatchEvent(e); };

  // ---------- Convertir los campos que se acaban de dibujar ----------
  G.conFechas = el => $$('input[type=date],input[type=month]', el).forEach(x => {
    const f = x.getAttribute('value') || '', mes = x.type === 'month', c = document.createElement('span'), b = document.createElement('button'); x.dataset.fecha = mes ? 'mes' : 'dia'; x.type = 'text'; x.autocomplete = 'off';
    if (mes) x.readOnly = true; else { x.placeholder = 'dd/mm/aaaa'; x.inputMode = 'numeric'; }
    c.className = 'c-fecha'; if (x.style.maxWidth) c.style.maxWidth = x.style.maxWidth; b.type = 'button'; b.className = 'b-icono'; b.tabIndex = -1; b.disabled = x.disabled; b.title = 'Abrir calendario'; b.setAttribute('aria-label', 'Abrir calendario'); G.pintar(b, G.i('calendario')); x.replaceWith(c); c.append(x, b);
    Object.defineProperty(x, 'value', { configurable: true, get: () => valor(x), set: v => fijar(x, v) }); fijar(x, f);
  });

  // ---------- Escribir ----------
  document.addEventListener('input', e => { const x = e.target; if (x.dataset?.fecha !== 'dia' || e._fecha) return; let t = leer(x); const iso = /^\d{4}-\d\d-\d\d$/.test(t) && aIso(t);
    if (iso) t = G.fecha(iso); else if (!/^delete/.test(e.inputType || '') && x.selectionStart === t.length) { // las diagonales se ponen solas
      t = t.replace(/[^\d/. -]/g, '').replace(/[. -]/g, '/').replace(/\/+/g, '/').replace(/^\//, '').replace(/^(\d)\//, '0$1/').replace(/^(\d\d\/)(\d)\//, '$10$2/').replace(/^(\d\d)(?=\d)/, '$1/').replace(/^(\d\d\/\d\d)(?=\d)/, '$1/').replace(/^(\d\d|\d\d\/\d\d)$/, '$1/').slice(0, 10); }
    if (t !== leer(x)) poner(x, t); if (!revisa(x) && t.length === 10 && valor(x) !== x._ult) setTimeout(() => { if (x.isConnected && valor(x) && valor(x) !== x._ult) { x._ult = valor(x); avisar(x, 'change'); } });
  }, true);
  // Al salir del campo. Si la fecha no sirve se avisa, y lo que depende de ella no se entera; fuera de un formulario vuelve la que estaba
  document.addEventListener('change', e => { const x = e.target; if (x.dataset?.fecha !== 'dia' || e._fecha) return; if (valor(x)) poner(x, G.fecha(valor(x))); const mal = revisa(x);
    if (mal) { e.stopImmediatePropagation(); G.aviso(`${mal}.`, 'mal'); if (!x.form) x.value = x._ult; } else if (!leer(x) && x.closest('.filtros')) { e.stopImmediatePropagation(); x.value = x._ult; } /* un filtro no se queda sin fecha */ else if (e.isTrusted) { if (valor(x) === x._ult) e.stopImmediatePropagation(); else x._ult = valor(x); } }, true);

  // ---------- Calendario ----------
  let ab = null; // el abierto: { x: campo, z: caja, f: día señalado, v: dias, meses o anios }
  const cerrar = vuelve => { if (!ab) return; const { x, z } = ab; ab = null; z.remove(); if (vuelve && x.isConnected) x.focus({ preventScroll: true }); };
  const colocar = () => { if (!ab) return; const r = ab.x.getBoundingClientRect(), w = ab.z.offsetWidth, a = ab.z.offsetHeight; if (!ab.x.isConnected || r.bottom < 0 || r.top > innerHeight) return cerrar(); ab.z.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`; ab.z.style.top = `${r.bottom + 4 + a < innerHeight ? r.bottom + 4 : Math.max(8, r.top - a - 4 > 0 ? r.top - a - 4 : innerHeight - a - 8)}px`; };
  const mes = (f, n) => { const [a, m, d] = f.split('-').map(Number), u = new Date(a, m + n, 0).getDate(); return G.iso(new Date(a, m - 1 + n, Math.min(d, u))); };
  const dibujar = foco => {
    const { x, z, f, v } = ab, [a, m] = f.split('-').map(Number), hoy = G.hoy(), va = valor(x), no = (d, n) => { const p = x.getAttribute('min'), q = x.getAttribute('max'); return (p && d < p.slice(0, n)) || (q && d > q.slice(0, n)); };
    const boton = (d, t, n, eti, clase = '') => h`<button type="button" data-d="${d}" class="${clase} ${va.slice(0, n) === d ? 'va' : ''} ${hoy.slice(0, n) === d ? 'hoy' : ''}" ${eti ? h`aria-label="${eti}"` : ''} ${va.slice(0, n) === d ? h`aria-current="date"` : ''} tabindex="${f.slice(0, n) === d ? 0 : -1}" ${no(d, n) ? h`disabled` : ''}>${t}</button>`;
    let tit, caja; const a0 = a - (a % 12);
    if (v === 'dias') { const ini = G.sumar(`${f.slice(0, 7)}-01`, -G.aFecha(`${f.slice(0, 7)}-01`).getDay()); tit = `${G.MES[m - 1]} ${a}`; caja = h`<div class="cal-d" aria-hidden="true">${G.DIA.map(d => h`<span>${d.slice(0, 2)}</span>`)}</div><div class="cal-r r7">${Array.from({ length: 42 }, (_, k) => G.sumar(ini, k)).map(d => boton(d, +d.slice(8), 10, G.fechaLarga(d), d.slice(0, 7) === f.slice(0, 7) ? '' : 'otro'))}</div>`; }
    else if (v === 'meses') { tit = a; caja = h`<div class="cal-r r3">${G.MES.map((t, k) => boton(`${a}-${dos(k + 1)}`, t, 7))}</div>`; }
    else { tit = `${a0} a ${a0 + 11}`; caja = h`<div class="cal-r r3">${Array.from({ length: 12 }, (_, k) => boton(String(a0 + k), a0 + k, 4))}</div>`; }
    G.pintar(z, h`<div class="cal-t"><button type="button" class="b-icono" data-p="-1" aria-label="Anterior">${G.i('izq')}</button>${v === 'anios' ? h`<b>${tit}</b>` : h`<button type="button" class="cal-n" data-sube title="${v === 'dias' ? 'Elegir otro mes o año' : 'Elegir otro año'}">${tit} ${G.i('abajo')}</button>`}<button type="button" class="b-icono" data-p="1" aria-label="Siguiente">${G.i('der')}</button></div>${caja}<div class="cal-p"><button type="button" data-hoy ${no(hoy, 10) ? h`disabled` : ''}>${esMes(x) ? 'Este mes' : 'Hoy'}</button>${x.required || esMes(x) || !leer(x) || x.closest('.filtros') ? '' : h`<button type="button" data-nada>Quitar fecha</button>`}</div>`);
    if (foco) ($('.cal-r [tabindex="0"]:not(:disabled)', z) || $('.cal-r button:not(:disabled)', z) || $('.cal-t button', z)).focus({ preventScroll: true }); colocar();
  };
  const elegir = f => { const { x } = ab; cerrar(true); if (esMes(x)) f = f.slice(0, 7); if (f === valor(x) && (f || !leer(x))) return; fijar(x, f); avisar(x, 'input'); avisar(x, 'change'); };
  const abrir = x => {
    cerrar(); if (x.disabled) return; const z = document.createElement('div'), b = x.getAttribute('max'), a = x.getAttribute('min'); let f = valor(x) || G.hoy(); if (f.length === 7) f += '-01'; if (b && f > b) f = b; if (a && f < a) f = a;
    z.className = 'cal'; z.setAttribute('role', 'dialog'); z.setAttribute('aria-label', 'Calendario'); z.setAttribute('popover', 'manual'); (x.closest('dialog') || document.body).append(z); try { z.showPopover(); } catch { /* navegador sin popover */ } ab = { x, z, f, v: esMes(x) ? 'meses' : 'dias' };
    z.addEventListener('click', e => { e.stopPropagation(); const q = e.target.closest('button'); if (!q || !ab) return; const n = { dias: 1, meses: 12, anios: 144 }[ab.v];
      if (q.dataset.p) { ab.f = mes(ab.f, q.dataset.p * n); dibujar(); $(`[data-p="${q.dataset.p}"]`, z).focus(); } else if (q.dataset.sube !== undefined) { ab.v = ab.v === 'dias' ? 'meses' : 'anios'; dibujar(true); } else if (q.dataset.hoy !== undefined) elegir(G.hoy()); else if (q.dataset.nada !== undefined) elegir('');
      else if (ab.v === 'anios') { ab.f = mes(ab.f, (q.dataset.d - +ab.f.slice(0, 4)) * 12); ab.v = 'meses'; dibujar(true); } else if (ab.v === 'meses' && !esMes(x)) { ab.f = mes(ab.f, +q.dataset.d.slice(5) - +ab.f.slice(5, 7)); ab.v = 'dias'; dibujar(true); } else elegir(ab.v === 'meses' ? `${q.dataset.d}-01` : q.dataset.d); });
    z.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); return cerrar(true); } if (e.key === 'Tab') { const l = $$('button:not(:disabled)', z).filter(q => q.tabIndex >= 0), k = l.indexOf(document.activeElement); e.preventDefault(); l[(k + (e.shiftKey ? -1 : 1) + l.length) % l.length].focus(); return; }
      if (!e.target.dataset.d) return; const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: ab.v === 'dias' ? -7 : -3, ArrowDown: ab.v === 'dias' ? 7 : 3 }[e.key], p = { PageUp: -1, PageDown: 1 }[e.key]; if (!d && !p) return; e.preventDefault(); ab.f = p ? mes(ab.f, p * (ab.v === 'dias' ? 1 : 12)) : ab.v === 'dias' ? G.sumar(ab.f, d) : mes(ab.f, d * (ab.v === 'meses' ? 1 : 12)); dibujar(true); });
    dibujar(true);
  };
  document.addEventListener('click', e => { const c = e.target.closest?.('.c-fecha'); if (!c || (!e.target.closest('button') && !$('input', c).readOnly)) return; const x = $('input', c), era = c._era; c._era = false; if (!era) abrir(x); });
  document.addEventListener('pointerdown', e => { const c = e.target.closest?.('.c-fecha'); if (c) c._era = ab?.x.parentNode === c; if (ab && !ab.z.contains(e.target)) cerrar(); }, true);
  document.addEventListener('keydown', e => { const x = e.target; if (x.dataset?.fecha && (e.key === 'ArrowDown' || (x.readOnly && (e.key === 'Enter' || e.key === ' ')))) { e.preventDefault(); e.stopPropagation(); abrir(x); } }, true);
  addEventListener('resize', colocar); addEventListener('scroll', e => { if (ab && !ab.z.contains(e.target)) colocar(); }, { capture: true, passive: true }); addEventListener('hashchange', () => cerrar());
})();
