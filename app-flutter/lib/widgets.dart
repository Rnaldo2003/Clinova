// Piezas que usan varias pantallas: elegir paciente, editor de medicamentos y formatos.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import 'api.dart';
import 'comun.dart';

String dinero(Object? v) {
  final n = num.tryParse('${v ?? 0}') ?? 0;
  final partes = n.toStringAsFixed(2).split('.');
  final entero = partes[0].replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',');
  return 'L $entero.${partes[1]}';
}

/// Pantalla con buscador para elegir un paciente. Devuelve {id, nombre}.
Future<Map<String, dynamic>?> elegirPaciente(BuildContext context) =>
    Navigator.of(context).push<Map<String, dynamic>>(MaterialPageRoute(builder: (_) => const _ElegirPaciente()));

class _ElegirPaciente extends StatefulWidget {
  const _ElegirPaciente();
  @override
  State<_ElegirPaciente> createState() => _ElegirPacienteState();
}

class _ElegirPacienteState extends State<_ElegirPaciente> {
  List<Map<String, dynamic>> lista = [];
  String? error;
  bool cargando = true;
  int turno = 0;

  @override
  void initState() {
    super.initState();
    buscar('');
  }

  Future<void> buscar(String q) async {
    final mio = ++turno;
    try {
      final r = await sesion.lista('/pacientes?q=${Uri.encodeQueryComponent(q.trim())}');
      if (mounted && mio == turno) {
        setState(() {
          lista = r.take(40).toList();
          cargando = false;
          error = null;
        });
      }
    } on ErrorApi catch (e) {
      if (mounted && mio == turno) {
        setState(() {
          cargando = false;
          error = e.mensaje;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Elegir paciente')),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: TextField(
            key: const Key('buscar-paciente'),
            autofocus: true,
            onChanged: buscar,
            decoration: const InputDecoration(hintText: 'Nombre, expediente o teléfono', prefixIcon: Icon(Icons.search)),
          ),
        ),
        Expanded(
          child: cargando
              ? const Center(child: CircularProgressIndicator())
              : error != null
                  ? Vacio(error!, icono: Icons.cloud_off_outlined)
                  : ListView(children: [
                      if (lista.isEmpty) const Vacio('No se encontraron pacientes', icono: Icons.person_search),
                      for (final p in lista)
                        ListTile(
                          leading: Avatar('${p['nombres']} ${p['apellidos']}'),
                          title: Text('${p['nombres']} ${p['apellidos']}'),
                          subtitle: Text('${p['expediente_no'] ?? ''}'),
                          onTap: () => Navigator.pop(context, {'id': (p['id'] as num).toInt(), 'nombre': '${p['nombres']} ${p['apellidos']}'}),
                        ),
                    ]),
        ),
      ]),
    );
  }
}

/// Campo que muestra el paciente elegido y abre el buscador al tocarlo.
class CampoPaciente extends StatelessWidget {
  const CampoPaciente({super.key, required this.paciente, required this.alElegir});
  final Map<String, dynamic>? paciente;
  final ValueChanged<Map<String, dynamic>> alElegir;
  @override
  Widget build(BuildContext context) => InkWell(
        key: const Key('elegir-paciente'),
        borderRadius: BorderRadius.circular(14),
        onTap: () async {
          final p = await elegirPaciente(context);
          if (p != null) alElegir(p);
        },
        child: InputDecorator(
          decoration: const InputDecoration(labelText: 'Paciente *', suffixIcon: Icon(Icons.search)),
          child: Text(paciente == null ? 'Elegir…' : '${paciente!['nombre']}', style: TextStyle(color: paciente == null ? Theme.of(context).hintColor : null)),
        ),
      );
}

/// Lista de medicamentos de una receta. Se lee con la llave: `llave.currentState!.leer()`.
class EditorMedicamentos extends StatefulWidget {
  const EditorMedicamentos({super.key, this.iniciales = const []});
  final List<Map<String, dynamic>> iniciales;
  @override
  State<EditorMedicamentos> createState() => EditorMedicamentosState();
}

class FilaMedicamento {
  FilaMedicamento([Map<String, dynamic> d = const {}])
      : medicamento = TextEditingController(text: '${d['medicamento'] ?? ''}'),
        dosis = TextEditingController(text: d['dosis'] == null ? '' : '${d['dosis']}'),
        frecuencia = TextEditingController(text: d['frecuencia'] == null ? '' : '${d['frecuencia']}'),
        duracion = TextEditingController(text: d['duracion'] == null ? '' : '${d['duracion']}'),
        indicaciones = TextEditingController(text: d['indicaciones'] == null ? '' : '${d['indicaciones']}');
  final TextEditingController medicamento, dosis, frecuencia, duracion, indicaciones;
}

