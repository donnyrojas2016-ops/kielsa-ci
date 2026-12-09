// reincidentes.js - Kielsa CI - Hallazgos reincidentes (propuesta B4)
// * Al guardar un hallazgo nuevo, avisa si se parece a uno anterior de la
//   misma área (mismo proceso o título parecido).
// * Menú "Reincidencias": posibles reincidencias para revisar, marcar como
//   reincidente o descartar, y lista de las ya marcadas.
// Necesita ci-comun.js y 10_reincidencias.sql. No modifica app.js.

(function () {
  'use strict';
  var CI = window.CI;
  if (!CI) return;
  var el = CI.el;
  var VACIAS = ' de la las los el en y o a para por con sin del al se no que un una su sus es son fue ser como mas más entre sobre falta faltan ';

  function palabras(t) {
    var n = String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ ]+/g, ' ');
    var r = {};
    n.split(/\s+/).forEach(function (w) {
      if (w.length < 4 || VACIAS.indexOf(' ' + w + ' ') !== -1) return;
      r[w.replace(/(es|s)$/, '')] = 1;   // "inventarios" ≈ "inventario"
    });
    return r;
  }
  function parecido(a, b) {
    var ka = Object.keys(a), kb = Object.keys(b);
    if (!ka.length || !kb.length) return 0;
    var com = ka.filter(function (k) { return b[k]; }).length;
    return com / (ka.length + kb.length - com);
  }
  function fechaH(h) { return CI.aIso(h.fecha) || ''; }
  // Hallazgos anteriores parecidos a "h"
  function candidatos(h, todos) {
    if (h.areaId == null || h.areaId === '') return [];
    var ph = palabras([h.titulo, h.condicion].join(' '));
    return todos.filter(function (o) {
      if (String(o.id) === String(h.id) || String(o.areaId) !== String(h.areaId)) return false;
      var fo = fechaH(o), fh = fechaH(h);
      return fo && fh ? fo < fh || (fo === fh && Number(o.id) < Number(h.id)) : Number(o.id) < Number(h.id);
    }).map(function (o) {
      var mismoProceso = h.procesoId && String(h.procesoId) === String(o.procesoId);
      var sim = parecido(ph, palabras([o.titulo, o.condicion].join(' ')));
      var puntos = sim + (mismoProceso ? 0.3 : 0);
      return { h: o, sim: sim, mismoProceso: !!mismoProceso, puntos: puntos };
    }).filter(function (c) { return c.sim >= 0.3 || (c.mismoProceso && c.sim >= 0.12); })
      .sort(function (a, b) { return b.puntos - a.puntos; }).slice(0, 3);
  }

  function abrir() {
    var pg = CI.pagina({ id: 'reincidencias', titulo: 'Hallazgos reincidentes', icono: 'ti-repeat', color: '#6d28d9' });
    cargar(pg);
  }
  function cargar(pg) {
    pg.cuerpo.innerHTML = '';
    pg.cuerpo.appendChild(el('div', { 'class': 'ci-vacio', text: 'Buscando hallazgos parecidos…' }));
    Promise.all([CI.datos(true), CI.leerTabla('ci_reincidencias', { orden: 'id.desc' }), CI.yo()]).then(function (r) { pintar(pg, r[0], r[1], r[2]); }, function (e) {
      pg.cuerpo.innerHTML = '';
      pg.cuerpo.appendChild(el('div', { 'class': 'ci-error', text: e.message.indexOf('SQL') !== -1 ? 'Falta ejecutar 10_reincidencias.sql en Supabase.' : 'No se pudo cargar: ' + e.message }));
    });
  }
  function nom(d, t, id) { var x = d.idx[t][String(id)]; return x ? x.nombre || '' : ''; }
  function resumenH(d, h) {
    return el('div', {}, [
      el('div', { style: 'font-weight:600' }, [(h.codigo ? h.codigo + ' · ' : '') + (h.titulo || '')]),
      el('div', { 'class': 'ci-nota', text: [CI.bonita(h.fecha), h.riesgo, h.estado, nom(d, 'procesos', h.procesoId)].filter(Boolean).join(' · ') })
    ]);
  }

  function pintar(pg, d, marcas, u) {
    var b = pg.cuerpo; b.innerHTML = '';
    var puede = u && (u.esAdmin || u.rol === 'auditor');
    var decididos = {}; marcas.forEach(function (m) { decididos[m.hallazgoId + '|' + m.anteriorId] = m; });
    var pares = [];
    d.hallazgos.forEach(function (h) {
      candidatos(h, d.hallazgos).forEach(function (c) {
        if (!decididos[h.id + '|' + c.h.id]) pares.push({ nuevo: h, ant: c.h, c: c });
      });
    });
    pares.sort(function (a, b2) { return fechaH(b2.nuevo).localeCompare(fechaH(a.nuevo)); });
    var reinc = marcas.filter(function (m) { return m.decision === 'Reincidente'; });

    pg.acciones.innerHTML = '';
    if (puede) pg.acciones.appendChild(el('button', { type: 'button', 'class': 'ci-b p', onclick: function () { manual(d, function () { cargar(pg); }); } }, [el('i', { 'class': 'ti ti-link' }), 'Marcar manualmente']));
    function kpi(v, t, col) { return el('div', { 'class': 'ci-kpi' }, [el('b', { text: String(v), style: col ? 'color:' + col : '' }), el('span', { text: t })]); }
    var porArea = {}; reinc.forEach(function (m) { var h = d.idx.hallazgos[String(m.hallazgoId)]; if (h) porArea[h.areaId] = (porArea[h.areaId] || 0) + 1; });
    var top = Object.keys(porArea).sort(function (a, b2) { return porArea[b2] - porArea[a]; })[0];
    b.appendChild(el('div', { 'class': 'ci-kpis' }, [
      kpi(reinc.length, 'hallazgos marcados como reincidentes', reinc.length ? '#6d28d9' : null),
      kpi(pares.length, 'posibles reincidencias por revisar', pares.length ? '#b45309' : null),
      kpi(d.hallazgos.length ? Math.round(reinc.length * 100 / d.hallazgos.length) + '%' : '—', 'tasa de reincidencia'),
      top ? kpi(nom(d, 'areas', top) || '—', 'área con más reincidencias (' + porArea[top] + ')') : null
    ]));

    // Posibles
    b.appendChild(el('div', { 'class': 'ci-card' }, [
      el('h2', {}, [el('i', { 'class': 'ti ti-zoom-question', style: 'color:#b45309' }), 'Posibles reincidencias', el('small', { text: 'Misma área y mismo proceso o título parecido' })]),
      pares.length ? el('div', { 'class': 'ci-tabla-w' }, [el('table', { 'class': 'ci-tabla' }, [
        el('thead', {}, [el('tr', {}, ['Hallazgo nuevo', 'Se parece a (anterior)', 'Área', 'Por qué', ''].map(function (h) { return el('th', { text: h }); }))]),
        el('tbody', {}, pares.slice(0, 100).map(function (p) {
          var acc = el('td', { style: 'white-space:nowrap' });
          if (puede) {
            acc.appendChild(el('button', { type: 'button', 'class': 'ci-b', style: 'margin-right:6px;border-color:#c4b5fd;color:#6d28d9', onclick: function () { decidir(p.nuevo, p.ant, 'Reincidente', function () { cargar(pg); }); } }, [el('i', { 'class': 'ti ti-repeat' }), 'Es reincidente']));
            acc.appendChild(el('button', { type: 'button', 'class': 'ci-b', onclick: function () { decidir(p.nuevo, p.ant, 'Descartada', function () { cargar(pg); }); } }, ['No es']));
          }
          return el('tr', {}, [el('td', {}, [resumenH(d, p.nuevo)]), el('td', {}, [resumenH(d, p.ant)]), el('td', { text: nom(d, 'areas', p.nuevo.areaId) }),
            el('td', { 'class': 'ci-nota', text: (p.c.mismoProceso ? 'Mismo proceso. ' : '') + 'Título ' + Math.round(p.c.sim * 100) + '% parecido.' }), acc]);
        }))
      ])]) : el('div', { 'class': 'ci-vacio', text: 'No hay posibles reincidencias pendientes de revisar.' }),
      pares.length > 100 ? el('p', { 'class': 'ci-nota', style: 'padding:0 16px', text: 'Se muestran las 100 más recientes de ' + pares.length + '.' }) : null
    ]));
    // Marcadas
    b.appendChild(el('div', { 'class': 'ci-card' }, [
      el('h2', {}, [el('i', { 'class': 'ti ti-repeat', style: 'color:#6d28d9' }), 'Decisiones registradas', el('small', { text: marcas.length + ' en total' })]),
      marcas.length ? el('div', { 'class': 'ci-tabla-w' }, [el('table', { 'class': 'ci-tabla' }, [
        el('thead', {}, [el('tr', {}, ['Hallazgo', 'Hallazgo anterior', 'Decisión', 'Nota', 'Decidió', ''].map(function (h) { return el('th', { text: h }); }))]),
        el('tbody', {}, marcas.map(function (m) {
          var hn = d.idx.hallazgos[String(m.hallazgoId)], ha = d.idx.hallazgos[String(m.anteriorId)];
          return el('tr', {}, [
            el('td', {}, [hn ? resumenH(d, hn) : '#' + m.hallazgoId]), el('td', {}, [ha ? resumenH(d, ha) : '#' + m.anteriorId]),
            el('td', {}, [el('span', { 'class': 'ci-et', style: m.decision === 'Reincidente' ? 'background:#f5f3ff;color:#6d28d9' : 'background:#f1f5f9;color:#475569', text: m.decision === 'Reincidente' ? 'Reincidente' : 'No es reincidencia' })]),
            el('td', { text: m.nota || '' }), el('td', {}, [el('div', { text: m.marcadoPorNombre || '' }), el('div', { 'class': 'ci-nota', text: CI.fechaHora(m.marcadoEn) })]),
            el('td', {}, [u && u.esAdmin ? el('button', { type: 'button', 'class': 'ci-b r', onclick: function () { quitar(m, function () { cargar(pg); }); } }, ['Quitar']) : null])
          ]);
        }))
      ])]) : el('div', { 'class': 'ci-vacio', text: 'Todavía no se ha marcado ninguna.' })
    ]));
  }

  function decidir(nuevo, ant, decision, listo) {
    var nota = el('textarea', { 'class': 'ci-in', id: 'rc-nota', placeholder: decision === 'Reincidente' ? 'Ej.: el plan anterior se cerró pero el control no se aplicó.' : 'Opcional' });
    var error = el('div', { 'class': 'ci-error', style: 'display:none;margin:0' });
    CI.modal({
      titulo: decision === 'Reincidente' ? 'Marcar como reincidente' : 'No es reincidencia', icono: 'ti-repeat', color: '#6d28d9',
      contenido: [el('p', { style: 'margin:0', text: (nuevo.codigo || '#' + nuevo.id) + ' repite a ' + (ant.codigo || '#' + ant.id) + '?' }), el('label', { 'for': 'rc-nota' }, ['Nota', nota]), error],
      botones: [{ texto: 'Cancelar' }, {
        texto: 'Guardar', clase: 'p', fn: function () {
          return CI.rpc('ci_reincidencia_marcar', { p_hallazgo_id: String(nuevo.id), p_anterior_id: String(ant.id), p_decision: decision, p_nota: nota.value }).then(function () {
            CI.toast('Guardado.', { tipo: 'ok' }); listo(); return true;
          }, function (e) { error.textContent = e.message; error.style.display = 'block'; return false; });
        }
      }]
    });
  }
  function quitar(m, listo) {
    CI.modal({
      titulo: 'Quitar decisión', icono: 'ti-trash', color: '#b91c1c', contenido: ['La decisión se borra, pero queda anotada en la Bitácora.'],
      botones: [{ texto: 'Cancelar' }, { texto: 'Quitar', clase: 'r', fn: function () { return CI.rpc('ci_reincidencia_quitar', { p_id: m.id }).then(function () { listo(); }, function (e) { CI.toast(e.message, { tipo: 'err' }); }); } }]
    });
  }
  function manual(d, listo) {
    function opciones() { return d.hallazgos.slice().sort(function (a, b) { return fechaH(b).localeCompare(fechaH(a)); }).map(function (h) { return el('option', { value: String(h.id), text: (h.codigo ? h.codigo + ' · ' : '') + (h.titulo || '') + ' (' + CI.bonita(h.fecha) + ')' }); }); }
    var s1 = el('select', { 'class': 'ci-in', id: 'rc-n' }, opciones()), s2 = el('select', { 'class': 'ci-in', id: 'rc-a' }, opciones());
    if (s2.options.length > 1) s2.selectedIndex = 1;
    CI.modal({
      titulo: 'Marcar reincidencia manualmente', icono: 'ti-link', color: '#6d28d9',
      contenido: [el('label', { 'for': 'rc-n' }, ['Hallazgo nuevo', s1]), el('label', { 'for': 'rc-a' }, ['Repite al hallazgo anterior', s2])],
      botones: [{ texto: 'Cancelar' }, { texto: 'Continuar', clase: 'p', fn: function () { decidir(d.idx.hallazgos[s1.value], d.idx.hallazgos[s2.value], 'Reincidente', listo); } }]
    });
  }

  // Aviso al guardar un hallazgo nuevo
  CI.gancho({
    despues: function (info, resp) {
      if (info.tabla !== 'hallazgos' || info.metodo !== 'POST' || !resp.ok) return;
      resp.json().then(function (filas) {
        if (!Array.isArray(filas) || !filas.length) return;
        return Promise.all([CI.datos(true), CI.yo()]).then(function (r) {
          var d = r[0], u = r[1];
          if (!u || !(u.esAdmin || u.rol === 'auditor')) return;
          filas.map(CI.camel).forEach(function (h) {
            var c = candidatos(h, d.hallazgos)[0];
            if (!c) return;
            CI.toast('Posible reincidencia: «' + String(h.titulo || '').slice(0, 50) + '» se parece a ' + (c.h.codigo || '#' + c.h.id) + ' «' + String(c.h.titulo || '').slice(0, 50) + '» (' + nom(d, 'areas', h.areaId) + ').', {
              tipo: 'av', ms: 15000, accion: { texto: 'Revisar', fn: abrir }
            });
          });
        });
      }).catch(function () { /* sin aviso */ });
    }
  });

  CI.agregarMenu({ id: 'reincidencias', lb: 'Reincidencias', ic: 'ti-repeat', color: '#c4b5fd', visible: function (u) { return u.tiene('hallazgos'); }, abrir: abrir });
})();
