// Entra con cada rol del personal y comprueba que cada uno ve lo suyo sin errores.
// Solo lee. Necesita la API con EXIGIR_CAMBIO_PASSWORD=0 y las cuentas de ejemplo:
//   flutter test integration_test/roles_test.dart --dart-define=CLAVE=...
import 'package:clinnova_movil/main.dart' as app;
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

const clave = String.fromEnvironment('CLAVE');

// correo, ¿mensajes?, ¿agenda citas?, ¿escribe consultas?, ¿ve historial?
const roles = [
  ('carlos.lopez@clinnova.hn', true, true, true, true),
  ('laura.mejia@clinnova.hn', true, true, false, true),
  ('recepcion@clinnova.hn', true, true, false, false),
  ('laboratorio@clinnova.hn', false, false, false, false),
];

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('cada rol ve lo suyo', (t) async {
    Future<void> esperar(Finder f, String que) async {
      for (var i = 0; i < 80; i++) {
        await t.pump(const Duration(milliseconds: 200));
        if (f.evaluate().isNotEmpty) {
          await t.pump(const Duration(milliseconds: 600));
          return;
        }
      }
      fail('No apareció: $que');
    }

    Future<void> tocar(Finder f, String que) async {
      await esperar(f, que);
      await t.tap(f.first);
      await t.pump(const Duration(milliseconds: 700));
    }

    Finder pestana(String nombre) => find.descendant(of: find.byType(NavigationBar), matching: find.text(nombre));
    void sinErrores(String donde) {
      expect(find.byIcon(Icons.cloud_off_outlined), findsNothing, reason: 'error de carga en $donde');
      expect(find.textContaining('permiso'), findsNothing, reason: 'pantalla sin permiso en $donde');
    }

    app.main();
    for (final (correo, mensajes, citas, consultas, historial) in roles) {
      await esperar(find.byKey(const Key('correo')), 'acceso');
      await t.enterText(find.byKey(const Key('correo')), correo);
      await t.enterText(find.byKey(const Key('clave')), clave);
      FocusManager.instance.primaryFocus?.unfocus();
      await tocar(find.byKey(const Key('entrar')), 'botón de entrar');
      await esperar(find.text('Siguiente paciente'), 'inicio de $correo');
      sinErrores('inicio de $correo');
      expect(pestana('Mensajes'), mensajes ? findsOneWidget : findsNothing, reason: correo);

      await tocar(pestana('Agenda'), 'agenda');
      await esperar(find.byType(ListTile), 'citas de $correo');
      sinErrores('agenda de $correo');
      expect(find.byKey(const Key('nuevaCita')), citas ? findsOneWidget : findsNothing, reason: correo);

      await tocar(pestana('Pacientes'), 'pacientes');
      await tocar(find.text('María López'), 'María López');
      await esperar(find.textContaining('Penicilina'), 'expediente de $correo');
      sinErrores('expediente de $correo');
      expect(find.byKey(const Key('nuevaNota')), consultas ? findsOneWidget : findsNothing, reason: correo);
      expect(find.byKey(const Key('mensaje')), mensajes ? findsOneWidget : findsNothing, reason: correo);
      if (historial) {
        await t.scrollUntilVisible(find.text('Historial clínico'), 200, scrollable: find.byType(Scrollable).last);
      } else {
        expect(find.text('Historial clínico'), findsNothing, reason: correo);
      }
      await tocar(find.byType(BackButton), 'volver');

      if (mensajes) {
        await tocar(pestana('Mensajes'), 'mensajes');
        await esperar(find.byType(ListTile), 'conversaciones de $correo');
        sinErrores('mensajes de $correo');
      }
      await tocar(pestana('Perfil'), 'perfil');
      await esperar(find.text(correo), 'perfil de $correo');
      await t.scrollUntilVisible(find.byKey(const Key('salir')), 200, scrollable: find.byType(Scrollable).last);
      await tocar(find.byKey(const Key('salir')), 'cerrar sesión');
    }
  });
}
