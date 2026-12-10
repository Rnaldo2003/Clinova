/* Ajustes de la clínica (solo admin). Se muestran como pestañas de Configuración. */
C.DIAS = [[1, 'Lunes'], [2, 'Martes'], [3, 'Miércoles'], [4, 'Jueves'], [5, 'Viernes'], [6, 'Sábado'], [0, 'Domingo']];

C.ajustesClinica = async function (box) {
  const { api, icono, campoHTML } = C;
  const c = await api('/ajustes/clinica');
  box.innerHTML = `<div class="cb" style="padding:18px 20px">
    <div class="err" hidden></div>
    <form class="form" id="aform" novalidate>
      <div class="fsec">Datos que salen en recetas, constancias y recordatorios</div>
      ${campoHTML({ n: 'nombre', l: 'Nombre de la clínica', req: true }, c.nombre)}
      ${campoHTML({ n: 'ciudad', l: 'Ciudad' }, c.ciudad)}
      ${campoHTML({ n: 'direccion', l: 'Dirección' }, c.direccion)}
      ${campoHTML({ n: 'telefono', l: 'Teléfono', t: 'tel' }, c.telefono)}
      <div class="fsec">Horario de atención</div>
      ${campoHTML({ n: 'apertura', l: 'Abre', t: 'time', step: 300 }, c.apertura)}
      ${campoHTML({ n: 'cierre', l: 'Cierra', t: 'time', step: 300 }, c.cierre)}
      ${campoHTML({ n: 'intervalo', l: 'Horarios cada', t: 'select', ops: [10, 15, 20, 30, 45, 60].map((m) => [m, m + ' minutos']), hint: 'Separación entre las horas que se ofrecen al agendar' }, c.intervalo)}
      <div class="fld full"><label>Días de atención</label><div class="checks">${C.DIAS.map(([n, t]) =>
        `<label><input type="checkbox" data-dia="${n}" ${c.dias.includes(n) ? 'checked' : ''}> ${t}</label>`).join('')}</div></div>
    </form>
    <div style="display:flex;justify-content:flex-end;margin-top:16px"><button class="btn pri" id="aguardar">${icono('i-check')}Guardar cambios</button></div>
  </div>`;
  const form = box.querySelector('#aform'), err = box.querySelector('.err'), boton = box.querySelector('#aguardar');
  const guardar = async (e) => {
    e.preventDefault();
    if (boton.disabled) return;
    err.hidden = true; boton.disabled = true;
    try {
      const d = C.leerForm(form);
      d.dias = C.$$('[data-dia]', form).filter((x) => x.checked).map((x) => Number(x.dataset.dia));
      await api('/ajustes/clinica', { method: 'PUT', body: d });
      C.aviso('Datos de la clínica guardados');
      C.pintarClinica();
    } catch (x) { err.textContent = x.message; err.hidden = false; }
    finally { boton.disabled = false; }
  };
  form.addEventListener('submit', guardar);
  boton.addEventListener('click', guardar);
};

C.ajustesAutomaticos = async function (box) {
  const { api, esc, icono } = C;
  const lista = await api('/automatizaciones');
  box.innerHTML = `<div class="cb" style="padding:18px 20px">
    <p class="sub" style="margin:0 0 12px">Lo que el sistema hace solo. Los mensajes al paciente llegan a su portal; no se envían correos ni SMS desde aquí.</p>
    <div class="checks" style="grid-template-columns:1fr">${lista.map((o) =>
      `<label><input type="checkbox" data-auto="${esc(o.clave)}" ${o.activa ? 'checked' : ''}> ${esc(o.texto)}</label>`).join('')}</div>
    <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:16px">
      <button class="btn" id="aejecutar">${icono('i-follow')}Revisar ahora</button>
      <button class="btn pri" id="asave">${icono('i-check')}Guardar cambios</button></div>
    <p class="sub" id="aresultado" style="margin:12px 0 0" role="status"></p></div>`;
  const marcadas = () => Object.fromEntries(C.$$('[data-auto]', box).map((x) => [x.dataset.auto, x.checked]));
  box.querySelector('#asave').addEventListener('click', async () => {
    try { await api('/automatizaciones', { method: 'PUT', body: marcadas() }); C.aviso('Automatizaciones guardadas'); } catch (e) { C.fallo(e); }
  });
  box.querySelector('#aejecutar').addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try {
      const r = await api('/automatizaciones/ejecutar', { method: 'POST' });
      box.querySelector('#aresultado').textContent = `Revisado. Recordatorios de citas: ${r.recordatorios_cita}. De controles: ${r.recordatorios_control}. `
        + `Avisos al personal: ${r.avisos_personal}. Citas marcadas "No asistió": ${r.no_asistio}. Lo que ya se había avisado no se repite.`;
      C.contadores();
    } catch (x) { C.fallo(x); }
    finally { b.disabled = false; }
  });
};

