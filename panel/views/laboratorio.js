/* Laboratorio: pedir estudios, cargar resultados, revisarlos e imprimirlos */

const LAB_CLASE = { Solicitada: 'b-grey', 'En proceso': 'b-amber', Lista: 'b-blue', Entregada: 'b-green', Cancelada: 'b-red' };
const LAB_TEXTO = { Lista: 'Lista para revisar', Entregada: 'Revisada' };
C.badgeLab = (e) => `<span class="badge ${LAB_CLASE[e] || 'b-grey'}">${C.esc(LAB_TEXTO[e] || e)}</span>`;

// Estudios frecuentes con sus parámetros, para no escribirlos cada vez
const LAB_PLANTILLAS = {
  'Hemograma completo': [['Hemoglobina', 'g/dL', '12 - 17'], ['Hematocrito', '%', '36 - 50'], ['Leucocitos', '/µL', '4500 - 11000'], ['Plaquetas', '/µL', '150000 - 450000']],
  'Glucosa en ayunas': [['Glucosa', 'mg/dL', '70 - 99']],
  'Perfil lipídico': [['Colesterol total', 'mg/dL', 'Menor de 200'], ['HDL', 'mg/dL', 'Mayor de 40'], ['LDL', 'mg/dL', 'Menor de 130'], ['Triglicéridos', 'mg/dL', 'Menor de 150']],
  'Examen general de orina': [['Color', '', 'Amarillo'], ['Densidad', '', '1.005 - 1.030'], ['pH', '', '4.5 - 8'], ['Proteínas', '', 'Negativo'], ['Glucosa', '', 'Negativo']],
  Creatinina: [['Creatinina', 'mg/dL', '0.6 - 1.3']],
  'Hemoglobina glicosilada': [['HbA1c', '%', 'Menor de 5.7']],
};

// Formulario para pedir estudios. paciente = {id, nombre} opcional
C.formOrdenLab = function ({ paciente, consultaId, alGuardar } = {}) {
  C.formulario({
    titulo: 'Nueva orden de laboratorio', tam: 'lg',
    campos: [{ n: 'otros', l: 'Otros estudios', full: true, ph: 'Separados por coma. Ej. TSH, Rayos X de tórax' }],
    textoBoton: 'Pedir estudios',
    alAbrir(m) {
      const form = m.el.querySelector('form');
      form.insertAdjacentHTML('afterbegin', C.buscaPacienteHTML() + `<div class="fsec">Estudios</div>
        <div class="full checks">${Object.keys(LAB_PLANTILLAS).map((n) => `<label><input type="checkbox" data-estudio value="${C.esc(n)}"> ${C.esc(n)}</label>`).join('')}</div>`);
      C.montarBuscaPaciente(form, paciente);
    },
    async guardar(d, m) {
      if (!d.paciente_id) throw new Error('Elige un paciente de la lista');
      const estudios = [...m.el.querySelectorAll('[data-estudio]:checked')].map((c) => c.value)
        .concat(String(d.otros || '').split(',').map((s) => s.trim()).filter(Boolean));
      if (!estudios.length) throw new Error('Marca o escribe al menos un estudio');
      const r = await C.api('/laboratorio', { method: 'POST', body: { paciente_id: d.paciente_id, consulta_id: consultaId || null, estudios } });
      C.aviso(r.ids.length === 1 ? 'Orden creada' : `${r.ids.length} órdenes creadas`);
      if (alGuardar) alGuardar(r.ids);
    },
  });
};

