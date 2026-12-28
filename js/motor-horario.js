/* Motor del generador de horarios. No toca la base ni la pantalla: recibe un problema, acomoda las fichas y devuelve posiciones.
   Se usa en tres lugares: en segundo plano (Worker) para generar, en el tablero para saber si una ficha cabe, y en las pruebas.

   problema = {
     dias: 5, jornadas: [{ n, entra, ses: [2, 4] }],         entra: los salones empiezan siempre a la primera hora; ses: de cuántos periodos son sus sesiones usuales
     casillas: [{ n, i: '13:05', f: '13:40', j }],           una fila del horario; j = índice de jornada
     docentes: [{ n, d: ['0244…' × 5], max, seg }],          por día y casilla: 4 sí, 2 mejor evitar, 0 no
     salones: [{ n, d }], aulas: [{ n, d }],                 cada docente, cada salón y cada aula especial están con un solo grupo a la vez
     un docente y un aula llevan x: ['0010…' × 5] si otro horario en uso ya los ocupa a esas horas (1)
     fichas: [{ m, t: [docentes], c: [salones], a, dur, g, d, fija, k }],   g = curso al que pertenece; k = posición (día × casillas + casilla) o -1
     reglas: { salon, venir, receso, docente, repetido, evitar, seguidos }, peso de cada regla; 0 = no importa
     inercia                                                                lo que cuesta mover una ficha de donde estaba
   } */