C.ajustesServicios = async function (box) {
  const { api, esc, icono, vacio } = C;
  const [servicios, especialidades] = await Promise.all([api('/ajustes/servicios'), api('/ajustes/especialidades')]);
  const recargar = () => { C.refrescarCatalogos(); C.ajustesServicios(box).catch(C.fallo); };
  box.innerHTML = `<div class="toolbar"><b>Servicios y precios</b><button class="btn sm pri" id="snuevo" style="margin-left:auto">${icono('i-plus')}Nuevo servicio</button></div>
    <div class="tbl-wrap">${servicios.length ? `<table class="tbl"><thead><tr><th>Servicio</th><th>Duración</th><th>Precio</th><th>Estado</th><th></th></tr></thead><tbody>
      ${servicios.map((s) => `<tr style="${s.activo ? '' : 'opacity:.55'}"><td><b>${esc(s.nombre)}</b></td><td>${s.duracion_min} min</td><td>${C.dinero(s.precio)}</td>
        <td>${s.activo ? '<span class="badge b-green">Activo</span>' : '<span class="badge b-grey">Inactivo</span>'}</td>
        <td class="acts"><button class="ibtn" title="Editar" data-serv="${s.id}">${icono('i-edit')}</button></td></tr>`).join('')}</tbody></table>`
      : vacio('Sin servicios', 'Agrega los que ofrece la clínica.', 'i-coins')}</div>
    <div class="toolbar" style="border-top:1px solid var(--line)"><b>Especialidades</b><button class="btn sm pri" id="enueva" style="margin-left:auto">${icono('i-plus')}Nueva especialidad</button></div>
    <div class="tbl-wrap">${especialidades.length ? `<table class="tbl"><thead><tr><th>Especialidad</th><th>Personal</th><th></th></tr></thead><tbody>
      ${especialidades.map((e) => `<tr><td><b>${esc(e.nombre)}</b></td><td>${e.usuarios}</td>
        <td class="acts"><button class="ibtn" title="Editar" data-esp="${e.id}">${icono('i-edit')}</button>
          ${e.usuarios ? '' : `<button class="ibtn dan" title="Eliminar" data-espdel="${e.id}">${icono('i-trash')}</button>`}</td></tr>`).join('')}</tbody></table>`
      : vacio('Sin especialidades', '', 'i-steth')}</div>`;

  const formServicio = (s) => C.formulario({
    titulo: s ? 'Editar servicio' : 'Nuevo servicio', valores: s || { duracion_min: 30, activo: 1 },
    campos: [
      { n: 'nombre', l: 'Nombre', req: true, full: true, ph: 'Ej. Consulta general' },
      { n: 'duracion_min', l: 'Duración (minutos)', t: 'number', req: true, min: 5, step: 5 },
      { n: 'precio', l: 'Precio (L)', t: 'number', req: true, min: 0, step: '0.01' },
      ...(s ? [{ n: 'activo', l: 'Estado', t: 'select', ops: [[1, 'Activo'], [0, 'Inactivo (no se ofrece)']], full: true }] : []),
    ],
    async guardar(d) {
      await api('/ajustes/servicios' + (s ? '/' + s.id : ''), { method: s ? 'PUT' : 'POST', body: d });
      C.aviso(s ? 'Servicio actualizado' : 'Servicio creado'); recargar();
    },
  });
  const formEspecialidad = (e) => C.formulario({
    titulo: e ? 'Editar especialidad' : 'Nueva especialidad', tam: 'sm', valores: e || {},
    campos: [{ n: 'nombre', l: 'Nombre', req: true, full: true, ph: 'Ej. Dermatología' }],
    async guardar(d) {
      await api('/ajustes/especialidades' + (e ? '/' + e.id : ''), { method: e ? 'PUT' : 'POST', body: d });
      C.aviso('Especialidad guardada'); recargar();
    },
  });
  box.querySelector('#snuevo').addEventListener('click', () => formServicio());
  box.querySelector('#enueva').addEventListener('click', () => formEspecialidad());
  box.querySelectorAll('[data-serv]').forEach((b) => b.addEventListener('click', () => formServicio(servicios.find((s) => String(s.id) === b.dataset.serv))));
  box.querySelectorAll('[data-esp]').forEach((b) => b.addEventListener('click', () => formEspecialidad(especialidades.find((e) => String(e.id) === b.dataset.esp))));
  box.querySelectorAll('[data-espdel]').forEach((b) => b.addEventListener('click', async () => {
    const e = especialidades.find((x) => String(x.id) === b.dataset.espdel);
    if (!(await C.confirmar(`¿Eliminar la especialidad "${e.nombre}"?`, { si: 'Eliminar', peligro: true }))) return;
    try { await api('/ajustes/especialidades/' + e.id, { method: 'DELETE' }); C.aviso('Especialidad eliminada'); recargar(); } catch (x) { C.fallo(x); }
  }));
};
