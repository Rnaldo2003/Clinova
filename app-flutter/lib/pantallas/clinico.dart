// Consultas, recetas, laboratorio y seguimientos.
import 'package:flutter/material.dart';
import '../api.dart';
import '../comun.dart';
import '../formulario.dart';
import '../widgets.dart';
import 'documentos.dart';
import 'pacientes.dart';

/// Texto de un renglón "Etiqueta: valor" que se omite si no hay valor.
List<Widget> _bloques(Map<String, dynamic> k, List<(String, String)> campos) => [for (final c in campos) Dato(c.$1, k[c.$2])];

/* ============================== Consultas ============================== */

class ListaConsultas extends StatefulWidget {
  const ListaConsultas({super.key});
  @override
  State<ListaConsultas> createState() => _ListaConsultasState();
}

class _ListaConsultasState extends State<ListaConsultas> {
  String q = '';
  bool mias = sesion.rol == 'medico';

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Consultas')),
      floatingActionButton: sesion.puede('clinico')
          ? FloatingActionButton.extended(
              key: const Key('nuevaConsulta'),
              icon: const Icon(Icons.add),
              label: const Text('Nueva'),
              onPressed: () async {
                final p = await elegirPaciente(context);
                if (p != null && context.mounted) await abrir(context, NuevaConsulta(p['id'] as int, '${p['nombre']}'));
                if (mounted) setState(() {});
              },
            )
          : null,
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 4),
          child: TextField(onChanged: (v) => setState(() => q = v), decoration: const InputDecoration(hintText: 'Paciente, diagnóstico o CIE-10', prefixIcon: Icon(Icons.search))),
        ),
        if (sesion.rol == 'medico') SwitchListTile(dense: true, title: const Text('Solo mis consultas'), value: mias, onChanged: (v) => setState(() => mias = v)),
        Expanded(
          child: Cargador<List<Map<String, dynamic>>>(
            key: ValueKey('$q-$mias'),
            pedir: () => sesion.lista('/consultas?q=${Uri.encodeQueryComponent(q.trim())}${mias ? '&medico_id=${sesion.id}' : ''}'),
            construir: (context, l, recargar) => [
              if (l.isEmpty) const Vacio('No hay consultas', icono: Icons.medical_information_outlined),
              for (final k in l)
                Card(
                  child: ListTile(
                    leading: Avatar('${k['paciente']}'),
                    title: Text('${k['paciente']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text('${k['diagnostico'] ?? k['motivo'] ?? ''}\n${fechaCorta(k['fecha'])} · ${k['medico']}'),
                    isThreeLine: true,
                    onTap: () => abrir(context, DetalleConsulta((k['id'] as num).toInt())).then((_) => recargar()),
                  ),
                ),
            ],
          ),
        ),
      ]),
    );
  }
}

class DetalleConsulta extends StatelessWidget {
  const DetalleConsulta(this.id, {super.key});
  final int id;
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Consulta')),
      body: Cargador<Map<String, dynamic>>(
        pedir: () async => (await sesion.pedir('/consultas/$id') as Map).cast<String, dynamic>(),
        construir: (context, k, recargar) {
          final pid = (k['paciente_id'] as num).toInt();
          final recetas = (k['recetas'] as List).cast<Map<String, dynamic>>();
          final puedeEditar = sesion.puede('admin') || (sesion.rol == 'medico' && k['medico_id'] == sesion.id);
          return [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 14, 20, 0),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${k['diagnostico'] ?? k['motivo'] ?? 'Consulta'}${k['cie10'] != null ? ' · ${k['cie10']}' : ''}', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
                Text('${fechaCorta(k['fecha'])} · ${k['paciente']} · ${k['medico']}'),
              ]),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
              child: Wrap(spacing: 8, runSpacing: 8, children: [
                OutlinedButton.icon(icon: const Icon(Icons.folder_shared_outlined, size: 18), label: const Text('Expediente'), onPressed: () => abrir(context, FichaPaciente(pid))),
                if (puedeEditar)
                  OutlinedButton.icon(
                    key: const Key('editarConsulta'),
                    icon: const Icon(Icons.edit_outlined, size: 18),
                    label: const Text('Editar'),
                    onPressed: () async {
                      final ok = await abrirFormulario(context, titulo: 'Editar consulta', campos: [
                        for (final c in camposConsulta) CampoForm(c.clave, c.etiqueta, tipo: c.tipo, inicial: k[c.clave], requerido: c.clave == 'motivo' ? false : c.requerido),
                      ], guardar: (d) => sesion.pedir('/consultas/$id', metodo: 'PUT', cuerpo: d));
                      if (ok) recargar();
                    },
                  ),
                if (sesion.puede('clinico'))
                  OutlinedButton.icon(
                    icon: const Icon(Icons.medication_outlined, size: 18),
                    label: const Text('Agregar receta'),
                    onPressed: () => abrir(context, FormReceta(paciente: {'id': pid, 'nombre': '${k['paciente']}'}, consultaId: id)).then((_) => recargar()),
                  ),
                if (sesion.puede('labOrdenar'))
                  OutlinedButton.icon(
                    icon: const Icon(Icons.science_outlined, size: 18),
                    label: const Text('Pedir laboratorio'),
                    onPressed: () => abrir(context, FormOrdenLab(paciente: {'id': pid, 'nombre': '${k['paciente']}'}, consultaId: id)),
                  ),
              ]),
            ),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: _bloques(k, const [
                  ('Motivo de consulta', 'motivo'),
                  ('Historia de la enfermedad', 'historia'),
                  ('Exploración física', 'exploracion'),
                  ('Diagnóstico', 'diagnostico'),
                  ('Tratamiento', 'tratamiento'),
                  ('Indicaciones', 'indicaciones'),
                ])),
              ),
            ),
            const Titulo('Recetas de esta consulta'),
            if (recetas.isEmpty) const Vacio('Sin recetas', icono: Icons.medication_outlined),
            for (final r in recetas)
              Card(
                child: ListTile(
                  title: Text('Receta #${r['id']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text([for (final i in (r['items'] as List)) '${i['medicamento']} ${[i['dosis'], i['frecuencia'], i['duracion']].where((v) => v != null).join(' · ')}'].join('\n')),
                  isThreeLine: true,
                  onTap: () => abrir(context, DetalleReceta((r['id'] as num).toInt())).then((_) => recargar()),
                ),
              ),
          ];
        },
      ),
    );
  }
}

