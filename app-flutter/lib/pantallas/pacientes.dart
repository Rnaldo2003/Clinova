// Lista de pacientes, expediente y nota de consulta.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../api.dart';
import '../comun.dart';
import 'mensajes.dart';

String _sinTildes(String s) {
  const de = 'áéíóúüñ', a = 'aeiouun';
  var r = s.toLowerCase();
  for (var i = 0; i < de.length; i++) {
    r = r.replaceAll(de[i], a[i]);
  }
  return r;
}

class Pacientes extends StatefulWidget {
  const Pacientes({super.key});
  @override
  State<Pacientes> createState() => _PacientesState();
}

class _PacientesState extends State<Pacientes> {
  String busqueda = '';

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Pacientes')),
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

class FichaPaciente extends StatelessWidget {
  const FichaPaciente(this.id, {super.key});
  final int id;

  Future<(Map<String, dynamic>, List<Map<String, dynamic>>)> pedir() async {
    final p = (await sesion.pedir('/pacientes/$id') as Map).cast<String, dynamic>();
    final h = await sesion.pedir('/pacientes/$id/historial');
    return (p, (h['consultas'] as List).cast<Map<String, dynamic>>());
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Expediente')),
      body: Cargador<(Map<String, dynamic>, List<Map<String, dynamic>>)>(
        pedir: pedir,
        construir: (context, datos, recargar) {
          final (p, consultas) = datos;
          final nombre = '${p['nombres']} ${p['apellidos']}';
          final sexo = {'F': 'Femenino', 'M': 'Masculino', 'O': 'Otro'}[p['sexo']] ?? 'Sexo no indicado';
          final telefono = '${p['telefono'] ?? ''}';
          final alergias = '${p['alergias'] ?? ''}';
          return [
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
                ListTile(leading: const Icon(Icons.bloodtype_outlined), title: Text('Tipo de sangre: ${p['tipo_sangre'] ?? '—'}')),
                ListTile(leading: const Icon(Icons.cake_outlined), title: Text('Nacimiento: ${fechaCorta(p['fecha_nacimiento'])}')),
              ]),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              child: Row(children: [
                if (sesion.puedeAtender)
                  Expanded(
                    child: FilledButton.icon(
                      key: const Key('nuevaNota'),
                      icon: const Icon(Icons.note_add_outlined),
                      label: const Text('Nueva consulta'),
                      onPressed: () async {
                        await abrir(context, NuevaNota(id, nombre));
                        recargar();
                      },
                    ),
                  ),
                if (sesion.puedeAtender && sesion.puedeMensajes) const SizedBox(width: 10),
                if (sesion.puedeMensajes)
                  Expanded(
                    child: OutlinedButton.icon(
                      key: const Key('mensaje'),
                      icon: const Icon(Icons.chat_bubble_outline),
                      label: const Text('Mensaje'),
                      onPressed: () => abrir(context, Chat(id, nombre)),
                    ),
                  ),
              ]),
            ),
            if (sesion.veClinico) ...[
              const Titulo('Historial clínico'),
              if (consultas.isEmpty) const Vacio('Sin consultas registradas', icono: Icons.medical_information_outlined),
              for (final c in consultas)
                Card(
                  child: ListTile(
                    title: Text('${c['diagnostico'] ?? c['motivo'] ?? 'Consulta'}', style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text([fechaCorta(c['fecha']), c['indicaciones'] ?? c['tratamiento']].where((v) => v != null).join('\n')),
                  ),
                ),
            ],
          ];
        },
      ),
    );
  }
}

class NuevaNota extends StatefulWidget {
  const NuevaNota(this.pacienteId, this.nombre, {super.key});
  final int pacienteId;
  final String nombre;
  @override
  State<NuevaNota> createState() => _NuevaNotaState();
}

class _NuevaNotaState extends State<NuevaNota> {
  final motivo = TextEditingController();
  final diagnostico = TextEditingController();
  final indicaciones = TextEditingController();
  bool guardando = false;
  String? error;

  Future<void> guardar() async {
    if (motivo.text.trim().isEmpty && diagnostico.text.trim().isEmpty) {
      return setState(() => error = 'Escribe al menos el motivo o el diagnóstico');
    }
    setState(() { guardando = true; error = null; });
    String? valor(TextEditingController c) => c.text.trim().isEmpty ? null : c.text.trim();
    try {
      await sesion.pedir('/consultas', metodo: 'POST', cuerpo: {
        'paciente_id': widget.pacienteId,
        'motivo': valor(motivo),
        'diagnostico': valor(diagnostico),
        'indicaciones': valor(indicaciones),
      });
      if (!mounted) return;
      avisar(context, 'Consulta guardada');
      Navigator.pop(context);
    } on ErrorApi catch (e) {
      if (mounted) setState(() { guardando = false; error = e.mensaje; });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Nueva consulta')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Text(widget.nombre, style: const TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 12),
        TextField(key: const Key('notaMotivo'), controller: motivo, decoration: const InputDecoration(labelText: 'Motivo de consulta')),
        const SizedBox(height: 12),
        TextField(key: const Key('notaDiagnostico'), controller: diagnostico, decoration: const InputDecoration(labelText: 'Diagnóstico')),
        const SizedBox(height: 12),
        TextField(controller: indicaciones, minLines: 3, maxLines: 6, decoration: const InputDecoration(labelText: 'Indicaciones')),
        const SizedBox(height: 14),
        if (error != null) Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(error!, style: const TextStyle(color: rojo))),
        FilledButton(key: const Key('guardarNota'), onPressed: guardando ? null : guardar, child: const Text('Guardar consulta')),
      ]),
    );
  }
}
