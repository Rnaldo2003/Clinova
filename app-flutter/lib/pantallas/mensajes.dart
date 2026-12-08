// Conversaciones con pacientes.
import 'dart:async';
import 'package:flutter/material.dart';
import '../api.dart';
import '../comun.dart';

class Mensajes extends StatelessWidget {
  const Mensajes({super.key});
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Mensajes')),
      body: Cargador<List<Map<String, dynamic>>>(
        pedir: () => sesion.lista('/mensajes'),
        construir: (context, lista, recargar) => [
          if (lista.isEmpty) const Vacio('Aún no hay conversaciones', icono: Icons.chat_bubble_outline),
          for (final c in lista)
            Card(
              child: ListTile(
                leading: Avatar('${c['paciente']}'),
                title: Text('${c['paciente']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text('${c['ultimo_autor'] == 'usuario' ? 'Tú: ' : ''}${c['ultimo_texto']}', maxLines: 1, overflow: TextOverflow.ellipsis),
                trailing: ((c['mis_no_leidos'] as num?) ?? 0) > 0 ? Badge(label: Text('${c['mis_no_leidos']}')) : null,
                onTap: () async {
                  await abrir(context, Chat((c['paciente_id'] as num).toInt(), '${c['paciente']}'));
                  recargar();
                },
              ),
            ),
        ],
      ),
    );
  }
}

class Chat extends StatefulWidget {
  const Chat(this.pacienteId, this.nombre, {super.key});
  final int pacienteId;
  final String nombre;
  @override
  State<Chat> createState() => _ChatState();
}

class _ChatState extends State<Chat> {
  List<Map<String, dynamic>> mensajes = [];
  final texto = TextEditingController();
  Timer? reloj;
  bool cargando = true, enviando = false;
  String? error;

  @override
  void initState() {
    super.initState();
    cargar();
    reloj = Timer.periodic(const Duration(seconds: 15), (_) => cargar());
  }

  @override
  void dispose() {
    reloj?.cancel();
    texto.dispose();
    super.dispose();
  }

  Future<void> cargar() async {
    try {
      final l = await sesion.lista('/mensajes/paciente/${widget.pacienteId}');
      if (l.any((m) => m['leido'] != true && m['autor']['tipo'] == 'paciente')) {
        await sesion.pedir('/mensajes/paciente/${widget.pacienteId}/leidos', metodo: 'PATCH');
      }
      if (mounted) setState(() { mensajes = l; cargando = false; error = null; });
    } on ErrorApi catch (e) {
      if (mounted) setState(() { cargando = false; error = e.mensaje; });
    }
  }

  Future<void> enviar() async {
    final t = texto.text.trim();
    if (t.isEmpty || enviando) return;
    setState(() => enviando = true);
    try {
      await sesion.pedir('/mensajes', metodo: 'POST', cuerpo: {'paciente_id': widget.pacienteId, 'texto': t});
      texto.clear();
      await cargar();
    } on ErrorApi catch (e) {
      if (mounted) avisar(context, e.mensaje, error: true);
    } finally {
      if (mounted) setState(() => enviando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final colores = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(title: Text(widget.nombre)),
      body: Column(children: [
        Expanded(
          child: cargando
              ? const Center(child: CircularProgressIndicator())
              : error != null
                  ? Vacio(error!, icono: Icons.cloud_off_outlined)
                  : mensajes.isEmpty
                      ? const Vacio('Aún no hay mensajes', icono: Icons.chat_bubble_outline)
                      : ListView.builder(
                          reverse: true,
                          padding: const EdgeInsets.all(12),
                          itemCount: mensajes.length,
                          itemBuilder: (context, i) {
                            final m = mensajes[mensajes.length - 1 - i];
                            final mio = m['autor']['tipo'] == 'usuario';
                            return Align(
                              alignment: mio ? Alignment.centerRight : Alignment.centerLeft,
                              child: Container(
                                constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * .78),
                                margin: const EdgeInsets.symmetric(vertical: 4),
                                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                                decoration: BoxDecoration(
                                  color: mio ? colores.primary : Theme.of(context).cardTheme.color,
                                  borderRadius: BorderRadius.circular(18),
                                ),
                                child: Text('${m['texto']}', style: TextStyle(color: mio ? colores.onPrimary : null)),
                              ),
                            );
                          },
                        ),
        ),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 4, 8, 8),
            child: Row(children: [
              Expanded(
                child: TextField(
                  key: const Key('texto'),
                  controller: texto,
                  minLines: 1,
                  maxLines: 4,
                  maxLength: 2000,
                  decoration: const InputDecoration(hintText: 'Escribe un mensaje…', counterText: ''),
                ),
              ),
              IconButton.filled(key: const Key('enviar'), onPressed: enviando ? null : enviar, icon: const Icon(Icons.send)),
            ]),
          ),
        ),
      ]),
    );
  }
}
