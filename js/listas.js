/* Listas largas: el mismo <select> se despliega y también se escribe para buscar.
   Vale para todos los que tienen más de 8 opciones, sin tocar el código de cada pantalla: al elegir cambia el select y avisa con «input» y «change», como siempre.
   En iPhone y iPad se queda la lista del sistema: ahí no se puede reemplazar sin que salgan las dos. */
(function () {
  const { h, $, $$ } = G, MIN = 9, IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); if (IOS || !HTMLElement.prototype.showPopover) return;
  const sirve = s => s instanceof HTMLSelectElement && !s.disabled && !s.multiple && s.size < 2 && s.options.length >= MIN, tactil = matchMedia('(pointer: coarse)');
  let ab = null; // la que está abierta: { s: select, z: caja, inp, ul, li, va: opción señalada }

  const cerrar = vuelve => { if (!ab) return; const { s, z } = ab; ab = null; z.remove(); if (vuelve && s.isConnected) s.focus({ preventScroll: true }); };
  // Va encima del select, con la lista abajo; si abajo no cabe, arriba
  const colocar = () => { if (!ab) return; const r = ab.s.getBoundingClientRect(), V = visualViewport, y0 = V.offsetTop, y1 = y0 + V.height; if (!ab.s.isConnected || r.bottom < y0 || r.top > y1) return cerrar(); const w = Math.min(Math.max(r.width, 280), innerWidth - 16), abajo = y1 - r.bottom - 12, arriba = r.top - y0 - 12, sube = abajo < 190 && arriba > abajo;
    ab.z.classList.toggle('sube', sube); Object.assign(ab.z.style, { width: w + 'px', left: Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px', top: sube ? 'auto' : r.top + 'px', bottom: sube ? innerHeight - r.bottom + 'px' : 'auto' }); ab.inp.style.height = r.height + 'px'; ab.ul.style.maxHeight = Math.max(120, Math.min(340, sube ? arriba : abajo)) + 'px'; };
  const senalar = x => { ab.va?.classList.remove('va'); ab.va = x || null; if (!x) return ab.inp.removeAttribute('aria-activedescendant'); x.classList.add('va'); ab.inp.setAttribute('aria-activedescendant', x.id); x.scrollIntoView({ block: 'nearest' }); };
  const filtrar = () => { const p = G.plano(ab.inp.value).split(/\s+/).filter(Boolean); ab.li.forEach(x => { x.hidden = !p.every(w => x.dataset.t.includes(w)); }); const v = ab.li.filter(x => !x.hidden); $$('.lb-g', ab.ul).forEach(g => { g.hidden = !v.some(x => x.dataset.g === g.dataset.g); }); $('.lb-nada', ab.ul).hidden = v.length > 0; senalar(p.length ? v[0] : v.find(x => x.getAttribute('aria-selected') === 'true') || v[0]); };
  const elegir = x => { const { s } = ab, o = x && s.options[+x.dataset.n]; cerrar(true); if (!o || o.index === s.selectedIndex) return; s.selectedIndex = o.index; for (const t of ['input', 'change']) s.dispatchEvent(new Event(t, { bubbles: true })); };
  const mover = n => { const v = ab.li.filter(x => !x.hidden); if (v.length) senalar(v[Math.max(0, Math.min(v.length - 1, v.indexOf(ab.va) + n))]); };

  const abrir = (s, texto) => {
    cerrar(); const z = document.createElement('div'), nombre = s.getAttribute('aria-label') || (s.id && $(`label[for="${CSS.escape(s.id)}"]`)?.textContent.replace('*', '').trim()) || 'Lista', actual = s.selectedOptions[0]; let grupo = null; z.className = 'lb'; z.popover = 'manual';
    // «Agregar otro…» no se ofrece si es lo que ya está; «Sin docente» sí, cuando hay uno que quitar
    const filas = [...s.options].filter(o => !o.disabled && (o.value !== '' || !o.selected)).map(o => { const g = o.parentElement.tagName === 'OPTGROUP' ? o.parentElement : null, cab = g && g !== grupo ? h`<li class="lb-g" role="presentation" data-g="${g.label}">${g.label}</li>` : ''; grupo = g; return h`${cab}<li role="option" id="lb-${o.index}" data-n="${o.index}" data-g="${g?.label || ''}" data-t="${G.plano(o.text)}" aria-selected="${o.selected ? 'true' : 'false'}">${o.text}</li>`; });
    G.pintar(z, h`<div class="lb-campo"><input type="text" role="combobox" aria-expanded="true" aria-controls="lb-l" aria-autocomplete="list" aria-label="${nombre}. Escribe para buscar" placeholder="${actual?.text || 'Escribe para buscar'}" autocomplete="off" autocapitalize="off" spellcheck="false">${G.i('buscar')}</div><ul role="listbox" id="lb-l" aria-label="${nombre}">${filas}<li class="lb-nada" role="presentation" hidden>Nada con ese texto</li></ul>`);
    (s.closest('dialog') || document.body).append(z); ab = { s, z, inp: $('input', z), ul: $('ul', z), li: $$('[role=option]', z), va: null }; z.showPopover(); colocar(); if (texto) ab.inp.value = texto; filtrar(); if (texto || !tactil.matches) ab.inp.focus({ preventScroll: true }); // en el celular se ve la lista completa; el teclado sale al tocar el campo
    for (const t of ['input', 'change', 'click', 'keydown']) z.addEventListener(t, e => e.stopPropagation()); // lo que se escribe aquí no es de la pantalla de abajo
    ab.inp.addEventListener('input', filtrar); ab.ul.addEventListener('mousedown', e => e.preventDefault()); ab.ul.addEventListener('mousemove', e => { const x = e.target.closest('[role=option]'); if (x && x !== ab?.va) { ab.va?.classList.remove('va'); ab.va = x; x.classList.add('va'); } }); ab.ul.addEventListener('click', e => { const x = e.target.closest('[role=option]'); if (x) elegir(x); });
    z.addEventListener('focusout', () => setTimeout(() => { if (ab?.z === z && document.hasFocus() && !z.contains(document.activeElement)) cerrar(); }));
    ab.inp.addEventListener('keydown', e => { const p = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[e.key]; if (p) { e.preventDefault(); mover(p); } else if (e.key === 'Enter') { e.preventDefault(); if (ab.va) elegir(ab.va); } else if (e.key === 'Escape') { e.preventDefault(); cerrar(true); } else if (e.key === 'Tab') cerrar(true); }); // con Tab el foco vuelve al select y de ahí sigue
  };

  document.addEventListener('mousedown', e => { const s = e.target.closest?.('select'); if (e.button || !sirve(s)) return; e.preventDefault(); s.focus({ preventScroll: true }); abrir(s); }, true);
  document.addEventListener('keydown', e => { const s = e.target; if (ab || e.ctrlKey || e.metaKey || !sirve(s)) return; const letra = e.key.length === 1 && e.key !== ' ' && !e.altKey; if (letra || e.key === ' ' || e.key === 'F4' || (e.altKey && e.key === 'ArrowDown')) { e.preventDefault(); abrir(s, letra ? e.key : ''); } }, true);
  document.addEventListener('pointerdown', e => { if (ab && !ab.z.contains(e.target)) cerrar(); }, true); addEventListener('hashchange', () => cerrar()); addEventListener('resize', colocar);
  document.addEventListener('scroll', e => { if (ab && !ab.z.contains(e.target)) colocar(); }, true); for (const t of ['resize', 'scroll']) visualViewport.addEventListener(t, colocar);
})();
