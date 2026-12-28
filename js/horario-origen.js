/* De dónde sale un borrador del generador: el horario de este ciclo o de otro, archivos de aSc Horarios (.xml y .roz) o los cursos del ciclo.
   Todos se convierten a lo mismo: { casillas: [{ n, i, f }], bloques: [{ m, docentes, salones, a, d, p, dur, fija }], dispo, guias }.
   Un periodo es una casilla del horario; una sesión son los periodos seguidos de un curso en un día. Cada bloque es una sesión y cada sesión, una ficha del tablero. */
(function () {
  const ND = 5, limpio = t => String(t ?? '').replace(/\s+/g, ' ').trim(), aMin = t => { const [a, b] = String(t).split(':'); return +a * 60 + +b; }, deMin = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`, hora = t => deMin(aMin(t));
  const O = (G.origenHorario = { ND, limpio, aMin, deMin, hora });

  // ---------- XML que exporta aSc ----------
  // El aula de cada ficha: { de: ficha => nombre, pide: clase => la que pide, sin: las clases que piden una y se quedan sin ella, nombres: todas }. En aSc una clase puede pedir un aula
  // y sus fichas quedar sin ninguna, por ejemplo si se colocaron a mano: la lleva si a esas horas nadie más está ahí
  O.aulasXml = xml => { const at = (e, a) => limpio(e.getAttribute(a)), T = t => [...xml.getElementsByTagName(t)], aul = new Map(T('classroom').map(e => [at(e, 'id'), at(e, 'name') || at(e, 'short')])), son = e => at(e, 'classroomids').split(',').map(x => aul.get(x)).filter(Boolean), horas = c => [...at(c, 'days')].flatMap((v, d) => (v === '1' ? [`${d}|${at(c, 'period')}`] : []));
    const de = new Map(), pide = new Map(), sin = new Set(), usa = new Set(), faltan = new Map(), ocupa = (c, a) => { de.set(c, a); horas(c).forEach(h => usa.add(`${a}|${h}`)); }; T('card').forEach(c => { const a = son(c)[0], l = at(c, 'lessonid'); if (a) ocupa(c, a); else faltan.set(l, [...(faltan.get(l) || []), c]); });
    T('lesson').forEach(e => { const l = at(e, 'id'), as = son(e), cs = faltan.get(l) || []; if (as.length !== 1) return; if (cs.some(c => horas(c).some(h => usa.has(`${as[0]}|${h}`)))) return void sin.add(l); pide.set(l, as[0]); cs.forEach(c => ocupa(c, as[0])); }); return { de, pide, sin, nombres: [...new Set(aul.values())] }; };
  O.diceSinAula = l => { const v = l.length > 1; return l.length ? ` ${G.unir([...l.slice(0, 3).map(x => `${x.m} de ${G.unir(x.salones)}`), ...(l.length > 3 ? [`${l.length - 3} más`] : [])])} ${v ? 'piden' : 'pide'} ${G.unir([...new Set(l.map(x => x.a))])}, pero a esa hora ya hay otro grupo ahí: ${v ? 'quedaron' : 'quedó'} en su salón.` : ''; };
  O.deXml = xml => {
    const T = t => [...xml.getElementsByTagName(t)], at = (e, a) => limpio(e.getAttribute(a)), nom = t => new Map(T(t).map(e => [at(e, 'id'), at(e, 'name') || at(e, 'short')])), lista = (e, a, m) => at(e, a).split(',').map(x => m.get(x)).filter(Boolean);
    if (!T('lesson').length || !T('period').length) throw new Error('El XML no parece un horario exportado de aSc Horarios (formato “aSc Timetables XML”).');
    const per = T('period').map(e => ({ v: +at(e, 'period'), n: at(e, 'short') || at(e, 'period'), i: at(e, 'starttime'), f: at(e, 'endtime') })).sort((a, b) => a.v - b.v), de = new Map(per.map((p, k) => [p.v, k])), mats = nom('subject'), docs = nom('teacher'), cls = nom('class'), aul = nom('classroom'), A = O.aulasXml(xml), fichas = new Map(), bloques = [], sinAula = [];
    T('card').forEach(c => { const ds = at(c, 'days'), p = de.get(+at(c, 'period')), l = at(c, 'lessonid'); if (p !== undefined) for (let d = 0; d < ND; d++) if (ds[d] === '1') { if (!fichas.has(l)) fichas.set(l, []); fichas.get(l).push({ d, p, a: A.de.get(c) || '' }); } });
    T('lesson').forEach(e => { const l = at(e, 'id'), n = +at(e, 'periodspercard') || 1, base = { l, m: mats.get(at(e, 'subjectid')) || 'Sin nombre', docentes: lista(e, 'teacherids', docs), salones: lista(e, 'classids', cls) }, cs = (fichas.get(l) || []).sort((a, b) => a.d - b.d || a.p - b.p); if (!base.salones.length) return; if (A.sin.has(l)) sinAula.push({ m: base.m, salones: base.salones, a: lista(e, 'classroomids', aul)[0] });
      for (let x = 0; x < cs.length;) { let y = x; while (y + 1 < cs.length && cs[y + 1].d === cs[y].d && cs[y + 1].p === cs[y].p + 1 && y + 1 - x < n) y++; bloques.push({ ...base, a: cs[x].a, d: cs[x].d, p: cs[x].p, dur: y - x + 1 }); x = y + 1; }
      for (let falta = Math.round(+at(e, 'periodsperweek') || 0) - cs.length; falta > 0; falta -= n) bloques.push({ ...base, a: A.pide.get(l) || '', d: -1, p: -1, dur: Math.min(n, falta) }); });
    if (!bloques.length) throw new Error('El XML no trae clases con salón.'); const guias = Object.fromEntries(T('class').map(e => [cls.get(at(e, 'id')), lista(e, 'teacherid', docs)]).filter(x => x[0] && x[1].length)); // el tutor de la clase es el maestro guía
    return { casillas: per, bloques, guias, sinAula, aulas: A.nombres, ids: { docentes: docs, salones: cls, cursos: mats, aulas: aul }, lecciones: T('lesson').map(e => at(e, 'id')) };
  };

  // ---------- .roz, el archivo propio de aSc ----------
  // Solo se toma lo que el XML no trae: disponibilidad y candados. Cada objeto lleva el mismo identificador que en el XML, así que nada se adivina;
  // y los candados se usan solo si las fichas del .roz coinciden con las del XML.
  O.deRoz = (buf, F) => {
    const b = new Uint8Array(buf), v = new DataView(buf), u = o => v.getUint32(o, true), NP = F.casillas.length, MARCA = [2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 1, 0]; if (b.length < 1000 || String.fromCharCode(...b.subarray(5, 10)) !== 'ASCTT') throw new Error('El segundo archivo no es de aSc Horarios (.roz).');
    const objs = []; for (let o = 0; o < b.length - 24; o++) { if (b[o] !== 2 || b[o + 10] !== 1 || MARCA.some((x, k) => b[o + k] !== x)) continue; let id = ''; for (let k = 19; k > 11; k--) id += b[o + k].toString(16).padStart(2, '0'); objs.push({ id: id.toUpperCase(), o: o + 20 }); } const tramo = new Map(objs.map((x, k) => [x.id, [x.o, objs[k + 1]?.o ?? b.length]]));
    const fila = o => { let t = ''; for (let p = 0; p < 32; p++) { const x = u(o + 4 * p); if (p >= NP) { if (x !== 6) return null; } else if (x === 0 || x === 2 || x === 4) t += x; else return null; } return t; }; // cada día son 32 casillas; las que no existen valen 6
    const tabla = id => { const r = tramo.get(id); if (r && NP < 32) for (let o = r[0], z = Math.min(r[1], b.length) - 128 * ND; o < z; o++) { if (u(o + 124) !== 6 || u(o + 4 * NP) !== 6) continue; const f = []; for (let d = 0; d < ND; d++) { const t = fila(o + 128 * d); if (!t) break; f.push(t); } if (f.length === ND) return f; } return null; };
    const dispo = {}; for (const k in F.ids) { dispo[k] = {}; F.ids[k].forEach((n, id) => { const t = tabla(id); if (t || k === 'docentes' || k === 'salones') dispo[k][n] = t; }); } if (!Object.values(dispo.salones).some(Boolean)) throw new Error('No pude leer la disponibilidad de ese .roz: lo guardó otra versión de aSc. Sube solo el XML y ajusta la disponibilidad en pantalla.');
    const son = new Set(F.lecciones), lec = objs.filter(x => son.has(x.id)), real = new Map(F.bloques.filter(x => x.d >= 0).map(x => [`${x.l}|${x.d}|${x.p}`, x])), con = []; let ant = 0, bien = 0, todas = 0;
    for (let o = lec.at(-1)?.o ?? b.length; o < b.length - 28; o++) { if (b[o] !== 1 || u(o) !== 1 || u(o + 4) !== 0xFFFFFFFF || u(o + 16) || u(o + 24) !== 1) continue; const p = u(o + 8), d = [1, 2, 4, 8, 16].indexOf(u(o + 20)); if (p < 1 || p > NP || u(o + 12) >= NP || d < 0) continue; const q = ant && o - ant === 79 ? o - 8 : o - 4, x = lec[u(q)] && real.get(`${lec[u(q)].id}|${d}|${p - 1}`); ant = o; todas++; if (x) { bien++; if (u(q - 4)) con.push(x); } }
    const claro = todas && bien / todas > .95; if (claro) con.forEach(x => { x.fija = 1; }); F.dispo = dispo; return { candados: claro ? con.length : 0, claro };
  };

  // ---------- Varios archivos: uno por jornada o por nivel ----------
  // Se juntan en un solo horario. Dos que traen clase para el mismo salón a la misma hora son la misma jornada: hay que elegir uno
  const rato = p => `${hora(p.i)}-${hora(p.f)}`, enOrden = l => [...new Map(l.map(p => [rato(p), { i: hora(p.i), f: hora(p.f) }])).values()].sort((a, b) => aMin(a.i) - aMin(b.i) || aMin(a.f) - aMin(b.f)), junta = l => { const r = {}; l.forEach(x => Object.entries(x || {}).forEach(([k, v]) => { r[k] = [...new Set([...(r[k] || []), ...v])]; })); return r; };
  const seCruzan = L => { const en = new Map(); L.forEach((l, n) => l.forEach(({ salones, d, i, f }) => salones.forEach(s => { const k = `${s}|${d}`, ya = en.get(k) || en.set(k, []).get(k), a = aMin(i), z = aMin(f); if (ya.some(y => y.n !== n && y.a < z && a < y.z)) throw new Error(`Dos de esos archivos traen clase para ${s} el ${['lunes', 'martes', 'miércoles', 'jueves', 'viernes'][d]} a la misma hora, ${G.hora(i)}. Elige solo uno de cada jornada.`); ya.push({ n, a, z }); }))); };
  // Ya leídos para guardarse como horario (leerAsc)
  O.unirDatos = L => { if (L.length < 2) return L[0]; const periodos = enOrden(L.flatMap(x => x.periodos)).map((p, n) => ({ n: n + 1, ...p })), de = new Map(periodos.map(p => [rato(p), p]));
    const lec = L.map(x => { const m = new Map(x.periodos.map(p => [p.n, de.get(rato(p))])); return x.lecciones.filter(y => m.get(y.p)).map(y => ({ ...y, p: m.get(y.p).n, i: m.get(y.p).i, f: m.get(y.p).f })); }); seCruzan(lec); const lecciones = lec.flat().map(({ i, f, ...y }) => y);
    return { periodos, lecciones, recreos: O.recreos(periodos, lecciones), guias: junta(L.map(x => x.guias)), carga: O.carga(L.flatMap(x => x.carga.flatMap(c => c.b.map(dur => ({ m: c.m, docentes: c.t, salones: c.c, a: c.a, dur }))))) }; };
  // Ya leídos para armar un borrador (O.deXml), con lo que se haya tomado de su .roz. En la jornada de otro archivo, quien no sale en él queda cerrado
  O.unir = L => { if (L.length < 2) return L[0]; const casillas = enOrden(L.flatMap(F => F.casillas)).map((c, n) => ({ v: n + 1, n: String(n + 1), ...c })), en = new Map(casillas.map((c, n) => [rato(c), n]));
    const partes = L.map(F => F.bloques.flatMap(b => { if (b.d < 0) return [b]; const r = []; for (let q = 0; q < b.dur; q++) { const p = en.get(rato(F.casillas[b.p + q])), u = r.at(-1); if (u && u.p + u.dur === p) u.dur++; else r.push({ ...b, p, dur: 1 }); } return r; }));
    seCruzan(partes.map(l => l.filter(b => b.d >= 0).map(b => ({ salones: b.salones, d: b.d, i: casillas[b.p].i, f: casillas[b.p + b.dur - 1].f }))));
    const F = { casillas, bloques: partes.flat(), guias: junta(L.map(x => x.guias)), aulas: [...new Set(L.flatMap(x => x.aulas || []))], sinAula: L.flatMap(x => x.sinAula || []) }; if (!L.some(x => x.dispo)) return F; F.dispo = {};
    for (const [cual, campo] of [['docentes', 'docentes'], ['salones', 'salones'], ['cursos', 'm'], ['aulas', 'a']]) { F.dispo[cual] = {}; [...new Set(F.bloques.flatMap(b => b[campo]))].filter(Boolean).forEach(n => { const de = L.map((x, k) => ({ x, t: x.dispo?.[cual]?.[n], sale: partes[k].some(b => [b[campo]].flat().includes(n)) })); if (cual !== 'docentes' && !de.some(y => y.t)) return;
      F.dispo[cual][n] = Array.from({ length: ND }, (_, d) => casillas.map(c => String(Math.max(0, ...de.map(({ x, t, sale }) => { const q = x.casillas.findIndex(z => rato(z) === rato(c)); return q < 0 ? 0 : t ? +t[d][q] : sale || cual === 'aulas' ? 4 : 0; })))).join('')); }); }
    return F; };

  // ---------- Lo que un archivo escribe distinto a la pantalla Cursos ----------
  // ¿Es el mismo curso? 0 es igual y hasta .2 son erratas; .5, que uno dice más que el otro (“Educación Física y Deporte”); null, que no se parecen. “Programación I” y “Programación II” son otros
  O.seParece = (a, b) => { const p = t => G.plano(t).split(/[^a-z0-9]+/).filter(Boolean), x = p(a), y = p(b), num = l => l.filter(t => /^(\d+|[ivx]+)$/.test(t)).sort().join(), nx = num(x), ny = num(y); if (nx !== ny && nx && ny) return null;
    const s = x.join(' '), z = y.join(' '), d = G.lejos(s, z) / Math.max(s.length, z.length, 1); if (nx === ny && d <= .2) return d; const [c, l] = x.length <= y.length ? [x, y] : [y, x], w = c.filter(t => t.length > 3); return w.length && w.every(t => l.some(u => G.lejos(t, u) / Math.max(t.length, u.length) <= .2)) ? .5 : null; };
  // Qué da cada salón: [{ m, s: salón, t: [docentes], n: periodos a la semana }]. mapa: a quién corresponde cada nombre; lo que no esté en él no cuenta
  O.clases = (l, mapa) => { const r = new Map(); l.forEach(b => b.salones.forEach(c => { const s = mapa.salones[c] && String(mapa.salones[c]); if (!s) return; const k = `${s}|${G.plano(b.m)}`, x = r.get(k) || r.set(k, { m: b.m, s, t: [], n: 0 }).get(k); x.n += b.dur || 1; b.docentes.forEach(d => { const t = mapa.docentes[d]; if (t && !x.t.includes(String(t))) x.t.push(String(t)); }); })); return [...r.values()]; };
  // Las que no están en Cursos y a cuál de allá, que en este horario no sale, se parecen: [{ m, faltan: [salones donde no está], con: [{ nombre, ids, en: [salones], igual }] }]. igual: casi seguro es el mismo
  O.otrosNombres = (clases, cursos) => { const de = new Map(), van = new Set(clases.map(x => `${x.s}|${G.plano(x.m)}`)), r = new Map(); cursos.forEach(c => { const k = String(c.seccion_id); de.set(k, [...(de.get(k) || []), c]); });
    clases.forEach(x => { const l = de.get(x.s) || []; if (l.some(c => G.plano(c.nombre) === G.plano(x.m))) return; l.filter(c => !van.has(`${x.s}|${G.plano(c.nombre)}`)).forEach(c => { const d = O.seParece(x.m, c.nombre); if (d === null) return; const y = r.get(x.m) || r.set(x.m, { m: x.m, faltan: clases.filter(q => q.m === x.m && !(de.get(q.s) || []).some(p => G.plano(p.nombre) === G.plano(q.m))).map(q => q.s), con: new Map() }).get(x.m), z = y.con.get(c.nombre) || y.con.set(c.nombre, { nombre: c.nombre, ids: [], en: [], d, igual: true }).get(c.nombre);
      z.ids.push(c.id); z.en.push(x.s); if (d > .2 && !(x.t.includes(String(c.docente_id)) && x.n === O.suma((c.sesiones || []).flatMap(q => q.b)))) z.igual = false; }); });
    return [...r.values()].map(y => { const con = [...y.con.values()].sort((a, b) => b.igual - a.igual || b.en.length - a.en.length || a.d - b.d); return { m: y.m, faltan: y.faltan, con }; }); };
  // Pone a esas clases el nombre que tienen en Cursos. nombres: { el del archivo: { nombre, en: [salones] } }; campo: dónde vienen los salones
  O.renombrar = (l, nombres, salones, campo = 'salones') => l.map(b => { const x = nombres[b.m]; return x && b[campo].some(c => x.en.includes(String(salones[c]))) ? { ...b, m: x.nombre } : b; });

  // Qué parte de un horario ocupa otro, por salón y jornada. igual: en cuántos coinciden. solo: lo que al segundo le falta, porque no trae esa jornada o ese salón, [[jornada, salones]];
  // un salón que ya no tiene clase en una jornada que sí viene es un cambio, no algo que falte; uno sin relacionar puede venir con otro nombre. quedan y periodos: las clases de lo que falta y las horas de sus jornadas
  O.cubre = (viejo, nuevo) => { const l = enOrden([viejo, nuevo].flatMap(x => x.datos.periodos.filter(p => p.i && p.f))), js = O.jornadas(l), j = new Map(l.map(c => [rato(c), c.j])), usa = x => { const per = new Map(x.datos.periodos.map(p => [p.n, p.i && p.f ? j.get(rato(p)) : 0])); return (y, s) => `${per.get(y.p)}|${x.salones[s] || s}`; }, todas = (x, k) => new Set(x.datos.lecciones.flatMap(y => y.salones.map(s => k(y, s))));
    const k = usa(viejo), a = [...todas(viejo, k)], b = todas(nuevo, usa(nuevo)), jo = z => z.slice(0, z.indexOf('|')), sa = z => z.slice(z.indexOf('|') + 1), jb = new Set([...b].map(jo)), sb = new Set([...b].map(sa)), suyos = new Set(Object.values(viejo.salones).map(String)), falta = z => !jb.has(jo(z)) || (suyos.has(sa(z)) && !sb.has(sa(z))), solo = a.filter(falta); return { igual: a.filter(z => b.has(z)).length, solo: js.map((x, n) => [x.n, solo.filter(z => z.startsWith(`${n}|`)).length]).filter(y => y[1]), periodos: viejo.datos.periodos.filter(p => p.i && p.f && solo.some(z => z.startsWith(`${j.get(rato(p))}|`))), quedan: viejo.datos.lecciones.filter(y => y.salones.length && y.salones.every(s => falta(k(y, s)))) }; };
  O.parteSola = c => G.unir(c.solo.map(([j, n]) => `la jornada ${j.toLowerCase()} de ${G.pl(n, 'salón', 'salones')}`));
  // El mismo salón o docente puede llamarse de otra forma en cada horario: el de antes, con los nombres del nuevo
  O.conNombresDe = (viejo, nuevo) => { const va = c => { const hoy = new Map(Object.entries(nuevo[c]).map(([n, id]) => [String(id), n])), id = n => viejo[c][n] && String(viejo[c][n]); return n => hoy.get(id(n)) || (id(n) && nuevo[c][n] ? `${n} (antes)` : n); }, s = va('salones'), t = va('docentes'), todos = (l, f) => [...new Set(l.map(f))], claves = (m, f, v = x => x) => Object.fromEntries(Object.entries(m || {}).map(([n, x]) => [f(n), v(x)]));
    return { ...viejo, salones: claves(viejo.salones, s), docentes: claves(viejo.docentes, t), datos: { ...viejo.datos, lecciones: viejo.datos.lecciones.map(y => ({ ...y, docentes: todos(y.docentes, t), salones: todos(y.salones, s) })), carga: (viejo.datos.carga || []).map(c => ({ ...c, t: todos(c.t, t), c: todos(c.c, s) })), guias: claves(viejo.datos.guias, s, l => todos(l, t)) } }; };
  // Lo que trae un horario nuevo junto con lo que solo tenía el de antes: así se cambia una jornada sin perder la otra. Los guías son los del nuevo, menos en los salones que no trae
  O.conservar = (nuevo, antiguo) => { const viejo = O.conNombresDe(antiguo, nuevo), { quedan: l, periodos } = O.cubre(viejo, nuevo), hay = new Set(Object.values(nuevo.salones).map(String)), de = (m, c) => Object.fromEntries(Object.entries(m).filter(([n]) => l.some(y => y[c].includes(n))));
    const antes = { periodos, lecciones: l, guias: Object.fromEntries(Object.entries(viejo.datos.guias || {}).filter(([n]) => !hay.has(String(viejo.salones[n])) && l.some(y => y.salones.includes(n)))), carga: O.carga(O.deCargados([{ datos: { periodos, lecciones: l, carga: viejo.datos.carga }, docentes: {}, salones: {} }]).bloques.filter(b => b.d >= 0)) };
    return { ...nuevo, datos: O.unirDatos([nuevo.datos, antes]), salones: { ...de(viejo.salones, 'salones'), ...nuevo.salones }, docentes: { ...de(viejo.docentes, 'docentes'), ...nuevo.docentes } }; };
  // Un archivo ya leído para un borrador, visto como horario: sus periodos y una clase por periodo
  O.comoHorario = (F, mapa) => ({ datos: { periodos: F.casillas.map((c, n) => ({ n, i: c.i, f: c.f })), lecciones: F.bloques.filter(b => b.d >= 0).flatMap(b => Array.from({ length: b.dur }, (_, q) => ({ m: b.m, d: b.d, p: b.p + q, docentes: b.docentes, salones: b.salones }))) }, salones: mapa.salones, docentes: mapa.docentes });

  // ---------- Horarios que ya están en el sistema: uno o varios, aunque sus horas no coincidan ----------
  // Dos sesiones seguidas del mismo curso se ven como una sola. Con las que guarda el horario se separan como son: tramos [4, 1] y
  // sesiones [2, 2, 1] dan [[2, 2], [1]]. Las que sobran no tenían lugar. null si no coinciden
  O.separar = (tramos, sesiones) => {
    const q = new Map(), r = tramos.map(() => []); sesiones.forEach(p => q.set(p, (q.get(p) || 0) + 1)); const tam = [...q.keys()].sort((a, b) => b - a);
    const va = (n, falta, desde) => { if (n === tramos.length) return true; if (!falta) return va(n + 1, tramos[n + 1], 0); for (let t = desde; t < tam.length; t++) { const p = tam[t]; if (p > falta || !q.get(p)) continue; q.set(p, q.get(p) - 1); r[n].push(p); if (va(n, falta - p, t)) return true; r[n].pop(); q.set(p, q.get(p) + 1); } return false; };
    return va(0, tramos[0], 0) ? { r, sobran: tam.flatMap(p => Array(q.get(p)).fill(p)) } : null;
  };
  O.deCargados = L => {
    const cs = new Map(), k = p => `${hora(p.i)}-${hora(p.f)}`; L.forEach(x => x.datos.periodos.forEach(p => { if (p.i && p.f && !cs.has(k(p))) cs.set(k(p), { i: hora(p.i), f: hora(p.f), n: '' }); })); const casillas = [...cs.values()].sort((a, b) => aMin(a.i) - aMin(b.i) || aMin(a.f) - aMin(b.f)), de = new Map(casillas.map((c, n) => [k(c), n])), bloques = [], mapa = { docentes: {}, salones: {} };
    L.forEach(x => { Object.assign(mapa.docentes, x.docentes); Object.assign(mapa.salones, x.salones); const suyos = [], per = new Map(x.datos.periodos.map(p => [p.n, p.i && p.f ? de.get(k(p)) : undefined])), l = x.datos.lecciones.filter(y => per.get(y.p) !== undefined && y.salones.length).map(y => ({ ...y, c: per.get(y.p), clave: JSON.stringify([y.m, y.docentes, y.salones, y.a || '']) })).sort((a, b) => (a.clave < b.clave ? -1 : a.clave > b.clave ? 1 : a.d - b.d || a.c - b.c));
      l.forEach((y, n) => { const w = suyos.at(-1); if (n && l[n - 1].clave === y.clave && l[n - 1].d === y.d && l[n - 1].c + 1 === y.c && casillas[y.c].i === casillas[y.c - 1].f) w.dur++; else if (!(n && l[n - 1].clave === y.clave && l[n - 1].d === y.d && l[n - 1].c === y.c)) suyos.push({ m: y.m, docentes: y.docentes, salones: y.salones, a: y.a || '', d: y.d, p: y.c, dur: 1, clave: y.clave }); });
      const carga = new Map(); (x.datos.carga || []).forEach(c => { const k = JSON.stringify([c.m, c.t, c.c, c.a || '']); carga.set(k, { ...c, b: [...(carga.get(k)?.b || []), ...c.b] }); }); const listos = new Set(); // dos partes del mismo docente y en la misma aula se ven como una
      suyos.forEach(w => { if (listos.has(w.clave)) return; listos.add(w.clave); const ts = suyos.filter(y => y.clave === w.clave), s = carga.has(w.clave) && O.separar(ts.map(y => y.dur), carga.get(w.clave).b); ts.forEach(({ clave, ...y }, n) => { let p = y.p; (s ? s.r[n] : [y.dur]).forEach(dur => { bloques.push({ ...y, p, dur }); p += dur; }); }); if (s) s.sobran.forEach(dur => bloques.push({ m: w.m, docentes: w.docentes, salones: w.salones, a: w.a, d: -1, p: 0, dur })); });
      carga.forEach((c, clave) => { if (!listos.has(clave) && c.c.length) c.b.forEach(dur => bloques.push({ m: c.m, docentes: c.t, salones: c.c, a: c.a || '', d: -1, p: 0, dur })); }); }); // cursos que se publicaron sin ninguna sesión colocada
    casillas.forEach((c, n) => { c.n = String(n + 1); }); if (!bloques.length) throw new Error('Ese horario no tiene clases.'); return { casillas, bloques, mapa };
  };

  // Jornadas: un rato de más de 40 minutos sin casillas separa una de otra
  O.jornadas = casillas => { let j = 0, fin = 0; casillas.forEach((c, k) => { if (k && aMin(c.i) - fin > 40) j++; c.j = j; fin = Math.max(fin, aMin(c.f)); }); const ns = [], de = m => (m < 690 ? 'Matutina' : m < 1050 ? 'Vespertina' : 'Nocturna'); for (let x = 0; x <= j; x++) { const n = de(aMin(casillas.find(c => c.j === x).i)); ns.push(ns.includes(n) ? `${n} ${x + 1}` : n); } return ns.map(n => ({ n, entra: true })); };

  // ---------- Sesiones de la semana ----------
  // Cada jornada tiene sus tamaños usuales: con ellos se propone cómo repartir los periodos de un curso. 5 periodos son 2+2+1 si van de 1 a 2, y 3+2 si van de 2 a 4
  O.tamanos = j => j.ses || (j.entra ? [1, 2] : [2, 4]);
  O.repartir = (n, [min, max]) => { let k = Math.ceil(n / max); while (k > 1 && Math.floor(n / k) < min) k--; return Array.from({ length: k }, (_, x) => Math.floor(n / k) + (x < n % k ? 1 : 0)); };
  O.suma = l => l.reduce((a, b) => a + b, 0);
  O.leer = t => { const l = String(t ?? '').split(/[^0-9]+/).filter(Boolean).map(Number); return (l.length || !String(t ?? '').trim()) && l.every(n => n > 0 && n <= 12) && l.length <= 20 ? l : null; }; // '2+2+1' → [2, 2, 1]; null si no se entiende
  // Lo que se guarda con el horario y pasa a Cursos: [{ m, t: docentes, c: salones, b: [2, 2, 1], a }]
  O.carga = bloques => { const r = new Map(); bloques.forEach(b => { const k = JSON.stringify([b.m, b.docentes, b.salones, b.a || '']); if (!r.has(k)) r.set(k, { m: b.m, t: b.docentes, c: b.salones, b: [], ...(b.a ? { a: b.a } : {}) }); r.get(k).b.push(b.dur); }); r.forEach(x => x.b.sort((p, q) => q - p)); return [...r.values()]; };

  // ---------- Aulas especiales ----------
  // Un laboratorio o un taller: lo usa un solo grupo a la vez. D.aulas son sus nombres y cada curso dice en cuál se da (a, o -1 si es en su salón);
  // D.lugares, a qué horas se puede usar cada una: { nombre: { d } }. La que llega sin eso entra con todas sus horas abiertas
  O.conAulas = D => { const NP = D.casillas.length, L = D.lugares || {}; D.lugares = Object.fromEntries(D.aulas.map(n => [n, L[n]?.d?.length === ND && L[n].d.every(x => x.length === NP) ? L[n] : { ...L[n], d: Array(ND).fill('4'.repeat(NP)) }])); return D; };
  O.aula = (D, n) => D.aulas.findIndex(x => G.plano(x) === G.plano(n)); // es la misma aunque se escriba sin tildes
  O.ponAula = (D, n) => { let a = n ? O.aula(D, n) : -1; if (n && a < 0) a = D.aulas.findIndex(x => esa(D, x, n)); return a >= 0 || !n ? a : D.aulas.push(n) - 1; };
  // La que se escribe aquí, si todavía no hay una con ese nombre, es nueva
  O.agregaAula = (D, n) => { const a = O.aula(D, n); if (a >= 0 || !n) return n ? a : -1; D.aulas.push(n); O.conAulas(D); D.lugares[n].nueva = 1; return D.aulas.length - 1; };
  // ¿Es el aula que en la lista del establecimiento se llama n? Aquí pudo cambiar de nombre, o unirse a otra, y todavía no guardarse
  const esa = (D, a, n) => { const y = D.lugares?.[a], k = G.plano(n); return !!y && (G.plano(y.de) === k || (y.une || []).some(z => G.plano(z[1]) === k)); };
  // Al cambiar de aula, las fichas que ahí ya no caben pasan a la bandeja: quien ya la usaba se queda. Devuelve cuántas
  O.cambiaAula = (D, g, a) => { const x = D.cursos[g]; if ((x.a ?? -1) === a) return 0; x.a = a; return a < 0 ? 0 : O.revisaLugar(D, g, [], [], a); };
  // Quita un aula. Sus cursos pasan a otra (a) o, si no se dice, a su salón
  O.quitaAula = (D, q, a = -1) => { let n = 0; D.cursos.forEach((x, g) => { if (x.a === q) n += O.cambiaAula(D, g, a); }); D.cursos.forEach(x => { if (x.a > q) x.a--; }); if (D.lugares) delete D.lugares[D.aulas[q]]; D.aulas.splice(q, 1); return n; };

  // Dos que son la misma: los cursos de q pasan a p, con las horas de p. Devuelve cuántas fichas pasaron a la bandeja
  O.uneAulas = (D, q, p) => { const m = D.aulas[p], y = D.lugares[D.aulas[q]], z = D.lugares[m], une = [...(z.une || []), ...(y !== z ? y.une || [] : []), ...(y.id && y.id !== z.id ? [[y.id, y.de]] : [])], n = O.quitaAula(D, q, p); D.lugares[m] = une.length ? { ...z, une } : z; return n; };

  // La lista de aulas es una sola para todo el establecimiento: la de la pantalla Cursos y la de todos los borradores. En D.lugares cada una lleva su número en ella (id) y
  // cómo se llamaba ahí la última vez (de). Lo que se cambia en un borrador pasa a la lista al guardarlo; mientras tanto, D.fuera son las que se eliminaron aquí y
  // une, dentro de la que se queda, las que se le unieron: [[id, nombre]]. nueva: se agregó aquí. Sus horas van con la hora del reloj, porque cada borrador tiene sus propios
  // periodos: [{ d, i, f, v }]
  const cruza = (h, c) => aMin(h.i) < aMin(c.f) && aMin(c.i) < aMin(h.f), horasDe = (D, n) => D.lugares[n].d.flatMap((x, d) => D.casillas.flatMap((c, p) => (x[p] === '4' ? [] : [{ d, i: hora(c.i), f: hora(c.f), v: +x[p] }])));
  const conHoras = (D, horas) => Array.from({ length: ND }, (_, d) => D.casillas.map(c => String(Math.min(4, ...horas.filter(h => h.d === d && cruza(h, c)).map(h => h.v)))).join(''));
  // Pone al día las aulas de un borrador: entran las que no tenía, cambian de nombre las que allá lo cambiaron y salen las que se eliminaron y aquí nadie usa. suHora: toma
  // también las horas de la lista, cuando el origen del borrador no las dice. Devuelve cuántas fichas pasaron a la bandeja, porque dos que eran la misma tenían clase a la vez
  O.conLista = (D, lista, suHora) => { const k = G.plano, nuevas = new Set(D.aulas.filter(a => suHora || !D.lugares?.[a])); O.conAulas(D); if (!lista) return 0;
    const por = new Map(lista.map(x => [x.id, x])), viva = lista.filter(x => x.activa), llama = new Map(), foto = new Map(), tomo = new Set(), ya = new Set(D.aulas.map(a => D.lugares[a].id)); let n = 0;
    // se reconoce por su número, aunque allá se haya unido a otra; en un borrador de antes de tenerlo, por su nombre. Una que se acaba de agregar aquí puede llamarse como se llamó otra
    const es = id => id && (por.get(id) || lista.find(z => z.unidas.includes(id))), seLlama = a => lista.find(z => k(z.nombre) === k(a) && !ya.has(z.id)), seLlamo = a => [...viva, ...lista].find(z => z.antes.includes(k(a)));
    // el nombre que se le puso aquí ya lo tomó otra allá: se queda con el suyo, porque dos con el mismo nombre serían una
    const salen = new Set([...(D.fuera || []), ...D.aulas.flatMap(a => (D.lugares[a].une || []).map(z => z[0]))]), sabia = new Map(D.aulas.map(a => [D.lugares[a].id, [a, D.lugares[a].de]])), tomado = (a, x) => viva.some(z => { const [b, de] = sabia.get(z.id) || []; return z.id !== x.id && k(z.nombre) === k(a) && !salen.has(z.id) && !(de === z.nombre && k(b) !== k(de)); });
    [...D.aulas].forEach(a => { const y = D.lugares[a], q = D.aulas.indexOf(a), x = es(y.id) || seLlama(a) || seLlama(y.de) || (y.nueva ? undefined : seLlamo(y.de || a));
      if (!x || (y.nueva && !x.activa)) { delete y.id; delete y.de; return; } // una nueva que se llama como una que se eliminó: al guardarse vuelve
      delete y.nueva; if (!x.activa && !D.cursos.some(c => c.a === q)) { O.quitaAula(D, q); return; } if ((y.de || a) !== x.nombre) foto.set(k(y.de || a), x.nombre);
      if (y.de !== x.nombre || tomado(a, x)) llama.set(a, x.nombre); if (nuevas.has(a)) { y.d = conHoras(D, x.horas); tomo.add(x.id); } Object.assign(y, { id: x.id, de: x.nombre }); }); // si allá no cambió, vale el nombre que tenga aquí
    const L = D.aulas.map(a => [llama.get(a) || a, D.lugares[a]]); D.aulas = L.map(x => x[0]); D.lugares = Object.fromEntries([...L].reverse().sort((p, q) => !!p[1].id - !!q[1].id));
    for (let q = D.aulas.length; q--;) { const a = D.aulas[q], p = D.aulas.findIndex((b, z) => z < q && (k(b) === k(a) || (D.lugares[a].id && D.lugares[a].id === D.lugares[b].id))); if (p >= 0) n += O.uneAulas(D, q, p); }
    // lo que falta pasar a la lista: sin lo que ya pasó
    D.aulas.forEach(a => { const y = D.lugares[a]; if (y.une) y.une = y.une.filter(z => por.has(z[0]) && z[0] !== y.id); if (!y.une?.length) delete y.une; }); if (D.fuera) D.fuera = D.fuera.filter(id => por.get(id)?.activa && !D.aulas.some(a => D.lugares[a].id === id)); if (!D.fuera?.length) delete D.fuera;
    const van = new Set([...(D.fuera || []), ...D.aulas.flatMap(a => (D.lugares[a].une || []).map(z => z[0]))]); viva.filter(x => !van.has(x.id) && !D.aulas.some(a => D.lugares[a].id === x.id || k(a) === k(x.nombre))).forEach(x => { D.aulas.push(x.nombre); D.lugares[x.nombre] = { d: conHoras(D, x.horas), id: x.id, de: x.nombre }; });
    // en lo que ya se sabía de Cursos también cambian de nombre: así no parece que allá se haya cambiado el aula de cada curso
    if (foto.size) D.cur?.c.forEach(f => { if (Array.isArray(f[4]) && f[4].some(y => y.a && foto.has(k(y.a)))) f[4] = f[4].map(y => (y.a && foto.has(k(y.a)) ? { ...y, a: foto.get(k(y.a)) } : y)); });
    if (tomo.size) abrirUsadas(D, y => tomo.has(y.id)); return n; };
  // Lo que cambió en las aulas de un borrador desde que se guardó, para pasarlo a la lista: { pon: [{ id, nombre, horas }], quita: [id] }, o null si no hay nada. antes: cómo
  // se guardó. Un borrador que se está creando no lo trae: sus horas pueden ser de otro ciclo y no cambian las de la lista
  O.paraLista = (D, lista, antes) => { if (!lista) return null; const por = new Map(lista.map(x => [x.id, x])), pon = [];
    D.aulas.forEach(a => { const y = D.lugares[a], x = por.get(y.id), h = horasDe(D, a), sus = Object.keys(antes?.lugares || {}), b = sus.find(z => y.id && antes.lugares[z].id === y.id) ?? sus.find(z => G.plano(z) === G.plano(a)); // en uno de antes de tener horas no está
      const van = !x?.activa || (!!antes && JSON.stringify(h) !== JSON.stringify(b !== undefined ? horasDe(antes, b) : horasDe({ casillas: D.casillas, lugares: { x: { d: conHoras(D, x.horas) } } }, 'x'))), fuera = (x?.horas || []).filter(z => !D.casillas.some(c => cruza(z, c))); // las de otras horas del día se quedan
      if (van || x.nombre !== a) pon.push({ ...(x ? { id: x.id } : {}), ...(x?.nombre === a ? {} : { nombre: a }), ...(van ? { horas: [...fuera, ...h] } : {}) }); (y.une || []).filter(z => por.has(z[0])).forEach(z => pon.push({ id: z[0], nombre: a })); });
    const quita = D.fuera || []; return pon.length || quita.length ? { pon, quita } : null; };
  // Lo que ya se había leído de Cursos y del horario en uso, con los nombres que las aulas tienen ahora (l0: la lista de antes, l1: la de ahora)
  O.nombraAulas = (cursos, l0, l1) => { const k = G.plano, m = new Map(l0.map(x => [k(x.nombre), (l1.find(z => z.id === x.id || z.unidas.includes(x.id)) || x).nombre])), con = l => l.map(y => (y.a && m.has(k(y.a)) ? { ...y, a: m.get(k(y.a)) } : y)); if (l0.every(x => m.get(k(x.nombre)) === x.nombre)) return;
    cursos.forEach(c => { if (c.sesiones) c.sesiones = con(c.sesiones); }); (cursos.H || []).forEach(x => { x.datos = { ...x.datos, lecciones: con(x.datos.lecciones), ...(x.datos.carga ? { carga: con(x.datos.carga) } : {}) }; }); };

  // ---------- Borrador ----------
  const abrirUsadas = (D, soloAulas) => { const NP = D.casillas.length; let n = 0; D.fichas.forEach(f => { if (f.k < 0) return; const c = D.cursos[f.g], y = f.k / NP | 0; for (let p = f.k % NP, z = p + f.dur; p < z; p++) for (const x of [D.lugares?.[D.aulas[c.a]], ...(soloAulas ? [] : [...c.t.map(k => D.docentes[k]), ...c.c.map(k => D.salones[k]), c])]) if (x?.d?.[y][p] === '0' && (!soloAulas || soloAulas(x))) { x.d = [...x.d]; x.d[y] = x.d[y].slice(0, p) + '4' + x.d[y].slice(p + 1); n++; } }); return n; };
  O.vacio = () => ({ v: 1, jornadas: [], casillas: [], docentes: {}, salones: {}, aulas: [], lugares: {}, cursos: [], fichas: [], reglas: {}, tiempo: 15 });
  O.armar = (F, mapa) => {
    const D = O.vacio(), kD = n => (mapa.docentes[n] ? String(mapa.docentes[n]) : 'x:' + n), kS = n => (mapa.salones[n] ? String(mapa.salones[n]) : 'x:' + n), NP = F.casillas.length, lleno = v => Array(ND).fill(String(v).repeat(NP));
    D.casillas = F.casillas.map(c => ({ n: String(c.n), i: hora(c.i), f: hora(c.f), j: 0 })); D.jornadas = O.jornadas(D.casillas); const J = D.casillas.map(c => c.j), prim = D.jornadas.map((_, j) => J.indexOf(j)), fijo = F.bloques.filter(b => b.d >= 0);
    // ¿Los salones entran siempre a la primera hora de la jornada?
    const usoS = {}, usoD = {}; fijo.forEach(b => { for (let p = b.p; p < b.p + b.dur; p++) { b.salones.forEach(s => ((usoS[kS(s)] = usoS[kS(s)] || {})[b.d * NP + p] = 1)); b.docentes.forEach(t => ((usoD[kD(t)] = usoD[kD(t)] || {})[b.d * NP + p] = 1)); } });
    D.jornadas.forEach((x, j) => { let si = 0, n = 0; Object.values(usoS).forEach(u => { for (let d = 0; d < ND; d++) { const ps = J.map((_, p) => p).filter(p => J[p] === j && u[d * NP + p]); if (ps.length) { n++; if (ps[0] === prim[j]) si++; } } }); x.entra = !n || si / n >= .8; });
    const cambia = (d, dia, p, v) => { d[dia] = d[dia].slice(0, p) + v + d[dia].slice(p + 1); };
    // Disponibilidad: la del .roz; si no hay, la que se ve en el horario (días y jornadas en que da clase; horas que usa cada salón)
    [...new Set(F.bloques.flatMap(b => b.docentes))].forEach(n => { const k = kD(n), u = usoD[k] || {}; if (D.docentes[k]) return; if (F.dispo) { D.docentes[k] = { d: F.dispo.docentes[n] || lleno(4) }; return; } const ds = new Set(Object.keys(u).map(x => x / NP | 0)), js = new Set(Object.keys(u).map(x => J[x % NP])), d = lleno(0); for (let y = 0; y < ND; y++) for (let p = 0; p < NP; p++) if (!ds.size || (js.has(J[p]) && (ds.size > 4 || ds.has(y)))) cambia(d, y, p, 4); D.docentes[k] = { d }; });
    [...new Set(F.bloques.flatMap(b => b.salones))].forEach(n => { const k = kS(n), u = usoS[k] || {}, d = lleno(0); if (D.salones[k]) return; if (F.dispo?.salones[n]) { D.salones[k] = { d: F.dispo.salones[n] }; return; } const ps = new Set(Object.keys(u).map(x => x % NP)), js = new Set([...ps].map(p => J[p])); for (let y = 0; y < ND; y++) for (let p = 0; p < NP; p++) if (!ps.size || ps.has(p)) cambia(d, y, p, 4); else if (js.has(J[p]) && !D.jornadas[J[p]].entra) cambia(d, y, p, 2); D.salones[k] = { d }; });
    const ya = new Map(); F.bloques.forEach(b => { const t = [...new Set(b.docentes.map(kD))], c = [...new Set(b.salones.map(kS))], clave = JSON.stringify([b.m, t, c, b.a]); let g = ya.get(clave); if (g === undefined) { g = D.cursos.length; ya.set(clave, g); const x = { m: b.m, t, c, s: [], a: O.ponAula(D, b.a) }; if (F.dispo?.cursos[b.m]) x.d = F.dispo.cursos[b.m]; D.cursos.push(x); } D.cursos[g].s.push(b.dur); D.fichas.push({ g, dur: b.dur, k: b.d < 0 ? -1 : b.d * NP + b.p, ...(b.fija ? { f: 1 } : {}) }); });
    F.aulas?.forEach(n => O.ponAula(D, n)); D.aulas.forEach(n => { if (F.dispo?.aulas?.[n]) D.lugares[n] = { d: F.dispo.aulas[n] }; }); O.conAulas(D);
    // Donde ya hay clase, la casilla queda abierta aunque en aSc estuviera cerrada (allá se puede colocar a la fuerza)
    const abiertas = abrirUsadas(D);
    if (F.guias) D.guias = Object.fromEntries(Object.entries(F.guias).filter(([n]) => D.salones[kS(n)]).map(([n, l]) => [kS(n), l.map(kD)]));
    D.cursos.forEach(x => x.s.sort((p, q) => q - p));
    // Tamaño usual de las sesiones en cada jornada: los que llevan al menos una de cada diez
    D.jornadas.forEach((x, j) => { const l = D.fichas.filter(f => f.k >= 0 && J[f.k % NP] === j).map(f => f.dur), t = [...new Set(l)].filter(n => l.filter(y => y === n).length >= l.length / 10); if (t.length) x.ses = [Math.min(...t), Math.max(...t)]; });
    // Las fichas van en el orden de sus cursos: así se guardan y así las recibe el motor
    D.fichas = D.fichas.map((f, n) => [f, n]).sort((a, b) => a[0].g - b[0].g || a[1] - b[1]).map(x => x[0]); return { D, abiertas };
  };
  // ---------- Partir de un horario que ya se usó ----------
  // Un horario publicado no dice la disponibilidad, las reglas ni qué fichas estaban bloqueadas. Los que no lo guardaron con su versión lo toman del
  // borrador de su ciclo que más se les parezca: las casillas se buscan por su hora y cada curso por su nombre, salones, docentes y aula
  const reloj = c => `${hora(c.i)}-${hora(c.f)}`, quien = (x, A) => JSON.stringify([G.plano(x.m), [...x.c].sort(), [...x.t].sort(), x.a >= 0 ? G.plano(A[x.a]) : '']), lugares = D => { const NP = D.casillas.length, q = D.cursos.map(x => quien(x, D.aulas)); return D.fichas.map(f => (f.k < 0 ? '' : `${q[f.g]}|${f.k / NP | 0}|${reloj(D.casillas[f.k % NP])}|${f.dur}`)); };
  O.iguales = (D, B) => { const s = new Set(lugares(B)); return lugares(D).filter(x => x && s.has(x)).length; };
  O.heredar = (D, B) => {
    const en = new Map(B.casillas.map((c, p) => [reloj(c), p])), va = D.casillas.map(c => en.get(reloj(c))), trae = (mio, suyo) => mio.map((x, d) => [...x].map((v, p) => (va[p] === undefined ? v : suyo[d][va[p]])).join('')), todo = Array(ND).fill('4'.repeat(D.casillas.length));
    for (const cual of ['docentes', 'salones']) for (const k in D[cual]) if (B[cual][k]) D[cual][k] = { ...B[cual][k], d: trae(D[cual][k].d, B[cual][k].d) };
    O.conAulas(B).aulas.forEach(n => { const m = D.aulas[O.ponAula(D, n)]; D.lugares[m] = { ...D.lugares[m], d: trae(D.lugares[m]?.d || todo, B.lugares[n].d) }; });
    D.jornadas = D.jornadas.map((x, j) => { const n = B.jornadas.map(() => 0); D.casillas.forEach((c, p) => { if (c.j === j && va[p] !== undefined) n[B.casillas[va[p]].j]++; }); const m = Math.max(0, ...n); return m ? { ...B.jornadas[n.indexOf(m)] } : x; }); D.casillas.forEach((c, p) => { if (va[p] !== undefined) c.n = B.casillas[va[p]].n; });
    D.reglas = { ...B.reglas }; if (B.tiempo) D.tiempo = B.tiempo; const suyo = new Map(B.cursos.map((x, g) => [quien(x, B.aulas), g])), fijas = new Set(lugares(B).filter((x, n) => x && B.fichas[n].f)), np = D.casillas.length, nb = B.casillas.length, aca = new Map(va.map((q, p) => [q, p]));
    D.cursos.forEach((x, g) => { const s = suyo.get(quien(x, D.aulas)); if (s === undefined) return; if (B.cursos[s].d) x.d = trae(todo, B.cursos[s].d);
      // Dos sesiones seguidas del curso se publican como un solo tramo: 2+1 y 1+2 se ven igual. Si ocupan lo mismo, quedan separadas como en el borrador
      let otra = false; for (let d = 0; d < ND; d++) { const del = (F, c, n) => F.filter(f => f.g === c && f.k >= 0 && (f.k / n | 0) === d), mias = del(D.fichas, g, np), suyas = del(B.fichas, s, nb), ocupa = (l, de) => l.flatMap(f => Array.from({ length: f.dur }, (_, q) => de(f) + q)).sort((a, b) => a - b).join(), sitio = f => aca.get(f.k % nb);
        if (!mias.length || ocupa(mias, f => f.k % np) !== ocupa(suyas, sitio)) continue; D.fichas = D.fichas.filter(f => !mias.includes(f)).concat(suyas.map(f => ({ g, dur: f.dur, k: d * np + sitio(f) }))); otra = true; } if (otra) x.s = D.fichas.filter(f => f.g === g).map(f => f.dur).sort((a, b) => b - a); });
    D.fichas = D.fichas.map((f, n) => [f, n]).sort((a, b) => a[0].g - b[0].g || a[1] - b[1]).map(x => x[0]); lugares(D).forEach((x, n) => { if (fijas.has(x)) D.fichas[n].f = 1; }); abrirUsadas(D);
  };
  // Los salones de un ciclo son otros en el siguiente: pasan a los que se llaman igual y los demás quedan con su nombre. Los guías son de cada ciclo
  O.pasar = (D, antes, hoy) => { const a = k => { const n = k.startsWith('x:') ? k.slice(2) : antes.get(k) || 'Salón eliminado'; return hoy.get(n) || 'x:' + n; }; D.salones = Object.fromEntries(Object.entries(D.salones).map(([k, x]) => [a(k), x])); D.cursos.forEach(x => { x.c = x.c.map(a); }); delete D.guias; };
  O.cambiaClave = (D, cual, a, b) => { if (D[cual][a]) { D[cual][b] = D[cual][b] || D[cual][a]; delete D[cual][a]; } const cam = l => [...new Set(l.map(k => (k === a ? b : k)))]; D.cursos.forEach(x => { if (cual === 'salones') x.c = cam(x.c); else x.t = cam(x.t); }); if (D.guias) D.guias = Object.fromEntries(Object.entries(D.guias).map(([k, l]) => (cual === 'salones' ? [k === a ? b : k, l] : [k, cam(l)]))); };
  O.quitaSalon = (D, k) => { const va = new Map(), l = []; D.cursos.forEach((x, g) => { x.c = x.c.filter(y => y !== k); if (x.c.length) { va.set(g, l.length); l.push(x); } }); D.cursos = l; D.fichas = D.fichas.filter(f => va.has(f.g)).map(f => ({ ...f, g: va.get(f.g) })); delete D.salones[k]; if (D.guias) delete D.guias[k]; };
  // Quien entra recibe los cursos en el mismo lugar, con la disponibilidad de quien salió si todavía no tiene la suya. Donde ya da otra clase, o a
  // una hora en que no puede, la ficha pasa a la bandeja. Devuelve cuántas
  O.sustituye = (D, a, b) => { const NP = D.casillas.length, tramo = f => { const p = f.k % NP; return [f.k / NP | 0, aMin(D.casillas[p].i), aMin(D.casillas[p + f.dur - 1].f), p]; }, de = k => D.fichas.filter(f => f.k >= 0 && D.cursos[f.g].t.includes(k)), suyas = de(b), llegan = de(a).filter(f => !suyas.includes(f)); O.cambiaClave(D, 'docentes', a, b); let n = 0;
    const ya = suyas.map(tramo), d = D.docentes[b]?.d; llegan.forEach(f => { const [x, i, z, p] = tramo(f); if (ya.some(y => y[0] === x && y[1] < z && i < y[2]) || d?.[x].slice(p, p + f.dur).includes('0')) { f.k = -1; delete f.f; n++; } }); return n; };

  // Desde cero: los cursos del ciclo, con su docente y sus sesiones si ya se saben, y una jornada por armar
  O.deCursos = (cursos, casillas, conId) => { const D = O.vacio(), juntos = new Map(), todo = () => ({ d: Array(ND).fill('4'.repeat(casillas.length)) }); D.casillas = casillas; D.jornadas = O.jornadas(D.casillas);
    cursos.forEach(c => { const s = String(c.seccion_id); D.salones[s] = D.salones[s] || todo(); (c.sesiones?.length ? c.sesiones : [{ b: [] }]).forEach(y => { const ya = y.u && juntos.get(y.u); if (ya) { if (!ya.c.includes(s)) { ya.c.push(s); ya.i?.push(c.id); } return; } const t = (y.t?.length ? y.t : c.docente_id ? [c.docente_id] : []).map(String); t.forEach(k => { D.docentes[k] = D.docentes[k] || todo(); }); const x = { m: c.nombre, t, c: [s], s: [...y.b], a: O.ponAula(D, y.a), ...(conId ? { i: [c.id] } : {}) }; D.cursos.push(x); if (y.u) juntos.set(y.u, x); }); });
    D.fichas = D.cursos.flatMap((x, g) => x.s.map(dur => ({ g, dur, k: -1 }))); return { D: O.conAulas(D), abiertas: 0 }; };

  // ---------- Fichas y cursos de un borrador ----------
  // Una ficha por cada sesión. Las que ya estaban conservan su lugar si duran lo mismo
  O.emparejar = D => { const por = D.cursos.map(() => []); D.fichas.forEach(f => por[f.g]?.push(f)); D.fichas = D.cursos.flatMap((x, g) => x.s.map(dur => { const l = por[g]; let n = l.findIndex(f => f.dur === dur && f.k >= 0); if (n < 0) n = l.findIndex(f => f.dur === dur); return n < 0 ? { g, dur, k: -1 } : { ...l.splice(n, 1)[0], g }; })); };
  O.quitaCurso = (D, g) => { D.cursos.splice(g, 1); D.fichas = D.fichas.filter(f => f.g !== g).map(f => ({ ...f, g: f.g > g ? f.g - 1 : f.g })); };
  // Las fichas de un curso que ya no caben donde están pasan a la bandeja: a esa hora alguno de estos docentes o salones, o su aula, tiene otra clase, o no puede. Devuelve cuántas
  O.revisaLugar = (D, g, ts, cs, a = -1) => { const NP = D.casillas.length, tramo = f => { const p = f.k % NP; return [f.k / NP | 0, aMin(D.casillas[p].i), aMin(D.casillas[p + f.dur - 1].f), p]; }, x = D.cursos[g]; let n = 0;
    const otras = D.fichas.filter(f => f.k >= 0 && f.g !== g && (D.cursos[f.g].t.some(k => ts.includes(k)) || D.cursos[f.g].c.some(k => cs.includes(k)) || (a >= 0 && D.cursos[f.g].a === a))).map(tramo), abierto = [...ts.map(k => D.docentes[k]), ...cs.map(k => D.salones[k]), D.lugares?.[D.aulas[a]]].filter(Boolean);
    if (x) D.fichas.forEach(f => { if (f.g !== g || f.k < 0) return; const [d, i, z, p] = tramo(f); if (abierto.some(y => y.d[d].slice(p, p + f.dur).includes('0')) || otras.some(y => y[0] === d && y[1] < z && i < y[2])) { f.k = -1; delete f.f; n++; } }); return n; };
  // Quien llega a un borrador donde no estaba trae todas sus horas abiertas. n: todavía no se ha marcado su tiempo adecuado
  O.conDocentes = (D, ts) => ts.forEach(k => { D.docentes[k] = D.docentes[k] || { d: Array(ND).fill('4'.repeat(D.casillas.length)), n: 1 }; });
  O.cambiaDocente = (D, g, t) => { const x = D.cursos[g], entran = t.filter(k => !x.t.includes(k)); x.t = [...t]; O.conDocentes(D, entran); return entran.length ? O.revisaLugar(D, g, entran, []) : 0; };

  // ---------- Un borrador y la pantalla Cursos ----------
  // Empareja los cursos de un borrador con los del ciclo: pares [{ g: el del borrador, x: como está en Cursos }], faltan (en el borrador) y sobran (en Cursos no están).
  // Un curso puede tener dos partes con distinto docente: primero van las iguales, luego las del mismo docente, las de las mismas sesiones y el resto
  const ord = l => [...l].sort((p, q) => q - p).join('+'), mismos = (a, b) => [...a].sort().join() === [...b].sort().join(), mismaAula = (D, y, x) => G.plano(D.aulas[y.a] ?? '') === G.plano(x.en) || (y.a >= 0 && !!x.en && esa(D, D.aulas[y.a], x.en)); // en: el aula especial que tiene en Cursos
  O.comparar = (D, cursos) => { const T = O.deCursos(cursos, D.casillas, true).D; T.cursos.forEach(x => { x.en = T.aulas[x.a] || ''; }); const clave = x => JSON.stringify([G.plano(x.m), [...x.c].sort()]), mios = new Map(), pares = [];
    // lo que allá es una sola parte y aquí son varias del mismo docente, con las mismas sesiones entre todas, se compara parte por parte
    const en = l => { const m = new Map(); l.forEach(x => { if (x.s.length) m.set(clave(x), [...(m.get(clave(x)) || []), x]); }); return m; }, aqui = en(D.cursos), alla = en(T.cursos); let faltan = T.cursos.flatMap(x => { const l = (x.s.length && aqui.get(clave(x))) || []; return l.length > 1 && alla.get(clave(x)).length === 1 && l.every(y => mismos(y.t, l[0].t)) && ord(l.flatMap(y => y.s)) === ord(x.s) ? l.map(y => ({ ...x, s: [...y.s] })) : [x]; }); D.cursos.forEach((x, g) => { const k = clave(x); mios.set(k, [...(mios.get(k) || []), g]); });
    const doc = (y, x) => mismos(y.t, x.t), ses = (y, x) => !x.s.length || ord(y.s) === ord(x.s), aula = (y, x) => mismaAula(D, y, x);
    for (const igual of [[aula, doc, ses], [doc, ses], [aula, doc], [doc], [aula, ses], [ses], []]) faltan = faltan.filter(x => { const l = mios.get(clave(x)) || [], n = l.findIndex(g => igual.every(q => q(D.cursos[g], x))); if (n < 0) return true; pares.push({ g: l.splice(n, 1)[0], x }); return false; });
    return { pares, faltan: faltan.map(x => ({ ...x, a: x.en })), sobran: [...mios.values()].flat() }; };

  // Lo que aquí es una sola parte y allá son varias del mismo docente, con las mismas sesiones entre todas, se parte igual: así lo único que puede ser distinto es el aula de alguna
  const porClase = l => { const m = new Map(), clave = x => JSON.stringify([G.plano(x.m), [...x.c].sort(), [...x.t].sort()]); l.forEach(x => { if (x.s.length) m.set(clave(x), [...(m.get(clave(x)) || []), x]); }); return m; }, fichasEnOrden = D => { D.fichas = D.fichas.map((f, i) => [f, i]).sort((a, b) => a[0].g - b[0].g || a[1] - b[1]).map(x => x[0]); };
  O.parteComo = (D, cursos) => { const alla = porClase(O.deCursos(cursos, D.casillas).D.cursos); let n = 0;
    porClase(D.cursos).forEach(([x, ...mas], k) => { const l = alla.get(k); if (mas.length || !l || l.length < 2 || ord(l.flatMap(y => y.s)) !== ord(x.s)) return; const g = D.cursos.indexOf(x), suyas = D.fichas.filter(f => f.g === g); x.s = [...l[0].s]; n++;
      l.slice(1).forEach(y => { const h = D.cursos.push({ ...x, t: [...x.t], c: [...x.c], s: [...y.s] }) - 1; y.s.forEach(dur => { const q = suyas.findIndex(f => f.dur === dur); suyas.splice(q, 1)[0].g = h; }); }); }); if (n) fichasEnOrden(D); return n; };
  // Al revés: lo que allá es una sola parte y aquí quedó en varias iguales (mismo docente, aula y tiempo adecuado) se junta. Solo al abrir el borrador: mientras se trabaja, alguien pudo partirlo para cambiarle algo a una
  O.juntaPartes = (D, cursos) => { const alla = porClase(O.deCursos(cursos, D.casillas).D.cursos); let n = 0;
    porClase(D.cursos).forEach((l, k) => { if (l.length < 2 || alla.get(k)?.length !== 1) return; const van = new Map(); l.forEach(z => { const q = JSON.stringify([z.a, z.d]), x = van.get(q); if (!x) return van.set(q, z); const g = D.cursos.indexOf(x), h = D.cursos.indexOf(z); D.fichas.forEach(f => { if (f.g === h) f.g = g; }); x.s = [...x.s, ...z.s].sort((a, b) => b - a); O.quitaCurso(D, h); n++; }); }); if (n) fichasEnOrden(D); return n; };

  // Cursos dice quién da cada curso. D.cur es cómo estaba la última vez que se compararon: { c: [[curso, salón, nombre, docente, sesiones]], s: { salón: nombre },
  // g: { salón: guías } }. Con eso se sabe de qué lado cambió lo que no es igual: lo que cambió allá entra solo; lo que se cambió aquí se queda, y pasa a Cursos al
  // publicar. Lo que cambió en los dos lados, o sacaría fichas de su lugar, se pregunta
  const fila = c => [c.id, c.seccion_id, c.nombre, c.docente_id, c.sesiones || 0], deFila = ([id, seccion_id, nombre, docente_id, s]) => ({ id, seccion_id, nombre, docente_id, sesiones: s || null }), partes = c => (c.sesiones?.length ? c.sesiones : [{ b: [] }]);
  const dan = c => JSON.stringify(partes(c).map(y => (y.t?.length ? y.t : c.docente_id ? [c.docente_id] : []))), van = c => JSON.stringify(partes(c).map(y => ord(y.b))), donde = c => JSON.stringify(partes(c).map(y => G.plano(y.a || ''))), conQuien = cursos => { const m = new Map(); cursos.forEach(c => partes(c).forEach(y => { if (y.u) m.set(y.u, [...(m.get(y.u) || []), c.seccion_id]); })); return c => JSON.stringify(partes(c).map(y => { const l = [...new Set(m.get(y.u))].sort((a, b) => a - b); return l.length > 1 ? l : []; })); }, guiasDe = secs => Object.fromEntries(secs.filter(s => s.guias?.length).map(s => [s.id, s.guias.map(g => String(g.id))]));
  O.fotoCursos = (D, cursos, secs, menos = []) => ({ c: cursos.filter(c => D.salones[c.seccion_id]).map(fila), s: Object.fromEntries(secs.filter(s => !menos.includes(String(s.id))).map(s => [s.id, s.salon])), g: guiasDe(secs) });

  // Con un horario por jornada, los demás que están en uso siguen dando su parte. Son los que no tienen ninguna clase, en los salones de este borrador, a las horas que
  // lleva. Aquí va lo que dan: { dan: 'salón|curso' => [{ n: periodos de la sesión, t: docentes }], salones: los que tienen clase ahí,
  // ocupa: { docentes, aulas }, a qué horas de este borrador ya tienen a cada docente y a cada aula especial (número o nombre => ['0010…' × 5]) }, o null si no hay. Se pone en
  // cursos.aparte: ni esas sesiones ni esos salones hacen falta en este, y a esas horas no se cuenta con ese docente ni con esa aula
  O.aparte = (D, L) => { const r = new Map(), otros = new Set(), ocupa = { docentes: new Map(), aulas: new Map() }, mias = D.casillas.map(c => [aMin(c.i), aMin(c.f)]), anota = (m, k, d, p) => { const z = m.get(k) || m.set(k, Array(ND).fill('0'.repeat(mias.length))).get(k); z[d] = z[d].slice(0, p) + '1' + z[d].slice(p + 1); };
    L.forEach(x => { const es = s => D.salones[x.salones[s]], choca = new Map(x.datos.periodos.filter(p => p.i && p.f).map(p => [p.n, mias.some(([i, f]) => aMin(p.i) < f && i < aMin(p.f))])), l = x.datos.lecciones.filter(y => choca.has(y.p) && y.salones.some(es)); if (l.some(y => choca.get(y.p))) return; x.datos.lecciones.forEach(y => y.salones.forEach(s => { if (x.salones[s]) otros.add(String(x.salones[s])); }));
      const van = new Map(x.datos.periodos.filter(p => p.i && p.f).map(p => [p.n, mias.map(([i, f], k) => (aMin(p.i) < f && i < aMin(p.f) ? k : -1)).filter(k => k >= 0)])); x.datos.lecciones.forEach(y => (van.get(y.p) || []).forEach(k => { y.docentes.forEach(n => { if (x.docentes[n]) anota(ocupa.docentes, String(x.docentes[n]), y.d, k); }); if (y.a) anota(ocupa.aulas, G.plano(y.a), y.d, k); })); if (!l.length) return;
      O.deCargados([x]).bloques.forEach(b => b.salones.filter(es).forEach(s => { const k = `${x.salones[s]}|${G.plano(b.m)}`; r.set(k, [...(r.get(k) || []), { n: b.dur, t: b.docentes.map(d => x.docentes[d]).filter(Boolean).map(String).sort().join() }]); })); });
    return otros.size ? { dan: r, salones: otros, ocupa } : null; };
  const sinAparte = (D, cursos, dan) => cursos.flatMap(c => { const q = [...(dan.get(`${c.seccion_id}|${G.plano(c.nombre)}`) || [])]; if (!q.length) return [c]; const l = (c.sesiones || []).map(y => ({ ...y, b: [...y.b] })), da = y => (y.t?.length ? y.t : c.docente_id ? [c.docente_id] : []).map(String).sort().join();
    for (const igual of [(y, z) => da(y) === z.t, () => true]) for (let n = q.length; n--;) { const y = l.find(w => w.b.includes(q[n].n) && igual(w, q[n])); if (y) { y.b.splice(y.b.indexOf(q[n].n), 1); q.splice(n, 1); } } // primero las de quien la da
    const sesiones = l.filter(y => y.b.length); return sesiones.length ? [{ ...c, sesiones }] : D.cursos.some(x => x.c.includes(String(c.seccion_id)) && G.plano(x.m) === G.plano(c.nombre)) ? [{ ...c, sesiones, todo: 1 }] : []; }); // todo: allá solo está la parte de la otra jornada, y no dice nada de la de aquí

  // Lo que no es igual, uno por uno: { que, tipo, g: curso del borrador, x: como está en Cursos, i: sus números allá }
  //   que: docente, ses (periodos o sesiones), aula (se da en otra), junta (lo reciben juntos otros salones), nombre (se escribe distinto), falta (aquí no está) o sobra (ya no está en Cursos)
  //   tipo: entra (cambió allá y aquí no se había tocado), pide (hay que elegir) o aqui (se cambió aquí a propósito). manda: en los docentes vale siempre Cursos
  O.clasifica = (D, todos, manda) => {
    const suyos = l => (todos.aparte ? sinAparte(D, l, todos.aparte.dan) : l), cursos = suyos(todos), { pares, faltan, sobran } = O.comparar(D, cursos), ajeno = new Set(cursos.filter(c => c.todo).map(c => c.id)), hoy = new Map(cursos.map(c => [c.id, c])), antes = D.cur && new Map(suyos(D.cur.c.map(deFila)).map(c => [c.id, c])), base = new Map(antes ? O.comparar(D, [...antes.values()]).pares.map(p => [p.g, p.x]) : []), l = [];
    const cambio = (i, f, f0 = f) => !antes || i.some(id => !antes.has(id) || !hoy.has(id) || f0(antes.get(id)) !== f(hoy.get(id))), con = conQuien(cursos), con0 = antes && conQuien([...antes.values()]), tocados = new Set(), puesta = g => D.fichas.some(f => f.g === g && f.k >= 0), va = (que, tipo, g, x, i) => l.push({ que, tipo, g, x, i });
    pares.forEach(({ g, x }) => { if (x.i.every(id => ajeno.has(id))) return; const y = D.cursos[g], b = base.get(g);
      if (!mismos(x.t, y.t)) { const n = cambio(x.i, dan), igual = b && mismos(b.t, y.t); if (n && igual) va('docente', 'entra', g, x, x.i); else if (x.t.length) va('docente', manda ? 'entra' : n ? 'pide' : 'aqui', g, x, x.i); }
      if (x.s.length && ord(x.s) !== ord(y.s)) va('ses', !cambio(x.i, van) ? 'aqui' : b && !puesta(g) && ord(b.s) === ord(y.s) ? 'entra' : 'pide', g, x, x.i);
      if (x.s.length && !mismaAula(D, y, x)) { const n = cambio(x.i, donde); if (n && b && mismaAula(D, y, b)) va('aula', 'entra', g, x, x.i); else if (x.en || antes) va('aula', n ? 'pide' : 'aqui', g, x, x.i); } });
    faltan.filter(x => x.c.every(k => D.salones[k]) && !x.i.every(id => ajeno.has(id))).forEach(x => { const suyo = y => G.plano(y.m) === G.plano(x.m) && y.c.some(k => x.c.includes(k)), ya = sobran.filter(g => suyo(D.cursos[g])), sabido = antes && x.i.every(id => antes.has(id));
      // la primera vez, uno de aquí con casi el mismo nombre y los mismos salones: es ese, escrito distinto
      const otro0 = !antes && !ya.length ? sobran.find(g => !tocados.has(g) && mismos(D.cursos[g].c, x.c) && (d => d !== null && (d <= .2 || (mismos(D.cursos[g].t, x.t) && ord(D.cursos[g].s) === ord(x.s))))(O.seParece(D.cursos[g].m, x.m))) : undefined; if (otro0 !== undefined) { tocados.add(otro0); return va('nombre', 'pide', otro0, x, x.i); }
      if (!ya.length) return va('falta', sabido && !cambio(x.i, van) && !cambio(x.i, con, con0) ? 'aqui' : !sabido && !D.cursos.some(suyo) && (antes || manda) ? 'entra' : 'pide', undefined, x, x.i);
      // aquí está, pero lo reciben otros salones juntos
      ya.forEach(g => tocados.add(g)); const otro = f => !ya.some(g => f(D.cursos[g])), nuevo = cambio(x.i, con, con0) || (cambio(x.i, dan) && otro(y => mismos(y.t, x.t))) || (x.s.length && cambio(x.i, van) && otro(y => ord(y.s) === ord(x.s)));
      va('junta', !nuevo ? 'aqui' : antes && ya.every(g => base.has(g) && !puesta(g)) ? 'entra' : 'pide', ya[0], x, x.i); l.at(-1).ya = ya.map(g => D.cursos[g]); });
    sobran.filter(g => !tocados.has(g)).forEach(g => { const b = base.get(g); if (b && cambio(b.i, van)) return va('sobra', !puesta(g) && !b.i.some(id => hoy.has(id)) ? 'entra' : 'pide', g, null, b.i);
      const y = D.cursos[g], par = !antes && pares.find(p => G.plano(p.x.m) === G.plano(y.m) && mismos(p.x.c, y.c)); if (par) return va('sobra', 'pide', g, null, par.x.i); // la primera vez no se sabe si es de aquí: allá ese curso no tiene esta parte
      const p = l.find(z => z.que === 'docente' && G.plano(D.cursos[z.g].m) === G.plano(y.m) && mismos(D.cursos[z.g].c, y.c) && mismos(D.cursos[z.g].t, y.t)); if (p) va('docente', p.tipo, g, p.x, p.i); }); // aquí se partió en dos: su otra parte cambia igual
    return l; };

  // Agrega un curso como está en Cursos
  O.traeCurso = (D, x) => { O.conDocentes(D, x.t); const y = { m: x.m, t: [...x.t], c: [...x.c], s: [...x.s], a: O.ponAula(D, x.a) }; D.cursos.push(y); return y; };
  // Une o separa los salones de un curso como están en Cursos. Al unir, la clase se queda en el lugar que ya tenía uno de ellos, si a los demás les queda libre; al separar, lo conserva el salón que se queda
  O.juntaCurso = (D, x, ya) => { const de = ya.filter(y => D.cursos.includes(y) && y.c.some(k => x.c.includes(k))), puestas = y => D.fichas.filter(f => D.cursos[f.g] === y && f.k >= 0).length; let y = de.find(z => mismos(z.c, x.c)) || de.filter(z => z.c.every(k => x.c.includes(k))).sort((a, b) => puestas(b) - puestas(a))[0], n = 0;
    de.filter(z => z !== y).forEach(z => { z.c = z.c.filter(k => !x.c.includes(k)); }); const llegan = y ? x.c.filter(k => !y.c.includes(k)) : [];
    for (let g = D.cursos.length; g--;) if (!D.cursos[g].c.length) O.quitaCurso(D, g); if (!y) return { y: O.traeCurso(D, { ...x, a: x.a || D.aulas[de[0]?.a] }), n };
    y.c = [...x.c]; if (x.s.length) y.s = [...x.s]; const g = D.cursos.indexOf(y); n = O.cambiaDocente(D, g, x.t.length ? x.t : y.t) + O.revisaLugar(D, g, [], llegan); return { y, n }; };
  // Aplica lo elegido de esa lista. Devuelve qué se movió: { docente: [{ x, de }], ses: [x], aulas: [x], juntas: [x], nuevos: [x], quitados: [[nombre, salón]], bandeja: fichas que salieron de su lugar }
  const vacio = () => ({ docente: [], ses: [], aulas: [], juntas: [], nuevos: [], quitados: [], bandeja: 0 });
  O.aplica = (D, l, r = vacio()) => { l.map(y => ({ ...y, y: D.cursos[y.g] })).forEach(({ que, y, x, ya }) => {
      if (que === 'junta') { const z = O.juntaCurso(D, x, ya); r.juntas.push(z.y); r.bandeja += z.n; } else if (y && !D.cursos.includes(y)) return; else if (que === 'docente') { r.docente.push({ x: y, de: y.t }); r.bandeja += O.cambiaDocente(D, D.cursos.indexOf(y), x.t); } else if (que === 'ses') { y.s = [...x.s]; r.ses.push(y); } else if (que === 'aula') { r.bandeja += O.cambiaAula(D, D.cursos.indexOf(y), O.ponAula(D, x.en)); r.aulas.push(y); } else if (que === 'nombre') { r.nombre?.push([y.m, x.m]); y.m = x.m; } else if (que === 'falta') r.nuevos.push(O.traeCurso(D, x)); else { r.quitados.push([y.m, y.c[0]]); O.quitaCurso(D, D.cursos.indexOf(y)); } });
    if (l.length) O.emparejar(D); return r; };

  // Trae a un borrador lo que cambió en Cursos y en Salones. Cambia D y dice qué entró: lo de O.aplica más nombre: [[antes, ahora]], salones: los que ya no existen,
  // guias, mas: salones con cursos que este borrador no lleva (D.sin: a los que ya se dijo que no), partio: cuántos cursos se partieron como allá, y hubo: si cambió algo
  O.alDia = (D, cursos, secs, manda) => {
    const hay = new Set(secs.map(s => String(s.id))), antes = D.cur, viejas = new Map((antes?.c || []).map(f => [f[0], [...f]])), hoy = new Map(cursos.map(c => [c.id, c])), es = (x, s, m) => x.c.includes(String(s)) && G.plano(x.m) === G.plano(m), r = { ...vacio(), nombre: [], salones: [], partio: O.parteComo(D, cursos) };
    Object.keys(D.salones).filter(k => !k.startsWith('x:') && !hay.has(k)).forEach(k => { r.salones.push(antes?.s[k] || ''); O.quitaSalon(D, k); });
    viejas.forEach((f, id) => { const [, s, m] = f, c = hoy.get(id), n = c?.nombre;
      if (!c) return D.cursos.filter(x => x.c.length > 1 && es(x, s, m)).forEach(x => { x.c = x.c.filter(k => k !== String(s)); r.quitados.push([m, String(s)]); }); // de una clase conjunta sale solo ese salón
      if (n === m) return; f[2] = n; if (G.plano(n) !== G.plano(m) && D.cursos.some(x => es(x, s, n))) return;
      D.cursos.filter(x => es(x, s, m) && x.c.every(k => cursos.some(z => String(z.seccion_id) === k && G.plano(z.nombre) === G.plano(n)))).forEach(x => { x.m = n; if (!r.nombre.some(y => y[0] === m && y[1] === n)) r.nombre.push([m, n]); }); });
    if (antes) D.cur = { ...antes, c: [...viejas.values()] };
    for (let n = 0, l; n < 4 && (l = O.clasifica(D, cursos, manda).filter(y => y.tipo === 'entra')).length; n++) O.aplica(D, l, r); // si por el docente salieron sus fichas, después también entran sus periodos
    const g = guiasDe(secs); if (antes && D.guias) Object.keys(D.guias).forEach(k => { if (JSON.stringify(g[k]) === JSON.stringify(antes.g[k])) return; if (g[k]) D.guias[k] = g[k]; else delete D.guias[k]; r.guias = true; });
    r.mas = secs.filter(s => !D.salones[s.id] && !(antes ? s.id in antes.s : D.sin?.includes(String(s.id))) && !cursos.aparte?.salones.has(String(s.id)) && cursos.some(c => c.seccion_id === s.id)).map(s => String(s.id));
    r.hubo = !!(r.docente.length || r.ses.length || r.aulas.length || r.juntas.length || r.nuevos.length || r.quitados.length || r.nombre.length || r.salones.length || r.guias);
    // Lo que falta elegir se queda anotado como estaba: así se sigue preguntando hasta que se conteste
    const pide = new Set(O.clasifica(D, cursos).filter(y => y.tipo === 'pide').flatMap(y => y.i)); if (antes || !pide.size) { const f = O.fotoCursos(D, cursos, secs, r.mas); f.c = [...f.c.filter(y => !pide.has(y[0])), ...[...viejas.values()].filter(y => pide.has(y[0]))]; D.cur = f; }
    return r; };
  O.periodos = (ini, min, n, tras, rec) => { const l = []; let t = aMin(ini); for (let k = 0; k < n; k++) { l.push({ n: String(k + 1), i: deMin(t), f: deMin(t + min), j: 0 }); t += min; if (tras && rec && k + 1 === tras) t += rec; } return l; };

  // Recreos que se deducen de un horario ya hecho: casilla que un salón no usa ningún día, aunque ese día tenga clase antes y después
  O.recreos = (periodos, lecciones) => { const ps = periodos.filter(p => p.i && p.f), jor = O.jornadas(ps.map(p => ({ ...p }))) && (() => { const c = ps.map(p => ({ i: p.i, f: p.f })); O.jornadas(c); return new Map(ps.map((p, k) => [p.n, c[k].j])); })(), uso = {}; lecciones.forEach(l => l.salones.forEach(s => { (uso[s] = uso[s] || [[], [], [], [], []])[l.d]?.push(l.p); })); const r = {};
    for (const s in uso) for (const p of ps) if (!uso[s].some(d => d.includes(p.n)) && uso[s].some(d => d.some(x => x < p.n && jor.get(x) === jor.get(p.n)) && d.some(x => x > p.n && jor.get(x) === jor.get(p.n)))) (r[p.n] = r[p.n] || []).push(s); return Object.entries(r).map(([p, salones]) => ({ p: +p, salones })); };

  // Jornadas en que tiene clase quien ve un horario, en orden, con sus periodos a la semana: [{ n: 'Vespertina', c: 35 }]
  O.jornadasDe = (periodos, lecciones) => { const ps = periodos.filter(p => p.i && p.f), cs = ps.map(p => ({ i: p.i, f: p.f })), js = O.jornadas(cs), de = new Map(ps.map((p, k) => [p.n, cs[k].j])); return js.map((x, j) => ({ n: x.n, c: lecciones.filter(l => de.get(l.p) === j).length })).filter(x => x.c); };
  // Receso de quien ve un horario, día por día. El de un salón es el de su ciclo; el de un docente, el del salón de donde viene o al que va, si ese día tiene clase antes y después.
  // Quien da en básico y en diversificado puede tenerlo a una hora distinta cada día. dias: de lunes a viernes, los periodos de receso; filas: los que son receso toda la semana
  O.recesos = (periodos, lecciones, recreos) => { const ps = periodos.filter(p => p.i && p.f), cs = ps.map(p => ({ i: p.i, f: p.f })); O.jornadas(cs); const jor = new Map(ps.map((p, k) => [p.n, cs[k].j])), toca = (y, l) => l.some(x => x.salones.some(s => y.salones.includes(s)));
    const dias = Array.from({ length: ND }, (_, d) => (recreos || []).flatMap(y => { const l = lecciones.filter(x => x.d === d && jor.get(x.p) === jor.get(y.p)), a = Math.max(...l.filter(x => x.p < y.p).map(x => x.p)), b = Math.min(...l.filter(x => x.p > y.p).map(x => x.p)); if (!isFinite(a) || !isFinite(b) || l.some(x => x.p === y.p)) return []; const v = toca(y, l.filter(x => x.p === a)), w = toca(y, l.filter(x => x.p === b)); return v || w ? [{ p: y.p, a, v }] : []; })
      .filter((x, _, l) => x.v || !l.some(z => z.a === x.a && z.v)).map(x => x.p)); // entre dos clases, primero el del salón de donde viene
    const filas = [...new Set(dias.flat())].filter(p => !lecciones.some(x => x.p === p) && dias.every(l => l.includes(p) || !l.some(q => jor.get(q) === jor.get(p)))); return { dias, filas }; };
})();