const camposConsulta = [
  CampoForm('motivo', 'Motivo de consulta', requerido: true),
  CampoForm('historia', 'Historia de la enfermedad actual', tipo: Tipo.multilinea),
  CampoForm('exploracion', 'Exploración física', tipo: Tipo.multilinea),
  CampoForm('diagnostico', 'Diagnóstico'),
  CampoForm('cie10', 'Código CIE-10'),
  CampoForm('tratamiento', 'Tratamiento', tipo: Tipo.multilinea),
  CampoForm('indicaciones', 'Indicaciones para el paciente', tipo: Tipo.multilinea),
];

/// Consulta completa: datos, receta, control y plantillas.
class NuevaConsulta extends StatefulWidget {
  const NuevaConsulta(this.pacienteId, this.nombre, {super.key, this.citaId, this.motivo});
  final int pacienteId;
  final String nombre;
  final int? citaId;
  final String? motivo;
  @override
  State<NuevaConsulta> createState() => _NuevaConsultaState();
}

class _NuevaConsultaState extends State<NuevaConsulta> {
  final c = {for (final k in ['motivo', 'historia', 'exploracion', 'diagnostico', 'cie10', 'tratamiento', 'indicaciones', 'notas_receta', 'seg_descripcion']) k: TextEditingController()};
  final meds = GlobalKey<EditorMedicamentosState>();
  Map<String, dynamic> paciente = {};
  List<Map<String, dynamic>> plantillas = [], recetas = [], signos = [];
  String? error;
  int? segDias;
  bool guardando = false;

  @override
  void initState() {
    super.initState();
    if (widget.motivo != null) c['motivo']!.text = widget.motivo!;
    cargar();
  }

  Future<void> cargar() async {
    try {
      final p = (await sesion.pedir('/pacientes/${widget.pacienteId}') as Map).cast<String, dynamic>();
      final h = await sesion.pedir('/pacientes/${widget.pacienteId}/historial');
      final pl = await sesion.lista('/plantillas').catchError((_) => <Map<String, dynamic>>[]);
      if (widget.citaId != null) {
        // al atender desde una cita, la cita pasa a "En consulta"
        await sesion.pedir('/citas/${widget.citaId}/estado', metodo: 'PATCH', cuerpo: {'estado': 'En consulta'}).catchError((_) => null);
      }
      if (mounted) {
        setState(() {
          paciente = p;
          recetas = (h['recetas'] as List).cast<Map<String, dynamic>>();
          signos = (h['signos'] as List).cast<Map<String, dynamic>>();
          plantillas = pl;
        });
      }
    } on ErrorApi catch (e) {
      if (mounted) setState(() => error = e.mensaje);
    }
  }

  Map<String, dynamic> actual() => {
        for (final k in ['motivo', 'historia', 'exploracion', 'diagnostico', 'cie10', 'tratamiento', 'indicaciones']) k: c[k]!.text.trim().isEmpty ? null : c[k]!.text.trim(),
        'items': meds.currentState?.leer() ?? [],
        'seg_dias': segDias,
      };

  Future<void> aplicar(Map<String, dynamic> t) async {
    final escritos = ['motivo', 'historia', 'exploracion', 'diagnostico', 'cie10', 'tratamiento', 'indicaciones'].any((k) => c[k]!.text.trim().isNotEmpty && t[k] != null && c[k]!.text.trim() != t[k]);
    final items = (t['items'] as List).cast<Map<String, dynamic>>();
    final pisa = escritos || (items.isNotEmpty && (meds.currentState?.leer().isNotEmpty ?? false));
    if (pisa && !await confirmar(context, 'La plantilla reemplaza parte de lo que ya escribiste. ¿Continuar?', si: 'Usar plantilla')) return;
    setState(() {
      for (final k in ['motivo', 'historia', 'exploracion', 'diagnostico', 'cie10', 'tratamiento', 'indicaciones']) {
        if (t[k] != null) c[k]!.text = '${t[k]}';
      }
      if (t['seg_dias'] != null) segDias = (t['seg_dias'] as num).toInt();
    });
    if (items.isNotEmpty) {
      meds.currentState?.poner(items);
      if ('${paciente['alergias'] ?? ''}'.isNotEmpty && mounted) avisar(context, 'Revisa las alergias del paciente antes de guardar', error: true);
    }
  }

  Future<void> guardarComoPlantilla() async {
    final a = actual();
    if (![...['motivo', 'historia', 'exploracion', 'diagnostico', 'cie10', 'tratamiento', 'indicaciones'].map((k) => a[k]), (a['items'] as List).isNotEmpty].any((v) => v == true || (v != null && v != false))) {
      return avisar(context, 'Escribe primero lo que quieres guardar', error: true);
    }
    await abrirFormulario(context, titulo: 'Guardar como plantilla', textoBoton: 'Guardar', nota: 'Revisa que lo escrito no tenga datos de este paciente.', campos: const [
      CampoForm('nombre', 'Nombre', requerido: true),
      CampoForm('compartida', 'Quién la puede usar', tipo: Tipo.seleccion, requerido: true, inicial: 0, opciones: [(0, 'Solo yo'), (1, 'Todo el personal')]),
    ], guardar: (d) async {
      await sesion.pedir('/plantillas', metodo: 'POST', cuerpo: {...a, ...d});
      final pl = await sesion.lista('/plantillas');
      if (mounted) setState(() => plantillas = pl);
    });
  }

