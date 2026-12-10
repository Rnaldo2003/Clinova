// Colores, formatos y piezas que usan varias pantallas.
import 'dart:async';
import 'package:flutter/material.dart';
import 'api.dart';

const azul = Color(0xFF1693F7);
const azulOscuro = Color(0xFF0F72B8);
const verde = Color(0xFF16A34A);
const ambar = Color(0xFFD97706);
const rojo = Color(0xFFDC2626);
const morado = Color(0xFF7C3AED);

ThemeData tema(Brightness brillo) {
  final oscuro = brillo == Brightness.dark;
  final colores = ColorScheme.fromSeed(seedColor: azul, brightness: brillo).copyWith(
    primary: oscuro ? const Color(0xFF6CBCF5) : azulOscuro,
    surface: oscuro ? const Color(0xFF111A24) : const Color(0xFFEEF5FC),
  );
  return ThemeData(
    useMaterial3: true,
    colorScheme: colores,
    scaffoldBackgroundColor: colores.surface,
    appBarTheme: AppBarTheme(backgroundColor: colores.surface, centerTitle: false, scrolledUnderElevation: 0),
    cardTheme: CardThemeData(
      elevation: 0,
      color: oscuro ? const Color(0xFF1B2735) : Colors.white,
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 5),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: oscuro ? const Color(0xFF1B2735) : Colors.white,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide.none),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(0, 48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    ),
  );
}

const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const diasSemana = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

String isoDia(DateTime d) => '${d.year}-${'${d.month}'.padLeft(2, '0')}-${'${d.day}'.padLeft(2, '0')}';

String fechaCorta(Object? v) {
  final d = DateTime.tryParse('${v ?? ''}'.replaceFirst(' ', 'T'));
  return d == null ? '—' : '${d.day} ${meses[d.month - 1]} ${d.year}';
}

String horaCorta(Object? v) {
  final s = '${v ?? ''}';
  return s.length >= 5 ? s.substring(0, 5) : s;
}

String iniciales(String nombre) =>
    nombre.split(' ').where((p) => p.isNotEmpty).take(2).map((p) => p.substring(0, 1).toUpperCase()).join();

String textoEstado(String e) => e == 'No asistio' ? 'No asistió' : e;

Color colorEstado(String e) => switch (e) {
      'Confirmada' => azulOscuro,
      'En espera' => ambar,
      'En consulta' => morado,
      'Atendida' => verde,
      'Cancelada' || 'No asistio' => rojo,
      _ => const Color(0xFF64748B),
    };

class Etiqueta extends StatelessWidget {
  const Etiqueta(this.texto, this.color, {super.key});
  final String texto;
  final Color color;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(color: color.withValues(alpha: .14), borderRadius: BorderRadius.circular(20)),
        child: Text(texto, style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w700)),
      );
}

class Avatar extends StatelessWidget {
  const Avatar(this.nombre, {super.key, this.radio = 22});
  final String nombre;
  final double radio;
  static const _colores = [azulOscuro, verde, ambar, morado, rojo];
  @override
  Widget build(BuildContext context) {
    final color = _colores[nombre.codeUnits.fold(0, (a, c) => a + c) % _colores.length];
    return CircleAvatar(
      radius: radio,
      backgroundColor: color.withValues(alpha: .15),
      child: Text(iniciales(nombre), style: TextStyle(color: color, fontWeight: FontWeight.w800, fontSize: radio * .7)),
    );
  }
}

class Titulo extends StatelessWidget {
  const Titulo(this.texto, {super.key});
  final String texto;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 6),
        child: Text(texto, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
      );
}

class Vacio extends StatelessWidget {
  const Vacio(this.texto, {super.key, this.icono = Icons.inbox_outlined});
  final String texto;
  final IconData icono;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.all(28),
        child: Column(children: [
          Icon(icono, size: 38, color: Theme.of(context).hintColor),
          const SizedBox(height: 8),
          Text(texto, textAlign: TextAlign.center, style: TextStyle(color: Theme.of(context).hintColor)),
        ]),
      );
}

/// Barra fija al pie de un formulario: el botón de guardar siempre queda a la vista.
Widget barraGuardar({String? error, Key? llaveError, required Widget boton}) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 6, 16, 10),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(error, key: llaveError, style: const TextStyle(color: rojo))),
          boton,
        ]),
      ),
    );

void avisar(BuildContext context, String texto, {bool error = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(texto), backgroundColor: error ? rojo : verde, behavior: SnackBarBehavior.floating));
}

/// "hace 5 min", "hace 2 h" o la fecha.
String haceCuanto(Object? v) {
  final d = DateTime.tryParse('${v ?? ''}')?.toLocal();
  if (d == null) return '';
  final dif = DateTime.now().difference(d);
  if (dif.inMinutes < 1) return 'ahora';
  if (dif.inMinutes < 60) return 'hace ${dif.inMinutes} min';
  if (dif.inHours < 24) return 'hace ${dif.inHours} h';
  return fechaCorta(d.toIso8601String());
}

/// Pide datos a la API y muestra "cargando", el error o el contenido.
/// Deslizar hacia abajo vuelve a pedirlos; con [cada] además se actualiza solo.
class Cargador<T> extends StatefulWidget {
  const Cargador({super.key, required this.pedir, required this.construir, this.cada});
  final Duration? cada;
  final Future<T> Function() pedir;
  final List<Widget> Function(BuildContext context, T datos, VoidCallback recargar) construir;
  @override
  State<Cargador<T>> createState() => _CargadorState<T>();
}

class _CargadorState<T> extends State<Cargador<T>> {
  T? datos;
  String? error;
  Timer? reloj;

  @override
  void initState() {
    super.initState();
    recargar();
    if (widget.cada != null) {
      reloj = Timer.periodic(widget.cada!, (_) {
        // solo si la pantalla está a la vista
        if (mounted && (ModalRoute.of(context)?.isCurrent ?? true)) recargar();
      });
    }
  }

  @override
  void dispose() {
    reloj?.cancel();
    super.dispose();
  }

  Future<void> recargar() async {
    try {
      final r = await widget.pedir();
      if (mounted) setState(() { datos = r; error = null; });
    } on ErrorApi catch (e) {
      if (mounted) setState(() => error = e.mensaje);
    } catch (_) {
      // Respuesta con un formato inesperado: mejor un mensaje que la rueda girando para siempre
      if (mounted) setState(() => error = 'No se pudieron mostrar los datos. Desliza hacia abajo para reintentar.');
    }
  }

  @override
  Widget build(BuildContext context) {
    if (datos == null && error == null) return const Center(child: CircularProgressIndicator());
    return RefreshIndicator(
      onRefresh: recargar,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.only(bottom: 90),
        children: datos == null
            ? [
                Vacio(error!, icono: Icons.cloud_off_outlined),
                Center(child: FilledButton(onPressed: recargar, child: const Text('Reintentar'))),
              ]
            : widget.construir(context, datos as T, recargar),
      ),
    );
  }
}

/// Abre una pantalla y espera a que se cierre.
Future<void> abrir(BuildContext context, Widget pantalla) =>
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => pantalla));