(function (raiz) {
  'use strict';
  const min = x => { const [h, m] = String(x).split(':'); return h * 60 + +m; };
  const PESOS = { salon: 40, venir: 3, receso: 12, docente: 1, repetido: 5, evitar: 2.5, seguidos: 1.5, cortado: 6, separar: .4, tope: 6, tamano: 4 };

  function Motor(P, semilla = 1) {
    const ND = P.dias || 5, CS = P.casillas.map(c => ({ ini: min(c.i), fin: min(c.f), j: c.j | 0 })), NP = CS.length, W = { ...PESOS, ...P.reglas };
    let s = Math.imul(semilla, 2654435761) >>> 0; const rnd = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, ri = n => Math.floor(rnd() * n);
    // El día se parte en los cortes de reloj de todas las casillas: así dos niveles con horas distintas conviven sin choques
    const cortes = [...new Set(CS.flatMap(c => [c.ini, c.fin]))].sort((a, b) => a - b), NA = cortes.length - 1, ai = CS.map(c => cortes.indexOf(c.ini)), af = CS.map(c => cortes.indexOf(c.fin)), dura = new Float64Array(NA), jAt = new Int8Array(NA).fill(-1);
    for (let a = 0; a < NA; a++) { dura[a] = (cortes[a + 1] - cortes[a]) / 35; for (let p = 0; p < NP; p++) if (a >= ai[p] && a < af[p]) { jAt[a] = CS[p].j; break; } }
    const T = P.docentes, C = P.salones, U = P.aulas || [], F = P.fichas, NT = T.length, NC = C.length, N = F.length, NJ = Math.max(1, ...CS.map(c => c.j + 1)), entra = Array.from({ length: NJ }, (_, j) => P.jornadas?.[j]?.entra !== false);
    const otro = (x, d, p) => x.x?.[d][p] === '1', val = (x, d, p) => (otro(x, d, p) ? '0' : x.d ? x.d[d][p] : '4'), res = F.map(f => [...f.t, ...f.c.map(c => NT + c), ...(f.a >= 0 ? [NT + NC + f.a] : [])]), G = [...new Set(F.map(f => f.g))], gi = F.map(f => G.indexOf(f.g)), deG = G.map(() => []); F.forEach((f, i) => deG[gi[i]].push(i));
    // Casillas abiertas de cada salón por día y jornada; una cerrada entre dos abiertas es su recreo
    const abre = C.map(c => Array.from({ length: ND }, (_, d) => Array.from({ length: NJ }, (_, j) => CS.map((x, p) => p).filter(p => CS[p].j === j && val(c, d, p) !== '0').sort((a, b) => CS[a].ini - CS[b].ini))));
    const recC = C.map((c, k) => { const r = new Uint8Array(NA); for (let d = 0; d < ND; d++) for (let j = 0; j < NJ; j++) { const o = abre[k][d][j]; if (o.length) for (let p = 0; p < NP; p++) if (CS[p].j === j && val(c, d, p) === '0' && CS[p].ini >= CS[o[0]].fin && CS[p].fin <= CS[o[o.length - 1]].ini) for (let a = ai[p]; a < af[p]; a++) r[a] = 1; } for (let d = 0; d < ND; d++) for (let j = 0; j < NJ; j++) for (const p of abre[k][d][j]) for (let a = ai[p]; a < af[p]; a++) r[a] = 0; return r; });
    const recT = T.map(() => new Uint8Array(NA)), topeRec = T.map(() => 0); F.forEach(f => f.t.forEach(t => f.c.forEach(c => { let m = 0; for (let a = 0; a < NA; a++) if (recC[c][a]) { recT[t][a] = 1; m += dura[a]; } topeRec[t] = Math.max(topeRec[t], m); })));

    // Quien da en dos ciclos con recesos a distinta hora: cada receso es un tramo de reloj, y al menos uno debe quedarle libre
    const tramos = T.map(() => []); F.forEach(f => f.t.forEach(t => f.c.forEach(c => { for (let a = 0; a < NA; a++) if (recC[c][a] && !(a && recC[c][a - 1] && jAt[a - 1] === jAt[a])) { let b = a + 1; while (b < NA && recC[c][b] && jAt[b] === jAt[a]) b++; if (!tramos[t].some(x => x.a === a && x.b === b)) tramos[t].push({ j: jAt[a], a, b }); } }))); tramos.forEach((l, t) => { tramos[t] = l.filter(x => l.some(y => y !== x && y.j === x.j)); });

    // ---------- Dónde puede ir cada ficha ----------
    const NK = ND * NP, ok = new Uint8Array(N * NK), pen = new Float64Array(N * NK), nota = new Uint8Array(N * NK);
    const motivo = (f, d, p) => { // texto corto de por qué no puede ir ahí, sin mirar choques
      if (p < 0 || p + f.dur > NP) return 'Se sale del horario.';
      for (let q = p; q < p + f.dur; q++) { if (CS[q].j !== CS[p].j) return 'La sesión pasaría de una jornada a otra.'; if (q > p && CS[q].ini < CS[q - 1].fin) return 'La sesión no cabe seguida ahí.'; }
      for (let q = p; q < p + f.dur; q++) { for (const t of f.t) if (val(T[t], d, q) === '0') return `${T[t].n} ${otro(T[t], d, q) ? 'ya tiene clase en otro horario' : 'no está disponible'} a esa hora.`; for (const c of f.c) if (val(C[c], d, q) === '0') return `${C[c].n} no tiene clase a esa hora${recC[c][ai[q]] ? ' (es su receso)' : ''}.`; if (f.a >= 0 && val(U[f.a], d, q) === '0') return `${U[f.a].n} ${otro(U[f.a], d, q) ? 'ya se usa en otro horario' : 'no se puede usar'} a esa hora.`; if (f.d && f.d[d][q] === '0') return `${f.m} no puede ir a esa hora.`; }
      return null; };
    const cand = F.map((f, i) => { const r = []; for (let d = 0; d < ND; d++) for (let p = 0; p < NP; p++) { if (motivo(f, d, p)) continue; const k = i * NK + d * NP + p; let x = 0, corta = 0; for (let q = p; q < p + f.dur; q++) { if (f.t.some(t => val(T[t], d, q) === '2')) x++; if (f.c.some(c => val(C[c], d, q) === '2')) x++; if (f.a >= 0 && val(U[f.a], d, q) === '2') x++; if (f.d && f.d[d][q] === '2') x++; if (q > p && CS[q].ini > CS[q - 1].fin) corta = 1; } const s = P.jornadas?.[CS[p].j]?.ses; ok[k] = 1; nota[k] = x; pen[k] = x * W.evitar + corta * W.cortado + (s && (f.dur < s[0] || f.dur > s[1]) ? W.tamano : 0) + (P.inercia && f.k >= 0 && f.k !== d * NP + p ? P.inercia : 0); r.push(d * NP + p); } return r; });
    const fija = new Uint8Array(N); F.forEach((f, i) => { if (f.fija && f.k >= 0) fija[i] = 1; });

    // ---------- Tablero: quién ocupa cada momento ----------
    const oc = new Int32Array((NT + NC + U.length) * ND * NA).fill(-1), pos = new Int32Array(N).fill(-1);
    const pon = (i, k) => { const d = k / NP | 0, p = k - d * NP, a = ai[p], b = af[p + F[i].dur - 1]; for (const r of res[i]) { const o = (r * ND + d) * NA; for (let x = a; x < b; x++) oc[o + x] = i; } pos[i] = k; };
    const quita = i => { const k = pos[i]; if (k < 0) return; const d = k / NP | 0, p = k - d * NP, a = ai[p], b = af[p + F[i].dur - 1]; for (const r of res[i]) { const o = (r * ND + d) * NA; for (let x = a; x < b; x++) if (oc[o + x] === i) oc[o + x] = -1; } pos[i] = -1; };
    const choca = (i, k, sal = []) => { sal.length = 0; const d = k / NP | 0, p = k - d * NP, a = ai[p], b = af[p + F[i].dur - 1]; for (const r of res[i]) { const o = (r * ND + d) * NA; for (let x = a; x < b; x++) { const y = oc[o + x]; if (y >= 0 && y !== i && !sal.includes(y)) sal.push(y); } } return sal; };

    // ---------- Calidad ----------
    const suelto = (t, d) => { // ratos del docente entre dos clases de la misma jornada, sin contar su recreo
      let v = 0; const o = (t * ND + d) * NA; for (let j = 0; j < NJ; j++) { let i = -1, f = -1; for (let a = 0; a < NA; a++) if (jAt[a] === j && oc[o + a] >= 0) { if (i < 0) i = a; f = a; } if (i < 0) continue; let h = 0, r = 0; for (let a = i + 1; a < f; a++) if (jAt[a] === j && oc[o + a] < 0) { h += dura[a]; if (recT[t][a]) r += dura[a]; } v += h - Math.min(r, topeRec[t]); } return v; };
    const sinReceso = (t, d) => { const l = tramos[t]; if (!l.length) return 0; const o = (t * ND + d) * NA, da = (a, b) => { for (let x = a; x < b; x++) if (oc[o + x] >= 0) return true; return false; }; let v = 0; for (let j = 0; j < NJ; j++) { const m = l.filter(x => x.j === j); if (!m.length || !m.every(x => da(x.a, x.b))) continue; for (let a = 0; a < NA; a++) if (jAt[a] === j && oc[o + a] >= 0 && !m.some(x => a >= x.a && a < x.b)) { v++; break; } } return v; }; // jornadas de ese día en que da clase en todos los recesos y además en otra hora
    const carga = (t, d) => { let v = 0; const o = (t * ND + d) * NA; for (let a = 0; a < NA; a++) if (oc[o + a] >= 0) v += dura[a]; return v; };
    const tirada = (t, d, tope) => { let v = 0, u = 0; const o = (t * ND + d) * NA; for (let a = 0; a < NA; a++) { if (oc[o + a] >= 0) u += dura[a]; else { v += Math.max(0, u - tope); u = 0; } } return v + Math.max(0, u - tope); };
    const cT = (t, d) => { let v = suelto(t, d) * W.docente + sinReceso(t, d) * W.receso; const x = T[t]; if (x.max) v += Math.max(0, carga(t, d) - x.max) * W.tope; if (x.seg) v += tirada(t, d, x.seg) * W.seguidos; return v; };
    const hueco = (c, d, j) => { const o = ((NT + c) * ND + d) * NA, l = abre[c][d][j]; let i = -1, f = -1, u = 0; for (let x = 0; x < l.length; x++) if (oc[o + ai[l[x]]] >= 0) { if (i < 0) i = x; f = x; u++; } return i < 0 ? -1 : (entra[j] ? f + 1 : f - i + 1) - u; };
    const cC = (c, d) => { let v = 0; for (let j = 0; j < NJ; j++) { const h = hueco(c, d, j); if (h >= 0) v += h * W.salon + (entra[j] ? 0 : W.venir); } return v; };
    const nd = new Int8Array(ND), cG = g => { const l = deG[g]; if (l.length < 2) return 0; nd.fill(0); let v = 0, n = 0; for (const i of l) if (pos[i] >= 0) { nd[pos[i] / NP | 0]++; n++; } for (let d = 0; d < ND; d++) if (nd[d] > 1) v += nd[d] - 1; v = Math.max(0, v - Math.max(0, n - ND)) * W.repetido; if (n === 2) for (let d = 1; d < ND; d++) if (nd[d] && nd[d - 1]) v += W.separar; return v; };
    const total = () => { let v = 0; for (let d = 0; d < ND; d++) { for (let t = 0; t < NT; t++) v += cT(t, d); for (let c = 0; c < NC; c++) v += cC(c, d); } for (let g = 0; g < G.length; g++) v += cG(g); for (let i = 0; i < N; i++) if (pos[i] >= 0) v += pen[i * NK + pos[i]]; return v; };
    const medir = () => { const r = { colocadas: 0, sinLugar: 0, huecosSalon: 0, sueltos: 0, repetidos: 0, evitar: 0, cortados: 0, cortas: 0, sinReceso: 0, venir: 0, tope: 0, seguidos: 0 }; for (let i = 0; i < N; i++) { if (pos[i] < 0) { r.sinLugar++; continue; } r.colocadas++; r.evitar += nota[i * NK + pos[i]]; const p = pos[i] % NP; if (F[i].dur < (P.jornadas?.[CS[p].j]?.ses?.[0] || 0)) r.cortas++; for (let q = p + 1; q < p + F[i].dur; q++) if (CS[q].ini > CS[q - 1].fin) { r.cortados++; break; } }
      for (let d = 0; d < ND; d++) { for (let t = 0; t < NT; t++) { r.sueltos += suelto(t, d); r.sinReceso += sinReceso(t, d); if (T[t].max) r.tope += Math.max(0, carga(t, d) - T[t].max); if (T[t].seg) r.seguidos += tirada(t, d, T[t].seg); } for (let c = 0; c < NC; c++) for (let j = 0; j < NJ; j++) { const h = hueco(c, d, j); if (h >= 0) { r.huecosSalon += h; if (!entra[j]) r.venir++; } } }
      for (let g = 0; g < G.length; g++) { nd.fill(0); let n = 0, v = 0; for (const i of deG[g]) if (pos[i] >= 0) { nd[pos[i] / NP | 0]++; n++; } for (let d = 0; d < ND; d++) if (nd[d] > 1) v += nd[d] - 1; r.repetidos += Math.max(0, v - Math.max(0, n - ND)); } r.sueltos = Math.round(r.sueltos * 10) / 10; r.tope = Math.round(r.tope * 10) / 10; r.seguidos = Math.round(r.seguidos * 10) / 10; return r; };

    // ---------- 1. Colocar: la más difícil primero; la que estorba sale y busca otro lugar ----------
    const cg = new Float64Array(NT + NC + U.length); F.forEach((f, i) => { for (const r of res[i]) cg[r] += f.dur; });
    const exp = new Float64Array(N), estorbo = new Float64Array(NT + NC + U.length), tabu = new Map(); let vuelta = 0, cola = [];
    const dif = F.map((f, i) => f.dur * 12 + 400 / Math.max(1, cand[i].length) + Math.max(0, ...res[i].map(r => cg[r])));
    const iniciar = conservar => { if (!conservar) for (let i = 0; i < N; i++) quita(i); F.forEach((f, i) => { if (f.k >= 0 && (fija[i] || conservar) && pos[i] < 0 && !choca(i, f.k).length && (fija[i] || ok[i * NK + f.k])) pon(i, f.k); }); cola = []; for (let i = 0; i < N; i++) if (pos[i] < 0) cola.push(i); cola.sort((a, b) => dif[b] - dif[a]); };
    const tmp = []; const paso1 = quietas => { // una ficha de la cola; devuelve false si no queda ninguna
      if (!cola.length) return false; vuelta++; const j = cola.length > 1 && rnd() < .3 ? ri(cola.length) : 0, i = cola.splice(j, 1)[0]; let mejor = Infinity, op = [];
      for (const k of cand[i]) { if ((tabu.get(i * NK + k) || 0) > vuelta) continue; let v = pen[i * NK + k] * .02; for (const x of choca(i, k, tmp)) { if (fija[x] || quietas?.has(x)) { v = Infinity; break; } v += 1 + exp[x] * .15 + F[x].dur * .3; } if (v === Infinity) continue; if (v < mejor - 1e-9) { mejor = v; op = [k]; } else if (v < mejor + 1e-9) op.push(k); }
      if (!op.length) { cola.push(i); return true; } const k = op[ri(op.length)]; for (const x of [...choca(i, k, tmp)]) { tabu.set(x * NK + pos[x], vuelta + 8 + ri(25)); for (const r of res[x]) if (res[i].includes(r)) estorbo[r]++; quita(x); exp[x] += .5; cola.push(x); } pon(i, k); return true; };

    // ---------- 2. Mejorar: recocido; cada cambio arrastra en cadena a las fichas con las que choca ----------
    const mT = new Int32Array(NT * ND), mC = new Int32Array(NC * ND), mG = new Int32Array(G.length), lT = [], lC = [], lG = []; let sello = 0; const signo = new Int8Array(N), mov = [], viejo = [], pila = [], tm2 = [];
    const toca = (i, k) => { const d = k / NP | 0; for (const t of F[i].t) { const q = t * ND + d; if (mT[q] !== sello) { mT[q] = sello; lT.push(q); } } for (const c of F[i].c) { const q = c * ND + d; if (mC[q] !== sello) { mC[q] = sello; lC.push(q); } } if (mG[gi[i]] !== sello) { mG[gi[i]] = sello; lG.push(gi[i]); } };
    const costoT = () => { let v = 0; for (const q of lT) v += cT(q / ND | 0, q % ND); for (const q of lC) v += cC(q / ND | 0, q % ND); for (const g of lG) v += cG(g); return v; };
    const movible = []; for (let i = 0; i < N; i++) if (!fija[i] && cand[i].length > 1) movible.push(i);
    const intento = temp => { // devuelve la diferencia de costo si se aceptó, o null
      const e = movible[ri(movible.length)], k1 = cand[e][ri(cand[e].length)], k0 = pos[e]; if (k0 < 0 || k1 === k0) return null; const dd = (k1 / NP | 0) - (k0 / NP | 0), dp = k1 % NP - k0 % NP; mov.length = 0; mov.push(e); signo[e] = 1; let va = true;
      for (let x = 0; x < mov.length && va; x++) { const i = mov[x], g = signo[i], k = pos[i], d = (k / NP | 0) + dd * g, p = k % NP + dp * g; if (d < 0 || d >= ND || p < 0 || p >= NP || fija[i] || !ok[i * NK + d * NP + p]) { va = false; break; } for (const y of choca(i, d * NP + p, tmp)) if (!signo[y]) { signo[y] = -g; mov.push(y); if (mov.length > 16) { va = false; break; } } }
      if (!va) { for (const i of mov) signo[i] = 0; return null; } sello++; lT.length = lC.length = lG.length = 0; viejo.length = 0; let p0 = 0, p1 = 0; for (const i of mov) { const k = pos[i], n = ((k / NP | 0) + dd * signo[i]) * NP + k % NP + dp * signo[i]; viejo.push(k, n); toca(i, k); toca(i, n); p0 += pen[i * NK + k]; p1 += pen[i * NK + n]; signo[i] = 0; }
      const antes = costoT() + p0; for (const i of mov) quita(i); let bien = true, h = 0; for (; h < mov.length; h++) { if (choca(mov[h], viejo[h * 2 + 1], tmp).length) { bien = false; break; } pon(mov[h], viejo[h * 2 + 1]); }
      if (bien) { const df = costoT() + p1 - antes; if (df <= 0 || rnd() < Math.exp(-df / temp)) return df; } for (let x = 0; x < h; x++) quita(mov[x]); for (let x = 0; x < mov.length; x++) pon(mov[x], viejo[x * 2]); return null; };
    // Segundo tipo de cambio: la ficha entra a un lugar y las que estorban se reparten donde mejor queden (sirve cuando los bloques miden distinto)
    const intento2 = temp => { const e = movible[ri(movible.length)], k1 = cand[e][ri(cand[e].length)], k0 = pos[e]; if (k0 < 0 || k1 === k0) return null; choca(e, k1, tm2); if (tm2.length > 4) return null; for (const x of tm2) if (fija[x]) return null; mov.length = 0; viejo.length = 0; mov.push(e, ...tm2); for (const i of mov) viejo.push(pos[i], -1); const antes0 = mov.map(i => pos[i]);
      const volver = () => { for (const i of mov) quita(i); mov.forEach((i, x) => pon(i, antes0[x])); }; for (const i of mov) quita(i); pon(e, k1); const orden = mov.slice(1).sort((a, b) => F[b].dur - F[a].dur || cand[a].length - cand[b].length);
      for (const i of orden) { let m = Infinity, q = -1; for (const k of cand[i]) { if (choca(i, k, tmp).length) continue; pon(i, k); const d = k / NP | 0; let v = pen[i * NK + k] + cG(gi[i]) + rnd() * .01; for (const t of F[i].t) v += cT(t, d); for (const c of F[i].c) v += cC(c, d); quita(i); if (v < m) { m = v; q = k; } } if (q < 0) { volver(); return null; } pon(i, q); }
      const nuevas = mov.map(i => pos[i]); sello++; lT.length = lC.length = lG.length = 0; let p0 = 0, p1 = 0; mov.forEach((i, x) => { toca(i, antes0[x]); toca(i, nuevas[x]); p0 += pen[i * NK + antes0[x]]; p1 += pen[i * NK + nuevas[x]]; }); const desp = costoT() + p1; volver(); const df = desp - costoT() - p0; if (df <= 0 || rnd() < Math.exp(-df / temp)) { for (const i of mov) quita(i); mov.forEach((i, x) => pon(i, nuevas[x])); return df; } return null; };

    const foto = () => Array.from(pos), poner = l => { for (let i = 0; i < N; i++) quita(i); l.forEach((k, i) => { if (k >= 0 && !choca(i, k).length) pon(i, k); }); };
    const api = { N, NP, ND, NK, cand, pos, ok, fija, foto, poner, pon, quita, choca: (i, k) => choca(i, k, []), medir, total, suelto, iniciar, paso1, intento, intento2, cola: () => cola, estorbo, casillas: CS,
      motivo: (i, k) => motivo(F[i], k / NP | 0, k % NP), costoDe: (i, k) => { const v = pos[i], a = total(); quita(i); const c = choca(i, k, []); if (c.length) { if (v >= 0) pon(i, v); return null; } pon(i, k); const b = total(); quita(i); if (v >= 0) pon(i, v); return b - a; },
      // Corre completo y seguido: para las pruebas. En la página se usa por tandas (ver abajo)
      generar({ segundos = 10, topeColocar = 20000, conservar = false } = {}) { const t0 = Date.now(); iniciar(conservar); while (cola.length && Date.now() - t0 < topeColocar) for (let x = 0; x < 200 && paso1(); x++); const t1 = Date.now(); if (cola.length) return { completo: false, faltan: [...cola], ms: t1 - t0, ...medir() }; const r = api.recocer(); while (r.avanza((Date.now() - t1) / (segundos * 1000))); r.fin(); return { completo: true, ms: t1 - t0, cambios: r.cambios(), costo: total(), ...medir() }; },
      recocer(caliente = 5) { let act = total(), mejor = act, guarda = foto(), n = 0; return { avanza(f) { if (f >= 1 || !movible.length) return false; const temp = caliente * (.12 / caliente) ** f; for (let x = 0; x < 256; x++) { const d = rnd() < .85 ? intento(temp) : intento2(temp); if (d === null) continue; act += d; n++; if (act < mejor - 1e-6) { mejor = act; guarda = foto(); } } return true; }, mejor: () => mejor, guarda: () => guarda, cambios: () => n, fin() { poner(guarda); } }; },
      // Revisión antes de generar: dónde los números no dan
      revisar() { const r = [], per = n => `${n} ${n === 1 ? 'periodo' : 'periodos'}`, abierta = (x, d, p) => val(x, d, p) !== '0', grupo = f => f.c.map(c => C[c].n).join(' y ');
        F.forEach((f, i) => { if (!cand[i].length && !fija[i]) r.push({ t: 'mal', i, x: `${f.m} de ${grupo(f)}${f.dur > 1 ? ` (sesión de ${f.dur} periodos)` : ''} no tiene ninguna casilla posible${f.t.length ? ` con ${f.t.map(t => T[t].n).join(' y ')}` : ''}${f.a >= 0 ? ` en ${U[f.a].n}` : ''}.` }); });
        // Lo que falta por acomodar contra lo que queda abierto. Las fichas con candado ya tienen su lugar: ni cuentan ni estorban
        const ver = (l, base) => l.forEach((x, q) => { const mias = []; for (let i = 0; i < N; i++) if (res[i].includes(base + q)) mias.push(i); const us = new Set(); mias.forEach(i => { if (fija[i]) for (let z = 0; z < F[i].dur; z++) us.add(F[i].k + z); }); const libres = j => { let n = 0; for (let d = 0; d < ND; d++) for (let p = 0; p < NP; p++) if ((j < 0 || CS[p].j === j) && !us.has(d * NP + p) && abierta(x, d, p)) n++; return n; }, suma = fs => fs.reduce((a, i) => a + F[i].dur, 0), sueltas = mias.filter(i => !fija[i]), n = suma(sueltas), hay = libres(-1);
          if (n > hay) return r.push({ t: 'mal', x: `${x.n} necesita ${per(n)}${us.size ? ' además de los fijos' : ''} y solo le quedan ${hay} casillas abiertas.` });
          if (NJ > 1) for (let j = 0; j < NJ; j++) { const solo = suma(sueltas.filter(i => cand[i].length && cand[i].every(k => CS[k % NP].j === j))), h = libres(j); if (solo > h) return r.push({ t: 'mal', x: `${x.n}: ${per(solo)} solo pueden ir en la jornada ${P.jornadas?.[j]?.n || j + 1}, donde le quedan ${h} casillas.` }); }
          // De las que le quedan abiertas, sirven las horas en que también puede alguno de los que van con él
          const van = sueltas.filter(i => cand[i].length), juntos = new Set(); van.forEach(i => cand[i].forEach(k => { for (let z = k; z < k + F[i].dur; z++) if (!us.has(z)) juntos.add(z); })); if (suma(van) > juntos.size) return r.push({ t: 'mal', x: `${x.n} necesita ${per(suma(van))} y solo hay ${juntos.size} casillas en que coincide con ${base ? (base === NT ? 'sus docentes' : 'los grupos que la usan') : 'sus salones'}.` });
          if (x.max) { let cabe = 0; for (let d = 0; d < ND; d++) { let a = 0; for (let p = 0; p < NP; p++) if (abierta(x, d, p)) a += (CS[p].fin - CS[p].ini) / 35; cabe += Math.min(a, x.max); } const pide = mias.reduce((a, i) => { const k = pos[i] >= 0 ? pos[i] : cand[i][0] ?? 0, p = k % NP; return a + F[i].dur * (CS[p].fin - CS[p].ini) / 35; }, 0); if (pide > cabe + .01) r.push({ t: 'ojo', x: `${x.n}: con su máximo de horas al día no le caben todas sus clases.` }); } });
        ver(T, 0); ver(C, NT); ver(U, NT + NC);
        // Cada docente con cada salón, y los dos con el aula especial donde se da: ¿coinciden suficientes horas?
        const R = [...T, ...C, ...U], cual = k => (k < NT ? 0 : k < NT + NC ? 1 : 2), par = new Map(); F.forEach((f, i) => { if (!fija[i]) res[i].forEach(a => res[i].forEach(b => { if (cual(a) >= cual(b)) return; const k = a + '|' + b; par.set(k, (par.get(k) || 0) + f.dur); })); });
        par.forEach((n, k) => { const [a, b] = k.split('|').map(Number); let h = 0; for (let d = 0; d < ND; d++) for (let p = 0; p < NP; p++) if (abierta(R[a], d, p) && abierta(R[b], d, p)) h++; if (n > h) r.push({ t: 'mal', x: `${R[a].n} ${cual(a) ? 'recibe' : 'da'} ${per(n)} en ${R[b].n} y solo coinciden en ${h} casillas.` }); });
        F.forEach((f, i) => { if (fija[i]) { const m = motivo(f, f.k / NP | 0, f.k % NP); if (m) r.push({ t: 'ojo', i, x: `Ficha con candado fuera de su disponibilidad: ${f.m} de ${grupo(f)}. ${m}` }); } });
        return r; } };
    return api;
  }
  raiz.MotorHorario = Motor;

  // ---------- En segundo plano: trabaja por tandas cortas para poder avisar y detenerse ----------
  if (typeof WorkerGlobalScope !== 'undefined' && raiz instanceof WorkerGlobalScope) {
    let alto = false; const canal = new MessageChannel(), espera = []; canal.port1.onmessage = () => espera.shift()?.(); const respira = () => new Promise(r => { espera.push(r); canal.port2.postMessage(0); });
    raiz.onmessage = async e => { const x = e.data; if (x.alto) { alto = true; return; } alto = false;
      try { const m = Motor(x.problema, x.semilla), t0 = Date.now(), avisa = (fase, f, extra) => raiz.postMessage({ fase, f, ...extra }); m.iniciar(x.conservar); let ult = 0; const tope = x.topeColocar || 25000, quietas = x.soloFaltan ? new Set(m.foto().map((k, i) => (k >= 0 ? i : -1)).filter(i => i >= 0)) : null; let menos = m.cola().length, foto = m.foto();
        while (m.cola().length && !alto && Date.now() - t0 < tope) { const t = Date.now(); while (Date.now() - t < 30 && m.paso1(quietas)); if (m.cola().length < menos) { menos = m.cola().length; foto = m.foto(); } if (Date.now() - ult > 200) { ult = Date.now(); avisa('colocar', 0, { faltan: menos }); } await respira(); }
        if (m.cola().length) { m.poner(foto); const que = [...m.estorbo].map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 4).filter(y => y[0]).map(y => y[1]); return avisa('fin', 1, { completo: false, pos: foto, estorban: que, medidas: m.medir(), costo: Infinity }); }
        const t1 = Date.now(), seg = x.soloFaltan ? 0 : x.segundos || 20, r = m.recocer(x.conservar ? 1.2 : 5); let va = seg > 0; while (va && !alto) { const t = Date.now(); while (va && Date.now() - t < 30) va = r.avanza((Date.now() - t1) / (seg * 1000)); if (Date.now() - ult > 300) { ult = Date.now(); avisa('mejorar', Math.min(1, (ult - t1) / (seg * 1000)), { costo: r.mejor() }); } await respira(); }
        r.fin(); avisa('fin', 1, { completo: true, pos: m.foto(), medidas: m.medir(), costo: m.total() }); } catch (err) { raiz.postMessage({ fase: 'error', mensaje: err.message }); } };
  }
})(typeof self !== 'undefined' ? self : globalThis);