  Future<void> guardar() async {
    final a = actual();
    if (a['motivo'] == null && a['diagnostico'] == null) return setState(() => error = 'Escribe al menos el motivo o el diagnóstico');
    setState(() {
      guardando = true;
      error = null;
    });
    final items = (a['items'] as List).cast<Map<String, dynamic>>();
    try {
      await sesion.pedir('/consultas', metodo: 'POST', cuerpo: {
        'paciente_id': widget.pacienteId,
        'cita_id': widget.citaId,
        for (final k in ['motivo', 'historia', 'exploracion', 'diagnostico', 'cie10', 'tratamiento', 'indicaciones']) k: a[k],
        'receta': items.isEmpty ? null : {'notas': c['notas_receta']!.text.trim().isEmpty ? null : c['notas_receta']!.text.trim(), 'items': items},
        'seguimiento': segDias == null ? null : {'fecha_programada': isoDia(DateTime.now().add(Duration(days: segDias!))), 'descripcion': c['seg_descripcion']!.text.trim()},
      });
      if (!mounted) return;
      avisar(context, items.isEmpty ? 'Consulta guardada' : 'Consulta y receta guardadas');
      Navigator.pop(context, true);
    } on ErrorApi catch (e) {
      if (mounted) {
        setState(() {
          guardando = false;
          error = e.mensaje;
        });
      }
    }
  }

  Widget campo(String clave, String etiqueta, {bool largo = false, Key? llave}) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: TextField(key: llave, controller: c[clave], minLines: largo ? 3 : 1, maxLines: largo ? 8 : 1, decoration: InputDecoration(labelText: etiqueta)),
      );

  @override
  Widget build(BuildContext context) {
    final sv = signos.firstOrNull;
    final alergias = '${paciente['alergias'] ?? ''}';
    return Scaffold(
      appBar: AppBar(title: const Text('Nueva consulta')),
      body: error != null && paciente.isEmpty
          ? Vacio(error!, icono: Icons.cloud_off_outlined)
          : ListView(padding: const EdgeInsets.fromLTRB(16, 0, 16, 60), children: [
              Text(widget.nombre, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
              if (alergias.isNotEmpty)
                Card(margin: const EdgeInsets.symmetric(vertical: 6), color: rojo.withValues(alpha: .12), child: ListTile(dense: true, leading: const Icon(Icons.warning_amber, color: rojo), title: Text('Alergias: $alergias', style: const TextStyle(color: rojo, fontWeight: FontWeight.w700)))),
              if (sv != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Text('Últimos signos (${fechaCorta(sv['creado_en'])}): '
                      '${[if (sv['presion_sistolica'] != null) 'PA ${sv['presion_sistolica']}/${sv['presion_diastolica'] ?? '—'}', if (sv['frecuencia_cardiaca'] != null) 'FC ${sv['frecuencia_cardiaca']}', if (sv['temperatura_c'] != null) '${sv['temperatura_c']} °C'].join(' · ')}',
                      style: const TextStyle(fontSize: 13)),
                ),
              Row(children: [
                Expanded(
                  child: DropdownButtonFormField<int>(
                    key: const Key('plantilla'),
                    value: null,
                    isExpanded: true,
                    hint: Text(plantillas.isEmpty ? 'Aún no hay plantillas' : 'Usar una plantilla…'),
                    decoration: const InputDecoration(),
                    items: [for (final t in plantillas) DropdownMenuItem(value: (t['id'] as num).toInt(), child: Text('${t['nombre']}${t['compartida'] == 1 ? '' : ' (solo mía)'}', overflow: TextOverflow.ellipsis))],
                    onChanged: (v) => aplicar(plantillas.firstWhere((t) => t['id'] == v)),
                  ),
                ),
                if (sesion.puede('plantillas')) IconButton(key: const Key('guardarPlantilla'), tooltip: 'Guardar como plantilla', icon: const Icon(Icons.bookmark_add_outlined), onPressed: guardarComoPlantilla),
              ]),
              const SizedBox(height: 12),
              campo('motivo', 'Motivo de consulta *', llave: const Key('notaMotivo')),
              campo('historia', 'Historia de la enfermedad actual', largo: true),
              campo('exploracion', 'Exploración física', largo: true),
              campo('diagnostico', 'Diagnóstico', llave: const Key('notaDiagnostico')),
              campo('cie10', 'Código CIE-10'),
              campo('tratamiento', 'Tratamiento', largo: true),
              campo('indicaciones', 'Indicaciones para el paciente', largo: true),
              const Titulo('Receta (opcional)'),
              if (recetas.isNotEmpty)
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    key: const Key('repetirUltima'),
                    icon: const Icon(Icons.replay),
                    label: Text('Repetir la última receta (${fechaCorta(recetas.first['fecha'])})'),
                    onPressed: () async {
                      final r = (await sesion.pedir('/recetas/${recetas.first['id']}') as Map).cast<String, dynamic>();
                      meds.currentState?.poner((r['items'] as List).cast<Map<String, dynamic>>());
                      c['notas_receta']!.text = '${r['notas'] ?? ''}';
                      if (alergias.isNotEmpty && context.mounted) avisar(context, 'Revisa las alergias del paciente antes de guardar', error: true);
                    },
                  ),
                ),
              EditorMedicamentos(key: meds),
              const SizedBox(height: 8),
              campo('notas_receta', 'Notas de la receta'),
              const Titulo('Seguimiento (opcional)'),
              DropdownButtonFormField<int?>(
                key: const Key('segDias'),
                value: segDias,
                decoration: const InputDecoration(labelText: 'Volver a control'),
                items: const [
                  DropdownMenuItem(value: null, child: Text('No necesita')),
                  DropdownMenuItem(value: 7, child: Text('En 1 semana')),
                  DropdownMenuItem(value: 15, child: Text('En 15 días')),
                  DropdownMenuItem(value: 30, child: Text('En 1 mes')),
                  DropdownMenuItem(value: 60, child: Text('En 2 meses')),
                  DropdownMenuItem(value: 90, child: Text('En 3 meses')),
                  DropdownMenuItem(value: 180, child: Text('En 6 meses')),
                ],
                onChanged: (v) => setState(() => segDias = v),
              ),
              const SizedBox(height: 12),
              campo('seg_descripcion', 'Qué revisar (el paciente lo verá en su portal)'),
            ]),
      bottomNavigationBar: barraGuardar(
        error: error,
        llaveError: const Key('error-consulta'),
        boton: FilledButton(key: const Key('guardarNota'), onPressed: guardando ? null : guardar, child: Text(guardando ? 'Guardando…' : 'Guardar consulta')),
      ),
    );
  }
}

