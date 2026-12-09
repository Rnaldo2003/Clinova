// Recorre como ADMINISTRADOR cada módulo de la app creando datos de verdad (usa una base de PRUEBA).
//   flutter test integration_test/modulos_test.dart --dart-define=CLAVE=... (API con EXIGIR_CAMBIO_PASSWORD=0)
import 'package:clinnova_movil/main.dart' as app;
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

const clave = String.fromEnvironment('CLAVE');

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('módulos del administrador', (t) async {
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

    // Lo que está más abajo en una lista no existe hasta que se desliza: se desliza hasta encontrarlo
    final vertical = find.byWidgetPredicate((w) => w is Scrollable && w.axis == Axis.vertical);
    Future<void> alcanzar(Finder f) async {
      for (var i = 0; i < 100 && f.evaluate().isEmpty; i++) {
        await t.pump(const Duration(milliseconds: 200));
      }
      if (f.evaluate().isEmpty && vertical.evaluate().isNotEmpty) {
        try {
          await t.scrollUntilVisible(f, 300, scrollable: vertical.last, maxScrolls: 40);
        } catch (_) {
          // se informa abajo
        }
      }
    }

    Future<void> tocar(Finder f, String que) async {
      await alcanzar(f);
      await esperar(f, que);
      await t.ensureVisible(f.first);
      await t.pump(const Duration(milliseconds: 300));
      await t.tap(f.first);
      await t.pump(const Duration(milliseconds: 700));
    }

    Future<void> escribir(String llave, String texto) async {
      final f = find.byKey(Key(llave));
      await alcanzar(f);
      await esperar(f, 'campo $llave');
      await t.ensureVisible(f);
      await t.enterText(f, texto);
      await t.pump(const Duration(milliseconds: 200));
    }

    Future<void> soltar() async {
      FocusManager.instance.primaryFocus?.unfocus();
      await t.pump(const Duration(milliseconds: 300));
    }

    Future<void> volver() async {
      await soltar();
      await tocar(find.byType(BackButton), 'volver');
    }

    Future<void> guardarForm() async {
      await soltar();
      await tocar(find.byKey(const Key('guardar-form')), 'guardar formulario');
    }

    // Pestañas del expediente (algunas comparten nombre con botones del resumen)
    Finder tab(String nombre) => find.descendant(of: find.byType(TabBar), matching: find.text(nombre));
    Finder pestana(String nombre) => find.descendant(of: find.byType(NavigationBar), matching: find.text(nombre));
    Future<void> modulo(String m) async {
      await tocar(pestana('Más'), 'pestaña Más');
      await t.scrollUntilVisible(find.byKey(Key('mas-$m')), 200, scrollable: find.byType(Scrollable).last);
      await tocar(find.byKey(Key('mas-$m')), 'módulo $m');
    }

    Future<void> elegirPacienteLista(String buscar, String nombre) async {
      await tocar(find.byKey(const Key('elegir-paciente')), 'elegir paciente');
      await escribir('buscar-paciente', buscar);
      await tocar(find.text(nombre), nombre);
    }

    app.main();
    await escribir('correo', 'admin@clinnova.hn');
    await escribir('clave', clave);
    await soltar();
    await tocar(find.byKey(const Key('entrar')), 'entrar');
    await esperar(find.text('Siguiente paciente'), 'inicio');

    /* ---- Paciente nuevo ---- */
    await tocar(pestana('Pacientes'), 'pacientes');
    await tocar(find.byKey(const Key('nuevoPaciente')), 'nuevo paciente');
    await tocar(find.byKey(const Key('guardar-form')), 'guardar vacío');
    await esperar(find.textContaining('obligatorio'), 'validación del formulario');
    await escribir('campo-nombres', 'Pablo');
    await escribir('campo-apellidos', 'Móvil Prueba');
    await escribir('campo-telefono', '+504 9988-7766');
    await escribir('campo-alergias', 'Mariscos');
    await guardarForm();
    await esperar(find.byKey(const Key('buscar')), 'lista de pacientes');
    await escribir('buscar', 'Pablo');
    await tocar(find.text('Pablo Móvil Prueba'), 'el paciente nuevo');
    await esperar(find.textContaining('Mariscos'), 'alergias del paciente');

    // Editar
    await tocar(find.byKey(const Key('editarPaciente')), 'editar paciente');
    await escribir('campo-direccion', 'Colonia Prueba');
    await guardarForm();
    await esperar(find.text('Colonia Prueba'), 'la dirección editada');

    // Signos
    await tocar(find.byKey(const Key('signos')), 'signos');
    await escribir('campo-presion_sistolica', '118');
    await escribir('campo-presion_diastolica', '76');
    await escribir('campo-temperatura_c', '36.8');
    await guardarForm();
    await tocar(tab('Signos'), 'pestaña signos');
    await esperar(find.textContaining('PA 118/76'), 'signos guardados');
    await tocar(tab('Resumen'), 'resumen');

    /* ---- Consulta completa con plantilla, receta y control ---- */
    await tocar(find.byKey(const Key('nuevaNota')), 'nueva consulta');
    await tocar(find.byKey(const Key('plantilla')), 'plantillas');
    await tocar(find.textContaining('Control de presión').last, 'plantilla de presión');
    await esperar(find.text('Losartán'), 'medicamento de la plantilla');
    expect(find.text('Hipertensión esencial'), findsOneWidget);
    await escribir('notaMotivo', 'Control de la app');
    await soltar();
    await tocar(find.byKey(const Key('guardarNota')), 'guardar consulta');
    await esperar(find.byKey(const Key('nuevaNota')), 'expediente');
    await tocar(tab('Consultas'), 'pestaña consultas');
    await tocar(find.textContaining('Hipertensión esencial'), 'la consulta');
    await esperar(find.text('Recetas de esta consulta'), 'detalle de consulta');
    await esperar(find.textContaining('Losartán'), 'la receta de la consulta');
    await tocar(find.byKey(const Key('editarConsulta')), 'editar consulta');
    await escribir('campo-cie10', 'I10');
    await guardarForm();
    await esperar(find.textContaining('I10'), 'consulta editada');
    await volver();
    await tocar(tab('Recetas'), 'pestaña recetas');
    await tocar(find.textContaining('Losartán'), 'la receta');
    await tocar(find.byKey(const Key('repetirReceta')), 'repetir receta');
    await esperar(find.byKey(const Key('guardarReceta')), 'formulario de receta');
    await soltar();
    await tocar(find.byKey(const Key('guardarReceta')), 'guardar receta repetida');
    await esperar(find.byKey(const Key('repetirReceta')), 'detalle de receta');
    await volver();
    await tocar(tab('Resumen'), 'resumen');

    /* ---- Laboratorio: pedir, cargar resultados y revisar ---- */
    await tocar(find.byKey(const Key('pedirLab')), 'pedir laboratorio');
    await tocar(find.byKey(const Key('estudio-Glucosa en ayunas')), 'estudio');
    await soltar();
    await tocar(find.byKey(const Key('pedirEstudios')), 'pedir estudios');
    await esperar(find.byKey(const Key('nuevaNota')), 'expediente tras pedir');
    await tocar(tab('Laboratorio'), 'pestaña laboratorio');
    await tocar(find.text('Glucosa en ayunas'), 'la orden');
    await tocar(find.byKey(const Key('empezarOrden')), 'empezar');
    await tocar(find.byKey(const Key('cargarResultados')), 'cargar resultados');
    await escribir('res-valor-0', '92');
    await soltar();
    await tocar(find.byKey(const Key('finalizarResultados')), 'finalizar');
    await esperar(find.byKey(const Key('revisarOrden')), 'revisar');
    await tocar(find.byKey(const Key('revisarOrden')), 'marcar como revisada');
    await esperar(find.text('Revisada'), 'orden revisada');
    await volver();
    await tocar(tab('Resumen'), 'resumen');

    /* ---- Seguimiento, constancia y cobro desde el expediente ---- */
    await tocar(find.byKey(const Key('nuevoSeg')), 'nuevo seguimiento');
    await escribir('campo-descripcion', 'Revisar presión');
    await guardarForm();
    await tocar(tab('Seguimientos'), 'pestaña seguimientos');
    await esperar(find.text('Revisar presión'), 'el seguimiento');
    await tocar(tab('Constancias'), 'pestaña constancias');
    await tocar(find.text('Referencia'), 'nueva referencia');
    await escribir('campo-especialidad_destino', 'Cardiología');
    await escribir('campo-motivo', 'Valoración');
    await tocar(find.byKey(const Key('campo-medico_id')), 'médico que firma');
    await tocar(find.textContaining('Carlos').last, 'médico');
    await guardarForm();
    await esperar(find.text('Referencia a Cardiología'), 'la referencia');
    await tocar(tab('Resumen'), 'resumen');
    await tocar(find.byKey(const Key('cobrar')), 'cobrar');
    await escribir('conceptoCobro', 'Consulta de prueba');
    await escribir('totalCobro', '600');
    await escribir('abonoCobro', '200');
    await soltar();
    await tocar(find.byKey(const Key('guardarCobro')), 'guardar cobro');
    await esperar(find.byKey(const Key('nuevaNota')), 'expediente tras cobrar');
    await volver();

    /* ---- Cita: reprogramar y cancelar ---- */
    await tocar(pestana('Agenda'), 'agenda');
    await tocar(find.byKey(const Key('nuevaCita')), 'nueva cita');
    await elegirPacienteLista('Pablo', 'Pablo Móvil Prueba');
    // Hoy ya no quedan horarios (es de noche): se agenda para dentro de dos días
    final dos = DateTime.now().add(const Duration(days: 2));
    final dia = dos.weekday == DateTime.sunday ? dos.add(const Duration(days: 1)) : dos;
    await tocar(find.byKey(const Key('fechaCita')), 'fecha');
    if (dia.month != DateTime.now().month) await tocar(find.byIcon(Icons.chevron_right), 'mes siguiente');
    await tocar(find.text('${dia.day}'), 'día');
    await tocar(find.text('ACEPTAR').evaluate().isNotEmpty ? find.text('ACEPTAR') : find.text('Aceptar'), 'aceptar fecha');
    await tocar(find.byWidgetPredicate((w) => w.key is ValueKey<String> && (w.key as ValueKey<String>).value.startsWith('hora-')), 'hora libre');
    await soltar();
    await tocar(find.byKey(const Key('agendar')), 'agendar');
    await esperar(find.text('Pablo Móvil Prueba'), 'la cita en la agenda');
    await tocar(find.text('Pablo Móvil Prueba'), 'abrir la cita');
    await tocar(find.byKey(const Key('editarCita')), 'reprogramar');
    await escribir('motivo', 'Reprogramada');
    await soltar();
    await tocar(find.byWidgetPredicate((w) => w.key is ValueKey<String> && (w.key as ValueKey<String>).value.startsWith('hora-')).last, 'otra hora');
    await tocar(find.byKey(const Key('agendar')), 'guardar cambios');
    await esperar(find.text('Reprogramada'), 'el nuevo motivo');
    await tocar(find.byKey(const Key('cancelarCita')), 'cancelar cita');
    await tocar(find.text('Sí'), 'confirmar');
    await esperar(find.text('Cancelada').first, 'cita cancelada');
    await volver();

    /* ---- Seguimientos, cobros e inventario desde Más ---- */
    await modulo('seguimientos');
    await esperar(find.text('Revisar presión'), 'lista de seguimientos');
    await tocar(find.byKey(const Key('nuevoSegLista')), 'nuevo seguimiento');
    await escribir('buscar-paciente', 'Pablo');
    await tocar(find.text('Pablo Móvil Prueba'), 'paciente del seguimiento');
    await escribir('campo-descripcion', 'Desde la lista');
    await guardarForm();
    await esperar(find.text('Desde la lista'), 'seguimiento nuevo en la lista');
    await tocar(find.byKey(const Key('seg-hecho-1')).evaluate().isEmpty ? find.text('Hecho').first : find.byKey(const Key('seg-hecho-1')), 'marcar hecho');
    await volver();

    await modulo('cobros');
    await esperar(find.text('Consulta de prueba'), 'lista de cobros');
    await tocar(find.text('Consulta de prueba'), 'el cobro');
    await tocar(find.byKey(const Key('abonar')), 'registrar pago');
    await escribir('campo-monto', '100');
    await guardarForm();
    await esperar(find.textContaining('L 300.00'), 'pagos acumulados');
    await volver();
    await volver();

    await modulo('inventario');
    await tocar(find.byKey(const Key('nuevoArticulo')), 'nuevo artículo');
    await escribir('campo-nombre', 'Gasas de prueba');
    await escribir('campo-existencia', '10');
    await guardarForm();
    await tocar(find.text('Gasas de prueba'), 'el artículo');
    await tocar(find.byKey(const Key('registrarMovimiento')), 'movimiento');
    await escribir('campo-cantidad', '4');
    await guardarForm();
    await esperar(find.textContaining('Salida').evaluate().isEmpty ? find.textContaining('Entrada') : find.textContaining('Salida'), 'movimiento registrado');
    await volver();
    await volver();

    await modulo('reportes');
    await esperar(find.text('Citas'), 'reportes');
    await esperar(find.text('Ingresos'), 'ingresos solo admin');
    await volver();

    /* ---- Administración ---- */
    await modulo('personal');
    await tocar(find.byKey(const Key('nuevoUsuario')), 'nuevo usuario');
    await escribir('campo-nombres', 'Ana');
    await escribir('campo-apellidos', 'Recepción App');
    await escribir('campo-email', 'ana.app@clinnova.hn');
    await escribir('campo-password', 'Temporal.App2026');
    await tocar(find.byKey(const Key('campo-rol_id')), 'rol');
    await tocar(find.text('Recepción').last, 'rol recepción');
    await guardarForm();
    await esperar(find.text('Ana Recepción App'), 'usuario nuevo');
    await volver();

    await modulo('clinica');
    await escribir('clinica-nombre', 'Clínica Móvil');
    await soltar();
    await tocar(find.byKey(const Key('guardarClinica')), 'guardar clínica');
    await esperar(find.text('Datos de la clínica guardados'), 'clínica guardada');
    await volver();

    await modulo('servicios');
    await tocar(find.byKey(const Key('nuevoServicio')), 'nuevo servicio');
    await escribir('campo-nombre', 'Curación móvil');
    await escribir('campo-precio', '150');
    await guardarForm();
    await esperar(find.text('Curación móvil'), 'servicio nuevo');
    await volver();

    await modulo('automatizaciones');
    await esperar(find.byKey(const Key('auto-confirmacion_cita')), 'interruptores');
    await tocar(find.byKey(const Key('auto-marcar_no_asistio')), 'activar no asistió');
    await tocar(find.byKey(const Key('revisarAhora')), 'revisar ahora');
    await esperar(find.byKey(const Key('resultado-auto')), 'resultado de la revisión');
    await tocar(find.byKey(const Key('auto-marcar_no_asistio')), 'apagar no asistió');
    await volver();

    await modulo('bitacora');
    await esperar(find.textContaining('Creó'), 'bitácora con lo creado');
    await volver();

    /* ---- Mensajes: conversación nueva y mensaje recibido ---- */
    await tocar(pestana('Mensajes'), 'mensajes');
    await tocar(find.byKey(const Key('nuevaConversacion')), 'nueva conversación');
    await escribir('buscar-paciente', 'Pablo');
    await tocar(find.text('Pablo Móvil Prueba'), 'paciente de la conversación');
    await tocar(find.byType(PopupMenuButton<String>), 'menú del chat');
    await tocar(find.text('Registrar mensaje del paciente'), 'registrar mensaje');
    await escribir('campo-texto', 'Llamó por su resultado');
    await guardarForm();
    await esperar(find.text('Llamó por su resultado'), 'mensaje registrado');
  });
}
