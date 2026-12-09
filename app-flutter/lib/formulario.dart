// Formulario reutilizable: se describe con una lista de campos y se envía con la función `guardar`.
import 'package:flutter/material.dart';
import 'api.dart';
import 'comun.dart';

enum Tipo { texto, multilinea, numero, fecha, hora, seleccion, correo, telefono, clave, seccion }

class CampoForm {
  const CampoForm(
    this.clave,
    this.etiqueta, {
    this.tipo = Tipo.texto,
    this.requerido = false,
    this.opciones = const [],
    this.ayuda,
    this.inicial,
    this.max,
  });

  /// Subtítulo que separa grupos de campos.
  const CampoForm.seccion(String texto)
      : clave = '',
        etiqueta = texto,
        tipo = Tipo.seccion,
        requerido = false,
        opciones = const [],
        ayuda = null,
        inicial = null,
        max = null;

  final String clave, etiqueta;
  final Tipo tipo;
  final bool requerido;
  final List<(Object, String)> opciones; // (valor que se envía, texto que se ve)
  final String? ayuda;
  final Object? inicial;
  final int? max;
}

/// Abre el formulario; devuelve true si se guardó.
Future<bool> abrirFormulario(
  BuildContext context, {
  required String titulo,
  required List<CampoForm> campos,
  required Future<void> Function(Map<String, dynamic> datos) guardar,
  String textoBoton = 'Guardar',
  String? nota,
}) async {
  final r = await Navigator.of(context).push<bool>(MaterialPageRoute(
    builder: (_) => PantallaFormulario(titulo: titulo, campos: campos, guardar: guardar, textoBoton: textoBoton, nota: nota),
  ));
  return r == true;
}

class PantallaFormulario extends StatefulWidget {
  const PantallaFormulario({super.key, required this.titulo, required this.campos, required this.guardar, this.textoBoton = 'Guardar', this.nota});
  final String titulo, textoBoton;
  final String? nota;
  final List<CampoForm> campos;
  final Future<void> Function(Map<String, dynamic> datos) guardar;
  @override
  State<PantallaFormulario> createState() => _PantallaFormularioState();
}

class _PantallaFormularioState extends State<PantallaFormulario> {
  final controles = <String, TextEditingController>{};
  final valores = <String, Object?>{}; // fecha, hora y selección
  bool guardando = false;
  String? error;

  @override
  void initState() {
    super.initState();
    for (final c in widget.campos) {
      if (c.tipo == Tipo.seccion) continue;
      switch (c.tipo) {
        case Tipo.fecha || Tipo.hora || Tipo.seleccion:
          valores[c.clave] = c.inicial == null || '${c.inicial}'.isEmpty ? null : c.inicial;
        default:
          controles[c.clave] = TextEditingController(text: c.inicial == null ? '' : '${c.inicial}');
      }
    }
  }