/* ============================== Recetas ============================== */

class ListaRecetas extends StatefulWidget {
  const ListaRecetas({super.key});
  @override
  State<ListaRecetas> createState() => _ListaRecetasState();
}

class _ListaRecetasState extends State<ListaRecetas> {
  String q = '';
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Recetas')),
      floatingActionButton: sesion.puede('clinico')
          ? FloatingActionButton.extended(
              key: const Key('nuevaRecetaLista'),
              icon: const Icon(Icons.add),
              label: const Text('Nueva'),
              onPressed: () async {
                await abrir(context, const FormReceta());
                if (mounted) setState(() {});
              },
            )
          : null,
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 4),
          child: TextField(onChanged: (v) => setState(() => q = v), decoration: const InputDecoration(hintText: 'Paciente o medicamento', prefixIcon: Icon(Icons.search))),
        ),
        Expanded(
          child: Cargador<List<Map<String, dynamic>>>(
            key: ValueKey(q),
            pedir: () => sesion.lista('/recetas?q=${Uri.encodeQueryComponent(q.trim())}'),
            construir: (context, l, recargar) => [
              if (l.isEmpty) const Vacio('No hay recetas', icono: Icons.medication_outlined),
              for (final r in l)
                Card(
                  child: ListTile(
                    leading: Avatar('${r['paciente']}'),
                    title: Text('${r['paciente']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text('#${r['id']} · ${fechaCorta(r['fecha'])}\n${r['medicamentos'] ?? ''}'),
                    isThreeLine: true,
                    onTap: () => abrir(context, DetalleReceta((r['id'] as num).toInt())).then((_) => recargar()),
                  ),
                ),
            ],
          ),
        ),
      ]),
    );
  }
}

class DetalleReceta extends StatelessWidget {
  const DetalleReceta(this.id, {super.key});
  final int id;
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('Receta #$id')),
      body: Cargador<Map<String, dynamic>>(
        pedir: () async => (await sesion.pedir('/recetas/$id') as Map).cast<String, dynamic>(),
        construir: (context, r, recargar) {
          final items = (r['items'] as List).cast<Map<String, dynamic>>();
          final pid = (r['paciente_id'] as num).toInt();
          final puedeAnular = sesion.puede('admin') || (sesion.rol == 'medico' && r['medico_id'] == sesion.id);
          return [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 14, 20, 4),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${r['paciente']}', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
                Text('${fechaCorta(r['fecha'])} · Dr. ${r['medico']}${r['colegiatura'] != null ? ' · Col. ${r['colegiatura']}' : ''}'),
              ]),
            ),
            if ('${r['alergias'] ?? ''}'.isNotEmpty)
              Card(color: rojo.withValues(alpha: .12), child: ListTile(dense: true, leading: const Icon(Icons.warning_amber, color: rojo), title: Text('Alergias: ${r['alergias']}', style: const TextStyle(color: rojo)))),
            for (final i in items)
              Card(
                child: ListTile(
                  title: Text('${i['medicamento']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text([i['dosis'], i['frecuencia'], i['duracion'] != null ? 'durante ${i['duracion']}' : null, i['indicaciones']].where((v) => v != null).join(' · ')),
                ),
              ),
            if ('${r['notas'] ?? ''}'.isNotEmpty) Card(child: ListTile(title: const Text('Notas'), subtitle: Text('${r['notas']}'))),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Wrap(spacing: 8, runSpacing: 8, children: [
                OutlinedButton.icon(icon: const Icon(Icons.folder_shared_outlined), label: const Text('Expediente'), onPressed: () => abrir(context, FichaPaciente(pid))),
                if (sesion.puede('clinico'))
                  FilledButton.icon(
                    key: const Key('repetirReceta'),
                    icon: const Icon(Icons.replay),
                    label: const Text('Repetir'),
                    onPressed: () => abrir(context, FormReceta(paciente: {'id': pid, 'nombre': '${r['paciente']}'}, items: items, notas: '${r['notas'] ?? ''}')).then((_) => recargar()),
                  ),
                if (puedeAnular)
                  OutlinedButton.icon(
                    icon: const Icon(Icons.delete_outline, color: rojo),
                    label: const Text('Anular', style: TextStyle(color: rojo)),
                    onPressed: () async {
                      if (!await confirmar(context, '¿Anular la receta #$id? No se puede deshacer.', si: 'Anular', peligro: true)) return;
                      if (context.mounted && await hacer(context, () => sesion.pedir('/recetas/$id', metodo: 'DELETE'), exito: 'Receta anulada') && context.mounted) Navigator.pop(context);
                    },
                  ),
              ]),
            ),
          ];
        },
      ),
    );
  }
}

class FormReceta extends StatefulWidget {
  const FormReceta({super.key, this.paciente, this.consultaId, this.items = const [], this.notas});
  final Map<String, dynamic>? paciente;
  final int? consultaId;
  final List<Map<String, dynamic>> items;
  final String? notas;
  @override
  State<FormReceta> createState() => _FormRecetaState();
}

class _FormRecetaState extends State<FormReceta> {
  Map<String, dynamic>? paciente;
  final meds = GlobalKey<EditorMedicamentosState>();
  late final notas = TextEditingController(text: widget.notas ?? '');
  String? alergias; // null mientras no se sepan
  bool falloAlergias = false;
  String? error;
  bool guardando = false;

  @override
  void initState() {
    super.initState();
    paciente = widget.paciente;
    cargarAlergias();
  }

  Future<void> cargarAlergias() async {
    final id = paciente?['id'];
    if (id == null) return;
    // Si mientras tanto se eligió otro paciente, la respuesta ya no vale
    bool vigente() => mounted && paciente?['id'] == id;
    try {
      final p = await sesion.pedir('/pacientes/$id');
      if (vigente()) setState(() => alergias = '${p['alergias'] ?? ''}');
    } on ErrorApi {
      if (vigente()) setState(() => falloAlergias = true);
    }
  }

