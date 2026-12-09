// informes-congelados.js - Kielsa CI - Informes mensuales congelados (B5)
// Menú "Informes congelados" (solo administrador): la lista de fotos
// mensuales que guarda la base de datos el día 1 de cada mes, su huella,
// verificación de integridad y el PDF de cada mes (siempre con las mismas
// cifras). Necesita ci-comun.js, indicadores.js y 11_informes_congelados.sql.

(function () {
  'use strict';
  var CI = window.CI;
  if (!CI) return;
  var el = CI.el;
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function nombreMes(p) { var x = String(p).split('-'); return MESES[Number(x[1]) - 1] + ' ' + x[0]; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function abrir() {
    var pg = CI.pagina({ id: 'congelados', titulo: 'Informes mensuales congelados', icono: 'ti-snowflake', color: '#0ea5e9' });
    cargar(pg);
  }
  function cargar(pg) {
    pg.cuerpo.innerHTML = '';
    pg.cuerpo.appendChild(el('div', { 'class': 'ci-vacio', text: 'Cargando…' }));
    CI.rpc('ci_informes_lista').then(function (lista) { pintar(pg, lista || []); }, function (e) {
      pg.cuerpo.innerHTML = '';
      pg.cuerpo.appendChild(el('div', { 'class': 'ci-error', text: e.message.indexOf('SQL') !== -1 ? 'Falta ejecutar 11_informes_congelados.sql en Supabase.' : e.message }));
    });
  }
  function pintar(pg, lista) {
    var b = pg.cuerpo; b.innerHTML = '';
    pg.acciones.innerHTML = '';
    pg.acciones.appendChild(el('button', { type: 'button', 'class': 'ci-b', onclick: function () { verificar(); } }, [el('i', { 'class': 'ti ti-shield-check' }), 'Verificar integridad']));
    pg.acciones.appendChild(el('button', { type: 'button', 'class': 'ci-b', onclick: function () { congelarManual(function () { cargar(pg); }); } }, [el('i', { 'class': 'ti ti-snowflake' }), 'Congelar un mes']));
    b.appendChild(el('p', { style: 'margin:0 0 14px;max-width:80ch', text: 'El día 1 de cada mes, a las 6:00 a. m., la base de datos guarda una foto del mes anterior: hallazgos y planes tal como estaban ese día y el plan de trabajo del mes. Esa foto no se puede cambiar ni borrar; el PDF de cada mes siempre muestra las mismas cifras.' }));
    if (!lista.length) { b.appendChild(el('div', { 'class': 'ci-card' }, [el('div', { 'class': 'ci-vacio', text: 'Todavía no hay informes congelados. El primero se genera el día 1 del próximo mes, o pulse "Congelar un mes".' })])); return; }
    b.appendChild(el('div', { 'class': 'ci-card' }, [el('div', { 'class': 'ci-tabla-w' }, [el('table', { 'class': 'ci-tabla' }, [
      el('thead', {}, [el('tr', {}, ['Mes', 'Congelado', 'Por', 'Hallazgos', 'Planes', 'Actividades del mes', 'Huella', ''].map(function (h, i) { return el('th', { 'class': i >= 3 && i <= 5 ? 'n' : '', text: h }); }))]),
      el('tbody', {}, lista.map(function (r) {
        return el('tr', {}, [
          el('td', { text: cap(nombreMes(r.periodo)), style: 'font-weight:600;white-space:nowrap' }),
          el('td', { text: CI.fechaHora(r.generado_en), style: 'white-space:nowrap' }), el('td', { text: r.generado_por }),
          el('td', { 'class': 'n', text: r.hallazgos }), el('td', { 'class': 'n', text: r.planes }), el('td', { 'class': 'n', text: r.actividades }),
          el('td', {}, [el('code', { text: r.huella.slice(0, 8) + '…' + r.huella.slice(-6), title: r.huella, style: 'font-size:12.5px;color:#475569' })]),
          el('td', { style: 'white-space:nowrap' }, [el('button', { type: 'button', 'class': 'ci-b p', onclick: function (e) { descargar(r.periodo, e.currentTarget); } }, [el('i', { 'class': 'ti ti-file-type-pdf' }), 'PDF'])])
        ]);
      }))
    ])])]));
  }

  function verificar() {
    CI.rpc('ci_informes_verificar').then(function (v) {
      CI.modal({
        titulo: v.ok ? 'Informes íntegros' : 'ALERTA: informes alterados', icono: v.ok ? 'ti-shield-check' : 'ti-alert-octagon', color: v.ok ? '#0d7a4e' : '#c0392b',
        contenido: [
          v.ok ? 'Se revisaron ' + v.total + ' informes. Ninguno fue modificado.' : 'Estos informes no coinciden con su huella: ' + (v.alterados || []).join(', ') + '. Avise de inmediato.',
          el('p', { 'class': 'ci-nota', style: 'margin:0;overflow-wrap:anywhere', text: 'Huella actual de la cadena: ' + (v.huella_actual || '') })
        ]
      });
    }, function (e) { CI.toast(e.message, { tipo: 'err' }); });
  }
  function congelarManual(listo) {
    var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1);
    var inp = el('input', { type: 'month', 'class': 'ci-in', id: 'cg-mes', value: d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) });
    var error = el('div', { 'class': 'ci-error', style: 'display:none;margin:0' });
    CI.modal({
      titulo: 'Congelar un mes', icono: 'ti-snowflake', color: '#0ea5e9',
      contenido: [el('label', { 'for': 'cg-mes' }, ['Mes ya terminado', inp]), el('p', { 'class': 'ci-nota', style: 'margin:0', text: 'Se guarda el estado actual de hallazgos y planes. Una vez congelado no se puede repetir ni borrar.' }), error],
      botones: [{ texto: 'Cancelar' }, {
        texto: 'Congelar', clase: 'p', fn: function () {
          return CI.rpc('ci_informe_congelar', { p_periodo: inp.value }).then(function (m) { CI.toast(String(m).split('. Huella')[0], { tipo: 'ok', ms: 7000 }); listo(); return true; },
            function (e) { error.textContent = e.message; error.style.display = 'block'; return false; });
        }
      }]
    });
  }

  function descargar(periodo, btn) {
    if (btn) btn.disabled = true;
    CI.rpc('ci_informe_ver', { p_periodo: periodo }).then(function (inf) {
      return CI.conLib('pdf', function () { pdf(inf); });
    }, function (e) { CI.toast(e.message, { tipo: 'err' }); }).then(function () { if (btn) btn.disabled = false; });
  }

  function pdf(inf) {
    var D = inf.datos, I = CI.indicadores;
    var idx = {}; ['areas', 'paises', 'auditores', 'responsables', 'procesos'].forEach(function (t) { idx[t] = {}; (D[t] || []).forEach(function (x) { idx[t][String(x.id)] = x.nombre; }); });
    var hs = (D.hallazgos || []).map(CI.camel), ps = (D.planes || []).map(CI.camel), pt = (D.plan_trabajo || []).map(CI.camel);
    var p = inf.periodo.split('-'), fin = new Date(Date.UTC(Number(p[0]), Number(p[1]), 0)).toISOString().slice(0, 10);
    var hIdx = {}; hs.forEach(function (h) { hIdx[String(h.id)] = h; });
    var abiertos = hs.filter(function (h) { return !CI.hallazgoCerrado(h); });
    var porR = { Alto: 0, Medio: 0, Bajo: 0, 'Sin riesgo': 0 }; abiertos.forEach(function (h) { porR[CI.normaRiesgo(h.riesgo)]++; });
    var vencidos = ps.filter(function (x) { var f = CI.aIso(x.vencimiento); return !CI.planCompletado(x) && f && f <= fin; });
    var debian = ps.filter(function (x) { var f = CI.aIso(x.vencimiento); return f && f <= fin; });
    var cumplen = debian.filter(CI.planCompletado).length;
    var ptC = pt.filter(function (x) { return x.estado === 'Cumplido'; }).length;

    var doc = I.pdfNuevo('Informe ejecutivo congelado · ' + cap(nombreMes(inf.periodo)), 'Foto tomada el ' + CI.fechaHora(inf.generado_en) + ' (' + inf.generado_por + '). Las cifras no cambian aunque se editen datos después.');
    if (!inf.integro) { doc.setTextColor(192, 57, 43); doc.setFontSize(12); doc.text('ALERTA: este informe no coincide con su huella. Puede haber sido alterado.', 12, 30); doc.setTextColor(15, 23, 42); }
    doc.autoTable({
      startY: 34, theme: 'grid', styles: { fontSize: 10 }, headStyles: { fillColor: [30, 77, 183] },
      head: [['Indicador', 'Valor']],
      body: [
        ['Hallazgos registrados', hs.length], ['Hallazgos abiertos', abiertos.length],
        ['Abiertos de riesgo alto / medio / bajo', porR.Alto + ' / ' + porR.Medio + ' / ' + porR.Bajo],
        ['Planes de acción', ps.length], ['Planes vencidos al cierre del mes', vencidos.length],
        ['Cumplimiento de planes (completados de los que vencían)', debian.length ? Math.round(cumplen * 100 / debian.length) + '%' : '—'],
        ['Plan de trabajo del mes: actividades cumplidas', pt.length ? ptC + ' de ' + pt.length + ' (' + Math.round(ptC * 100 / pt.length) + '%)' : 'Sin actividades']
      ], columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } }, tableWidth: 160
    });
    // Por área
    var ar = {};
    abiertos.forEach(function (h) { var k = idx.areas[String(h.areaId)] || 'Sin área'; ar[k] = ar[k] || { a: 0, m: 0, b: 0, v: 0 }; var r = CI.normaRiesgo(h.riesgo); if (r === 'Alto') ar[k].a++; else if (r === 'Medio') ar[k].m++; else ar[k].b++; });
    vencidos.forEach(function (x) { var h = hIdx[String(x.hallazgoId)] || {}; var k = idx.areas[String(h.areaId)] || 'Sin área'; ar[k] = ar[k] || { a: 0, m: 0, b: 0, v: 0 }; ar[k].v++; });
    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 8, theme: 'grid', styles: { fontSize: 9 }, headStyles: { fillColor: [192, 57, 43] },
      head: [['Área', 'Abiertos alto', 'Abiertos medio', 'Abiertos bajo', 'Planes vencidos']],
      body: Object.keys(ar).sort(function (a, b) { return (ar[b].a * 5 + ar[b].v * 4) - (ar[a].a * 5 + ar[a].v * 4); }).map(function (k) { return [k, ar[k].a, ar[k].m, ar[k].b, ar[k].v]; })
    });
    // Planes vencidos
    if (vencidos.length) doc.autoTable({
      startY: doc.lastAutoTable.finalY + 8, theme: 'grid', styles: { fontSize: 8.5 }, headStyles: { fillColor: [180, 83, 9] },
      head: [['Plan vencido', 'Hallazgo', 'Área', 'Responsable', 'Fecha límite', 'Avance', 'Estado']],
      body: vencidos.map(function (x) { var h = hIdx[String(x.hallazgoId)] || {}; return [x.titulo || '', h.codigo || '', idx.areas[String(h.areaId)] || '', idx.responsables[String(x.responsableId || h.responsableId)] || '', CI.bonita(x.vencimiento), (Number(x.avance) || 0) + '%', x.estado || '']; })
    });
    // Hallazgos abiertos
    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 8, theme: 'grid', styles: { fontSize: 8.5 }, headStyles: { fillColor: [30, 77, 183] },
      head: [['Código', 'Fecha', 'Riesgo', 'Hallazgo abierto', 'Área', 'País', 'Auditor', 'Estado']],
      body: abiertos.map(function (h) { return [h.codigo || '', CI.bonita(h.fecha), CI.normaRiesgo(h.riesgo), h.titulo || '', idx.areas[String(h.areaId)] || '', idx.paises[String(h.paisId)] || '', idx.auditores[String(h.auditorId)] || '', h.estado || '']; })
    });
    // Plan de trabajo por auditor
    if (pt.length) {
      var au = {};
      pt.forEach(function (x) { var k = idx.auditores[String(x.auditorId)] || 'Sin auditor'; au[k] = au[k] || { t: 0, c: 0, v: 0 }; au[k].t++; if (x.estado === 'Cumplido') au[k].c++; if (x.estado === 'Vencido') au[k].v++; });
      doc.autoTable({
        startY: doc.lastAutoTable.finalY + 8, theme: 'grid', styles: { fontSize: 9 }, headStyles: { fillColor: [109, 40, 217] },
        head: [['Auditor', 'Actividades del mes', 'Cumplidas', 'Vencidas', 'Cumplimiento']],
        body: Object.keys(au).sort().map(function (k) { return [k, au[k].t, au[k].c, au[k].v, Math.round(au[k].c * 100 / au[k].t) + '%']; })
      });
    }
    I.pdfPie(doc, 'Huella ' + inf.huella.slice(0, 16) + '…');
    doc.save('Informe_congelado_' + inf.periodo + '.pdf');
  }

  CI.agregarMenu({ id: 'congelados', lb: 'Informes congelados', ic: 'ti-snowflake', color: '#7dd3fc', visible: function (u) { return u.esAdmin; }, abrir: abrir });
})();
