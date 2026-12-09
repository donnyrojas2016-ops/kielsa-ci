// ci-comun.js - Kielsa CI - Piezas comunes para los módulos nuevos
// (accesible.js, indicadores.js, buscador.js, prorrogas.js, reincidentes.js,
// informes-congelados.js, matriz-riesgos.js).
// No modifica app.js. Debe ir en index.html ANTES de los demás.
//   * Lee datos de Supabase con la sesión de quien está conectado (la base de
//     datos sigue decidiendo qué puede ver cada rol).
//   * Agrega opciones al menú azul de la izquierda.
//   * Abre las pantallas nuevas sobre la app, con botón "Volver".
//   * Avisos (toasts) con el diseño de la app.

(function () {
  'use strict';
  if (window.CI) return;

  var SUPA_URL = 'https://jvithjvoyvxeljlectli.supabase.co';
  var SUPA_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp2aXRoanZveXZ4ZWxqbGVjdGxpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1MjE3NTksImV4cCI6MjA5NDA5Nzc1OX0.Rd6_TWzl7NI5XghIx-sTVFfYo0ynheT6O8H4QTwx7EQ';
  var STORAGE_KEY = 'sb-jvithjvoyvxeljlectli-auth-token';
  var ZONA = 'America/Tegucigalpa';
  var MODULOS_DEF = ['dashboard', 'procesos', 'hallazgos', 'planes', 'plan_trabajo', 'informes', 'reportes'];

  // ---------------------------------------------------------------
  // Peticiones: se guarda el fetch original antes de que app.js cargue.
  // Otros módulos pueden "escuchar" lo que la app guarda o borra.
  // ---------------------------------------------------------------
  var fetchOriginal = window.fetch.bind(window);
  var ganchos = [];
  function infoPeticion(input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var metodo = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    var m = url.indexOf(SUPA_URL + '/rest/v1/') === 0 ? url.slice((SUPA_URL + '/rest/v1/').length).match(/^([a-z_]+)/) : null;
    return { url: url, metodo: metodo, tabla: m ? m[1] : null, init: init || {} };
  }
  window.fetch = function (input, init) {
    var info = infoPeticion(input, init);
    if (!info.tabla || !ganchos.length) return fetchOriginal(input, init);
    var antes = ganchos.filter(function (g) { return g.antes; });
    var p = Promise.resolve();
    antes.forEach(function (g) { p = p.then(function () { return g.antes(info); }).catch(function () {}); });
    return p.then(function () { return fetchOriginal(input, init); }).then(function (resp) {
      ganchos.forEach(function (g) {
        if (!g.despues) return;
        try { g.despues(info, resp.clone()); } catch (e) { /* nunca romper la app */ }
      });
      return resp;
    });
  };

  function token() {
    try {
      var s = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (s && s.currentSession) s = s.currentSession;
      return s && s.access_token ? s.access_token : null;
    } catch (e) { return null; }
  }
  function cabeceras(extra) {
    var h = { apikey: SUPA_KEY, Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' };
    Object.keys(extra || {}).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }
  function pedir(ruta, o) {
    if (!token()) return Promise.reject(new Error('No hay sesión iniciada.'));
    o = o || {};
    var h = cabeceras(o.cabeceras);
    if (o.rango) h.Range = o.rango;
    return fetchOriginal(SUPA_URL + ruta, {
      method: o.metodo || 'GET', headers: h,
      body: o.cuerpo !== undefined ? JSON.stringify(o.cuerpo) : undefined
    }).then(function (r) {
      return r.text().then(function (txt) {
        var d = null;
        try { d = txt ? JSON.parse(txt) : null; } catch (e) { d = txt; }
        if (!r.ok) {
          var msg = (d && (d.message || d.hint)) || ('Error ' + r.status);
          if (r.status === 401) msg = 'La sesión venció. Recargue la página (F5).';
          if (d && d.code === '42P01') msg = 'Falta ejecutar el archivo SQL de este módulo en Supabase.';
          if (d && d.code === 'PGRST202') msg = 'Falta ejecutar el archivo SQL de este módulo en Supabase.';
          var err = new Error(msg); err.codigo = d && d.code; err.status = r.status;
          throw err;
        }
        return d;
      });
    });
  }
  function rpc(nombre, params) {
    return pedir('/rest/v1/rpc/' + nombre, { metodo: 'POST', cuerpo: params || {} });
  }
  // Lee toda la tabla de 1000 en 1000 y convierte nombres a camelCase
  // (igual que hace la app: auditor_id -> auditorId).
  function camel(o) {
    var r = {};
    Object.keys(o || {}).forEach(function (k) { r[k.replace(/_([a-z])/g, function (_, c) { return c.toUpperCase(); })] = o[k]; });
    return r;
  }
  function leerTabla(tabla, opc) {
    opc = opc || {};
    var todas = [];
    var orden = opc.orden || 'id';
    function pagina(desde) {
      return pedir('/rest/v1/' + tabla + '?select=' + (opc.columnas || '*') + '&order=' + orden + (opc.filtro ? '&' + opc.filtro : ''),
        { rango: desde + '-' + (desde + 999) }).then(function (d) {
        d = d || [];
        todas = todas.concat(d);
        if (d.length === 1000) return pagina(desde + 1000);
        return opc.crudo ? todas : todas.map(camel);
      });
    }
    return pagina(0);
  }
  // Igual que leerTabla, pero si la tabla no existe todavía devuelve [].
  function leerOpcional(tabla, opc) {
    return leerTabla(tabla, opc).catch(function () { return null; });
  }

  // Datos de la app (cache de 60 s para no descargar todo en cada pantalla).
  var cache = { t: 0, datos: null, prom: null };
  function datos(forzar) {
    if (!forzar && cache.datos && Date.now() - cache.t < 60000) return Promise.resolve(cache.datos);
    if (cache.prom) return cache.prom;
    var tablas = ['hallazgos', 'planes', 'areas', 'paises', 'auditores', 'responsables', 'procesos', 'planes_trabajo'];
    cache.prom = Promise.all(tablas.map(function (t) { return leerTabla(t).catch(function () { return []; }); }))
      .then(function (r) {
        var d = {};
        tablas.forEach(function (t, i) { d[t] = r[i]; });
        d.idx = {};
        ['areas', 'paises', 'auditores', 'responsables', 'procesos', 'hallazgos'].forEach(function (t) {
          d.idx[t] = {};
          d[t].forEach(function (x) { d.idx[t][String(x.id)] = x; });
        });
        cache = { t: Date.now(), datos: d, prom: null };
        return d;
      }, function (e) { cache.prom = null; throw e; });
    return cache.prom;
  }

  // Usuario conectado
  var yoCache = { tok: null, prom: null };
  function yo() {
    var t = token();
    if (!t) return Promise.resolve(null);
    if (yoCache.tok === t && yoCache.prom) return yoCache.prom;
    yoCache.tok = t;
    yoCache.prom = rpc('ci_mi_usuario').then(function (u) {
      if (Array.isArray(u)) u = u[0];
      if (!u) return null;
      u = camel(u);
      u.rol = String(u.rol || '').toLowerCase();
      var p = u.permisos;
      if (typeof p === 'string') { try { p = JSON.parse(p); } catch (e) { p = null; } }
      u.modulos = Array.isArray(p) ? p : MODULOS_DEF;
      u.esAdmin = u.rol === 'admin';
      u.tiene = function (m) { return u.esAdmin || u.modulos.indexOf(m) !== -1; };
      return u;
    }, function () { return null; });
    return yoCache.prom;
  }

  // ---------------------------------------------------------------
  // Utilidades
  // ---------------------------------------------------------------
  function el(tag, attrs, hijos) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'style') e.style.cssText = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v;
      else e.setAttribute(k, v === true ? '' : v);
    });
    (hijos || []).forEach(function (h) { if (h != null && h !== false) e.appendChild(typeof h === 'string' || typeof h === 'number' ? document.createTextNode(String(h)) : h); });
    return e;
  }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hoyIso() {
    var f = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    function g(t) { for (var i = 0; i < f.length; i++) if (f[i].type === t) return f[i].value; return ''; }
    return g('year') + '-' + g('month') + '-' + g('day');
  }
  function aIso(v) {
    if (!v) return null;
    var s = String(v).trim(), m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    return null;
  }
  function dias(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }
  function bonita(iso) { iso = aIso(iso); if (!iso) return '—'; var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function fechaHora(ts) {
    if (!ts) return '—';
    try { return new Intl.DateTimeFormat('es-HN', { timeZone: ZONA, dateStyle: 'short', timeStyle: 'short' }).format(new Date(ts)); } catch (e) { return String(ts); }
  }
  function planCompletado(p) {
    var e = String(p.estado || '').toLowerCase();
    return e.indexOf('complet') === 0 || e.indexOf('cerrad') === 0 || Number(p.avance) >= 100;
  }
  function hallazgoCerrado(h) {
    var e = String(h.estado || '').toLowerCase();
    return e.indexOf('cerrad') === 0 || e.indexOf('complet') === 0;
  }
  function normaRiesgo(r) {
    r = String(r || '').toLowerCase();
    if (r.indexOf('alt') === 0 || r.indexOf('crít') === 0 || r.indexOf('crit') === 0) return 'Alto';
    if (r.indexOf('med') === 0) return 'Medio';
    if (r.indexOf('baj') === 0) return 'Bajo';
    return 'Sin riesgo';
  }
  // Descarga un archivo (CSV, etc.)
  function descargar(nombre, contenido, tipo) {
    var blob = contenido instanceof Blob ? contenido : new Blob([contenido], { type: tipo || 'text/plain;charset=utf-8' });
    var a = el('a', { href: URL.createObjectURL(blob), download: nombre });
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function csv(filas) {
    return '﻿' + filas.map(function (f) {
      return f.map(function (v) { v = v == null ? '' : String(v); return '"' + v.replace(/"/g, '""') + '"'; }).join(';');
    }).join('\r\n');
  }
  function conLib(clave, accion) {
    if (window.kielsaConLib) return window.kielsaConLib(clave, accion);
    return Promise.resolve().then(accion);
  }

  // ---------------------------------------------------------------
  // Estilos comunes
  // ---------------------------------------------------------------
  function estilos() {
    if (document.getElementById('ci-estilos')) return;
    var s = el('style', { id: 'ci-estilos' });
    s.textContent = [
      '#ci-pag{position:fixed;inset:0;z-index:700;background:#f1f5f9;display:flex;flex-direction:column;font-family:Segoe UI,system-ui,sans-serif;color:#0f172a;font-size:14px}',
      '#ci-pag .ci-top{display:flex;align-items:center;gap:12px;padding:12px 20px;background:#fff;border-bottom:1px solid #e2e8f0;flex-wrap:wrap}',
      '#ci-pag .ci-top h1{font-size:19px;font-weight:700;margin:0;flex:1;display:flex;align-items:center;gap:8px;min-width:200px}',
      '#ci-pag .ci-cuerpo{flex:1;overflow:auto;padding:20px}',
      '#ci-pag .ci-ancho{max-width:1280px;margin:0 auto}',
      '.ci-b{display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:0 14px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#334155;font:600 13.5px Segoe UI,system-ui,sans-serif;cursor:pointer;white-space:nowrap}',
      '.ci-b:hover{background:#f8fafc}',
      '.ci-b:disabled{opacity:.55;cursor:default}',
      '.ci-b.p{background:#1e4db7;border-color:#1e4db7;color:#fff}',
      '.ci-b.p:hover{background:#1a43a0}',
      '.ci-b.r{background:#fff;border-color:#fca5a5;color:#b91c1c}',
      '.ci-b.v{background:#0d7a4e;border-color:#0d7a4e;color:#fff}',
      '.ci-b:focus-visible,.ci-in:focus-visible{outline:3px solid rgba(30,77,183,.45);outline-offset:2px}',
      '.ci-card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;margin-bottom:16px;overflow:hidden}',
      '.ci-card>h2{font-size:15px;font-weight:700;margin:0;padding:12px 16px;border-bottom:1px solid #eef2f6;display:flex;align-items:center;gap:8px}',
      '.ci-card>h2 small{font-weight:400;color:#64748b;font-size:13px;margin-left:auto}',
      '.ci-card .ci-in-card{padding:14px 16px}',
      '.ci-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:16px}',
      '.ci-kpi{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px}',
      '.ci-kpi b{display:block;font-size:26px;line-height:1.15}',
      '.ci-kpi span{font-size:13px;color:#475569}',
      '.ci-filtros{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin-bottom:16px}',
      '.ci-filtros label{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600;color:#475569}',
      '.ci-in{min-height:38px;padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px;font:14px Segoe UI,system-ui,sans-serif;background:#fff;color:#0f172a}',
      'textarea.ci-in{min-height:80px;resize:vertical;width:100%}',
      '.ci-tabla-w{overflow-x:auto}',
      '.ci-tabla{width:100%;border-collapse:collapse;font-size:13.5px}',
      '.ci-tabla th{text-align:left;font-size:13px;color:#475569;font-weight:600;padding:8px 10px;border-bottom:1px solid #e2e8f0;background:#f8fafc;white-space:nowrap}',
      '.ci-tabla td{padding:8px 10px;border-bottom:1px solid #f1f5f9;vertical-align:top}',
      '.ci-tabla td.n,.ci-tabla th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}',
      '.ci-tabla tr.clic{cursor:pointer}.ci-tabla tr.clic:hover td{background:#f8fafc}',
      '.ci-et{display:inline-flex;align-items:center;gap:4px;font-size:12.5px;font-weight:600;padding:2px 8px;border-radius:6px;white-space:nowrap}',
      '.ci-vacio{padding:28px 16px;text-align:center;color:#64748b}',
      '.ci-nota{font-size:13px;color:#64748b}',
      '.ci-error{background:#fef2f2;color:#991b1b;border:1px solid #fecaca;border-radius:10px;padding:12px 14px;margin-bottom:16px}',
      '.ci-dos{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}',
      '@media (max-width:900px){.ci-dos{grid-template-columns:minmax(0,1fr)}#ci-pag .ci-cuerpo{padding:12px}}',
      '#ci-toasts{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:10000;display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none;width:min(560px,calc(100vw - 24px))}',
      '.ci-toast{pointer-events:auto;display:flex;gap:12px;align-items:center;background:#0f172a;color:#fff;border-radius:10px;padding:11px 14px;font:14px/1.4 Segoe UI,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.25);width:100%}',
      '.ci-toast.err{background:#991b1b}.ci-toast.ok{background:#0d7a4e}.ci-toast.av{background:#92400e}',
      '.ci-toast span{flex:1}',
      '.ci-toast button{background:rgba(255,255,255,.18);color:#fff;border:0;border-radius:6px;padding:6px 12px;font:600 13.5px Segoe UI,system-ui,sans-serif;cursor:pointer}',
      '.ci-toast button.x{background:none;font-size:18px;padding:2px 6px}',
      '.ci-modal-ov{position:fixed;inset:0;z-index:9800;background:rgba(15,23,42,.5);display:flex;align-items:center;justify-content:center;padding:16px}',
      '.ci-modal{background:#fff;border-radius:14px;max-width:560px;width:100%;max-height:calc(100vh - 32px);overflow:auto;box-shadow:0 20px 50px rgba(0,0,0,.3);font:14px/1.5 Segoe UI,system-ui,sans-serif;color:#0f172a}',
      '.ci-modal h3{margin:0;padding:14px 18px;border-bottom:1px solid #e2e8f0;font-size:16px;display:flex;gap:8px;align-items:center}',
      '.ci-modal .cm-b{padding:16px 18px;display:flex;flex-direction:column;gap:12px}',
      '.ci-modal .cm-b label{display:flex;flex-direction:column;gap:4px;font-weight:600;font-size:13px;color:#475569}',
      '.ci-modal .cm-f{display:flex;justify-content:flex-end;gap:8px;padding:12px 18px;border-top:1px solid #e2e8f0;background:#f8fafc;flex-wrap:wrap}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ---------------------------------------------------------------
  // Avisos (toasts)
  // ---------------------------------------------------------------
  function toast(msg, o) {
    o = o || {};
    estilos();
    var caja = document.getElementById('ci-toasts');
    if (!caja) { caja = el('div', { id: 'ci-toasts', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(caja); }
    var t = el('div', { 'class': 'ci-toast ' + (o.tipo || '') });
    function quitar() { if (t.parentNode) t.parentNode.removeChild(t); }
    t.appendChild(el('span', { text: msg }));
    if (o.accion) t.appendChild(el('button', { type: 'button', text: o.accion.texto, onclick: function () { quitar(); o.accion.fn(); } }));
    t.appendChild(el('button', { type: 'button', 'class': 'x', title: 'Cerrar', 'aria-label': 'Cerrar aviso', text: '×', onclick: quitar }));
    caja.appendChild(t);
    setTimeout(quitar, o.ms || 5000);
    return quitar;
  }

  // Ventana de diálogo propia. botones: [{texto, clase, fn(valores) -> false para no cerrar}]
  function modal(o) {
    estilos();
    var ov = el('div', { 'class': 'ci-modal-ov' });
    var cuerpo = el('div', { 'class': 'cm-b' });
    (o.contenido || []).forEach(function (c) { cuerpo.appendChild(typeof c === 'string' ? el('p', { text: c, style: 'margin:0' }) : c); });
    var pie = el('div', { 'class': 'cm-f' });
    function cerrar() { if (ov.parentNode) ov.parentNode.removeChild(ov); document.removeEventListener('keydown', tecla, true); }
    function tecla(e) { if (e.key === 'Escape') { e.stopPropagation(); cerrar(); } }
    (o.botones || [{ texto: 'Aceptar', clase: 'p' }]).forEach(function (b) {
      pie.appendChild(el('button', {
        type: 'button', 'class': 'ci-b ' + (b.clase || ''), text: b.texto, onclick: function () {
          var r = b.fn ? b.fn() : undefined;
          Promise.resolve(r).then(function (v) { if (v !== false) cerrar(); });
        }
      }));
    });
    ov.appendChild(el('div', { 'class': 'ci-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': o.titulo || 'Aviso' }, [
      el('h3', {}, [o.icono ? el('i', { 'class': 'ti ' + o.icono, style: 'color:' + (o.color || '#1e4db7') }) : null, o.titulo || 'Aviso']),
      cuerpo, pie
    ]));
    ov.addEventListener('click', function (e) { if (e.target === ov && !o.fijo) cerrar(); });
    document.addEventListener('keydown', tecla, true);
    document.body.appendChild(ov);
    var f = ov.querySelector('input,select,textarea,.cm-f .p');
    if (f) setTimeout(function () { f.focus(); }, 30);
    return { cerrar: cerrar, cuerpo: cuerpo };
  }

  // ---------------------------------------------------------------
  // Pantallas nuevas y menú
  // ---------------------------------------------------------------
  var pagActual = null;
  function pagina(o) {
    estilos();
    cerrarPagina();
    var cuerpo = el('div', { 'class': 'ci-ancho' });
    var acciones = el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' });
    var p = el('div', { id: 'ci-pag', role: 'region', 'aria-label': o.titulo }, [
      el('div', { 'class': 'ci-top' }, [
        el('button', { type: 'button', 'class': 'ci-b', onclick: cerrarPagina, title: 'Volver a la app (Esc)' }, [el('i', { 'class': 'ti ti-arrow-left' }), 'Volver']),
        el('h1', {}, [el('i', { 'class': 'ti ' + (o.icono || 'ti-layout'), style: 'color:' + (o.color || '#1e4db7') }), o.titulo]),
        acciones
      ]),
      el('div', { 'class': 'ci-cuerpo' }, [cuerpo])
    ]);
    document.body.appendChild(p);
    document.body.classList.remove('mv-menu-abierto');
    pagActual = { id: o.id, nodo: p };
    ajustarPagina();
    marcarMenu();
    return { cuerpo: cuerpo, acciones: acciones, cerrar: cerrarPagina, nodo: p };
  }
  // En computadora la pantalla nueva deja visible el menú azul de la izquierda.
  function ajustarPagina() {
    if (!pagActual) return;
    var a = document.querySelector('#root aside'), h = document.querySelector('#root header'), izq = 0, arriba = 0;
    if (window.innerWidth > 820) {
      if (a && a.offsetWidth > 0 && getComputedStyle(a).position !== 'fixed') izq = a.offsetLeft + a.offsetWidth;
      // Deja visible la barra de arriba (campanita, buscador, tamaño de letra)
      if (h && h.offsetHeight > 0 && h.offsetHeight < 140) arriba = h.offsetHeight;
    }
    pagActual.nodo.style.left = izq + 'px';
    pagActual.nodo.style.top = arriba + 'px';
  }
  window.addEventListener('resize', ajustarPagina);
  function cerrarPagina() {
    if (pagActual && pagActual.nodo.parentNode) pagActual.nodo.parentNode.removeChild(pagActual.nodo);
    pagActual = null;
    marcarMenu();
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && pagActual && !document.querySelector('.ci-modal-ov,#cmp-pan,#bit-ov,#ci-bus-ov')) cerrarPagina();
  });

  var itemsMenu = [];
  function agregarMenu(item) { itemsMenu.push(item); refrescarMenu(); }
  var visibles = [];
  function refrescarMenu() {
    yo().then(function (u) {
      visibles = u ? itemsMenu.filter(function (it) { return !it.visible || it.visible(u); }) : [];
      ponerMenu();
    });
  }
  function ponerMenu() {
    var nav = document.querySelector('#root aside nav');
    var g = document.getElementById('ci-menu'), rb = document.getElementById('ci-menu-rail');
    if (!nav || !visibles.length) { if (!visibles.length) { if (g) g.remove(); if (rb) rb.remove(); } return; }
    var pan = nav.querySelector('.ci-pan') || nav, rail = nav.querySelector('.ci-rail');
    var firma = visibles.map(function (i) { return i.id; }).join(',');
    if (g && g.parentNode === pan && pan.lastElementChild === g && g.getAttribute('data-f') === firma &&
        (!rail || (rb && rb.parentNode === rail && rail.lastElementChild === rb))) return;
    if (g) g.remove();
    if (rb) rb.remove();
    estilos();
    var K = 'Control y análisis';
    g = el('div', { id: 'ci-menu', 'class': 'ci-pg', 'data-k': K, 'data-f': firma, 'data-act': '0' }, [
      el('div', { 'class': 'ci-ph' }, [el('small', { text: 'Sección' }), el('b', { text: K })])
    ]);
    visibles.forEach(function (it) {
      g.appendChild(el('div', {
        'class': 'ci-it ci-menu-i', 'data-id': it.id, role: 'button', tabindex: '0',
        onclick: function () { verSeccion(null); it.abrir(); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); verSeccion(null); it.abrir(); } }
      }, [el('i', { 'class': 'ti ' + it.ic }), el('span', { text: it.lb })]));
    });
    pan.appendChild(g);
    if (rail) {
      rb = el('div', {
        id: 'ci-menu-rail', 'class': 'ci-rb', 'data-k': K, 'data-act': '0', role: 'button', tabindex: '0', title: K, 'aria-label': K,
        onclick: function () { verSeccion(K); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); verSeccion(K); } }
      }, [el('i', { 'class': 'ti ti-chart-dots-3' }), el('span', { text: 'Control' })]);
      rail.appendChild(rb);
    }
    marcarMenu();
  }
  function marcarMenu() {
    var items = document.querySelectorAll('#ci-menu .ci-menu-i'), alguna = false;
    for (var i = 0; i < items.length; i++) {
      var on = !!(pagActual && pagActual.id === items[i].getAttribute('data-id'));
      items[i].classList.toggle('ci-act', on);
      if (on) alguna = true;
    }
    var g = document.getElementById('ci-menu'), rb = document.getElementById('ci-menu-rail');
    if (g) g.setAttribute('data-act', alguna ? '1' : '0');
    if (rb) rb.setAttribute('data-act', alguna ? '1' : '0');
    var a = document.querySelector('#root aside');
    if (a) a.classList.toggle('ci-pag-on', alguna);
  }
  // Muestra en el panel la sección elegida en la barra de íconos (null = la de la pantalla actual).
  function verSeccion(k) {
    var nav = document.querySelector('#root aside nav');
    if (!nav) return;
    var xs = nav.querySelectorAll('.ci-pg,.ci-rb');
    for (var i = 0; i < xs.length; i++) {
      var v = k != null && xs[i].getAttribute('data-k') === k;
      xs[i].classList.toggle('ci-ver', v);
      xs[i].classList.toggle('ci-nover', k != null && !v);
    }
  }
  // Al tocar una opción del menú original, se cierra la pantalla nueva.
  document.addEventListener('click', function (e) {
    if (!pagActual) return;
    var it = e.target.closest && e.target.closest('#root aside nav [style*="cursor: pointer"]');
    if (it) cerrarPagina();
  }, true);

  // Ir a un módulo original de la app (por el nombre del menú).
  function irAModulo(nombre, buscar) {
    cerrarPagina();
    var items = document.querySelectorAll('#root aside nav [style*="cursor: pointer"]');
    for (var i = 0; i < items.length; i++) {
      if ((items[i].textContent || '').trim().toLowerCase() === nombre.toLowerCase()) {
        items[i].click();
        document.body.classList.remove('mv-menu-abierto');
        if (buscar) setTimeout(function () { escribirBusqueda(buscar); }, 400);
        return true;
      }
    }
    toast('No tiene acceso al módulo ' + nombre + '.', { tipo: 'err' });
    return false;
  }
  function escribirBusqueda(txt) {
    var ins = document.querySelectorAll('#root main input[placeholder*="uscar"], #root input[placeholder*="uscar"]');
    if (!ins.length) return;
    var inp = ins[0];
    var set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(inp, txt);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.focus();
  }

  // Barra de arriba de la app: lugar para botones pequeños.
  function barraSuperior() { return document.querySelector('#root header > div:last-child'); }

  // Sesión: avisa a los módulos cuando alguien entra o sale.
  var oyentes = [], tokVisto;
  function alCambiarSesion(fn) { oyentes.push(fn); if (tokVisto !== undefined) fn(); }
  function vigilar() {
    var t = token();
    if (t !== tokVisto) {
      tokVisto = t; cache = { t: 0, datos: null, prom: null };
      if (!t) cerrarPagina();
      refrescarMenu();
      oyentes.forEach(function (f) { try { f(); } catch (e) { console.error(e); } });
    }
    ponerMenu();
    ajustarPagina();
  }
  function iniciar() {
    vigilar();
    setInterval(vigilar, 1500);
    window.addEventListener('storage', function (e) { if (e.key === STORAGE_KEY) vigilar(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();

  window.CI = {
    SUPA_URL: SUPA_URL, ZONA: ZONA,
    token: token, pedir: pedir, rpc: rpc, leerTabla: leerTabla, leerOpcional: leerOpcional, camel: camel,
    datos: datos, yo: yo, el: el, esc: esc, hoyIso: hoyIso, aIso: aIso, dias: dias, bonita: bonita, fechaHora: fechaHora,
    planCompletado: planCompletado, hallazgoCerrado: hallazgoCerrado, normaRiesgo: normaRiesgo,
    descargar: descargar, csv: csv, conLib: conLib, estilos: estilos,
    toast: toast, modal: modal, pagina: pagina, cerrarPagina: cerrarPagina, agregarMenu: agregarMenu,
    irAModulo: irAModulo, barraSuperior: barraSuperior, alCambiarSesion: alCambiarSesion,
    gancho: function (g) { ganchos.push(g); },
    fetchOriginal: fetchOriginal
  };
})();
