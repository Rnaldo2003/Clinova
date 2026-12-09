// Recorre la aplicación en un emulador o teléfono contra la API local.
// Usa una base de PRUEBA: crea una cita, una consulta y un mensaje, y cambia la contraseña.
// Antes debe existir un seguimiento de hoy llamado "Control creado en la web" y una cita de hoy
// con motivo "Creada en la web" (comprueban que lo hecho en la web llega a la app), y un mensaje
// administrativo del paciente "Escribo desde el portal".
//   flutter test integration_test --dart-define=CORREO=... --dart-define=CLAVE=... --dart-define=NUEVA=...
import 'package:clinnova_movil/main.dart' as app;
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

const correo = String.fromEnvironment('CORREO');
const clave = String.fromEnvironment('CLAVE');
const nueva = String.fromEnvironment('NUEVA');

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('recorrido completo', (t) async {
    // Espera a que aparezca algo (hay llamadas a la API de por medio)
    Future<void> esperar(Finder f, [String? que]) async {
      for (var i = 0; i < 100; i++) {
        await t.pump(const Duration(milliseconds: 200));
        if (f.evaluate().isNotEmpty) {
          await t.pump(const Duration(milliseconds: 500));
          return;
        }
      }
      fail('No apareció: ${que ?? f.toString()}');
    }

    Future<void> tocar(Finder f) async {
      await esperar(f);
      await t.ensureVisible(f.first);
      await t.pump(const Duration(milliseconds: 300));
      await t.tap(f.first);
      await t.pump(const Duration(milliseconds: 600));
    }

    Future<void> escribir(String llave, String texto) async {
      final f = find.byKey(Key(llave));
      await esperar(f);
      await t.ensureVisible(f);
      await t.enterText(f, texto);
      await t.pump(const Duration(milliseconds: 200));
    }

    Future<void> volver() async {
      FocusManager.instance.primaryFocus?.unfocus();
      await t.pump(const Duration(milliseconds: 300));
      await tocar(find.byType(BackButton));
      await t.pump(const Duration(milliseconds: 600));
    }

    Finder pestana(String nombre) => find.descendant(of: find.byType(NavigationBar), matching: find.text(nombre));

    app.main();
    await escribir('correo', correo);
    await escribir('clave', 'mala-clave-1');
    await tocar(find.byKey(const Key('entrar')));
    await esperar(find.textContaining('Credenciales'), 'error de acceso');
    await escribir('clave', clave);
    await tocar(find.byKey(const Key('entrar')));

    // Cambio obligatorio de la contraseña de prueba
    await esperar(find.textContaining('temporal o fácil'), 'cambio obligatorio');
    await escribir('actual', clave);
    await escribir('nueva', 'abc');
    await escribir('repetir', 'abc');
    await tocar(find.byKey(const Key('guardarClave')));
    await esperar(find.textContaining('8 caracteres'), 'rechazo de clave débil');
    await escribir('nueva', nueva);
    await escribir('repetir', nueva);
    await tocar(find.byKey(const Key('guardarClave')));
    await esperar(find.text('Siguiente paciente'), 'inicio');

    // Lo creado en la web se ve en la app, y se puede marcar como hecho
    await esperar(find.textContaining('Control creado en la web'), 'seguimiento creado en la web');
    await tocar(find.widgetWithText(TextButton, 'Hecho'));
    await esperar(find.text('Seguimiento hecho'));
    await tocar(pestana('Agenda'));
    await esperar(find.byType(ListTile), 'las citas de hoy');
    await t.scrollUntilVisible(find.text('16:00'), 250, scrollable: find.byType(Scrollable).last);
    await tocar(find.text('16:00'));
    await esperar(find.text('Creada en la web'), 'cita creada en la web');
    await volver();
    await tocar(pestana('Inicio'));

    await tocar(find.byKey(const Key('avisos')));
    await esperar(find.text('Notificaciones'));
    // Tocar el aviso de un mensaje abre la conversación
    await esperar(find.textContaining('Nuevo mensaje de'), 'un aviso de mensaje');
    await tocar(find.textContaining('Nuevo mensaje de'));
    await esperar(find.byKey(const Key('texto')), 'la conversación del aviso');
    await esperar(find.text('Escribo desde el portal'), 'el mensaje del paciente');
    await volver();
    await volver();

    // Agenda y cita nueva en un horario libre
    await tocar(pestana('Agenda'));
    await tocar(find.byKey(const Key('nuevaCita')));
    await tocar(find.byKey(const Key('elegir-paciente')));
    await escribir('buscar-paciente', 'Luis');
    await tocar(find.text('Luis Herrera'));
    await tocar(find.byKey(const Key('fechaCita')));
    final manana = DateTime.now().add(const Duration(days: 2));
    final dia = manana.weekday == DateTime.sunday ? manana.add(const Duration(days: 1)) : manana;
    if (dia.month != DateTime.now().month) await tocar(find.byIcon(Icons.chevron_right));
    await tocar(find.text('${dia.day}'));
    await tocar(find.text('ACEPTAR').evaluate().isNotEmpty ? find.text('ACEPTAR') : find.text('Aceptar'));
    await tocar(find.byWidgetPredicate((w) => w.key is ValueKey<String> && (w.key as ValueKey<String>).value.startsWith('hora-')));
    await escribir('motivo', 'Cita desde la app');
    FocusManager.instance.primaryFocus?.unfocus();
    await tocar(find.byKey(const Key('agendar')));
    await esperar(find.text('Luis Herrera'), 'la cita en la agenda');

    await tocar(find.text('Luis Herrera'));
    await tocar(find.byKey(const Key('estado-Confirmada')));
    await esperar(find.text('Estado actualizado'));
    await volver();

    // Expediente, consulta y mensaje
    await tocar(pestana('Pacientes'));
    await escribir('buscar', 'maria');
    await tocar(find.text('María López'));
    await esperar(find.textContaining('Penicilina'), 'alergias');
    await tocar(find.byKey(const Key('nuevaNota')));
    await escribir('notaMotivo', 'Control desde la app');
    await escribir('notaDiagnostico', 'Diagnóstico desde la app');
    FocusManager.instance.primaryFocus?.unfocus();
    await tocar(find.byKey(const Key('guardarNota')));
    await esperar(find.byKey(const Key('nuevaNota')), 'el expediente tras guardar');
    await tocar(find.text('Consultas'));
    await esperar(find.text('Diagnóstico desde la app'), 'la consulta en el historial');
    await tocar(find.text('Resumen'));

    await tocar(find.byKey(const Key('mensaje')));
    // Una respuesta rápida llena la caja, sin enviarse sola
    await tocar(find.text('Con gusto, ya lo revisamos.'));
    expect(t.widget<TextField>(find.byKey(const Key('texto'))).controller!.text, 'Con gusto, ya lo revisamos.');
    await escribir('texto', 'Mensaje desde la app');
    await tocar(find.byKey(const Key('enviar')));
    await esperar(find.text('Mensaje desde la app'), 'el mensaje en el chat');
    await volver();
    await volver();

    await tocar(pestana('Mensajes'));
    await esperar(find.textContaining('Mensaje desde la app'), 'la conversación');

    await tocar(pestana('Más'));
    await tocar(find.byKey(const Key('abrirPerfil')));
    await tocar(find.text('Modo oscuro'));
    await tocar(find.text('Modo oscuro'));
    await esperar(find.textContaining('Clínica'), 'nombre de la clínica');
    // Cambiar la contraseña desde el perfil: la sesión debe seguir
    await tocar(find.text('Cambiar contraseña'));
    await escribir('actual', nueva);
    await escribir('nueva', '${nueva}x');
    await escribir('repetir', '${nueva}x');
    await tocar(find.byKey(const Key('guardarClave')));
    await esperar(find.text('Modo oscuro'), 'vuelta al perfil');
    await volver();
    await tocar(pestana('Pacientes'));
    await esperar(find.text('María López'), 'sesión activa tras cambiar la contraseña');
    await tocar(pestana('Más'));
    await tocar(find.byKey(const Key('salir')));
    await esperar(find.byKey(const Key('entrar')), 'pantalla de acceso');
  });
}
