// Clinnova Móvil: aplicación Android del personal de la clínica.
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'api.dart';
import 'comun.dart';
import 'pantallas/acceso.dart';
import 'pantallas/principal.dart';

/// Modo oscuro (se cambia en Perfil).
final modoOscuro = ValueNotifier<bool>(false);
final navegador = GlobalKey<NavigatorState>();

void main() => runApp(const Clinnova());

class Clinnova extends StatelessWidget {
  const Clinnova({super.key});

  @override
  Widget build(BuildContext context) {
    sesion.alVencer = () {
      sesion.salir();
      navegador.currentState?.pushAndRemoveUntil(MaterialPageRoute(builder: (_) => const Raiz()), (_) => false);
    };
    return ValueListenableBuilder<bool>(
      valueListenable: modoOscuro,
      builder: (_, oscuro, _) => MaterialApp(
        title: 'Clinnova',
        debugShowCheckedModeBanner: false,
        navigatorKey: navegador,
        theme: tema(Brightness.light),
        darkTheme: tema(Brightness.dark),
        themeMode: oscuro ? ThemeMode.dark : ThemeMode.light,
        locale: const Locale('es'),
        supportedLocales: const [Locale('es')],
        localizationsDelegates: GlobalMaterialLocalizations.delegates,
        home: const Raiz(),
      ),
    );
  }
}

/// Decide qué se ve: acceso, cambio obligatorio de contraseña o la aplicación.
class Raiz extends StatefulWidget {
  const Raiz({super.key});
  @override
  State<Raiz> createState() => _RaizState();
}

class _RaizState extends State<Raiz> {
  void actualizar() => setState(() {});

  @override
  Widget build(BuildContext context) {
    if (sesion.token == null) return PantallaAcceso(alEntrar: actualizar);
    if (sesion.debeCambiarClave) return PantallaClave(obligatoria: true, alTerminar: actualizar);
    return PantallaPrincipal(alSalir: () {
      sesion.salir();
      actualizar();
    });
  }
}