  @override
  void dispose() {
    for (final c in controles.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> enviar() async {
    final datos = <String, dynamic>{};
    for (final c in widget.campos) {
      if (c.tipo == Tipo.seccion) continue;
      Object? v;
      if (controles.containsKey(c.clave)) {
        final t = controles[c.clave]!.text.trim();
        v = t.isEmpty ? null : t;
        if (v != null && c.tipo == Tipo.numero) {
          v = num.tryParse('$v'.replaceAll(',', '.'));
          if (v == null) return setState(() => error = '«${c.etiqueta}» debe ser un número');
        }
      } else {
        v = valores[c.clave];
      }
      if (c.requerido && v == null) return setState(() => error = '«${c.etiqueta}» es obligatorio');
      datos[c.clave] = v;
    }
    setState(() {
      guardando = true;
      error = null;
    });
    try {
      await widget.guardar(datos);
      if (mounted) Navigator.pop(context, true);
    } on ErrorApi catch (e) {
      if (mounted) {
        setState(() {
          guardando = false;
          error = e.mensaje;
        });
      }
    }
  }

  Widget campo(CampoForm c) {
    final etiqueta = c.requerido ? '${c.etiqueta} *' : c.etiqueta;
    final llave = Key('campo-${c.clave}');
    switch (c.tipo) {
      case Tipo.seccion:
        return Padding(
          padding: const EdgeInsets.only(top: 14, bottom: 6),
          child: Text(c.etiqueta.toUpperCase(), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, letterSpacing: .8, color: azulOscuro)),
        );
      case Tipo.fecha:
        final v = valores[c.clave] as String?;
        return _Selector(
          llave: llave, etiqueta: etiqueta, texto: v == null ? null : fechaCorta(v), ayuda: c.ayuda, icono: Icons.calendar_month,
          alLimpiar: c.requerido || v == null ? null : () => setState(() => valores[c.clave] = null),
          alTocar: () async {
            final base = DateTime.tryParse(v ?? '') ?? DateTime.now();
            final d = await showDatePicker(context: context, initialDate: base, firstDate: DateTime(1900), lastDate: DateTime(2100));
            if (d != null) setState(() => valores[c.clave] = isoDia(d));
          },
        );
      case Tipo.hora:
        final v = valores[c.clave] as String?;
        return _Selector(
          llave: llave, etiqueta: etiqueta, texto: v, ayuda: c.ayuda, icono: Icons.schedule,
          alLimpiar: c.requerido || v == null ? null : () => setState(() => valores[c.clave] = null),
          alTocar: () async {
            final h = (v ?? '08:00').split(':');
            final t = await showTimePicker(context: context, initialTime: TimeOfDay(hour: int.tryParse(h[0]) ?? 8, minute: int.tryParse(h[1]) ?? 0));
            if (t != null && mounted) setState(() => valores[c.clave] = '${'${t.hour}'.padLeft(2, '0')}:${'${t.minute}'.padLeft(2, '0')}');
          },
        );
      case Tipo.seleccion:
        return DropdownButtonFormField<Object?>(
          key: llave,
          value: valores[c.clave],
          isExpanded: true,
          decoration: InputDecoration(labelText: etiqueta, helperText: c.ayuda),
          items: [
            if (!c.requerido) const DropdownMenuItem<Object?>(value: null, child: Text('—')),
            for (final o in c.opciones) DropdownMenuItem<Object?>(value: o.$1, child: Text(o.$2)),
          ],
          onChanged: (v) => setState(() => valores[c.clave] = v),
        );
      default:
        return TextField(
          key: llave,
          controller: controles[c.clave],
          obscureText: c.tipo == Tipo.clave,
          keyboardType: switch (c.tipo) {
            Tipo.numero => const TextInputType.numberWithOptions(decimal: true),
            Tipo.correo => TextInputType.emailAddress,
            Tipo.telefono => TextInputType.phone,
            Tipo.multilinea => TextInputType.multiline,
            _ => TextInputType.text,
          },
          autocorrect: c.tipo != Tipo.correo && c.tipo != Tipo.clave,
          minLines: c.tipo == Tipo.multilinea ? 3 : 1,
          maxLines: c.tipo == Tipo.multilinea ? 8 : 1,
          maxLength: c.max,
          decoration: InputDecoration(labelText: etiqueta, helperText: c.ayuda, counterText: ''),
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.titulo)),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 40), children: [
        if (widget.nota != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(widget.nota!)),
        for (final c in widget.campos)
          Padding(padding: EdgeInsets.only(bottom: c.tipo == Tipo.seccion ? 0 : 12), child: campo(c)),
      ]),
      bottomNavigationBar: barraGuardar(
        error: error,
        llaveError: const Key('error-form'),
        boton: FilledButton(key: const Key('guardar-form'), onPressed: guardando ? null : enviar, child: Text(guardando ? 'Guardando…' : widget.textoBoton)),
      ),
    );
  }
}

class _Selector extends StatelessWidget {
  const _Selector({required this.llave, required this.etiqueta, required this.texto, required this.alTocar, required this.icono, this.ayuda, this.alLimpiar});
  final Key llave;
  final String etiqueta;
  final String? texto, ayuda;
  final VoidCallback alTocar;
  final VoidCallback? alLimpiar;
  final IconData icono;
  @override
  Widget build(BuildContext context) => InkWell(
        key: llave,
        borderRadius: BorderRadius.circular(14),
        onTap: alTocar,
        child: InputDecorator(
          decoration: InputDecoration(
            labelText: etiqueta,
            helperText: ayuda,
            suffixIcon: alLimpiar == null ? Icon(icono) : IconButton(icon: const Icon(Icons.clear), onPressed: alLimpiar),
          ),
          child: Text(texto ?? 'Elegir…', style: TextStyle(color: texto == null ? Theme.of(context).hintColor : null)),
        ),
      );
}
