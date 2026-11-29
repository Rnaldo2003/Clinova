/* Seguimientos: controles pendientes de cada paciente */

C.badgeSeg = function (s) {
  if (s.estado === 'Completado') return '<span class="badge b-green">Hecho</span>';
  if (s.estado === 'Cancelado') return '<span class="badge b-grey">Cancelado</span>';
  const hoy = C.hoyISO();
  if (s.fecha_programada < hoy) return '<span class="badge b-red">Atrasado</span>';
  if (s.fecha_programada === hoy) return '<span class="badge b-amber">Para hoy</span>';
  return '<span class="badge b-blue">Pendiente</span>';
};

// "AAAA-MM-DD" de dentro de n días
C.enDias = function (n) {
  const d = new Date(); d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Crear o editar. paciente = {id, nombre} opcional
C.formSeguimiento = function ({ seguimiento, paciente, consultaId, alGuardar } = {}) {
  const nuevo = !seguimiento;
  C.formulario({
    titulo: nuevo ? 'Nuevo seguimiento' : 'Editar seguimiento',
    valores: nuevo ? { fecha_programada: C.enDias(15) } : seguimiento,
    campos: [
      { n: 'descripcion', l: 'Qué hay que revisar', req: true, full: true, ph: 'Ej. Control de presión arterial', hint: 'El paciente lo verá en su portal; recepción también' },
      { n: 'fecha_programada', l: 'Para el día', t: 'date', req: true },
    ],
    textoBoton: nuevo ? 'Crear' : 'Guardar',
    alAbrir(m) {
      if (!nuevo) return;
      const form = m.el.querySelector('form');
      form.insertAdjacentHTML('afterbegin', C.buscaPacienteHTML());
      C.montarBuscaPaciente(form, paciente);
    },
    async guardar(d) {
      if (nuevo) {
        if (!d.paciente_id) throw new Error('Elige un paciente de la lista');
        await C.api('/seguimientos', { method: 'POST', body: { ...d, consulta_id: consultaId || null } });
      } else await C.api('/seguimientos/' + seguimiento.id, { method: 'PUT', body: d });
      C.aviso(nuevo ? 'Seguimiento creado' : 'Seguimiento actualizado');
      if (alGuardar) alGuardar();
    },
  });
};

// Tabla de seguimientos; la usan esta sección y el expediente
C.tablaSeguimientos = function (lista, { conPaciente = true } = {}) {
  const { esc, icono, avatar, fecha } = C;
  return `<table class="tbl"><thead><tr><th>Para el día</th>${conPaciente ? '<th>Paciente</th>' : ''}<th>Qué revisar</th><th>Próxima cita</th><th>Estado</th><th></th></tr></thead><tbody>
    ${lista.map((s) => `<tr>
      <td style="white-space:nowrap;font-weight:700">${fecha(s.fecha_programada)}</td>
      ${conPaciente ? `<td><a class="who" href="#/expediente/${s.paciente_id}" style="text-decoration:none;color:inherit">${avatar(s.paciente)}<div><b>${esc(s.paciente)}</b><span>${esc(s.telefono || 'sin teléfono')}</span></div></a></td>` : ''}
      <td>${esc(s.descripcion || '')}${s.medico ? `<div class="sub">${esc(s.medico)}</div>` : ''}</td>
      <td class="sub">${s.proxima_cita ? fecha(s.proxima_cita) : 'Sin agendar'}</td>
      <td>${C.badgeSeg(s)}</td>
      <td class="acts">${s.estado === 'Pendiente' ? `
        <button class="btn sm" data-seg="Completado" data-id="${s.id}">${icono('i-check')}Hecho</button>
        ${C.permisos.citas() ? `<a class="ibtn" title="Agendar cita" href="#/agenda/nueva/${s.paciente_id}">${icono('i-cal')}</a>` : ''}
        ${C.permisos.segCrear() ? `<button class="ibtn" title="Editar" data-segedit="${s.id}">${icono('i-edit')}</button>` : ''}
        <button class="ibtn dan" title="Cancelar" data-seg="Cancelado" data-id="${s.id}">${icono('i-x')}</button>`
        : `<button class="btn sm ghost" data-seg="Pendiente" data-id="${s.id}">Reabrir</button>`}</td></tr>`).join('')}
    </tbody></table>`;
};

// Conecta los botones de la tabla. Se llama sobre un contenedor recién creado.
C.accionesSeguimientos = function (box, obtener, alCambiar) {
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-seg]'), ed = e.target.closest('[data-segedit]');
    if (ed) {
      const s = obtener().find((x) => String(x.id) === ed.dataset.segedit);
      if (s) C.formSeguimiento({ seguimiento: s, alGuardar: alCambiar });
    }
    if (!b) return;
    if (b.dataset.seg === 'Cancelado' && !(await C.confirmar('¿Cancelar este seguimiento?', { si: 'Cancelar seguimiento', peligro: true }))) return;
    try {
      await C.api(`/seguimientos/${b.dataset.id}/estado`, { method: 'PATCH', body: { estado: b.dataset.seg } });
      C.aviso('Seguimiento actualizado'); alCambiar();
    } catch (err) { C.fallo(err); }
  });
};

C.vista('seguimientos', {
  titulo: 'Seguimientos',
  permiso: 'segVer',
  async render(el) {
    const { api, icono, vacio } = C;
    let filtro = 'pendientes', actuales = [];
    el.innerHTML = `
      <div class="vhead"><div><h1>Seguimientos</h1><p id="scount">Controles pendientes de los pacientes</p></div>
        <div class="acts">${C.permisos.segCrear() ? `<button class="btn pri" id="nuevoS">${icono('i-plus')}Nuevo seguimiento</button>` : ''}</div></div>
      <div class="card">
        <div class="toolbar"><div class="chips" id="schips">
          <button class="chip on" data-f="pendientes">Pendientes</button><button class="chip" data-f="vencidos">Atrasados y de hoy</button>
          <button class="chip" data-f="Completado">Hechos</button><button class="chip" data-f="Cancelado">Cancelados</button></div>
          ${C.yo.rol === 'medico' ? '<label class="sub" style="display:flex;gap:6px;align-items:center;margin-left:auto"><input type="checkbox" id="smios"> Solo los míos</label>' : ''}</div>
        <div class="tbl-wrap" id="slist">${C.cargando()}</div>
      </div>`;
    async function cargar() {
      const qs = new URLSearchParams();
      if (filtro === 'pendientes') qs.set('estado', 'Pendiente');
      else if (filtro === 'vencidos') qs.set('vencidos', '1');
      else qs.set('estado', filtro);
      const mios = C.$('#smios'); if (mios && mios.checked) qs.set('medico_id', C.yo.id);
      actuales = await api('/seguimientos?' + qs);
      C.$('#scount').textContent = `${actuales.length} seguimiento${actuales.length === 1 ? '' : 's'}`;
      C.$('#slist').innerHTML = actuales.length ? C.tablaSeguimientos(actuales) : vacio('No hay seguimientos en esta lista', '', 'i-follow');
    }
    const rec = () => cargar().catch(C.fallo);
    C.$('#schips').addEventListener('click', (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      C.$$('#schips .chip').forEach((x) => x.classList.toggle('on', x === b)); filtro = b.dataset.f; rec();
    });
    if (C.$('#smios')) C.$('#smios').addEventListener('change', rec);
    if (C.$('#nuevoS')) C.$('#nuevoS').addEventListener('click', () => C.formSeguimiento({ alGuardar: rec }));
    C.accionesSeguimientos(C.$('#slist'), () => actuales, rec);
    await cargar();
  },
});