  Widget avisoAlergias() {
    if (!falloAlergias && (alergias == null || alergias!.isEmpty)) {
      return Padding(
        padding: const EdgeInsets.only(top: 8),
        child: Text(alergias == null ? 'Cargando alergias…' : 'Alergias: sin registrar. Pregúntale al paciente.', key: const Key('alergiasReceta')),
      );
    }
    return Card(
      key: const Key('alergiasReceta'),
      margin: const EdgeInsets.only(top: 8),
      color: rojo.withValues(alpha: .12),
      child: ListTile(
        dense: true,
        leading: const Icon(Icons.warning_amber, color: rojo),
        title: Text(falloAlergias ? 'No se pudieron cargar las alergias. Revísalas en el expediente antes de recetar.' : 'Alergias: $alergias', style: const TextStyle(color: rojo)),
      ),
    );
  }

  Future<void> guardar() async {
    final items = meds.currentState?.leer() ?? [];
    if (paciente == null) return setState(() => error = 'Elige un paciente');
    if (items.isEmpty) return setState(() => error = 'Agrega al menos un medicamento');
    setState(() {
      guardando = true;
      error = null;
    });
    try {
      await sesion.pedir('/recetas', metodo: 'POST', cuerpo: {
        'paciente_id': paciente!['id'],
        'consulta_id': widget.consultaId,
        'notas': notas.text.trim().isEmpty ? null : notas.text.trim(),
        'items': items,
      });
      if (!mounted) return;
      avisar(context, 'Receta creada');
      Navigator.pop(context, true);
    } on ErrorApi catch (e) {
      if (mounted) {
        setState(() {
          guardando = false;
          error = e.mensaje;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.items.isEmpty ? 'Nueva receta' : 'Repetir receta')),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 60), children: [
        CampoPaciente(
          paciente: paciente,
          alElegir: (p) {
            setState(() {
              paciente = p;
              alergias = null; // las del paciente anterior no deben quedar a la vista
              falloAlergias = false;
            });
            cargarAlergias();
          },
        ),
        if (paciente != null) avisoAlergias(),
        const Titulo('Medicamentos'),
        EditorMedicamentos(key: meds, iniciales: widget.items),
        const SizedBox(height: 8),
        TextField(key: const Key('notasReceta'), controller: notas, decoration: const InputDecoration(labelText: 'Notas generales')),
      ]),
      bottomNavigationBar: barraGuardar(
        error: error,
        llaveError: const Key('error-receta'),
        boton: FilledButton(key: const Key('guardarReceta'), onPressed: guardando ? null : guardar, child: const Text('Guardar receta')),
      ),
    );
  }
}

/* ============================== Laboratorio ============================== */

const estudiosFrecuentes = {
  'Hemograma completo': [('Hemoglobina', 'g/dL', '12 - 17'), ('Hematocrito', '%', '36 - 50'), ('Leucocitos', '/µL', '4500 - 11000'), ('Plaquetas', '/µL', '150000 - 450000')],
  'Glucosa en ayunas': [('Glucosa', 'mg/dL', '70 - 99')],
  'Perfil lipídico': [('Colesterol total', 'mg/dL', 'Menor de 200'), ('HDL', 'mg/dL', 'Mayor de 40'), ('LDL', 'mg/dL', 'Menor de 130'), ('Triglicéridos', 'mg/dL', 'Menor de 150')],
  'Examen general de orina': [('Color', '', 'Amarillo'), ('Densidad', '', '1.005 - 1.030'), ('pH', '', '4.5 - 8'), ('Proteínas', '', 'Negativo'), ('Glucosa', '', 'Negativo')],
  'Creatinina': [('Creatinina', 'mg/dL', '0.6 - 1.3')],
  'Hemoglobina glicosilada': [('HbA1c', '%', 'Menor de 5.7')],
};

Color _colorOrden(String e) => switch (e) {
      'Solicitada' => const Color(0xFF64748B),
      'En proceso' => ambar,
      'Lista' => azulOscuro,
      'Entregada' => verde,
      _ => rojo,
    };
String _textoOrden(String e) => switch (e) { 'Lista' => 'Lista para revisar', 'Entregada' => 'Revisada', _ => e };

class FilaOrden extends StatelessWidget {
  const FilaOrden(this.o, {super.key, required this.alVolver});
  final Map<String, dynamic> o;
  final VoidCallback alVolver;
  @override
  Widget build(BuildContext context) => Card(
        child: ListTile(
          title: Text('${o['estudio']}', style: const TextStyle(fontWeight: FontWeight.w700)),
          subtitle: Text('${o['paciente']}\n${fechaCorta(o['fecha_solicitud'])} · ${o['medico']}'),
          isThreeLine: true,
          trailing: Etiqueta(_textoOrden('${o['estado']}'), _colorOrden('${o['estado']}')),
          onTap: () => abrir(context, DetalleOrden((o['id'] as num).toInt())).then((_) => alVolver()),
        ),
      );
}

class ListaLaboratorio extends StatefulWidget {
  const ListaLaboratorio({super.key});
  @override
  State<ListaLaboratorio> createState() => _ListaLaboratorioState();
}

class _ListaLaboratorioState extends State<ListaLaboratorio> {
  String estado = '', q = '';
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Laboratorio')),
      floatingActionButton: sesion.puede('labOrdenar')
          ? FloatingActionButton.extended(
              key: const Key('nuevaOrden'),
              icon: const Icon(Icons.add),
              label: const Text('Nueva orden'),
              onPressed: () async {
                await abrir(context, const FormOrdenLab());
                if (mounted) setState(() {});
              },
            )
          : null,
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 4),
          child: TextField(onChanged: (v) => setState(() => q = v), decoration: const InputDecoration(hintText: 'Paciente o estudio', prefixIcon: Icon(Icons.search))),
        ),
        SizedBox(
          height: 48,
          child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 12), children: [
            for (final e in ['', 'Solicitada', 'En proceso', 'Lista', 'Entregada', 'Cancelada'])
              Padding(padding: const EdgeInsets.all(4), child: ChoiceChip(label: Text(e.isEmpty ? 'Todas' : _textoOrden(e)), selected: estado == e, onSelected: (_) => setState(() => estado = e))),
          ]),
        ),
        Expanded(
          child: Cargador<List<Map<String, dynamic>>>(
            key: ValueKey('$estado-$q'),
            cada: const Duration(seconds: 30),
            pedir: () => sesion.lista('/laboratorio?q=${Uri.encodeQueryComponent(q.trim())}${estado.isEmpty ? '' : '&estado=${Uri.encodeQueryComponent(estado)}'}'),
            construir: (context, l, recargar) => [
              if (l.isEmpty) const Vacio('No hay órdenes', icono: Icons.science_outlined),
              for (final o in l) FilaOrden(o, alVolver: recargar),
            ],
          ),
        ),
      ]),
    );
  }
}

