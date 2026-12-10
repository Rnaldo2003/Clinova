/* Clinnova Móvil — SPA sin dependencias (HTML + CSS + JS).
   Navegación por hash: #/login #/inicio #/agenda #/pacientes #/paciente/ID #/mensajes #/chat/ID #/perfil
   El login usa la API real y las pantallas muestran los datos de la base.
   Si la API no está disponible lo avisa y ofrece el modo demo, con datos de ejemplo (los de clinnova.sql). */

// Servido por la API (también por un enlace público o desde el celular) usa la misma dirección;
// abierto como archivo o desde otro servidor de esta computadora, apunta a localhost:4000.
const API = location.protocol === 'file:' || (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && location.port !== '4000')
  ? 'http://localhost:4000/api' : '/api';
const $ = (s, el = document) => el.querySelector(s);

/* ---------- Datos de demostración (mismos del clinnova.sql) ---------- */
let MEDICO = { nombre: 'Dr. Carlos López', corto: 'Dr. López', rol: 'Medicina General', colegiatura: 'CM-12345', email: 'carlos.lopez@clinnova.hn', clinica: 'Clínica San Pedro · Tegucigalpa' };
let PACIENTES = [
  { id: 1, exp: 'EXP-0001', nombre: 'Juan Pérez García', nac: '1991-03-10', sexo: 'M', tel: '+504 9900-0001', sangre: 'O+', alergia: 'Ninguna conocida', color: 'info' },
  { id: 2, exp: 'EXP-0002', nombre: 'María López', nac: '1974-06-20', sexo: 'F', tel: '+504 9900-0002', sangre: 'A+', alergia: 'Penicilina', color: 'purple' },
  { id: 3, exp: 'EXP-0003', nombre: 'Carlos Reyes', nac: '1985-01-15', sexo: 'M', tel: '+504 9900-0003', sangre: 'B+', alergia: 'Ninguna conocida', color: 'good' },
  { id: 4, exp: 'EXP-0004', nombre: 'Ana Martínez', nac: '1998-09-05', sexo: 'F', tel: '+504 9900-0004', sangre: 'O-', alergia: 'Polen', color: 'warn' },
  { id: 5, exp: 'EXP-0005', nombre: 'Luis Herrera', nac: '1966-11-30', sexo: 'M', tel: '+504 9900-0005', sangre: 'AB+', alergia: 'Ninguna conocida', color: 'crit' },
  { id: 6, exp: 'EXP-0006', nombre: 'Sofía Ramírez', nac: '1993-07-22', sexo: 'F', tel: '+504 9900-0006', sangre: 'A-', alergia: 'Látex', color: 'info' },
];
let CITAS = [
  { id: 1, pac: 1, hora: '08:00', tipo: 'Consulta general', estado: 'En consulta' },
  { id: 2, pac: 2, hora: '08:30', tipo: 'Control', estado: 'En espera' },
  { id: 3, pac: 3, hora: '09:00', tipo: 'Seguimiento', estado: 'Confirmada' },
  { id: 4, pac: 4, hora: '09:30', tipo: 'Primera consulta', estado: 'Pendiente' },
  { id: 5, pac: 5, hora: '10:00', tipo: 'Control', estado: 'Confirmada' },
  { id: 6, pac: 6, hora: '10:30', tipo: 'Resultado de laboratorio', estado: 'Confirmada' },
];
let HISTORIAL = [
  { f: '12 oct 2026', t: 'Consulta general', n: 'Cuadro gripal leve. Reposo e hidratación.' },
  { f: '03 jul 2026', t: 'Control', n: 'Presión arterial 120/80. Sin cambios.' },
  { f: '21 feb 2026', t: 'Resultado de laboratorio', n: 'Hemograma dentro de parámetros normales.' },
];
let CHATS = {
  2: [{ d: 'in', t: 'Buenos días doctor, ya llegué a la clínica.' }, { d: 'out', t: 'Buen día María, la atiendo en unos minutos.' }],
  4: [{ d: 'in', t: '¿Debo ir en ayunas a la primera consulta?' }],
  5: [{ d: 'in', t: 'Gracias por la receta, doctor.' }, { d: 'out', t: 'Con gusto, cualquier duda me escribe.' }],
};
let NO_LEIDOS = { 4: 1, 2: 1 };

let NOTIS = [
  { titulo: 'María López está en sala de espera', texto: 'Cita de las 08:30', leida: false, ruta: '#/paciente/2' },
  { titulo: 'Nuevo mensaje de Ana Martínez', texto: '¿Debo ir en ayunas?', leida: false, ruta: '#/chat/4' },
];

// Preferencias guardadas en este teléfono
function preferencia(clave, defecto) {
  try { const v = localStorage.getItem('clinnova_movil_' + clave); return v === null ? defecto : v === '1'; } catch { return defecto; }
}
function guardarPreferencia(clave, valor) {
  try { localStorage.setItem('clinnova_movil_' + clave, valor ? '1' : '0'); } catch { /* modo privado */ }
}
const aplicarTema = () => document.body.classList.toggle('oscuro', preferencia('oscuro', false));

/* ---------- Íconos (mismo estilo de línea que el panel web) ---------- */
const P = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 010 6.8M18 14.8c2 .7 3.2 2.4 3.5 5.2"/>',
  msg: '<path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6"/>',
  bell: '<path d="M6 16V11a6 6 0 1112 0v5l1.5 2h-15z"/><path d="M10 21h4"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z"/>',
  file: '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<path d="M5 13l4 4L19 7"/>',
  steth: '<path d="M6 3v6a4 4 0 008 0V3"/><path d="M10 13v2a5 5 0 0010 0v-1"/><circle cx="20" cy="12" r="2"/>',
  send: '<path d="M4 12l16-8-6 16-3-7z"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 118 0v3"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/>',
  logout: '<path d="M10 4H6a2 2 0 00-2 2v12a2 2 0 002 2h4M16 8l4 4-4 4M20 12H9"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  moon: '<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.5M12 17.5v.01"/>',
};
const ic = (n) => `<svg class="ic" viewBox="0 0 24 24">${P[n]}</svg>`;

