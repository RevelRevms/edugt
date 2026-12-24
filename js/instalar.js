/* Instalar como app: cada institución queda con su propio nombre, logo y color. */
(function () {
  const { h, $, i } = G; const raiz = document.documentElement, base = location.origin + location.pathname.replace(/[^/]*$/, '');
  const abierta = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; // ya se está usando como app
  const apple = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  G.esApple = apple; G.esApp = abierta;
  let oferta = null, inst = null, clave = '';

  // ---------- Ícono: el logo centrado en un cuadro, sin deformarlo ----------
  const imagen = src => new Promise((ok, mal) => { const m = new Image(); if (!src.startsWith('images/')) m.crossOrigin = 'anonymous'; m.onload = () => ok(m); m.onerror = mal; m.src = src; });
  function dibujar(m, lado, ocupa, fondo) {
    const c = document.createElement('canvas'); c.width = c.height = lado; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; if (fondo) { x.fillStyle = fondo; x.fillRect(0, 0, lado, lado); }
    const k = lado * ocupa / Math.max(m.width, m.height), w = m.width * k, a = m.height * k; x.drawImage(m, (lado - w) / 2, (lado - a) / 2, w, a); return c;
  }
  function esClaro(m) { const p = dibujar(m, 32, 1).getContext('2d').getImageData(0, 0, 32, 32).data; let t = 0, n = 0; for (let k = 0; k < p.length; k += 4) if (p[k + 3] > 128) { t += .2126 * p[k] + .7152 * p[k + 1] + .0722 * p[k + 2]; n++; } return n && t / n > 215; }

  // Prepara la ficha de la app (manifiesto). El navegador la pide a sw.js, que la entrega desde este equipo.
  async function preparar(x) {
    const color = /^#[0-9a-f]{6}$/i.test(x.color || '') ? x.color : '#005f99', src = G.publico(x.logo) || 'images/logo.png', nueva = [x.codigo, x.logo, x.nombre, x.nombre_corto, color].join('|'); if (nueva === clave) return; clave = nueva; inst = x; oferta = null; pintar();
    const m = await imagen(src).catch(() => imagen('images/logo.png')); if (clave !== nueva) return; const lienzo = esClaro(m) ? color : '#ffffff', png = c => c.toDataURL('image/png'), chico = png(dibujar(m, 192, .92));
    inst = { ...x, icono: chico }; for (const [r, v] of [['icon', chico], ['apple-touch-icon', png(dibujar(m, 180, .8, lienzo))]]) $(`link[rel="${r}"]`).href = v;
    let t = $('meta[name="apple-mobile-web-app-title"]'); if (!t) { t = document.createElement('meta'); t.name = 'apple-mobile-web-app-title'; document.head.append(t); } t.content = x.nombre_corto || x.nombre; pintar();
    if (!('serviceWorker' in navigator) || !window.caches) return;
    const url = `${base}?i=${x.codigo}`, ficha = { id: url, name: x.nombre, short_name: x.nombre_corto || x.nombre, description: `Notas, asistencia y horarios de ${x.nombre}`, lang: 'es', start_url: url, scope: base, display: 'standalone', background_color: lienzo, theme_color: color,
      icons: [{ src: chico, sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: png(dibujar(m, 512, .92)), sizes: '512x512', type: 'image/png', purpose: 'any' }, { src: png(dibujar(m, 512, .62, lienzo)), sizes: '512x512', type: 'image/png', purpose: 'maskable' }] };
    const txt = JSON.stringify(ficha); let v = 0; for (let k = 0; k < txt.length; k++) v = (v * 31 + txt.charCodeAt(k)) >>> 0; const dir = `${base}manifest.webmanifest?i=${x.codigo}&v=${v.toString(36)}`;
    try {
      await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise(ok => { navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }); setTimeout(ok, 3000); });
      const c = await caches.open('gestor-app'); for (const r of await c.keys()) if (r.url.startsWith(`${base}manifest.webmanifest?i=${x.codigo}&`) && r.url !== dir) await c.delete(r); await c.put(dir, new Response(txt, { headers: { 'Content-Type': 'application/manifest+json' } })); if (clave !== nueva) return;
      let l = $('link[rel=manifest]'); if (!l) { l = document.createElement('link'); l.rel = 'manifest'; document.head.append(l); } if (l.href !== dir) l.href = dir;
    } catch { /* sin https válido no se puede instalar; la página funciona igual */ }
  }

  // ---------- Invitación ----------
  const puede = () => !!inst?.icono && !abierta() && (!!oferta || apple);
  function pintar() {
    raiz.classList.toggle('instalable', puede()); let c = $('#instalar'); const luego = G.leerLocal('instalar-luego', 0), va = puede() && Date.now() - luego > 30 * 864e5 && !G.sinCierre; if (!va) return c?.remove(); if (c && c.dataset.de === clave) return; c?.remove();
    c = document.createElement('aside'); c.id = 'instalar'; c.dataset.de = clave; c.setAttribute('aria-label', 'Instalar la aplicación');
    G.pintar(c, h`<img src="${inst.icono}" alt=""><div><strong>Instala ${inst.nombre_corto || inst.nombre}</strong><p>Ábrelo como una app, con su propio ícono.</p></div><div class="chips"><button type="button" class="b b-1 b-chico" data-a="instalar">Instalar</button><button type="button" class="b b-chico" data-a="luego">Ahora no</button></div>`);
    c._acciones = { instalar: G.instalar, luego: () => { G.guardarLocal('instalar-luego', Date.now()); pintar(); } }; document.body.append(c);
  }
  G.instalar = async () => {
    if (!oferta) { if (apple) G.ventana({ titulo: 'Instalar en iPhone o iPad', ancho: 'chica', cuerpo: h`<ol class="pasos"><li>Toca <strong>Compartir</strong>, el cuadro con una flecha hacia arriba.</li><li>Elige <strong>Agregar a inicio</strong>.</li><li>Toca <strong>Agregar</strong>.</li></ol><p class="tenue">Si no aparece, abre esta página en Safari.</p>`, botones: h`<button type="button" class="b b-1" data-a="cerrar">Entendido</button>` }); return; }
    const o = oferta; oferta = null; await o.prompt(); const r = await o.userChoice; if (r.outcome !== 'accepted') G.guardarLocal('instalar-luego', Date.now()); pintar();
  };
  G.prepararApp = x => { preparar(x).catch(() => {}); };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); oferta = e; pintar(); });
  addEventListener('appinstalled', () => { oferta = null; pintar(); G.aviso('Listo. Ya puedes abrirlo desde su ícono.'); });
})();
