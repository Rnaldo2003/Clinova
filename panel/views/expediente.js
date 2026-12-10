/* Expediente: ficha completa del paciente con su historial */

// Dar o quitar acceso al PORTAL DE PACIENTES
C.formPortal = function (p, alGuardar) {
  const activo = Boolean(p.portal_activo);
  const m = C.formulario({
    titulo: activo ? 'Portal del paciente · activo' : 'Dar acceso al portal de pacientes',
    valores: { email: p.email || '' },
    campos: [
      { n: 'email', l: 'Correo del paciente', t: 'email', req: true, full: true, hint: 'Con este correo entrará al portal' },
      { n: 'password', l: activo ? 'Nueva contraseña' : 'Contraseña inicial', t: 'text', req: true, full: true, hint: C.REGLA_CLAVE + '. Entrégasela al paciente; la cambiará al entrar.' },
    ],
    textoBoton: activo ? 'Guardar' : 'Activar acceso',
    alAbrir(mm) {
      const pie = mm.el.querySelector('.mb');
      pie.insertAdjacentHTML('afterbegin', `<p class="sub" style="margin:0 0 12px">En el portal (<b>portal.html</b>) el paciente ve sus citas y recetas, solicita citas y le escribe a la clínica por Mensajes.</p>`);
      if (activo) {
        const mf = mm.el.querySelector('.mf');
        mf.insertAdjacentHTML('afterbegin', `<button class="btn dan" data-quitar style="margin-right:auto">Quitar acceso</button>`);
        mf.querySelector('[data-quitar]').addEventListener('click', async () => {
          try { await C.api(`/pacientes/${p.id}/portal`, { method: 'DELETE' }); C.aviso('Acceso al portal desactivado'); mm.cerrar(); if (alGuardar) alGuardar(); }
          catch (e) { C.fallo(e); }
        });
      }
    },
    async guardar(d) {
      await C.api(`/pacientes/${p.id}/portal`, { method: 'POST', body: d });
      C.aviso(activo ? 'Acceso actualizado' : `Acceso activado: ${d.email}`);
      if (alGuardar) alGuardar();
    },
  });
  return m;
};

// Formulario de signos vitales (lo usa también la Agenda)
C.formSignos = function ({ pacienteId, citaId, nombre, alGuardar }) {
  C.formulario({
    titulo: 'Signos vitales' + (nombre ? ' · ' + nombre : ''),
    campos: [
      { n: 'presion_sistolica', l: 'Presión sistólica (mmHg)', t: 'number', min: 0, ph: '120' },
      { n: 'presion_diastolica', l: 'Presión diastólica (mmHg)', t: 'number', min: 0, ph: '80' },
      { n: 'frecuencia_cardiaca', l: 'Frecuencia cardíaca (lpm)', t: 'number', min: 0, ph: '72' },
      { n: 'frecuencia_resp', l: 'Frecuencia respiratoria (rpm)', t: 'number', min: 0, ph: '16' },
      { n: 'temperatura_c', l: 'Temperatura (°C)', t: 'number', min: 0, step: '0.1', ph: '36.5' },
      { n: 'saturacion_o2', l: 'Saturación O₂ (%)', t: 'number', min: 0, ph: '98' },
      { n: 'peso_kg', l: 'Peso (kg)', t: 'number', min: 0, step: '0.1' },
      { n: 'talla_cm', l: 'Talla (cm)', t: 'number', min: 0, step: '0.1' },
      { n: 'motivo_consulta', l: 'Motivo de consulta', full: true },
      { n: 'observaciones', l: 'Observaciones', t: 'textarea' },
    ],
    textoBoton: 'Registrar',
    async guardar(d) {
      await C.api(`/pacientes/${pacienteId}/signos`, { method: 'POST', body: { ...d, cita_id: citaId || null } });
      C.aviso('Signos vitales registrados');
      if (alGuardar) alGuardar();
    },
  });
};

