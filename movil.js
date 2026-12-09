// movil.js - Kielsa CI - Versión para celular
// Hace la app cómoda en el teléfono sin tocar app.js:
//   1. Pantallas legibles: menú lateral que se abre con un botón (☰), tablas que
//      se ven como tarjetas, tarjetas de resumen en 2 columnas.
//   2. Formularios fáciles: campos a lo ancho, letra de 16 px (el iPhone ya no
//      hace zoom al escribir), botones más grandes, ventanas a pantalla completa.
//   3. Fotos de evidencia: botón "Tomar foto" que abre la cámara, y las fotos
//      grandes se reducen antes de subir (se suben más rápido con datos móviles).
// En computadora no cambia nada visible, salvo la reducción de fotos muy grandes.

(function () {
  'use strict';

  var ANCHO_MOVIL = 820; // px: teléfonos y tablets en vertical
  var esMovil = window.matchMedia('(max-width: ' + ANCHO_MOVIL + 'px)');

  // -------------------------------------------------------------------------
  // 1 y 2. Estilos para pantallas pequeñas
  // -------------------------------------------------------------------------
  var CSS = [
    '@media (max-width: ' + ANCHO_MOVIL + 'px){',

    // Alto real de la pantalla (la barra del navegador ya no tapa el contenido)
    '#root div[style*="height: 100vh"]{height:100vh!important;height:100dvh!important;max-height:100dvh!important}',

    // Menú lateral: se oculta y se abre con el botón ☰
    '#root aside{position:fixed!important;top:0;left:0;bottom:0;width:270px!important;max-width:85vw;z-index:620;transform:translateX(-105%);transition:transform .22s ease;box-shadow:none}',
    'body.mv-menu-abierto #root aside{transform:none;box-shadow:0 0 40px rgba(0,0,0,.35)}',
    '#root aside nav > div > div[style*="cursor: pointer"]{padding:.75rem 1rem!important;font-size:14px!important}',
    '.mv-fondo{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:610;display:none}',
    'body.mv-menu-abierto .mv-fondo{display:block}',
    '.mv-boton-menu{position:fixed;top:7px;left:8px;z-index:605;width:40px;height:40px;border:none;border-radius:10px;background:#1e4db7;color:#fff;font-size:22px;line-height:40px;text-align:center;box-shadow:0 2px 6px rgba(0,0,0,.2);cursor:pointer;padding:0}',
    'body:not(.mv-con-menu) .mv-boton-menu{display:none}',

    // Encabezado: deja espacio al botón ☰ y acomoda los botones en varias filas
    '#root header{padding:.55rem .75rem .55rem 3.6rem!important;flex-wrap:wrap!important;gap:6px;min-height:54px}',
    '#root header > div:last-child{flex-wrap:wrap!important;justify-content:flex-start}',
    '#root header strong{font-size:16px!important}',

    // Contenido con menos margen
    '#root main{padding:.75rem!important;-webkit-overflow-scrolling:touch}',

    // Cuadrículas: resúmenes en 2 columnas, el resto en 1 (el calendario queda igual)
    '#root [style*="grid-template-columns"]:not([style*="repeat(7"]){grid-template-columns:1fr!important}',
    '#root [style*="grid-template-columns"][style*="columns: repeat(3"],#root [style*="grid-template-columns"][style*="columns: repeat(4"],#root [style*="grid-template-columns"][style*="columns: repeat(5"],#root [style*="grid-template-columns"][style*="columns: 1fr 1fr 1fr 1fr"]{grid-template-columns:repeat(2,minmax(0,1fr))!important}',

    // Campos de formulario a lo ancho
    '#root [style*="flex: 0 0 calc("]{flex:1 1 100%!important;max-width:100%!important}',
    '#root input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]),#root select,#root textarea{font-size:16px!important;min-height:42px}',
    '#root textarea{min-height:90px}',
    '#root input[type=checkbox],#root input[type=radio]{width:20px;height:20px}',
    '#root button{min-height:38px}',
    '#root label[style*="cursor: pointer"]{min-height:42px}',

    // Ventanas (formularios): a pantalla completa
    '#root div[style*="z-index: 500"][style*="padding: 16px"]{padding:0!important;align-items:stretch!important}',
    '#root div[style*="z-index: 500"][style*="padding: 16px"] > div{width:100%!important;max-width:100%!important;max-height:100%!important;height:100%!important;border-radius:0!important;display:flex;flex-direction:column}',
    '#root div[style*="z-index: 500"][style*="padding: 16px"] > div > div:first-child{position:sticky;top:0;z-index:2;padding:.8rem 1rem!important}',
    '#root div[style*="z-index: 500"][style*="padding: 16px"] > div > div:first-child button{min-width:42px;font-size:18px!important}',
    '#root div[style*="z-index: 500"][style*="padding: 16px"] > div > div:last-child{padding:1rem!important}',

    // Encabezados de pantallas completas (registrar hallazgos, tablas): en varias filas
    '#root div[style*="z-index: 500"] div[style*="justify-content: space-between"][style*="flex-shrink: 0"]{flex-wrap:wrap!important;gap:8px;padding:.6rem .75rem!important}',
    '#root div[style*="z-index: 500"] div[style*="justify-content: space-between"][style*="flex-shrink: 0"] > div{flex-wrap:wrap!important}',
    'body.mv-ventana .mv-boton-menu, body.mv-ventana .mv-fondo{display:none!important}',

    // Mensaje de aviso (abajo) a lo ancho
    '#root div[style*="z-index: 999"][style*="bottom: 24px"]{left:12px!important;right:12px!important;bottom:12px!important}',

    // Tablas: deslizar de lado si no caben
    '#root div[style*="overflow-x: auto"]{-webkit-overflow-scrolling:touch}',

    // Tablas convertidas en tarjetas (una tarjeta por fila)
    '#root table.mv-tarjetas, #root table.mv-tarjetas tbody{display:block;width:100%!important;min-width:0!important}',
    '#root table.mv-tarjetas thead{display:none}',
    '#root table.mv-tarjetas tr{display:block;background:#fff;border:1px solid #e2e8f0;border-radius:12px;margin:0 0 10px;padding:6px 10px;box-shadow:0 1px 2px rgba(0,0,0,.04)}',
    '#root table.mv-tarjetas td{display:flex!important;align-items:flex-start;gap:10px;padding:6px 0!important;border:none!important;border-bottom:1px solid #f1f5f9!important;max-width:none!important;width:auto!important;white-space:normal!important;text-align:left!important;background:transparent!important;font-size:14px}',
    '#root table.mv-tarjetas td:last-child{border-bottom:none!important}',
    '#root table.mv-tarjetas td[data-mv]::before{content:attr(data-mv);flex:0 0 38%;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.03em;padding-top:2px}',
    '#root table.mv-tarjetas td > *{min-width:0;overflow-wrap:anywhere}',
    '#root table.mv-tarjetas td [style*="text-overflow: ellipsis"]{white-space:normal!important;overflow:visible!important;max-width:none!important}',
    '#root table.mv-tarjetas td:empty{display:none!important}',

    // Botón "Bitácora": más abajo y oculto mientras hay un formulario abierto (no tapa "Guardar")
    '#bit-btn{right:10px!important;bottom:10px!important}',
    'body.mv-ventana #bit-btn{display:none!important}',

    // Selector de auditores de mejoras.js
    '.mejoras-auditor-btn{min-width:0!important;width:100%;font-size:14px!important;min-height:42px}',
    '.mejoras-auditor-panel{max-width:90vw}',
    '}',

    // Botón "Tomar foto" (se ve en celular y tablet)
    '.mv-foto{display:none;align-items:center;justify-content:center;gap:8px;margin:8px 0;padding:10px 16px;min-height:44px;border-radius:10px;border:none;background:#0ea5e9;color:#fff;font-size:15px;font-weight:600;font-family:inherit;cursor:pointer}',
    '.mv-foto:active{opacity:.8}',
    '@media (max-width: ' + ANCHO_MOVIL + 'px), (pointer: coarse){.mv-foto{display:inline-flex}}',
    '.mv-aviso-foto{position:fixed;left:12px;right:12px;bottom:12px;z-index:1000;background:#0f172a;color:#fff;padding:.75rem 1rem;border-radius:10px;font:500 14px "Segoe UI",system-ui,sans-serif;text-align:center}'
  ].join('\n');

  function ponerEstilos() {
    if (document.getElementById('mv-estilos')) return;
    var s = document.createElement('style');
    s.id = 'mv-estilos';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  // -------------------------------------------------------------------------
  // Menú lateral (botón ☰)
  // -------------------------------------------------------------------------
  function prepararMenu() {
    if (document.querySelector('.mv-boton-menu')) return;
    var boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'mv-boton-menu';
    boton.setAttribute('aria-label', 'Abrir menú');
    boton.textContent = '☰';
    var fondo = document.createElement('div');
    fondo.className = 'mv-fondo';
    document.body.appendChild(fondo);
    document.body.appendChild(boton);

    boton.addEventListener('click', function () {
      document.body.classList.toggle('mv-menu-abierto');
    });
    fondo.addEventListener('click', cerrarMenu);
    // Al elegir una opción del menú, se cierra solo
    document.addEventListener('click', function (e) {
      var nav = e.target.closest && e.target.closest('#root aside nav');
      if (nav && e.target.closest('div[style*="cursor: pointer"]')) setTimeout(cerrarMenu, 50);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrarMenu(); });
  }
  function cerrarMenu() { document.body.classList.remove('mv-menu-abierto'); }

  // -------------------------------------------------------------------------
  // Tablas como tarjetas: cada celda lleva el título de su columna
  // -------------------------------------------------------------------------
  function prepararTablas() {
    if (!esMovil.matches) return;
    var tablas = document.querySelectorAll('#root table');
    for (var i = 0; i < tablas.length; i++) {
      var t = tablas[i];
      // Tablas para editar (con casillas o listas) se dejan como están: se deslizan de lado
      if (t.querySelector('tbody input:not([type=checkbox]):not([type=file]), tbody select, tbody textarea')) continue;
      var ths = t.querySelectorAll('thead tr:last-child th');
      if (!ths.length) continue;
      var titulos = [];
      for (var j = 0; j < ths.length; j++) titulos.push(ths[j].textContent.trim());
      var filas = t.tBodies.length ? t.tBodies[0].rows : [];
      for (var f = 0; f < filas.length; f++) {
        var celdas = filas[f].cells;
        if (celdas.length !== titulos.length) continue; // filas especiales (totales, "sin datos")
        for (var k = 0; k < celdas.length; k++) {
          var tit = titulos[k];
          if (tit && celdas[k].getAttribute('data-mv') !== tit) celdas[k].setAttribute('data-mv', tit);
        }
      }
      if (!t.classList.contains('mv-tarjetas')) t.classList.add('mv-tarjetas');
    }
  }

  // -------------------------------------------------------------------------
  // 3. Fotos: botón "Tomar foto" y reducción de fotos grandes
  // -------------------------------------------------------------------------
  var MAX_LADO = 1920;          // px del lado más largo
  var CALIDAD = 0.85;           // calidad JPEG
  var REDUCIR_DESDE = 1.5 * 1024 * 1024; // solo fotos de más de 1.5 MB
  var reenviando = false;

  function puedeAsignarArchivos() {
    try { return typeof DataTransfer === 'function' && !!new DataTransfer().items; } catch (e) { return false; }
  }

  function reducirFoto(file) {
    return new Promise(function (ok) {
      if (!/^image\/(jpeg|png|webp)$/i.test(file.type) || file.size < REDUCIR_DESDE) return ok(file);
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight;
        var escala = Math.min(1, MAX_LADO / Math.max(w, h));
        var c = document.createElement('canvas');
        c.width = Math.round(w * escala);
        c.height = Math.round(h * escala);
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (blob) {
          if (!blob || blob.size >= file.size) return ok(file);
          var nombre = file.name.replace(/\.[^.]+$/, '') + '.jpg';
          try { ok(new File([blob], nombre, { type: 'image/jpeg', lastModified: file.lastModified })); }
          catch (e) { ok(file); }
        }, 'image/jpeg', CALIDAD);
      };
      img.onerror = function () { URL.revokeObjectURL(url); ok(file); };
      img.src = url;
    });
  }

  function aviso(texto) {
    var a = document.querySelector('.mv-aviso-foto');
    if (!texto) { if (a) a.remove(); return; }
    if (!a) { a = document.createElement('div'); a.className = 'mv-aviso-foto'; document.body.appendChild(a); }
    a.textContent = texto;
  }

  function entregarArchivos(input, archivos) {
    var dt = new DataTransfer();
    archivos.forEach(function (f) { dt.items.add(f); });
    input.files = dt.files;
    reenviando = true;
    try { input.dispatchEvent(new Event('change', { bubbles: true })); }
    finally { reenviando = false; }
  }

  // Antes de que la app reciba los archivos elegidos, reduce las fotos grandes
  window.addEventListener('change', function (e) {
    var input = e.target;
    if (reenviando || !input || input.type !== 'file' || !input.files || !input.files.length) return;
    if (!puedeAsignarArchivos()) return;
    var archivos = Array.prototype.slice.call(input.files);
    var hayGrandes = archivos.some(function (f) {
      return /^image\/(jpeg|png|webp)$/i.test(f.type) && f.size >= REDUCIR_DESDE;
    });
    if (!hayGrandes) return;
    e.stopImmediatePropagation();
    e.stopPropagation();
    aviso('Preparando foto(s)…');
    Promise.all(archivos.map(reducirFoto)).then(function (reducidos) {
      aviso('');
      entregarArchivos(input, reducidos);
    }, function () {
      aviso('');
      entregarArchivos(input, archivos);
    });
  }, true);

  // Botón "Tomar foto" junto a cada lugar donde se suben evidencias
  function prepararCamara() {
    if (!puedeAsignarArchivos()) return;
    var inputs = document.querySelectorAll('#root input[type=file]');
    for (var i = 0; i < inputs.length; i++) {
      var inp = inputs[i];
      if (inp.__mvFoto) continue;
      var acepta = (inp.getAttribute('accept') || '').toLowerCase();
      if (acepta.indexOf('image') === -1) continue; // p. ej. cargas de Excel
      // El botón va justo después del recuadro o enlace que abre el selector
      var ancla = inp.parentElement;
      if (!ancla || !ancla.parentElement) continue;
      inp.__mvFoto = true;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'mv-foto';
      b.innerHTML = '<i class="ti ti-camera"></i> Tomar foto';
      (function (destino) {
        b.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          var cam = document.createElement('input');
          cam.type = 'file';
          cam.accept = 'image/*';
          cam.setAttribute('capture', 'environment');
          cam.style.display = 'none';
          document.body.appendChild(cam);
          cam.addEventListener('change', function (ev) {
            ev.stopPropagation();
            var nuevos = Array.prototype.slice.call(cam.files || []);
            cam.remove();
            if (!nuevos.length || !destino.isConnected) return;
            // Si el campo aún guarda lo elegido antes, se conserva y se suma la foto
            var previos = Array.prototype.slice.call(destino.files || []);
            var todos = destino.multiple ? previos.concat(nuevos) : nuevos;
            entregarArchivos(destino, todos); // pasa por la reducción de fotos
          });
          cam.click();
        });
      })(inp);
      ancla.insertAdjacentElement('afterend', b);
    }
  }

  // -------------------------------------------------------------------------
  // Vigilar los cambios de pantalla de la app
  // -------------------------------------------------------------------------
  var pendiente = false;
  function revisar() {
    pendiente = false;
    var hayMenu = !!document.querySelector('#root aside');
    document.body.classList.toggle('mv-con-menu', hayMenu);
    if (!hayMenu) cerrarMenu();
    // Con una ventana abierta se oculta el botón ☰ para que no tape nada
    document.body.classList.toggle('mv-ventana', !!document.querySelector('#root div[style*="z-index: 500"]'));
    prepararTablas();
    prepararCamara();
  }
  function programar() {
    if (pendiente) return;
    pendiente = true;
    (window.requestAnimationFrame || setTimeout)(revisar);
  }

  function iniciar() {
    ponerEstilos();
    prepararMenu();
    var root = document.getElementById('root') || document.body;
    new MutationObserver(programar).observe(root, { childList: true, subtree: true });
    if (esMovil.addEventListener) esMovil.addEventListener('change', programar);
    window.addEventListener('resize', programar);
    programar();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
