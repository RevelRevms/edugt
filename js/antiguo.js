/* Navegadores antiguos (teléfonos de hace años). Va primero y escrito a la antigua, para que hasta el más viejo lo entienda:
   completa lo que les falta y, si ni así pueden abrir el sistema, lo dice en lugar de dejar "Abriendo…" para siempre.
   Con esto abre desde Chrome 80 y equivalentes. En un navegador actual no cambia nada. */
(function () {
  'use strict';
  // ---------- Si el sistema no llega a abrir, decir por qué ----------
  var viejo = false, sinBajar = false;
  window.addEventListener('error', function (e) { if (e.target && e.target.tagName === 'SCRIPT') sinBajar = true; else viejo = true; }, true);
  window.addEventListener('load', function () {
    var app = document.getElementById('app'); if (window.G && window.G.ir || !app || !app.querySelector('.cargando') || !(viejo || sinBajar)) return;
    var ua = navigator.userAgent, antes = viejo && !sinBajar, android = /Android/.test(ua), apple = /iPhone|iPad|iPod/.test(ua), t = antes
      ? ['Actualiza tu navegador', 'La versión que tienes es muy antigua para este sistema.', android ? 'Entra a Play Store, busca Google Chrome y toca Actualizar. Después abre esta página en Chrome.' : apple ? 'Entra a Ajustes, General, Actualización de software. Después abre de nuevo esta página.' : 'Instala la versión más reciente de Chrome, Edge o Firefox y abre de nuevo esta página.']
      : ['No terminó de cargar', 'Una parte de la página no llegó.', 'Revisa tu conexión a internet y vuelve a intentar.'];
    app.innerHTML = '<div class="entrada"><div class="entrada-caja"><h1 style="font-family:Roboto,Arial,sans-serif;letter-spacing:0"></h1><p class="lugar"></p><p></p><button type="button" class="b b-1" style="width:100%;margin-top:18px">Reintentar</button></div></div>';
    app.querySelector('h1').textContent = t[0]; var p = app.querySelectorAll('p'); p[0].textContent = t[1]; p[1].textContent = t[2]; app.querySelector('button').onclick = function () { location.reload(); };
  });

  // ---------- Funciones que les faltan ----------
  function pon(o, k, f) { if (o && !o[k]) Object.defineProperty(o, k, { value: f, writable: true, configurable: true }); }
  function en(n) { n = Math.trunc(n) || 0; return this[n < 0 ? this.length + n : n]; }
  pon(Array.prototype, 'at', en); pon(String.prototype, 'at', en);
  pon(Array.prototype, 'findLast', function (f, y) { for (var k = this.length - 1; k >= 0; k--) if (f.call(y, this[k], k, this)) return this[k]; });
  pon(Element.prototype, 'replaceChildren', function () { while (this.firstChild) this.removeChild(this.firstChild); this.append.apply(this, arguments); });
  if (window.crypto && crypto.getRandomValues) pon(crypto, 'randomUUID', function () { var b = crypto.getRandomValues(new Uint8Array(16)), s = '', k; b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; for (k = 0; k < 16; k++) s += (k === 4 || k === 6 || k === 8 || k === 10 ? '-' : '') + (b[k] + 256).toString(16).slice(1); return s; });

  // ---------- Colores y medidas que no entienden: la misma hoja de estilos, traducida ----------
  var sabe = function (p, v) { return window.CSS && CSS.supports && CSS.supports(p, v); }; if (sabe('color', 'color-mix(in srgb,red 50%,#fff)') && sabe('height', '1dvh') && sabe('inset', '0')) return;
  var raiz = document.documentElement, base = '', hoja = null, puesta = '';
  function hex(c) { c = c.trim(); if (c === 'transparent') return null; if (c.length === 4) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; return /^#[0-9a-f]{6}$/i.test(c) ? [1, 3, 5].map(function (k) { return parseInt(c.substr(k, 2), 16); }) : undefined; }
  function mezcla(a, p, b) { if (b === null) return 'rgba(' + a.join() + ',' + p / 100 + ')'; return '#' + a.map(function (x, k) { return (Math.round(x * p / 100 + b[k] * (1 - p / 100)) + 256).toString(16).slice(1); }).join(''); }
  function traduce(css, marca) {
    var de = { '--marca': marca, '--oro': (/--oro:(#[0-9a-f]{3,6})/i.exec(css) || [])[1] || '#e0a42b' }; de['--honda'] = mezcla(hex(marca), 62, hex('#04121d'));
    css = css.replace(/color-mix\(in srgb,\s*var\((--[a-z]+)\) (\d+)%,\s*(#[0-9a-f]+|transparent)\)/gi, function (t, v, p, b) { var a = de[v] && hex(de[v]); return a ? mezcla(a, +p, hex(b)) : +p < 40 ? '#f1f5f8' : 'var(' + v + ')'; }); // el color de cada docente (--c) no se puede mezclar aquí: va entero o en un tono claro
    if (!sabe('height', '1dvh')) css = css.replace(/(\d)dvh/g, '$1vh');
    if (!sabe('inset', '0')) css = css.replace(/([;{])inset:([^;}]+)/g, function (t, i, v) { var l = v.match(/(?:[^\s(]|\((?:[^()]|\([^()]*\))*\))+/g), a = l[0], b = l[1] || a, c = l[2] || a, d = l[3] || b; return i + 'top:' + a + ';right:' + b + ';bottom:' + c + ';left:' + d; });
    return css;
  }
  function sinEspacios() { var d = document.createElement('div'), n; d.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute'; d.innerHTML = '<i></i><i></i>'; document.body.appendChild(d); n = d.scrollHeight; document.body.removeChild(d); return n !== 1; }
  function viste() {
    if (!base) return; var m = getComputedStyle(raiz).getPropertyValue('--marca').trim(); if (!hex(m)) m = '#005f99'; if (m === puesta) return; puesta = m;
    if (!hoja) { hoja = document.createElement('style'); document.head.appendChild(hoja); } hoja.textContent = traduce(base, m);
  }
  fetch('styles/gestor.css').then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) { if (!t) return; base = t.replace(/url\((["']?)\.\.\//g, 'url($1') + (sinEspacios() ? '.b:not(.b-icono)>.i,h2>.i,h3>.i,p>.i,.nota>.i{margin-right:7px}.campo-check>input{margin-right:10px}.chips>*{margin:0 7px 7px 0}.filtros>*{margin-bottom:9px}' : ''); viste(); new MutationObserver(viste).observe(raiz, { attributes: true, attributeFilter: ['style'] }); }).catch(function () {});
})();
