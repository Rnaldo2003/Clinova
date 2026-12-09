// Documentos del paciente: ver la lista, abrir un archivo, subir uno nuevo y borrar.
import 'dart:io';
import 'dart:typed_data';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import '../api.dart';
import '../comun.dart';
import '../widgets.dart';

const tiposDocumento = ['Resultado', 'Orden', 'Receta', 'Incapacidad', 'Referencia', 'Otro'];
const maximoMb = 8;

String _extension(String mime) => switch (mime) {
      'application/pdf' => 'pdf',
      'image/png' => 'png',
      'image/jpeg' => 'jpg',
      _ => 'bin',
    };

/// Baja el archivo, lo guarda en la carpeta temporal y lo abre con la aplicación del teléfono.
Future<void> abrirDocumento(BuildContext context, Map<String, dynamic> d) async {
  final id = (d['id'] as num).toInt();
  showDialog<void>(context: context, barrierDismissible: false, builder: (_) => const Center(child: CircularProgressIndicator()));
  try {
    final (bytes, mime) = await sesion.descargar('/documentos/$id/archivo');
    final dir = await getTemporaryDirectory();
    final archivo = File('${dir.path}/clinnova_documento_$id.${_extension('${d['mime'] ?? mime}')}');
    await archivo.writeAsBytes(bytes, flush: true);
    if (context.mounted) Navigator.of(context, rootNavigator: true).pop();
    final r = await OpenFilex.open(archivo.path);
    if (r.type != ResultType.done && context.mounted) {
      avisar(context, r.type == ResultType.noAppToOpen ? 'No hay una aplicación para abrir este archivo' : 'No se pudo abrir el archivo', error: true);
    }
  } on ErrorApi catch (e) {
    if (context.mounted) {
      Navigator.of(context, rootNavigator: true).pop();
      avisar(context, e.mensaje, error: true);
    }
  } catch (_) {
    if (context.mounted) {
      Navigator.of(context, rootNavigator: true).pop();
      avisar(context, 'No se pudo abrir el archivo', error: true);
    }
  }
}

class ListaDocumentos extends StatelessWidget {
  const ListaDocumentos(this.pacienteId, this.nombre, {super.key});
  final int pacienteId;
  final String nombre;

  @override
  Widget build(BuildContext context) => Cargador<List<Map<String, dynamic>>>(
        pedir: () => sesion.lista('/documentos?paciente_id=$pacienteId'),
        construir: (context, l, recargar) => [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 2),
            child: Align(
              alignment: Alignment.centerLeft,
              child: FilledButton.icon(
                key: const Key('subirDocumento'),
                icon: const Icon(Icons.upload_file),
                label: const Text('Subir documento'),
                onPressed: () => abrir(context, FormDocumento(pacienteId, nombre)).then((_) => recargar()),
              ),
            ),
          ),
          if (l.isEmpty) const Vacio('Sin documentos', icono: Icons.folder_open_outlined),
          for (final d in l)
            Card(
              child: ListTile(
                key: Key('documento-${d['id']}'),
                leading: Icon(d['mime'] == 'application/pdf' ? Icons.picture_as_pdf_outlined : Icons.image_outlined),
                title: Text('${d['titulo']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text('${d['tipo']} · ${fechaCorta(d['creado_en'])}${d['autor'] != null ? ' · ${d['autor']}' : ''}'),
                onTap: () => abrirDocumento(context, d),
                trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                  if (sesion.puede('docsCompartir'))
                    Tooltip(
                      message: 'Visible para el paciente',
                      child: Switch(
                        value: d['visible_paciente'] == 1 || d['visible_paciente'] == true,
                        onChanged: (v) async {
                          if (await hacer(context, () => sesion.pedir('/documentos/${d['id']}/visible', metodo: 'PATCH', cuerpo: {'visible': v}))) recargar();
                        },
                      ),
                    ),
                  if (sesion.puede('admin') || d['subido_por'] == sesion.id)
                    IconButton(
                      key: Key('borrar-documento-${d['id']}'),
                      tooltip: 'Eliminar',
                      icon: const Icon(Icons.delete_outline, color: rojo),
                      onPressed: () async {
                        if (!await confirmar(context, '¿Eliminar "${d['titulo']}"? No se puede deshacer.', si: 'Eliminar', peligro: true)) return;
                        if (context.mounted && await hacer(context, () => sesion.pedir('/documentos/${d['id']}', metodo: 'DELETE'), exito: 'Documento eliminado')) recargar();
                      },
                    ),
                ]),
              ),
            ),
        ],
      );
}