// Abre la orden (con resultados si ya los tiene) en una ventana lista para imprimir
C.imprimirLab = async function (id) {
  const w = window.open('', '_blank', 'width=820,height=900');
  if (!w) return C.aviso('Permite las ventanas emergentes para imprimir', 'bad');
  w.document.write('<p style="font-family:sans-serif;padding:20px">Cargando orden…</p>');
  try {
    const o = await C.api('/laboratorio/' + id);
    const { esc, fecha } = C;
    const logo = new URL('img/logo-clinnova.png', location.href).href;
    w.document.open();
    w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Laboratorio #${o.id} · ${esc(o.paciente)}</title>
      <style>body{font-family:Inter,Arial,sans-serif;color:#17212c;margin:0;padding:30px 36px;font-size:14px}.top{display:flex;align-items:center;border-bottom:3px solid #0f72b8;padding-bottom:12px;flex-wrap:wrap;gap:12px}
      .top img{height:50px}.dr{margin-left:auto;text-align:right}.pac{background:#f4f9fd;border-radius:10px;padding:12px 16px;margin:16px 0;line-height:1.7}
      table{width:100%;border-collapse:collapse;margin-top:10px}th,td{text-align:left;padding:8px;border-bottom:1px solid #e4ecf4}th{font-size:11px;text-transform:uppercase;color:#6b7b8c}
      .firma{margin-top:70px;text-align:right}.firma div{display:inline-block;border-top:1px solid #17212c;width:240px;text-align:center;padding-top:6px;font-size:12.5px}
      .noprint{position:fixed;bottom:16px;right:16px;background:#0f72b8;color:#fff;border:0;border-radius:10px;padding:10px 16px;font-weight:600}@media print{.noprint{display:none}}</style></head><body>
      <button class="noprint" onclick="window.print()">Imprimir / Guardar PDF</button>
      <div class="top"><img src="${logo}" alt="Clinnova"><div class="dr"><b>${o.resultados.length ? 'Resultado' : 'Orden'} de laboratorio #${o.id}</b><br>Solicita: ${esc(o.medico)}</div></div>
      <div class="pac"><b>${esc(o.paciente)}</b> · ${o.edad != null ? o.edad + ' años' : ''} · ${esc(o.expediente_no || '')}<br>Solicitada: ${fecha(o.fecha_solicitud)}${o.fecha_resultado ? ' · Resultado: ' + fecha(o.fecha_resultado) : ''}</div>
      <h2>${esc(o.estudio)}</h2>
      ${o.resultados.length ? `<table><thead><tr><th>Parámetro</th><th>Resultado</th><th>Unidad</th><th>Referencia</th></tr></thead><tbody>
        ${o.resultados.map((f) => `<tr><td>${esc(f.parametro)}</td><td><b>${esc(f.valor)}</b></td><td>${esc(f.unidad || '')}</td><td>${esc(f.rango_referencia || '')}</td></tr>`).join('')}</tbody></table>`
        : '<p>Favor realizar el estudio indicado.</p>'}
      <div class="firma"><div>Firma y sello</div></div></body></html>`);
    w.document.close();
  } catch (e) { w.close(); C.fallo(e); }
};

C.vista('laboratorio', {
  titulo: 'Laboratorio',
  permiso: 'labVer',
  async render(el, params) {
    if (params[0] === 'ver' && params[1]) return this.ver(el, params[1]);
    return this.lista(el, params);
  },

  async lista(el, params) {
    const { api, esc, icono, avatar, vacio, fechaHora } = C;
    let estado = '';
    el.innerHTML = `
      <div class="vhead"><div><h1>Laboratorio</h1><p id="lcount">Órdenes y resultados</p></div>
        <div class="acts">${C.permisos.labOrdenar() ? `<button class="btn pri" id="nuevaL">${icono('i-plus')}Nueva orden</button>` : ''}</div></div>
      <div class="card">
        <div class="toolbar"><div class="sbox grow">${icono('i-search')}<input class="inp" id="lq" placeholder="Buscar por paciente o estudio"></div>
          <div class="chips" id="lchips"><button class="chip on" data-e="">Todas</button>
            ${Object.keys(LAB_CLASE).map((e) => `<button class="chip" data-e="${e}">${LAB_TEXTO[e] || e}</button>`).join('')}</div></div>
        <div class="tbl-wrap" id="llist">${C.cargando()}</div>
      </div>`;
    async function cargar() {
      const qs = new URLSearchParams();
      const q = C.$('#lq').value.trim(); if (q) qs.set('q', q);
      if (estado) qs.set('estado', estado);
      const l = await api('/laboratorio?' + qs);
      C.$('#lcount').textContent = `${l.length} ${l.length === 1 ? 'orden' : 'órdenes'}`;
      C.$('#llist').innerHTML = l.length ? `<table class="tbl"><thead><tr><th>Estudio</th><th>Paciente</th><th>Médico</th><th>Solicitada</th><th>Estado</th><th></th></tr></thead><tbody>
        ${l.map((o) => `<tr class="click" data-id="${o.id}">
          <td><b>${esc(o.estudio)}</b></td>
          <td><div class="who">${avatar(o.paciente)}<div><b>${esc(o.paciente)}</b><span>${esc(o.expediente_no || '')}</span></div></div></td>
          <td class="sub">${esc(o.medico)}</td>
          <td style="white-space:nowrap">${fechaHora(o.fecha_solicitud)}</td>
          <td>${C.badgeLab(o.estado)}</td>
          <td class="acts">${icono('i-chev', 'style="color:var(--ink-3)"')}</td></tr>`).join('')}</tbody></table>`
        : vacio('No hay órdenes', estado || q ? 'Cambia el filtro o la búsqueda.' : 'Aún no se ha pedido ningún estudio.', 'i-flask');
    }
    let t;
    const rec = () => cargar().catch(C.fallo);
    C.$('#lq').addEventListener('input', () => { clearTimeout(t); t = setTimeout(rec, 250); });
    C.$('#lchips').addEventListener('click', (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      C.$$('#lchips .chip').forEach((x) => x.classList.toggle('on', x === b)); estado = b.dataset.e; rec();
    });
    C.$('#llist').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) C.ir('laboratorio/ver/' + tr.dataset.id); });
    const n = C.$('#nuevaL'); if (n) n.addEventListener('click', () => C.formOrdenLab({ alGuardar: rec }));
    await cargar();

    // #/laboratorio/nueva/<pacienteId>/<consultaId?>
    if (params[0] === 'nueva' && C.permisos.labOrdenar()) {
      history.replaceState(null, '', '#/laboratorio');
      const p = params[1] ? await api('/pacientes/' + params[1]).catch(() => null) : null;
      C.formOrdenLab({ paciente: p && { id: p.id, nombre: p.nombres + ' ' + p.apellidos }, consultaId: params[2], alGuardar: rec });
    }
  },

  async ver(el, id) {
    const { api, esc, icono, avatar, fechaHora } = C;
    const o = await api('/laboratorio/' + id);
    const abierta = !['Entregada', 'Cancelada'].includes(o.estado);
    const cargarR = C.permisos.labResultados() && abierta;
    const ordenar = C.permisos.labOrdenar();

    const filaEdit = (f = {}) => `<div class="item lab">
        <input class="inp" data-k="parametro" placeholder="Parámetro" value="${esc(f.parametro || '')}">
        <input class="inp" data-k="valor" placeholder="Resultado" value="${esc(f.valor || '')}">
        <input class="inp" data-k="unidad" placeholder="Unidad" value="${esc(f.unidad || '')}">
        <input class="inp" data-k="rango_referencia" placeholder="Referencia" value="${esc(f.rango_referencia || '')}">
        <button type="button" class="ibtn dan" data-quitar title="Quitar">${icono('i-trash')}</button></div>`;
    const iniciales = o.resultados.length ? o.resultados
      : (LAB_PLANTILLAS[o.estudio] || [['', '', '']]).map(([parametro, unidad, rango_referencia]) => ({ parametro, unidad, rango_referencia }));

    const tabla = o.resultados.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Parámetro</th><th>Resultado</th><th>Unidad</th><th>Referencia</th></tr></thead><tbody>
      ${o.resultados.map((f) => `<tr><td><b>${esc(f.parametro)}</b></td><td><b>${esc(f.valor)}</b></td><td>${esc(f.unidad || '—')}</td><td class="sub">${esc(f.rango_referencia || '—')}</td></tr>`).join('')}</tbody></table></div>`
      : C.vacio(o.estado === 'Cancelada' ? 'Orden cancelada' : 'Todavía no hay resultados', '', 'i-flask');

    el.innerHTML = `
      <div class="vhead"><a class="btn sm ghost" href="#/laboratorio">${icono('i-left')}Laboratorio</a>
        <div class="acts">
          ${C.permisos.clinico() || C.yo.rol === 'enfermeria' ? `<a class="btn" href="#/expediente/${o.paciente_id}">${icono('i-file')}Expediente</a>` : ''}
          ${C.permisos.docs() ? `<button class="btn" id="ladj">${icono('i-doc')}Adjuntar archivo</button>` : ''}
          <button class="btn" id="limp">${icono('i-print')}Imprimir</button>
          ${ordenar && ['Solicitada', 'En proceso'].includes(o.estado) ? `<button class="btn dan" data-estado="Cancelada">Cancelar orden</button>` : ''}
          ${C.permisos.labResultados() && o.estado === 'Solicitada' ? `<button class="btn" data-estado="En proceso">${icono('i-flask')}Empezar</button>` : ''}
          ${ordenar && o.estado === 'Lista' ? `<button class="btn pri" data-estado="Entregada">${icono('i-check')}Marcar como revisada</button>` : ''}
        </div></div>
      <div class="card" style="margin-bottom:16px"><div class="ptop">${avatar(o.paciente)}
        <div><h2>${esc(o.estudio)}</h2><div class="meta">${esc(o.paciente)} (${esc(o.expediente_no || '')}) · ${o.edad ?? '—'} años · Pide ${esc(o.medico)} · ${fechaHora(o.fecha_solicitud)}</div></div>
        <div class="acts">${C.badgeLab(o.estado)}</div></div>
        ${o.estado === 'Lista' ? `<div class="sub" style="padding:0 20px 14px">El paciente verá este resultado en su portal cuando el médico lo marque como revisado.</div>` : ''}</div>
      ${cargarR ? `<div class="card"><div class="ch"><h3>${icono('i-flask')}Cargar resultados</h3></div><div class="cb">
          <div class="err" hidden></div><div class="items" id="lfilas">${iniciales.map(filaEdit).join('')}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">
            <button class="btn sm" id="lmas">${icono('i-plus')}Agregar parámetro</button><span style="flex:1"></span>
            ${o.estado === 'Lista' ? `<button class="btn pri" data-guardar="1">${icono('i-check')}Guardar correcciones</button>`
              : `<button class="btn" data-guardar="">Guardar avance</button><button class="btn pri" data-guardar="1">${icono('i-check')}Finalizar resultados</button>`}
          </div></div></div>`
        : `<div class="card"><div class="ch"><h3>${icono('i-flask')}Resultados</h3></div>${tabla}</div>`}`;

    C.$('#limp').onclick = () => C.imprimirLab(o.id);
    // El archivo queda en los documentos del paciente
    if (C.$('#ladj')) C.$('#ladj').onclick = () => C.formDocumento(o.paciente_id);
    C.$$('[data-estado]', el).forEach((b) => b.addEventListener('click', async () => {
      const e = b.dataset.estado;
      if (e === 'Cancelada' && !(await C.confirmar('¿Cancelar esta orden de laboratorio?', { si: 'Cancelar orden', peligro: true }))) return;
      try { await api(`/laboratorio/${o.id}/estado`, { method: 'PATCH', body: { estado: e } }); C.aviso('Orden actualizada'); C.recargar(); C.contadores(); }
      catch (err) { C.fallo(err); }
    }));
    if (!cargarR) return;
    const lista = C.$('#lfilas'), errBox = el.querySelector('.err');
    C.$('#lmas').onclick = () => { lista.insertAdjacentHTML('beforeend', filaEdit()); lista.lastElementChild.querySelector('input').focus(); };
    lista.addEventListener('click', (e) => { const q = e.target.closest('[data-quitar]'); if (q) q.closest('.item').remove(); });
    C.$$('[data-guardar]', el).forEach((b) => b.addEventListener('click', async () => {
      errBox.hidden = true; b.disabled = true;
      const resultados = [...lista.querySelectorAll('.item')].map((it) => Object.fromEntries(
        [...it.querySelectorAll('[data-k]')].map((i) => [i.dataset.k, i.value.trim() || null])));
      const incompleta = resultados.find((f) => f.valor && !f.parametro);
      try {
        if (incompleta) throw new Error('Hay un resultado sin nombre de parámetro');
        const r = await api(`/laboratorio/${o.id}/resultados`, { method: 'PUT', body: { resultados, finalizar: Boolean(b.dataset.guardar) } });
        C.aviso(r.mensaje); C.recargar();
      } catch (err) { errBox.textContent = err.message; errBox.hidden = false; b.disabled = false; }
    }));
  },
});
