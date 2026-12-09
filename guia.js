// guia.js - Kielsa CI - Guía rápida dentro de la app
// Agrega un botón "?" en la barra de arriba. Al tocarlo explica, en 3 pasos,
// cómo se usa la pantalla que está abierta (y según el rol de quien la ve).
// Necesita ci-comun.js. No modifica app.js; solo muestra texto.
(function () {
  'use strict';
  var CI = window.CI;
  if (!CI) return;
  var el = CI.el;

  // Cada pantalla: título corto, para qué sirve y 3 pasos. "rol" permite textos distintos.
  var G = {
    'Dashboard': {
      admin: { para: 'Ver de un vistazo cómo va el control interno en toda la región.', pasos: [
        'Las tarjetas de arriba resumen países activos, hallazgos abiertos, planes en progreso y auditores.',
        'En "Panorama regional" cada país tiene un semáforo: rojo si tiene hallazgos de riesgo alto abiertos o planes vencidos, amarillo si el plan de trabajo o el cierre del mes van por debajo de 50%.',
        'Para entrar al detalle usa la barra de íconos de la izquierda.'] },
      auditor: { para: 'Saber qué tienes que atender hoy.', pasos: [
        '"Mis pendientes de hoy" junta tus actividades atrasadas, las de hoy y las de los próximos 3 días, tus planes vencidos y los hallazgos que dejaste en borrador.',
        'Toca cualquier fila para ir directo a la pantalla donde se resuelve.',
        'Abajo ves tus hallazgos abiertos y cuánto llevas del plan de trabajo del mes.'] },
      area: { para: 'Saber qué planes de acción de tu área están por vencer.', pasos: [
        '"Planes de acción por vencer" muestra los vencidos (rojo) y los que vencen en los próximos 15 días.',
        'Toca un plan para ir a Plan de Acción y actualizar su avance o subir evidencia.',
        'Abajo ves los hallazgos abiertos de tu área.'] }
    },
    'Usuarios': { para: 'Dar acceso a la app y decidir qué ve cada persona.', pasos: [
      'Toca "Agregar usuario" (arriba a la derecha) y escribe usuario, nombre y contraseña.',
      'Elige el rol: Administrador, Auditor o Usuario de Área. Al auditor vincúlalo a su ficha de auditor y al usuario de área a su área.',
      'Marca los módulos que puede ver. Con el lápiz editas y con la papelera eliminas.'] },
    'Auditores': { para: 'Tener la lista de auditores que ejecutan el plan de trabajo.', pasos: [
      'Toca "Agregar auditor" y llena nombre, especialidad y correo.',
      'Asigna cada auditor a los procesos que revisa (en Configuración, Procesos).',
      'Si un auditor deja de trabajar, ponlo Inactivo en vez de borrarlo, así se conserva su historial.'] },
    'Países': { para: 'Definir los países donde opera el control interno.', pasos: [
      'Toca "Agregar país" y escribe su nombre.',
      'Los países activos aparecen en todos los filtros, en el plan de trabajo y en el cierre mensual.',
      'Si un país ya no se usa, márcalo Inactivo.'] },
    'Áreas': { para: 'Organizar la empresa por áreas responsables.', pasos: [
      'Toca "Agregar área" y escribe su nombre.',
      'Cada responsable y cada proceso pertenece a un área.',
      'Los usuarios de área solo ven los hallazgos y planes de su área.'] },
    'Responsables': { para: 'Saber quién debe cumplir cada plan de acción.', pasos: [
      'Toca "Agregar responsable" y llena nombre, cargo, área y correo.',
      'Al crear un plan de acción eliges a su responsable de esta lista.',
      'La columna Planes dice cuántos planes tiene asignados cada uno.'] },
    'Procesos': { para: 'Definir qué se audita, con qué frecuencia y quién lo hace.', pasos: [
      'Toca "Agregar proceso" o usa "Carga masiva" para subir varios desde Excel.',
      'Define área, frecuencia (semanal, mensual, trimestral...), nivel de riesgo, países y el auditor de cada país.',
      'Con esta información se genera el plan de trabajo de cada mes.'] },
    'Cierre Mensual': { para: 'Llevar el checklist del cierre contable de cada mes.', pasos: [
      'Arriba elige el país, la empresa y el mes.',
      'Cambia el estado de cada actividad (Pendiente o Completado) y escribe observaciones si hace falta.',
      'Usa los filtros por categoría, responsable o semáforo, y "Descargar PDF" para compartirlo.'] },
    'Empresas': { para: 'Manejar varias empresas por país, cada una con su propio catálogo de cierre.', pasos: [
      'Toca "Agregar empresa", escribe el nombre y elige el país.',
      'Luego ve a Catálogo de Cierre y elige esa empresa para cargar sus actividades.',
      'En Cierre Mensual ya podrás elegirla para trabajar su checklist.'] },
    'Catálogo de Cierre': { para: 'Definir las actividades que se revisan en cada cierre mensual.', pasos: [
      'Elige el país (y la empresa si tiene) para ver su catálogo.',
      'Toca "Agregar actividad" o "Cargar Excel" para subir varias de una vez.',
      'En "Vista matriz" defines quién es el responsable de cada actividad en cada país.'] },
    'Hallazgos': { para: 'Registrar y dar seguimiento a lo que se encuentra en la auditoría.', pasos: [
      'Toca "Nuevo hallazgo" y llena las 5 C: condición, criterio, causa, efecto y recomendación.',
      'Busca o filtra por riesgo y estado para encontrar lo que necesitas.',
      'Los íconos de cada fila sirven para editar, comentar, sacar el PDF, abrir el correo en Outlook y aprobar.'] },
    'Plan de Acción': { para: 'Dar seguimiento a lo que cada responsable se comprometió a corregir.', pasos: [
      'Toca "Nuevo plan", elige el hallazgo, el responsable y la fecha límite.',
      'Con el lápiz actualizas el avance (%) y el estado, y adjuntas la evidencia.',
      'Las fechas en rojo están vencidas; si se necesita más tiempo, pide una prórroga en Control, Prórrogas.'] },
    'Plan de Trabajo': { para: 'Planificar y registrar las revisiones de cada mes.', pasos: [
      'Arriba elige el mes, el auditor y el país.',
      'El administrador toca "Generar plan del mes" para crear las actividades según los procesos.',
      'En cada actividad cambia el estado a Cumplido, escribe la observación, sube la evidencia y usa "Redactar" para armar el informe.'] },
    'Reportes': { para: 'Descargar la información en Excel, PDF o PowerPoint.', pasos: [
      'Las tarjetas de arriba descargan hallazgos, planes o todo junto en Excel.',
      'En "Reporte Plan de Trabajo" elige mes, auditores y país.',
      'Descárgalo en Excel, PDF o PowerPoint para presentarlo.'] },
    'Informes PDF': { para: 'Generar informes formales listos para gerencia.', pasos: [
      'Elige el mes y, si quieres, un auditor o un país.',
      'Escoge el informe: de hallazgos, de plan de trabajo o el ejecutivo completo.',
      'Toca "Descargar PDF". Abajo ves una vista previa de las cifras.'] },
    'Reporte de Avance': { para: 'Ver cómo va el cierre mensual en la región.', pasos: [
      'Elige el mes, el país y la empresa.',
      'Arriba ves el avance regional y abajo el avance por país y por responsable.',
      'Verde es 80% o más, amarillo de 50% a 79% y rojo menos de 50%.'] },
    'Indicadores por área': { para: 'Comparar cómo va cada área.', pasos: [
      'Filtra por país, auditor o fechas.',
      'Revisa hallazgos abiertos por riesgo y el cumplimiento de planes de cada área.',
      'Toca un área para abrir su expediente, o descarga PDF, PowerPoint para junta o Excel.'] },
    'Expediente por área': { para: 'Ver toda la historia de un área en un solo lugar.', pasos: [
      'Elige el área.',
      'Revisa sus hallazgos, planes de acción, prórrogas y reincidencias.',
      'Descárgalo para llevarlo a una reunión con el área.'] },
    'Prórrogas': { para: 'Controlar los cambios de fecha de los planes de acción.', pasos: [
      'Solicita una nueva fecha para un plan explicando el motivo.',
      'El administrador la aprueba o la rechaza.',
      'Todo queda en el historial, así se sabe cuántas veces se movió cada plan.'] },
    'Reincidencias': { para: 'Detectar problemas que se repiten.', pasos: [
      'La app sugiere hallazgos que se parecen a otros anteriores de la misma área.',
      'Revisa cada sugerencia y márcala como reincidente o descártala.',
      'Abajo queda la lista de reincidencias ya confirmadas.'] },
    'Informes congelados': { para: 'Guardar una foto fija de las cifras de cada mes.', pasos: [
      'El día 1 de cada mes se guarda automáticamente la foto del mes anterior.',
      'Cada foto tiene una huella para comprobar que nadie la cambió.',
      'Descarga el PDF de cualquier mes: siempre saldrá con las mismas cifras.'] },
    'Matriz de riesgos': { para: 'Decidir qué auditar primero según el riesgo.', pasos: [
      'Califica cada proceso de 1 a 5 en probabilidad y en impacto.',
      'El mapa de calor muestra qué procesos son críticos, altos, medios o bajos.',
      'Con eso se arma el borrador del plan anual: lo crítico se audita más seguido.'] }
  };
  var GENERAL = { para: 'Moverte por la app.', pasos: [
    'Toca un ícono de la barra azul de la izquierda para ver las opciones de esa sección.',
    'Elige la pantalla en el panel blanco.',
    'Toca "?" en cualquier pantalla para ver cómo se usa.'] };

  function pantallaActual() {
    if (document.body.classList.contains('ci-pag-abierta')) {
      var a = document.querySelector('#ci-menu .ci-it.ci-act');
      if (a) return a.textContent.trim();
    }
    var t = document.querySelector('#root header .ci-hd-tit strong') || document.querySelector('#root header strong');
    return t ? t.textContent.trim() : '';
  }

  function abrir() {
    var nom = pantallaActual();
    CI.yo().then(function (u) {
      var g = G[nom] || GENERAL;
      if (g.admin || g.auditor || g.area) g = g[(u && u.rol) || 'admin'] || g.admin;
      var lista = el('ol', { 'class': 'gu-pasos' }, g.pasos.map(function (p, i) {
        return el('li', {}, [el('span', { 'class': 'gu-n', text: String(i + 1) }), el('span', { text: p })]);
      }));
      CI.modal({
        titulo: G[nom] ? 'Cómo usar ' + nom : 'Cómo usar la app',
        icono: 'ti-help-circle', color: '#1d4ed8',
        contenido: [el('p', { 'class': 'gu-para', text: g.para }), lista],
        botones: [{ texto: 'Entendido', clase: 'p' }]
      });
    });
  }

  function estilos() {
    if (document.getElementById('gu-css')) return;
    var s = document.createElement('style');
    s.id = 'gu-css';
    s.textContent =
      '#gu-btn{width:36px;height:36px;border-radius:9px;border:1px solid #d5dce6;background:#fff;color:#475569;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 1px 2px rgba(15,23,42,.05);font-family:inherit}' +
      '#gu-btn:hover{color:#1d4ed8;border-color:#bfd0fb;background:#f5f8ff}' +
      '#gu-btn i{font-size:18px}' +
      '.gu-para{margin:0;color:#475569;font-size:13.5px}' +
      '.gu-pasos{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}' +
      '.gu-pasos li{display:flex;gap:12px;align-items:flex-start;background:#f8fafc;border:1px solid #e6eaf0;border-radius:12px;padding:12px 14px;font-size:13.5px;line-height:1.5;color:#0f172a}' +
      '.gu-n{flex-shrink:0;width:26px;height:26px;border-radius:50%;background:#eff4ff;color:#1d4ed8;font-weight:700;font-size:13px;display:inline-flex;align-items:center;justify-content:center}';
    document.head.appendChild(s);
  }

  function poner() {
    var barra = CI.barraSuperior();
    if (!barra || !CI.token()) { var v = document.getElementById('gu-btn'); if (v && !CI.token()) v.remove(); return; }
    var b = document.getElementById('gu-btn');
    if (b && b.parentNode === barra) return;
    if (b) b.remove();
    estilos();
    b = el('button', { id: 'gu-btn', type: 'button', title: 'Cómo usar esta pantalla', 'aria-label': 'Ayuda: cómo usar esta pantalla', onclick: abrir }, [el('i', { 'class': 'ti ti-help' })]);
    barra.insertBefore(b, barra.firstChild);
  }
  setInterval(poner, 1500);
  CI.alCambiarSesion(poner);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'F1') { e.preventDefault(); if (CI.token()) abrir(); }
  });
})();
