// indicadores.js - Kielsa CI - Tablero por área, expediente por área y
// presentación para junta (propuestas B1, B3 y B6).
// Necesita ci-comun.js. No modifica app.js; solo lee datos.
// Cada persona ve solo lo que su rol le permite (lo decide la base de datos).

(function () {
  'use strict';
  var CI = window.CI;
  if (!CI) return;
  var el = CI.el;
  var AZUL = '#1e4db7', ROJO = '#c0392b', AMBAR = '#b45309', VERDE = '#0d7a4e';
  var RIESGOS = ['Alto', 'Medio', 'Bajo'];
  var COLOR_R = { Alto: [ROJO, '#fdecea'], Medio: [AMBAR, '#fff4e0'], Bajo: [VERDE, '#e4f6ee'], 'Sin riesgo': ['#475569', '#f1f5f9'] };

  var filtro = { pais: '', auditor: '', desde: '', hasta: '' };

  function logo() { var i = document.querySelector('#root aside img'); return i && /^data:image/.test(i.src) ? i.src : null; }
  function etiqueta(r) { var c = COLOR_R[r] || COLOR_R['Sin riesgo']; return el('span', { 'class': 'ci-et', style: 'color:' + c[0] + ';background:' + c[1], text: r }); }
  function nombre(d, t, id) { var x = d.idx[t][String(id)]; return x ? (x.nombre || x.codigo || '') : ''; }
  function pct(a, b) { return b ? Math.round(a * 100 / b) : null; }

  // ------------------------------------------------------------------
  // Cálculo de indicadores
  // ------------------------------------------------------------------
  function calcular(d, extra) {
    var hoy = CI.hoyIso();
    var hs = d.hallazgos.filter(function (h) {
      if (filtro.pais && String(h.paisId) !== filtro.pais) return false;
      if (filtro.auditor && String(h.auditorId) !== filtro.auditor) return false;
      var f = CI.aIso(h.fecha);
      if (filtro.desde && (!f || f < filtro.desde)) return false;
      if (filtro.hasta && (!f || f > filtro.hasta)) return false;
      return true;
    });
    var hIds = {}; hs.forEach(function (h) { hIds[String(h.id)] = h; });
    var ps = d.planes.filter(function (p) { return hIds[String(p.hallazgoId)]; });
    var areas = {};
    function area(id) {
      var k = id == null || id === '' ? 'sin' : String(id);
      if (!areas[k]) areas[k] = {
        id: k, nombre: k === 'sin' ? 'Sin área asignada' : (nombre(d, 'areas', k) || 'Área #' + k),
        abiertos: { Alto: 0, Medio: 0, Bajo: 0, 'Sin riesgo': 0 }, totalH: 0, cerrados: 0, diasAbiertos: [],
        planes: 0, vencidos: 0, debian: 0, cumplidos: 0, prorrogas: 0, reincidentes: 0
      };
      return areas[k];
    }
    hs.forEach(function (h) {
      var a = area(h.areaId); a.totalH++;
      if (CI.hallazgoCerrado(h)) { a.cerrados++; return; }
      a.abiertos[CI.normaRiesgo(h.riesgo)]++;
      var f = CI.aIso(h.fecha); if (f) a.diasAbiertos.push(Math.max(0, CI.dias(f, hoy)));
    });
    ps.forEach(function (p) {
      var a = area(hIds[String(p.hallazgoId)].areaId); a.planes++;
      var f = CI.aIso(p.vencimiento), comp = CI.planCompletado(p);
      if (!comp && f && f < hoy) a.vencidos++;
      if (f && f <= hoy) { a.debian++; if (comp) a.cumplidos++; }
    });
    (extra.prorrogas || []).forEach(function (r) {
      var p = d.planes.filter(function (x) { return String(x.id) === String(r.planId); })[0];
      if (!p || !hIds[String(p.hallazgoId)]) return;
      if (r.estado === 'Aprobada' || r.estado === 'Cambio directo') area(hIds[String(p.hallazgoId)].areaId).prorrogas++;
    });
    (extra.reincidencias || []).forEach(function (r) {
      var h = hIds[String(r.hallazgoId)];
      if (h && r.decision === 'Reincidente') area(h.areaId).reincidentes++;
    });
    var lista = Object.keys(areas).map(function (k) {
      var a = areas[k];
      a.totalAbiertos = a.abiertos.Alto + a.abiertos.Medio + a.abiertos.Bajo + a.abiertos['Sin riesgo'];
      a.cumplimiento = pct(a.cumplidos, a.debian);
      a.diasProm = a.diasAbiertos.length ? Math.round(a.diasAbiertos.reduce(function (s, x) { return s + x; }, 0) / a.diasAbiertos.length) : null;
      // Puntaje para ordenar: más peso al riesgo alto y a lo vencido
      a.puntaje = a.abiertos.Alto * 5 + a.abiertos.Medio * 3 + a.abiertos.Bajo + a.vencidos * 4;
      return a;
    }).sort(function (x, y) { return y.puntaje - x.puntaje || y.totalAbiertos - x.totalAbiertos; });
    var tot = { abiertos: 0, alto: 0, vencidos: 0, debian: 0, cumplidos: 0, dias: [], prorrogas: 0, reincidentes: 0, hallazgos: hs.length, planes: ps.length };
    lista.forEach(function (a) {
      tot.abiertos += a.totalAbiertos; tot.alto += a.abiertos.Alto; tot.vencidos += a.vencidos;
      tot.debian += a.debian; tot.cumplidos += a.cumplidos; tot.dias = tot.dias.concat(a.diasAbiertos);
      tot.prorrogas += a.prorrogas; tot.reincidentes += a.reincidentes;
    });
    tot.cumplimiento = pct(tot.cumplidos, tot.debian);
    tot.diasProm = tot.dias.length ? Math.round(tot.dias.reduce(function (s, x) { return s + x; }, 0) / tot.dias.length) : null;
    return { areas: lista, tot: tot, hallazgos: hs, planes: ps };
  }

  function textoFiltro(d) {
    var p = [];
    if (filtro.pais) p.push('País: ' + nombre(d, 'paises', filtro.pais));
    if (filtro.auditor) p.push('Auditor: ' + nombre(d, 'auditores', filtro.auditor));
    if (filtro.desde || filtro.hasta) p.push('Hallazgos del ' + (filtro.desde ? CI.bonita(filtro.desde) : 'inicio') + ' al ' + (filtro.hasta ? CI.bonita(filtro.hasta) : 'hoy'));
    return p.length ? p.join(' · ') : 'Todos los países, auditores y fechas';
  }

  function extras() {
    return Promise.all([CI.leerOpcional('ci_prorrogas'), CI.leerOpcional('ci_reincidencias')]).then(function (r) {
      return { prorrogas: r[0] || [], reincidencias: r[1] || [], hayProrrogas: !!r[0], hayReinc: !!r[1] };
    });
  }

  // ------------------------------------------------------------------
  // B1: Tablero de indicadores por área
  // ------------------------------------------------------------------
  function abrirTablero() {
    var pg = CI.pagina({ id: 'indicadores', titulo: 'Indicadores por área', icono: 'ti-chart-dots-3', color: AZUL });
    pg.cuerpo.appendChild(el('div', { 'class': 'ci-vacio', text: 'Calculando indicadores…' }));
    Promise.all([CI.datos(true), extras()]).then(function (r) { pintarTablero(pg, r[0], r[1]); }, function (e) {
      pg.cuerpo.innerHTML = ''; pg.cuerpo.appendChild(el('div', { 'class': 'ci-error', text: 'No se pudieron leer los datos: ' + e.message }));
    });
  }

  function selector(id, etiquetaTxt, opciones, valor, cambio) {
    var s = el('select', { id: id, 'class': 'ci-in', onchange: function () { cambio(s.value); } },
      [el('option', { value: '', text: 'Todos' })].concat(opciones.map(function (o) { return el('option', { value: String(o.id), text: o.nombre }); })));
    s.value = valor;
    return el('label', { 'for': id }, [etiquetaTxt, s]);
  }

  function pintarTablero(pg, d, ex) {
    var c = calcular(d, ex);
    pg.acciones.innerHTML = '';
    pg.acciones.appendChild(el('button', { type: 'button', 'class': 'ci-b', onclick: function () { pdfTablero(d, c); } }, [el('i', { 'class': 'ti ti-file-type-pdf' }), 'PDF']));
    pg.acciones.appendChild(el('button', { type: 'button', 'class': 'ci-b', onclick: function () { pptTablero(d, c); } }, [el('i', { 'class': 'ti ti-presentation' }), 'PowerPoint para junta']));
    pg.acciones.appendChild(el('button', { type: 'button', 'class': 'ci-b', onclick: function () { csvTablero(c); } }, [el('i', { 'class': 'ti ti-file-spreadsheet' }), 'Excel']));
    var b = pg.cuerpo; b.innerHTML = '';
    var orden = function (a, b2) { return String(a.nombre).localeCompare(String(b2.nombre)); };
    var redibujar = function () { pintarTablero(pg, d, ex); };
    b.appendChild(el('div', { 'class': 'ci-filtros' }, [
      selector('ind-pais', 'País', d.paises.slice().sort(orden), filtro.pais, function (v) { filtro.pais = v; redibujar(); }),
      selector('ind-aud', 'Auditor', d.auditores.slice().sort(orden), filtro.auditor, function (v) { filtro.auditor = v; redibujar(); }),
      el('label', { 'for': 'ind-desde' }, ['Hallazgos desde', el('input', { id: 'ind-desde', type: 'date', 'class': 'ci-in', value: filtro.desde, onchange: function (e) { filtro.desde = e.target.value; redibujar(); } })]),
      el('label', { 'for': 'ind-hasta' }, ['hasta', el('input', { id: 'ind-hasta', type: 'date', 'class': 'ci-in', value: filtro.hasta, onchange: function (e) { filtro.hasta = e.target.value; redibujar(); } })]),
      (filtro.pais || filtro.auditor || filtro.desde || filtro.hasta) ? el('button', { type: 'button', 'class': 'ci-b', onclick: function () { filtro = { pais: '', auditor: '', desde: '', hasta: '' }; redibujar(); } }, [el('i', { 'class': 'ti ti-x' }), 'Quitar filtros']) : null
    ]));
    var t = c.tot;
    function kpi(v, txt, color) { return el('div', { 'class': 'ci-kpi' }, [el('b', { text: v == null ? '—' : String(v), style: color ? 'color:' + color : '' }), el('span', { text: txt })]); }
    b.appendChild(el('div', { 'class': 'ci-kpis' }, [
      kpi(t.abiertos, 'hallazgos abiertos'),
      kpi(t.alto, 'abiertos de riesgo alto', t.alto ? ROJO : null),
      kpi(t.vencidos, 'planes de acción vencidos', t.vencidos ? ROJO : null),
      kpi(t.cumplimiento == null ? null : t.cumplimiento + '%', 'planes cumplidos de los que ya vencían', t.cumplimiento != null && t.cumplimiento < 70 ? AMBAR : VERDE),
      kpi(t.diasProm, 'días abiertos en promedio'),
      ex.hayReinc ? kpi(t.reincidentes, 'hallazgos reincidentes') : null,
      ex.hayProrrogas ? kpi(t.prorrogas, 'prórrogas aprobadas') : null
    ]));
    if (!c.areas.length) { b.appendChild(el('div', { 'class': 'ci-card' }, [el('div', { 'class': 'ci-vacio', text: 'No hay hallazgos con estos filtros.' })])); return; }

    // Mapa de calor área × riesgo
    var max = Math.max.apply(null, c.areas.map(function (a) { return Math.max(a.abiertos.Alto, a.abiertos.Medio, a.abiertos.Bajo); }).concat([1]));
    function celda(n, r) {
      if (!n) return el('td', { 'class': 'n', text: '0', style: 'color:#94a3b8;text-align:center' });
      var col = COLOR_R[r][0], fuerza = Math.round(18 + 70 * n / max);
      return el('td', { 'class': 'n', text: String(n), style: 'text-align:center;font-weight:700;border-radius:6px;background:color-mix(in srgb,' + col + ' ' + fuerza + '%,#fff);color:' + (fuerza > 55 ? '#fff' : '#0f172a') });
    }
    var heat = el('table', { 'class': 'ci-tabla', style: 'border-collapse:separate;border-spacing:3px' }, [
      el('thead', {}, [el('tr', {}, [el('th', { text: 'Área' }), el('th', { text: 'Alto', style: 'text-align:center' }), el('th', { text: 'Medio', style: 'text-align:center' }), el('th', { text: 'Bajo', style: 'text-align:center' })])]),
      el('tbody', {}, c.areas.map(function (a) {
        return el('tr', { 'class': 'clic', title: 'Ver expediente de ' + a.nombre, onclick: function () { abrirExpediente(a.id); } }, [el('td', { text: a.nombre }), celda(a.abiertos.Alto, 'Alto'), celda(a.abiertos.Medio, 'Medio'), celda(a.abiertos.Bajo, 'Bajo')]);
      }))
    ]);
    // Barras de cumplimiento
    var conDatos = c.areas.filter(function (a) { return a.cumplimiento != null; }).sort(function (x, y) { return x.cumplimiento - y.cumplimiento; });
    var barras = el('div', { 'class': 'ci-in-card' }, conDatos.length ? conDatos.map(function (a) {
      var col = a.cumplimiento < 50 ? ROJO : a.cumplimiento < 80 ? AMBAR : VERDE;
      return el('div', { style: 'display:grid;grid-template-columns:minmax(0,10em) minmax(0,1fr) 4.5em;gap:10px;align-items:center;margin:7px 0;font-size:13.5px' }, [
        el('span', { text: a.nombre, style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap', title: a.nombre }),
        el('div', { style: 'background:#eef2f6;border-radius:4px;height:14px' }, [el('div', { style: 'height:14px;border-radius:4px;width:' + a.cumplimiento + '%;background:' + col })]),
        el('span', { text: a.cumplimiento + '%', style: 'text-align:right;font-weight:700;font-variant-numeric:tabular-nums;color:' + col })
      ]);
    }) : [el('div', { 'class': 'ci-vacio', text: 'Todavía no hay planes con fecha límite cumplida.' })]);
    b.appendChild(el('div', { 'class': 'ci-dos' }, [
      el('div', { 'class': 'ci-card' }, [el('h2', {}, [el('i', { 'class': 'ti ti-grid-dots', style: 'color:' + ROJO }), 'Hallazgos abiertos por área y riesgo', el('small', { text: 'Toque un área para ver su expediente' })]), el('div', { 'class': 'ci-tabla-w', style: 'padding:6px' }, [heat])]),
      el('div', { 'class': 'ci-card' }, [el('h2', {}, [el('i', { 'class': 'ti ti-target-arrow', style: 'color:' + VERDE }), 'Cumplimiento de planes por área', el('small', { text: 'Completados de los que ya vencían' })]), barras])
    ]));
    // Tabla completa
    var cols = ['Área', 'Abiertos', 'Alto', 'Medio', 'Bajo', 'Días abiertos (prom.)', 'Planes', 'Vencidos', 'Cumplimiento'];
    if (ex.hayProrrogas) cols.push('Prórrogas');
    if (ex.hayReinc) cols.push('Reincidentes');
    b.appendChild(el('div', { 'class': 'ci-card' }, [
      el('h2', {}, [el('i', { 'class': 'ti ti-table', style: 'color:' + AZUL }), 'Detalle por área', el('small', { text: 'Ordenado por nivel de atención' })]),
      el('div', { 'class': 'ci-tabla-w' }, [el('table', { 'class': 'ci-tabla' }, [
        el('thead', {}, [el('tr', {}, cols.map(function (h, i) { return el('th', { 'class': i ? 'n' : '', text: h }); }))]),
        el('tbody', {}, c.areas.map(function (a) {
          var celdas = [el('td', { text: a.nombre, style: 'font-weight:600' }), el('td', { 'class': 'n', text: a.totalAbiertos }), el('td', { 'class': 'n', text: a.abiertos.Alto, style: a.abiertos.Alto ? 'color:' + ROJO + ';font-weight:700' : '' }),
            el('td', { 'class': 'n', text: a.abiertos.Medio }), el('td', { 'class': 'n', text: a.abiertos.Bajo }), el('td', { 'class': 'n', text: a.diasProm == null ? '—' : a.diasProm }),
            el('td', { 'class': 'n', text: a.planes }), el('td', { 'class': 'n', text: a.vencidos, style: a.vencidos ? 'color:' + ROJO + ';font-weight:700' : '' }),
            el('td', { 'class': 'n', text: a.cumplimiento == null ? '—' : a.cumplimiento + '%' })];
          if (ex.hayProrrogas) celdas.push(el('td', { 'class': 'n', text: a.prorrogas }));
          if (ex.hayReinc) celdas.push(el('td', { 'class': 'n', text: a.reincidentes }));
          return el('tr', { 'class': 'clic', onclick: function () { abrirExpediente(a.id); } }, celdas);
        }))
      ])])
    ]));
    b.appendChild(el('p', { 'class': 'ci-nota', text: 'Filtros: ' + textoFiltro(d) + '. "Vencidos" = planes no completados con fecha límite pasada. "Cumplimiento" = de los planes cuya fecha límite ya llegó, cuántos están completados. Datos al ' + CI.fechaHora(new Date()) + '.' }));
  }

  function csvTablero(c) {
    var filas = [['Área', 'Hallazgos abiertos', 'Alto', 'Medio', 'Bajo', 'Días abiertos promedio', 'Planes', 'Planes vencidos', 'Cumplimiento %', 'Prórrogas', 'Reincidentes']];
    c.areas.forEach(function (a) { filas.push([a.nombre, a.totalAbiertos, a.abiertos.Alto, a.abiertos.Medio, a.abiertos.Bajo, a.diasProm, a.planes, a.vencidos, a.cumplimiento, a.prorrogas, a.reincidentes]); });
    CI.descargar('Indicadores_por_area_' + CI.hoyIso() + '.csv', CI.csv(filas), 'text/csv;charset=utf-8');
  }

  // Encabezado común de los PDF
  function pdfNuevo(titulo, sub) {
    var J = window.jspdf.jsPDF, doc = new J({ orientation: 'landscape', unit: 'mm', format: 'letter' });
    var W = doc.internal.pageSize.getWidth();
    doc.setFillColor(30, 77, 183); doc.rect(0, 0, W, 22, 'F');
    var lg = logo(); if (lg) { try { doc.addImage(lg, 'JPEG', 10, 4, 26, 14); } catch (e) { /* sin logo */ } }
    doc.setTextColor(255, 255, 255); doc.setFontSize(15); doc.text(titulo, lg ? 40 : 12, 11);
    doc.setFontSize(9.5); doc.text(sub, lg ? 40 : 12, 17);
    doc.setTextColor(15, 23, 42);
    return doc;
  }
  function pdfPie(doc, extra) {
    var n = doc.internal.getNumberOfPages(), W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    for (var i = 1; i <= n; i++) {
      doc.setPage(i); doc.setFontSize(8); doc.setTextColor(100, 116, 139);
      doc.text('Kielsa Farmacéutica · Control Interno · Generado ' + CI.fechaHora(new Date()) + (extra ? ' · ' + extra : ''), 12, H - 7);
      doc.text('Página ' + i + ' de ' + n, W - 12, H - 7, { align: 'right' });
    }
  }
  function pdfTablero(d, c) {
    CI.conLib('pdf', function () {
      var doc = pdfNuevo('Indicadores de control interno por área', textoFiltro(d));
      var t = c.tot;
      doc.setFontSize(11);
      doc.text('Hallazgos abiertos: ' + t.abiertos + '    Riesgo alto: ' + t.alto + '    Planes vencidos: ' + t.vencidos +
        '    Cumplimiento: ' + (t.cumplimiento == null ? '—' : t.cumplimiento + '%') + '    Días abiertos (prom.): ' + (t.diasProm == null ? '—' : t.diasProm), 12, 31);
      doc.autoTable({
        startY: 36, theme: 'grid', styles: { fontSize: 9 }, headStyles: { fillColor: [30, 77, 183] },
        head: [['Área', 'Abiertos', 'Alto', 'Medio', 'Bajo', 'Días abiertos', 'Planes', 'Vencidos', 'Cumplimiento', 'Prórrogas', 'Reincidentes']],
        body: c.areas.map(function (a) { return [a.nombre, a.totalAbiertos, a.abiertos.Alto, a.abiertos.Medio, a.abiertos.Bajo, a.diasProm == null ? '—' : a.diasProm, a.planes, a.vencidos, a.cumplimiento == null ? '—' : a.cumplimiento + '%', a.prorrogas, a.reincidentes]; }),
        didParseCell: function (h) {
          if (h.section === 'body' && (h.column.index === 2 || h.column.index === 7) && Number(h.cell.raw) > 0) { h.cell.styles.textColor = [192, 57, 43]; h.cell.styles.fontStyle = 'bold'; }
        }
      });
      pdfPie(doc);
      doc.save('Indicadores_por_area_' + CI.hoyIso() + '.pdf');
    });
  }

  // ------------------------------------------------------------------
  // B6: Presentación para junta (PowerPoint)
  // ------------------------------------------------------------------
  function pptTablero(d, c) {
    CI.conLib('ppt', function () {
      var pptx = new window.PptxGenJS();
      pptx.layout = 'LAYOUT_WIDE';
      var lg = logo(), t = c.tot, fecha = CI.bonita(CI.hoyIso());
      function base(titulo) {
        var s = pptx.addSlide();
        s.background = { color: 'FFFFFF' };
        s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.9, fill: { color: '1E4DB7' } });
        s.addText(titulo, { x: 0.5, y: 0.12, w: 10.5, h: 0.66, fontSize: 24, bold: true, color: 'FFFFFF', fontFace: 'Segoe UI' });
        if (lg) s.addImage({ data: lg, x: 11.6, y: 0.12, w: 1.3, h: 0.66 });
        s.addText('Kielsa Farmacéutica · Control Interno · ' + fecha, { x: 0.5, y: 7.05, w: 12.3, h: 0.3, fontSize: 10, color: '64748B' });
        return s;
      }
      // 1. Portada
      var s1 = pptx.addSlide();
      s1.background = { color: '1E4DB7' };
      if (lg) s1.addImage({ data: lg, x: 0.8, y: 0.8, w: 2.4, h: 1.2 });
      s1.addText('Informe de control interno', { x: 0.8, y: 2.6, w: 11.5, h: 1, fontSize: 40, bold: true, color: 'FFFFFF', fontFace: 'Segoe UI' });
      s1.addText('Indicadores por área · ' + fecha, { x: 0.8, y: 3.6, w: 11.5, h: 0.6, fontSize: 20, color: 'DCE6FF' });
      s1.addText(textoFiltro(d), { x: 0.8, y: 4.3, w: 11.5, h: 0.5, fontSize: 14, color: 'DCE6FF' });
      // 2. Cifras clave
      var s2 = base('Cifras clave');
      var cifras = [[t.abiertos, 'Hallazgos abiertos', '0F172A'], [t.alto, 'De riesgo alto', 'C0392B'], [t.vencidos, 'Planes vencidos', 'C0392B'],
        [t.cumplimiento == null ? '—' : t.cumplimiento + '%', 'Cumplimiento de planes', '0D7A4E'], [t.diasProm == null ? '—' : t.diasProm, 'Días abiertos (promedio)', '0F172A']];
      cifras.forEach(function (k, i) {
        var x = 0.5 + i * 2.5;
        s2.addShape(pptx.ShapeType.roundRect, { x: x, y: 1.6, w: 2.3, h: 2.2, fill: { color: 'F3F6FB' }, line: { color: 'E2E8F0' }, rectRadius: 0.1 });
        s2.addText(String(k[0]), { x: x, y: 1.8, w: 2.3, h: 1.1, fontSize: 40, bold: true, color: k[2], align: 'center' });
        s2.addText(k[1], { x: x + 0.1, y: 2.9, w: 2.1, h: 0.7, fontSize: 13, color: '475569', align: 'center' });
      });
      var peor = c.areas[0];
      if (peor) s2.addText('El área que requiere más atención es ' + peor.nombre + ': ' + peor.abiertos.Alto + (peor.abiertos.Alto === 1 ? ' hallazgo de riesgo alto abierto y ' : ' hallazgos de riesgo alto abiertos y ') + peor.vencidos + (peor.vencidos === 1 ? ' plan vencido.' : ' planes vencidos.'), { x: 0.5, y: 4.4, w: 12.3, h: 1, fontSize: 18, color: '0F172A' });
      // 3. Riesgo por área (barras apiladas)
      var top = c.areas.slice(0, 10);
      var s3 = base('Hallazgos abiertos por área y riesgo');
      s3.addChart(pptx.ChartType.bar, RIESGOS.map(function (r) { return { name: r, labels: top.map(function (a) { return a.nombre; }), values: top.map(function (a) { return a.abiertos[r]; }) }; }), {
        x: 0.5, y: 1.1, w: 12.3, h: 5.8, barDir: 'bar', barGrouping: 'stacked', chartColors: ['C0392B', 'B45309', '0D7A4E'],
        showLegend: true, legendPos: 'b', catAxisLabelFontSize: 12, valAxisLabelFontSize: 11, catAxisOrientation: 'maxMin'
      });
      // 4. Cumplimiento
      var cum = c.areas.filter(function (a) { return a.cumplimiento != null; }).sort(function (x, y) { return x.cumplimiento - y.cumplimiento; }).slice(0, 10);
      if (cum.length) {
        var s4 = base('Cumplimiento de planes de acción por área');
        s4.addChart(pptx.ChartType.bar, [{ name: 'Cumplimiento %', labels: cum.map(function (a) { return a.nombre; }), values: cum.map(function (a) { return a.cumplimiento; }) }], {
          x: 0.5, y: 1.1, w: 12.3, h: 5.8, barDir: 'bar', chartColors: ['1E4DB7'], valAxisMaxVal: 100, valAxisMinVal: 0,
          showValue: true, dataLabelFormatCode: '0"%"', catAxisLabelFontSize: 12, catAxisOrientation: 'maxMin'
        });
      }
      // 5. Tabla
      var s5 = base('Detalle por área');
      var filas = [['Área', 'Abiertos', 'Alto', 'Vencidos', 'Cumplimiento', 'Días abiertos'].map(function (h) { return { text: h, options: { bold: true, color: 'FFFFFF', fill: { color: '1E4DB7' } } }; })];
      c.areas.slice(0, 14).forEach(function (a) { filas.push([a.nombre, String(a.totalAbiertos), String(a.abiertos.Alto), String(a.vencidos), a.cumplimiento == null ? '—' : a.cumplimiento + '%', a.diasProm == null ? '—' : String(a.diasProm)]); });
      s5.addTable(filas, { x: 0.5, y: 1.1, w: 12.3, fontSize: 12, border: { type: 'solid', color: 'E2E8F0', pt: 1 }, colW: [4.3, 1.6, 1.4, 1.6, 1.8, 1.6] });
      // 6. Planes vencidos más antiguos
      var hoy = CI.hoyIso();
      var venc = c.planes.filter(function (p) { var f = CI.aIso(p.vencimiento); return f && f < hoy && !CI.planCompletado(p); })
        .sort(function (a, b) { return String(CI.aIso(a.vencimiento)).localeCompare(String(CI.aIso(b.vencimiento))); }).slice(0, 10);
      if (venc.length) {
        var s6 = base('Planes vencidos más antiguos');
        var f6 = [['Plan', 'Área', 'Responsable', 'Fecha límite', 'Días vencido'].map(function (h) { return { text: h, options: { bold: true, color: 'FFFFFF', fill: { color: 'C0392B' } } }; })];
        venc.forEach(function (p) {
          var h = d.idx.hallazgos[String(p.hallazgoId)] || {};
          f6.push([String(p.titulo || '').slice(0, 70), nombre(d, 'areas', h.areaId), nombre(d, 'responsables', p.responsableId || h.responsableId), CI.bonita(p.vencimiento), String(CI.dias(CI.aIso(p.vencimiento), hoy))]);
        });
        s6.addTable(f6, { x: 0.5, y: 1.1, w: 12.3, fontSize: 11, border: { type: 'solid', color: 'E2E8F0', pt: 1 }, colW: [5, 2.3, 2.4, 1.3, 1.3] });
      }
      pptx.writeFile({ fileName: 'Junta_Control_Interno_' + CI.hoyIso() + '.pptx' });
    });
  }

  // ------------------------------------------------------------------
  // B3: Expediente por área
  // ------------------------------------------------------------------
  var areaExp = '';
  function abrirExpediente(id) {
    if (id) areaExp = String(id);
    var pg = CI.pagina({ id: 'expediente', titulo: 'Expediente por área', icono: 'ti-folders', color: '#0d9488' });
    pg.cuerpo.appendChild(el('div', { 'class': 'ci-vacio', text: 'Cargando…' }));
    Promise.all([CI.datos(), extras(), CI.leerOpcional('planes_evidencias')]).then(function (r) { pintarExpediente(pg, r[0], r[1], r[2] || []); }, function (e) {
      pg.cuerpo.innerHTML = ''; pg.cuerpo.appendChild(el('div', { 'class': 'ci-error', text: 'No se pudieron leer los datos: ' + e.message }));
    });
  }
  function datosArea(d, ex, id) {
    var hs = d.hallazgos.filter(function (h) { return (id === 'sin' ? (h.areaId == null || h.areaId === '') : String(h.areaId) === id); })
      .sort(function (a, b) { return String(CI.aIso(b.fecha) || '').localeCompare(String(CI.aIso(a.fecha) || '')); });
    var hIds = {}; hs.forEach(function (h) { hIds[String(h.id)] = h; });
    var ps = d.planes.filter(function (p) { return hIds[String(p.hallazgoId)]; });
    var prorr = {}; ex.prorrogas.forEach(function (r) { if (r.estado === 'Aprobada' || r.estado === 'Cambio directo') prorr[String(r.planId)] = (prorr[String(r.planId)] || 0) + 1; });
    var reinc = {}; ex.reincidencias.forEach(function (r) { if (r.decision === 'Reincidente') reinc[String(r.hallazgoId)] = r; });
    var resp = d.responsables.filter(function (x) { return String(x.areaId) === id; });
    // Procesos auditados en esta área (los de sus hallazgos)
    var procIds = {}; hs.forEach(function (h) { if (h.procesoId) procIds[String(h.procesoId)] = 1; });
    var procs = Object.keys(procIds).map(function (k) { return d.idx.procesos[k]; }).filter(Boolean);
    return { hs: hs, ps: ps, prorr: prorr, reinc: reinc, resp: resp, procs: procs };
  }
  function pintarExpediente(pg, d, ex, evid) {
    var b = pg.cuerpo; b.innerHTML = '';
    var areas = d.areas.slice().sort(function (a, b2) { return String(a.nombre).localeCompare(String(b2.nombre)); });
    if (!areaExp && areas.length) areaExp = String(areas[0].id);
    var sel = el('select', { id: 'exp-area', 'class': 'ci-in', style: 'min-width:260px', onchange: function () { areaExp = sel.value; pintarExpediente(pg, d, ex, evid); } },
      areas.map(function (a) { return el('option', { value: String(a.id), text: a.nombre }); }).concat([el('option', { value: 'sin', text: 'Sin área asignada' })]));
    sel.value = areaExp;
    b.appendChild(el('div', { 'class': 'ci-filtros' }, [el('label', { 'for': 'exp-area' }, ['Área', sel])]));
    var x = datosArea(d, ex, areaExp), hoy = CI.hoyIso();
    var nomArea = areaExp === 'sin' ? 'Sin área asignada' : nombre(d, 'areas', areaExp);
    var evPorPlan = {}; evid.forEach(function (e) { evPorPlan[String(e.planId)] = (evPorPlan[String(e.planId)] || 0) + 1; });
    pg.acciones.innerHTML = '';
    pg.acciones.appendChild(el('button', { type: 'button', 'class': 'ci-b p', onclick: function () { pdfExpediente(d, x, nomArea, evPorPlan); } }, [el('i', { 'class': 'ti ti-file-type-pdf' }), 'Descargar expediente PDF']));

    var abiertos = x.hs.filter(function (h) { return !CI.hallazgoCerrado(h); });
    var venc = x.ps.filter(function (p) { var f = CI.aIso(p.vencimiento); return !CI.planCompletado(p) && f && f < hoy; });
    var ultima = x.procs.map(function (p) { return CI.aIso(p.ultimaAuditoria); }).filter(Boolean).sort().pop();
    var proxima = x.procs.map(function (p) { return CI.aIso(p.proximaAuditoria); }).filter(function (f) { return f && f >= hoy; }).sort()[0];
    function kpi(v, t, col) { return el('div', { 'class': 'ci-kpi' }, [el('b', { text: String(v), style: col ? 'color:' + col : '' }), el('span', { text: t })]); }
    b.appendChild(el('div', { 'class': 'ci-kpis' }, [
      kpi(x.hs.length, 'hallazgos en total'), kpi(abiertos.length, 'hallazgos abiertos', abiertos.length ? AMBAR : null),
      kpi(x.ps.length, 'planes de acción'), kpi(venc.length, 'planes vencidos', venc.length ? ROJO : null),
      kpi(ultima ? CI.bonita(ultima) : '—', 'última auditoría'), kpi(proxima ? CI.bonita(proxima) : '—', 'próxima auditoría programada')
    ]));
    if (x.resp.length) b.appendChild(el('p', { style: 'margin:0 0 14px' }, [el('b', { text: 'Responsables del área: ' }), x.resp.map(function (r) { return r.nombre + (r.cargo ? ' (' + r.cargo + ')' : ''); }).join(', ')]));
    // Hallazgos
    b.appendChild(el('div', { 'class': 'ci-card' }, [
      el('h2', {}, [el('i', { 'class': 'ti ti-alert-triangle', style: 'color:' + ROJO }), 'Hallazgos', el('small', { text: x.hs.length + ' en total' })]),
      x.hs.length ? el('div', { 'class': 'ci-tabla-w' }, [el('table', { 'class': 'ci-tabla' }, [
        el('thead', {}, [el('tr', {}, ['Código', 'Fecha', 'Riesgo', 'Título', 'Proceso', 'Auditor', 'Estado'].map(function (h) { return el('th', { text: h }); }))]),
        el('tbody', {}, x.hs.map(function (h) {
          return el('tr', { 'class': 'clic', title: 'Abrir en Hallazgos', onclick: function () { CI.irAModulo('Hallazgos', h.codigo || h.titulo); } }, [
            el('td', { text: h.codigo || '#' + h.id, style: 'white-space:nowrap;font-weight:600' }), el('td', { text: CI.bonita(h.fecha), style: 'white-space:nowrap' }),
            el('td', {}, [etiqueta(CI.normaRiesgo(h.riesgo))]),
            el('td', {}, [h.titulo || '', x.reinc[String(h.id)] ? el('span', { 'class': 'ci-et', style: 'margin-left:6px;background:#f5f3ff;color:#6d28d9', text: 'Reincidente' }) : null]),
            el('td', { text: nombre(d, 'procesos', h.procesoId) }), el('td', { text: nombre(d, 'auditores', h.auditorId) }), el('td', { text: h.estado || '' })
          ]);
        }))
      ])]) : el('div', { 'class': 'ci-vacio', text: 'Esta área no tiene hallazgos registrados.' })
    ]));
    // Planes
    b.appendChild(el('div', { 'class': 'ci-card' }, [
      el('h2', {}, [el('i', { 'class': 'ti ti-checklist', style: 'color:' + AMBAR }), 'Planes de acción', el('small', { text: x.ps.length + ' en total' })]),
      x.ps.length ? el('div', { 'class': 'ci-tabla-w' }, [el('table', { 'class': 'ci-tabla' }, [
        el('thead', {}, [el('tr', {}, ['Plan', 'Hallazgo', 'Responsable', 'Fecha límite', 'Avance', 'Estado', 'Prórrogas', 'Evidencias'].map(function (h, i) { return el('th', { 'class': i > 5 || i === 4 ? 'n' : '', text: h }); }))]),
        el('tbody', {}, x.ps.map(function (p) {
          var h = d.idx.hallazgos[String(p.hallazgoId)] || {}, f = CI.aIso(p.vencimiento), vencido = !CI.planCompletado(p) && f && f < hoy;
          return el('tr', { 'class': 'clic', title: 'Abrir en Plan de Acción', onclick: function () { CI.irAModulo('Plan de Acción', p.titulo); } }, [
            el('td', { text: p.titulo || '#' + p.id }), el('td', { text: h.codigo || '', style: 'white-space:nowrap' }),
            el('td', { text: nombre(d, 'responsables', p.responsableId || h.responsableId) }),
            el('td', { text: CI.bonita(p.vencimiento), style: 'white-space:nowrap;' + (vencido ? 'color:' + ROJO + ';font-weight:700' : '') }),
            el('td', { 'class': 'n', text: (Number(p.avance) || 0) + '%' }), el('td', { text: p.estado || '' }),
            el('td', { 'class': 'n', text: x.prorr[String(p.id)] || 0 }), el('td', { 'class': 'n', text: evPorPlan[String(p.id)] || 0 })
          ]);
        }))
      ])]) : el('div', { 'class': 'ci-vacio', text: 'No hay planes de acción para esta área.' })
    ]));
    if (x.procs.length) b.appendChild(el('div', { 'class': 'ci-card' }, [
      el('h2', {}, [el('i', { 'class': 'ti ti-git-branch', style: 'color:#8b5cf6' }), 'Procesos auditados en esta área']),
      el('div', { 'class': 'ci-tabla-w' }, [el('table', { 'class': 'ci-tabla' }, [
        el('thead', {}, [el('tr', {}, ['Proceso', 'Riesgo', 'Frecuencia', 'Última auditoría', 'Próxima auditoría'].map(function (h) { return el('th', { text: h }); }))]),
        el('tbody', {}, x.procs.map(function (p) {
          return el('tr', {}, [el('td', { text: p.nombre || '' }), el('td', {}, [etiqueta(CI.normaRiesgo(p.riesgo))]), el('td', { text: p.frecuencia || '—' }), el('td', { text: CI.bonita(p.ultimaAuditoria) }), el('td', { text: CI.bonita(p.proximaAuditoria) })]);
        }))
      ])])
    ]));
  }
  function pdfExpediente(d, x, nomArea, evPorPlan) {
    CI.conLib('pdf', function () {
      var doc = pdfNuevo('Expediente del área: ' + nomArea, 'Historial de hallazgos, planes de acción y auditorías');
      var hoy = CI.hoyIso();
      var abiertos = x.hs.filter(function (h) { return !CI.hallazgoCerrado(h); }).length;
      var venc = x.ps.filter(function (p) { var f = CI.aIso(p.vencimiento); return !CI.planCompletado(p) && f && f < hoy; }).length;
      doc.setFontSize(11);
      doc.text('Hallazgos: ' + x.hs.length + ' (abiertos: ' + abiertos + ')    Planes: ' + x.ps.length + ' (vencidos: ' + venc + ')' +
        (x.resp.length ? '    Responsables: ' + x.resp.map(function (r) { return r.nombre; }).join(', ') : ''), 12, 30, { maxWidth: 255 });
      doc.autoTable({
        startY: 38, theme: 'grid', styles: { fontSize: 8.5 }, headStyles: { fillColor: [192, 57, 43] },
        head: [['Código', 'Fecha', 'Riesgo', 'Título', 'Proceso', 'Auditor', 'Estado', 'Reincidente']],
        body: x.hs.map(function (h) { return [h.codigo || '', CI.bonita(h.fecha), CI.normaRiesgo(h.riesgo), h.titulo || '', nombre(d, 'procesos', h.procesoId), nombre(d, 'auditores', h.auditorId), h.estado || '', x.reinc[String(h.id)] ? 'Sí' : '']; })
      });
      doc.autoTable({
        startY: doc.lastAutoTable.finalY + 8, theme: 'grid', styles: { fontSize: 8.5 }, headStyles: { fillColor: [180, 83, 9] },
        head: [['Plan de acción', 'Hallazgo', 'Responsable', 'Fecha límite', 'Avance', 'Estado', 'Prórrogas', 'Evidencias']],
        body: x.ps.map(function (p) { var h = d.idx.hallazgos[String(p.hallazgoId)] || {}; return [p.titulo || '', h.codigo || '', nombre(d, 'responsables', p.responsableId || h.responsableId), CI.bonita(p.vencimiento), (Number(p.avance) || 0) + '%', p.estado || '', x.prorr[String(p.id)] || 0, evPorPlan[String(p.id)] || 0]; })
      });
      if (x.procs.length) doc.autoTable({
        startY: doc.lastAutoTable.finalY + 8, theme: 'grid', styles: { fontSize: 8.5 }, headStyles: { fillColor: [109, 40, 217] },
        head: [['Proceso', 'Riesgo', 'Frecuencia', 'Última auditoría', 'Próxima auditoría']],
        body: x.procs.map(function (p) { return [p.nombre || '', CI.normaRiesgo(p.riesgo), p.frecuencia || '', CI.bonita(p.ultimaAuditoria), CI.bonita(p.proximaAuditoria)]; })
      });
      pdfPie(doc);
      doc.save('Expediente_' + nomArea.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_') + '_' + CI.hoyIso() + '.pdf');
    });
  }

  window.CI.indicadores = { pdfNuevo: pdfNuevo, pdfPie: pdfPie, abrirExpediente: abrirExpediente };
  var conAcceso = function (u) { return u.tiene('dashboard') || u.tiene('reportes') || u.tiene('hallazgos'); };
  CI.agregarMenu({ id: 'indicadores', lb: 'Indicadores por área', ic: 'ti-chart-dots-3', color: '#93c5fd', visible: conAcceso, abrir: abrirTablero });
  CI.agregarMenu({ id: 'expediente', lb: 'Expediente por área', ic: 'ti-folders', color: '#5eead4', visible: conAcceso, abrir: function () { abrirExpediente(); } });
})();