/// Subir un PDF o una foto. [archivo] solo se usa en las pruebas, para no abrir el selector del teléfono.
class FormDocumento extends StatefulWidget {
  const FormDocumento(this.pacienteId, this.nombre, {super.key, this.titulo, this.archivo});
  final int pacienteId;
  final String nombre;
  final String? titulo;
  final ({String nombre, Uint8List bytes})? archivo;
  @override
  State<FormDocumento> createState() => _FormDocumentoState();
}

class _FormDocumentoState extends State<FormDocumento> {
  late final titulo = TextEditingController(text: widget.titulo ?? '');
  late String tipo = sesion.rol == 'laboratorio' ? 'Resultado' : 'Otro';
  String? nombreArchivo, error;
  Uint8List? bytes;
  bool guardando = false;

  @override
  void initState() {
    super.initState();
    if (widget.archivo != null) {
      nombreArchivo = widget.archivo!.nombre;
      bytes = widget.archivo!.bytes;
    }
  }

  Future<void> elegir() async {
    try {
      final r = await FilePicker.pickFiles(type: FileType.custom, allowedExtensions: const ['pdf', 'png', 'jpg', 'jpeg'], withData: true);
      final f = r?.files.firstOrNull;
      if (f == null) return;
      final datos = f.bytes ?? (f.path == null ? null : await File(f.path!).readAsBytes());
      if (datos == null) return setState(() => error = 'No se pudo leer el archivo');
      if (datos.length > maximoMb * 1024 * 1024) return setState(() => error = 'El archivo no puede pasar de $maximoMb MB');
      setState(() {
        bytes = datos;
        nombreArchivo = f.name;
        error = null;
        if (titulo.text.trim().isEmpty) titulo.text = f.name.replaceFirst(RegExp(r'\.[^.]+$'), '');
      });
    } catch (_) {
      setState(() => error = 'No se pudo abrir el selector de archivos');
    }
  }

  Future<void> guardar() async {
    if (bytes == null) return setState(() => error = 'Elige un archivo PDF, PNG o JPG');
    if (titulo.text.trim().isEmpty) return setState(() => error = 'Escribe un título');
    setState(() {
      guardando = true;
      error = null;
    });
    try {
      await sesion.subir('/documentos?paciente_id=${widget.pacienteId}&tipo=${Uri.encodeQueryComponent(tipo)}&titulo=${Uri.encodeQueryComponent(titulo.text.trim())}', bytes!);
      if (!mounted) return;
      avisar(context, 'Documento guardado');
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
      appBar: AppBar(title: const Text('Subir documento')),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 60), children: [
        Text(widget.nombre, style: const TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 12),
        OutlinedButton.icon(key: const Key('elegirArchivo'), icon: const Icon(Icons.attach_file), label: Text(nombreArchivo ?? 'Elegir archivo (PDF, PNG o JPG, hasta $maximoMb MB)'), onPressed: elegir),
        if (bytes != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text('${(bytes!.length / 1024).toStringAsFixed(0)} KB', style: const TextStyle(fontSize: 12))),
        const SizedBox(height: 14),
        TextField(key: const Key('tituloDoc'), controller: titulo, maxLength: 160, decoration: const InputDecoration(labelText: 'Título *', counterText: '')),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          value: tipo,
          decoration: const InputDecoration(labelText: 'Tipo'),
          items: [for (final t in sesion.rol == 'laboratorio' ? ['Resultado'] : tiposDocumento) DropdownMenuItem(value: t, child: Text(t))],
          onChanged: (v) => setState(() => tipo = v ?? tipo),
        ),
      ]),
      bottomNavigationBar: barraGuardar(
        error: error,
        llaveError: const Key('error-documento'),
        boton: FilledButton(key: const Key('subirDoc'), onPressed: guardando ? null : guardar, child: Text(guardando ? 'Subiendo…' : 'Subir documento')),
      ),
    );
  }
}
