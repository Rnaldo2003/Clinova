// Cliente de la API de Clinnova y datos de la sesión. Sin paquetes externos.
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

/// En el emulador de Android, 10.0.2.2 es la computadora donde corre la API.
/// En un teléfono real se cambia en la pantalla de inicio de sesión por la IP de la computadora.
const servidorPorDefecto = String.fromEnvironment('SERVIDOR', defaultValue: 'http://10.0.2.2:4000');

class ErrorApi implements Exception {
  ErrorApi(this.mensaje, [this.estado = 0, this.codigo]);
  final String mensaje;
  final int estado;
  final String? codigo;
  @override
  String toString() => mensaje;
}

class Sesion {
  String servidor = servidorPorDefecto;
  String? token;
  Map<String, dynamic> yo = {};
  Map<String, dynamic> clinica = {};

  /// Se llama cuando la API dice que la sesión ya no sirve.
  void Function()? alVencer;

  String get rol => '${yo['rol'] ?? ''}';
  int get id => (yo['id'] as num?)?.toInt() ?? 0;
  bool get debeCambiarClave => yo['debe_cambiar_password'] == true;

  bool _es(List<String> roles) => ['superadmin', 'admin', ...roles].contains(rol);

  /// Lo que cada rol puede hacer. Es la misma tabla de la web y de la API (backend/permisos.js):
  /// aquí solo sirve para mostrar u ocultar botones; la API es la que manda.
  bool puede(String permiso) => switch (permiso) {
        'clinicoVer' || 'signos' || 'veClinico' => _es(['medico', 'enfermeria']),
        'clinico' || 'labOrdenar' || 'docsCompartir' || 'certEmitir' || 'plantillas' || 'reportes' => _es(['medico']),
        'citas' || 'segVer' => _es(['medico', 'enfermeria', 'recepcion']),
        'pacientesEditar' => _es(['medico', 'enfermeria', 'recepcion']),
        'mensajes' => _es(['medico', 'enfermeria', 'recepcion']),
        'portal' => _es(['medico', 'recepcion']),
        'segCrear' => _es(['medico', 'enfermeria']),
        'inventario' => _es(['enfermeria']),
        'labVer' => _es(['medico', 'enfermeria', 'laboratorio']),
        'labResultados' => _es(['laboratorio']),
        'cobros' || 'recordatorios' => _es(['recepcion']),
        'docs' => _es(['medico', 'enfermeria', 'laboratorio']),
        'admin' || 'ajustes' || 'ingresos' || 'cobrosAnular' || 'pacientesBaja' => _es([]),
        _ => false,
      };

  bool get puedeCitas => _es(['medico', 'enfermeria', 'recepcion']);
  bool get puedeMensajes => _es(['medico', 'enfermeria', 'recepcion']);
  bool get puedeAtender => _es(['medico']);
  bool get veClinico => _es(['medico', 'enfermeria']);

  Future<dynamic> pedir(String ruta, {String metodo = 'GET', Object? cuerpo}) async {
    final cliente = HttpClient()..connectionTimeout = const Duration(seconds: 6);
    try {
      final peticion = await cliente.openUrl(metodo, Uri.parse('$servidor/api$ruta'));
      peticion.headers.contentType = ContentType.json;
      if (token != null) peticion.headers.set('Authorization', 'Bearer $token');
      if (cuerpo != null) peticion.add(utf8.encode(jsonEncode(cuerpo)));
      final respuesta = await peticion.close().timeout(const Duration(seconds: 15));
      final texto = await respuesta.transform(utf8.decoder).join();
      dynamic datos;
      try {
        datos = jsonDecode(texto);
      } catch (_) {
        datos = null;
      }
      if (respuesta.statusCode >= 400) {
        final mapa = datos is Map ? datos : const {};
        if (respuesta.statusCode == 401 && token != null) alVencer?.call();
        throw ErrorApi('${mapa['error'] ?? 'Error ${respuesta.statusCode}'}', respuesta.statusCode, mapa['codigo'] as String?);
      }
      return datos;
    } on ErrorApi {
      rethrow;
    } catch (_) {
      throw ErrorApi('No se pudo conectar con el servidor ($servidor). ¿Está prendida la API?');
    } finally {
      cliente.close();
    }
  }

