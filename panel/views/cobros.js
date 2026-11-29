/* Cobros y pagos: cobrar, abonar, anular e imprimir recibos */

C.dinero = (v) => 'L ' + Number(v || 0).toLocaleString('es-HN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const PAGO_CLASE = { Pendiente: 'b-amber', Parcial: 'b-purple', Pagado: 'b-green', Vencido: 'b-red', Anulado: 'b-grey' };
C.badgePago = (e) => `<span class="badge ${PAGO_CLASE[e] || 'b-grey'}">${C.esc(e)}</span>`;
const METODOS_PAGO = ['Efectivo', 'Tarjeta', 'Transferencia', 'Otro'];

// Nuevo cobro. paciente = {id, nombre}; cita = {id, servicio_id} opcionales
C.formCobro = async function ({ paciente, cita, alGuardar } = {}) {
  const cat = await C.catalogos();
  const servicio = cita && cat.servicios.find((s) => s.id === cita.servicio_id);
  C.formulario({
    titulo: 'Nuevo cobro',
    valores: servicio ? { servicio: servicio.id, concepto: servicio.nombre, monto_total: servicio.precio, abono: servicio.precio } : {},
    campos: [
      { n: 'servicio', l: 'Servicio', t: 'select', vacio: 'Otro concepto', ops: cat.servicios.map((s) => [s.id, `${s.nombre} · ${C.dinero(s.precio)}`]), full: true },
      { n: 'concepto', l: 'Concepto', req: true, full: true, ph: 'Ej. Consulta general' },
      { n: 'monto_total', l: 'Total (L)', t: 'number', req: true, min: 0, step: '0.01' },
      { n: 'abono', l: 'Paga ahora (L)', t: 'number', min: 0, step: '0.01', hint: 'Déjalo vacío si paga después' },
      { n: 'metodo', l: 'Método de pago', t: 'select', ops: METODOS_PAGO },
    ],
    textoBoton: 'Registrar cobro',
    alAbrir(m) {
      const form = m.el.querySelector('form');
      form.insertAdjacentHTML('afterbegin', C.buscaPacienteHTML());
      C.montarBuscaPaciente(form, paciente);
      form.querySelector('[name=servicio]').addEventListener('change', (e) => {
        const s = cat.servicios.find((x) => String(x.id) === e.target.value);
        if (!s) return;
        form.querySelector('[name=concepto]').value = s.nombre;
        form.querySelector('[name=monto_total]').value = s.precio;
        form.querySelector('[name=abono]').value = s.precio;
      });
    },
    async guardar(d) {
      if (!d.paciente_id) throw new Error('Elige un paciente de la lista');
      const { servicio: _s, ...datos } = d;
      // Si cambian el paciente, el cobro deja de pertenecer a la cita
      const mismaCita = cita && paciente && String(paciente.id) === String(d.paciente_id);
      const r = await C.api('/pagos', { method: 'POST', body: { ...datos, cita_id: mismaCita ? cita.id : null } });
      C.aviso(r.mensaje);
      if (alGuardar) alGuardar(r.id);
    },
  });
};

// Ventana con el detalle de un cobro
C.verCobro = async function (id, alCambiar) {
  const { esc, icono, fechaHora, dinero } = C;
  const g = await C.api('/pagos/' + id);
  const debe = ['Pendiente', 'Parcial'].includes(g.estado);
  const m = C.modal({
    titulo: `Cobro #${g.id}`,
    cuerpo: `<p style="margin:0 0 4px"><b>${esc(g.paciente)}</b> <span class="sub">${esc(g.expediente_no || '')}</span></p>
      <p style="margin:0 0 12px">${esc(g.concepto || 'Sin concepto')} · ${C.badgePago(g.estado)}</p>
      <div class="vit" style="padding:0 0 12px"><div><span>Total</span><b>${dinero(g.monto_total)}</b></div><div><span>Pagado</span><b>${dinero(g.monto_pagado)}</b></div><div><span>Falta</span><b>${dinero(g.estado === 'Anulado' ? 0 : g.saldo)}</b></div></div>
      ${g.abonos.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Fecha</th><th>Monto</th><th>Método</th><th>Recibió</th></tr></thead><tbody>
        ${g.abonos.map((a) => `<tr><td>${fechaHora(a.fecha)}</td><td><b>${dinero(a.monto)}</b></td><td>${esc(a.metodo)}</td><td class="sub">${esc(a.recibido_por || '—')}</td></tr>`).join('')}</tbody></table></div>`
        : '<p class="sub">Todavía no se ha recibido ningún pago.</p>'}`,
    pie: `${C.permisos.cobrosAnular() && g.estado !== 'Anulado' ? '<button class="btn dan" data-anular style="margin-right:auto">Anular</button>' : ''}
      <button class="btn" data-recibo>${icono('i-print')}Recibo</button>
      ${debe ? `<button class="btn pri" data-abonar>${icono('i-coins')}Registrar pago</button>` : ''}`,
  });
  m.el.querySelector('[data-recibo]').onclick = () => C.imprimirRecibo(g.id);
  const ab = m.el.querySelector('[data-abonar]');
  if (ab) ab.onclick = () => {
    m.cerrar();
    C.formulario({
      titulo: `Pago del cobro #${g.id}`, tam: 'sm', valores: { monto: g.saldo },
      campos: [
        { n: 'monto', l: `Monto (falta ${dinero(g.saldo)})`, t: 'number', req: true, min: 0, step: '0.01', full: true },
        { n: 'metodo', l: 'Método de pago', t: 'select', ops: METODOS_PAGO, full: true },
      ],
      textoBoton: 'Registrar',
      async guardar(d) {
        const r = await C.api(`/pagos/${g.id}/abonos`, { method: 'POST', body: d });
        C.aviso(r.mensaje); if (alCambiar) alCambiar();
      },
    });
  };
  const an = m.el.querySelector('[data-anular]');
  if (an) an.onclick = async () => {
    m.cerrar();
    if (!(await C.confirmar(`¿Anular el cobro #${g.id}? Dejará de contar en la caja y en los reportes.`, { si: 'Anular cobro', peligro: true }))) return;
    try { await C.api(`/pagos/${g.id}/anular`, { method: 'PATCH' }); C.aviso('Cobro anulado'); if (alCambiar) alCambiar(); }
    catch (e) { C.fallo(e); }
  };
};

