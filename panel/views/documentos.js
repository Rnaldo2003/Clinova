/* Documentos del paciente, constancias, incapacidades y referencias. También la hoja de impresión común. */

C.logo = () => new URL('img/logo-clinnova.png', location.href).href;

// Abre una ventana lista para imprimir. cuerpo() devuelve el HTML (puede consultar la API).
C.imprimirHoja = async function (titulo, cuerpo) {
  // La ventana se abre antes de consultar: si no, el navegador la bloquea
  const w = window.open('', '_blank', 'width=820,height=900');
  if (!w) return C.aviso('Permite las ventanas emergentes para imprimir', 'bad');
  w.document.write('<p style="font-family:sans-serif;padding:20px">Preparando documento…</p>');
  try {
    const html = await cuerpo();
    w.document.open();
    w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${C.esc(titulo)}</title>
      <style>body{font-family:Inter,Arial,sans-serif;color:#17212c;margin:0;padding:30px 36px;font-size:14px;line-height:1.55}.top{display:flex;align-items:center;border-bottom:3px solid #0f72b8;padding-bottom:12px;flex-wrap:wrap;gap:12px}
      .top img{height:50px}.dr{margin-left:auto;text-align:right}.pac{background:#f4f9fd;border-radius:10px;padding:12px 16px;margin:16px 0;line-height:1.7}
      table{width:100%;border-collapse:collapse;margin-top:10px}th,td{text-align:left;padding:8px;border-bottom:1px solid #e4ecf4}th{font-size:11px;text-transform:uppercase;color:#6b7b8c}
      .firma{margin-top:70px;text-align:right}.firma div{display:inline-block;border-top:1px solid #17212c;width:260px;text-align:center;padding-top:6px;font-size:12.5px}
      .noprint{position:fixed;bottom:16px;right:16px;background:#0f72b8;color:#fff;border:0;border-radius:10px;padding:10px 16px;font-weight:600}@media print{.noprint{display:none}}</style></head><body>
      <button class="noprint" onclick="window.print()">Imprimir / Guardar PDF</button>${html}</body></html>`);
    w.document.close();
  } catch (e) { w.close(); C.fallo(e); }
};

/* ---------------- Constancias, incapacidades y referencias ---------------- */
const encabezadoMedico = (x) => `<div class="top"><img src="${C.logo()}" alt="Clinnova"><div class="dr"><b>${C.esc(x.medico)}</b><br>${C.esc(x.especialidad || '')}${x.colegiatura ? `<br>Colegiación ${C.esc(x.colegiatura)}` : ''}<br>${C.esc(x.clinica || '')}</div></div>`;
const firmaMedico = (x) => `<div class="firma"><div>Firma y sello<br><b>${C.esc(x.medico)}</b></div></div>`;
const datosPaciente = (x) => `<div class="pac"><b>${C.esc(x.paciente)}</b>${x.edad != null ? ` · ${x.edad} años` : ''} · ${C.esc(x.expediente_no || '')}${x.identidad ? ` · Identidad ${C.esc(x.identidad)}` : ''}<br>Fecha de emisión: ${C.fecha(x.fecha)}</div>`;

C.imprimirConstancia = (x) => C.imprimirHoja(`${x.tipo} · ${x.paciente}`, async () => `${encabezadoMedico(x)}
  <h2>${x.tipo === 'Incapacidad' ? 'Constancia de incapacidad' : 'Constancia médica'}</h2>${datosPaciente(x)}
  <p>Se hace constar que el paciente arriba indicado ${x.tipo === 'Incapacidad'
    ? `requiere <b>${x.dias} día${x.dias === 1 ? '' : 's'} de incapacidad</b>, del <b>${C.fecha(x.desde)}</b> al <b>${C.fecha(x.hasta)}</b>.`
    : `fue atendido en esta clínica, para el periodo del <b>${C.fecha(x.desde)}</b> al <b>${C.fecha(x.hasta)}</b>.`}</p>
  <p><b>Motivo:</b> ${C.esc(x.motivo)}</p>
  <p>Se extiende a solicitud del interesado para los fines que estime convenientes.</p>${firmaMedico(x)}`);

C.imprimirReferencia = (x) => C.imprimirHoja(`Referencia · ${x.paciente}`, async () => `${encabezadoMedico(x)}
  <h2>Referencia a ${C.esc(x.especialidad_destino)}</h2>${datosPaciente(x)}
  <p>Estimado colega: refiero a este paciente para su evaluación.</p>
  <p style="white-space:pre-wrap"><b>Motivo:</b> ${C.esc(x.motivo)}</p>${firmaMedico(x)}`);

// Si quien emite es un administrador, debe elegir qué médico firma
async function campoFirma() {
  if (C.yo.rol === 'medico') return [];
  const cat = await C.catalogos();
  return [{ n: 'medico_id', l: 'Médico que firma', t: 'select', req: true, full: true, ops: cat.medicos.map((m) => [m.id, m.nombre]) }];
}

C.formConstancia = async function (pacienteId, alGuardar) {
  C.formulario({
    titulo: 'Constancia o incapacidad', valores: { tipo: 'Constancia', desde: C.hoyISO(), hasta: C.hoyISO() },
    campos: [
      { n: 'tipo', l: 'Tipo', t: 'select', ops: ['Constancia', 'Incapacidad'], full: true },
      { n: 'desde', l: 'Desde', t: 'date', req: true },
      { n: 'hasta', l: 'Hasta', t: 'date', req: true },
      { n: 'motivo', l: 'Motivo', t: 'textarea', req: true, hint: 'El paciente podrá verlo en su portal' },
      ...(await campoFirma()),
    ],
    textoBoton: 'Emitir',
    async guardar(d) {
      const r = await C.api('/certificados/constancias', { method: 'POST', body: { ...d, paciente_id: pacienteId } });
      C.aviso(r.mensaje); if (alGuardar) alGuardar();
    },
  });
};

C.formReferencia = async function (pacienteId, alGuardar) {
  C.formulario({
    titulo: 'Referencia a especialista',
    campos: [
      { n: 'especialidad_destino', l: 'Especialidad de destino', req: true, full: true, ph: 'Ej. Cardiología' },
      { n: 'motivo', l: 'Motivo de la referencia', t: 'textarea', req: true, hint: 'El paciente podrá verlo en su portal' },
      ...(await campoFirma()),
    ],
    textoBoton: 'Emitir',
    async guardar(d) {
      const r = await C.api('/certificados/referencias', { method: 'POST', body: { ...d, paciente_id: pacienteId } });
      C.aviso(r.mensaje); if (alGuardar) alGuardar();
    },
  });
};

C.pestanaCertificados = function (box, datos, pacienteId, alCambiar) {
  const { esc, icono, fecha, vacio } = C;
  const emitir = C.permisos.certEmitir();
  const ESTADOS = ['Enviada', 'Aceptada', 'Atendida', 'Cerrada'];
  box.innerHTML = `${emitir ? `<div class="toolbar"><button class="btn sm pri" data-nueva="c">${icono('i-plus')}Constancia o incapacidad</button><button class="btn sm" data-nueva="r">${icono('i-plus')}Referencia</button></div>` : ''}
    ${datos.constancias.length || datos.referencias.length ? `<div class="tl">
      ${datos.constancias.map((x) => `<div class="tli"><div class="d">${fecha(x.fecha)} · ${esc(x.medico)}</div>
        <b>${esc(x.tipo)}: ${fecha(x.desde)} al ${fecha(x.hasta)} (${x.dias} día${x.dias === 1 ? '' : 's'})</b><p>${esc(x.motivo)}</p>
        <button class="btn sm ghost" data-const="${x.id}" style="padding-left:0">${icono('i-print')}Imprimir</button></div>`).join('')}
      ${datos.referencias.map((x) => `<div class="tli"><div class="d">${fecha(x.fecha)} · ${esc(x.medico)}</div>
        <b>Referencia a ${esc(x.especialidad_destino)}</b><p>${esc(x.motivo)}</p>
        <button class="btn sm ghost" data-ref="${x.id}" style="padding-left:0">${icono('i-print')}Imprimir</button>
        ${emitir ? `<select class="inp" data-refestado="${x.id}" style="width:auto;margin-left:8px" aria-label="Estado de la referencia">${ESTADOS.map((e) => `<option ${e === x.estado ? 'selected' : ''}>${e}</option>`).join('')}</select>` : `<span class="badge b-blue">${esc(x.estado)}</span>`}</div>`).join('')}
    </div>` : vacio('Sin constancias ni referencias', '', 'i-doc')}`;
  box.querySelectorAll('[data-nueva]').forEach((b) => b.addEventListener('click', () => (b.dataset.nueva === 'c' ? C.formConstancia : C.formReferencia)(pacienteId, alCambiar)));
  box.querySelectorAll('[data-const]').forEach((b) => b.addEventListener('click', () => C.imprimirConstancia(datos.constancias.find((x) => String(x.id) === b.dataset.const))));
  box.querySelectorAll('[data-ref]').forEach((b) => b.addEventListener('click', () => C.imprimirReferencia(datos.referencias.find((x) => String(x.id) === b.dataset.ref))));
  box.querySelectorAll('[data-refestado]').forEach((s) => s.addEventListener('change', async () => {
    try { await C.api(`/certificados/referencias/${s.dataset.refestado}/estado`, { method: 'PATCH', body: { estado: s.value } }); C.aviso('Referencia actualizada'); alCambiar(); }
    catch (e) { C.fallo(e); }
  }));
};

/* ---------------- Archivos del paciente ---------------- */
C.verDocumento = async function (id) {
  const w = window.open('', '_blank');
  if (!w) return C.aviso('Permite las ventanas emergentes para ver el documento', 'bad');
  w.document.write('<p style="font-family:sans-serif;padding:20px">Abriendo documento…</p>');
  try {
    const url = URL.createObjectURL(await C.api(`/documentos/${id}/archivo`, { comoArchivo: true }));
    w.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
  } catch (e) { w.close(); C.fallo(e); }
};

C.formDocumento = function (pacienteId, alGuardar) {
  const soloLab = C.yo.rol === 'laboratorio';
  C.formulario({
    titulo: 'Subir documento', valores: { tipo: soloLab ? 'Resultado' : 'Otro' },
    campos: [
      { n: 'titulo', l: 'Título', req: true, full: true, ph: 'Ej. Ultrasonido abdominal' },
      { n: 'tipo', l: 'Tipo', t: 'select', full: true, ops: soloLab ? ['Resultado'] : ['Resultado', 'Orden', 'Receta', 'Incapacidad', 'Referencia', 'Otro'] },
    ],
    textoBoton: 'Subir',
    alAbrir(m) {
      m.el.querySelector('form').insertAdjacentHTML('beforeend', `<div class="fld full"><label for="f_archivo">Archivo <span class="req">*</span></label>
        <input class="inp" type="file" id="f_archivo" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"><div class="hint">PDF, PNG o JPG de hasta 8 MB</div></div>`);
    },
    async guardar(d, m) {
      const archivo = m.el.querySelector('#f_archivo').files[0];
      if (!archivo) throw new Error('Elige un archivo');
      if (archivo.size > 8 * 1024 * 1024) throw new Error('El archivo no puede pasar de 8 MB');
      const qs = new URLSearchParams({ paciente_id: pacienteId, tipo: d.tipo, titulo: d.titulo });
      const r = await C.api('/documentos?' + qs, { method: 'POST', archivo });
      C.aviso(r.mensaje); if (alGuardar) alGuardar();
    },
  });
};

C.pestanaDocumentos = function (box, docs, pacienteId, alCambiar) {
  const { esc, icono, fechaHora, vacio } = C;
  const compartir = C.permisos.docsCompartir();
  box.innerHTML = `<div class="toolbar"><button class="btn sm pri" data-subir>${icono('i-plus')}Subir documento</button></div>
    ${docs.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Documento</th><th>Tipo</th><th>Subido</th><th>Portal del paciente</th><th></th></tr></thead><tbody>
      ${docs.map((d) => `<tr><td><b>${esc(d.titulo)}</b></td><td>${esc(d.tipo)}</td><td>${fechaHora(d.creado_en)}<div class="sub">${esc(d.autor || '')}</div></td>
        <td>${compartir ? `<label style="display:inline-flex;gap:7px;align-items:center;cursor:pointer"><input type="checkbox" data-visible="${d.id}" ${d.visible_paciente ? 'checked' : ''}> Visible</label>`
          : d.visible_paciente ? '<span class="badge b-green">Visible</span>' : '<span class="badge b-grey">Oculto</span>'}</td>
        <td class="acts"><button class="btn sm" data-ver="${d.id}">${icono('i-file')}Abrir</button>
          ${C.permisos.admin() || d.subido_por === C.yo.id ? `<button class="ibtn dan" title="Eliminar" data-borrar="${d.id}">${icono('i-trash')}</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>` : vacio('Sin documentos', 'Sube exámenes, órdenes o fotos en PDF o imagen.', 'i-doc')}`;
  box.querySelector('[data-subir]').addEventListener('click', () => C.formDocumento(pacienteId, alCambiar));
  box.querySelectorAll('[data-ver]').forEach((b) => b.addEventListener('click', () => C.verDocumento(b.dataset.ver)));
  box.querySelectorAll('[data-visible]').forEach((c) => c.addEventListener('change', async () => {
    try { const r = await C.api(`/documentos/${c.dataset.visible}/visible`, { method: 'PATCH', body: { visible: c.checked } }); C.aviso(r.mensaje); alCambiar(); }
    catch (e) { c.checked = !c.checked; C.fallo(e); }
  }));
  box.querySelectorAll('[data-borrar]').forEach((b) => b.addEventListener('click', async () => {
    if (!(await C.confirmar('¿Eliminar este documento? No se puede recuperar.', { si: 'Eliminar', peligro: true }))) return;
    try { await C.api('/documentos/' + b.dataset.borrar, { method: 'DELETE' }); C.aviso('Documento eliminado'); alCambiar(); }
    catch (e) { C.fallo(e); }
  }));
};
