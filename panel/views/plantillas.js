/* Plantillas de consulta: llenar el formulario con un texto guardado, guardar lo escrito y administrarlas */
C.CAMPOS_PLANTILLA = [
  { n: 'motivo', l: 'Motivo de consulta', full: true },
  { n: 'historia', l: 'Historia de la enfermedad actual', t: 'textarea' },
  { n: 'exploracion', l: 'Exploración física', t: 'textarea' },
  { n: 'diagnostico', l: 'Diagnóstico' },
  { n: 'cie10', l: 'Código CIE-10' },
  { n: 'tratamiento', l: 'Tratamiento', t: 'textarea' },
  { n: 'indicaciones', l: 'Indicaciones para el paciente', t: 'textarea' },
];

// caja: dónde va la barra. leer(): lo escrito ahora. aplicar(plantilla): llena el formulario
C.barraPlantillas = async function (caja, { leer, aplicar }) {
  const { api, esc, icono } = C;
  let lista = [];
  const cargar = async () => {
    lista = await api('/plantillas');
    caja.innerHTML = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <select class="inp" data-usar style="flex:1;min-width:200px" aria-label="Usar una plantilla">
        <option value="">${lista.length ? 'Usar una plantilla…' : 'Aún no hay plantillas'}</option>
        ${lista.map((t) => `<option value="${t.id}">${esc(t.nombre)}${t.compartida ? '' : ' (solo mía)'}</option>`).join('')}</select>
      ${C.permisos.plantillas() ? `<button type="button" class="btn sm" data-nueva>${icono('i-plus')}Guardar como plantilla</button>
        <button type="button" class="btn sm ghost" data-admin>${icono('i-edit')}Administrar</button>` : ''}</div>`;
    caja.querySelector('[data-usar]').addEventListener('change', async (e) => {
      const t = lista.find((x) => String(x.id) === e.target.value);
      e.target.value = '';
      if (t) await aplicar(t);
    });
    const nueva = caja.querySelector('[data-nueva]');
    if (nueva) nueva.addEventListener('click', guardarComo);
    const admin = caja.querySelector('[data-admin]');
    if (admin) admin.addEventListener('click', administrar);
  };
  const recargar = () => cargar().catch(C.fallo);

  function guardarComo() {
    const actual = leer();
    if (![...C.CAMPOS_PLANTILLA.map((c) => actual[c.n]), actual.items.length].some(Boolean)) {
      return C.aviso('Escribe primero lo que quieres guardar', 'bad');
    }
    C.formulario({
      titulo: 'Guardar como plantilla', tam: 'sm', valores: { compartida: 0 },
      campos: [
        { n: 'nombre', l: 'Nombre', req: true, full: true, ph: 'Ej. Control de diabetes', hint: 'Revisa que lo escrito no tenga datos de este paciente' },
        { n: 'compartida', l: 'Quién la puede usar', t: 'select', full: true, ops: [[0, 'Solo yo'], [1, 'Todo el personal']] },
      ],
      async guardar(d) {
        await api('/plantillas', { method: 'POST', body: { ...actual, ...d } });
        C.aviso('Plantilla guardada'); recargar();
      },
    });
  }

  function editar(t) {
    C.formulario({
      titulo: 'Editar plantilla', tam: 'lg', valores: t,
      campos: [
        { n: 'nombre', l: 'Nombre', req: true },
        { n: 'compartida', l: 'Quién la puede usar', t: 'select', ops: [[0, 'Solo quien la creó'], [1, 'Todo el personal']] },
        ...C.CAMPOS_PLANTILLA,
      ],
      // los medicamentos y el control se conservan
      async guardar(d) {
        await api('/plantillas/' + t.id, { method: 'PUT', body: { ...d, items: t.items, seg_dias: t.seg_dias } });
        C.aviso('Plantilla actualizada'); recargar();
      },
    });
  }

  function administrar() {
    const m = C.modal({
      titulo: 'Plantillas de consulta',
      cuerpo: lista.length ? lista.map((t) => `<div style="display:flex;gap:10px;align-items:center;padding:10px 0;border-bottom:1px solid var(--line-2)">
          <div style="flex:1;min-width:0"><b>${esc(t.nombre)}</b><div class="sub">${t.compartida ? 'Compartida' : 'Privada'}${t.autor ? ' · ' + esc(t.autor) : ''}${t.items.length ? ` · ${t.items.length} medicamento${t.items.length === 1 ? '' : 's'}` : ''}</div></div>
          ${t.puede_editar ? `<button class="ibtn" title="Editar" data-ed="${t.id}">${icono('i-edit')}</button><button class="ibtn dan" title="Eliminar" data-del="${t.id}">${icono('i-trash')}</button>` : ''}
        </div>`).join('') : C.vacio('Aún no hay plantillas', 'Escribe una consulta y usa "Guardar como plantilla".', 'i-clip'),
      pie: '<button class="btn" data-x>Cerrar</button>',
    });
    m.el.addEventListener('click', async (e) => {
      const ed = e.target.closest('[data-ed]'), del = e.target.closest('[data-del]');
      const t = lista.find((x) => String(x.id) === (ed ? ed.dataset.ed : del ? del.dataset.del : ''));
      if (!t) return;
      m.cerrar();
      if (ed) return editar(t);
      if (!(await C.confirmar(`¿Eliminar la plantilla "${t.nombre}"?`, { si: 'Eliminar', peligro: true }))) return;
      try { await api('/plantillas/' + t.id, { method: 'DELETE' }); C.aviso('Plantilla eliminada'); recargar(); } catch (x) { C.fallo(x); }
    });
  }

  await cargar();
};