C.imprimirRecibo = function (id) {
  const { esc, fechaHora, dinero } = C;
  return C.imprimirHoja(`Recibo #${id}`, async () => {
    const g = await C.api('/pagos/' + id);
    return `<div class="top"><img src="${C.logo()}" alt="Clinnova"><div class="dr"><b>Recibo #${g.id}</b><br>${fechaHora(g.fecha)}</div></div>
      <div class="pac"><b>${esc(g.paciente)}</b> · ${esc(g.expediente_no || '')}<br>Concepto: ${esc(g.concepto || '—')}${g.estado === 'Anulado' ? '<br><b>COBRO ANULADO</b>' : ''}</div>
      <table><thead><tr><th>Fecha</th><th>Método</th><th>Monto</th></tr></thead><tbody>
        ${g.abonos.map((a) => `<tr><td>${fechaHora(a.fecha)}</td><td>${esc(a.metodo)}</td><td>${dinero(a.monto)}</td></tr>`).join('') || '<tr><td colspan="3">Sin pagos registrados</td></tr>'}</tbody></table>
      <p style="text-align:right;line-height:1.8">Total: <b>${dinero(g.monto_total)}</b><br>Pagado: <b>${dinero(g.monto_pagado)}</b><br>Saldo: <b>${dinero(g.estado === 'Anulado' ? 0 : g.saldo)}</b></p>
      <p style="font-size:12px;color:#6b7b8c">Comprobante interno de la clínica. No es una factura fiscal.</p>
      <div class="firma"><div>Recibí conforme</div></div>`;
  });
};

C.tablaCobros = function (lista, { conPaciente = true } = {}) {
  const { esc, icono, avatar, fecha, dinero } = C;
  return `<table class="tbl"><thead><tr><th>Cobro</th>${conPaciente ? '<th>Paciente</th>' : ''}<th>Fecha</th><th class="num">Total</th><th class="num">Falta</th><th>Estado</th><th></th></tr></thead><tbody>
    ${lista.map((g) => `<tr class="click" data-cobro="${g.id}" style="${g.estado === 'Anulado' ? 'opacity:.6' : ''}">
      <td><b>#${g.id}</b> ${esc(g.concepto || '')}</td>
      ${conPaciente ? `<td><div class="who">${avatar(g.paciente)}<div><b>${esc(g.paciente)}</b><span>${esc(g.expediente_no || '')}</span></div></div></td>` : ''}
      <td style="white-space:nowrap">${fecha(g.fecha)}</td>
      <td class="num">${dinero(g.monto_total)}</td>
      <td class="num">${dinero(g.estado === 'Anulado' ? 0 : g.saldo)}</td>
      <td>${C.badgePago(g.estado)}</td>
      <td class="acts">${icono('i-chev', 'style="color:var(--ink-3)"')}</td></tr>`).join('')}</tbody></table>`;
};