class DetalleOrden extends StatelessWidget {
  const DetalleOrden(this.id, {super.key});
  final int id;
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Orden de laboratorio')),
      body: Cargador<Map<String, dynamic>>(
        pedir: () async => (await sesion.pedir('/laboratorio/$id') as Map).cast<String, dynamic>(),
        construir: (context, o, recargar) {
          final estado = '${o['estado']}';
          final res = (o['resultados'] as List).cast<Map<String, dynamic>>();
          Future<void> paso(String nuevo, String ok) async {
            if (await hacer(context, () => sesion.pedir('/laboratorio/$id/estado', metodo: 'PATCH', cuerpo: {'estado': nuevo}), exito: ok)) recargar();
          }

          return [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 14, 20, 4),
              child: Row(children: [
                Expanded(child: Text('${o['estudio']}', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800))),
                Etiqueta(_textoOrden(estado), _colorOrden(estado)),
              ]),
            ),
            Padding(padding: const EdgeInsets.symmetric(horizontal: 20), child: Text('${o['paciente']} · ${o['expediente_no'] ?? ''}\nSolicitada ${fechaCorta(o['fecha_solicitud'])} por ${o['medico']}')),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Wrap(spacing: 8, runSpacing: 8, children: [
                if (sesion.puede('labResultados') && estado == 'Solicitada') OutlinedButton.icon(key: const Key('empezarOrden'), icon: const Icon(Icons.science_outlined), label: const Text('Empezar'), onPressed: () => paso('En proceso', 'Orden en proceso')),
                if (sesion.puede('labResultados') && !['Entregada', 'Cancelada'].contains(estado))
                  FilledButton.icon(
                    key: const Key('cargarResultados'),
                    icon: const Icon(Icons.edit_note),
                    label: Text(res.isEmpty ? 'Cargar resultados' : 'Editar resultados'),
                    onPressed: () => abrir(context, PantallaResultados(o, res)).then((_) => recargar()),
                  ),
                if (sesion.puede('docs'))
                  OutlinedButton.icon(
                    key: const Key('adjuntarOrden'),
                    icon: const Icon(Icons.attach_file),
                    label: const Text('Adjuntar archivo'),
                    onPressed: () => abrir(context, FormDocumento((o['paciente_id'] as num).toInt(), '${o['paciente']}', titulo: '${o['estudio']}')),
                  ),
                if (sesion.puede('labOrdenar') && estado == 'Lista') FilledButton.icon(key: const Key('revisarOrden'), icon: const Icon(Icons.check), label: const Text('Marcar como revisada'), onPressed: () => paso('Entregada', 'Resultado revisado')),
                if (sesion.puede('labOrdenar') && ['Solicitada', 'En proceso'].contains(estado))
                  OutlinedButton.icon(
                    icon: const Icon(Icons.close, color: rojo),
                    label: const Text('Cancelar orden', style: TextStyle(color: rojo)),
                    onPressed: () async {
                      if (await confirmar(context, '¿Cancelar esta orden?', si: 'Cancelar orden', peligro: true)) await paso('Cancelada', 'Orden cancelada');
                    },
                  ),
                if (sesion.puede('clinicoVer') || sesion.puede('admin')) OutlinedButton.icon(icon: const Icon(Icons.folder_shared_outlined), label: const Text('Expediente'), onPressed: () => abrir(context, FichaPaciente((o['paciente_id'] as num).toInt()))),
              ]),
            ),
            const Titulo('Resultados'),
            if (res.isEmpty) const Vacio('Todavía no hay resultados', icono: Icons.hourglass_empty),
            for (final r in res)
              Card(
                child: ListTile(
                  title: Text('${r['parametro']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: r['rango_referencia'] != null ? Text('Referencia: ${r['rango_referencia']}') : null,
                  trailing: Text('${r['valor']} ${r['unidad'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                ),
              ),
          ];
        },
      ),
    );
  }
}

class PantallaResultados extends StatefulWidget {
  const PantallaResultados(this.orden, this.resultados, {super.key});
  final Map<String, dynamic> orden;
  final List<Map<String, dynamic>> resultados;
  @override
  State<PantallaResultados> createState() => _PantallaResultadosState();
}

class _PantallaResultadosState extends State<PantallaResultados> {
  late final List<List<TextEditingController>> filas;
  String? error;
  bool guardando = false;

  @override
  void initState() {
    super.initState();
    List<TextEditingController> fila(String p, String v, String u, String r) => [for (final t in [p, v, u, r]) TextEditingController(text: t)];
    if (widget.resultados.isNotEmpty) {
      filas = [for (final r in widget.resultados) fila('${r['parametro']}', '${r['valor']}', '${r['unidad'] ?? ''}', '${r['rango_referencia'] ?? ''}')];
    } else {
      final plantilla = estudiosFrecuentes['${widget.orden['estudio']}'];
      filas = plantilla == null ? [fila('', '', '', '')] : [for (final p in plantilla) fila(p.$1, '', p.$2, p.$3)];
    }
  }

