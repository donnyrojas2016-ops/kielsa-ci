// accesible.js - Kielsa CI - Lectura fácil y diseño (propuestas A1 a A7)
// Necesita ci-comun.js (va antes en index.html). No modifica app.js.
//   A1 Letra más grande: ningún texto queda por debajo de 12 px.
//   A2 Contraste: el gris claro (#94a3b8) pasa a un gris legible (#64748b).
//   A3 Semáforos con ícono y palabra, además del color.
//   A4 Teclado: recuadro visible, Esc cierra ventanas, Ctrl+Enter guarda,
//      botones de solo ícono con nombre.
//   A5 Avisos con el diseño de la app y "Deshacer" después de eliminar.
//   A6 Botones A− / A+ para agrandar o achicar todo (cada usuario).
//   A7 Modo oscuro (sigue a Windows o se elige con el botón de la luna).

(function () {
  'use strict';
  var CI = window.CI;
  if (!CI) return;
  var el = CI.el;

  // ------------------------------------------------------------------
  // A1 + A2 + A4: estilos
  // ------------------------------------------------------------------
  var css = [
    // A1: tamaños de letra (la app escribe los tamaños dentro de cada elemento)
    '#root [style*="font-size: 7px"],#root [style*="font-size: 8px"],#root [style*="font-size: 9px"]{font-size:12px!important}',
    '#root [style*="font-size: 10px"],#root [style*="font-size: 10.5px"]{font-size:12px!important}',
    '#root [style*="font-size: 11px"],#root [style*="font-size: 11.5px"]{font-size:12.5px!important}',
    '#root [style*="font-size: 12px"],#root [style*="font-size: 12.5px"]{font-size:13.5px!important}',
    '#root [style*="font-size: 13px"]{font-size:14px!important}',
    '#root table{font-size:13.5px}',
    '#root input,#root select,#root textarea{font-size:14px!important}',
    // Etiquetas en MAYÚSCULAS muy espaciadas: más legibles sin tanto espacio
    '#root [style*="text-transform: uppercase"]{letter-spacing:.03em!important}',
    // A2: contraste del gris claro y del menú azul
    '#root [style^="color: rgb(148, 163, 184)"],#root [style*="; color: rgb(148, 163, 184)"]{color:#64748b!important}',
    '#root ::placeholder{color:#64748b!important;opacity:1}',
    '#root aside [style*="color: rgba(255, 255, 255, 0.4)"]{color:rgba(255,255,255,.8)!important}',
    '#root aside [style*="color: rgba(255, 255, 255, 0.6)"],#root aside [style*="color: rgba(255, 255, 255, 0.65)"]{color:rgba(255,255,255,.9)!important}',
    // A4: recuadro visible al moverse con el teclado
    '#root :focus-visible,body > div :focus-visible{outline:3px solid #2563eb!important;outline-offset:2px!important}',
    '#root aside :focus-visible{outline-color:#fff!important}',
    // A3: íconos dentro de los semáforos
    '.ci-sem-i{font-size:1.05em;margin-right:3px;vertical-align:-1px}',
    // A6: barra de botones de lectura
    '#ci-lect{display:inline-flex;gap:2px;align-items:center;border:1px solid #e2e8f0;border-radius:10px;background:#fff;padding:2px;flex-shrink:0}',
    '#ci-lect button{width:32px;height:30px;border:0;border-radius:8px;background:none;color:#334155;cursor:pointer;font:700 13px Segoe UI,system-ui,sans-serif;display:inline-flex;align-items:center;justify-content:center}',
    '#ci-lect button:hover{background:#f1f5f9}',
    '#ci-lect button .ti{font-size:17px}',
    '#ci-lect.flotante{position:fixed;top:10px;right:60px;z-index:9000;box-shadow:0 2px 8px rgba(0,0,0,.15)}',
    // A6: al agrandar, las pantallas de altura completa siguen cabiendo
    'html[style*="zoom"] #root > div[style*="height: 100vh"]{height:calc(100vh / var(--ci-zoom,1))!important}',
    // A7: modo oscuro (invierte colores y vuelve a invertir fotos y logos)
    'html.ci-oscuro{background:#0b1120}',
    'html.ci-oscuro body{filter:invert(.92) hue-rotate(180deg);background:#f1f5f9}',
    'html.ci-oscuro img,html.ci-oscuro video,html.ci-oscuro canvas,html.ci-oscuro [style*="background-image"],html.ci-oscuro iframe{filter:invert(1) hue-rotate(180deg)}',
    // El menú azul ya es oscuro: se deja con sus colores originales
    'html.ci-oscuro #root aside{filter:invert(1) hue-rotate(180deg)}',
    'html.ci-oscuro #root aside img{filter:none}',
    '@media (max-width:820px){#ci-lect button{width:36px;height:34px}}'
  ].join('\n');
  document.head.appendChild(el('style', { id: 'ci-accesible', text: css }));

  // ------------------------------------------------------------------
  // A6 + A7: preferencias por usuario (en este navegador)
  // ------------------------------------------------------------------
  var ESCALAS = [90, 100, 110, 120, 130];
  var pref = { escala: 100, oscuro: null };
  try { var g = JSON.parse(localStorage.getItem('ci-lectura') || 'null'); if (g) pref = Object.assign(pref, g); } catch (e) { /* sin preferencias */ }
  function guardar() { try { localStorage.setItem('ci-lectura', JSON.stringify(pref)); } catch (e) { /* nada */ } }
  var mqOscuro = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function aplicar() {
    document.documentElement.style.zoom = pref.escala === 100 ? '' : (pref.escala / 100);
    document.documentElement.style.setProperty('--ci-zoom', pref.escala / 100);
    var osc = pref.oscuro === null ? !!(mqOscuro && mqOscuro.matches) : pref.oscuro;
    document.documentElement.classList.toggle('ci-oscuro', osc);
    var b = document.getElementById('ci-osc');
    if (b) { b.innerHTML = ''; b.appendChild(el('i', { 'class': 'ti ' + (osc ? 'ti-sun' : 'ti-moon') })); b.title = osc ? 'Modo claro' : 'Modo oscuro'; b.setAttribute('aria-label', b.title); }
    var t = document.getElementById('ci-tam');
    if (t) t.textContent = pref.escala + '%';
  }
  if (mqOscuro && mqOscuro.addEventListener) mqOscuro.addEventListener('change', aplicar);
  function cambiarEscala(d) {
    var i = ESCALAS.indexOf(pref.escala); if (i < 0) i = 1;
    i = Math.max(0, Math.min(ESCALAS.length - 1, i + d));
    pref.escala = ESCALAS[i]; guardar(); aplicar();
    CI.toast('Tamaño de la app: ' + pref.escala + '%', { ms: 1500 });
  }
  function cambiarOscuro() {
    var osc = document.documentElement.classList.contains('ci-oscuro');
    pref.oscuro = !osc; guardar(); aplicar();
  }
  var barra = null;
  function ponerBarra() {
    if (!CI.token()) { if (barra && barra.parentNode) barra.parentNode.removeChild(barra); return; }
    if (!barra) {
      barra = el('div', { id: 'ci-lect', role: 'group', 'aria-label': 'Lectura' }, [
        el('button', { type: 'button', title: 'Letra más pequeña', 'aria-label': 'Letra más pequeña', text: 'A−', onclick: function () { cambiarEscala(-1); } }),
        el('button', { type: 'button', id: 'ci-tam', title: 'Volver al tamaño normal', 'aria-label': 'Tamaño normal', style: 'width:auto;padding:0 6px;font-weight:600;font-size:12px', onclick: function () { pref.escala = 100; guardar(); aplicar(); } }),
        el('button', { type: 'button', title: 'Letra más grande', 'aria-label': 'Letra más grande', text: 'A+', style: 'font-size:15px', onclick: function () { cambiarEscala(1); } }),
        el('button', { type: 'button', id: 'ci-osc', onclick: cambiarOscuro })
      ]);
    }
    var b = CI.barraSuperior();
    if (b) {
      barra.classList.remove('flotante');
      if (barra.parentNode !== b) b.insertBefore(barra, b.firstChild);
    } else if (barra.parentNode !== document.body) {
      barra.classList.add('flotante'); document.body.appendChild(barra);
    }
    aplicar();
  }

  // ------------------------------------------------------------------
  // A3: semáforos con ícono y palabra
  // ------------------------------------------------------------------
  var ICONOS = {
    'alto': 'ti-alert-triangle', 'crítico': 'ti-alert-octagon', 'critico': 'ti-alert-octagon',
    'medio': 'ti-alert-circle', 'bajo': 'ti-circle-check',
    'abierto': 'ti-folder-open', 'abierta': 'ti-folder-open',
    'en curso': 'ti-progress', 'en progreso': 'ti-progress', 'en proceso': 'ti-progress',
    'cerrado': 'ti-circle-check', 'cerrada': 'ti-circle-check', 'completado': 'ti-circle-check', 'completada': 'ti-circle-check',
    'pendiente': 'ti-clock', 'vencido': 'ti-clock-exclamation', 'vencida': 'ti-clock-exclamation',
    'aprobado': 'ti-thumb-up', 'aprobada': 'ti-thumb-up', 'rechazado': 'ti-thumb-down', 'rechazada': 'ti-thumb-down',
    'borrador': 'ti-pencil', 'en revisión': 'ti-eye', 'en revision': 'ti-eye',
    'activo': 'ti-point-filled', 'inactivo': 'ti-point'
  };
  function marcarSemaforos(raiz) {
    var cands = (raiz || document).querySelectorAll('#root span[style*="background"], #root div[style*="border-radius"][style*="background"]');
    for (var i = 0; i < cands.length; i++) {
      var s = cands[i];
      if (s.getAttribute('data-ci-sem') || s.children.length > 1) continue;
      if (s.children.length === 1 && s.firstElementChild.tagName !== 'I') continue;
      var txt = (s.textContent || '').trim().toLowerCase();
      if (txt.length > 14) continue;
      var ic = ICONOS[txt];
      if (!ic) continue;
      if (s.querySelector('i')) { s.setAttribute('data-ci-sem', '1'); continue; }
      var st = s.getAttribute('style') || '';
      if (!/padding/.test(st)) continue;
      s.setAttribute('data-ci-sem', '1');
      s.insertBefore(el('i', { 'class': 'ti ' + ic + ' ci-sem-i', 'aria-hidden': 'true' }), s.firstChild);
    }
  }

  // ------------------------------------------------------------------
  // A4: nombres en botones de solo ícono, Esc y Ctrl+Enter
  // ------------------------------------------------------------------
  var NOMBRES = {
    'ti-pencil': 'Editar', 'ti-edit': 'Editar', 'ti-trash': 'Eliminar', 'ti-eye': 'Ver detalle',
    'ti-paperclip': 'Evidencias', 'ti-message': 'Comentarios', 'ti-message-circle': 'Comentarios', 'ti-messages': 'Comentarios',
    'ti-download': 'Descargar', 'ti-x': 'Cerrar', 'ti-check': 'Aprobar', 'ti-printer': 'Imprimir',
    'ti-file-type-pdf': 'Descargar PDF', 'ti-copy': 'Duplicar', 'ti-plus': 'Agregar', 'ti-refresh': 'Actualizar',
    'ti-calendar-event': 'Programar fechas', 'ti-history': 'Historial', 'ti-logout': 'Cerrar sesión',
    'ti-file-spreadsheet': 'Exportar a Excel', 'ti-upload': 'Subir archivo', 'ti-external-link': 'Abrir',
    'ti-chevron-left': 'Anterior', 'ti-chevron-right': 'Siguiente', 'ti-filter': 'Filtrar', 'ti-search': 'Buscar',
    'ti-thumb-up': 'Aprobar', 'ti-thumb-down': 'Rechazar', 'ti-send': 'Enviar', 'ti-list-details': 'Ver detalle'
  };
  function nombrarBotones() {
    var bs = document.querySelectorAll('#root button:not([data-ci-n]), #root [style*="cursor: pointer"]:not([data-ci-n])');
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i];
      b.setAttribute('data-ci-n', '1');
      if ((b.textContent || '').trim()) continue;
      var ic = b.querySelector('i.ti');
      if (!ic) continue;
      var cls = (ic.className.match(/ti-[a-z0-9-]+/g) || []).filter(function (c) { return NOMBRES[c]; })[0];
      if (!cls) continue;
      if (!b.title) b.title = NOMBRES[cls];
      if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', b.title || NOMBRES[cls]);
      if (b.tagName !== 'BUTTON' && !b.hasAttribute('tabindex')) { b.setAttribute('tabindex', '0'); b.setAttribute('role', 'button'); }
    }
  }
  // Ventanas de la app: capa oscura con z-index 500 (ver movil.js).
  function ventanaAbierta() {
    var vs = document.querySelectorAll('#root div[style*="z-index: 500"]');
    return vs.length ? vs[vs.length - 1] : null;
  }
  function botonPorTexto(v, re) {
    var bs = v.querySelectorAll('button');
    for (var i = bs.length - 1; i >= 0; i--) if (re.test((bs[i].textContent || '').trim()) && !bs[i].disabled) return bs[i];
    return null;
  }
  document.addEventListener('keydown', function (e) {
    if (document.querySelector('.ci-modal-ov')) return;
    var v = ventanaAbierta();
    if (!v) {
      // Enter o espacio activan elementos que se usan con clic
      if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.getAttribute && e.target.getAttribute('role') === 'button' && e.target.closest('#root') && e.target.tagName !== 'BUTTON') {
        e.preventDefault(); e.target.click();
      }
      return;
    }
    if (e.key === 'Escape') {
      var c = botonPorTexto(v, /^(cancelar|cerrar|×|✕)$/i) || v.querySelector('button[title="Cerrar"], button[aria-label="Cerrar"]');
      if (!c) { var xs = v.querySelectorAll('button'); for (var i = 0; i < xs.length; i++) if (xs[i].querySelector('.ti-x') && !(xs[i].textContent || '').trim()) { c = xs[i]; break; } }
      if (c) { e.preventDefault(); c.click(); }
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      var g = botonPorTexto(v, /^(guardar|crear|aprobar|sí, eliminar|confirmar|enviar)/i);
      if (g) { e.preventDefault(); g.click(); }
    }
  });

  // ------------------------------------------------------------------
  // A5: avisos propios en lugar de la ventana gris del navegador
  // ------------------------------------------------------------------
  var alertOriginal = window.alert;
  window.alert = function (msg) {
    try {
      var txt = String(msg == null ? '' : msg);
      var esError = /error|no se pudo|falla|inválid|invalid|obligatori|debe|requiere|no tiene/i.test(txt);
      CI.modal({
        titulo: esError ? 'Atención' : 'Aviso', icono: esError ? 'ti-alert-triangle' : 'ti-info-circle',
        color: esError ? '#c0392b' : '#1e4db7',
        contenido: [el('p', { text: txt, style: 'margin:0;white-space:pre-wrap' })],
        botones: [{ texto: 'Entendido', clase: 'p' }]
      });
    } catch (e) { alertOriginal.call(window, msg); }
  };

  // A5: "Deshacer" después de eliminar. Antes de cada borrado se guarda una
  // copia del registro; si se pulsa Deshacer, se vuelve a crear igual.
  var NOMBRE_TABLA = {
    hallazgos: 'hallazgo', planes: 'plan de acción', planes_trabajo: 'actividad del plan de trabajo',
    procesos: 'proceso', comentarios: 'comentario', proyectos: 'proyecto', responsables: 'responsable',
    areas: 'área', auditores: 'auditor', paises: 'país', historial_hallazgos: 'historial',
    informe_destinatarios: 'destinatario', cierre_actividades: 'actividad de cierre', cierre_ejecucion: 'registro de cierre',
    cierre_notas_ejecutivas: 'nota ejecutiva', cierre_empresas: 'empresa'
  };
  var grupo = null; // borrados casi simultáneos se deshacen juntos
  CI.gancho({
    antes: function (info) {
      if (info.metodo !== 'DELETE' || !NOMBRE_TABLA[info.tabla]) return;
      var q = info.url.split('?')[1] || '';
      if (!/(^|&)[a-z_]+=/.test(q)) return; // nunca borrados sin filtro
      return CI.pedir('/rest/v1/' + info.tabla + '?' + q.replace(/(^|&)select=[^&]*/g, '')).then(function (filas) {
        if (!Array.isArray(filas) || !filas.length) return;
        if (!grupo || Date.now() - grupo.t > 2500) grupo = { t: Date.now(), partes: [] };
        grupo.partes.push({ tabla: info.tabla, filas: filas, url: info.url });
      });
    },
    despues: function (info, resp) {
      if (info.metodo !== 'DELETE' || !NOMBRE_TABLA[info.tabla] || !resp.ok || !grupo) return;
      var g = grupo;
      var parte = g.partes.filter(function (p) { return p.url === info.url; })[0];
      if (!parte) return;
      parte.hecho = true;
      clearTimeout(g.timer);
      g.timer = setTimeout(function () {
        var hechas = g.partes.filter(function (p) { return p.hecho; });
        if (!hechas.length) return;
        var principal = hechas[0], f = principal.filas[0];
        var nombre = f.titulo || f.nombre || f.codigo || f.descripcion || ('#' + f.id);
        var total = hechas.reduce(function (s, p) { return s + p.filas.length; }, 0);
        CI.toast('Se eliminó ' + NOMBRE_TABLA[principal.tabla] + ' «' + String(nombre).slice(0, 60) + '»' + (total > 1 ? ' (' + total + ' registros)' : '') + '.', {
          ms: 15000,
          accion: { texto: 'Deshacer', fn: function () { restaurar(hechas); } }
        });
      }, 600);
    }
  });
  function restaurar(partes) {
    // Se restauran en orden inverso al borrado (primero el principal).
    var orden = partes.slice().reverse().sort(function (a, b) { return partes.indexOf(a) - partes.indexOf(b); });
    var p = Promise.resolve();
    orden.forEach(function (parte) {
      p = p.then(function () {
        return CI.pedir('/rest/v1/' + parte.tabla, { metodo: 'POST', cuerpo: parte.filas, cabeceras: { Prefer: 'return=minimal' } });
      });
    });
    p.then(function () {
      CI.toast('Listo, se recuperó. Aparece en la lista en menos de un minuto (o pulse F5).', { tipo: 'ok', ms: 7000 });
    }, function (e) {
      CI.toast('No se pudo recuperar: ' + e.message + '. Queda registrado en la Bitácora.', { tipo: 'err', ms: 9000 });
    });
  }

  // ------------------------------------------------------------------
  // Arranque
  // ------------------------------------------------------------------
  var pendiente = false;
  var obs = new MutationObserver(function () {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(function () {
      pendiente = false;
      marcarSemaforos();
      nombrarBotones();
    });
  });
  function iniciar() {
    aplicar();
    var r = document.getElementById('root');
    if (r) obs.observe(r, { childList: true, subtree: true });
    CI.alCambiarSesion(ponerBarra);
    setInterval(ponerBarra, 2000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