C.vista('cobros', {
  titulo: 'Cobros',
  permiso: 'cobros',
  async render(el, params) {
    const { api, esc, icono, vacio, dinero, hoyISO } = C;
    let filtro = '', actuales = [];
    el.innerHTML = `
      <div class="vhead"><div><h1>Cobros</h1><p>Caja del día y cuentas por cobrar</p></div>
        <div class="acts">${C.permisos.admin() ? `<button class="btn" id="expG">${icono('i-download')}Exportar</button>` : ''}<button class="btn pri" id="nuevoG">${icono('i-plus')}Nuevo cobro</button></div></div>
      <div class="toolbar" style="padding:0 0 12px;border:0"><label class="sub">Caja del día <input class="inp" type="date" id="gdia" value="${hoyISO()}" max="${hoyISO()}" style="width:auto"></label><span class="sub" id="gmet"></span></div>
      <section class="stats s3" id="gres"></section>
      <div class="card">
        <div class="toolbar"><div class="sbox grow">${icono('i-search')}<input class="inp" id="gq" placeholder="Buscar por paciente o concepto"></div>
          <div class="chips" id="gchips"><button class="chip on" data-e="">Todos</button><button class="chip" data-e="porcobrar">Por cobrar</button>
            <button class="chip" data-e="Pagado">Pagados</button><button class="chip" data-e="Anulado">Anulados</button></div></div>
        <div class="tbl-wrap" id="glist">${C.cargando()}</div>
      </div>`;
    const tarjeta = (n, l, ic, col) => `<div class="stat"><div class="ico ${col}">${icono(ic)}</div><div><div class="n" style="font-size:21px">${n}</div><div class="l">${l}</div></div></div>`;
    async function cargar() {
      const qs = new URLSearchParams();
      const q = C.$('#gq').value.trim(); if (q) qs.set('q', q);
      if (filtro) qs.set('estado', filtro);
      const [lista, res] = await Promise.all([api('/pagos?' + qs), api('/pagos/resumen?fecha=' + C.$('#gdia').value)]);
      actuales = lista;
      C.$('#gres').innerHTML = tarjeta(dinero(res.cobrado), res.fecha === hoyISO() ? 'Cobrado hoy' : 'Cobrado ese día', 'i-coins', 'i-green')
        + tarjeta(dinero(res.por_cobrar), 'Por cobrar en total', 'i-follow', 'i-amber')
        + tarjeta(res.cobros_pendientes, 'Cobros con saldo', 'i-list', 'i-blue');
      C.$('#gmet').textContent = res.metodos.map((x) => `${x.metodo}: ${dinero(x.total)}`).join(' · ');
      C.$('#glist').innerHTML = lista.length ? C.tablaCobros(lista) : vacio('No hay cobros', filtro || q ? 'Cambia el filtro o la búsqueda.' : 'Registra el primero con "Nuevo cobro".', 'i-coins');
    }
    const rec = () => cargar().catch(C.fallo);
    let t;
    C.$('#gq').addEventListener('input', () => { clearTimeout(t); t = setTimeout(rec, 250); });
    C.$('#gdia').addEventListener('change', rec);
    C.$('#gchips').addEventListener('click', (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      C.$$('#gchips .chip').forEach((x) => x.classList.toggle('on', x === b)); filtro = b.dataset.e; rec();
    });
    C.$('#glist').addEventListener('click', (e) => { const tr = e.target.closest('[data-cobro]'); if (tr) C.verCobro(tr.dataset.cobro, rec).catch(C.fallo); });
    C.$('#nuevoG').addEventListener('click', () => C.formCobro({ alGuardar: rec }));
    if (C.$('#expG')) C.$('#expG').onclick = () => C.exportarCSV('cobros', [
      ['Cobro', (g) => g.id], ['Fecha', (g) => String(g.fecha).slice(0, 10)], ['Paciente', (g) => g.paciente], ['Expediente', (g) => g.expediente_no],
      ['Concepto', (g) => g.concepto], ['Total', (g) => g.monto_total], ['Pagado', (g) => g.monto_pagado], ['Estado', (g) => g.estado],
    ], actuales);
    await cargar();

    // #/cobros/nuevo/<pacienteId>/<citaId?>
    if (params[0] === 'nuevo') {
      history.replaceState(null, '', '#/cobros');
      const [p, c] = await Promise.all([
        params[1] ? api('/pacientes/' + params[1]).catch(() => null) : null,
        params[2] ? api('/citas/' + params[2]).catch(() => null) : null,
      ]);
      C.formCobro({ paciente: p && { id: p.id, nombre: p.nombres + ' ' + p.apellidos }, cita: c, alGuardar: rec });
    }
  },
});
