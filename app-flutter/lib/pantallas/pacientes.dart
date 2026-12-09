// Lista de pacientes y expediente completo (con una pestaña por cada cosa que guarda el expediente).
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../api.dart';
import '../comun.dart';
import '../formulario.dart';
import '../widgets.dart';
import 'citas.dart';
import 'clinico.dart';
import 'gestion.dart';
import 'mensajes.dart';

String _sinTildes(String s) {
  const de = 'áéíóúüñ', a = 'aeiouun';
  var r = s.toLowerCase();
  for (var i = 0; i < de.length; i++) {
    r = r.replaceAll(de[i], a[i]);
  }
  return r;
}

List<CampoForm> camposPaciente({bool antecedentes = true}) => [
      const CampoForm.seccion('Datos personales'),
      const CampoForm('nombres', 'Nombres', requerido: true),
      const CampoForm('apellidos', 'Apellidos', requerido: true),
      const CampoForm('identidad', 'Identidad'),
      const CampoForm('fecha_nacimiento', 'Fecha de nacimiento', tipo: Tipo.fecha),
      const CampoForm('sexo', 'Sexo', tipo: Tipo.seleccion, opciones: [('F', 'Femenino'), ('M', 'Masculino'), ('O', 'Otro')]),
      CampoForm('tipo_sangre', 'Tipo de sangre', tipo: Tipo.seleccion, opciones: [for (final t in ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-']) (t, t)]),
      const CampoForm.seccion('Contacto'),
      const CampoForm('telefono', 'Teléfono', tipo: Tipo.telefono),
      const CampoForm('email', 'Correo', tipo: Tipo.correo),
      const CampoForm('direccion', 'Dirección'),
      const CampoForm('contacto_emerg_nombre', 'Contacto de emergencia'),
      const CampoForm('contacto_emerg_telefono', 'Teléfono de emergencia', tipo: Tipo.telefono),
      const CampoForm.seccion('Información clínica'),
      const CampoForm('alergias', 'Alergias', tipo: Tipo.multilinea),
      if (antecedentes) const CampoForm('antecedentes', 'Antecedentes', tipo: Tipo.multilinea),
    ];

/// Formulario de paciente nuevo (p == null) o de edición.
Future<bool> formPaciente(BuildContext context, [Map<String, dynamic>? p]) {
  final campos = [
    for (final c in camposPaciente(antecedentes: sesion.puede('clinicoVer')))
      c.tipo == Tipo.seccion
          ? c
          : CampoForm(c.clave, c.etiqueta,
              tipo: c.tipo,
              requerido: c.requerido,
              opciones: c.opciones,
              ayuda: c.ayuda,
              inicial: p == null ? null : (c.clave == 'fecha_nacimiento' ? '${p[c.clave] ?? ''}'.split(' ').first : p[c.clave])),
  ];
  return abrirFormulario(
    context,
    titulo: p == null ? 'Nuevo paciente' : 'Editar paciente',
    campos: campos,
    textoBoton: p == null ? 'Registrar paciente' : 'Guardar cambios',
    guardar: (d) async {
      if (p == null) {
        await sesion.pedir('/pacientes', metodo: 'POST', cuerpo: d);
      } else {
        await sesion.pedir('/pacientes/${p['id']}', metodo: 'PUT', cuerpo: d);
      }
    },
  );
}

class Pacientes extends StatefulWidget {
  const Pacientes({super.key});
  @override
  State<Pacientes> createState() => _PacientesState();
}

class _PacientesState extends State<Pacientes> {
  String busqueda = '';
  int version = 0;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Pacientes')),
      floatingActionButton: sesion.puede('pacientesEditar')
          ? FloatingActionButton.extended(
              key: const Key('nuevoPaciente'),
              icon: const Icon(Icons.person_add_alt),
              label: const Text('Nuevo'),
              onPressed: () async {
                if (await formPaciente(context)) setState(() => version++);
              },
            )
          : null,
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: TextField(
            key: const Key('buscar'),
            onChanged: (v) => setState(() => busqueda = v),
            decoration: const InputDecoration(hintText: 'Buscar por nombre o expediente', prefixIcon: Icon(Icons.search)),
          ),
        ),
        Expanded(
          child: Cargador<List<Map<String, dynamic>>>(
            key: ValueKey(version),
            pedir: () => sesion.lista('/pacientes'),
            construir: (context, lista, _) {
              final q = _sinTildes(busqueda.trim());
              final ver = lista.where((p) => _sinTildes('${p['nombres']} ${p['apellidos']} ${p['expediente_no']}').contains(q)).toList();
              return [
                if (ver.isEmpty) const Vacio('No se encontraron pacientes', icono: Icons.person_search),
                for (final p in ver)
                  Card(
                    child: ListTile(
                      leading: Avatar('${p['nombres']} ${p['apellidos']}'),
                      title: Text('${p['nombres']} ${p['apellidos']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                      subtitle: Text('${p['expediente_no'] ?? ''}${p['edad'] != null ? ' · ${p['edad']} años' : ''}'),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => abrir(context, FichaPaciente((p['id'] as num).toInt())),
                    ),
                  ),
              ];
            },
          ),
        ),
      ]),
    );
  }
}