C.vista('expediente', {
  titulo: 'Expediente',
  async render(el, params) {
    const { api, esc, icono, avatar, vacio, fecha, fechaHora, hora, badgeEstado } = C;
    const id = params[0];

    // Sin paciente: buscador
    if (!id) {
      el.innerHTML = `<div class="vhead"><div><h1>Expediente</h1><p>Busca un paciente para ver su expediente completo.</p></div></div>
        <div class="card"><div class="toolbar"><div class="sbox grow">${icono('i-search')}<input class="inp" id="eq" placeholder="Nombre, expediente o teléfono"></div></div>
        <div id="elist">${C.cargando()}</div></div>`;
      const pintar = async (q) => {
        const l = await api('/pacientes?q=' + encodeURIComponent(q));
        C.$('#elist').innerHTML = l.length ? l.map((p) => {
          const n = p.nombres + ' ' + p.apellidos;
          return `<a class="appt" href="#/expediente/${p.id}" style="text-decoration:none;color:inherit;padding:12px 16px;border-radius:0">
            ${avatar(n)}<div class="who"><b>${esc(n)}</b><span>${esc(p.expediente_no || '')} · ${p.edad ?? '—'} años · ${esc(p.telefono || 'sin teléfono')}</span></div>${icono('i-chev', 'style="color:var(--ink-3)"')}</a>`;
        }).join('') : vacio('Sin resultados', '', 'i-users');
      };
      let t;
      C.$('#eq').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => pintar(e.target.value.trim()).catch(C.fallo), 250); });
      C.$('#eq').focus();
      return pintar('');
    }

    const pid = encodeURIComponent(id);
    const si = (permiso, ruta, vacioDe) => (C.permisos[permiso]() ? api(ruta) : vacioDe);
    const [p, h, lab, segs, docs, certs, cobros] = await Promise.all([api('/pacientes/' + id), api(`/pacientes/${id}/historial?anuladas=1`),
      si('labVer', '/laboratorio?paciente_id=' + pid, []),
      si('segVer', '/seguimientos?paciente_id=' + pid, []),
      si('docs', '/documentos?paciente_id=' + pid, []),
      si('clinicoVer', '/certificados?paciente_id=' + pid, { constancias: [], referencias: [] }),
      si('cobros', '/pagos?paciente_id=' + pid, [])]);
    const nombre = p.nombres + ' ' + p.apellidos;
    const SEXO = { M: 'Masculino', F: 'Femenino', O: 'Otro' };
    const sv = h.signos[0];
    const verClinico = C.permisos.clinicoVer();
    // Si venimos de recargar (subir un archivo, cobrar…), se vuelve a la misma pestaña
    let pestana = C.pestanaExpediente && C.pestanaExpediente.id === id ? C.pestanaExpediente.t : verClinico ? 'consultas' : 'citas';
    const alCambiar = () => { C.pestanaExpediente = { id, t: pestana }; C.recargar(); };

    // Quién abrió o cambió este expediente (solo administración)
    const actividad = async (box) => {
      box.innerHTML = C.cargando();
      try {
        const [regs, us] = await Promise.all([api('/bitacora?limite=100&expediente_id=' + pid), api('/usuarios')]);
        const nom = Object.fromEntries(us.map((u) => [u.id, u.nombres + ' ' + u.apellidos]));
        box.innerHTML = regs.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Fecha</th><th>Quién</th><th>Acción</th><th>Sobre</th><th>Resultado</th></tr></thead><tbody>
          ${regs.map((r) => `<tr><td style="white-space:nowrap">${fechaHora(r.fecha)}</td>
            <td>${r.usuario_id ? esc(nom[r.usuario_id] || 'Usuario #' + r.usuario_id) : r.paciente_id ? 'El paciente (portal)' : 'Sin sesión'}</td>
            <td>${C.accionBitacora(r)}</td><td>${esc(C.queBitacora(r))}</td>
            <td>${r.status < 400 ? '<span class="badge b-green">Correcto</span>' : `<span class="badge b-red">Rechazado (${r.status})</span>`}</td></tr>`).join('')}</tbody></table></div>`
          : vacio('Sin actividad registrada', '', 'i-list');
      } catch (e) { box.innerHTML = vacio('Bitácora no disponible', e.status === 503 ? 'MongoDB no está corriendo.' : e.message, 'i-list'); }
    };

    const pintarPestana = () => {
      C.$$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === pestana));
      C.pestanaExpediente = { id, t: pestana };
      // Un contenedor nuevo en cada cambio: así los avisos de clic no se acumulan
      const box = document.createElement('div');
      C.$('#tab').replaceChildren(box);
      if (pestana === 'consultas') {
        box.innerHTML = h.consultas.length ? `<div class="tl">${h.consultas.map((c) => `
          <div class="tli"><div class="d">${fechaHora(c.fecha)} · ${esc(c.medico)}</div>
            <b>${esc(c.diagnostico || c.motivo || 'Consulta')}${c.cie10 ? ` <span class="tag b-blue">${esc(c.cie10)}</span>` : ''}</b>
            ${c.motivo ? `<p><strong>Motivo:</strong> ${esc(c.motivo)}</p>` : ''}
            ${c.tratamiento ? `<p><strong>Tratamiento:</strong> ${esc(c.tratamiento)}</p>` : ''}
            ${c.indicaciones ? `<p><strong>Indicaciones:</strong> ${esc(c.indicaciones)}</p>` : ''}
            <a class="btn sm ghost" href="#/consultas/ver/${c.id}" style="margin-top:4px;padding-left:0">Ver consulta ${icono('i-chev')}</a>
          </div>`).join('')}</div>` : vacio('Sin consultas registradas', '', 'i-steth');
      } else if (pestana === 'recetas') {
        box.innerHTML = h.recetas.length ? `<div class="tl">${h.recetas.map((r) => `
          <div class="tli"><div class="d">${fechaHora(r.fecha)} · ${esc(r.medico)}</div>
            <b>Receta #${r.id}</b>${r.anulada_en ? ` <span class="tag b-red">Anulada · ${fechaHora(r.anulada_en)}</span>` : ''}
            ${r.items.map((i) => `<p><strong>${esc(i.medicamento)}</strong> ${esc([i.dosis, i.frecuencia, i.duracion].filter(Boolean).join(' · '))}</p>`).join('')}
            <button class="btn sm ghost" data-print="${r.id}" style="margin-top:4px;padding-left:0">${icono('i-print')}Imprimir</button>
            ${C.permisos.clinico() && !r.anulada_en ? `<button class="btn sm ghost" data-repetir="${r.id}" style="margin-top:4px">${icono('i-swap')}Repetir</button>` : ''}
          </div>`).join('')}</div>` : vacio('Sin recetas', '', 'i-pill');
      } else if (pestana === 'laboratorio') {
        box.innerHTML = lab.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Estudio</th><th>Solicitada</th><th>Médico</th><th>Estado</th><th></th></tr></thead><tbody>
          ${lab.map((o) => `<tr><td><b>${esc(o.estudio)}</b></td><td>${fechaHora(o.fecha_solicitud)}</td><td class="sub">${esc(o.medico)}</td><td>${C.badgeLab(o.estado)}</td>
            <td class="acts"><a class="btn sm ghost" href="#/laboratorio/ver/${o.id}">Ver ${icono('i-chev')}</a></td></tr>`).join('')}
          </tbody></table></div>` : vacio('Sin estudios de laboratorio', '', 'i-flask');
      } else if (pestana === 'citas') {
        box.innerHTML = h.citas.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Fecha</th><th>Hora</th><th>Tipo</th><th>Médico</th><th>Estado</th></tr></thead><tbody>
          ${h.citas.map((c) => `<tr><td>${fecha(c.fecha)}</td><td>${hora(c.hora_inicio)}</td><td>${esc(c.tipo)}${c.motivo ? `<div class="sub">${esc(c.motivo)}</div>` : ''}</td><td class="sub">${esc(c.medico)}</td><td>${badgeEstado(c.estado)}</td></tr>`).join('')}
          </tbody></table></div>` : vacio('Sin citas', '', 'i-cal');
      } else if (pestana === 'seguimientos') {
        box.innerHTML = (C.permisos.segCrear() ? `<div class="toolbar"><button class="btn sm pri" data-nuevoseg>${icono('i-plus')}Nuevo seguimiento</button></div>` : '')
          + (segs.length ? `<div class="tbl-wrap">${C.tablaSeguimientos(segs, { conPaciente: false })}</div>` : vacio('Sin seguimientos', '', 'i-follow'));
        const n = box.querySelector('[data-nuevoseg]');
        if (n) n.addEventListener('click', () => C.formSeguimiento({ paciente: { id: p.id, nombre }, alGuardar: alCambiar }));
        C.accionesSeguimientos(box, () => segs, alCambiar);
      } else if (pestana === 'documentos') {
        C.pestanaDocumentos(box, docs, p.id, alCambiar);
      } else if (pestana === 'certificados') {
        C.pestanaCertificados(box, certs, p.id, alCambiar);
      } else if (pestana === 'cobros') {
        box.innerHTML = `<div class="toolbar"><button class="btn sm pri" data-nuevocobro>${icono('i-plus')}Nuevo cobro</button></div>`
          + (cobros.length ? `<div class="tbl-wrap">${C.tablaCobros(cobros, { conPaciente: false })}</div>` : vacio('Sin cobros', '', 'i-coins'));
        box.querySelector('[data-nuevocobro]').addEventListener('click', () => C.formCobro({ paciente: { id: p.id, nombre }, alGuardar: alCambiar }));
        box.addEventListener('click', (e) => { const t = e.target.closest('[data-cobro]'); if (t) C.verCobro(t.dataset.cobro, alCambiar).catch(C.fallo); });
      } else if (pestana === 'actividad') {
        actividad(box);
      } else {
        box.innerHTML = h.signos.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Fecha</th><th>Presión</th><th>FC</th><th>Temp.</th><th>SpO₂</th><th>Peso</th><th>Talla</th></tr></thead><tbody>
          ${h.signos.map((s) => `<tr><td>${fechaHora(s.creado_en)}</td><td>${s.presion_sistolica ? `${s.presion_sistolica}/${s.presion_diastolica ?? '—'}` : '—'}</td>
            <td>${s.frecuencia_cardiaca ?? '—'}</td><td>${s.temperatura_c ? s.temperatura_c + ' °C' : '—'}</td><td>${s.saturacion_o2 ? s.saturacion_o2 + '%' : '—'}</td>
            <td>${s.peso_kg ? s.peso_kg + ' kg' : '—'}</td><td>${s.talla_cm ? s.talla_cm + ' cm' : '—'}</td></tr>`).join('')}
          </tbody></table></div>` : vacio('Sin signos vitales', '', 'i-heart');
      }
    };

    el.innerHTML = `
      <div class="vhead"><a class="btn sm ghost" href="#/pacientes">${icono('i-left')}Pacientes</a></div>
      <div class="card" style="margin-bottom:16px">
        <div class="ptop">
          ${avatar(nombre)}
          <div><h2>${esc(nombre)}</h2>
            <div class="meta">${esc(p.expediente_no || '')} · ${SEXO[p.sexo] || 'Sexo no indicado'} · ${p.edad != null ? p.edad + ' años' : 'edad no registrada'}${p.tipo_sangre ? ' · ' + esc(p.tipo_sangre) : ''}</div></div>
          <div class="acts">
            ${C.permisos.clinico() ? `<a class="btn pri" href="#/consultas/nueva/${p.id}">${icono('i-steth')}Nueva consulta</a>` : ''}
            ${C.permisos.clinico() ? `<a class="btn" href="#/recetas/nueva/${p.id}">${icono('i-pill')}Receta</a>` : ''}
            ${C.permisos.signos() ? `<button class="btn" id="bSignos">${icono('i-heart')}Signos</button>` : ''}
            ${C.permisos.labOrdenar() ? `<a class="btn" href="#/laboratorio/nueva/${p.id}">${icono('i-flask')}Laboratorio</a>` : ''}
            ${C.permisos.citas() ? `<a class="btn" href="#/agenda/nueva/${p.id}">${icono('i-cal')}Cita</a>` : ''}
            ${C.permisos.cobros() ? `<a class="btn" href="#/cobros/nuevo/${p.id}">${icono('i-coins')}Cobrar</a>` : ''}
            ${C.permisos.mensajes() ? `<a class="btn" href="#/mensajes/${p.id}">${icono('i-msg')}Mensaje</a>` : ''}
            ${C.permisos.portal() ? `<button class="btn" id="bPortal" title="Acceso del paciente al portal">${icono('i-lock')}${p.portal_activo ? 'Portal activo' : 'Dar acceso al portal'}</button>` : ''}
            ${C.permisos.pacientesEditar() ? `<button class="ibtn" id="bEdit" title="Editar datos">${icono('i-edit')}</button>` : ''}
          </div>
        </div>
        ${p.alergias ? `<div class="alert">${icono('i-alert')}<div><b>Alergias:</b> ${esc(p.alergias)}</div></div>` : ''}
        <div class="kv">
          <div><span>Teléfono</span><b>${esc(p.telefono || '—')}</b></div>
          <div><span>Fecha de nacimiento</span><b>${p.fecha_nacimiento ? fecha(p.fecha_nacimiento) : '—'}</b></div>
          <div><span>Identidad</span><b>${esc(p.identidad || '—')}</b></div>
          <div><span>Correo</span><b>${esc(p.email || '—')}</b>${p.portal_activo ? '<div class="sub" style="color:var(--good)">Con acceso al portal</div>' : ''}</div>
          ${verClinico ? `<div><span>Antecedentes</span><b>${esc(p.antecedentes || 'Ninguno registrado')}</b></div>` : ''}
          <div><span>Dirección</span><b>${esc(p.direccion || '—')}</b></div>
          <div><span>Contacto de emergencia</span><b>${esc(p.contacto_emerg_nombre || '—')}${p.contacto_emerg_telefono ? ' · ' + esc(p.contacto_emerg_telefono) : ''}</b></div>
          <div ${verClinico ? '' : 'hidden'}><span>Últimos signos</span><b>${sv ? [sv.presion_sistolica && `PA ${sv.presion_sistolica}/${sv.presion_diastolica ?? '—'}`, sv.temperatura_c && sv.temperatura_c + ' °C', sv.frecuencia_cardiaca && `FC ${sv.frecuencia_cardiaca}`].filter(Boolean).join(' · ') || 'Registrados' : '—'}</b>${sv ? `<div class="sub">${fecha(sv.creado_en)}</div>` : ''}</div>
        </div>
      </div>
      <div class="card">
        <div class="tabs">
          ${verClinico ? `<button data-t="consultas">Consultas <span class="n">${h.consultas.length}</span></button>
          <button data-t="recetas">Recetas <span class="n">${h.recetas.filter((r) => !r.anulada_en).length}</span></button>` : ''}
          ${C.permisos.labVer() ? `<button data-t="laboratorio">Laboratorio <span class="n">${lab.length}</span></button>` : ''}
          <button data-t="citas">Citas <span class="n">${h.citas.length}</span></button>
          ${verClinico ? `<button data-t="signos">Signos vitales <span class="n">${h.signos.length}</span></button>` : ''}
          ${C.permisos.segVer() ? `<button data-t="seguimientos">Seguimientos <span class="n">${segs.filter((s) => s.estado === 'Pendiente').length}</span></button>` : ''}
          ${C.permisos.docs() ? `<button data-t="documentos">Documentos <span class="n">${docs.length}</span></button>` : ''}
          ${verClinico ? `<button data-t="certificados">Constancias <span class="n">${certs.constancias.length + certs.referencias.length}</span></button>` : ''}
          ${C.permisos.cobros() ? `<button data-t="cobros">Cobros <span class="n">${cobros.length}</span></button>` : ''}
          ${C.permisos.admin() ? '<button data-t="actividad">Actividad</button>' : ''}
        </div>
        <div id="tab"></div>
      </div>`;

    C.$('.tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { pestana = b.dataset.t; pintarPestana(); } });
    C.$('#tab').addEventListener('click', (e) => {
      const b = e.target.closest('[data-print]'), r = e.target.closest('[data-repetir]');
      if (b) C.imprimirReceta(b.dataset.print);
      if (r) C.repetirReceta(r.dataset.repetir).catch(C.fallo);
    });
    if (!C.$(`.tabs [data-t="${pestana}"]`)) pestana = 'citas';
    const be = C.$('#bEdit'); if (be) be.addEventListener('click', () => C.formPaciente(p, C.recargar));
    const bp = C.$('#bPortal'); if (bp) bp.addEventListener('click', () => C.formPortal(p, C.recargar));
    const bs = C.$('#bSignos');
    if (bs) bs.addEventListener('click', () => C.formSignos({ pacienteId: p.id, nombre, alGuardar: C.recargar }));
    pintarPestana();
  },
});
