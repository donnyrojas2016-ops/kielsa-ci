// buscador.js - Kielsa CI - Buscador general (propuesta B7)
// Botón de lupa arriba y atajo Ctrl+K: busca en hallazgos, planes de
// acción, procesos y responsables por palabra o código.
// Necesita ci-comun.js. Solo lee datos.

(function () {
  'use strict';
  var CI = window.CI;
  if (!CI) return;
  var el = CI.el;

  var css = [
    '#ci-bus-btn{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 12px;border-radius:10px;border:1px solid #e2e8f0;background:#fff;color:#475569;cursor:pointer;font:500 13px Segoe UI,system-ui,sans-serif;flex-shrink:0}',
    '#ci-bus-btn:hover{background:#f1f5f9}',
    '#ci-bus-btn kbd{font:600 11px Segoe UI,system-ui,sans-serif;border:1px solid #cbd5e1;border-radius:4px;padding:0 4px;color:#64748b}',
    '#ci-bus-btn.flotante{position:fixed;top:10px;right:200px;z-index:9000}',
    '#ci-bus-ov{position:fixed;inset:0;z-index:9700;background:rgba(15,23,42,.45);display:flex;justify-content:center;align-items:flex-start;padding:8vh 12px 12px}',
    '#ci-bus{background:#fff;border-radius:14px;width:min(720px,100%);max-height:80vh;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.3);font-family:Segoe UI,system-ui,sans-serif;color:#0f172a;overflow:hidden}',
    '#ci-bus .bq{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #e2e8f0}',
    '#ci-bus .bq input{flex:1;border:0;outline:0;font:17px Segoe UI,system-ui,sans-serif;min-height:36px}',
    '#ci-bus .br{overflow:auto;flex:1}',
    '#ci-bus .bg{font-size:12.5px;font-weight:700;color:#475569;padding:10px 16px 4px;text-transform:uppercase;letter-spacing:.03em}',
    '#ci-bus .bi{display:flex;gap:10px;padding:9px 16px;cursor:pointer;align-items:flex-start}',
    '#ci-bus .bi:hover,#ci-bus .bi.sel{background:#eef2ff}',
    '#ci-bus .bi i{font-size:18px;margin-top:2px}',
    '#ci-bus .bi .t{font-weight:600;font-size:14px}',
    '#ci-bus .bi .s{font-size:13px;color:#475569}',
    '#ci-bus mark{background:#fef08a;color:inherit;border-radius:2px}',
    '#ci-bus .bv{padding:26px 16px;text-align:center;color:#64748b;font-size:14px}',
    '#ci-bus .bp{padding:8px 16px;border-top:1px solid #e2e8f0;background:#f8fafc;font-size:12.5px;color:#64748b}',
    '@media (max-width:820px){#ci-bus-btn span,#ci-bus-btn kbd{display:none}#ci-bus-btn{padding:0 9px}}'
  ].join('\n');
  document.head.appendChild(el('style', { text: css }));

  function norm(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

  var ov = null, resultados = [], sel = 0;
  function abrir() {
    if (ov) return;
    var inp = el('input', { type: 'search', id: 'ci-bus-q', placeholder: 'Buscar hallazgo, plan, proceso o responsable…', 'aria-label': 'Buscar', autocomplete: 'off' });
    var lista = el('div', { 'class': 'br', role: 'listbox' }, [el('div', { 'class': 'bv', text: 'Escriba al menos 2 letras. Ejemplos: H-012, faltantes, bodega, Pineda.' })]);
    ov = el('div', { id: 'ci-bus-ov', onclick: function (e) { if (e.target === ov) cerrar(); } }, [
      el('div', { id: 'ci-bus', role: 'dialog', 'aria-label': 'Buscador general' }, [
        el('div', { 'class': 'bq' }, [el('i', { 'class': 'ti ti-search', style: 'font-size:20px;color:#1e4db7' }), inp, el('button', { type: 'button', 'class': 'ci-b', text: 'Cerrar', onclick: cerrar })]),
        lista,
        el('div', { 'class': 'bp', text: '↑ ↓ para moverse · Enter para abrir · Esc para cerrar' })
      ])
    ]);
    document.body.appendChild(ov);
    inp.focus();
    var datos = null, t = null;
    CI.datos().then(function (d) { datos = d; if (inp.value) buscar(); }, function (e) { lista.innerHTML = ''; lista.appendChild(el('div', { 'class': 'bv', text: 'No se pudieron leer los datos: ' + e.message })); });
    function buscar() {
      var q = norm(inp.value.trim());
      lista.innerHTML = '';
      if (q.length < 2) { lista.appendChild(el('div', { 'class': 'bv', text: 'Escriba al menos 2 letras.' })); resultados = []; return; }
      if (!datos) { lista.appendChild(el('div', { 'class': 'bv', text: 'Cargando datos…' })); return; }
      var palabras = q.split(/\s+/);
      function coincide(txt) { var n = norm(txt); return palabras.every(function (p) { return n.indexOf(p) !== -1; }); }
      var d = datos, nom = function (t2, id) { var x = d.idx[t2][String(id)]; return x ? x.nombre || '' : ''; };
      var grupos = [
        { t: 'Hallazgos', ic: 'ti-alert-triangle', col: '#c0392b', items: d.hallazgos.filter(function (h) { return coincide([h.codigo, h.titulo, h.condicion, h.causa, h.recomendacion, nom('areas', h.areaId), nom('auditores', h.auditorId)].join(' ')); })
          .map(function (h) { return { titulo: (h.codigo ? h.codigo + ' · ' : '') + (h.titulo || ''), sub: [CI.bonita(h.fecha), h.riesgo, h.estado, nom('areas', h.areaId), nom('auditores', h.auditorId)].filter(Boolean).join(' · '), ir: function () { CI.irAModulo('Hallazgos', h.codigo || h.titulo); } }; }) },
        { t: 'Planes de acción', ic: 'ti-checklist', col: '#b45309', items: d.planes.filter(function (p) { var h = d.idx.hallazgos[String(p.hallazgoId)] || {}; return coincide([p.titulo, p.descripcion, h.codigo, nom('responsables', p.responsableId)].join(' ')); })
          .map(function (p) { var h = d.idx.hallazgos[String(p.hallazgoId)] || {}; return { titulo: p.titulo || 'Plan #' + p.id, sub: [h.codigo, 'Vence ' + CI.bonita(p.vencimiento), (Number(p.avance) || 0) + '%', p.estado, nom('responsables', p.responsableId)].filter(Boolean).join(' · '), ir: function () { CI.irAModulo('Plan de Acción', p.titulo); } }; }) },
        { t: 'Procesos', ic: 'ti-git-branch', col: '#8b5cf6', items: d.procesos.filter(function (p) { return coincide([p.nombre, p.codigo, p.categoria, p.descripcion].join(' ')); })
          .map(function (p) { return { titulo: p.nombre || 'Proceso #' + p.id, sub: [p.categoria, p.riesgo ? 'Riesgo ' + p.riesgo : '', p.proximaAuditoria ? 'Próxima auditoría ' + CI.bonita(p.proximaAuditoria) : ''].filter(Boolean).join(' · '), ir: function () { CI.irAModulo('Procesos', p.nombre); } }; }) },
        { t: 'Responsables', ic: 'ti-user-check', col: '#0d7a4e', items: d.responsables.filter(function (r) { return coincide([r.nombre, r.cargo, r.email, nom('areas', r.areaId)].join(' ')); })
          .map(function (r) { return { titulo: r.nombre || '', sub: [r.cargo, nom('areas', r.areaId), r.email].filter(Boolean).join(' · '), ir: function () { if (r.areaId && CI.indicadores) CI.indicadores.abrirExpediente(r.areaId); else CI.irAModulo('Responsables', r.nombre); } }; }) }
      ];
      resultados = []; sel = 0;
      grupos.forEach(function (g) {
        if (!g.items.length) return;
        lista.appendChild(el('div', { 'class': 'bg', text: g.t + ' (' + g.items.length + ')' }));
        g.items.slice(0, 8).forEach(function (it) {
          var idx = resultados.length;
          var fila = el('div', { 'class': 'bi', role: 'option', onclick: function () { cerrar(); it.ir(); }, onmousemove: function () { marcar(idx); } }, [
            el('i', { 'class': 'ti ' + g.ic, style: 'color:' + g.col }),
            el('div', {}, [el('div', { 'class': 't', html: resaltar(it.titulo, palabras) }), el('div', { 'class': 's', text: it.sub })])
          ]);
          resultados.push({ nodo: fila, ir: it.ir });
          lista.appendChild(fila);
        });
      });
      if (!resultados.length) lista.appendChild(el('div', { 'class': 'bv', text: 'No se encontró nada con «' + inp.value.trim() + '».' }));
      marcar(0);
    }
    inp.addEventListener('input', function () { clearTimeout(t); t = setTimeout(buscar, 150); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); marcar(Math.min(sel + 1, resultados.length - 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); marcar(Math.max(sel - 1, 0)); }
      else if (e.key === 'Enter' && resultados[sel]) { e.preventDefault(); var r = resultados[sel]; cerrar(); r.ir(); }
    });
  }
  function resaltar(txt, palabras) {
    var s = CI.esc(txt), n = norm(txt);
    // Marca la primera palabra encontrada (sin acentos) respetando el texto original
    var p = palabras[0], i = n.indexOf(p);
    if (i < 0 || !p) return s;
    return CI.esc(txt.slice(0, i)) + '<mark>' + CI.esc(txt.slice(i, i + p.length)) + '</mark>' + CI.esc(txt.slice(i + p.length));
  }
  function marcar(i) {
    sel = i;
    resultados.forEach(function (r, j) { r.nodo.classList.toggle('sel', j === i); if (j === i) r.nodo.scrollIntoView({ block: 'nearest' }); });
  }
  function cerrar() { if (ov && ov.parentNode) ov.parentNode.removeChild(ov); ov = null; }

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K') && CI.token()) { e.preventDefault(); ov ? cerrar() : abrir(); }
    else if (e.key === 'Escape' && ov) { e.stopPropagation(); cerrar(); }
  }, true);

  var boton = null;
  function ponerBoton() {
    if (!CI.token()) { if (boton && boton.parentNode) boton.parentNode.removeChild(boton); return; }
    if (!boton) boton = el('button', { id: 'ci-bus-btn', type: 'button', title: 'Buscar en toda la app (Ctrl+K)', 'aria-label': 'Buscar en toda la app', onclick: abrir },
      [el('i', { 'class': 'ti ti-search', style: 'font-size:17px' }), el('span', { text: 'Buscar' }), el('kbd', { text: 'Ctrl K' })]);
    var b = CI.barraSuperior();
    if (b) { boton.classList.remove('flotante'); if (boton.parentNode !== b) b.insertBefore(boton, b.firstChild); }
    else if (boton.parentNode !== document.body) { boton.classList.add('flotante'); document.body.appendChild(boton); }
  }
  CI.alCambiarSesion(ponerBoton);
  setInterval(ponerBoton, 2000);
})();