class FichaPaciente extends StatefulWidget {
  const FichaPaciente(this.id, {super.key});
  final int id;
  @override
  State<FichaPaciente> createState() => _FichaPacienteState();
}

class _FichaPacienteState extends State<FichaPaciente> {
  Map<String, dynamic>? p;
  String? error;
  int version = 0; // al cambiar, las pestañas vuelven a pedir sus datos

  @override
  void initState() {
    super.initState();
    cargar();
  }

  Future<void> cargar() async {
    try {
      final r = (await sesion.pedir('/pacientes/${widget.id}') as Map).cast<String, dynamic>();
      if (mounted) {
        setState(() {
          p = r;
          error = null;
        });
      }
    } on ErrorApi catch (e) {
      if (mounted) setState(() => error = e.mensaje);
    }
  }

  void recargar() {
    cargar();
    setState(() => version++);
  }

  String get nombre => '${p?['nombres'] ?? ''} ${p?['apellidos'] ?? ''}'.trim();
  bool get conPortal => p!['portal_activo'] == 1 || p!['portal_activo'] == true;

  Future<void> accesoPortal() async {
    if (conPortal) {
      if (!await confirmar(context, '¿Quitar el acceso de $nombre al portal?', si: 'Quitar acceso', peligro: true)) return;
      if (!mounted) return;
      if (await hacer(context, () => sesion.pedir('/pacientes/${widget.id}/portal', metodo: 'DELETE'), exito: 'Acceso quitado')) recargar();
      return;
    }
    final ok = await abrirFormulario(
      context,
      titulo: 'Acceso al portal',
      nota: 'El paciente entrará con este correo y una contraseña temporal que cambiará al entrar.',
      textoBoton: 'Dar acceso',
      campos: [
        CampoForm('email', 'Correo del paciente', tipo: Tipo.correo, requerido: true, inicial: p!['email']),
        const CampoForm('password', 'Contraseña temporal', tipo: Tipo.clave, requerido: true, ayuda: 'Mínimo 8 caracteres, con letras y números'),
      ],
      guardar: (d) => sesion.pedir('/pacientes/${widget.id}/portal', metodo: 'POST', cuerpo: d),
    );
    if (ok) recargar();
  }