class EditorMedicamentosState extends State<EditorMedicamentos> {
  late List<FilaMedicamento> filas = widget.iniciales.isEmpty ? [FilaMedicamento()] : widget.iniciales.map(FilaMedicamento.new).toList();

  /// Reemplaza todo lo escrito.
  void poner(List<Map<String, dynamic>> items) => setState(() => filas = items.isEmpty ? [FilaMedicamento()] : items.map(FilaMedicamento.new).toList());

  List<Map<String, dynamic>> leer() {
    String? t(TextEditingController c) => c.text.trim().isEmpty ? null : c.text.trim();
    return [
      for (final f in filas)
        if (t(f.medicamento) != null)
          {'medicamento': t(f.medicamento), 'dosis': t(f.dosis), 'frecuencia': t(f.frecuencia), 'duracion': t(f.duracion), 'indicaciones': t(f.indicaciones)}
    ];
  }

  @override
  Widget build(BuildContext context) {
    InputDecoration d(String e) => InputDecoration(labelText: e, isDense: true);
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      for (var i = 0; i < filas.length; i++)
        Card(
          margin: const EdgeInsets.symmetric(vertical: 4),
          child: Padding(
            padding: const EdgeInsets.all(10),
            child: Column(children: [
              Row(children: [
                Expanded(child: TextField(key: Key('med-$i'), controller: filas[i].medicamento, decoration: d('Medicamento *'))),
                IconButton(icon: const Icon(Icons.delete_outline, color: rojo), onPressed: () => setState(() => filas.length > 1 ? filas.removeAt(i) : filas[i] = FilaMedicamento())),
              ]),
              const SizedBox(height: 8),
              Row(children: [
                Expanded(child: TextField(controller: filas[i].dosis, decoration: d('Dosis'))),
                const SizedBox(width: 8),
                Expanded(child: TextField(controller: filas[i].frecuencia, decoration: d('Frecuencia'))),
              ]),
              const SizedBox(height: 8),
              Row(children: [
                Expanded(child: TextField(controller: filas[i].duracion, decoration: d('Duración'))),
                const SizedBox(width: 8),
                Expanded(child: TextField(controller: filas[i].indicaciones, decoration: d('Indicaciones'))),
              ]),
            ]),
          ),
        ),
      TextButton.icon(key: const Key('agregar-med'), icon: const Icon(Icons.add), label: const Text('Agregar medicamento'), onPressed: () => setState(() => filas.add(FilaMedicamento()))),
    ]);
  }
}

/// Texto "etiqueta: valor" en una tarjeta.
class Dato extends StatelessWidget {
  const Dato(this.etiqueta, this.valor, {super.key});
  final String etiqueta;
  final Object? valor;
  @override
  Widget build(BuildContext context) {
    final v = '${valor ?? ''}'.trim();
    if (v.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(etiqueta.toUpperCase(), style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, letterSpacing: .6, color: Theme.of(context).hintColor)),
        Text(v),
      ]),
    );
  }
}

/// Deja solo los dígitos y el "+": lo que entiende el marcador del teléfono.
String numeroParaLlamar(String telefono) => telefono.replaceAll(RegExp(r'[^\d+]'), '');

/// Abre el marcador del teléfono con el número listo. Si no se puede, lo copia.
Future<void> llamar(BuildContext context, Object? telefono) async {
  final numero = numeroParaLlamar('${telefono ?? ''}');
  if (numero.isEmpty) return avisar(context, 'Este paciente no tiene teléfono registrado', error: true);
  var abierto = false;
  try {
    abierto = await launchUrl(Uri(scheme: 'tel', path: numero), mode: LaunchMode.externalApplication);
  } catch (_) {
    abierto = false;
  }
  if (!abierto && context.mounted) {
    await Clipboard.setData(ClipboardData(text: '${telefono ?? ''}'));
    if (context.mounted) avisar(context, 'No se pudo abrir el teléfono. El número quedó copiado', error: true);
  }
}

/// Pide confirmación antes de una acción que no se deshace.
Future<bool> confirmar(BuildContext context, String texto, {String si = 'Sí, continuar', bool peligro = false}) async {
  final r = await showDialog<bool>(
    context: context,
    builder: (c) => AlertDialog(
      content: Text(texto),
      actions: [
        TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancelar')),
        FilledButton(
          style: peligro ? FilledButton.styleFrom(backgroundColor: rojo) : null,
          onPressed: () => Navigator.pop(c, true),
          child: Text(si),
        ),
      ],
    ),
  );
  return r == true;
}

/// Ejecuta una llamada y avisa del resultado. Devuelve true si salió bien.
Future<bool> hacer(BuildContext context, Future<void> Function() accion, {String? exito}) async {
  try {
    await accion();
    if (exito != null && context.mounted) avisar(context, exito);
    return true;
  } on ErrorApi catch (e) {
    if (context.mounted) avisar(context, e.mensaje, error: true);
    return false;
  }
}