/* ---------- Utilidades ---------- */
// Los nombres ya llegan escapados (&lt; …): se quitan esos códigos para no usar "&" como inicial
const iniciales = (n) => n.replace(/&(amp|lt|gt|quot|#39);/g, '').split(' ').filter(Boolean).slice(0, 2).map((x) => x[0]).join('').replace(/[<>&"']/g, '');
const edad = (nac) => (nac ? `${Math.floor((Date.now() - new Date(nac)) / 31557600000)} años` : 'Edad no indicada');
const badge = (e) => ({ 'En consulta': 'b-consulta', 'En espera': 'b-espera', Confirmada: 'b-conf', Atendida: 'b-conf' }[e] || 'b-pend');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pac = (id) => PACIENTES.find((p) => p.id === +id);
const avatar = (p, cls = '') => `<div class="pav c-${p.color} ${cls}">${iniciales(p.nombre)}</div>`;
const hoy = () => new Date().toLocaleDateString('es-HN', { weekday: 'long', day: 'numeric', month: 'long' });
let sesion = JSON.parse(sessionStorage.getItem('clinnova_sesion') || 'null');

function toast(msg, icono) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  if (icono) t.insertAdjacentHTML('afterbegin', ic(icono));
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ---------- Datos reales (API) ---------- */
const real = () => Boolean(sesion && sesion.token && !sesion.demo);
const isoDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
let diaSel = isoDia(new Date()); // día que se ve en la Agenda
let yo = null;
let MEDICOS = [];

function cerrarSesion() {
  sessionStorage.removeItem('clinnova_sesion'); sesion = null; yo = null;
  location.hash = '#/login';
}

async function api(ruta, { method = 'GET', body } = {}) {
  let r;
  try {
    r = await fetch(API + ruta, {
      method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sesion.token },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new Error('No se pudo conectar con el servidor'); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) { cerrarSesion(); throw new Error('Tu sesión venció'); }
  if (!r.ok) throw new Error(d.error || 'Error ' + r.status);
  return d;
}

const COLORES = ['info', 'purple', 'good', 'warn', 'crit'];
// Todo texto que viene de la base se escapa aquí, antes de llegar al HTML
const aPaciente = (p) => ({
  id: p.id, exp: esc(p.expediente_no || ''), nombre: esc(p.nombre || `${p.nombres} ${p.apellidos}`),
  nac: p.fecha_nacimiento ? String(p.fecha_nacimiento).slice(0, 10) : null, sexo: p.sexo,
  tel: esc(p.telefono || 'Sin teléfono'), sangre: esc(p.tipo_sangre || '—'),
  alergia: esc(p.alergias || 'Sin registrar'), color: COLORES[p.id % COLORES.length],
});
function ponerPaciente(p) {
  const i = PACIENTES.findIndex((x) => x.id === p.id);
  if (i < 0) PACIENTES.push(p); else PACIENTES[i] = p;
}
const aBurbuja = (m) => ({ d: m.autor.tipo === 'usuario' ? 'out' : 'in', t: esc(m.texto) });

let SEGUIMIENTOS = []; // controles atrasados o de hoy (solo con la API)

async function cargarDatos(ruta, arg) {
  if (!yo) {
    yo = await api('/auth/me');
    if (yo.debe_cambiar_password) return; // no se puede cargar nada más hasta cambiarla
    const clin = await api('/ajustes/clinica').catch(() => null);
    const partes = yo.nombre.split(' ');
    MEDICO = {
      nombre: esc((yo.rol === 'medico' ? 'Dr. ' : '') + yo.nombre),
      corto: esc(yo.rol === 'medico' ? 'Dr. ' + partes[partes.length - 1] : partes[0]),
      rol: esc(yo.especialidad || yo.rol), colegiatura: '', email: esc(yo.email), clinica: esc(clin ? [clin.nombre, clin.ciudad].filter(Boolean).join(' · ') : 'Clinnova'),
    };
  }
  if (yo.debe_cambiar_password) return;
  const dia = ['agenda', 'cita', 'nuevacita'].includes(ruta) ? diaSel : isoDia(new Date());
  if (ruta === 'nuevacita') MEDICOS = (await api('/catalogos')).medicos;
  const filtroMedico = yo.rol === 'medico' ? '&medico_id=' + yo.id : '';
  const [pacientes, citas, convs, notis, controles] = await Promise.all([
    api('/pacientes'),
    api(`/citas?fecha=${dia}${filtroMedico}`),
    puedeMensajes() ? api('/mensajes').catch(() => []) : [], // sin MongoDB no hay mensajes, pero lo demás funciona
    api('/notificaciones?limite=30').catch(() => []),
    puedeCitas() ? api('/seguimientos?vencidos=1').catch(() => []) : [], // mismos roles que la agenda; laboratorio no
  ]);
  SEGUIMIENTOS = controles.map((s) => ({ id: s.id, pac: s.paciente_id, nombre: esc(s.paciente), texto: esc(s.descripcion || 'Control'), fecha: s.fecha_programada }));
  NOTIS = notis.map((n) => {
    const d = n.datos || {}, pid = Number(d.paciente_id);
    return { titulo: esc(n.titulo), texto: esc(n.descripcion || ''), leida: n.leida,
      ruta: n.tipo === 'Mensaje' && pid ? '#/chat/' + pid : n.tipo === 'Cita' ? '#/agenda' : '' };
  });
  PACIENTES = pacientes.map(aPaciente);
  CITAS = citas.map((c) => {
    if (!pac(c.paciente_id)) ponerPaciente(aPaciente({ id: c.paciente_id, nombre: c.paciente, expediente_no: c.expediente_no }));
    return { id: c.id, pac: c.paciente_id, hora: String(c.hora_inicio).slice(0, 5), tipo: esc(c.tipo), estado: c.estado };
  });
  CHATS = {}; NO_LEIDOS = {};
  convs.forEach((c) => {
    if (!pac(c.paciente_id)) ponerPaciente(aPaciente({ id: c.paciente_id, nombre: c.paciente }));
    CHATS[c.paciente_id] = [{ d: c.ultimo_autor === 'usuario' ? 'out' : 'in', t: esc(c.ultimo_texto) }];
    if (c.mis_no_leidos) NO_LEIDOS[c.paciente_id] = c.mis_no_leidos;
  });

  const id = Number(arg);
  if (id && (ruta === 'paciente' || ruta === 'chat' || ruta === 'nota')) {
    ponerPaciente(aPaciente(await api('/pacientes/' + id)));
  }
  if (id && ruta === 'paciente') {
    const h = await api(`/pacientes/${id}/historial`);
    HISTORIAL = h.consultas.map((c) => ({
      f: new Date(String(c.fecha).replace(' ', 'T')).toLocaleDateString('es-HN', { day: 'numeric', month: 'short', year: 'numeric' }),
      t: esc(c.diagnostico || c.motivo || 'Consulta'), n: esc(c.indicaciones || c.tratamiento || c.motivo || ''),
    }));
  }
  if (id && ruta === 'chat' && puedeMensajes()) {
    CHATS[id] = (await api('/mensajes/paciente/' + id).catch(() => [])).map(aBurbuja);
    if (NO_LEIDOS[id]) await api(`/mensajes/paciente/${id}/leidos`, { method: 'PATCH' }).catch(() => {});
  }
}
const conRol = (...roles) => !real() || ['superadmin', 'admin', ...roles].includes(yo && yo.rol);
const puedeAtender = () => conRol('medico');
const puedeCitas = () => conRol('medico', 'enfermeria', 'recepcion');
const puedeMensajes = () => conRol('medico', 'enfermeria', 'recepcion');

/* ---------- Barra inferior ---------- */
function tabbar(activa) {
  const t = [['inicio', 'home', 'Inicio'], ['agenda', 'cal', 'Agenda'], ['pacientes', 'users', 'Pacientes'], ['mensajes', 'msg', 'Mensajes'], ['perfil', 'user', 'Perfil']]
    .filter(([r]) => r !== 'mensajes' || puedeMensajes());
  const noLeidos = Object.values(NO_LEIDOS).reduce((a, b) => a + b, 0);
  return `<nav class="tabbar">${t.map(([r, i, l]) =>
    `<a href="#/${r}" class="${activa === r ? 'on' : ''}">${ic(i)}<span>${l}</span>${r === 'mensajes' && noLeidos ? `<i class="pill">${noLeidos}</i>` : ''}</a>`).join('')}</nav>`;
}

/* ---------- Pantallas ---------- */
const V = {};

V.login = () => `
<div class="login">
  <img src="assets/logo.png" alt="Clinnova — Gestión Médica Inteligente">
  <h1>Bienvenido, doctor</h1>
  <p class="sub">Inicia sesión para ver tu agenda y tus pacientes</p>
  <form id="f">
    <div id="err"></div>
    <div class="field"><label>Correo electrónico</label><div class="in">${ic('mail')}<input id="email" type="email" value="carlos.lopez@clinnova.hn" autocomplete="username" required></div></div>
    <div class="field"><label>Contraseña</label><div class="in">${ic('lock')}<input id="pass" type="password" placeholder="••••••••" autocomplete="current-password" required></div></div>
    <button class="btn block" id="go" type="submit" style="margin-top:8px">Iniciar sesión</button>
  </form>
  <div class="hint" id="ofrecer-demo" hidden>¿Solo quieres ver cómo funciona? El modo demo usa pacientes inventados y <b>no guarda nada</b>.
    <button class="btn block ghost" id="demo" type="button" style="margin-top:10px">Entrar en modo demo</button></div>
</div>`;

V.inicio = () => {
  const en = CITAS.filter((c) => c.estado === 'En espera').length;
  const pendientes = ['En espera', 'Confirmada', 'Pendiente'];
  const sig = CITAS.find((c) => c.estado === 'En espera') || CITAS.find((c) => pendientes.includes(c.estado));
  const p = sig && pac(sig.pac);
  return `<div class="screen">
  <div class="hero">
    <div class="row"><div class="avatar">${iniciales(MEDICO.nombre.replace('Dr. ', ''))}</div><a class="iconbtn" href="#/notificaciones" aria-label="Notificaciones">${ic('bell')}${preferencia('avisos', true) && NOTIS.some((n) => !n.leida) ? '<i class="dot"></i>' : ''}</a></div>
    <h1>Hola, ${MEDICO.corto} ${ic('steth')}</h1><p class="fecha">${hoy()}</p>
  </div>
  <div class="stats">
    <div class="stat"><div class="ico c-info">${ic('users')}</div><b>${CITAS.filter((c) => !['Cancelada', 'No asistio'].includes(c.estado)).length}</b><span>Pacientes hoy</span></div>
    <div class="stat"><div class="ico c-warn">${ic('clock')}</div><b>${en}</b><span>En sala de espera</span></div>
    <div class="stat"><div class="ico c-good">${ic('check')}</div><b>${CITAS.filter((c) => c.estado === 'Confirmada').length}</b><span>Confirmadas</span></div>
    ${puedeMensajes() ? `<div class="stat"><div class="ico c-purple">${ic('msg')}</div><b>${Object.values(NO_LEIDOS).reduce((a, b) => a + b, 0)}</b><span>Mensajes nuevos</span></div>`
      : `<div class="stat"><div class="ico c-purple">${ic('file')}</div><b>${CITAS.filter((c) => c.estado === 'Atendida').length}</b><span>Atendidas</span></div>`}
  </div>
  <h2 class="sec">Siguiente paciente</h2>
  ${sig ? `<div class="next">
    <small>${sig.hora} · ${sig.tipo}</small>
    <h3>${p.nombre}</h3>
    <span class="muted" style="color:var(--ink-2)">${edad(p.nac)} · ${p.exp}</span>
    <div style="display:flex;gap:10px;margin-top:12px">
      <a class="btn sm" href="#/paciente/${p.id}">Ver expediente</a>
      <button class="btn sm ghost" data-llamar="${p.id}">${ic('phone')} Llamar</button>
    </div>
  </div>` : '<div class="empty">No quedan pacientes pendientes hoy</div>'}
  ${real() && SEGUIMIENTOS.length ? `<h2 class="sec">Seguimientos por atender</h2>
  <div class="card">${SEGUIMIENTOS.slice(0, 6).map((s) => `<div class="hist"><i class="dot"></i><div style="flex:1"><a href="#/paciente/${s.pac}" style="color:inherit;text-decoration:none"><b>${s.nombre}</b><br>${s.texto} <small>· ${s.fecha.split('-').reverse().join('/')}</small></a></div><button class="btn sm ghost" data-seg="${s.id}">${ic('check')} Hecho</button></div>`).join('')}</div>` : ''}
  <h2 class="sec">Agenda de hoy <a href="#/agenda">Ver todo</a></h2>
  ${CITAS.slice(0, 4).map(filaCita).join('') || '<div class="empty">No hay citas para hoy</div>'}
  </div>${tabbar('inicio')}`;
};

function filaCita(c) {
  const p = pac(c.pac);
  return `<div class="card item" onclick="location.hash='#/cita/${c.id}'">
    <div class="time">${c.hora}<small>${c.hora < '12:00' ? 'a.m.' : 'p.m.'}</small></div>
    <div class="mid"><b>${p.nombre}</b><span>${c.tipo}</span></div>
    <span class="badge ${badge(c.estado)}">${c.estado}</span></div>`;
}

V.agenda = () => {
  const d = real() ? new Date(diaSel + 'T12:00:00') : new Date(), base = new Date(d); base.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const dias = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const sem = dias.map((n, i) => { const x = new Date(base); x.setDate(base.getDate() + i); return `<div class="day ${x.toDateString() === d.toDateString() ? 'on' : ''}" data-dia="${isoDia(x)}"><small>${n}</small><b>${x.getDate()}</b></div>`; }).join('');
  return `<div class="screen">
  <div class="top"><h1>Agenda</h1>${puedeCitas() ? `<a class="iconbtn clara" href="#/nuevacita" aria-label="Nueva cita">${ic('plus')}</a>` : ''}<a class="iconbtn" style="background:var(--surface);color:var(--brand-ink);box-shadow:var(--shadow)" href="#/notificaciones" aria-label="Notificaciones">${ic('bell')}</a></div>
  <div class="week">${sem}</div>
  <div class="chips" id="chips">${['Todas', 'En consulta', 'En espera', 'Confirmada', 'Pendiente'].map((x, i) => `<button class="chip ${i ? '' : 'on'}" data-f="${x}">${x}</button>`).join('')}</div>
  <div id="lista" style="margin-top:6px">${CITAS.map(filaCita).join('') || '<div class="empty">No hay citas este día</div>'}</div>
  </div>${tabbar('agenda')}`;
};

V.pacientes = () => `<div class="screen">
  <div class="top"><h1>Pacientes</h1></div>
  <div class="search">${ic('search')}<input id="q" placeholder="Buscar por nombre o expediente" autocomplete="off"></div>
  <div id="lista" style="margin-top:10px">${PACIENTES.map(filaPaciente).join('')}</div>
  </div>${tabbar('pacientes')}`;

function filaPaciente(p) {
  return `<div class="card item" onclick="location.hash='#/paciente/${p.id}'">${avatar(p)}
    <div class="mid"><b>${p.nombre}</b><span>${p.exp} · ${edad(p.nac)}</span></div>${ic('chev')}</div>`;
}

V.paciente = (id) => {
  const p = pac(id); if (!p) return V.pacientes();
  return `<div class="screen">
  <div class="top"><a class="back" href="#/pacientes">${ic('back')}</a><h1>Expediente</h1></div>
  <div class="profile">${avatar(p, 'big')}<h2>${p.nombre}</h2><p>${p.exp} · ${p.sexo === 'F' ? 'Femenino' : p.sexo === 'M' ? 'Masculino' : 'Sexo no indicado'} · ${edad(p.nac)}</p></div>
  <div class="actions"><button class="btn" data-llamar="${p.id}">${ic('phone')} Llamar</button>${puedeMensajes() ? `<a class="btn ghost" href="#/chat/${p.id}">${ic('msg')} Mensaje</a>` : ''}</div>
  <div class="card"><div class="kv">
    <div><small>Teléfono</small><b>${p.tel}</b></div><div><small>Tipo de sangre</small><b>${p.sangre}</b></div>
    <div><small>Nacimiento</small><b>${p.nac ? new Date(p.nac).toLocaleDateString('es-HN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—'}</b></div>
    <div><small>Alergias</small><b style="color:${/^(Ninguna|Sin registrar)/.test(p.alergia) ? 'inherit' : 'var(--crit)'}">${p.alergia}</b></div>
  </div></div>
  ${conRol('medico', 'enfermeria') ? '<h2 class="sec">Historial clínico</h2>' : ''}
  <div class="card" ${conRol('medico', 'enfermeria') ? '' : 'hidden'}>${HISTORIAL.map((h) => `<div class="hist"><i class="dot"></i><div><b>${h.t}</b> <small>· ${h.f}</small><div style="color:var(--ink-2);font-size:13px;margin-top:2px">${h.n}</div></div></div>`).join('') || '<div class="empty">Sin consultas registradas</div>'}</div>
  ${puedeAtender() ? `<div class="pad" style="margin-top:6px"><button class="btn block" id="nueva-nota" data-pac="${p.id}">${ic('file')} Nueva nota de consulta</button></div>` : ''}
  </div>${tabbar('pacientes')}`;
};

V.nota = (id) => {
  const p = pac(id); if (!p) return V.pacientes();
  const campo = (n, l) => `<div class="field"><label>${l}</label><div class="in"><input id="${n}" autocomplete="off"></div></div>`;
  return `<div class="screen">
  <div class="top"><a class="back" href="#/paciente/${p.id}">${ic('back')}</a><h1>Nueva consulta</h1></div>
  <form class="pad" id="fnota"><p style="color:var(--ink-2);margin-top:0">${p.nombre} · ${p.exp}</p><div id="err"></div>
    ${campo('motivo', 'Motivo de consulta')}${campo('diagnostico', 'Diagnóstico')}${campo('indicaciones', 'Indicaciones')}
    <button class="btn block" type="submit">${ic('check')} Guardar consulta</button></form>
  </div>${tabbar('pacientes')}`;
};

V.mensajes = () => `<div class="screen">
  <div class="top"><h1>Mensajes</h1></div>
  ${!Object.keys(CHATS).length ? '<div class="empty">Aún no hay conversaciones</div>' : ''}
  ${Object.keys(CHATS).map((id) => {
    const p = pac(id), m = CHATS[id].at(-1), n = NO_LEIDOS[id];
    return `<div class="card msg item" onclick="location.hash='#/chat/${id}'">${avatar(p)}
      <div class="mid"><b>${p.nombre}</b><span>${m.d === 'out' ? 'Tú: ' : ''}${m.t}</span></div>${n ? `<i class="un">${n}</i>` : ''}</div>`;
  }).join('')}
  </div>${tabbar('mensajes')}`;

const burbujas = (lista) => lista.map((m) => `<div class="bub ${m.d}">${m.t}</div>`).join('') || '<div class="empty">Aún no hay mensajes</div>';
V.chat = (id) => {
  const p = pac(id); if (!p) return V.mensajes();
  delete NO_LEIDOS[id]; CHATS[id] = CHATS[id] || [];
  return `<div class="screen" style="padding-bottom:80px">
  <div class="top"><a class="back" href="#/mensajes">${ic('back')}</a>${avatar(p)}<h1 style="font-size:17px">${p.nombre}</h1></div>
  <div class="chat" id="chat">${burbujas(CHATS[id])}</div></div>
  <form class="compose" id="envio"><input id="txt" placeholder="Escribe un mensaje…" autocomplete="off"><button aria-label="Enviar">${ic('send')}</button></form>`;
};

V.perfil = () => `<div class="screen">
  <div class="hero" style="padding-bottom:30px;text-align:center">
    <div class="avatar" style="width:76px;height:76px;margin:6px auto 0;font-size:26px">${iniciales(MEDICO.nombre.replace('Dr. ', ''))}</div>
    <h1>${MEDICO.nombre}</h1><p>${[MEDICO.rol, MEDICO.colegiatura].filter(Boolean).join(' · ')}</p>
  </div>
  <div class="card menu" style="margin-top:16px">
    <div class="row">${'<span class="ico c-info">' + ic('mail') + '</span>'}<b>${MEDICO.email}</b></div>
    <div class="row"><span class="ico c-good">${ic('steth')}</span><b>${MEDICO.clinica}</b></div>
  </div>
  <div class="card menu">
    <div class="row" id="sw-notif"><span class="ico c-warn">${ic('bell')}</span><b>Avisos en la campana</b><i class="switch ${preferencia('avisos', true) ? 'on' : ''}"></i></div>
    <div class="row" id="sw-oscuro"><span class="ico c-purple">${ic('moon')}</span><b>Modo oscuro</b><i class="switch ${preferencia('oscuro', false) ? 'on' : ''}"></i></div>
    <a class="row" href="#/seguridad"><span class="ico c-info">${ic('shield')}</span><b>Seguridad y privacidad</b>${ic('chev')}</a>
    <a class="row" href="#/ayuda"><span class="ico c-good">${ic('help')}</span><b>Ayuda y soporte</b>${ic('chev')}</a>
  </div>
  <div class="pad"><button class="btn block ghost" id="salir" style="color:var(--crit);background:var(--crit-soft)">${ic('logout')} Cerrar sesión</button></div>
  <p style="text-align:center;color:var(--ink-3);font-size:12px;margin-top:16px">Clinnova Móvil v0.2${sesion && sesion.demo ? ' · Modo demo' : ''}</p>
  </div>${tabbar('perfil')}`;

const cabecera = (titulo, volver) => `<div class="top"><a class="back" href="${volver}">${ic('back')}</a><h1>${titulo}</h1></div>`;

V.notificaciones = () => `<div class="screen">
  ${cabecera('Notificaciones', '#/inicio')}
  ${NOTIS.map((n) => `<a class="card item aviso" ${n.ruta ? `href="${n.ruta}"` : ''}><span class="pav c-${n.leida ? 'info' : 'warn'}">${ic('bell')}</span>
    <div class="mid"><b>${n.titulo}</b><span>${n.texto}</span></div></a>`).join('') || '<div class="empty">No tienes notificaciones</div>'}
  </div>${tabbar('inicio')}`;

const debeCambiarClave = () => Boolean(real() && yo && yo.debe_cambiar_password);

V.seguridad = () => {
  const obligado = debeCambiarClave();
  const campo = (id, l) => `<div class="field"><label>${l}</label><div class="in">${ic('lock')}<input id="${id}" type="password"></div></div>`;
  return `<div class="screen">
  ${obligado ? '<div class="top"><h1>Cambia tu contraseña</h1></div><div class="card">Tu contraseña es temporal o fácil de adivinar. Crea una nueva para continuar.</div>' : cabecera('Seguridad', '#/perfil')}
  <form class="pad" id="fclave"><div id="err"></div>
    ${campo('actual', 'Contraseña actual')}${campo('nueva', 'Nueva (8 o más, letras y números)')}${campo('repetir', 'Repite la nueva contraseña')}
    <button class="btn block" type="submit">${ic('check')} Cambiar contraseña</button></form>
  ${obligado ? `<div class="pad" style="margin-top:12px"><button class="btn block ghost" id="salir">${ic('logout')} Cerrar sesión</button></div>`
    : '<div class="card" style="margin-top:16px">Tu sesión se cierra al cerrar la pestaña. Los cambios en los datos quedan registrados en la bitácora de la clínica.</div>'}
  </div>${obligado ? '' : tabbar('perfil')}`;
};

V.ayuda = () => `<div class="screen">
  ${cabecera('Ayuda', '#/perfil')}
  <div class="card"><b>Agenda</b><br>Toca un día de la semana para ver sus citas y usa los filtros por estado.</div>
  <div class="card"><b>Pacientes</b><br>Busca por nombre o expediente. Desde la ficha puedes llamar, escribir o registrar una consulta.</div>
  <div class="card"><b>Soporte</b><br>Si no puedes entrar, pide al administrador de la clínica que restablezca tu contraseña.</div>
  </div>${tabbar('perfil')}`;

const ESTADOS_CITA = ['Pendiente', 'Confirmada', 'En espera', 'En consulta', 'Atendida', 'Cancelada', 'No asistio'];
const textoEstado = (e) => (e === 'No asistio' ? 'No asistió' : e);
const TIPOS_CITA = ['Consulta general', 'Control', 'Seguimiento', 'Primera consulta', 'Resultado de laboratorio', 'Otro'];

V.cita = (id) => {
  const c = CITAS.find((x) => x.id === +id); if (!c) return V.agenda();
  const p = pac(c.pac);
  return `<div class="screen">
  ${cabecera('Cita', '#/agenda')}
  <div class="profile">${avatar(p, 'big')}<h2>${p.nombre}</h2><p>${c.hora} · ${c.tipo}</p><p><span class="badge ${badge(c.estado)}">${textoEstado(c.estado)}</span></p></div>
  <div class="actions"><a class="btn" href="#/paciente/${p.id}">${ic('file')} Expediente</a><button class="btn ghost" data-llamar="${p.id}">${ic('phone')} Llamar</button></div>
  ${puedeCitas() ? `<h2 class="sec">Cambiar estado</h2>
  <div class="estados">${ESTADOS_CITA.map((e) => `<button class="chip ${e === c.estado ? 'on' : ''}" data-estado="${e}">${textoEstado(e)}</button>`).join('')}</div>` : ''}
  </div>${tabbar('agenda')}`;
};

V.nuevacita = () => {
  const hoyDia = isoDia(new Date());
  const campo = (l, control) => `<div class="field"><label>${l}</label><div class="in">${control}</div></div>`;
  const pedirMedico = real() && yo.rol !== 'medico';
  return `<div class="screen">
  ${cabecera('Nueva cita', '#/agenda')}
  <form class="pad" id="fcita" novalidate><div id="err"></div>
    ${campo('Paciente', `<select id="cpac"><option value="">Elige un paciente</option>${PACIENTES.map((p) => `<option value="${p.id}">${p.nombre}</option>`).join('')}</select>`)}
    ${pedirMedico ? campo('Médico', `<select id="cmed">${MEDICOS.map((m) => `<option value="${m.id}">${esc(m.nombre)}</option>`).join('')}</select>`) : ''}
    ${campo('Tipo', `<select id="ctipo">${TIPOS_CITA.map((t) => `<option>${t}</option>`).join('')}</select>`)}
    ${campo('Fecha', `<input id="cfecha" type="date" min="${hoyDia}" value="${diaSel < hoyDia ? hoyDia : diaSel}">`)}
    ${campo('Hora', '<input id="chora" type="time" step="300">')}
    ${campo('Motivo (opcional)', '<input id="cmotivo" maxlength="200" autocomplete="off">')}
    <button class="btn block" type="submit">${ic('check')} Agendar cita</button></form>
  </div>${tabbar('agenda')}`;
};

/* ---------- Eventos por pantalla ---------- */
const E = {};
E.login = () => {
  const entrar = (s) => {
    sesion = s;
    sessionStorage.setItem('clinnova_sesion', JSON.stringify(sesion));
    location.hash = '#/inicio';
  };
  $('#demo').onclick = () => entrar({ demo: true });
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const email = $('#email').value.trim(), password = $('#pass').value, btn = $('#go');
    const fallo = (t) => { $('#err').innerHTML = `<div class="err">${esc(t)}</div>`; btn.disabled = false; btn.textContent = 'Iniciar sesión'; };
    btn.disabled = true; btn.textContent = 'Entrando…'; $('#err').innerHTML = '';
    try {
      const r = await fetch(API + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }), signal: AbortSignal.timeout(15000) });
      const d = await r.json();
      if (!r.ok) return fallo(d.error || d.mensaje || 'Credenciales incorrectas');
      if (!d.token) throw new Error('respuesta inesperada');
      entrar({ token: d.token, demo: false });
    } catch {
      // Nunca se entra solo al modo demo: parecería que se trabaja con pacientes reales
      fallo('No se pudo conectar con el servidor. Intenta de nuevo.');
      $('#ofrecer-demo').hidden = false;
    }
  };
};
E.agenda = () => {
  if (real()) $('.week').onclick = (e) => { const d = e.target.closest('[data-dia]'); if (d) { diaSel = d.dataset.dia; render(); } };
  $('#chips').onclick = (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    document.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b));
    const f = b.dataset.f, l = CITAS.filter((c) => f === 'Todas' || c.estado === f);
    $('#lista').innerHTML = l.map(filaCita).join('') || '<div class="empty">Sin citas con este estado</div>';
  };
};
E.pacientes = () => {
  $('#q').oninput = (e) => {
    const sa = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const q = sa(e.target.value);
    const l = PACIENTES.filter((p) => sa(p.nombre + p.exp).includes(q));
    $('#lista').innerHTML = l.map(filaPaciente).join('') || '<div class="empty">No se encontraron pacientes</div>';
  };
};
E.paciente = () => {
  const b = $('#nueva-nota');
  if (b) b.onclick = () => (real() ? (location.hash = '#/nota/' + b.dataset.pac) : toast('Nota guardada (demo)', 'check'));
};
E.nota = (id) => {
  const form = $('#fnota'); if (!form) return;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const body = { paciente_id: Number(id) };
    ['motivo', 'diagnostico', 'indicaciones'].forEach((n) => { body[n] = $('#' + n).value.trim() || null; });
    const btn = form.querySelector('button'); btn.disabled = true;
    try { await api('/consultas', { method: 'POST', body }); toast('Consulta guardada', 'check'); location.hash = '#/paciente/' + id; }
    catch (err) { $('#err').innerHTML = `<div class="err">${esc(err.message)}</div>`; btn.disabled = false; }
  };
};
E.cita = (id) => {
  const caja = $('.estados'); if (!caja) return;
  caja.onclick = async (e) => {
    const b = e.target.closest('[data-estado]'); if (!b) return;
    const estado = b.dataset.estado, c = CITAS.find((x) => x.id === +id);
    if (c.estado === estado) return;
    if (['Cancelada', 'No asistio'].includes(estado) && !confirm(`¿Marcar esta cita como "${textoEstado(estado)}"?`)) return;
    try {
      if (real()) await api(`/citas/${id}/estado`, { method: 'PATCH', body: { estado } }); else c.estado = estado;
      toast('Estado actualizado', 'check'); render();
    } catch (err) { toast(err.message); }
  };
};
E.nuevacita = () => {
  $('#fcita').onsubmit = async (e) => {
    e.preventDefault();
    const error = (t) => { $('#err').innerHTML = `<div class="err">${esc(t)}</div>`; $('.screen').scrollTop = 0; };
    const paciente = Number($('#cpac').value), fecha = $('#cfecha').value, hora = $('#chora').value;
    if (!paciente || !fecha || !hora) return error('Elige paciente, fecha y hora');
    if (fecha < isoDia(new Date())) return error('La fecha ya pasó');
    if (!real()) {
      CITAS.push({ id: Date.now(), pac: paciente, hora, tipo: $('#ctipo').value, estado: 'Pendiente' });
      CITAS.sort((a, b) => a.hora.localeCompare(b.hora));
      toast('Cita agendada (demo)', 'check'); location.hash = '#/agenda'; return;
    }
    const medico = $('#cmed') ? Number($('#cmed').value) : yo.id;
    const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      await api('/citas', { method: 'POST', body: { paciente_id: paciente, medico_id: medico, fecha, hora_inicio: hora, tipo: $('#ctipo').value, motivo: $('#cmotivo').value.trim() || null } });
      diaSel = fecha; toast('Cita agendada', 'check'); location.hash = '#/agenda';
    } catch (err) { error(err.message); btn.disabled = false; }
  };
};
E.notificaciones = () => {
  if (real() && NOTIS.some((n) => !n.leida)) api('/notificaciones/leer-todas', { method: 'PATCH' }).catch(() => {});
  else NOTIS.forEach((n) => { n.leida = true; });
};
E.seguridad = () => {
  if ($('#salir')) $('#salir').onclick = cerrarSesion;
  $('#fclave').onsubmit = async (e) => {
    e.preventDefault();
    const [actual, nueva, repetir] = ['actual', 'nueva', 'repetir'].map((i) => $('#' + i).value);
    const error = (t) => { $('#err').innerHTML = `<div class="err">${esc(t)}</div>`; };
    if (nueva.length < 8 || !/\p{L}/u.test(nueva) || !/\d/.test(nueva)) return error('La nueva contraseña debe tener al menos 8 caracteres, con letras y números');
    if (nueva !== repetir) return error('Las contraseñas nuevas no coinciden');
    try {
      const obligado = debeCambiarClave();
      if (real()) {
        const r = await api('/auth/password', { method: 'PATCH', body: { actual, nueva } });
        sesion.token = r.token; sessionStorage.setItem('clinnova_sesion', JSON.stringify(sesion));
        yo = null; // se vuelve a leer la cuenta
      }
      toast(real() ? 'Contraseña actualizada' : 'Contraseña actualizada (demo)', 'check');
      location.hash = obligado ? '#/inicio' : '#/perfil';
    } catch (err) { error(err.message); }
  };
};
E.chat = (id) => {
  const box = $('#chat'); if (!box) return;
  const pantalla = box.parentElement; pantalla.scrollTop = 1e6;
  const pintar = (bajar) => { box.innerHTML = burbujas(CHATS[id]); if (bajar) pantalla.scrollTop = 1e6; };
  let pedido = 0;
  // Trae la conversación y solo cambia las burbujas: lo que se esté escribiendo no se toca
  const actualizar = async (bajar) => {
    const mio = ++pedido;
    const msgs = await api('/mensajes/paciente/' + id);
    if (mio !== pedido || !box.isConnected) return; // hay una consulta más nueva o ya se salió del chat
    const lista = msgs.map(aBurbuja);
    if (JSON.stringify(lista) === JSON.stringify(CHATS[id])) return;
    // Si se están leyendo mensajes antiguos, no se mueve la pantalla
    const alFinal = pantalla.scrollHeight - pantalla.scrollTop - pantalla.clientHeight < 80;
    CHATS[id] = lista; pintar(bajar || alFinal);
    if (msgs.some((m) => m.autor.tipo === 'paciente' && !m.leido)) await api(`/mensajes/paciente/${id}/leidos`, { method: 'PATCH' }).catch(() => {});
  };
  if (real()) {
    const revisar = () => {
      if (!box.isConnected || !real()) { clearInterval(reloj); document.removeEventListener('visibilitychange', revisar); return; }
      if (!document.hidden) actualizar().catch(() => {}); // sin conexión se reintenta en la próxima vuelta
    };
    const reloj = setInterval(revisar, 10000);
    document.addEventListener('visibilitychange', revisar); // al volver a la app, sin esperar
  }
  $('#envio').onsubmit = async (e) => {
    e.preventDefault(); const t = $('#txt').value.trim(); if (!t) return;
    $('#txt').value = '';
    if (real()) {
      try { await api('/mensajes', { method: 'POST', body: { paciente_id: Number(id), texto: t } }); }
      catch (err) { if (box.isConnected) $('#txt').value = t; return toast(err.message); }
      try { return await actualizar(true); } catch { /* ya se envió: se muestra aunque no se pueda recargar */ }
      if (!box.isConnected) return;
    }
    CHATS[id].push({ d: 'out', t: esc(t) });
    pintar(true);
  };
};
E.perfil = () => {
  const interruptor = (id, clave) => {
    $(id).onclick = (e) => { guardarPreferencia(clave, e.currentTarget.querySelector('.switch').classList.toggle('on')); aplicarTema(); };
  };
  interruptor('#sw-notif', 'avisos');
  interruptor('#sw-oscuro', 'oscuro');
  $('#salir').onclick = cerrarSesion;
};

