// bitacora.js - Kielsa CI - Pantalla "Bitácora de cambios" (solo administrador)
// Muestra quién cambió qué y cuándo. La bitácora la escribe la base de datos
// (archivo 07_bitacora.sql) y nadie la puede editar ni borrar.
// No modifica app.js: agrega un botón "Bitácora" abajo a la derecha, visible
// solo para el administrador, que abre la pantalla encima de la app.

(function () {
  'use strict';

  var SUPA_URL = 'https://jvithjvoyvxeljlectli.supabase.co';
  var SUPA_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp2aXRoanZveXZ4ZWxqbGVjdGxpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1MjE3NTksImV4cCI6MjA5NDA5Nzc1OX0.Rd6_TWzl7NI5XghIx-sTVFfYo0ynheT6O8H4QTwx7EQ';
  var STORAGE_KEY = 'sb-jvithjvoyvxeljlectli-auth-token';
  var ZONA = 'America/Tegucigalpa';

  var TABLAS = {
    hallazgos: 'Hallazgos', planes: 'Plan de Acción', planes_trabajo: 'Plan de Trabajo',
    comentarios: 'Comentarios', historial_hallazgos: 'Historial de hallazgos',
    procesos: 'Procesos', proyectos: 'Proyectos', usuarios: 'Usuarios', paises: 'Países',
    auditores: 'Auditores', areas: 'Áreas', responsables: 'Responsables',
    informe_destinatarios: 'Destinatarios Informe', cierre_actividades: 'Catálogo de Cierre',
    cierre_ejecucion: 'Cierre Mensual', cierre_notas_ejecutivas: 'Notas ejecutivas (Cierre)',
    cierre_empresas: 'Empresas'
  };
  var OPS = {
    CREAR: { t: 'Creó', c: '#059669', bg: '#ecfdf5' },
    MODIFICAR: { t: 'Modificó', c: '#b45309', bg: '#fffbeb' },
    BORRAR: { t: 'Borró', c: '#dc2626', bg: '#fef2f2' }
  };
  // Campos que identifican un registro, en orden de preferencia.
  var CAMPOS_NOMBRE = ['codigo', 'titulo', 'nombre', 'usuario', 'descripcion', 'actividad', 'accion', 'texto', 'comentario'];

  var tokenRevisado = null, esAdmin = false, filas = [], ultimoId = null, cargando = false;

  // ------------------------------------------------------------------
  // Sesión y llamadas a Supabase
  // ------------------------------------------------------------------
  function token() {
    try {
      var s = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (s && s.currentSession) s = s.currentSession;
      return s && s.access_token ? s.access_token : null;
    } catch (e) { return null; }
  }

  function rpc(nombre, params) {
    var t = token();
    if (!t) return Promise.reject(new Error('No hay sesión iniciada.'));
    return fetch(SUPA_URL + '/rest/v1/rpc/' + nombre, {
      method: 'POST',
      headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
      body: JSON.stringify(params || {})
    }).then(function (r) {
      return r.text().then(function (txt) {
        var d = null;
        try { d = txt ? JSON.parse(txt) : null; } catch (e) { d = txt; }
        if (!r.ok) {
          var msg = (d && d.message) || ('Error ' + r.status);
          if (r.status === 401) msg = 'La sesión venció. Recarga la página (F5) y vuelve a intentar.';
          if (/ci_bitacora/.test(msg) && /not find|no existe|does not exist/i.test(msg))
            msg = 'Falta instalar la bitácora en Supabase (archivo 07_bitacora.sql).';
          throw new Error(msg);
        }
        return d;
      });
    });
  }

  function revisarAdmin() {
    var t = token();
    if (t === tokenRevisado) return;
    tokenRevisado = t;
    if (!t) { esAdmin = false; mostrarBoton(); return; }
    rpc('ci_mi_usuario').then(function (p) {
      if (Array.isArray(p)) p = p[0];
      esAdmin = !!(p && String(p.rol || '').toLowerCase() === 'admin');
      mostrarBoton();
    }, function () { esAdmin = false; mostrarBoton(); });
  }

  // ------------------------------------------------------------------
  // Utilidades
  // ------------------------------------------------------------------
  function el(tag, attrs, hijos) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'style') e.style.cssText = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    });
    (hijos || []).forEach(function (h) { if (h != null) e.appendChild(typeof h === 'string' ? document.createTextNode(h) : h); });
    return e;
  }

  function fecha(iso) {
    try {
      return new Date(iso).toLocaleString('es-HN', {
        timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
      });
    } catch (e) { return iso; }
  }

  function valor(v) {
    if (v === null || v === undefined || v === '') return '(vacío)';
    if (typeof v === 'object') v = JSON.stringify(v);
    v = String(v);
    // Evidencias y textos largos: se acortan en la tabla (completos en CSV).
    return v.length > 160 ? v.slice(0, 157) + '…' : v;
  }

  function campo(k) { return String(k).replace(/_/g, ' '); }

  function nombreRegistro(f) {
    var d = f.cambios || {};
    for (var i = 0; i < CAMPOS_NOMBRE.length; i++) {
      var v = d[CAMPOS_NOMBRE[i]];
      if (f.operacion === 'MODIFICAR' && v && typeof v === 'object' && 'despues' in v) v = v.despues;
      if (v != null && v !== '' && typeof v !== 'object') {
        v = String(v);
        return v.length > 60 ? v.slice(0, 57) + '…' : v;
      }
    }
    return '';
  }

  function detalleTexto(f) {
    var d = f.cambios || {};
    if (f.operacion === 'MODIFICAR') {
      return Object.keys(d).map(function (k) {
        return campo(k) + ': ' + valor(d[k].antes) + ' → ' + valor(d[k].despues);
      });
    }
    return Object.keys(d).filter(function (k) { return d[k] !== null && d[k] !== ''; })
      .map(function (k) { return campo(k) + ': ' + valor(d[k]); });
  }

  // ------------------------------------------------------------------
  // Estilos
  // ------------------------------------------------------------------
  function estilos() {
    if (document.getElementById('bitacora-styles')) return;
    var s = el('style', { id: 'bitacora-styles' });
    s.textContent =
      '#bit-btn{position:fixed;right:16px;bottom:16px;z-index:9000;display:flex;align-items:center;gap:6px;padding:9px 14px;border-radius:999px;border:none;background:#1e3a8a;color:#fff;font:600 12.5px Segoe UI,system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer}' +
      '#bit-btn:hover{background:#1e40af}#bit-btn i{font-size:16px}' +
      '#bit-ov{position:fixed;inset:0;z-index:9500;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;font-family:Segoe UI,system-ui,sans-serif}' +
      '#bit-win{background:#fff;width:min(1150px,96vw);height:min(760px,92vh);border-radius:14px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,.3)}' +
      '#bit-win .bh{display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #e2e8f0}' +
      '#bit-win .bh h2{font-size:17px;color:#0f172a;flex:1}#bit-win .bh small{display:block;font-weight:400;color:#64748b;font-size:11.5px;margin-top:2px}' +
      '#bit-win .bx{border:none;background:#f1f5f9;border-radius:8px;width:34px;height:34px;font-size:18px;cursor:pointer;color:#334155}' +
      '#bit-win .bf{display:flex;flex-wrap:wrap;gap:8px;padding:10px 18px;background:#f8fafc;border-bottom:1px solid #e2e8f0;align-items:flex-end}' +
      '#bit-win .bf label{display:flex;flex-direction:column;font-size:10.5px;color:#64748b;font-weight:600;gap:3px}' +
      '#bit-win .bf input,#bit-win .bf select{padding:6px 8px;border:1px solid #cbd5e1;border-radius:7px;font:12.5px Segoe UI,system-ui,sans-serif;color:#0f172a;background:#fff;min-width:120px}' +
      '#bit-win .bb{padding:7px 12px;border-radius:7px;border:1px solid #cbd5e1;background:#fff;color:#1e293b;font:600 12px Segoe UI,system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:5px}' +
      '#bit-win .bb.p{background:#1e3a8a;border-color:#1e3a8a;color:#fff}#bit-win .bb:disabled{opacity:.5;cursor:default}' +
      '#bit-win .bv{padding:8px 18px;font-size:12px;border-bottom:1px solid #e2e8f0;display:none}' +
      '#bit-win .bc{flex:1;overflow:auto}' +
      '#bit-win table{width:100%;border-collapse:collapse;font-size:12px}' +
      '#bit-win th{position:sticky;top:0;background:#f1f5f9;color:#475569;text-align:left;padding:8px 10px;font-size:11px;text-transform:uppercase;letter-spacing:.03em;z-index:1}' +
      '#bit-win td{padding:8px 10px;border-bottom:1px solid #f1f5f9;vertical-align:top;color:#1e293b}' +
      '#bit-win td.f{white-space:nowrap;color:#475569}#bit-win .op{display:inline-block;padding:2px 8px;border-radius:999px;font-weight:600;font-size:11px}' +
      '#bit-win .det div{margin:1px 0;word-break:break-word}#bit-win .det b{font-weight:600;color:#334155}' +
      '#bit-win .ft{padding:10px 18px;border-top:1px solid #e2e8f0;display:flex;gap:10px;align-items:center;font-size:12px;color:#64748b}' +
      '@media (max-width:700px){#bit-win{width:100vw;height:100vh;border-radius:0}#bit-btn{bottom:12px;right:12px;padding:8px 12px}' +
      '#bit-win .bf input,#bit-win .bf select{min-width:0;width:100%}#bit-win .bf label{flex:1 1 45%}' +
      '#bit-win table,#bit-win tbody,#bit-win tr,#bit-win td{display:block;width:100%}#bit-win thead{display:none}' +
      '#bit-win tr{border-bottom:1px solid #e2e8f0;padding:6px 0}#bit-win td{border:none;padding:3px 12px}}';
    document.head.appendChild(s);
  }

  // ------------------------------------------------------------------
  // Botón
  // ------------------------------------------------------------------
  function mostrarBoton() {
    var b = document.getElementById('bit-btn');
    if (esAdmin && !b) {
      estilos();
      document.body.appendChild(el('button', { id: 'bit-btn', title: 'Bitácora de cambios', onclick: abrir },
        [el('i', { 'class': 'ti ti-history' }), 'Bitácora']));
    } else if (!esAdmin && b) {
      b.remove();
      var ov = document.getElementById('bit-ov');
      if (ov) ov.remove();
    }
  }

  // ------------------------------------------------------------------
  // Pantalla
  // ------------------------------------------------------------------
  var ui = {};

  function abrir() {
    if (document.getElementById('bit-ov')) return;
    estilos();
    var hoy = new Date().toLocaleDateString('en-CA', { timeZone: ZONA });
    var hace30 = new Date(Date.now() - 30 * 864e5).toLocaleDateString('en-CA', { timeZone: ZONA });

    ui.desde = el('input', { type: 'date', value: hace30 });
    ui.hasta = el('input', { type: 'date', value: hoy });
    ui.tabla = el('select', null, [el('option', { value: '', text: 'Todas' })].concat(
      Object.keys(TABLAS).sort(function (a, b) { return TABLAS[a].localeCompare(TABLAS[b]); })
        .map(function (k) { return el('option', { value: k, text: TABLAS[k] }); })));
    ui.usuario = el('input', { type: 'text', placeholder: 'Nombre o usuario' });
    ui.buscar = el('input', { type: 'text', placeholder: 'Código, ID o texto' });
    [ui.usuario, ui.buscar].forEach(function (i) {
      i.addEventListener('keydown', function (e) { if (e.key === 'Enter') buscar(); });
    });
    ui.verif = el('div', { 'class': 'bv' });
    ui.cuerpo = el('tbody');
    ui.estado = el('span', { style: 'flex:1' });
    ui.mas = el('button', { 'class': 'bb', onclick: function () { cargar(true); } }, ['Cargar más']);

    var ov = el('div', { id: 'bit-ov', onclick: function (e) { if (e.target === ov) cerrar(); } }, [
      el('div', { id: 'bit-win' }, [
        el('div', { 'class': 'bh' }, [
          el('i', { 'class': 'ti ti-history', style: 'font-size:22px;color:#1e3a8a' }),
          el('h2', null, ['Bitácora de cambios',
            el('small', { text: 'Quién creó, modificó o borró cada registro. La anota la base de datos y nadie la puede editar ni borrar.' })]),
          el('button', { 'class': 'bx', title: 'Cerrar', onclick: cerrar }, ['×'])
        ]),
        el('div', { 'class': 'bf' }, [
          el('label', null, ['Desde', ui.desde]),
          el('label', null, ['Hasta', ui.hasta]),
          el('label', null, ['Módulo', ui.tabla]),
          el('label', null, ['Usuario', ui.usuario]),
          el('label', null, ['Buscar', ui.buscar]),
          el('button', { 'class': 'bb p', onclick: buscar }, [el('i', { 'class': 'ti ti-search' }), 'Buscar']),
          el('button', { 'class': 'bb', onclick: exportar }, [el('i', { 'class': 'ti ti-file-spreadsheet' }), 'Exportar CSV']),
          el('button', { 'class': 'bb', onclick: verificar }, [el('i', { 'class': 'ti ti-shield-check' }), 'Verificar integridad'])
        ]),
        ui.verif,
        el('div', { 'class': 'bc' }, [
          el('table', null, [
            el('thead', null, [el('tr', null, ['Fecha y hora', 'Usuario', 'Acción', 'Módulo', 'Registro', 'Detalle']
              .map(function (h) { return el('th', { text: h }); }))]),
            ui.cuerpo
          ])
        ]),
        el('div', { 'class': 'ft' }, [ui.estado, ui.mas])
      ])
    ]);
    document.body.appendChild(ov);
    document.addEventListener('keydown', escCerrar);
    buscar();
  }

  function escCerrar(e) { if (e.key === 'Escape') cerrar(); }
  function cerrar() {
    var ov = document.getElementById('bit-ov');
    if (ov) ov.remove();
    document.removeEventListener('keydown', escCerrar);
  }

  function params(antesDe, limite) {
    return {
      p_desde: ui.desde.value || null, p_hasta: ui.hasta.value || null,
      p_tabla: ui.tabla.value || null, p_usuario: ui.usuario.value.trim() || null,
      p_buscar: ui.buscar.value.trim() || null, p_antes_de: antesDe || null, p_limite: limite || 200
    };
  }

  function buscar() { cargar(false); }

  function cargar(mas) {
    if (cargando) return;
    cargando = true;
    if (!mas) { filas = []; ultimoId = null; ui.cuerpo.innerHTML = ''; }
    ui.estado.textContent = 'Cargando…';
    ui.mas.disabled = true;
    rpc('ci_bitacora_ver', params(mas ? ultimoId : null, 200)).then(function (d) {
      d = d || [];
      filas = filas.concat(d);
      if (d.length) ultimoId = d[d.length - 1].id;
      d.forEach(pintarFila);
      if (!filas.length) {
        ui.cuerpo.appendChild(el('tr', null, [el('td', { colspan: '6', style: 'text-align:center;padding:30px;color:#64748b',
          text: 'No hay cambios anotados con estos filtros.' })]));
      }
      ui.estado.textContent = filas.length + ' cambio(s) mostrados' + (d.length === 200 ? ' (hay más)' : '');
      ui.mas.style.display = d.length === 200 ? '' : 'none';
    }, function (e) {
      ui.estado.textContent = '';
      ui.cuerpo.appendChild(el('tr', null, [el('td', { colspan: '6', style: 'color:#dc2626;padding:20px', text: e.message })]));
    }).then(function () { cargando = false; ui.mas.disabled = false; });
  }

  function pintarFila(f) {
    var op = OPS[f.operacion] || { t: f.operacion, c: '#334155', bg: '#f1f5f9' };
    var lineas = detalleTexto(f);
    var det = el('div', { 'class': 'det' });
    var MAX = 4;
    function llenar(todo) {
      det.innerHTML = '';
      (todo ? lineas : lineas.slice(0, MAX)).forEach(function (l) {
        var i = l.indexOf(': ');
        det.appendChild(el('div', null, [el('b', { text: l.slice(0, i) + ': ' }), l.slice(i + 2)]));
      });
      if (!todo && lineas.length > MAX) {
        det.appendChild(el('a', { href: '#', style: 'color:#2563eb;font-size:11.5px', onclick: function (e) { e.preventDefault(); llenar(true); },
          text: 'Ver los ' + lineas.length + ' campos' }));
      }
    }
    llenar(false);
    var nombre = nombreRegistro(f);
    ui.cuerpo.appendChild(el('tr', null, [
      el('td', { 'class': 'f', text: fecha(f.fecha) }),
      el('td', null, [el('div', { style: 'font-weight:600', text: f.nombre || f.usuario || '' }),
        el('div', { style: 'color:#64748b;font-size:11px', text: (f.usuario || '') + (f.rol ? ' · ' + f.rol : '') })]),
      el('td', null, [el('span', { 'class': 'op', style: 'color:' + op.c + ';background:' + op.bg, text: op.t })]),
      el('td', { text: TABLAS[f.tabla] || f.tabla }),
      el('td', null, [el('div', { text: 'ID ' + (f.registro_id || '') }),
        nombre ? el('div', { style: 'color:#64748b;font-size:11px', text: nombre }) : null]),
      el('td', null, [det])
    ]));
  }

  function verificar() {
    ui.verif.style.display = 'block';
    ui.verif.style.background = '#f8fafc';
    ui.verif.style.color = '#334155';
    ui.verif.textContent = 'Verificando toda la bitácora…';
    rpc('ci_bitacora_verificar').then(function (r) {
      var ok = r && r.alterados === 0;
      ui.verif.style.background = ok ? '#ecfdf5' : '#fef2f2';
      ui.verif.style.color = ok ? '#065f46' : '#991b1b';
      ui.verif.textContent = '';
      ui.verif.appendChild(el('b', { text: ok
        ? '✔ Íntegra: ' + r.total + ' anotaciones revisadas, ninguna alterada ni borrada.'
        : '✖ ALERTA: ' + r.alterados + ' anotación(es) no coinciden. Primera con problema: N.º ' + r.primer_alterado + '.' }));
      ui.verif.appendChild(el('div', { style: 'font-size:11px;margin-top:3px;word-break:break-all',
        text: 'Huella actual (guárdala cada mes como respaldo): ' + (r.huella_actual || '') + ' · ' + fecha(r.verificado) }));
    }, function (e) {
      ui.verif.style.background = '#fef2f2'; ui.verif.style.color = '#991b1b';
      ui.verif.textContent = e.message;
    });
  }

  function exportar() {
    var btns = document.querySelectorAll('#bit-win .bb');
    btns.forEach(function (b) { b.disabled = true; });
    ui.estado.textContent = 'Preparando archivo…';
    var todas = [];
    function pagina(antes) {
      return rpc('ci_bitacora_ver', params(antes, 1000)).then(function (d) {
        d = d || [];
        todas = todas.concat(d);
        if (d.length === 1000 && todas.length < 50000) return pagina(d[d.length - 1].id);
      });
    }
    pagina(null).then(function () {
      function c(v) { v = v == null ? '' : String(v); return '"' + v.replace(/"/g, '""') + '"'; }
      var lineas = [['N.º', 'Fecha y hora', 'Usuario', 'Nombre', 'Rol', 'Acción', 'Módulo', 'ID registro', 'Detalle'].map(c).join(',')];
      todas.forEach(function (f) {
        var d = f.cambios || {};
        var det = f.operacion === 'MODIFICAR'
          ? Object.keys(d).map(function (k) { return campo(k) + ': ' + JSON.stringify(d[k].antes) + ' -> ' + JSON.stringify(d[k].despues); }).join(' | ')
          : JSON.stringify(d);
        lineas.push([f.id, fecha(f.fecha), f.usuario, f.nombre, f.rol, (OPS[f.operacion] || {}).t || f.operacion,
          TABLAS[f.tabla] || f.tabla, f.registro_id, det].map(c).join(','));
      });
      var blob = new Blob(['﻿' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      var a = el('a', { href: URL.createObjectURL(blob), download: 'bitacora-' + (ui.desde.value || 'inicio') + '-a-' + (ui.hasta.value || 'hoy') + '.csv' });
      document.body.appendChild(a); a.click(); a.remove();
      ui.estado.textContent = todas.length + ' cambio(s) exportados.';
    }, function (e) {
      ui.estado.textContent = 'No se pudo exportar: ' + e.message;
    }).then(function () { btns.forEach(function (b) { b.disabled = false; }); });
  }

  // ------------------------------------------------------------------
  // Arranque: revisa la sesión al abrir, al entrar/salir y cada 5 s.
  // ------------------------------------------------------------------
  function iniciar() {
    revisarAdmin();
    setInterval(revisarAdmin, 5000);
    window.addEventListener('storage', function (e) { if (e.key === STORAGE_KEY) revisarAdmin(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