  Future<void> guardar(bool finalizar) async {
    final lista = [
      for (final f in filas)
        if (f[0].text.trim().isNotEmpty && f[1].text.trim().isNotEmpty)
          {'parametro': f[0].text.trim(), 'valor': f[1].text.trim(), 'unidad': f[2].text.trim().isEmpty ? null : f[2].text.trim(), 'rango_referencia': f[3].text.trim().isEmpty ? null : f[3].text.trim()}
    ];
    if (lista.isEmpty) return setState(() => error = 'Escribe al menos un parámetro con su valor');
    setState(() {
      guardando = true;
      error = null;
    });
    try {
      await sesion.pedir('/laboratorio/${widget.orden['id']}/resultados', metodo: 'PUT', cuerpo: {'resultados': lista, 'finalizar': finalizar});
      if (!mounted) return;
      avisar(context, finalizar ? 'Resultados listos' : 'Avance guardado');
      Navigator.pop(context, true);
    } on ErrorApi catch (e) {
      if (mounted) {
        setState(() {
          guardando = false;
          error = e.mensaje;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    InputDecoration d(String e) => InputDecoration(labelText: e, isDense: true);
    return Scaffold(
      appBar: AppBar(title: Text('${widget.orden['estudio']}')),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 60), children: [
        Text('${widget.orden['paciente']}', style: const TextStyle(fontWeight: FontWeight.w700)),
        for (var i = 0; i < filas.length; i++)
          Card(
            margin: const EdgeInsets.symmetric(vertical: 4),
            child: Padding(
              padding: const EdgeInsets.all(10),
              child: Column(children: [
                Row(children: [
                  Expanded(child: TextField(key: Key('res-param-$i'), controller: filas[i][0], decoration: d('Parámetro'))),
                  IconButton(icon: const Icon(Icons.delete_outline, color: rojo), onPressed: () => setState(() => filas.length > 1 ? filas.removeAt(i) : null)),
                ]),
                const SizedBox(height: 8),
                Row(children: [
                  Expanded(child: TextField(key: Key('res-valor-$i'), controller: filas[i][1], decoration: d('Valor'))),
                  const SizedBox(width: 8),
                  Expanded(child: TextField(controller: filas[i][2], decoration: d('Unidad'))),
                ]),
                const SizedBox(height: 8),
                TextField(controller: filas[i][3], decoration: d('Referencia')),
              ]),
            ),
          ),
        TextButton.icon(icon: const Icon(Icons.add), label: const Text('Agregar parámetro'), onPressed: () => setState(() => filas.add([for (var k = 0; k < 4; k++) TextEditingController()]))),
        if (error != null) Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text(error!, style: const TextStyle(color: rojo))),
        Row(children: [
          Expanded(child: OutlinedButton(key: const Key('guardarAvance'), onPressed: guardando ? null : () => guardar(false), child: const Text('Guardar avance'))),
          const SizedBox(width: 10),
          Expanded(child: FilledButton(key: const Key('finalizarResultados'), onPressed: guardando ? null : () => guardar(true), child: const Text('Finalizar'))),
        ]),
      ]),
    );
  }
}

class FormOrdenLab extends StatefulWidget {
  const FormOrdenLab({super.key, this.paciente, this.consultaId});
  final Map<String, dynamic>? paciente;
  final int? consultaId;
  @override
  State<FormOrdenLab> createState() => _FormOrdenLabState();
}

class _FormOrdenLabState extends State<FormOrdenLab> {
  Map<String, dynamic>? paciente;
  final marcados = <String>{};
  final otros = TextEditingController();
  String? error;
  bool guardando = false;

  @override
  void initState() {
    super.initState();
    paciente = widget.paciente;
  }

