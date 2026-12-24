/* Lee un respaldo .sql de phpMyAdmin o mysqldump en el navegador: { tabla: [ {columna: valor}, … ] } */
(function (raiz) {
  function leerVolcado(texto) {
    const tablas = {}, columnas = {};
    // columnas desde CREATE TABLE, por si los INSERT no las traen (mysqldump)
    for (const m of texto.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?`([^`]+)` \(([\s\S]*?)\n\)/g))
      columnas[m[1]] = [...m[2].matchAll(/^\s*`([^`]+)`/gm)].map(x => x[1]);
    const re = /INSERT INTO `([^`]+)`\s*(?:\(([^)]*)\))?\s*VALUES\s*/g;
    let m;
    while ((m = re.exec(texto))) {
      const tabla = m[1], cols = m[2] ? [...m[2].matchAll(/`([^`]+)`/g)].map(x => x[1]) : columnas[tabla] || [];
      const filas = (tablas[tabla] = tablas[tabla] || []);
      let i = re.lastIndex;
      for (;;) {
        while (/[\s,]/.test(texto[i] || '')) i++;
        if (texto[i] !== '(') break;
        i++;
        const fila = [];
        for (;;) {
          while (texto[i] === ' ' || texto[i] === '\n' || texto[i] === '\r') i++;
          if (texto[i] === "'") {
            let v = ''; i++;
            for (;;) {
              const c = texto[i];
              if (c === undefined) throw new Error('El archivo está cortado: falta el final.');
              if (c === '\\') { const s = texto[i + 1]; v += { n: '\n', r: '\r', t: '\t', 0: '\0', Z: '\x1a' }[s] ?? s; i += 2; }
              else if (c === "'") { if (texto[i + 1] === "'") { v += "'"; i += 2; } else { i++; break; } }
              else { v += c; i++; }
            }
            fila.push(v);
          } else {
            let v = '';
            while (i < texto.length && texto[i] !== ',' && texto[i] !== ')') v += texto[i++];
            v = v.trim(); fila.push(/^null$/i.test(v) ? null : v);
          }
          while (texto[i] === ' ') i++;
          if (texto[i] === ',') { i++; continue; }
          if (texto[i] === ')') { i++; break; }
          throw new Error('No se pudo leer la tabla ' + tabla + '.');
        }
        filas.push(Object.fromEntries(fila.map((v, k) => [cols[k] || 'c' + k, v])));
      }
      re.lastIndex = i;
    }
    return tablas;
  }
  // Orden en que se importan (primero lo que otros necesitan)
  const ORDEN = [['niveles', 'Niveles'], ['docentes', 'Docentes'], ['grados', 'Grados y salones'], ['estudiantes', 'Estudiantes'], ['bloques_config', 'Bloques'], ['cursos', 'Cursos'], ['notas', 'Notas'],
    ['faltas', 'Tipos de falta'], ['sanciones', 'Sanciones'], ['incidencias', 'Incidencias'], ['asistenciaestudiantes', 'Asistencia vespertina'], ['asistenciaestudiantesjm', 'Asistencia matutina'],
    ['permisosasistenciadocentes', 'Permisos de docentes'], ['asistenciadocentes', 'Asistencia de docentes'], ['permisosautorizados', 'Permisos de estudiantes'], ['adecuaciones_curriculares', 'Adecuaciones'],
    ['recompensas', 'Recompensas'], ['meritos', 'Estrellas'], ['canjes', 'Canjes']];
  // En el sistema anterior estas cuentas estaban ocultas en el código del kiosco
  const OCULTOS = ['administrador', 'estudiante', 'sergio yool', 'pablo rolando morales quinonez', 'oly eduardo felipe salazar', 'eddy misteco', 'clara isabel lourdes sagche santos'];
  const plano = t => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  function prepararVolcado(tablas) {
    const d = {};
    for (const [t] of ORDEN) if (tablas[t] && tablas[t].length) d[t] = tablas[t];
    // Las claves anteriores ni siquiera salen del archivo: estuvieron expuestas y no se reutilizan
    for (const t of ['docentes', 'estudiantes']) if (d[t]) d[t] = d[t].map(({ contrasena, contraseña, password, ...x }) => x);
    if (d.docentes) d.docentes = d.docentes.map(x => ({ ...x, marca: !OCULTOS.includes(plano(x.nombre)), activo: !['administrador', 'estudiante'].includes(plano(x.nombre)) }));
    return d;
  }
  raiz.volcado = { leerVolcado, prepararVolcado, ORDEN };
})(typeof window !== 'undefined' ? (window.G = window.G || {}) : globalThis);
