// evidencia-planes.js - Kielsa CI - Evidencia de cumplimiento en los planes de acción
// Agrega al formulario de un plan de acción (Editar plan) la sección
// "Evidencia de cumplimiento": subir archivos (fotos, PDF, Excel, Word),
// verlos y quitarlos. Un plan no se puede guardar como "Completado" sin al
// menos una evidencia (lo exige también la base de datos: 08_mejoras_planes.sql).
// No modifica app.js.

(function () {
  'use strict';

  var SUPA_URL = 'https://jvithjvoyvxeljlectli.supabase.co';
  var SUPA_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp2aXRoanZveXZ4ZWxqbGVjdGxpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1MjE3NTksImV4cCI6MjA5NDA5Nzc1OX0.Rd6_TWzl7NI5XghIx-sTVFfYo0ynheT6O8H4QTwx7EQ';
  var STORAGE_KEY = 'sb-jvithjvoyvxeljlectli-auth-token';
  var BUCKET = 'evidencias';
  var MAX_MB = 20;
  var ZONA = 'America/Tegucigalpa';
  var ROTULO = 'Título del plan de acción *';

  // Estado de la sección abierta
  var actual = { caja: null, planId: null, lista: [], cargando: false, error: '', aviso: '', falta: false };

  // ------------------------------------------------------------------
  // Supabase
  // ------------------------------------------------------------------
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
    var h = { apikey: SUPA_KEY, Authorization: 'Bearer ' + t };
    Object.keys(op.headers || {}).forEach(function (k) { h[k] = op.headers[k]; });
    return fetch(SUPA_URL + ruta, { method: op.metodo || 'GET', headers: h, body: op.cuerpo }).then(function (r) {
      return r.text().then(function (txt) {
        var d = null;
        try { d = txt ? JSON.parse(txt) : null; } catch (e) { d = txt; }
        if (!r.ok) {
          var msg = (d && (d.message || d.error)) || ('Error ' + r.status);
          if (r.status === 401) msg = 'La sesión venció. Recarga la página (F5).';
          if (/planes_evidencias/.test(msg) && /exist|find|encontr/i.test(msg))
            msg = 'Falta instalar las mejoras de planes en Supabase (archivo 08_mejoras_planes.sql).';
          throw new Error(msg);
        }
        return d;
      });
    });
  }
  function rutaUrl(ruta) { return ruta.split('/').map(encodeURIComponent).join('/'); }

  function listar(planId) {
    return pedir('/rest/v1/planes_evidencias?select=*&plan_id=eq.' + encodeURIComponent(planId) + '&order=fecha');
  }
  function subir(planId, archivo) {
    var ext = (archivo.name.split('.').pop() || 'dat').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'dat';
    var ruta = 'plan-' + planId + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '.' + ext;
    return pedir('/storage/v1/object/' + BUCKET + '/' + rutaUrl(ruta), {
      metodo: 'POST', cuerpo: archivo,
      headers: { 'Content-Type': archivo.type || 'application/octet-stream', 'x-upsert': 'false' }
    }).then(function () {
      return pedir('/rest/v1/planes_evidencias', {
        metodo: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        cuerpo: JSON.stringify({ plan_id: String(planId), ruta: ruta, nombre: archivo.name, tipo: archivo.type || '', tamano: archivo.size })
      }).catch(function (e) {
        // No se pudo registrar: se borra el archivo para no dejar basura.
        pedir('/storage/v1/object/' + BUCKET + '/' + rutaUrl(ruta), { metodo: 'DELETE' }).catch(function () {});
        throw e;
      });
    });
  }
  function quitar(ev) {
    return pedir('/rest/v1/planes_evidencias?id=eq.' + ev.id, { metodo: 'DELETE', headers: { Prefer: 'return=representation' } })
      .then(function (d) {
        if (!d || !d.length) throw new Error('Esta evidencia ya no se puede quitar (el plan está Completado). Solo el administrador puede hacerlo.');
        return pedir('/storage/v1/object/' + BUCKET + '/' + rutaUrl(ev.ruta), { metodo: 'DELETE' }).catch(function () {});
      });
  }
  function abrir(ev) {
    var w = window.open('about:blank', '_blank');
    pedir('/storage/v1/object/sign/' + BUCKET + '/' + rutaUrl(ev.ruta), {
      metodo: 'POST', headers: { 'Content-Type': 'application/json' }, cuerpo: JSON.stringify({ expiresIn: 3600 })
    }).then(function (d) {
      var u = d && (d.signedURL || d.signedUrl);
      if (!u) throw new Error('sin enlace');
      u = /^https?:/.test(u) ? u : SUPA_URL + '/storage/v1' + (u.charAt(0) === '/' ? '' : '/') + u;
      if (w) w.location.href = u; else window.location.href = u;
    }).catch(function (e) {
      if (w) w.close();
      actual.error = 'No se pudo abrir la evidencia: ' + e.message; pintar();
    });
  }

  // ------------------------------------------------------------------
  // Encontrar el formulario del plan y su id
  // ------------------------------------------------------------------
  function buscarRotulo() {
    var labels = document.querySelectorAll('#root label, body > div label');
    for (var i = 0; i < labels.length; i++) if ((labels[i].textContent || '').trim() === ROTULO) return labels[i];
    return null;
  }
  // El id del plan se lee de los datos internos de la pantalla (React).
  function idDelPlan(nodo) {
    var k = Object.keys(nodo).filter(function (x) { return x.indexOf('__reactFiber$') === 0 || x.indexOf('__reactInternalInstance$') === 0; })[0];
    var f = k ? nodo[k] : null, pasos = 0;
    while (f && pasos++ < 80) {
      var p = f.memoizedProps;
      if (p && typeof p === 'object' && 'editPlan' in p) return p.editPlan && p.editPlan.id != null ? String(p.editPlan.id) : '';
      // Ventana chica "Editar Plan de acción" (la que queda encima): trae t:'plan' e id.
      if (p && typeof p === 'object' && p.t === 'plan' && 'id' in p) return p.id != null ? String(p.id) : '';
      f = f['return'];
    }
    return null; // no se pudo saber
  }
  function selectEstado(form) {
    var ss = form.querySelectorAll('select');
    for (var i = 0; i < ss.length; i++) {
      var ops = Array.prototype.map.call(ss[i].options, function (o) { return o.value; });
      if (ops.indexOf('Completado') !== -1 && ops.indexOf('Vencido') !== -1) return ss[i];
    }
    return null;
  }
  function botonGuardar(form) {
    var bs = form.querySelectorAll('button');
    for (var i = bs.length - 1; i >= 0; i--) if (/Guardar|Guardando/.test(bs[i].textContent || '')) return bs[i];
    return null;
  }
  function formularioDe(rotulo) {
    var n = rotulo;
    while (n && n !== document.body) {
      if (selectEstado(n) && botonGuardar(n)) return n;
      n = n.parentElement;
    }
    return null;
  }

  // ------------------------------------------------------------------
  // Dibujo
  // ------------------------------------------------------------------
  function estilos() {
    if (document.getElementById('evp-estilos')) return;
    var s = document.createElement('style');
    s.id = 'evp-estilos';
    s.textContent =
      '.evp{margin:4px 0 13px;border:1px solid #e2e8f0;border-radius:10px;padding:12px;background:#f8fafc;font-family:inherit}' +
      '.evp .evp-t{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:.04em;margin-bottom:8px}' +
      '.evp .evp-f{display:flex;align-items:center;gap:8px;padding:7px 9px;background:#fff;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:6px;font-size:12.5px}' +
      '.evp .evp-f .n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#0f172a}' +
      '.evp .evp-f .d{color:#64748b;font-size:11px;white-space:nowrap}' +
      '.evp button{font-weight:600;font-size:12px;font-family:inherit;border-radius:7px;border:1px solid #cbd5e1;background:#fff;color:#334155;padding:5px 10px;cursor:pointer}' +
      '.evp button.sub{background:#1e4db7;border-color:#1e4db7;color:#fff;padding:7px 12px}' +
      '.evp button:disabled{opacity:.6;cursor:default}' +
      '.evp .evp-m{font-size:12px;color:#64748b;margin:4px 0 8px}' +
      '.evp .evp-x{font-size:12.5px;font-weight:600;margin-top:8px;padding:7px 9px;border-radius:7px}' +
      '@media (max-width:820px){.evp .evp-f{flex-wrap:wrap}.evp .evp-f .d{width:100%}}';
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
  function fecha(iso) {
    try { return new Date(iso).toLocaleString('es-HN', { timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }); }
    catch (e) { return iso; }
  }

  function pintar() {
    var c = actual.caja;
    if (!c) return;
    c.textContent = '';
    c.appendChild(el('div', { 'class': 'evp-t' }, [el('i', { 'class': 'ti ti-paperclip', style: 'font-size:14px' }), 'Evidencia de cumplimiento']));
    if (actual.planId === '') {
      c.appendChild(el('div', { 'class': 'evp-m', text: 'Guarda primero el plan. Luego ábrelo con Editar para subir la evidencia. Para marcarlo como Completado necesita al menos una evidencia.' }));
      pintarAviso(c);
      return;
    }
    if (actual.planId === null) {
      c.appendChild(el('div', { 'class': 'evp-m', text: 'No se pudo identificar el plan. Cierra esta ventana y vuelve a abrirla.' }));
      return;
    }
    c.appendChild(el('div', { 'class': 'evp-m', text: 'Sube aquí la prueba de que el plan se cumplió (foto, PDF, Excel, Word). Es obligatoria para marcar el plan como Completado.' }));
    if (actual.cargando && !actual.lista.length) c.appendChild(el('div', { 'class': 'evp-m', text: 'Cargando…' }));
    actual.lista.forEach(function (ev) {
      c.appendChild(el('div', { 'class': 'evp-f' }, [
        el('i', { 'class': 'ti ' + (/^image\//.test(ev.tipo || '') ? 'ti-photo' : /pdf/.test(ev.tipo || '') ? 'ti-file-type-pdf' : 'ti-file'), style: 'font-size:16px;color:#1e4db7' }),
        el('span', { 'class': 'n', text: ev.nombre || ev.ruta, title: ev.nombre || ev.ruta }),
        el('span', { 'class': 'd', text: (ev.subido_por ? ev.subido_por + ' · ' : '') + fecha(ev.fecha) }),
        el('button', { type: 'button', text: 'Ver', onclick: function () { abrir(ev); } }),
        el('button', { type: 'button', text: 'Quitar', onclick: function (e) {
          var b = e.currentTarget;
          if (b.getAttribute('data-ok') !== '1') { b.setAttribute('data-ok', '1'); b.textContent = '¿Seguro?'; b.style.color = '#b91c1c'; return; }
          b.disabled = true;
          quitar(ev).then(recargar, function (er) { actual.error = er.message; pintar(); });
        } })
      ]));
    });
    var input = el('input', { type: 'file', multiple: 'multiple', accept: 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.msg,.eml,.zip', style: 'display:none' });
    input.addEventListener('change', function () {
      var archivos = Array.prototype.slice.call(input.files || []);
      if (!archivos.length) return;
      var grandes = archivos.filter(function (a) { return a.size > MAX_MB * 1024 * 1024; });
      if (grandes.length) { actual.error = 'El archivo "' + grandes[0].name + '" pesa más de ' + MAX_MB + ' MB.'; input.value = ''; pintar(); return; }
      actual.error = ''; actual.subiendo = true; pintar();
      var pid = actual.planId;
      archivos.reduce(function (p, a) { return p.then(function () { return subir(pid, a); }); }, Promise.resolve())
        .then(function () { actual.subiendo = false; actual.falta = false; recargar(); },
              function (e) { actual.subiendo = false; actual.error = 'No se pudo subir: ' + e.message; recargar(); });
    });
    c.appendChild(input);
    c.appendChild(el('button', { type: 'button', 'class': 'sub',
      onclick: function () { input.click(); } }, [el('i', { 'class': 'ti ti-upload' }), actual.subiendo ? ' Subiendo…' : ' Subir evidencia']));
    if (actual.subiendo) c.querySelector('button.sub').disabled = true;
    if (actual.error) c.appendChild(el('div', { 'class': 'evp-x', text: actual.error, style: 'color:#b91c1c;background:#fee2e2' }));
    pintarAviso(c);
  }
  function pintarAviso(c) {
    var form = actual.form, sel = form && selectEstado(form);
    var necesita = sel && sel.value === 'Completado' && !actual.lista.length && !actual.estabaCompletado;
    if (necesita) c.appendChild(el('div', { 'class': 'evp-x', style: 'color:' + (actual.falta ? '#b91c1c' : '#92400e') + ';background:' + (actual.falta ? '#fee2e2' : '#fef3c7'),
      text: actual.planId === '' ? 'Un plan nuevo no se puede crear como Completado: guárdalo con otro estado y luego sube la evidencia.'
                                 : 'Para guardar este plan como Completado primero sube al menos una evidencia.' }));
  }
  function recargar() {
    if (!actual.planId) { pintar(); return; }
    actual.cargando = true;
    var pid = actual.planId;
    listar(pid).then(function (d) {
      if (actual.planId !== pid) return;
      actual.lista = d || []; actual.cargando = false; pintar();
    }, function (e) {
      if (actual.planId !== pid) return;
      actual.cargando = false; actual.error = e.message; pintar();
    });
  }

  // ------------------------------------------------------------------
  // Revisión periódica: ¿hay un formulario de plan abierto?
  // ------------------------------------------------------------------
  function revisar() {
    var rotulo = token() ? buscarRotulo() : null;
    var form = rotulo && formularioDe(rotulo);
    if (!form) {
      if (actual.caja && actual.caja.parentNode) actual.caja.parentNode.removeChild(actual.caja);
      actual.caja = null; actual.form = null; actual.planId = undefined;
      return;
    }
    var pid = idDelPlan(rotulo);
    if (actual.form === form && actual.planId === pid && actual.caja && actual.caja.isConnected) return;
    estilos();
    var sel = selectEstado(form);
    actual = { caja: actual.caja && actual.caja.isConnected && actual.form === form ? actual.caja : el('div', { 'class': 'evp' }),
               form: form, planId: pid, lista: [], cargando: false, error: '', falta: false,
               estabaCompletado: !!(sel && sel.value === 'Completado') };
    // Se coloca justo después del campo "Estado".
    var campo = sel.parentElement;
    while (campo && campo.parentElement && !campo.querySelector('label')) campo = campo.parentElement;
    if (campo && campo.parentNode) campo.parentNode.insertBefore(actual.caja, campo.nextSibling);
    else form.insertBefore(actual.caja, botonGuardar(form).parentElement);
    pintar();
    recargar();
  }

  // Cambio de estado: actualiza el aviso.
  document.addEventListener('change', function (e) {
    if (actual.form && e.target && e.target.tagName === 'SELECT' && actual.form.contains(e.target)) { actual.falta = false; pintar(); }
  }, true);

  // Guardar como Completado sin evidencia: se detiene antes de llegar a la base.
  window.addEventListener('click', function (e) {
    if (!actual.form || !e.target || !e.target.closest) return;
    var b = e.target.closest('button');
    if (!b || b !== botonGuardar(actual.form)) return;
    var sel = selectEstado(actual.form);
    if (sel && sel.value === 'Completado' && !actual.estabaCompletado && !actual.lista.length) {
      e.preventDefault(); e.stopPropagation();
      actual.falta = true; pintar();
      if (actual.caja && actual.caja.scrollIntoView) actual.caja.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, true);

  function iniciar() { revisar(); setInterval(revisar, 700); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