  @override
  Widget build(BuildContext context) {
    if (p == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Expediente')),
        body: error != null ? Vacio(error!, icono: Icons.cloud_off_outlined) : const Center(child: CircularProgressIndicator()),
      );
    }
    final tabs = <(String, Widget)>[
      ('Resumen', _Resumen(p!, recargar)),
      if (sesion.puede('veClinico')) ('Consultas', _TabConsultas(widget.id, nombre, key: ValueKey('c$version'))),
      if (sesion.puede('veClinico')) ('Recetas', _TabRecetas(widget.id, key: ValueKey('r$version'))),
      if (sesion.puede('labVer')) ('Laboratorio', _TabLab(widget.id, nombre, key: ValueKey('l$version'))),
      if (sesion.puede('veClinico')) ('Signos', _TabSignos(widget.id, nombre, key: ValueKey('s$version'))),
      ('Citas', _TabCitas(widget.id, key: ValueKey('t$version'))),
      if (sesion.puede('segVer')) ('Seguimientos', _TabSeguimientos(widget.id, nombre, key: ValueKey('g$version'))),
      if (sesion.puede('docs')) ('Documentos', _TabDocumentos(widget.id, key: ValueKey('d$version'))),
      if (sesion.puede('veClinico')) ('Constancias', _TabConstancias(widget.id, nombre, key: ValueKey('k$version'))),
      if (sesion.puede('cobros')) ('Cobros', _TabCobros(widget.id, nombre, key: ValueKey('p$version'))),
    ];
    return DefaultTabController(
      length: tabs.length,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Expediente'),
          actions: [
            if (sesion.puede('pacientesEditar'))
              IconButton(
                key: const Key('editarPaciente'),
                tooltip: 'Editar datos',
                icon: const Icon(Icons.edit_outlined),
                onPressed: () async {
                  if (await formPaciente(context, p)) recargar();
                },
              ),
            if (sesion.puede('portal'))
              IconButton(
                key: const Key('portalPaciente'),
                tooltip: 'Acceso al portal',
                icon: Icon(conPortal ? Icons.lock_open : Icons.lock_outline),
                onPressed: accesoPortal,
              ),
          ],
          bottom: TabBar(isScrollable: true, tabAlignment: TabAlignment.start, tabs: [for (final t in tabs) Tab(text: t.$1)]),
        ),
        body: TabBarView(children: [for (final t in tabs) t.$2]),
      ),
    );
  }
}

class _Resumen extends StatelessWidget {
  const _Resumen(this.p, this.alCambiar);
  final Map<String, dynamic> p;
  final VoidCallback alCambiar;
  @override
  Widget build(BuildContext context) {
    final id = (p['id'] as num).toInt();
    final nombre = '${p['nombres']} ${p['apellidos']}';
    final pac = {'id': id, 'nombre': nombre};
    final sexo = {'F': 'Femenino', 'M': 'Masculino', 'O': 'Otro'}[p['sexo']] ?? 'Sexo no indicado';
    final telefono = '${p['telefono'] ?? ''}';
    final alergias = '${p['alergias'] ?? ''}';
    Widget accion(String llave, IconData i, String t, Future<void> Function() f) => OutlinedButton.icon(key: Key(llave), icon: Icon(i, size: 18), label: Text(t), onPressed: f);
    return ListView(padding: const EdgeInsets.only(bottom: 40), children: [
      const SizedBox(height: 12),
      Center(child: Avatar(nombre, radio: 38)),
      const SizedBox(height: 8),
      Text(nombre, textAlign: TextAlign.center, style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
      Text('${p['expediente_no'] ?? ''} · $sexo${p['edad'] != null ? ' · ${p['edad']} años' : ''}', textAlign: TextAlign.center),
      const SizedBox(height: 10),
      if (alergias.isNotEmpty)
        Card(
          color: rojo.withValues(alpha: .12),
          child: ListTile(leading: const Icon(Icons.warning_amber, color: rojo), title: Text('Alergias: $alergias', style: const TextStyle(color: rojo, fontWeight: FontWeight.w700))),
        ),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
        child: Wrap(spacing: 8, runSpacing: 8, children: [
          if (sesion.puede('clinico')) accion('nuevaNota', Icons.note_add_outlined, 'Nueva consulta', () => abrir(context, NuevaConsulta(id, nombre)).then((_) => alCambiar())),
          if (sesion.puede('clinico')) accion('nuevaReceta', Icons.medication_outlined, 'Receta', () => abrir(context, FormReceta(paciente: pac)).then((_) => alCambiar())),
          if (sesion.puede('signos'))
            accion('signos', Icons.monitor_heart_outlined, 'Signos', () async {
              if (await formSignos(context, id, nombre)) alCambiar();
            }),
          if (sesion.puede('labOrdenar')) accion('pedirLab', Icons.science_outlined, 'Laboratorio', () => abrir(context, FormOrdenLab(paciente: pac)).then((_) => alCambiar())),
          if (sesion.puede('citas')) accion('citaPaciente', Icons.event_outlined, 'Cita', () => abrir(context, NuevaCita(dia: DateTime.now(), paciente: pac)).then((_) => alCambiar())),
          if (sesion.puede('cobros')) accion('cobrar', Icons.payments_outlined, 'Cobrar', () => abrir(context, FormCobro(paciente: pac)).then((_) => alCambiar())),
          if (sesion.puede('segCrear'))
            accion('nuevoSeg', Icons.update, 'Seguimiento', () async {
              if (await formSeguimiento(context, paciente: pac)) alCambiar();
            }),
          if (sesion.puede('mensajes')) accion('mensaje', Icons.chat_bubble_outline, 'Mensaje', () => abrir(context, Chat(id, nombre))),
        ]),
      ),
      Card(
        child: Column(children: [
          ListTile(
            leading: const Icon(Icons.phone_outlined),
            title: Text(telefono.isEmpty ? 'Sin teléfono' : telefono),
            trailing: telefono.isEmpty ? null : const Icon(Icons.copy, size: 18),
            onTap: telefono.isEmpty
                ? null
                : () {
                    Clipboard.setData(ClipboardData(text: telefono));
                    avisar(context, 'Teléfono copiado');
                  },
          ),
          ListTile(
            leading: const Icon(Icons.mail_outline),
            title: Text('${p['email'] ?? 'Sin correo'}'),
            subtitle: (p['portal_activo'] == 1 || p['portal_activo'] == true) ? const Text('Con acceso al portal') : null,
          ),
          ListTile(leading: const Icon(Icons.bloodtype_outlined), title: Text('Tipo de sangre: ${p['tipo_sangre'] ?? '—'}')),
          ListTile(leading: const Icon(Icons.cake_outlined), title: Text('Nacimiento: ${fechaCorta(p['fecha_nacimiento'])}')),
          if ('${p['direccion'] ?? ''}'.isNotEmpty) ListTile(leading: const Icon(Icons.home_outlined), title: Text('${p['direccion']}')),
          if ('${p['contacto_emerg_nombre'] ?? ''}'.isNotEmpty)
            ListTile(leading: const Icon(Icons.emergency_outlined), title: Text('${p['contacto_emerg_nombre']}'), subtitle: Text('${p['contacto_emerg_telefono'] ?? ''}')),
          if ('${p['antecedentes'] ?? ''}'.isNotEmpty) ListTile(leading: const Icon(Icons.history_edu_outlined), title: const Text('Antecedentes'), subtitle: Text('${p['antecedentes']}')),
        ]),
      ),
    ]);
  }
}

