// prorrogas.js - Kielsa CI - Prórrogas controladas de planes de acción (B2)
// Menú "Prórrogas": solicitar nueva fecha con motivo, aprobar o rechazar,
// e historial completo. Las reglas las aplica la base de datos
// (09_prorrogas.sql). Necesita ci-comun.js. No modifica app.js.

(function () {
  'use strict';
  var CI = window.CI;
  if (!CI) return;
  var el = CI.el;
  var COLOR = { Pendiente: ['#92400e', '#fef3c7', 'ti-clock'], Aprobada: ['#0d7a4e', '#e4f6ee', 'ti-thumb-up'], Rechazada: ['#b91c1c', '#fee2e2', 'ti-thumb-down'], 'Cambio directo': ['#6d28d9', '#f5f3ff', 'ti-pencil'] };
  var pestana = 'aprobar';

  function etiqueta(e) { var c = COLOR[e] || ['#475569', '#f1f5f9', 'ti-point']; return el('span', { 'class': 'ci-et', style: 'color:' + c[0] + ';background:' + c[1] }, [el('i', { 'class': 'ti ' + c[2] }), e]); }

  function abrir() {
    var pg = CI.pagina({ id: 'prorrogas', titulo: 'Prórrogas de planes de acción', icono: 'ti-calendar-time', color: '#b45309' });
    cargar(pg);
  }
  function cargar(pg) {
    pg.cuerpo.innerHTML = '';
    pg.cuerpo.appendChild(el('div', { 'class': 'ci-vacio', text: 'Cargando…' }));
    Promise.all([CI.datos(true), CI.leerTabla('ci_prorrogas', { orden: 'id.desc' }), CI.yo(), CI.rpc('ci_usuario_actual').catch(function () { return null; })]).then(function (r) {
      var yo = Array.isArray(r[3]) ? r[3][0] : r[3];
      var yoId = yo && yo.id ? String(yo.id) : '';
      pintar(pg, r[0], r[1], r[2], yoId);
    }, function (e) {
      pg.cuerpo.innerHTML = '';
      pg.cuerpo.appendChild(el('div', { 'class': 'ci-error', text: e.message.indexOf('SQL') !== -1 ? 'Falta ejecutar 09_prorrogas.sql en Supabase. Mientras tanto, este módulo no funciona.' : 'No se pudo cargar: ' + e.message }));
    });
  }

  function pintar(pg, d, lista, u, yoId) {
    var b = pg.cuerpo; b.innerHTML = '';
    var hoy = CI.hoyIso();
    var planPorId = {}; d.planes.forEach(function (p) { planPorId[String(p.id)] = p; });
    var puedeResolver = u && (u.esAdmin || u.rol === 'auditor');
    var pendientes = lista.filter(function (r) { return r.estado === 'Pendiente'; });
    var porAprobar = pendientes.filter(function (r) { return puedeResolver && (u.esAdmin || String(r.solicitadoPor) !== yoId); });
    var mias = lista.filter(function (r) { return String(r.solicitadoPor) === yoId; });
    if (!puedeResolver && pestana === 'aprobar') pestana = 'mias';

    pg.acciones.innerHTML = '';
    pg.acciones.appendChild(el('button', { type: 'button', 'class': 'ci-b p', onclick: function () { solicitar(d, lista, function () { pestana = 'mias'; cargar(pg); }); } }, [el('i', { 'class': 'ti ti-plus' }), 'Solicitar prórroga']));
    pg.acciones.appendChild(el('button', { type: 'button', 'class': 'ci-b', onclick: function () { exportar(d, lista, planPorId); } }, [el('i', { 'class': 'ti ti-file-spreadsheet' }), 'Excel']));

    var aprob = lista.filter(function (r) { return r.estado === 'Aprobada' || r.estado === 'Cambio directo'; });
    var conteo = {}; aprob.forEach(function (r) { conteo[r.planId] = (conteo[r.planId] || 0) + 1; });
    var repetidos = Object.keys(conteo).filter(function (k) { return conteo[k] >= 2; }).length;
    function kpi(v, t, col) { return el('div', { 'class': 'ci-kpi' }, [el('b', { text: String(v), style: col ? 'color:' + col : '' }), el('span', { text: t })]); }
    b.appendChild(el('div', { 'class': 'ci-kpis' }, [
      kpi(pendientes.length, 'solicitudes pendientes', pendientes.length ? '#b45309' : null),
      kpi(aprob.length, 'prórrogas aprobadas o cambios directos'),
      kpi(lista.filter(function (r) { return r.estado === 'Rechazada'; }).length, 'rechazadas'),
      kpi(repetidos, 'planes reprogramados 2 veces o más', repetidos ? '#c0392b' : null)
    ]));

    var tabs = [['aprobar', 'Por aprobar (' + porAprobar.length + ')', puedeResolver], ['mias', 'Mis solicitudes (' + mias.length + ')', true], ['todas', 'Historial completo (' + lista.length + ')', true]];
    b.appendChild(el('div', { role: 'tablist', style: 'display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px' }, tabs.filter(function (t) { return t[2]; }).map(function (t) {
      return el('button', { type: 'button', role: 'tab', 'aria-selected': pestana === t[0] ? 'true' : 'false', 'class': 'ci-b' + (pestana === t[0] ? ' p' : ''), text: t[1], onclick: function () { pestana = t[0]; pintar(pg, d, lista, u, yoId); } });
    })));
    var filas = pestana === 'aprobar' ? porAprobar : pestana === 'mias' ? mias : lista;
    if (!filas.length) {
      b.appendChild(el('div', { 'class': 'ci-card' }, [el('div', { 'class': 'ci-vacio', text: pestana === 'aprobar' ? 'No hay solicitudes esperando su aprobación.' : 'No hay solicitudes todavía.' })]));
      return;
    }
    b.appendChild(el('div', { 'class': 'ci-card' }, [el('div', { 'class': 'ci-tabla-w' }, [el('table', { 'class': 'ci-tabla' }, [
      el('thead', {}, [el('tr', {}, ['Plan de acción', 'Fecha anterior', 'Nueva fecha', 'Motivo', 'Solicitó', 'Estado', 'Resolvió', ''].map(function (h) { return el('th', { text: h }); }))]),
      el('tbody', {}, filas.map(function (r) {
        var p = planPorId[String(r.planId)] || {}, h = d.idx.hallazgos[String(p.hallazgoId)] || {};
        var vecesPlan = conteo[r.planId] || 0;
        var acciones = el('td', { style: 'white-space:nowrap' });
        if (r.estado === 'Pendiente' && puedeResolver && (u.esAdmin || String(r.solicitadoPor) !== yoId)) {
          acciones.appendChild(el('button', { type: 'button', 'class': 'ci-b v', style: 'margin-right:6px', onclick: function () { resolver(r, true, function () { cargar(pg); }); } }, [el('i', { 'class': 'ti ti-check' }), 'Aprobar']));
          acciones.appendChild(el('button', { type: 'button', 'class': 'ci-b r', onclick: function () { resolver(r, false, function () { cargar(pg); }); } }, [el('i', { 'class': 'ti ti-x' }), 'Rechazar']));
        }
        return el('tr', {}, [
          el('td', {}, [el('div', { text: p.titulo || 'Plan #' + r.planId, style: 'font-weight:600' }), el('div', { 'class': 'ci-nota', text: [h.codigo, p.estado, vecesPlan ? 'Reprogramado ' + vecesPlan + (vecesPlan === 1 ? ' vez' : ' veces') : ''].filter(Boolean).join(' · ') })]),
          el('td', { text: CI.bonita(r.fechaAnterior), style: 'white-space:nowrap' }),
          el('td', { text: CI.bonita(r.fechaNueva), style: 'white-space:nowrap;font-weight:600' }),
          el('td', { text: r.motivo || '', style: 'min-width:220px' }),
          el('td', {}, [el('div', { text: r.solicitadoPorNombre || '' }), el('div', { 'class': 'ci-nota', text: CI.fechaHora(r.solicitadoEn) })]),
          el('td', {}, [etiqueta(r.estado)]),
          el('td', {}, r.resueltoEn ? [el('div', { text: r.resueltoPorNombre || '' }), el('div', { 'class': 'ci-nota', text: CI.fechaHora(r.resueltoEn) }), r.comentario ? el('div', { 'class': 'ci-nota', text: '«' + r.comentario + '»' }) : null] : ['—']),
          acciones
        ]);
      }))
    ])])]));
    b.appendChild(el('p', { 'class': 'ci-nota', text: 'La fecha límite de un plan solo cambia con una prórroga aprobada. Si el administrador la cambia al editar el plan, queda anotado como "Cambio directo". Las solicitudes no se pueden borrar.' }));
  }

  function solicitar(d, lista, listo) {
    var hoy = CI.hoyIso();
    var pend = {}; lista.forEach(function (r) { if (r.estado === 'Pendiente') pend[String(r.planId)] = 1; });
    var planes = d.planes.filter(function (p) { return !CI.planCompletado(p) && !pend[String(p.id)]; })
      .sort(function (a, b) { return String(CI.aIso(a.vencimiento) || '9').localeCompare(String(CI.aIso(b.vencimiento) || '9')); });
    if (!planes.length) { CI.toast('No hay planes abiertos sin una solicitud pendiente.', { tipo: 'av' }); return; }
    var filtro = el('input', { type: 'search', 'class': 'ci-in', id: 'pr-filtro', placeholder: 'Escriba para filtrar la lista…' });
    var sel = el('select', { 'class': 'ci-in', id: 'pr-plan', size: '6', style: 'width:100%' });
    function llenar() {
      var q = filtro.value.toLowerCase();
      sel.innerHTML = '';
      planes.forEach(function (p) {
        var h = d.idx.hallazgos[String(p.hallazgoId)] || {}, f = CI.aIso(p.vencimiento);
        var txt = (h.codigo ? h.codigo + ' · ' : '') + (p.titulo || 'Plan #' + p.id) + ' — vence ' + CI.bonita(p.vencimiento) + (f && f < hoy ? ' (VENCIDO)' : '');
        if (q && txt.toLowerCase().indexOf(q) === -1) return;
        sel.appendChild(el('option', { value: String(p.id), text: txt }));
      });
      if (sel.options.length) sel.selectedIndex = 0;
      info();
    }
    var actual = el('div', { 'class': 'ci-nota' });
    var fecha = el('input', { type: 'date', 'class': 'ci-in', id: 'pr-fecha' });
    var motivo = el('textarea', { 'class': 'ci-in', id: 'pr-motivo', placeholder: '¿Por qué se necesita más tiempo? ¿Qué falta por hacer?' });
    var error = el('div', { 'class': 'ci-error', style: 'display:none;margin:0' });
    function info() {
      var p = d.planes.filter(function (x) { return String(x.id) === sel.value; })[0];
      if (!p) { actual.textContent = ''; return; }
      var f = CI.aIso(p.vencimiento);
      actual.textContent = 'Fecha límite actual: ' + CI.bonita(p.vencimiento) + ' · Avance ' + (Number(p.avance) || 0) + '% · Estado: ' + (p.estado || '');
      var min = f && f >= hoy ? f : hoy;
      var dmin = new Date(min + 'T12:00:00Z'); dmin.setUTCDate(dmin.getUTCDate() + 1);
      fecha.min = dmin.toISOString().slice(0, 10);
    }
    filtro.addEventListener('input', llenar);
    sel.addEventListener('change', info);
    llenar();
    CI.modal({
      titulo: 'Solicitar prórroga', icono: 'ti-calendar-time', color: '#b45309', fijo: true,
      contenido: [
        el('label', { 'for': 'pr-filtro' }, ['Plan de acción', filtro, sel, actual]),
        el('label', { 'for': 'pr-fecha' }, ['Nueva fecha límite', fecha]),
        el('label', { 'for': 'pr-motivo' }, ['Motivo', motivo]),
        el('p', { 'class': 'ci-nota', style: 'margin:0', text: 'La solicitud la aprueba el auditor del plan o el administrador. La fecha cambia solo cuando se aprueba.' }),
        error
      ],
      botones: [{ texto: 'Cancelar' }, {
        texto: 'Enviar solicitud', clase: 'p', fn: function () {
          error.style.display = 'none';
          if (!sel.value) { error.textContent = 'Elija un plan.'; error.style.display = 'block'; return false; }
          if (!fecha.value) { error.textContent = 'Elija la nueva fecha.'; error.style.display = 'block'; return false; }
          return CI.rpc('ci_prorroga_solicitar', { p_plan_id: sel.value, p_fecha: fecha.value, p_motivo: motivo.value }).then(function () {
            CI.toast('Solicitud enviada. Queda pendiente de aprobación.', { tipo: 'ok' }); listo(); return true;
          }, function (e) { error.textContent = e.message; error.style.display = 'block'; return false; });
        }
      }]
    });
  }

  function resolver(r, aprobar, listo) {
    var com = el('textarea', { 'class': 'ci-in', id: 'pr-com', placeholder: aprobar ? 'Comentario (opcional)' : 'Motivo del rechazo (obligatorio)' });
    var error = el('div', { 'class': 'ci-error', style: 'display:none;margin:0' });
    CI.modal({
      titulo: aprobar ? 'Aprobar prórroga' : 'Rechazar prórroga', icono: aprobar ? 'ti-thumb-up' : 'ti-thumb-down', color: aprobar ? '#0d7a4e' : '#b91c1c',
      contenido: [
        el('p', { style: 'margin:0', text: 'Fecha límite: ' + CI.bonita(r.fechaAnterior) + ' → ' + CI.bonita(r.fechaNueva) }),
        el('p', { 'class': 'ci-nota', style: 'margin:0', text: 'Motivo: ' + r.motivo }),
        el('label', { 'for': 'pr-com' }, ['Comentario', com]), error
      ],
      botones: [{ texto: 'Cancelar' }, {
        texto: aprobar ? 'Aprobar' : 'Rechazar', clase: aprobar ? 'v' : 'r', fn: function () {
          return CI.rpc('ci_prorroga_resolver', { p_id: r.id, p_aprobar: aprobar, p_comentario: com.value }).then(function () {
            CI.toast(aprobar ? 'Prórroga aprobada. La fecha del plan ya cambió.' : 'Solicitud rechazada.', { tipo: aprobar ? 'ok' : '' }); listo(); return true;
          }, function (e) { error.textContent = e.message; error.style.display = 'block'; return false; });
        }
      }]
    });
  }

  function exportar(d, lista, planPorId) {
    var filas = [['Plan', 'Hallazgo', 'Fecha anterior', 'Nueva fecha', 'Motivo', 'Estado', 'Solicitó', 'Fecha solicitud', 'Resolvió', 'Fecha resolución', 'Comentario']];
    lista.forEach(function (r) {
      var p = planPorId[String(r.planId)] || {}, h = d.idx.hallazgos[String(p.hallazgoId)] || {};
      filas.push([p.titulo || r.planId, h.codigo || '', CI.bonita(r.fechaAnterior), CI.bonita(r.fechaNueva), r.motivo, r.estado, r.solicitadoPorNombre, CI.fechaHora(r.solicitadoEn), r.resueltoPorNombre || '', r.resueltoEn ? CI.fechaHora(r.resueltoEn) : '', r.comentario || '']);
    });
    CI.descargar('Prorrogas_' + CI.hoyIso() + '.csv', CI.csv(filas), 'text/csv;charset=utf-8');
  }

  // Si alguien intenta cambiar la fecha al editar el plan, la base de datos
  // lo rechaza; aquí se ofrece ir directo a Prórrogas.
  CI.gancho({
    despues: function (info, resp) {
      if (info.tabla !== 'planes' || resp.ok) return;
      resp.text().then(function (t) {
        if (t.indexOf('Prórrogas') !== -1) setTimeout(function () {
          CI.toast('Para cambiar la fecha límite se pide una prórroga.', { tipo: 'av', ms: 12000, accion: { texto: 'Ir a Prórrogas', fn: function () { document.querySelectorAll('.ci-modal-ov').forEach(function (m) { m.remove(); }); abrir(); } } });
        }, 300);
      });
    }
  });

  CI.agregarMenu({ id: 'prorrogas', lb: 'Prórrogas', ic: 'ti-calendar-time', color: '#fcd34d', visible: function (u) { return u.tiene('planes'); }, abrir: abrir });
})();