/* ---------- Router ---------- */
const MOCK = new URLSearchParams(location.search).has('mock'); // para generar los mockups sin iniciar sesión
if (MOCK) document.body.classList.add('embed');

let turno = 0;
async function render() {
  const miTurno = ++turno;
  const [, ruta = 'login', arg] = location.hash.split('/');
  if (!sesion && !MOCK && ruta !== 'login') return (location.hash = '#/login');
  if (sesion && ruta === 'login') return (location.hash = '#/inicio');
  if (real() && !MOCK && ruta !== 'login') {
    try { await cargarDatos(ruta, arg); }
    catch (err) { if (miTurno === turno) toast(err.message); if (!sesion || !yo) return; }
    if (miTurno !== turno) return; // ya se cambió de pantalla
    if (debeCambiarClave() && ruta !== 'seguridad') return (location.hash = '#/seguridad');
    // Escribir la dirección a mano no abre pantallas que el rol no puede usar
    const vedada = (['mensajes', 'chat'].includes(ruta) && !puedeMensajes())
      || (ruta === 'nota' && !puedeAtender()) || (ruta === 'nuevacita' && !puedeCitas());
    if (vedada) return (location.hash = '#/inicio');
  }
  const vista = V[ruta] || V.inicio;
  $('#app').innerHTML = vista(arg);
  if (E[ruta]) E[ruta](arg);
  document.querySelectorAll('[data-seg]').forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try { await api(`/seguimientos/${b.dataset.seg}/estado`, { method: 'PATCH', body: { estado: 'Completado' } }); toast('Seguimiento hecho', 'check'); render(); }
    catch (err) { b.disabled = false; toast(err.message); }
  }));
  document.querySelectorAll('[data-llamar]').forEach((b) => (b.onclick = async () => {
    let p = pac(b.dataset.llamar);
    if (real() && !/\d/.test(p.tel)) {
      try { p = aPaciente(await api('/pacientes/' + p.id)); ponerPaciente(p); } catch (err) { return toast(err.message); }
    }
    const numero = p.tel.replace(/[^\d+]/g, '');
    if (!numero) return toast('Este paciente no tiene teléfono registrado');
    toast('Llamando al ' + p.tel, 'phone');
    location.href = 'tel:' + numero;
  }));
}
addEventListener('hashchange', render);
aplicarTema();
render();
