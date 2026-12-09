// matriz-riesgos.js - Kielsa CI - Matriz de riesgos y plan anual (B8)
// Menú "Matriz de riesgos": calificar cada proceso por probabilidad e
// impacto (1 a 5), ver el mapa de calor, y obtener el borrador del plan
// anual de auditoría según el nivel de riesgo.
// Necesita ci-comun.js, indicadores.js y 12_matriz_riesgos.sql.

(function () {
  'use strict';
  var CI = window.CI;
  if (!CI) return;
  var el = CI.el;
  // Nivel según puntaje (probabilidad × impacto) y cada cuántos meses auditar
  var NIVELES = [
    { n: 'Crítico', min: 15, meses: 3, c: '#991b1b', bg: '#fee2e2' },
    { n: 'Alto', min: 10, meses: 6, c: '#c0392b', bg: '#fdecea' },
    { n: 'Medio', min: 5, meses: 12, c: '#b45309', bg: '#fff4e0' },
    { n: 'Bajo', min: 1, meses: 24, c: '#0d7a4e', bg: '#e4f6ee' }
  ];
  var MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  var PROB = ['', 'Rara vez', 'Poco probable', 'Posible', 'Probable', 'Casi seguro'];
  var IMP = ['', 'Insignificante', 'Menor', 'Moderado', 'Mayor', 'Grave'];
  function nivel(p) { for (var i = 0; i < NIVELES.length; i++) if (p >= NIVELES[i].min) return NIVELES[i]; return null; }
  function etiqueta(nv) { return nv ? el('span', { 'class': 'ci-et', style: 'color:' + nv.c + ';background:' + nv.bg, text: nv.n }) : el('span', { 'class': 'ci-nota', text: 'Sin calificar' }); }
  var anio = new Date().getFullYear() + (new Date().getMonth() >= 9 ? 1 : 0);

  function abrir() {
    var pg = CI.pagina({ id: 'matriz', titulo: 'Matriz de riesgos y plan anual', icono: 'ti-grid-4x4', color: '#c0392b' });
    cargar(pg);
  }
  function cargar(pg) {
    pg.cuerpo.innerHTML = '';
    pg.cuerpo.appendChild(el('div', { 'class': 'ci-vacio', text: 'Cargando…' }));
    Promise.all([CI.datos(true), CI.leerTabla('ci_matriz_riesgos', { orden: 'proceso_id' }), CI.yo()]).then(function (r) {
      var m = {}; r[1].forEach(function (x) { m[String(x.procesoId)] = x; });
      pintar(pg, r[0], m, r[2]);
    }, function (e) {
      pg.cuerpo.innerHTML = '';
      pg.cuerpo.appendChild(el('div', { 'class': 'ci-error', text: e.message.indexOf('SQL') !== -1 ? 'Falta ejecutar 12_matriz_riesgos.sql en Supabase.' : 'No se pudo cargar: ' + e.message }));
    });
  }
  function procesosActivos(d) { return d.procesos.filter(function (p) { return p.activo !== false && String(p.estado || '').toLowerCase() !== 'inactivo'; }).sort(function (a, b) { return String(a.nombre).localeCompare(String(b.nombre)); }); }

  // Plan anual: meses en que toca auditar cada proceso en el año elegido
  function planAnual(d, m) {
    var filas = [];
    var procs = procesosActivos(d).map(function (p) {
      var x = m[String(p.id)], pts = x ? x.probabilidad * x.impacto : 0;
      return { p: p, pts: pts, nv: nivel(pts) };
    }).filter(function (o) { return o.nv; }).sort(function (a, b) { return b.pts - a.pts; });
    var carga = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    procs.forEach(function (o) {
      var meses = [], f = o.nv.meses;
      var ult = CI.aIso(o.p.ultimaAuditoria);
      var inicio; // índice de mes absoluto (año*12 + mes)
      if (ult) {
        var u = ult.split('-'); inicio = Number(u[0]) * 12 + Number(u[1]) - 1 + f;
        if (inicio < anio * 12) inicio = anio * 12 + menorCarga(carga, 0, Math.min(f, 12) - 1); // atrasado: lo antes posible con menos carga
      } else {
        inicio = anio * 12 + menorCarga(carga, 0, Math.min(f, 12) - 1);
      }
      for (var k = inicio; k < (anio + 1) * 12; k += f) if (k >= anio * 12) { meses.push(k - anio * 12); carga[k - anio * 12]++; }
      filas.push({ p: o.p, nv: o.nv, pts: o.pts, meses: meses, sinAuditar: !ult, atrasado: ult ? (Number(ult.slice(0, 4)) * 12 + Number(ult.slice(5, 7)) - 1 + f) < anio * 12 : false });
    });
    return { filas: filas, carga: carga };
  }
  function menorCarga(c, a, b) { var mejor = a; for (var i = a; i <= Math.min(b, 11); i++) if (c[i] < c[mejor]) mejor = i; return mejor; }

  function pintar(pg, d, m, u) {
    var b = pg.cuerpo; b.innerHTML = '';
    var esAdmin = u && u.esAdmin;
    var procs = procesosActivos(d);
    var calif = procs.filter(function (p) { return m[String(p.id)]; });
    var plan = planAnual(d, m);
    pg.acciones.innerHTML = '';
    pg.acciones.appendChild(el('button', { type: 'button', 'class': 'ci-b', onclick: function () { exportarCsv(d, m, plan); } }, [el('i', { 'class': 'ti ti-file-spreadsheet' }), 'Excel']));
    pg.acciones.appendChild(el('button', { type: 'button', 'class': 'ci-b p', onclick: function () { exportarPdf(d, m, plan); } }, [el('i', { 'class': 'ti ti-file-type-pdf' }), 'PDF del plan anual']));

    function kpi(v, t, col) { return el('div', { 'class': 'ci-kpi' }, [el('b', { text: String(v), style: col ? 'color:' + col : '' }), el('span', { text: t })]); }
    var cuenta = {}; NIVELES.forEach(function (n) { cuenta[n.n] = 0; });
    calif.forEach(function (p) { var x = m[String(p.id)]; cuenta[nivel(x.probabilidad * x.impacto).n]++; });
    b.appendChild(el('div', { 'class': 'ci-kpis' }, [
      kpi(calif.length + ' de ' + procs.length, 'procesos calificados'),
      kpi(cuenta['Crítico'], 'críticos (cada 3 meses)', cuenta['Crítico'] ? '#991b1b' : null),
      kpi(cuenta.Alto, 'altos (cada 6 meses)', cuenta.Alto ? '#c0392b' : null),
      kpi(cuenta.Medio, 'medios (cada año)'), kpi(cuenta.Bajo, 'bajos (cada 2 años)'),
      kpi(plan.filas.reduce(function (s, f) { return s + f.meses.length; }, 0), 'auditorías sugeridas en ' + anio)
    ]));

    // Mapa de calor 5×5
    var celdas = {}; calif.forEach(function (p) { var x = m[String(p.id)]; var k = x.probabilidad + '-' + x.impacto; (celdas[k] = celdas[k] || []).push(p.nombre); });
    var mapa = el('table', { 'class': 'ci-tabla', style: 'border-collapse:separate;border-spacing:3px;table-layout:fixed' }, [
      el('thead', {}, [el('tr', {}, [el('th', { text: 'Probabilidad ↓ / Impacto →', style: 'white-space:normal;width:9em' })].concat([1, 2, 3, 4, 5].map(function (i) { return el('th', { text: i + ' ' + IMP[i], style: 'white-space:normal;text-align:center;font-size:12.5px' }); })))]),
      el('tbody', {}, [5, 4, 3, 2, 1].map(function (pr) {
        return el('tr', {}, [el('th', { text: pr + ' ' + PROB[pr], style: 'white-space:normal;font-size:12.5px' })].concat([1, 2, 3, 4, 5].map(function (im) {
          var nv = nivel(pr * im), lista = celdas[pr + '-' + im] || [];
          return el('td', { title: lista.join('\n'), style: 'text-align:center;border-radius:6px;height:46px;background:' + nv.bg + ';color:' + nv.c + ';font-weight:700;font-size:16px' }, [lista.length ? String(lista.length) : '']);
        })));
      }))
    ]);
    b.appendChild(el('div', { 'class': 'ci-dos' }, [
      el('div', { 'class': 'ci-card' }, [el('h2', {}, [el('i', { 'class': 'ti ti-grid-4x4', style: 'color:#c0392b' }), 'Mapa de calor', el('small', { text: 'Número de procesos en cada casilla' })]), el('div', { 'class': 'ci-tabla-w', style: 'padding:6px' }, [mapa])]),
      el('div', { 'class': 'ci-card' }, [el('h2', {}, [el('i', { 'class': 'ti ti-info-circle', style: 'color:#1e4db7' }), 'Cómo se calcula']), el('div', { 'class': 'ci-in-card' }, [
        el('p', { text: 'Puntaje = probabilidad × impacto (de 1 a 25). El nivel define cada cuánto se audita el proceso:' }),
        el('div', {}, NIVELES.map(function (n) { return el('div', { style: 'margin:6px 0;display:flex;gap:8px;align-items:center' }, [etiqueta(n), el('span', { text: 'puntaje ' + n.min + (n.n === 'Crítico' ? ' o más' : ' a ' + (NIVELES[NIVELES.indexOf(n) - 1].min - 1)) + ' · cada ' + (n.meses < 12 ? n.meses + ' meses' : n.meses === 12 ? 'año' : '2 años') })]); })),
        el('p', { 'class': 'ci-nota', text: 'El plan anual parte de la "Última auditoría ejecutada" de cada proceso. Si no tiene, o ya está atrasado, se ubica en el mes con menos carga. Es un borrador: no crea actividades en el Plan de Trabajo.' })
      ])])
    ]));

    // Calificación por proceso
    b.appendChild(el('div', { 'class': 'ci-card' }, [
      el('h2', {}, [el('i', { 'class': 'ti ti-list-check', style: 'color:#6d28d9' }), 'Calificación de procesos', el('small', { text: esAdmin ? 'Cambie los valores y pulse Guardar' : 'Solo el administrador puede calificar' })]),
      procs.length ? el('div', { 'class': 'ci-tabla-w' }, [el('table', { 'class': 'ci-tabla' }, [
        el('thead', {}, [el('tr', {}, ['Proceso', 'Riesgo actual', 'Probabilidad', 'Impacto', 'Puntaje', 'Nivel', 'Última auditoría', 'Comentario', ''].map(function (h) { return el('th', { text: h }); }))]),
        el('tbody', {}, procs.map(function (p) { return filaProceso(pg, d, m, p, esAdmin); }))
      ])]) : el('div', { 'class': 'ci-vacio', text: 'No hay procesos activos.' })
    ]));

    // Plan anual
    var selA = el('select', { 'class': 'ci-in', id: 'mr-anio', onchange: function () { anio = Number(selA.value); pintar(pg, d, m, u); } },
      [0, 1, 2].map(function (k) { var y = new Date().getFullYear() + k; return el('option', { value: String(y), text: String(y) }); }));
    selA.value = String(anio);
    var maxC = Math.max.apply(null, plan.carga.concat([1]));
    b.appendChild(el('div', { 'class': 'ci-card' }, [
      el('h2', {}, [el('i', { 'class': 'ti ti-calendar-stats', style: 'color:#0d9488' }), 'Borrador del plan anual', el('label', { 'for': 'mr-anio', style: 'margin-left:auto;display:flex;gap:6px;align-items:center;font-size:13px;font-weight:600' }, ['Año', selA])]),
      plan.filas.length ? el('div', { 'class': 'ci-tabla-w' }, [el('table', { 'class': 'ci-tabla' }, [
        el('thead', {}, [el('tr', {}, [el('th', { text: 'Proceso' }), el('th', { text: 'Nivel' })].concat(MES.map(function (x) { return el('th', { text: x, style: 'text-align:center' }); })))]),
        el('tbody', {}, plan.filas.map(function (f) {
          return el('tr', {}, [el('td', {}, [f.p.nombre || '', f.atrasado ? el('span', { 'class': 'ci-et', style: 'margin-left:6px;background:#fee2e2;color:#991b1b', text: 'Atrasado' }) : f.sinAuditar ? el('span', { 'class': 'ci-et', style: 'margin-left:6px;background:#f1f5f9;color:#475569', text: 'Sin auditoría previa' }) : null]), el('td', {}, [etiqueta(f.nv)])].concat(MES.map(function (_, i) {
            return el('td', { style: 'text-align:center;' + (f.meses.indexOf(i) !== -1 ? 'color:' + f.nv.c + ';font-size:18px' : '') }, [f.meses.indexOf(i) !== -1 ? '●' : '']);
          })));
        }).concat([el('tr', {}, [el('td', { text: 'Auditorías por mes', style: 'font-weight:700' }), el('td', {})].concat(plan.carga.map(function (n) {
          return el('td', { style: 'text-align:center;font-weight:700;background:color-mix(in srgb,#1e4db7 ' + Math.round(8 + 40 * n / maxC) + '%,#fff)', text: String(n) });
        })))]))
      ])]) : el('div', { 'class': 'ci-vacio', text: 'Califique al menos un proceso para ver el plan anual.' })
    ]));
  }

  function filaProceso(pg, d, m, p, esAdmin) {
    var x = m[String(p.id)] || {};
    function sel(id, val, nombres) {
      return el('select', { 'class': 'ci-in', id: id, disabled: !esAdmin, 'aria-label': id.indexOf('pr') === 3 ? 'Probabilidad' : 'Impacto' },
        [el('option', { value: '', text: '—' })].concat([1, 2, 3, 4, 5].map(function (i) { return el('option', { value: String(i), text: i + ' ' + nombres[i] }); })));
    }
    var sp = sel('mr-pr-' + p.id, x.probabilidad, PROB), si = sel('mr-im-' + p.id, x.impacto, IMP);
    sp.value = x.probabilidad ? String(x.probabilidad) : ''; si.value = x.impacto ? String(x.impacto) : '';
    var com = el('input', { 'class': 'ci-in', id: 'mr-co-' + p.id, value: x.comentario || '', disabled: !esAdmin, placeholder: esAdmin ? 'Opcional' : '', 'aria-label': 'Comentario', style: 'width:100%;min-width:120px' });
    var pts = el('td', { 'class': 'n' }), nv = el('td', {});
    function recalcular() { var v = Number(sp.value) * Number(si.value); pts.textContent = v ? String(v) : '—'; nv.innerHTML = ''; nv.appendChild(etiqueta(v ? nivel(v) : null)); }
    sp.addEventListener('change', recalcular); si.addEventListener('change', recalcular); recalcular();
    var guardar = esAdmin ? el('button', {
      type: 'button', 'class': 'ci-b p', onclick: function (e) {
        if (!sp.value || !si.value) { CI.toast('Elija probabilidad e impacto.', { tipo: 'av' }); return; }
        var btn = e.currentTarget; btn.disabled = true;
        CI.pedir('/rest/v1/ci_matriz_riesgos?on_conflict=proceso_id', { metodo: 'POST', cuerpo: { proceso_id: String(p.id), probabilidad: Number(sp.value), impacto: Number(si.value), comentario: com.value || null }, cabeceras: { Prefer: 'resolution=merge-duplicates,return=minimal' } })
          .then(function () { CI.toast('Guardado: ' + p.nombre, { tipo: 'ok', ms: 2500 }); cargar(pg); }, function (er) { btn.disabled = false; CI.toast(er.message, { tipo: 'err' }); });
      }
    }, ['Guardar']) : null;
    return el('tr', {}, [
      el('td', {}, [el('div', { text: p.nombre || '', style: 'font-weight:600' }), x.actualizadoEn ? el('div', { 'class': 'ci-nota', text: 'Calificó ' + (x.actualizadoPor || '') + ', ' + CI.fechaHora(x.actualizadoEn) }) : null]),
      el('td', { text: p.riesgo || '—' }), el('td', {}, [sp]), el('td', {}, [si]), pts, nv,
      el('td', { text: CI.bonita(p.ultimaAuditoria), style: 'white-space:nowrap' }), el('td', {}, [com]), el('td', {}, [guardar])
    ]);
  }

  function exportarCsv(d, m, plan) {
    var filas = [['Proceso', 'Probabilidad', 'Impacto', 'Puntaje', 'Nivel', 'Frecuencia (meses)', 'Última auditoría'].concat(MES.map(function (x) { return x + ' ' + anio; }))];
    procesosActivos(d).forEach(function (p) {
      var x = m[String(p.id)], pts = x ? x.probabilidad * x.impacto : 0, nv = pts ? nivel(pts) : null;
      var f = plan.filas.filter(function (r) { return r.p === p; })[0];
      filas.push([p.nombre, x ? x.probabilidad : '', x ? x.impacto : '', pts || '', nv ? nv.n : 'Sin calificar', nv ? nv.meses : '', CI.bonita(p.ultimaAuditoria)].concat(MES.map(function (_, i) { return f && f.meses.indexOf(i) !== -1 ? 'X' : ''; })));
    });
    CI.descargar('Matriz_riesgos_plan_' + anio + '.csv', CI.csv(filas), 'text/csv;charset=utf-8');
  }
  function exportarPdf(d, m, plan) {
    CI.conLib('pdf', function () {
      var I = CI.indicadores, doc = I.pdfNuevo('Plan anual de auditoría basado en riesgos · ' + anio, 'Borrador generado desde la matriz de riesgos por proceso');
      doc.autoTable({
        startY: 30, theme: 'grid', styles: { fontSize: 8, halign: 'center' }, headStyles: { fillColor: [30, 77, 183] }, columnStyles: { 0: { halign: 'left', cellWidth: 60 }, 1: { cellWidth: 18 } },
        head: [['Proceso', 'Nivel'].concat(MES)],
        body: plan.filas.map(function (f) { return [f.p.nombre || '', f.nv.n].concat(MES.map(function (_, i) { return f.meses.indexOf(i) !== -1 ? 'X' : ''; })); })
          .concat([['Auditorías por mes', ''].concat(plan.carga.map(String))])
      });
      doc.autoTable({
        startY: doc.lastAutoTable.finalY + 8, theme: 'grid', styles: { fontSize: 8.5 }, headStyles: { fillColor: [192, 57, 43] },
        head: [['Proceso', 'Probabilidad', 'Impacto', 'Puntaje', 'Nivel', 'Última auditoría', 'Comentario']],
        body: procesosActivos(d).filter(function (p) { return m[String(p.id)]; }).map(function (p) {
          var x = m[String(p.id)], pts = x.probabilidad * x.impacto;
          return [p.nombre || '', x.probabilidad + ' ' + PROB[x.probabilidad], x.impacto + ' ' + IMP[x.impacto], pts, nivel(pts).n, CI.bonita(p.ultimaAuditoria), x.comentario || ''];
        })
      });
      I.pdfPie(doc);
      doc.save('Plan_anual_riesgos_' + anio + '.pdf');
    });
  }

  CI.agregarMenu({ id: 'matriz', lb: 'Matriz de riesgos', ic: 'ti-grid-4x4', color: '#fca5a5', visible: function (u) { return u.esAdmin || u.rol === 'auditor'; }, abrir: abrir });
})();
