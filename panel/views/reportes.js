/* Reportes de un periodo. Gráficas de una sola serie: un color, el valor escrito y detalle al pasar el cursor. */

C.vista('reportes', {
  titulo: 'Reportes',
  permiso: 'reportes',
  async render(el) {
    const { api, esc, icono, vacio, fecha, hoyISO, estadoTexto } = C;
    const haceDias = (n) => C.enDias(-n);
    let datos = null;
    el.innerHTML = `
      <div class="vhead"><div><h1>Reportes</h1><p id="rperiodo">Actividad de la clínica</p></div>
        <div class="acts">${C.permisos.admin() ? `<button class="btn" id="rcsv">${icono('i-download')}Exportar</button>` : ''}<button class="btn" id="rimp">${icono('i-print')}Imprimir</button></div></div>
      <div class="card filtros" style="margin-bottom:16px"><div class="toolbar" style="border:0">
        <div class="chips" id="rchips"><button class="chip" data-d="6">7 días</button><button class="chip on" data-d="29">30 días</button><button class="chip" data-d="89">90 días</button></div>
        <label class="sub">Desde <input class="inp" type="date" id="rd" value="${haceDias(29)}" style="width:auto"></label>
        <label class="sub">Hasta <input class="inp" type="date" id="rh" value="${hoyISO()}" style="width:auto"></label></div></div>
      <div id="rbox">${C.cargando()}</div>`;

    const tarjeta = (n, l, ic, col) => `<div class="stat"><div class="ico ${col}">${icono(ic)}</div><div><div class="n" style="font-size:21px">${n}</div><div class="l">${l}</div></div></div>`;
    const panel = (titulo, ic, cuerpo) => `<div class="card"><div class="ch"><h3>${icono(ic)}${titulo}</h3></div><div class="cb">${cuerpo}</div></div>`;

    // Barras horizontales: etiqueta, barra proporcional y valor
    const barrasH = (filas, formato = (v) => v) => {
      const max = Math.max(1, ...filas.map((f) => f.v));
      return filas.length ? `<div class="hbars">${filas.map((f) => `<div class="hb" title="${esc(f.l)}: ${esc(formato(f.v))}">
        <span class="hl">${esc(f.l)}</span><span class="ht"><i style="width:${(f.v / max) * 100}%"></i></span><b>${esc(formato(f.v))}</b></div>`).join('')}</div>`
        : vacio('Sin datos en este periodo', '', 'i-bars');
    };

    // Columnas en el tiempo: un día por columna; si el periodo es largo, una semana por columna
    const columnas = (porDia, desde, hasta, formato = (v) => v) => {
      const dias = [];
      for (let d = C.aFecha(desde); d <= C.aFecha(hasta); d.setDate(d.getDate() + 1)) {
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        dias.push({ iso, v: Number((porDia.find((x) => x.fecha === iso) || {}).total || 0) });
      }
      const semanal = dias.length > 31;
      const grupos = semanal ? [] : dias.map((d) => ({ ini: d.iso, fin: d.iso, v: d.v }));
      if (semanal) for (let i = 0; i < dias.length; i += 7) {
        const s = dias.slice(i, i + 7);
        grupos.push({ ini: s[0].iso, fin: s[s.length - 1].iso, v: Math.round(s.reduce((a, d) => a + d.v, 0) * 100) / 100 });
      }
      const max = Math.max(...grupos.map((g) => g.v));
      if (!max) return vacio('Sin datos en este periodo', '', 'i-bars');
      const corta = (iso) => { const f = C.aFecha(iso); return `${f.getDate()}/${f.getMonth() + 1}`; };
      const paso = Math.max(1, Math.ceil(grupos.length / 8));
      return `<div class="sub">${semanal ? 'Por semana' : 'Por día'} · máximo ${esc(formato(max))}</div>
        <div class="cols">${grupos.map((g, i) => `<div class="co" title="${semanal ? `${fecha(g.ini)} al ${fecha(g.fin)}` : fecha(g.ini)}: ${esc(formato(g.v))}">
          <span class="ct"><i style="height:${g.v ? Math.max(3, (g.v / max) * 100) : 0}%"></i></span><span class="cx">${i % paso === 0 ? corta(g.ini) : ''}</span></div>`).join('')}</div>`;
    };

    function pintar() {
      const r = datos, t = r.totales, ing = r.ingresos;
      C.$('#rperiodo').textContent = `Del ${fecha(r.desde)} al ${fecha(r.hasta)}`;
      C.$('#rbox').innerHTML = `
        <section class="stats s4">
          ${tarjeta(t.citas, 'Citas', 'i-cal', 'i-blue')}${tarjeta(t.atendidas, 'Atendidas', 'i-check', 'i-green')}
          ${tarjeta(t.ausentismo + '%', `Ausentismo (${t.ausencias} no llegaron)`, 'i-alert', 'i-amber')}${tarjeta(t.canceladas, 'Canceladas', 'i-x', 'i-red')}
          ${tarjeta(t.consultas, 'Consultas', 'i-steth', 'i-purple')}${tarjeta(t.pacientes_nuevos, 'Pacientes nuevos', 'i-users', 'i-blue')}
          ${tarjeta(t.ordenes_laboratorio, 'Órdenes de laboratorio', 'i-flask', 'i-green')}${ing ? tarjeta(C.dinero(ing.total), 'Cobrado en el periodo', 'i-coins', 'i-amber') : ''}
        </section>
        <div class="rgrid">
          ${panel('Citas por día', 'i-bars', columnas(r.por_dia, r.desde, r.hasta))}
          ${panel('Citas por estado', 'i-cal', barrasH(r.estados.map((e) => ({ l: estadoTexto(e.estado), v: e.total }))))}
          ${panel('Diagnósticos más frecuentes', 'i-steth', barrasH(r.diagnosticos.map((d) => ({ l: d.diagnostico + (d.cie10 ? ` (${d.cie10})` : ''), v: d.total }))))}
          ${panel('Por médico', 'i-users', r.por_medico.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Médico</th><th class="num">Citas</th><th class="num">Atendidas</th><th class="num">Ausencias</th></tr></thead><tbody>
            ${r.por_medico.map((m) => `<tr><td><b>${esc(m.medico)}</b></td><td class="num">${m.citas}</td><td class="num">${m.atendidas}</td><td class="num">${m.ausencias}</td></tr>`).join('')}</tbody></table></div>` : vacio('Sin citas en este periodo', '', 'i-users'))}
          ${ing ? panel('Dinero cobrado', 'i-coins', columnas(ing.por_dia, r.desde, r.hasta, C.dinero)) : ''}
          ${ing ? panel('Por método de pago', 'i-coins', barrasH(ing.por_metodo.map((m) => ({ l: m.metodo, v: m.total })), C.dinero) + `<p class="sub" style="margin:14px 0 0">Por cobrar en total (a hoy): <b>${C.dinero(ing.por_cobrar)}</b></p>`) : ''}
        </div>`;
    }
    let pedido = 0;
    async function cargar() {
      const n = ++pedido;
      const r = await api(`/reportes?desde=${C.$('#rd').value}&hasta=${C.$('#rh').value}`);
      if (n !== pedido) return; // ya se pidió otro periodo
      datos = r; pintar();
    }
    const rec = () => cargar().catch((e) => { datos = null; C.$('#rbox').innerHTML = vacio('No se pudo generar el reporte', e.message, 'i-alert'); });
    C.$('#rchips').addEventListener('click', (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      C.$$('#rchips .chip').forEach((x) => x.classList.toggle('on', x === b));
      C.$('#rd').value = haceDias(Number(b.dataset.d)); C.$('#rh').value = hoyISO(); rec();
    });
    ['#rd', '#rh'].forEach((s) => C.$(s).addEventListener('change', () => { C.$$('#rchips .chip').forEach((x) => x.classList.remove('on')); rec(); }));
    C.$('#rimp').addEventListener('click', () => window.print());
    if (C.$('#rcsv')) C.$('#rcsv').addEventListener('click', () => {
      if (!datos) return C.aviso('No hay datos para exportar', 'bad');
      const filas = [
        ...Object.entries(datos.totales).map(([k, v]) => ['Resumen', k.replace(/_/g, ' '), v]),
        ...datos.por_dia.map((d) => ['Citas por día', d.fecha, d.total]),
        ...datos.estados.map((e) => ['Citas por estado', estadoTexto(e.estado), e.total]),
        ...datos.diagnosticos.map((d) => ['Diagnósticos', d.diagnostico, d.total]),
        ...datos.por_medico.map((m) => ['Citas por médico', m.medico, m.citas]),
        ...(datos.ingresos ? [...datos.ingresos.por_dia.map((d) => ['Cobrado por día', d.fecha, d.total]), ...datos.ingresos.por_metodo.map((m) => ['Cobrado por método', m.metodo, m.total])] : []),
      ];
      C.exportarCSV('reporte', [['Sección', (f) => f[0]], ['Concepto', (f) => f[1]], ['Valor', (f) => f[2]]], filas, `${datos.desde}_${datos.hasta}`);
    });
    await cargar();
  },
});
