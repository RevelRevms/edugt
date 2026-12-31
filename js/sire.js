/* Lee el "Listado de alumnos inscritos" que el SIRE exporta en PDF. Todo pasa en este equipo: el archivo no se envía a ningún lado.
   Se carga solo cuando se elige un PDF en Importar estudiantes.
   Cada dato va centrado bajo su encabezado, así que su columna se sabe por el centro. El PDF trae varias secciones, cada una con su
   resumen: si lo leído no suma lo que dice ese resumen, la sección se marca y no se importa. */
(function () {
  const limpio = t => t.replace(/\s+/g, ' ').trim(), NO_ES = 'Este PDF no es el “Listado de alumnos inscritos” del SIRE. Descárgalo del SIRE como PDF y súbelo tal como sale, sin imprimirlo ni escanearlo.';
  const COLUMNA = [['no', /^no$/], ['codigo', /^codigo$/], ['apellidos', /^apellidos$/], ['nombres', /^nombres$/], ['nacimiento', /^fecha de$/], ['nacionalidad', /^nacionalidad$/], ['tipo', /^documento de$/], ['doc', /^no\.? de doc/], ['genero', /^genero$/]];
  // SIRE escribe todo en mayúsculas: PÉREZ DE LEÓN pasa a Pérez De León, como están los demás en el sistema
  const nombre = t => limpio(t).toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (x, a, b) => a + b.toUpperCase());

  // Los textos de una hoja, ya derechos: x de su centro, y de su renglón
  async function textos(pdf, n) {
    const p = await pdf.getPage(n), m = p.getViewport({ scale: 1 }).transform, { items } = await p.getTextContent(); p.cleanup();
    return items.filter(i => i.str && i.str.trim()).map(i => { const [a, b, , , e, f] = i.transform, k = Math.hypot(a, b) || 1, ax = i.width * a / k, ay = i.width * b / k, X = e + ax / 2, Y = f + ay / 2; return { t: limpio(i.str), x: m[0] * X + m[2] * Y + m[4], y: m[1] * X + m[3] * Y + m[5], izq: m[0] * e + m[2] * f + m[4] }; }).sort((p1, p2) => p1.y - p2.y || p1.x - p2.x);
  }
  // Lo que va a la derecha de un rótulo, en su mismo renglón y antes del rótulo siguiente
  const junto = (T, re) => { const r = T.find(i => re.test(G.plano(i.t))); if (!r) return ''; const l = T.filter(i => i !== r && Math.abs(i.y - r.y) < 3 && i.izq > r.izq).sort((a, b) => a.izq - b.izq), z = l.findIndex(i => /:$/.test(i.t)); return limpio((z < 0 ? l : l.slice(0, z)).map(i => i.t).join(' ')); };

  G.leerSire = async archivo => {
    if (archivo.size > 20 * 1048576) throw new Error('El PDF pesa más de 20 MB. Descárgalo por grado o por carrera.');
    let L; try { L = await import(new URL('lib/pdf.min.js', document.baseURI).href); L.GlobalWorkerOptions.workerSrc = new URL('lib/pdf.worker.min.js', document.baseURI).href; } catch { throw new Error('Este navegador no puede leer el PDF. Actualízalo, o hazlo desde una computadora con Chrome o Edge.'); }
    const tarea = L.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()), disableFontFace: true, useSystemFonts: false, enableXfa: false, verbosity: 0 }); let pdf;
    try { pdf = await tarea.promise; } catch (e) { throw new Error(e?.name === 'PasswordException' ? 'Ese PDF tiene contraseña. Súbelo como lo entrega el SIRE.' : 'No se pudo leer el PDF. Descárgalo otra vez del SIRE.'); }
    try {
      if (pdf.numPages > 400) throw new Error('El PDF tiene demasiadas hojas. Descárgalo por grado o por carrera.');
      const r = { establecimiento: '', codigo: '', impreso: '', grupos: [] }; let g = null, col = null, fila = null;
      for (let n = 1; n <= pdf.numPages; n++) {
        const T = await textos(pdf, n); if (n === 1) { if (!T.some(i => /listado de alumnos inscritos/.test(G.plano(i.t)))) throw new Error(NO_ES); r.codigo = junto(T, /^codigo:$/); r.establecimiento = junto(T, /^nombre:$/); r.impreso = (/\d{1,2}\/\d{1,2}\/\d{4}/.exec(T.find(i => /^fecha de impresion/.test(G.plano(i.t)))?.t || '') || [''])[0]; }
        const ciclo = T.find(i => /^ciclo lectivo:$/.test(G.plano(i.t))), enc = T.find(i => /^apellidos$/.test(G.plano(i.t))); let desde = ciclo ? ciclo.y + 6 : 0;
        if (enc) { // empieza una sección
          col = COLUMNA.map(([k, re]) => [k, T.find(i => Math.abs(i.y - enc.y) < 6 && re.test(G.plano(i.t)))?.x]); if (col.some(([k, x]) => x === undefined && k !== 'nacionalidad')) throw new Error('El SIRE cambió el formato de este listado y ya no se reconocen sus columnas. Usa la plantilla de Excel y avisa para actualizar el lector.');
          col = col.filter(c => c[1] !== undefined); g = { nivel: junto(T, /^nivel:$/).replace(/^\d+\s*-\s*/, ''), carrera: junto(T, /^carrera:$/).replace(/^\d+\s*-\s*/, ''), grado: junto(T, /^grado:$/), seccion: junto(T, /^seccion:$/).toUpperCase(), total: null, filas: [] }; r.grupos.push(g); fila = null;
          desde = enc.y + 2; const pie = T.filter(i => i.y > enc.y + 2 && i.y < enc.y + 14 && /^(personal|nacimiento|identificacion)$/.test(G.plano(i.t))); if (pie.length) desde = Math.max(...pie.map(i => i.y)) + 2;
        }
        const res = T.find(i => /^resumen de seccion$/.test(G.plano(i.t))), hasta = res ? res.y - 2 : Infinity; if (!g) continue;
        const zona = T.filter(i => i.y > desde && i.y < hasta).map(i => ({ ...i, k: col.reduce((a, b) => (Math.abs(b[1] - i.x) < Math.abs(a[1] - i.x) ? b : a))[0] }));
        // Cada estudiante empieza donde está su número; lo que sigue abajo es el resto de un nombre largo
        const nuevas = zona.filter(i => i.k === 'no' && /^\d+$/.test(i.t)).map(i => ({ y: i.y, no: +i.t })); for (const i of zona) { if (i.k === 'no') continue; const f = nuevas.filter(x => x.y <= i.y + 3).pop() || fila; if (f) f[i.k] = f[i.k] ? f[i.k] + ' ' + i.t : i.t; }
        nuevas.forEach(f => { g.filas.push(f); fila = f; });
        if (res) { const t = T.filter(i => i.y > res.y && /^total$/i.test(i.t)).sort((a, b) => a.x - b.x)[0], c = t && T.filter(i => Math.abs(i.y - t.y) < 3 && /^\d+$/.test(i.t)).sort((a, b) => b.x - a.x)[0]; if (c) g.total = +c.t; }
      }
      if (!r.grupos.some(x => x.filas.length)) throw new Error('El listado no trae estudiantes.');
      const vistos = new Set();
      for (const x of r.grupos) {
        x.cuadra = x.filas.every((f, k) => f.no === k + 1) && (x.total === null || x.total === x.filas.length);
        x.filas = x.filas.map(f => { const codigo = (f.codigo || '').replace(/\s/g, '').toUpperCase(), fn = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(f.nacimiento || ''), cui = /^cui$/i.test(f.tipo || '') ? (f.doc || '').replace(/\D/g, '') : '', rep = codigo && vistos.has(codigo); vistos.add(codigo);
          return { no: f.no, codigo, nombre: f.apellidos && f.nombres ? nombre(`${f.apellidos} ${f.nombres}`) : '', apellidos: nombre(f.apellidos || ''), nombres: nombre(f.nombres || ''), sexo: /^[fm]/i.test(f.genero || '') ? f.genero[0].toUpperCase() : null, datos: { ...(cui ? { dpi: cui } : {}), ...(fn ? { fecha_nacimiento: `${fn[3]}-${fn[2].padStart(2, '0')}-${fn[1].padStart(2, '0')}` } : {}) }, error: rep ? 'Este código viene dos veces en el PDF' : '' }; });
      }
      return r;
    } finally { tarea.destroy(); }
  };

  // El salón del sistema que corresponde a una sección del SIRE. Solo se propone si no hay duda; si no, se elige a mano
  const ORDEN = ['primero', 'segundo', 'tercero', 'cuarto', 'quinto', 'sexto', 'septimo', 'octavo', 'noveno'], palabras = t => G.plano(t).split(/[^a-z0-9]+/).filter(p => p.length > 2 && !['del', 'con', 'para', 'los', 'las'].includes(p)), igual = (a, b) => a === b || (a.length > 5 && b.length > 5 && a.slice(0, 6) === b.slice(0, 6));
  G.salonDeSire = (g, secs) => {
    const suyas = [...palabras(g.carrera), ...palabras(g.nivel)], o = palabras(g.grado).find(p => ORDEN.includes(p)); if (!o) return null;
    const l = secs.filter(s => G.plano(s.letra) === G.plano(g.seccion)).map(s => ({ s, p: palabras(s.grado) })).filter(x => x.p.includes(o)).map(x => ({ s: x.s, p: x.p.filter(p => p !== o) })).filter(x => x.p.length && x.p.every(p => suyas.some(y => igual(p, y))));
    const mas = Math.max(0, ...l.map(x => x.p.length)), c = l.filter(x => x.p.length === mas); return c.length === 1 ? c[0].s : null;
  };
})();
