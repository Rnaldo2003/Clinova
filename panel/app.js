/* ============================================================
   Clinnova · núcleo del panel web
   - Cliente de la API (con el token de sesión)
   - Navegación por secciones (#/pacientes, #/agenda/2026-11-23 …)
   - Utilidades de interfaz: modales, avisos, formatos de fecha…
   Cada sección vive en panel/views/<nombre>.js y se registra con C.vista()
   ============================================================ */
const C = (() => {
  // Servido por la API (también por un enlace público o desde el celular) usa la misma dirección;
  // abierto como archivo o desde otro servidor de esta computadora, apunta a localhost:4000.
  const API = location.protocol === 'file:' || (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && location.port !== '4000')
    ? 'http://localhost:4000/api' : '/api';

  const almacen = (() => {
    try { return localStorage.getItem('clinnova_token') ? localStorage : sessionStorage; } catch (_) { return null; }
  })();
  let TOKEN = almacen ? almacen.getItem('clinnova_token') : null;
  // Al cambiar la contraseña la API entrega un token nuevo
  function guardarToken(t) {
    if (!t) return;
    TOKEN = t;
    try { almacen.setItem('clinnova_token', t); } catch (_) {}
  }
  const REGLA_CLAVE = 'Mínimo 8 caracteres, con letras y números';

  const $ = (sel, raiz = document) => raiz.querySelector(sel);
  const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

  /* ---------------- Sesión ---------------- */
  function salir() {
    try {
      ['clinnova_token', 'clinnova_user'].forEach((k) => { localStorage.removeItem(k); sessionStorage.removeItem(k); });
    } catch (_) {}
    location.replace('login.html');
  }

  /* ---------------- API ---------------- */
  // archivo: se envía tal cual (subidas). comoArchivo: la respuesta es un archivo, no JSON
  async function api(ruta, { method = 'GET', body, archivo, comoArchivo } = {}) {
    let r;
    try {
      r = await fetch(API + ruta, {
        method,
        headers: { 'Content-Type': archivo ? 'application/octet-stream' : 'application/json', Authorization: 'Bearer ' + TOKEN },
        body: archivo || (body === undefined ? undefined : JSON.stringify(body)),
      });
    } catch (_) {
      throw new Error('No se pudo conectar con el servidor. ¿Está corriendo la API?');
    }
    if (r.status === 401) { salir(); throw new Error('Tu sesión venció'); }
    if (comoArchivo && r.ok) return r.blob();
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (data.codigo === 'CAMBIAR_PASSWORD') pantallaCambio();
      const e = new Error(data.error || 'Error ' + r.status);
      e.status = r.status;
      throw e;
    }
    return data;
  }

  /* ---------------- Usuario y permisos ---------------- */
  const yo = { id: null, nombre: '', rol: '', especialidad: null };
  const es = (...roles) => roles.includes(yo.rol);
  // Misma tabla que backend/permisos.js (aquí solo sirve para ocultar lo que la API rechazaría)
  const rolEn = (...roles) => () => es('superadmin', 'admin', ...roles);
  const permisos = {
    clinico: rolEn('medico'),                          // crear consultas y recetas
    signos: rolEn('medico', 'enfermeria'),
    admin: rolEn(),
    clinicoVer: rolEn('medico', 'enfermeria'),
    pacientesEditar: rolEn('medico', 'enfermeria', 'recepcion'),
    pacientesBaja: rolEn(),
    citas: rolEn('medico', 'enfermeria', 'recepcion'),
    mensajes: rolEn('medico', 'enfermeria', 'recepcion'),
    inventario: rolEn('enfermeria'),
    portal: rolEn('medico', 'recepcion'),
    labVer: rolEn('medico', 'enfermeria', 'laboratorio'),
    labOrdenar: rolEn('medico'),
    labResultados: rolEn('laboratorio'),
    segVer: rolEn('medico', 'enfermeria', 'recepcion'),
    segCrear: rolEn('medico', 'enfermeria'),
    cobros: rolEn('recepcion'),
    cobrosAnular: rolEn(),
    reportes: rolEn('medico'),
    ingresos: rolEn(),
    docs: rolEn('medico', 'enfermeria', 'laboratorio'),
    docsCompartir: rolEn('medico'),
    certEmitir: rolEn('medico'),
    recordatorios: rolEn('recepcion'),
    ajustes: rolEn(),
    plantillas: rolEn('medico'),
  };

  let _catalogos = null;
  async function catalogos() {
    if (!_catalogos) _catalogos = await api('/catalogos');
    return _catalogos;
  }
  const refrescarCatalogos = () => { _catalogos = null; }; // tras cambiar servicios, especialidades o usuarios

  // Nombre de la clínica al pie del menú
  async function pintarClinica() {
    try {
      const c = await api('/ajustes/clinica');
      $('#clinNombre').textContent = c.nombre;
      $('#clinCiudad').textContent = c.ciudad || '';
    } catch (_) {}
  }

  /* ---------------- Formatos ---------------- */
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const iniciales = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  const COLORES = ['i-blue', 'i-green', 'i-amber', 'i-purple', 'i-red'];
  const colorDe = (s) => COLORES[[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORES.length];
  const avatar = (nombre, extra = '') => `<span class="av ${colorDe(nombre)}" ${extra}>${esc(iniciales(nombre))}</span>`;

  const hoyISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  // Convierte "2026-11-23" o "2026-11-23 10:00:00" o ISO a Date local sin desfases de zona horaria
  function aFecha(v) {
    if (!v) return null;
    if (v instanceof Date) return v;
    const s = String(v);
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    return new Date(s);
  }
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const fecha = (v) => { const d = aFecha(v); return d && !isNaN(d) ? `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}` : '—'; };
  const fechaLarga = (v) => {
    const d = aFecha(v);
    if (!d) return '—';
    const t = d.toLocaleDateString('es-HN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  const hora = (v) => {
    if (!v) return '—';
    const s = String(v);
    if (/^\d{2}:\d{2}/.test(s)) return s.slice(0, 5);
    const d = aFecha(s);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  const fechaHora = (v) => `${fecha(v)}, ${hora(v)}`;
  function hace(v) {
    const d = aFecha(v); if (!d) return '';
    const s = (Date.now() - d.getTime()) / 1000;
    if (s < 60) return 'ahora';
    if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
    if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
    if (s < 172800) return 'ayer';
    return fecha(d);
  }
  const ROLES = { superadmin: 'Superadmin', admin: 'Administrador', medico: 'Médico', enfermeria: 'Enfermería', recepcion: 'Recepción', laboratorio: 'Laboratorio' };
  const rolNombre = (r) => ROLES[r] || r;

  const ESTADO_CLASE = {
    Pendiente: 'b-grey', Confirmada: 'b-blue', 'En espera': 'b-amber', 'En consulta': 'b-purple',
    Atendida: 'b-green', Cancelada: 'b-red', 'No asistio': 'b-red',
  };
  const estadoTexto = (e) => (e === 'No asistio' ? 'No asistió' : e);
  const badgeEstado = (e) => `<span class="badge ${ESTADO_CLASE[e] || 'b-grey'}">${esc(estadoTexto(e))}</span>`;

  /* ---------------- Interfaz ---------------- */
  const icono = (id, extra = '') => `<svg class="ic" ${extra}><use href="#${id}"/></svg>`;
  const vacio = (titulo, texto = '', ic = 'i-search') =>
    `<div class="empty">${icono(ic)}<b>${esc(titulo)}</b>${esc(texto)}</div>`;
  const cargando = () => '<div class="loading">Cargando…</div>';

  function aviso(texto, tipo = 'ok') {
    const t = document.createElement('div');
    t.className = 'toast ' + tipo;
    t.innerHTML = icono(tipo === 'bad' ? 'i-alert' : 'i-check') + esc(texto);
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), tipo === 'bad' ? 5000 : 3000);
  }
  const fallo = (e) => aviso(e.message || String(e), 'bad');

  // Abre un modal. Devuelve { el, cerrar }. Cierra con Esc, la X o el fondo.
  function modal({ titulo, cuerpo, pie = '', tam = '', alAbrir }) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal ${tam}" role="dialog" aria-modal="true">
        <div class="mh"><h2>${esc(titulo)}</h2><button class="ibtn" data-x aria-label="Cerrar">${icono('i-x')}</button></div>
        <div class="mb">${cuerpo}</div>${pie ? `<div class="mf">${pie}</div>` : ''}</div>`;
    document.body.appendChild(bg);
    const cerrar = () => { bg.remove(); document.removeEventListener('keydown', esc_); };
    const esc_ = (e) => { if (e.key === 'Escape') cerrar(); };
    document.addEventListener('keydown', esc_);
    bg.addEventListener('mousedown', (e) => { if (e.target === bg) cerrar(); });
    $$('[data-x]', bg).forEach((b) => b.addEventListener('click', cerrar));
    const m = { el: bg, cerrar };
    if (alAbrir) alAbrir(m);
    const primero = bg.querySelector('input:not([type=hidden]),select,textarea');
    if (primero) setTimeout(() => primero.focus(), 30);
    return m;
  }

  function confirmar(texto, { si = 'Sí, continuar', peligro = false } = {}) {
    return new Promise((ok) => {
      const m = modal({
        titulo: 'Confirmar', tam: 'sm', cuerpo: `<p style="margin:0;font-size:14px">${esc(texto)}</p>`,
        pie: `<button class="btn" data-x>Cancelar</button><button class="btn ${peligro ? 'dan' : 'pri'}" data-si>${esc(si)}</button>`,
      });
      m.el.querySelector('[data-si]').addEventListener('click', () => { m.cerrar(); ok(true); });
      m.el.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => ok(false)));
    });
  }

  // Formulario en modal: arma el HTML, valida y envía. guardar(datos) debe lanzar error si falla.
  function formulario({ titulo, campos, valores = {}, tam = '', textoBoton = 'Guardar', guardar, alAbrir }) {
    const html = campos.map((c) => campoHTML(c, valores[c.n])).join('');
    const m = modal({
      titulo, tam,
      cuerpo: `<div class="err" hidden></div><form class="form" novalidate>${html}<button type="submit" hidden></button></form>`,
      pie: `<button class="btn" data-x>Cancelar</button><button class="btn pri" data-ok>${icono('i-check')}${esc(textoBoton)}</button>`,
      alAbrir,
    });
    const form = m.el.querySelector('form');
    const errBox = m.el.querySelector('.err');
    const boton = m.el.querySelector('[data-ok]');
    async function enviar(e) {
      if (e) e.preventDefault();
      if (boton.disabled) return; // ya se está guardando: otro Enter no debe repetirlo
      errBox.hidden = true;
      const datos = leerForm(form);
      const falta = campos.find((c) => c.req && (datos[c.n] === null || datos[c.n] === ''));
      if (falta) { errBox.textContent = `"${falta.l}" es obligatorio`; errBox.hidden = false; return; }
      boton.disabled = true;
      try { await guardar(datos, m); m.cerrar(); }
      catch (err) { errBox.textContent = err.message; errBox.hidden = false; }
      finally { boton.disabled = false; }
    }
    form.addEventListener('submit', enviar);
    boton.addEventListener('click', enviar);
    return m;
  }

  // Tipos de campo: text, email, tel, date, time, number, textarea, select, sec (subtítulo), password
  function campoHTML(c, valor) {
    if (c.t === 'sec') return `<div class="fsec">${esc(c.l)}</div>`;
    const v = valor ?? c.v ?? '';
    const cls = c.full || c.t === 'textarea' ? 'fld full' : 'fld';
    const req = c.req ? ' <span class="req">*</span>' : '';
    const attrs = `name="${c.n}" id="f_${c.n}" ${c.ph ? `placeholder="${esc(c.ph)}"` : ''} ${c.min !== undefined ? `min="${c.min}"` : ''} ${c.step ? `step="${c.step}"` : ''} ${c.dis ? 'disabled' : ''}`;
    let control;
    if (c.t === 'textarea') control = `<textarea class="inp" ${attrs}>${esc(v)}</textarea>`;
    else if (c.t === 'select') {
      const ops = (c.ops || []).map((o) => {
        const [val, txt] = Array.isArray(o) ? o : [o, o];
        return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(txt)}</option>`;
      }).join('');
      control = `<select class="inp" ${attrs}>${c.vacio !== undefined ? `<option value="">${esc(c.vacio)}</option>` : ''}${ops}</select>`;
    } else control = `<input class="inp" type="${c.t || 'text'}" value="${esc(v)}" ${attrs}>`;
    return `<div class="${cls}"><label for="f_${c.n}">${esc(c.l)}${req}</label>${control}${c.hint ? `<div class="hint">${esc(c.hint)}</div>` : ''}</div>`;
  }

  function leerForm(form) {
    const datos = {};
    $$('[name]', form).forEach((el) => {
      if (el.disabled) return;
      const v = el.value.trim();
      datos[el.name] = v === '' ? null : el.type === 'number' ? Number(v) : v;
    });
    return datos;
  }

  // Selector de paciente con búsqueda (para formularios). Devuelve HTML; usar con montarBuscaPaciente
  const buscaPacienteHTML = (n = 'paciente_id', etiqueta = 'Paciente') => `
    <div class="fld full"><label>${esc(etiqueta)} <span class="req">*</span></label>
      <div class="sbox">${icono('i-search')}<input class="inp" data-bp placeholder="Escribe nombre o expediente…" autocomplete="off"></div>
      <input type="hidden" name="${n}"><div class="sres" data-bpr style="position:relative;top:4px"></div></div>`;
  function montarBuscaPaciente(raiz, inicial) {
    const inp = raiz.querySelector('[data-bp]');
    const hid = inp.closest('.fld').querySelector('input[type=hidden]');
    const res = raiz.querySelector('[data-bpr]');
    if (inicial) { inp.value = inicial.nombre; hid.value = inicial.id; }
    let t;
    inp.addEventListener('input', () => {
      hid.value = '';
      clearTimeout(t);
      const q = inp.value.trim();
      if (q.length < 2) { res.classList.remove('open'); return; }
      t = setTimeout(async () => {
        const lista = await api('/pacientes?q=' + encodeURIComponent(q)).catch(() => []);
        res.innerHTML = lista.slice(0, 7).map((p) =>
          `<a href="#" data-id="${p.id}" data-n="${esc(p.nombres + ' ' + p.apellidos)}">${avatar(p.nombres + ' ' + p.apellidos)}<span><b>${esc(p.nombres + ' ' + p.apellidos)}</b><br><span class="sub">${esc(p.expediente_no || '')} · ${p.edad ?? '—'} años</span></span></a>`
        ).join('') || '<div class="empty" style="padding:14px">Sin resultados</div>';
        res.classList.add('open');
      }, 220);
    });
    res.addEventListener('click', (e) => {
      const a = e.target.closest('a'); if (!a) return;
      e.preventDefault();
      inp.value = a.dataset.n; hid.value = a.dataset.id;
      res.classList.remove('open');
      hid.dispatchEvent(new Event('change'));
    });
  }

  /* ---------------- Navegación ---------------- */
  const vistas = {};
  function vista(clave, def) { vistas[clave] = def; }
  const ir = (ruta) => { location.hash = '#/' + ruta; };
  let rutaActual = '';

  async function mostrar() {
    const partes = (location.hash.replace(/^#\/?/, '') || 'inicio').split('/');
    const clave = vistas[partes[0]] ? partes[0] : 'inicio';
    rutaActual = location.hash;
    $$('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.key === clave));
    $('#app').classList.remove('open');
    const v = vistas[clave];
    document.title = `${v.titulo} · Clinnova`;
    if (v.permiso && !permisos[v.permiso]()) {
      $('#view').innerHTML = vacio('Tu rol no tiene acceso a esta sección', '', 'i-lock');
      return;
    }
    document.title = `${v.titulo} · Clinnova`;
    const el = $('#view');
    el.innerHTML = cargando();
    window.scrollTo(0, 0);
    try { await v.render(el, partes.slice(1).map(decodeURIComponent)); }
    catch (e) {
      el.innerHTML = vacio('No se pudo cargar esta sección', e.message, 'i-alert');
    }
  }
  const recargar = () => mostrar();

  /* ---------------- Barra superior ---------------- */
  function barraSuperior() {
    // Menú del usuario
    const meWrap = $('#meWrap');
    $('#meBtn').addEventListener('click', (e) => { e.stopPropagation(); meWrap.classList.toggle('open'); $('#nwrap').classList.remove('open'); });
    $('#logoutBtn').addEventListener('click', salir);
    $('#profileBtn').addEventListener('click', () => { meWrap.classList.remove('open'); ir('configuracion'); });
    // Menú móvil
    $('#hamb').addEventListener('click', () => $('#app').classList.toggle('open'));
    $('#scrim').addEventListener('click', () => $('#app').classList.remove('open'));
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#meWrap')) meWrap.classList.remove('open');
      if (!e.target.closest('#nwrap')) $('#nwrap').classList.remove('open');
      if (!e.target.closest('#gsearch')) $('#sres').classList.remove('open');
    });

    // Búsqueda global de pacientes
    const inp = $('#searchInput'), res = $('#sres');
    let t;
    inp.addEventListener('input', () => {
      clearTimeout(t);
      const q = inp.value.trim();
      if (q.length < 2) { res.classList.remove('open'); return; }
      t = setTimeout(async () => {
        const lista = await api('/pacientes?q=' + encodeURIComponent(q)).catch(() => []);
        res.innerHTML = lista.slice(0, 8).map((p) =>
          `<a href="#/expediente/${p.id}">${avatar(p.nombres + ' ' + p.apellidos)}<span><b>${esc(p.nombres + ' ' + p.apellidos)}</b> <span class="sub">${esc(p.expediente_no || '')} · ${p.edad ?? '—'} años</span></span></a>`
        ).join('') || '<div class="empty" style="padding:14px">Sin resultados</div>';
        res.classList.add('open');
      }, 220);
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { const a = res.querySelector('a'); if (a) { location.hash = a.getAttribute('href'); res.classList.remove('open'); inp.value = ''; } }
      if (e.key === 'Escape') { res.classList.remove('open'); inp.blur(); }
    });
    res.addEventListener('click', () => { res.classList.remove('open'); inp.value = ''; });
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); inp.focus(); }
    });

    // Notificaciones
    $('#nbtn').addEventListener('click', (e) => {
      e.stopPropagation();
      const w = $('#nwrap'); w.classList.toggle('open'); meWrap.classList.remove('open');
      if (w.classList.contains('open')) cargarNotificaciones();
    });
    $('#nreadall').addEventListener('click', async () => {
      await api('/notificaciones/leer-todas', { method: 'PATCH' }).catch(fallo);
      cargarNotificaciones(); contadores();
    });
    $('#nlist').addEventListener('click', async (e) => {
      const it = e.target.closest('.nitem'); if (!it) return;
      if (it.classList.contains('nueva')) api(`/notificaciones/${it.dataset.id}/leida`, { method: 'PATCH' }).then(contadores).catch(() => {});
      $('#nwrap').classList.remove('open');
      if (it.dataset.go) location.hash = it.dataset.go;
    });
  }

  const ICONO_NOTI = { Cita: ['i-cal', 'i-blue'], Mensaje: ['i-msg', 'i-purple'], Inventario: ['i-box', 'i-amber'], Resultado: ['i-flask', 'i-green'], Seguimiento: ['i-follow', 'i-red'], Tarea: ['i-clip', 'i-blue'], Documento: ['i-doc', 'i-blue'] };
  function destinoNoti(n) {
    const d = n.datos || {};
    if (n.tipo === 'Mensaje' && d.paciente_id) return `#/mensajes/${d.paciente_id}`;
    if (n.tipo === 'Inventario') return '#/inventario';
    if (d.orden_id) return `#/laboratorio/ver/${d.orden_id}`;
    if (n.tipo === 'Cita') return '#/agenda';
    if (n.tipo === 'Seguimiento') return '#/seguimientos';
    if (d.paciente_id) return `#/expediente/${d.paciente_id}`;
    return '';
  }
  async function cargarNotificaciones() {
    const box = $('#nlist');
    box.innerHTML = cargando();
    try {
      const lista = await api('/notificaciones?limite=30');
      box.innerHTML = lista.map((n) => {
        const [ic, col] = ICONO_NOTI[n.tipo] || ['i-bell', 'i-blue'];
        return `<div class="nitem ${n.leida ? '' : 'nueva'}" data-id="${n._id}" data-go="${destinoNoti(n)}">
          <div class="ni ${col}">${icono(ic)}</div>
          <div><b>${esc(n.titulo)}</b><p>${esc(n.descripcion || '')}</p><time>${hace(n.creado_en)}</time></div></div>`;
      }).join('') || vacio('Sin notificaciones', '', 'i-bell');
    } catch (e) {
      box.innerHTML = vacio('Notificaciones no disponibles', e.status === 503 ? 'MongoDB no está corriendo.' : e.message, 'i-bell');
    }
  }

  function ponerContador(sel, n) {
    const el = $(sel); if (!el) return;
    el.textContent = n > 99 ? '99+' : n;
    el.hidden = !n;
  }
  async function contadores() {
    const [n, r] = await Promise.all([
      api('/notificaciones/conteo').catch(() => ({ no_leidas: 0 })),
      api('/dashboard/resumen').catch(() => ({ mensajes: 0 })),
    ]);
    ponerContador('#ncount', n.no_leidas);
    ponerContador('#mcount', r.mensajes);
    ponerContador('#navMsgCount', r.mensajes);
  }

  // Copia el título de cada columna en sus celdas: en celular la tabla se muestra como tarjetas
  function etiquetarTablas() {
    $$('table.tbl').forEach((t) => {
      const titulos = $$('thead th', t).map((th) => th.textContent.trim());
      $$('tbody tr', t).forEach((tr) => [...tr.children].forEach((td, i) => {
        if (i > 0 && !td.hasAttribute('data-l')) td.setAttribute('data-l', titulos[i] || '');
      }));
    });
  }

  /* ---------------- Exportar a Excel (CSV) ---------------- */
  function celdaCSV(v) {
    let s = String(v ?? '');
    // Excel ejecuta como fórmula lo que empieza con = @ + - ; se neutraliza, sin tocar teléfonos ni números
    if (/^[=@\t\r]/.test(s) || (/^[+-]/.test(s) && !/^[+-][\d\s().-]*$/.test(s))) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  // columnas: [['Título', (fila) => valor]]
  function exportarCSV(nombre, columnas, filas, fechaArchivo = hoyISO()) {
    if (!filas.length) return aviso('No hay datos para exportar', 'bad');
    const texto = [columnas.map((c) => c[0]), ...filas.map((f) => columnas.map((c) => c[1](f)))]
      .map((fila) => fila.map(celdaCSV).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + texto], { type: 'text/csv;charset=utf-8' }));
    a.download = `${nombre}-${fechaArchivo}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    aviso(`${filas.length} filas exportadas`);
  }

  /* ---------------- Cambio obligatorio de contraseña ---------------- */
  // No se puede cerrar: la API no responde nada más hasta que se cambie
  function pantallaCambio() {
    if ($('#cambioClave')) return;
    $$('.modal-bg').forEach((x) => x.remove());
    const campos = [
      { n: 'actual', l: 'Contraseña actual', t: 'password', full: true },
      { n: 'nueva', l: 'Nueva contraseña', t: 'password', full: true, hint: REGLA_CLAVE },
      { n: 'repetir', l: 'Repite la nueva contraseña', t: 'password', full: true },
    ];
    const bg = document.createElement('div');
    bg.className = 'modal-bg fija'; bg.id = 'cambioClave';
    bg.innerHTML = `<div class="modal sm" role="dialog" aria-modal="true">
        <div class="mh"><h2>Cambia tu contraseña</h2></div>
        <div class="mb"><p class="sub" style="margin:0 0 12px">Tu contraseña es temporal o fácil de adivinar. Crea una nueva para continuar.</p>
          <div class="err" hidden></div><form class="form" novalidate>${campos.map((c) => campoHTML(c)).join('')}<button type="submit" hidden></button></form></div>
        <div class="mf"><button class="btn" data-fuera>${icono('i-logout')}Cerrar sesión</button><button class="btn pri" data-ok>${icono('i-check')}Cambiar contraseña</button></div></div>`;
    document.body.appendChild(bg);
    const form = bg.querySelector('form'), err = bg.querySelector('.err'), boton = bg.querySelector('[data-ok]');
    const error = (t) => { err.textContent = t; err.hidden = false; };
    async function enviar(e) {
      e.preventDefault();
      if (boton.disabled) return;
      err.hidden = true;
      const [actual, nueva, repetir] = ['actual', 'nueva', 'repetir'].map((n) => form.elements[n].value);
      if (!actual || !nueva) return error('Completa los tres campos');
      if (nueva !== repetir) return error('Las contraseñas nuevas no coinciden');
      boton.disabled = true;
      try {
        guardarToken((await api('/auth/password', { method: 'PATCH', body: { actual, nueva } })).token);
        location.reload();
      } catch (x) { error(x.message); boton.disabled = false; }
    }
    form.addEventListener('submit', enviar);
    boton.addEventListener('click', enviar);
    bg.querySelector('[data-fuera]').addEventListener('click', salir);
    setTimeout(() => form.elements.actual.focus(), 30);
  }

  /* ---------------- Arranque ---------------- */
  async function iniciar() {
    if (!TOKEN) return salir();
    barraSuperior();
    new MutationObserver(etiquetarTablas).observe(document.body, { childList: true, subtree: true });
    try {
      Object.assign(yo, await api('/auth/me'));
    } catch (e) {
      $('#view').innerHTML = vacio('No se pudo conectar con el servidor', e.message, 'i-alert');
      return;
    }
    const titulo = yo.rol === 'medico' ? 'Dr. ' + yo.nombre : yo.nombre;
    $('#meName').textContent = titulo;
    $('#meRole').textContent = yo.especialidad || rolNombre(yo.rol);
    $('#meAv').textContent = iniciales(yo.nombre);
    if (yo.debe_cambiar_password) { $('#view').innerHTML = ''; return pantallaCambio(); }
    // El menú solo muestra las secciones que el rol puede usar
    $$('#nav a[data-permiso]').forEach((a) => { a.hidden = !permisos[a.dataset.permiso](); });
    if (!permisos.mensajes()) $$('a[href="#/mensajes"]').forEach((a) => { a.hidden = true; });
    window.addEventListener('hashchange', mostrar);
    mostrar();
    contadores();
    pintarClinica();
    setInterval(contadores, 30000);
  }

  return {
    api, yo, es, permisos, catalogos, salir,
    $, $$, esc, iniciales, avatar, colorDe, icono, vacio, cargando, aviso, fallo,
    modal, confirmar, formulario, leerForm, campoHTML, buscaPacienteHTML, montarBuscaPaciente,
    hoyISO, aFecha, fecha, fechaLarga, hora, fechaHora, hace, rolNombre, badgeEstado, estadoTexto, ESTADO_CLASE,
    vista, ir, recargar, contadores, iniciar, exportarCSV, guardarToken, REGLA_CLAVE, refrescarCatalogos, pintarClinica,
    get rutaActual() { return rutaActual; },
  };
})();
