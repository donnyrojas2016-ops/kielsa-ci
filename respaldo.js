// respaldo.js - Kielsa CI - Respaldo semanal de los datos en Excel (solo administrador)
// Agrega un botón "Respaldo" (abajo a la derecha, encima de "Bitácora") que
// descarga un Excel con todas las tablas de la app, una hoja por tabla.
// Si pasaron 7 días o más desde el último respaldo descargado en esta
// computadora, al entrar aparece un recordatorio.
// Nota: guarda los datos y los enlaces de las evidencias; los archivos de
// evidencia siguen guardados en Supabase. No modifica app.js.

(function () {
  'use strict';

  var SUPA_URL = 'https://jvithjvoyvxeljlectli.supabase.co';
  var SUPA_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp2aXRoanZveXZ4ZWxqbGVjdGxpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1MjE3NTksImV4cCI6MjA5NDA5Nzc1OX0.Rd6_TWzl7NI5XghIx-sTVFfYo0ynheT6O8H4QTwx7EQ';
  var STORAGE_KEY = 'sb-jvithjvoyvxeljlectli-auth-token';
  var ZONA = 'America/Tegucigalpa';
  var XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  var CLAVE_ULTIMO = 'ci-respaldo-ultimo';
  var CLAVE_POSPUESTO = 'ci-respaldo-pospuesto';
  var DIAS = 7;

  // Tabla -> nombre de la hoja (máx. 31 letras en Excel)
  var TABLAS = [
    ['hallazgos', 'Hallazgos'], ['planes', 'Plan de Acción'], ['planes_evidencias', 'Evidencias de planes'],
    ['planes_trabajo', 'Plan de Trabajo'], ['comentarios', 'Comentarios'], ['historial_hallazgos', 'Historial hallazgos'],
    ['procesos', 'Procesos'], ['proyectos', 'Proyectos'], ['usuarios', 'Usuarios'], ['paises', 'Países'],
    ['auditores', 'Auditores'], ['areas', 'Áreas'], ['responsables', 'Responsables'],
    ['informe_destinatarios', 'Destinatarios Informe'], ['cierre_actividades', 'Catálogo de Cierre'],
    ['cierre_ejecucion', 'Cierre Mensual'], ['cierre_notas_ejecutivas', 'Notas ejecutivas Cierre'],
    ['cierre_empresas', 'Empresas']
  ];
  var COLUMNAS = { usuarios: 'id,usuario,nombre,estado,rol,auditor_id,area_id,permisos' }; // sin contraseñas

  var tokenRevisado = null, esAdmin = false, ocupado = false, boton = null, aviso = null, perfil = null;

  function token() {
    try {
      var s = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (s && s.currentSession) s = s.currentSession;
      return s && s.access_token ? s.access_token : null;
    } catch (e) { return null; }
  }
  function pedir(ruta, op) {
    var t = token();
    if (!t) return Promise.reject(new Error('No hay sesión iniciada.'));
    op = op || {};
    var h = { apikey: SUPA_KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' };
    if (op.rango) h.Range = op.rango;
    return fetch(SUPA_URL + ruta, { method: op.metodo || 'GET', headers: h, body: op.cuerpo ? JSON.stringify(op.cuerpo) : undefined })
      .then(function (r) {
        return r.text().then(function (txt) {
          var d = null;
          try { d = txt ? JSON.parse(txt) : null; } catch (e) { d = txt; }
          if (!r.ok) {
            var err = new Error((d && d.message) || ('Error ' + r.status));
            err.status = r.status; err.code = d && d.code;
            if (r.status === 401) err.message = 'La sesión venció. Recarga la página (F5).';
            throw err;
          }
          return d;
        });
      });
  }
  function leerTabla(tabla) {
    var todas = [], cols = COLUMNAS[tabla] || '*';
    function pagina(desde) {
      return pedir('/rest/v1/' + tabla + '?select=' + cols + '&order=id', { rango: desde + '-' + (desde + 999) }).then(function (d) {
        d = d || []; todas = todas.concat(d);
        return d.length === 1000 ? pagina(desde + 1000) : todas;
      });
    }
    return pagina(0);
  }
  function cargarXlsx() {
    if (window.XLSX && window.XLSX.utils) return Promise.resolve(window.XLSX);
    return new Promise(function (ok, falla) {
      var s = document.createElement('script');
      s.src = XLSX_URL;
      s.onload = function () { window.XLSX ? ok(window.XLSX) : falla(new Error('Librería de Excel no disponible')); };
      s.onerror = function () { falla(new Error('No se pudo descargar la librería de Excel. Revisa tu conexión.')); };
      document.head.appendChild(s);
    });
  }

  function hoyTexto() {
    var f = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    return f; // aaaa-mm-dd
  }
  function ahoraTexto() {
    return new Date().toLocaleString('es-HN', { timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
  }
  function celda(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'object') v = JSON.stringify(v);
    if (typeof v === 'string' && v.length > 32000) v = v.slice(0, 32000) + '… (recortado)';
    return v;
  }

  function hacerRespaldo() {
    if (ocupado) return;
    ocupado = true; estadoBoton('Preparando…');
    var resumen = [], hojas = [];
    cargarXlsx().then(function (X) {
      return TABLAS.reduce(function (p, t) {
        return p.then(function () {
          estadoBoton('Leyendo ' + t[1] + '…');
          return leerTabla(t[0]).then(function (filas) {
            hojas.push([t[1], filas]);
            resumen.push({ Tabla: t[1], Registros: filas.length, Nota: '' });
          }, function (e) {
            // Tabla que no existe todavía: se anota y se sigue.
            resumen.push({ Tabla: t[1], Registros: 0, Nota: e.status === 404 || /exist|find/i.test(e.message) ? 'No instalada' : 'Error: ' + e.message });
          });
        });
      }, Promise.resolve()).then(function () {
        estadoBoton('Armando Excel…');
        var libro = X.utils.book_new();
        var cab = [
          ['Respaldo de Kielsa CI'],
          ['Fecha', ahoraTexto()],
          ['Descargado por', perfil ? (perfil.nombre || perfil.usuario || '') : ''],
          ['Nota', 'Incluye los datos y los enlaces de las evidencias. Los archivos de evidencia siguen en Supabase. Las contraseñas no se incluyen.'],
          []
        ];
        var hr = X.utils.aoa_to_sheet(cab);
        X.utils.sheet_add_json(hr, resumen, { origin: 'A6' });
        hr['!cols'] = [{ wch: 26 }, { wch: 22 }, { wch: 40 }];
        X.utils.book_append_sheet(libro, hr, 'Resumen');
        hojas.forEach(function (h) {
          var filas = h[1].map(function (f) {
            var o = {}; Object.keys(f).forEach(function (k) { o[k] = celda(f[k]); }); return o;
          });
          var hoja = filas.length ? X.utils.json_to_sheet(filas) : X.utils.aoa_to_sheet([['(sin registros)']]);
          X.utils.book_append_sheet(libro, hoja, h[0].slice(0, 31));
        });
        X.writeFile(libro, 'KielsaCI_respaldo_' + hoyTexto() + '.xlsx');
        try { localStorage.setItem(CLAVE_ULTIMO, String(Date.now())); localStorage.removeItem(CLAVE_POSPUESTO); } catch (e) {}
        quitarAviso();
        estadoBoton('Respaldo descargado ✓');
        setTimeout(function () { estadoBoton(); }, 4000);
      });
    }).catch(function (e) {
      estadoBoton('No se pudo: ' + e.message);
      setTimeout(function () { estadoBoton(); }, 7000);
    }).then(function () { ocupado = false; });
  }

  // ------------------------------------------------------------------
  // Botón y recordatorio
  // ------------------------------------------------------------------
  function estilos() {
    if (document.getElementById('rsp-estilos')) return;
    var s = document.createElement('style');
    s.id = 'rsp-estilos';
    s.textContent =
      '#rsp-btn{position:fixed;right:16px;bottom:62px;z-index:9000;display:flex;align-items:center;gap:6px;padding:9px 14px;border-radius:999px;border:none;background:#047857;color:#fff;font:600 12.5px Segoe UI,system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer;max-width:calc(100vw - 32px)}' +
      '#rsp-btn .ti{font-size:16px}' +
      '#rsp-av{position:fixed;right:16px;bottom:108px;z-index:9001;width:320px;max-width:calc(100vw - 32px);background:#fff;border-radius:12px;box-shadow:0 12px 34px rgba(0,0,0,.25);padding:14px 16px;font-family:Segoe UI,system-ui,sans-serif;color:#0f172a;border-left:5px solid #047857}' +
      '#rsp-av b{display:block;font-size:14px;margin-bottom:4px}' +
      '#rsp-av p{margin:0 0 10px;font-size:12.5px;color:#475569}' +
      '#rsp-av .bt{display:flex;gap:8px}' +
      '#rsp-av button{flex:1;padding:8px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;font:600 12.5px Segoe UI,system-ui,sans-serif;cursor:pointer;color:#334155}' +
      '#rsp-av button.p{background:#047857;border-color:#047857;color:#fff}' +
      '@media (max-width:820px){#rsp-btn{right:10px!important;bottom:56px!important}#rsp-av{right:10px;left:10px;width:auto;bottom:102px}}' +
      'body.mv-ventana #rsp-btn,body.mv-ventana #rsp-av{display:none!important}';
    document.head.appendChild(s);
  }
  function estadoBoton(txt) {
    if (!boton) return;
    boton.textContent = '';
    var i = document.createElement('i'); i.className = 'ti ti-database-export';
    boton.appendChild(i);
    boton.appendChild(document.createTextNode(' ' + (txt || 'Respaldo')));
    boton.disabled = !!txt && ocupado;
  }
  function mostrarBoton() {
    if (!esAdmin || !token()) {
      if (boton && boton.parentNode) boton.parentNode.removeChild(boton);
      quitarAviso();
      return;
    }
    estilos();
    if (!boton) {
      boton = document.createElement('button');
      boton.id = 'rsp-btn'; boton.type = 'button';
      boton.title = 'Descargar un respaldo de todos los datos en Excel';
      boton.addEventListener('click', hacerRespaldo);
      estadoBoton();
    }
    if (!boton.parentNode) document.body.appendChild(boton);
    revisarRecordatorio();
  }
  function diasDesdeUltimo() {
    var u = Number(localStorage.getItem(CLAVE_ULTIMO) || 0);
    return u ? Math.floor((Date.now() - u) / 86400000) : null;
  }
  function revisarRecordatorio() {
    if (aviso) return;
    var d = diasDesdeUltimo();
    if (d !== null && d < DIAS) return;
    if (localStorage.getItem(CLAVE_POSPUESTO) === hoyTexto()) return;
    aviso = document.createElement('div');
    aviso.id = 'rsp-av';
    var b = document.createElement('b'); b.textContent = 'Toca el respaldo semanal';
    var p = document.createElement('p');
    p.textContent = d === null
      ? 'Todavía no has descargado un respaldo en esta computadora. Descárgalo y guárdalo en una carpeta segura (por ejemplo, OneDrive).'
      : 'Tu último respaldo fue hace ' + d + ' días. Descárgalo y guárdalo en una carpeta segura (por ejemplo, OneDrive).';
    var bt = document.createElement('div'); bt.className = 'bt';
    var luego = document.createElement('button'); luego.type = 'button'; luego.textContent = 'Mañana';
    luego.addEventListener('click', function () { try { localStorage.setItem(CLAVE_POSPUESTO, hoyTexto()); } catch (e) {} quitarAviso(); });
    var ya = document.createElement('button'); ya.type = 'button'; ya.className = 'p'; ya.textContent = 'Descargar ahora';
    ya.addEventListener('click', hacerRespaldo);
    bt.appendChild(luego); bt.appendChild(ya);
    aviso.appendChild(b); aviso.appendChild(p); aviso.appendChild(bt);
    document.body.appendChild(aviso);
  }
  function quitarAviso() { if (aviso && aviso.parentNode) aviso.parentNode.removeChild(aviso); aviso = null; }

  function revisarAdmin() {
    var t = token();
    if (t === tokenRevisado) { if (esAdmin && boton && !boton.parentNode) mostrarBoton(); return; }
    tokenRevisado = t;
    if (!t) { esAdmin = false; perfil = null; mostrarBoton(); return; }
    pedir('/rest/v1/rpc/ci_mi_usuario', { metodo: 'POST', cuerpo: {} }).then(function (u) {
      if (Array.isArray(u)) u = u[0];
      perfil = u || null;
      esAdmin = !!(u && String(u.rol || '').toLowerCase() === 'admin');
      mostrarBoton();
    }, function () { esAdmin = false; mostrarBoton(); });
  }

  function iniciar() {
    revisarAdmin();
    setInterval(revisarAdmin, 3000);
    window.addEventListener('storage', function (e) { if (e.key === STORAGE_KEY) revisarAdmin(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
