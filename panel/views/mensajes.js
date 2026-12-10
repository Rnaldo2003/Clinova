/* Mensajes: conversaciones con pacientes (MongoDB) */
C.RESPUESTAS_RAPIDAS = ['Con gusto, ya lo revisamos.', 'Su cita está confirmada.', '¿Desde cuándo tiene esos síntomas?', 'Por favor, acérquese a la clínica.'];
C.vista('mensajes', {
  permiso: 'mensajes',
  titulo: 'Mensajes',
  async render(el, params) {
    const { api, esc, icono, avatar, vacio, hace, hora, fecha } = C;
    let actual = params[0] ? Number(params[0]) : null;
    let convs = [];
    let turno = 0;        // cada apertura tiene el suyo: una respuesta atrasada no pinta encima de otra conversación
    let mostrado = null;  // paciente cuya conversación está en pantalla
    const AREA = { Clinica: 'Clínica', Administrativa: 'Administrativa', Laboratorio: 'Laboratorio', Recepcion: 'Recepción' };
    let soloMias = !C.permisos.admin(); // cada rol empieza viendo lo que le toca responder

    el.innerHTML = `
      <div class="vhead"><div><h1>Mensajes</h1><p>Conversaciones con pacientes</p></div>
        <div class="acts"><button class="btn pri" id="nuevaM">${icono('i-plus')}Nueva conversación</button></div></div>
      <div class="card chat">
        <div class="convs" id="convs">${C.cargando()}</div>
        <div class="thread" id="thread">${vacio('Elige una conversación', 'O empieza una nueva con un paciente.', 'i-msg')}</div>
      </div>`;

    async function cargarConvs() {
      try { convs = await api('/mensajes'); }
      catch (e) {
        el.querySelector('.chat').outerHTML = `<div class="card">${vacio('Mensajes no disponibles', e.status === 503 ? 'MongoDB no está corriendo. Inícialo y recarga la página.' : e.message, 'i-msg')}</div>`;
        return false;
      }
      pintarConvs();
      return true;
    }

    function pintarConvs() {
      const lista = soloMias ? convs.filter((c) => c.de_mi_area || c.paciente_id === actual) : convs;
      const filtro = C.permisos.admin() ? '' : `<div class="chips" style="padding:10px 12px;border-bottom:1px solid var(--line-2)">
        <button class="chip ${soloMias ? 'on' : ''}" data-mias="1">Mi área</button><button class="chip ${soloMias ? '' : 'on'}" data-mias="">Todas (${convs.length})</button></div>`;
      const pendientes = (c) => c.mis_no_leidos; // solo se cuentan los de mi área
      C.$('#convs').innerHTML = filtro + (lista.length ? lista.map((c) => `
        <div class="conv ${c.paciente_id === actual ? 'on' : ''}" data-p="${c.paciente_id}">
          ${avatar(c.paciente)}
          <div class="t"><div class="r"><b>${esc(c.paciente)}</b><time>${hace(c.ultima_fecha)}</time></div>
            <p>${c.ultimo_autor === 'usuario' ? 'Tú: ' : ''}${esc(c.ultimo_texto)}</p>
            <span class="tag b-blue">${esc(AREA[c.area] || c.area)}</span></div>
          ${pendientes(c) ? `<span class="cnt">${pendientes(c)}</span>` : ''}
        </div>`).join('') : vacio(convs.length ? 'Nada pendiente de tu área' : 'Sin conversaciones', convs.length ? 'En "Todas" están las demás.' : '', 'i-msg'));
    }

    async function abrir(pid) {
      const id = Number(pid), mio = ++turno, hilo = C.$('#thread');
      actual = id;
      history.replaceState(null, '', '#/mensajes/' + actual);
      C.$$('.conv').forEach((c) => c.classList.toggle('on', Number(c.dataset.p) === actual));
      // Al cambiar de paciente se quita la conversación anterior, para no escribir en la que no es
      if (mostrado !== id) { mostrado = null; hilo.innerHTML = C.cargando(); }
      let p, msgs;
      try { [p, msgs] = await Promise.all([api('/pacientes/' + id), api(`/mensajes/paciente/${id}`)]); }
      catch (e) {
        if (mio !== turno || !hilo.isConnected) return;
        if (mostrado !== id) hilo.innerHTML = vacio('No se pudo abrir la conversación', e.message, 'i-alert');
        throw e;
      }
      if (mio !== turno || !hilo.isConnected) return; // ya se abrió otra conversación o se salió de la sección
      mostrado = id;
      const nombre = p.nombres + ' ' + p.apellidos;
      let ultimoDia = '';
      const burbujas = msgs.map((m) => {
        const dia = fecha(m.creado_en);
        const sep = dia !== ultimoDia ? `<div class="daysep">${dia}</div>` : '';
        ultimoDia = dia;
        const propio = m.autor.tipo === 'usuario';
        const puedoBorrar = (propio && m.autor.id === C.yo.id) || C.permisos.admin();
        const visto = propio && p.portal_activo && m.leido_paciente ? ' · Visto' : '';
        return `${sep}<div class="bub ${propio ? 'out' : 'in'}" ${puedoBorrar ? `data-m="${m._id}" title="Doble clic para borrar"` : ''}>
          ${propio ? `<div class="who">${m.automatico ? 'Automático' : esc(m.autor.nombre)}</div>` : ''}${esc(m.texto)}
          ${m.adjunto && m.adjunto.nombre ? `<div class="att">${icono('i-file')}${esc(m.adjunto.nombre)}${m.adjunto.tamano_kb ? ` · ${m.adjunto.tamano_kb} KB` : ''}</div>` : ''}
          <time>${hora(m.creado_en)}${m.area ? ' · ' + esc(AREA[m.area] || m.area) : ''}${visto}</time></div>`;
      }).join('');
      hilo.innerHTML = `
        <div class="thead">${avatar(nombre)}<div><b>${esc(nombre)}</b><span class="sub">${esc(p.expediente_no || '')} · ${esc(p.telefono || 'sin teléfono')}</span></div>
          <div class="acts">
            <button class="btn sm" id="entrante" title="Registrar un mensaje que el paciente envió por teléfono, WhatsApp o en persona">${icono('i-swap')}Registrar mensaje del paciente</button>
            <a class="ibtn" href="#/expediente/${p.id}" title="Expediente">${icono('i-file')}</a>
          </div></div>
        <div class="sub" style="padding:7px 16px;border-bottom:1px solid var(--line);background:${p.portal_activo ? 'var(--good-soft)' : 'var(--warn-soft)'}">
          ${p.portal_activo ? `${icono('i-check', 'style="width:14px;height:14px;vertical-align:-2px"')} ${esc(p.nombres)} tiene portal: verá tus respuestas y puede escribir desde ahí.`
            : `${esc(p.nombres)} no tiene acceso al portal, así que no verá estos mensajes. <a href="#/expediente/${p.id}">Darle acceso</a>`}</div>
        <div class="bubbles" id="bubs">${burbujas || vacio('Sin mensajes todavía', 'Escribe el primero abajo.', 'i-msg')}</div>
        <div class="chips" id="rapidas" style="padding:8px 12px 0">${C.RESPUESTAS_RAPIDAS.map((t) => `<button type="button" class="chip">${esc(t)}</button>`).join('')}</div>
        <form class="compose" id="compose">
          <textarea class="inp" id="texto" placeholder="Escribe un mensaje para ${esc(p.nombres)}… (Enter para enviar, Shift+Enter para salto de línea)" maxlength="2000"></textarea>
          <button class="btn pri" type="submit">${icono('i-send')}Enviar</button>
        </form>`;
      const b = C.$('#bubs'); b.scrollTop = b.scrollHeight;

      // Todo lo de esta conversación usa su propio id, nunca "actual", que puede haber cambiado
      const refrescar = async () => { if (await cargarConvs() && actual === id) await abrir(id); };
      const ta = C.$('#texto');
      ta.focus();
      // Una respuesta rápida se escribe en la caja para revisarla antes de enviar
      C.$('#rapidas').addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (c) { ta.value = c.textContent; ta.focus(); } });
      ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); C.$('#compose').requestSubmit(); } });
      C.$('#compose').addEventListener('submit', async (e) => {
        e.preventDefault();
        const texto = ta.value.trim(); if (!texto || ta.disabled) return; // desactivada = ya se está enviando
        ta.disabled = true;
        try { await api('/mensajes', { method: 'POST', body: { paciente_id: id, texto } }); ta.value = ''; await refrescar(); }
        catch (err) { C.fallo(err); }
        finally { ta.disabled = false; }
      });
      C.$('#entrante').addEventListener('click', () => C.formulario({
        titulo: 'Mensaje recibido de ' + nombre,
        campos: [
          { n: 'texto', l: '¿Qué escribió el paciente?', t: 'textarea', req: true },
          { n: 'area', l: 'Área', t: 'select', ops: Object.entries(AREA), hint: 'Decide a quién se avisa' },
        ],
        textoBoton: 'Registrar',
        async guardar(d) { await api('/mensajes/entrante', { method: 'POST', body: { ...d, paciente_id: id } }); C.aviso('Mensaje registrado; se avisó al personal'); await refrescar(); C.contadores(); },
      }));
      b.addEventListener('dblclick', async (e) => {
        const m = e.target.closest('[data-m]'); if (!m) return;
        if (!(await C.confirmar('¿Borrar este mensaje?', { si: 'Borrar', peligro: true }))) return;
        try { await api('/mensajes/' + m.dataset.m, { method: 'DELETE' }); await refrescar(); } catch (err) { C.fallo(err); }
      });

      // Marca como leídos los mensajes del paciente (al final: los botones ya deben funcionar mientras tanto)
      const conv = convs.find((c) => c.paciente_id === id);
      if (conv && conv.mis_no_leidos) {
        await api(`/mensajes/paciente/${id}/leidos`, { method: 'PATCH' }).catch(() => {});
        conv.no_leidos -= conv.mis_no_leidos;
        conv.mis_no_leidos = 0;
        if (hilo.isConnected) pintarConvs();
        C.contadores();
      }
    }

    C.$('#convs').addEventListener('click', (e) => {
      const f = e.target.closest('[data-mias]');
      if (f) { soloMias = Boolean(f.dataset.mias); return pintarConvs(); }
      const c = e.target.closest('.conv'); if (c) abrir(c.dataset.p).catch(C.fallo);
    });
    C.$('#nuevaM').addEventListener('click', () => {
      const m = C.modal({ titulo: 'Nueva conversación', tam: 'sm', cuerpo: `<div class="form">${C.buscaPacienteHTML()}</div>` });
      C.montarBuscaPaciente(m.el);
      m.el.querySelector('input[type=hidden]').addEventListener('change', (e) => { m.cerrar(); abrir(e.target.value).catch(C.fallo); });
    });

    if (!(await cargarConvs())) return;
    if (actual) await abrir(actual);

    // Revisa mensajes nuevos cada 20 s mientras esta sección esté abierta
    const lista = C.$('#convs');
    const timer = setInterval(async () => {
      // Si se salió de la sección (o se volvió a entrar), este reloj ya no sirve
      if (!lista.isConnected || !location.hash.startsWith('#/mensajes')) return clearInterval(timer);
      const antes = JSON.stringify(convs.map((c) => [c.paciente_id, c.ultima_fecha]));
      await cargarConvs();
      if (JSON.stringify(convs.map((c) => [c.paciente_id, c.ultima_fecha])) !== antes && actual && !C.$('#texto')?.value) abrir(actual).catch(() => {});
    }, 20000);
  },
});
