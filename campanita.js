// campanita.js - Kielsa CI - Aviso de planes de acción vencidos y por vencer
// Agrega una campanita 🔔 en la barra de arriba de la app, con un número
// rojo que dice cuántos planes de acción necesitan atención:
//   * Vencidos: la fecha límite ya pasó y el plan no está completado.
//   * Por vencer: vencen hoy o en los próximos 7 días.
// Al entrar a la app, si hay planes en esa situación, la lista se abre sola
// (una vez por día). Cada persona ve solo los planes que su rol le permite
// ver (eso lo controla la base de datos). No envía correos y no modifica
// app.js: solo lee datos.

(function () {
  'use strict';

  var SUPA_URL = 'https://jvithjvoyvxeljlectli.supabase.co';
  var SUPA_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp2aXRoanZveXZ4ZWxqbGVjdGxpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1MjE3NTksImV4cCI6MjA5NDA5Nzc1OX0.Rd6_TWzl7NI5XghIx-sTVFfYo0ynheT6O8H4QTwx7EQ';
  var STORAGE_KEY = 'sb-jvithjvoyvxeljlectli-auth-token';
  var ZONA = 'America/Tegucigalpa';
  var DIAS_AVISO = 7;                 // "por vencer" = faltan 7 días o menos
  var REFRESCAR_MS = 10 * 60 * 1000;  // vuelve a revisar cada 10 minutos
  var MODULOS_DEF = ['dashboard', 'procesos', 'hallazgos', 'planes', 'plan_trabajo', 'informes', 'reportes'];

  var tokenRevisado = null, puedeVer = false, usuarioId = '';
  var vencidos = [], proximos = [], cargando = false, ultimaCarga = 0, error = '';
  var boton = null, panel = null;

  // ------------------------------------------------------------------
  // Sesión y lecturas a Supabase
  // ------------------------------------------------------------------
  function token() {
    try {
      var s = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (s && s.currentSession) s = s.currentSession;
      return s && s.access_token ? s.access_token : null;
    } catch (e) { return null; }
  }

  function pedir(ruta, opciones) {
    var t = token();
    if (!t) return Promise.reject(new Error('No hay sesión iniciada.'));
    opciones = opciones || {};
    var h = { apikey: SUPA_KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' };
    if (opciones.rango) h.Range = opciones.rango;
    return fetch(SUPA_URL + ruta, {
      method: opciones.metodo || 'GET', headers: h,
      body: opciones.cuerpo ? JSON.stringify(opciones.cuerpo) : undefined
    }).then(function (r) {
      return r.text().then(function (txt) {
        var d = null;
        try { d = txt ? JSON.parse(txt) : null; } catch (e) { d = txt; }
        if (!r.ok) {
          var msg = (d && d.message) || ('Error ' + r.status);
          if (r.status === 401) msg = 'La sesión venció. Recarga la página (F5).';
          throw new Error(msg);
        }
        return d;
      });
    });
  }

  // Lee toda la tabla de 1000 en 1000 (Supabase entrega máximo 1000 por vez).
  function leerTabla(tabla, columnas) {
    var todas = [];
    function pagina(desde) {
      return pedir('/rest/v1/' + tabla + '?select=' + columnas + '&order=id', { rango: desde + '-' + (desde + 999) })
        .then(function (d) {
          d = d || [];
          todas = todas.concat(d);
          if (d.length === 1000) return pagina(desde + 1000);
          return todas;
        });
    }
    return pagina(0);
  }
  // Si alguna columna no existe, intenta otra vez trayendo todo.
  function leerTablaSegura(tabla, columnas) {
    return leerTabla(tabla, columnas).catch(function () { return leerTabla(tabla, '*'); });
  }

  function tieneModuloPlanes(u) {
    var rol = String(u.rol || '').toLowerCase();
    if (rol === 'admin') return true;
    var p = u.permisos;
    if (typeof p === 'string') { try { p = JSON.parse(p); } catch (e) { p = null; } }
    if (!Array.isArray(p)) p = MODULOS_DEF;
    return p.indexOf('planes') !== -1;
  }

  function revisarSesion() {
    var t = token();
    if (t === tokenRevisado) {
      if (puedeVer && Date.now() - ultimaCarga > REFRESCAR_MS) cargar();
      colocarBoton();
      return;
    }
    tokenRevisado = t;
    vencidos = []; proximos = []; error = ''; ultimaCarga = 0;
    if (!t) { puedeVer = false; usuarioId = ''; cerrarPanel(); colocarBoton(); return; }
    pedir('/rest/v1/rpc/ci_mi_usuario', { metodo: 'POST', cuerpo: {} }).then(function (u) {
      if (Array.isArray(u)) u = u[0];
      puedeVer = !!(u && tieneModuloPlanes(u));
      usuarioId = u ? String(u.id || u.usuario || '') : '';
      colocarBoton();
      if (puedeVer) cargar(true);
    }, function () {
      // Sin la función ci_mi_usuario (o sin sesión válida) no se muestra nada.
      puedeVer = false; colocarBoton();
    });
  }

  // ------------------------------------------------------------------
  // Fechas (hora de Honduras)
  // ------------------------------------------------------------------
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
  function diasEntre(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }
  function bonita(iso) { var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }

  // ------------------------------------------------------------------
  // Cargar planes y clasificarlos
  // ------------------------------------------------------------------
  function cargar(alEntrar) {
    if (cargando) return;
    cargando = true; error = '';
    pintarBoton(); if (panel) pintarPanel();
    Promise.all([
      leerTabla('planes', '*'),
      leerTablaSegura('hallazgos', 'id,codigo,titulo'),
      leerTablaSegura('responsables', 'id,nombre')
    ]).then(function (r) {
      var planes = r[0], hall = {}, resp = {};
      r[1].forEach(function (h) { hall[String(h.id)] = h; });
      r[2].forEach(function (x) { resp[String(x.id)] = x; });
      var hoy = hoyIso(), v = [], p = [];
      planes.forEach(function (pl) {
        var est = String(pl.estado || '').toLowerCase();
        if (est.indexOf('complet') === 0 || est.indexOf('cerrad') === 0 || Number(pl.avance) >= 100) return;
        var f = aIso(pl.vencimiento);
        if (!f) return;
        var d = diasEntre(hoy, f);
        if (d > DIAS_AVISO) return;
        var h = hall[String(pl.hallazgo_id)], rs = resp[String(pl.responsable_id)];
        var item = {
          titulo: pl.titulo || pl.descripcion || ('Plan #' + pl.id),
          hallazgo: h ? ((h.codigo || '') + ' ' + (h.titulo || '')).trim() : '',
          responsable: (rs && rs.nombre) || pl.responsable || '',
          fecha: f, dias: d, avance: Number(pl.avance) || 0
        };
        (d < 0 ? v : p).push(item);
      });
      v.sort(function (a, b) { return a.dias - b.dias; });
      p.sort(function (a, b) { return a.dias - b.dias; });
      vencidos = v; proximos = p;
      ultimaCarga = Date.now();
      if (alEntrar && (v.length || p.length)) abrirUnaVezAlDia();
    }, function (e) {
      error = e.message || String(e);
      ultimaCarga = Date.now();
    }).then(function () {
      cargando = false;
      pintarBoton(); if (panel) pintarPanel();
    });
  }

  function abrirUnaVezAlDia() {
    var clave = 'ci-campanita-' + usuarioId + '-' + hoyIso();
    try {
      if (localStorage.getItem(clave)) return;
      localStorage.setItem(clave, '1');
      // Borra marcas de días anteriores.
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf('ci-campanita-') === 0 && k !== clave) localStorage.removeItem(k);
      });
    } catch (e) { /* sin localStorage: se abre igual */ }
    abrirPanel();
  }

  // ------------------------------------------------------------------
  // Estilos y dibujo
  // ------------------------------------------------------------------
  function estilos() {
    if (document.getElementById('cmp-estilos')) return;
    var s = document.createElement('style');
    s.id = 'cmp-estilos';
    s.textContent =
      '#cmp-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:10px;border:1px solid #e2e8f0;background:#fff;color:#334155;cursor:pointer;padding:0;flex-shrink:0}' +
      '#cmp-btn:hover{background:#f1f5f9}' +
      '#cmp-btn .ti{font-size:20px}' +
      '#cmp-btn.flotante{position:fixed;top:10px;right:14px;z-index:9000;box-shadow:0 2px 8px rgba(0,0,0,.15)}' +
      '#cmp-btn .cmp-num{position:absolute;top:-6px;right:-7px;min-width:19px;height:19px;padding:0 5px;border-radius:999px;color:#fff;font:700 11px/19px Segoe UI,system-ui,sans-serif;text-align:center;box-shadow:0 0 0 2px #fff}' +
      '#cmp-btn.hay-vencidos{color:#dc2626;border-color:#fecaca;background:#fef2f2}' +
      '#cmp-btn.hay-vencidos .ti{animation:cmp-move 2.5s ease-in-out infinite}' +
      '@keyframes cmp-move{0%,80%,100%{transform:rotate(0)}84%{transform:rotate(14deg)}90%{transform:rotate(-12deg)}95%{transform:rotate(6deg)}}' +
      '#cmp-ov{position:fixed;inset:0;z-index:9400;background:rgba(15,23,42,.35)}' +
      '#cmp-pan{position:fixed;top:60px;right:16px;z-index:9500;width:460px;max-width:calc(100vw - 24px);max-height:calc(100vh - 80px);display:flex;flex-direction:column;background:#fff;border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,.3);font-family:Segoe UI,system-ui,sans-serif;color:#0f172a;overflow:hidden}' +
      '#cmp-pan .ch{display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid #e2e8f0}' +
      '#cmp-pan .ch b{font-size:15px;flex:1}' +
      '#cmp-pan .cx{border:none;background:none;font-size:22px;line-height:1;cursor:pointer;color:#64748b;padding:2px 6px}' +
      '#cmp-pan .cr{display:flex;gap:8px;padding:10px 16px;background:#f8fafc;border-bottom:1px solid #e2e8f0;font-size:12.5px;flex-wrap:wrap}' +
      '#cmp-pan .cr span{padding:3px 10px;border-radius:999px;font-weight:600}' +
      '#cmp-pan .cb{flex:1;overflow-y:auto;padding:4px 0 8px}' +
      '#cmp-pan h4{margin:12px 16px 4px;font-size:12px;text-transform:uppercase;letter-spacing:.04em}' +
      '#cmp-pan .ci{padding:9px 16px;border-bottom:1px solid #f1f5f9;font-size:13px}' +
      '#cmp-pan .ci .t{font-weight:600;color:#0f172a}' +
      '#cmp-pan .ci .s{color:#64748b;font-size:12px;margin-top:2px}' +
      '#cmp-pan .ci .e{display:inline-block;margin-top:4px;font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:6px}' +
      '#cmp-pan .cm{padding:24px 16px;text-align:center;color:#64748b;font-size:13px}' +
      '#cmp-pan .cf{display:flex;gap:8px;padding:12px 16px;border-top:1px solid #e2e8f0;background:#f8fafc}' +
      '#cmp-pan .cf button{flex:1;padding:9px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;font:600 13px Segoe UI,system-ui,sans-serif;cursor:pointer;color:#334155}' +
      '#cmp-pan .cf button.p{background:#1e4db7;border-color:#1e4db7;color:#fff}' +
      '@media (max-width:820px){#cmp-pan{top:0;right:0;left:0;bottom:0;width:auto;max-width:none;max-height:none;border-radius:0}#cmp-pan .ci{font-size:14px}}';
    document.head.appendChild(s);
  }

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

  // La campanita va en la barra de arriba de la app (a la derecha). Si esa
  // barra no existe todavía, queda flotando arriba a la derecha.
  function colocarBoton() {
    if (!puedeVer || !token()) {
      if (boton && boton.parentNode) boton.parentNode.removeChild(boton);
      return;
    }
    estilos();
    if (!boton) {
      boton = el('button', { id: 'cmp-btn', type: 'button', title: 'Planes de acción vencidos y por vencer', onclick: function () { panel ? cerrarPanel() : abrirPanel(); } });
      pintarBoton();
    }
    var barra = document.querySelector('#root header > div:last-child');
    if (barra) {
      if (boton.parentNode !== barra || barra.firstChild !== boton) {
        boton.classList.remove('flotante');
        barra.insertBefore(boton, barra.firstChild);
      }
    } else if (boton.parentNode !== document.body) {
      boton.classList.add('flotante');
      document.body.appendChild(boton);
    }
  }

  function pintarBoton() {
    if (!boton) return;
    var n = vencidos.length + proximos.length;
    boton.textContent = '';
    boton.appendChild(el('i', { 'class': 'ti ti-bell' }));
    boton.classList.toggle('hay-vencidos', vencidos.length > 0);
    if (n) boton.appendChild(el('span', {
      'class': 'cmp-num', text: n > 99 ? '99+' : String(n),
      style: 'background:' + (vencidos.length ? '#dc2626' : '#d97706')
    }));
    boton.title = n
      ? vencidos.length + ' plan(es) vencido(s) y ' + proximos.length + ' por vencer'
      : 'Sin planes de acción vencidos ni por vencer';
  }

  function situacion(d) {
    if (d < 0) return { t: 'Vencido hace ' + (-d) + ' día' + (d === -1 ? '' : 's'), c: '#b91c1c', bg: '#fee2e2' };
    if (d === 0) return { t: 'Vence HOY', c: '#c2410c', bg: '#ffedd5' };
    return { t: 'Vence en ' + d + ' día' + (d === 1 ? '' : 's'), c: d <= 3 ? '#c2410c' : '#a16207', bg: d <= 3 ? '#ffedd5' : '#fef9c3' };
  }

  function fila(it) {
    var s = situacion(it.dias), det = [];
    if (it.hallazgo) det.push('Hallazgo: ' + it.hallazgo);
    if (it.responsable) det.push('Responsable: ' + it.responsable);
    det.push('Fecha límite: ' + bonita(it.fecha));
    det.push('Avance: ' + it.avance + '%');
    return el('div', { 'class': 'ci' }, [
      el('div', { 'class': 't', text: it.titulo }),
      el('div', { 'class': 's', text: det.join(' · ') }),
      el('span', { 'class': 'e', text: s.t, style: 'color:' + s.c + ';background:' + s.bg })
    ]);
  }

  function pintarPanel() {
    if (!panel) return;
    var caja = panel.querySelector('#cmp-pan');
    caja.textContent = '';
    caja.appendChild(el('div', { 'class': 'ch' }, [
      el('i', { 'class': 'ti ti-bell', style: 'font-size:20px;color:#1e4db7' }),
      el('b', { text: 'Planes de acción que necesitan atención' }),
      el('button', { 'class': 'cx', type: 'button', title: 'Cerrar', text: '×', onclick: cerrarPanel })
    ]));
    caja.appendChild(el('div', { 'class': 'cr' }, [
      el('span', { text: 'Vencidos: ' + vencidos.length, style: 'background:#fee2e2;color:#b91c1c' }),
      el('span', { text: 'Vencen en ' + DIAS_AVISO + ' días o menos: ' + proximos.length, style: 'background:#fef3c7;color:#92400e' })
    ]));
    var cuerpo = el('div', { 'class': 'cb' });
    if (cargando && !ultimaCarga) cuerpo.appendChild(el('div', { 'class': 'cm', text: 'Revisando planes…' }));
    else if (error) cuerpo.appendChild(el('div', { 'class': 'cm', text: 'No se pudieron revisar los planes: ' + error }));
    else if (!vencidos.length && !proximos.length) cuerpo.appendChild(el('div', { 'class': 'cm', text: '¡Todo al día! No hay planes vencidos ni por vencer en los próximos ' + DIAS_AVISO + ' días.' }));
    else {
      if (vencidos.length) {
        cuerpo.appendChild(el('h4', { text: 'Vencidos', style: 'color:#b91c1c' }));
        vencidos.forEach(function (it) { cuerpo.appendChild(fila(it)); });
      }
      if (proximos.length) {
        cuerpo.appendChild(el('h4', { text: 'Por vencer', style: 'color:#a16207' }));
        proximos.forEach(function (it) { cuerpo.appendChild(fila(it)); });
      }
    }
    caja.appendChild(cuerpo);
    caja.appendChild(el('div', { 'class': 'cf' }, [
      el('button', { type: 'button', text: cargando ? 'Actualizando…' : 'Actualizar', onclick: function () { cargar(false); } }),
      el('button', { type: 'button', 'class': 'p', text: 'Ir a Plan de Acción', onclick: irAPlanes })
    ]));
  }

  function abrirPanel() {
    if (panel) return;
    estilos();
    panel = el('div', {}, [
      el('div', { id: 'cmp-ov', onclick: cerrarPanel }),
      el('div', { id: 'cmp-pan', role: 'dialog', 'aria-label': 'Planes de acción por vencer' })
    ]);
    document.body.appendChild(panel);
    pintarPanel();
    if (!cargando && Date.now() - ultimaCarga > 60000) cargar(false);
  }

  function cerrarPanel() {
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null;
  }

  // Abre el módulo "Plan de Acción" con el mismo botón del menú de la izquierda.
  function irAPlanes() {
    cerrarPanel();
    var items = document.querySelectorAll('#root aside [style*="cursor: pointer"]');
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (/^\s*Plan de Acci[oó]n\s*$/.test(it.textContent || '')) {
        it.click();
        document.body.classList.remove('mv-menu-abierto');
        return;
      }
    }
  }

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel) cerrarPanel(); });

  // ------------------------------------------------------------------
  // Arranque: revisa la sesión al abrir, al entrar/salir y cada 2 s.
  // ------------------------------------------------------------------
  function iniciar() {
    revisarSesion();
    setInterval(revisarSesion, 2000);
    window.addEventListener('storage', function (e) { if (e.key === STORAGE_KEY) revisarSesion(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