  /// Baja un archivo (documentos del paciente). Devuelve sus bytes y el tipo que dijo la API.
  Future<(Uint8List, String)> descargar(String ruta) async {
    final cliente = HttpClient()..connectionTimeout = const Duration(seconds: 6);
    try {
      final peticion = await cliente.getUrl(Uri.parse('$servidor/api$ruta'));
      if (token != null) peticion.headers.set('Authorization', 'Bearer $token');
      final respuesta = await peticion.close().timeout(const Duration(seconds: 60));
      final bytes = await respuesta.fold<BytesBuilder>(BytesBuilder(copy: false), (b, d) => b..add(d));
      if (respuesta.statusCode >= 400) {
        String mensaje = 'Error ${respuesta.statusCode}';
        try {
          mensaje = '${jsonDecode(utf8.decode(bytes.takeBytes()))['error'] ?? mensaje}';
        } catch (_) {}
        if (respuesta.statusCode == 401 && token != null) alVencer?.call();
        throw ErrorApi(mensaje, respuesta.statusCode);
      }
      return (bytes.takeBytes(), respuesta.headers.contentType?.mimeType ?? 'application/octet-stream');
    } on ErrorApi {
      rethrow;
    } catch (_) {
      throw ErrorApi('No se pudo descargar el archivo. ¿Está prendida la API?');
    } finally {
      cliente.close();
    }
  }

  /// Sube un archivo: el cuerpo de la petición es el archivo y los datos van en la dirección.
  Future<dynamic> subir(String ruta, Uint8List bytes) async {
    final cliente = HttpClient()..connectionTimeout = const Duration(seconds: 6);
    try {
      final peticion = await cliente.postUrl(Uri.parse('$servidor/api$ruta'));
      peticion.headers.contentType = ContentType.binary;
      if (token != null) peticion.headers.set('Authorization', 'Bearer $token');
      peticion.contentLength = bytes.length;
      peticion.add(bytes);
      final respuesta = await peticion.close().timeout(const Duration(seconds: 90));
      final texto = await respuesta.transform(utf8.decoder).join();
      dynamic datos;
      try {
        datos = jsonDecode(texto);
      } catch (_) {
        datos = null;
      }
      if (respuesta.statusCode >= 400) {
        final mapa = datos is Map ? datos : const {};
        if (respuesta.statusCode == 401 && token != null) alVencer?.call();
        throw ErrorApi('${mapa['error'] ?? 'Error ${respuesta.statusCode}'}', respuesta.statusCode);
      }
      return datos;
    } on ErrorApi {
      rethrow;
    } catch (_) {
      throw ErrorApi('No se pudo subir el archivo. ¿Está prendida la API?');
    } finally {
      cliente.close();
    }
  }

  Future<List<Map<String, dynamic>>> lista(String ruta) async =>
      (await pedir(ruta) as List).cast<Map<String, dynamic>>();

  Future<void> entrar(String correo, String clave) async {
    token = null;
    final r = await pedir('/auth/login', metodo: 'POST', cuerpo: {'email': correo, 'password': clave});
    token = r['token'] as String;
    await cargarCuenta();
  }

  Future<void> cargarCuenta() async {
    yo = (await pedir('/auth/me') as Map).cast<String, dynamic>();
    if (debeCambiarClave) return; // la API no responde nada más hasta cambiarla
    try {
      clinica = (await pedir('/ajustes/clinica') as Map).cast<String, dynamic>();
    } on ErrorApi {
      clinica = {};
    }
  }

  Future<void> cambiarClave(String actual, String nueva) async {
    final r = await pedir('/auth/password', metodo: 'PATCH', cuerpo: {'actual': actual, 'nueva': nueva});
    token = r['token'] as String;
    await cargarCuenta();
  }

  void salir() {
    token = null;
    yo = {};
    clinica = {};
  }
}

final sesion = Sesion();