  Future<void> guardar() async {
    final estudios = [...marcados, ...otros.text.split(',').map((s) => s.trim()).where((s) => s.isNotEmpty)];
    if (paciente == null) return setState(() => error = 'Elige un paciente');
    if (estudios.isEmpty) return setState(() => error = 'Marca o escribe al menos un estudio');
    setState(() {
      guardando = true;
      error = null;
    });
    try {
      final r = await sesion.pedir('/laboratorio', metodo: 'POST', cuerpo: {'paciente_id': paciente!['id'], 'consulta_id': widget.consultaId, 'estudios': estudios});
      if (!mounted) return;
      avisar(context, (r['ids'] as List).length == 1 ? 'Orden creada' : '${(r['ids'] as List).length} órdenes creadas');
      Navigator.pop(context, true);
    } on ErrorApi catch (e) {
      if (mounted) {
        setState(() {
          guardando = false;
          error = e.mensaje;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Nueva orden de laboratorio')),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 60), children: [
        CampoPaciente(paciente: paciente, alElegir: (p) => setState(() => paciente = p)),
        const Titulo('Estudios'),
        for (final e in estudiosFrecuentes.keys)
          CheckboxListTile(
            key: Key('estudio-$e'),
            contentPadding: EdgeInsets.zero,
            title: Text(e),
            value: marcados.contains(e),
            onChanged: (v) => setState(() => v == true ? marcados.add(e) : marcados.remove(e)),
          ),
        const SizedBox(height: 8),
        TextField(key: const Key('otrosEstudios'), controller: otros, decoration: const InputDecoration(labelText: 'Otros estudios', helperText: 'Separados por coma. Ej. TSH, Rayos X de tórax')),
      ]),
      bottomNavigationBar: barraGuardar(
        error: error,
        llaveError: const Key('error-orden'),
        boton: FilledButton(key: const Key('pedirEstudios'), onPressed: guardando ? null : guardar, child: const Text('Pedir estudios')),
      ),
    );
  }
}

/* ============================== Seguimientos ============================== */

Color _colorSeg(Map<String, dynamic> s) {
  if (s['estado'] == 'Completado') return verde;
  if (s['estado'] == 'Cancelado') return const Color(0xFF64748B);
  final f = '${s['fecha_programada']}'.split(' ').first;
  final hoy = isoDia(DateTime.now());
  return f.compareTo(hoy) < 0 ? rojo : f == hoy ? ambar : azulOscuro;
}

String _textoSeg(Map<String, dynamic> s) {
  if (s['estado'] == 'Completado') return 'Hecho';
  if (s['estado'] == 'Cancelado') return 'Cancelado';
  final f = '${s['fecha_programada']}'.split(' ').first;
  final hoy = isoDia(DateTime.now());
  return f.compareTo(hoy) < 0 ? 'Atrasado' : f == hoy ? 'Para hoy' : 'Pendiente';
}

Future<bool> formSeguimiento(BuildContext context, {Map<String, dynamic>? paciente, Map<String, dynamic>? seguimiento}) async {
  var p = paciente;
  if (seguimiento == null && p == null) {
    p = await elegirPaciente(context);
    if (p == null || !context.mounted) return false;
  }
  return abrirFormulario(
    context,
    titulo: seguimiento == null ? 'Nuevo seguimiento' : 'Editar seguimiento',
    textoBoton: seguimiento == null ? 'Crear' : 'Guardar',
    nota: p == null ? null : 'Paciente: ${p['nombre']}',
    campos: [
      CampoForm('descripcion', 'Qué hay que revisar', requerido: true, inicial: seguimiento?['descripcion'], ayuda: 'El paciente lo verá en su portal'),
      CampoForm('fecha_programada', 'Para el día', tipo: Tipo.fecha, requerido: true, inicial: seguimiento == null ? isoDia(DateTime.now().add(const Duration(days: 15))) : '${seguimiento['fecha_programada']}'.split(' ').first),
    ],
    guardar: (d) async {
      if (seguimiento == null) {
        await sesion.pedir('/seguimientos', metodo: 'POST', cuerpo: {...d, 'paciente_id': p!['id']});
      } else {
        await sesion.pedir('/seguimientos/${seguimiento['id']}', metodo: 'PUT', cuerpo: d);
      }
    },
  );
}

class FilaSeguimiento extends StatelessWidget {
  const FilaSeguimiento(this.s, {super.key, required this.alCambiar, this.conPaciente = true});
  final Map<String, dynamic> s;
  final VoidCallback alCambiar;
  final bool conPaciente;
  @override
  Widget build(BuildContext context) {
    Future<void> estado(String e) async {
      if (e == 'Cancelado' && !await confirmar(context, '¿Cancelar este seguimiento?', si: 'Cancelar seguimiento', peligro: true)) return;
      if (!context.mounted) return;
      if (await hacer(context, () => sesion.pedir('/seguimientos/${s['id']}/estado', metodo: 'PATCH', cuerpo: {'estado': e}), exito: 'Seguimiento actualizado')) alCambiar();
    }

    final pendiente = s['estado'] == 'Pendiente';
    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 8, 8),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(conPaciente ? '${s['paciente']}' : '${s['descripcion'] ?? 'Control'}', style: const TextStyle(fontWeight: FontWeight.w800))),
            Etiqueta(_textoSeg(s), _colorSeg(s)),
          ]),
          if (conPaciente) Text('${s['descripcion'] ?? 'Control'}'),
          Text('${fechaCorta(s['fecha_programada'])}${s['medico'] != null ? ' · ${s['medico']}' : ''}${s['proxima_cita'] != null ? ' · próxima cita ${fechaCorta(s['proxima_cita'])}' : ''}', style: const TextStyle(fontSize: 12)),
          Wrap(spacing: 4, children: [
            if (pendiente) TextButton.icon(key: Key('seg-hecho-${s['id']}'), icon: const Icon(Icons.check, size: 18), label: const Text('Hecho'), onPressed: () => estado('Completado')),
            if (pendiente && sesion.puede('segCrear'))
              TextButton.icon(
                icon: const Icon(Icons.edit_outlined, size: 18),
                label: const Text('Editar'),
                onPressed: () async {
                  if (await formSeguimiento(context, seguimiento: s)) alCambiar();
                },
              ),
            if (pendiente) TextButton.icon(icon: const Icon(Icons.close, size: 18, color: rojo), label: const Text('Cancelar', style: TextStyle(color: rojo)), onPressed: () => estado('Cancelado')),
            if (!pendiente) TextButton(onPressed: () => estado('Pendiente'), child: const Text('Reabrir')),
            if (conPaciente && '${s['telefono'] ?? ''}'.isNotEmpty) TextButton.icon(key: Key('llamar-seg-${s['id']}'), icon: const Icon(Icons.call, size: 18, color: verde), label: const Text('Llamar'), onPressed: () => llamar(context, s['telefono'])),
            if (conPaciente) TextButton.icon(icon: const Icon(Icons.folder_shared_outlined, size: 18), label: const Text('Expediente'), onPressed: () => abrir(context, FichaPaciente((s['paciente_id'] as num).toInt()))),
          ]),
        ]),
      ),
    );
  }
}

class ListaSeguimientos extends StatefulWidget {
  const ListaSeguimientos({super.key});
  @override
  State<ListaSeguimientos> createState() => _ListaSeguimientosState();
}

class _ListaSeguimientosState extends State<ListaSeguimientos> {
  String filtro = 'Pendiente';
  int version = 0;
  static const filtros = {'Pendiente': 'Pendientes', 'vencidos': 'Atrasados y de hoy', 'Completado': 'Hechos', 'Cancelado': 'Cancelados'};

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Seguimientos')),
      floatingActionButton: sesion.puede('segCrear')
          ? FloatingActionButton.extended(
              key: const Key('nuevoSegLista'),
              icon: const Icon(Icons.add),
              label: const Text('Nuevo'),
              onPressed: () async {
                if (await formSeguimiento(context)) setState(() => version++);
              },
            )
          : null,
      body: Column(children: [
        SizedBox(
          height: 48,
          child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 12), children: [
            for (final f in filtros.entries) Padding(padding: const EdgeInsets.all(4), child: ChoiceChip(label: Text(f.value), selected: filtro == f.key, onSelected: (_) => setState(() => filtro = f.key))),
          ]),
        ),
        Expanded(
          child: Cargador<List<Map<String, dynamic>>>(
            key: ValueKey('$filtro-$version'),
            cada: const Duration(seconds: 30),
            pedir: () => sesion.lista('/seguimientos?${filtro == 'vencidos' ? 'vencidos=1' : 'estado=$filtro'}'),
            construir: (context, l, recargar) => [
              if (l.isEmpty) const Vacio('No hay seguimientos en esta lista', icono: Icons.update),
              for (final s in l) FilaSeguimiento(s, alCambiar: recargar),
            ],
          ),
        ),
      ]),
    );
  }
}
