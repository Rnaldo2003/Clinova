// Documentos: subir con el formulario, verlos en el expediente, descargarlos y eliminarlos (usa una base de PRUEBA).
//   flutter test integration_test/archivos_test.dart --dart-define=CLAVE=...  (API con EXIGIR_CAMBIO_PASSWORD=0)
// Con ACCION=llamar o ACCION=abrir deja la app tocando el botón y se detiene, para ver qué abrió el teléfono.
import 'dart:convert';
import 'package:clinnova_movil/api.dart';
import 'package:clinnova_movil/main.dart' as app;
import 'package:clinnova_movil/pantallas/documentos.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

const clave = String.fromEnvironment('CLAVE');
const correo = String.fromEnvironment('CORREO', defaultValue: 'admin@clinnova.hn');
const accion = String.fromEnvironment('ACCION');

// Un PNG de 1x1 píxel
final png = base64Decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('documentos y llamada', (t) async {
    Future<void> esperar(Finder f, String que) async {
      for (var i = 0; i < 100; i++) {
        await t.pump(const Duration(milliseconds: 200));
        if (f.evaluate().isNotEmpty) {
          await t.pump(const Duration(milliseconds: 500));
          return;
        }
      }
      fail('No apareció: $que. En pantalla: ${t.widgetList<Text>(find.byType(Text)).map((x) => x.data).whereType<String>().take(40).join(' | ')}');
    }

    Future<void> tocar(Finder f, String que) async {
      await esperar(f, que);
      await t.ensureVisible(f.first);
      await t.pump(const Duration(milliseconds: 300));
      await t.tap(f.first);
      await t.pump(const Duration(milliseconds: 700));
    }

    Future<void> escribir(String llave, String texto) async {
      final f = find.byKey(Key(llave));
      await esperar(f, 'campo $llave');
      await t.enterText(f, texto);
      await t.pump(const Duration(milliseconds: 200));
      FocusManager.instance.primaryFocus?.unfocus();
      await t.pump(const Duration(milliseconds: 300));
    }

    Finder pestana(String nombre) => find.descendant(of: find.byType(NavigationBar), matching: find.text(nombre));
    Finder tab(String nombre) => find.descendant(of: find.byType(TabBar), matching: find.text(nombre));

    app.main();
    await escribir('correo', correo);
    await escribir('clave', clave);
    await tocar(find.byKey(const Key('entrar')), 'entrar');
    await esperar(find.text('Siguiente paciente'), 'inicio');

    if (accion == 'llamar') {
      await tocar(pestana('Pacientes'), 'pacientes');
      await tocar(find.text('María López'), 'María López');
      await tocar(find.byKey(const Key('llamar')), 'botón de llamar');
      await t.pump(const Duration(seconds: 3));
      return;
    }

    // Subir con el formulario (el selector de archivos del teléfono se sustituye por un archivo de prueba)
    app.navegador.currentState!.push(MaterialPageRoute(builder: (_) => FormDocumento(2, 'María López', archivo: (nombre: 'prueba.png', bytes: png))));
    await esperar(find.byKey(const Key('subirDoc')), 'formulario de documento');
    await tocar(find.byKey(const Key('subirDoc')), 'subir sin título');
    await esperar(find.text('Escribe un título'), 'validación del título');
    await escribir('tituloDoc', 'Documento de la app');
    await tocar(find.byKey(const Key('subirDoc')), 'subir');
    await esperar(find.text('Siguiente paciente'), 'volver al inicio tras subir');

    await tocar(pestana('Pacientes'), 'pacientes');
    await tocar(find.text('María López'), 'María López');
    await tocar(tab('Documentos'), 'pestaña documentos');
    await esperar(find.text('Documento de la app'), 'el documento en la lista');

    // Se descarga igual a lo que se subió
    final docs = await sesion.lista('/documentos?paciente_id=2');
    final d = docs.firstWhere((x) => x['titulo'] == 'Documento de la app');
    final (bytes, mime) = await sesion.descargar('/documentos/${d['id']}/archivo');
    expect(mime, 'image/png');
    expect(bytes, png);

    if (accion == 'abrir') {
      await tocar(find.byKey(Key('documento-${d['id']}')), 'abrir el documento');
      await t.pump(const Duration(seconds: 4));
      return;
    }

    // Eliminar
    await tocar(find.byKey(Key('borrar-documento-${d['id']}')), 'eliminar');
    await tocar(find.text('Eliminar').last, 'confirmar');
    await esperar(find.text('Documento eliminado'), 'aviso de eliminado');
    await t.pump(const Duration(seconds: 1));
    expect(find.text('Documento de la app'), findsNothing);
    expect((await sesion.lista('/documentos?paciente_id=2')).any((x) => x['id'] == d['id']), false);
  });
}