/// Lista una colección del paciente con acciones arriba.
Widget _lista(Future<List<Map<String, dynamic>>> Function() pedir, Widget Function(Map<String, dynamic>, VoidCallback) fila,
    {List<Widget> Function(VoidCallback)? acciones, String vacio = 'Sin registros', IconData icono = Icons.inbox_outlined}) {
  return Cargador<List<Map<String, dynamic>>>(
    pedir: pedir,
    construir: (context, l, recargar) => [
      if (acciones != null) Padding(padding: const EdgeInsets.fromLTRB(16, 10, 16, 2), child: Wrap(spacing: 8, runSpacing: 8, children: acciones(recargar))),
      if (l.isEmpty) Vacio(vacio, icono: icono),
      for (final x in l) fila(x, recargar),
    ],
  );
}

class _TabConsultas extends StatelessWidget {
  const _TabConsultas(this.id, this.nombre, {super.key});
  final int id;
  final String nombre;
  @override
  Widget build(BuildContext context) => _lista(
        () => sesion.lista('/consultas?paciente_id=$id'),
        (k, recargar) => Card(
          child: ListTile(
            title: Text('${k['diagnostico'] ?? k['motivo'] ?? 'Consulta'}', style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: Text('${fechaCorta(k['fecha'])} · ${k['medico']}${k['recetas'] != null && k['recetas'] != 0 ? ' · ${k['recetas']} receta(s)' : ''}'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => abrir(context, DetalleConsulta((k['id'] as num).toInt())).then((_) => recargar()),
          ),
        ),
        acciones: (r) => [
          if (sesion.puede('clinico')) FilledButton.icon(icon: const Icon(Icons.add), label: const Text('Nueva consulta'), onPressed: () => abrir(context, NuevaConsulta(id, nombre)).then((_) => r())),
        ],
        vacio: 'Sin consultas registradas',
        icono: Icons.medical_information_outlined,
      );
}

class _TabRecetas extends StatelessWidget {
  const _TabRecetas(this.id, {super.key});
  final int id;
  @override
  Widget build(BuildContext context) => _lista(
        () => sesion.lista('/recetas?paciente_id=$id'),
        (r, recargar) => Card(
          child: ListTile(
            title: Text('Receta #${r['id']}', style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: Text('${fechaCorta(r['fecha'])} · ${r['medico']}\n${r['medicamentos'] ?? ''}'),
            isThreeLine: true,
            trailing: const Icon(Icons.chevron_right),
            onTap: () => abrir(context, DetalleReceta((r['id'] as num).toInt())).then((_) => recargar()),
          ),
        ),
        vacio: 'Sin recetas',
        icono: Icons.medication_outlined,
      );
}

class _TabLab extends StatelessWidget {
  const _TabLab(this.id, this.nombre, {super.key});
  final int id;
  final String nombre;
  @override
  Widget build(BuildContext context) => _lista(
        () => sesion.lista('/laboratorio?paciente_id=$id'),
        (o, recargar) => FilaOrden(o, alVolver: recargar),
        acciones: (r) => [
          if (sesion.puede('labOrdenar'))
            FilledButton.icon(icon: const Icon(Icons.add), label: const Text('Pedir estudios'), onPressed: () => abrir(context, FormOrdenLab(paciente: {'id': id, 'nombre': nombre})).then((_) => r())),
        ],
        vacio: 'Sin estudios de laboratorio',
        icono: Icons.science_outlined,
      );
}

Future<bool> formSignos(BuildContext context, int id, String nombre, {int? citaId}) => abrirFormulario(
      context,
      titulo: 'Signos vitales · $nombre',
      textoBoton: 'Registrar',
      campos: const [
        CampoForm('presion_sistolica', 'Presión sistólica (mmHg)', tipo: Tipo.numero),
        CampoForm('presion_diastolica', 'Presión diastólica (mmHg)', tipo: Tipo.numero),
        CampoForm('frecuencia_cardiaca', 'Frecuencia cardíaca (lpm)', tipo: Tipo.numero),
        CampoForm('frecuencia_resp', 'Frecuencia respiratoria (rpm)', tipo: Tipo.numero),
        CampoForm('temperatura_c', 'Temperatura (°C)', tipo: Tipo.numero),
        CampoForm('saturacion_o2', 'Saturación O₂ (%)', tipo: Tipo.numero),
        CampoForm('peso_kg', 'Peso (kg)', tipo: Tipo.numero),
        CampoForm('talla_cm', 'Talla (cm)', tipo: Tipo.numero),
        CampoForm('motivo_consulta', 'Motivo de consulta'),
        CampoForm('observaciones', 'Observaciones', tipo: Tipo.multilinea),
      ],
      guardar: (d) => sesion.pedir('/pacientes/$id/signos', metodo: 'POST', cuerpo: {...d, 'cita_id': citaId}),
    );

class _TabSignos extends StatelessWidget {
  const _TabSignos(this.id, this.nombre, {super.key});
  final int id;
  final String nombre;
  @override
  Widget build(BuildContext context) => Cargador<List<Map<String, dynamic>>>(
        pedir: () async => ((await sesion.pedir('/pacientes/$id/historial'))['signos'] as List).cast<Map<String, dynamic>>(),
        construir: (context, l, recargar) => [
          if (sesion.puede('signos'))
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 2),
              child: Align(
                alignment: Alignment.centerLeft,
                child: FilledButton.icon(
                  icon: const Icon(Icons.add),
                  label: const Text('Registrar signos'),
                  onPressed: () async {
                    if (await formSignos(context, id, nombre)) recargar();
                  },
                ),
              ),
            ),
          if (l.isEmpty) const Vacio('Sin signos vitales', icono: Icons.monitor_heart_outlined),
          for (final s in l)
            Card(
              child: ListTile(
                title: Text(fechaCorta(s['creado_en']), style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text([
                  if (s['presion_sistolica'] != null) 'PA ${s['presion_sistolica']}/${s['presion_diastolica'] ?? '—'}',
                  if (s['frecuencia_cardiaca'] != null) 'FC ${s['frecuencia_cardiaca']}',
                  if (s['temperatura_c'] != null) '${s['temperatura_c']} °C',
                  if (s['saturacion_o2'] != null) 'SpO₂ ${s['saturacion_o2']}%',
                  if (s['peso_kg'] != null) '${s['peso_kg']} kg',
                  if (s['talla_cm'] != null) '${s['talla_cm']} cm',
                ].join(' · ')),
              ),
            ),
        ],
      );
}

class _TabCitas extends StatelessWidget {
  const _TabCitas(this.id, {super.key});
  final int id;
  @override
  Widget build(BuildContext context) => _lista(
        () => sesion.lista('/citas?paciente_id=$id'),
        (c, recargar) => Card(
          child: ListTile(
            title: Text('${fechaCorta(c['fecha'])} · ${horaCorta(c['hora_inicio'])}', style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: Text('${c['tipo']} · ${c['medico']}'),
            trailing: Etiqueta(textoEstado('${c['estado']}'), colorEstado('${c['estado']}')),
            onTap: () => abrir(context, DetalleCita(c)).then((_) => recargar()),
          ),
        ),
        vacio: 'Sin citas',
        icono: Icons.event_busy,
      );
}

class _TabSeguimientos extends StatelessWidget {
  const _TabSeguimientos(this.id, this.nombre, {super.key});
  final int id;
  final String nombre;
  @override
  Widget build(BuildContext context) => _lista(
        () => sesion.lista('/seguimientos?paciente_id=$id'),
        (s, recargar) => FilaSeguimiento(s, alCambiar: recargar, conPaciente: false),
        acciones: (r) => [
          if (sesion.puede('segCrear'))
            FilledButton.icon(
              icon: const Icon(Icons.add),
              label: const Text('Nuevo seguimiento'),
              onPressed: () async {
                if (await formSeguimiento(context, paciente: {'id': id, 'nombre': nombre})) r();
              },
            ),
        ],
        vacio: 'Sin seguimientos',
        icono: Icons.update,
      );
}

class _TabDocumentos extends StatelessWidget {
  const _TabDocumentos(this.id, {super.key});
  final int id;
  @override
  Widget build(BuildContext context) => _lista(
        () => sesion.lista('/documentos?paciente_id=$id'),
        (d, recargar) => Card(
          child: ListTile(
            leading: Icon(d['mime'] == 'application/pdf' ? Icons.picture_as_pdf_outlined : Icons.image_outlined),
            title: Text('${d['titulo']}', style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: Text('${d['tipo']} · ${fechaCorta(d['creado_en'])}${d['autor'] != null ? ' · ${d['autor']}' : ''}'),
            trailing: sesion.puede('docsCompartir')
                ? Tooltip(
                    message: 'Visible para el paciente',
                    child: Switch(
                      value: d['visible_paciente'] == 1 || d['visible_paciente'] == true,
                      onChanged: (v) async {
                        if (await hacer(context, () => sesion.pedir('/documentos/${d['id']}/visible', metodo: 'PATCH', cuerpo: {'visible': v}))) recargar();
                      },
                    ),
                  )
                : null,
          ),
        ),
        acciones: (r) => [const Padding(padding: EdgeInsets.only(top: 4), child: Text('Para subir archivos usa el sistema web.', style: TextStyle(fontSize: 12)))],
        vacio: 'Sin documentos',
        icono: Icons.folder_open_outlined,
      );
}

class _TabConstancias extends StatelessWidget {
  const _TabConstancias(this.id, this.nombre, {super.key});
  final int id;
  final String nombre;

  Future<List<CampoForm>> _firma() async {
    if (sesion.rol == 'medico') return [];
    final cat = await sesion.pedir('/catalogos');
    return [
      CampoForm('medico_id', 'Médico que firma', tipo: Tipo.seleccion, requerido: true, opciones: [for (final m in (cat['medicos'] as List)) ((m['id'] as num).toInt(), '${m['nombre']}')])
    ];
  }

  @override
  Widget build(BuildContext context) => Cargador<Map<String, dynamic>>(
        pedir: () async => (await sesion.pedir('/certificados?paciente_id=$id') as Map).cast<String, dynamic>(),
        construir: (context, d, recargar) {
          final cons = (d['constancias'] as List).cast<Map<String, dynamic>>();
          final refs = (d['referencias'] as List).cast<Map<String, dynamic>>();
          return [
            if (sesion.puede('certEmitir'))
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 2),
                child: Wrap(spacing: 8, runSpacing: 8, children: [
                  FilledButton.icon(
                    icon: const Icon(Icons.add),
                    label: const Text('Constancia o incapacidad'),
                    onPressed: () async {
                      final firma = await _firma();
                      if (!context.mounted) return;
                      final ok = await abrirFormulario(context, titulo: 'Constancia · $nombre', textoBoton: 'Emitir', campos: [
                        const CampoForm('tipo', 'Tipo', tipo: Tipo.seleccion, requerido: true, inicial: 'Constancia', opciones: [('Constancia', 'Constancia'), ('Incapacidad', 'Incapacidad')]),
                        CampoForm('desde', 'Desde', tipo: Tipo.fecha, requerido: true, inicial: isoDia(DateTime.now())),
                        CampoForm('hasta', 'Hasta', tipo: Tipo.fecha, requerido: true, inicial: isoDia(DateTime.now())),
                        const CampoForm('motivo', 'Motivo', tipo: Tipo.multilinea, requerido: true, ayuda: 'El paciente lo verá en su portal'),
                        ...firma,
                      ], guardar: (x) => sesion.pedir('/certificados/constancias', metodo: 'POST', cuerpo: {...x, 'paciente_id': id}));
                      if (ok) recargar();
                    },
                  ),
                  OutlinedButton.icon(
                    icon: const Icon(Icons.add),
                    label: const Text('Referencia'),
                    onPressed: () async {
                      final firma = await _firma();
                      if (!context.mounted) return;
                      final ok = await abrirFormulario(context, titulo: 'Referencia · $nombre', textoBoton: 'Emitir', campos: [
                        const CampoForm('especialidad_destino', 'Especialidad de destino', requerido: true),
                        const CampoForm('motivo', 'Motivo de la referencia', tipo: Tipo.multilinea, requerido: true),
                        ...firma,
                      ], guardar: (x) => sesion.pedir('/certificados/referencias', metodo: 'POST', cuerpo: {...x, 'paciente_id': id}));
                      if (ok) recargar();
                    },
                  ),
                ]),
              ),
            if (cons.isEmpty && refs.isEmpty) const Vacio('Sin constancias ni referencias', icono: Icons.description_outlined),
            for (final c in cons)
              Card(
                child: ListTile(
                  title: Text('${c['tipo']} · ${c['dias']} día(s)', style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text('${fechaCorta(c['desde'])} al ${fechaCorta(c['hasta'])}\n${c['motivo']}'),
                  isThreeLine: true,
                ),
              ),
            for (final r in refs)
              Card(
                child: ListTile(
                  title: Text('Referencia a ${r['especialidad_destino']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text('${fechaCorta(r['fecha'])} · ${r['estado']}\n${r['motivo']}'),
                  isThreeLine: true,
                  trailing: sesion.puede('certEmitir')
                      ? PopupMenuButton<String>(
                          tooltip: 'Cambiar estado',
                          onSelected: (e) async {
                            if (await hacer(context, () => sesion.pedir('/certificados/referencias/${r['id']}/estado', metodo: 'PATCH', cuerpo: {'estado': e}), exito: 'Estado actualizado')) recargar();
                          },
                          itemBuilder: (_) => [for (final e in ['Enviada', 'Aceptada', 'Atendida', 'Cerrada']) PopupMenuItem(value: e, child: Text(e))],
                        )
                      : null,
                ),
              ),
          ];
        },
      );
}

class _TabCobros extends StatelessWidget {
  const _TabCobros(this.id, this.nombre, {super.key});
  final int id;
  final String nombre;
  @override
  Widget build(BuildContext context) => _lista(
        () => sesion.lista('/pagos?paciente_id=$id'),
        (g, recargar) => FilaCobro(g, alVolver: recargar),
        acciones: (r) => [
          FilledButton.icon(icon: const Icon(Icons.add), label: const Text('Nuevo cobro'), onPressed: () => abrir(context, FormCobro(paciente: {'id': id, 'nombre': nombre})).then((_) => r())),
        ],
        vacio: 'Sin cobros',
        icono: Icons.payments_outlined,
      );
}
