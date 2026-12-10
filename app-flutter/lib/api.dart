// Cliente de la API de Clinnova y datos de la sesión. Sin paquetes externos.
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

/// Dirección de la API. Se fija al compilar: flutter run --dart-define=SERVIDOR=http://192.168.1.20:4000
/// Sin ella: en el emulador de Android la computadora es 10.0.2.2; el simulador de iPhone
/// comparte la red de la Mac, así que es 127.0.0.1. Un teléfono real necesita la IP de la computadora.
const _servidorDefinido = String.fromEnvironment('SERVIDOR');
final servidorPorDefecto = _servidorDefinido.isNotEmpty
    ? _servidorDefinido
    : (Platform.isAndroid ? 'http://10.0.2.2:4000' : 'http://127.0.0.1:4000');

class ErrorApi implements Exception {
  ErrorApi(this.mensaje, [this.estado = 0, this.codigo]);
  final String mensaje;
  final int estado;
  final String? codigo;
  @override
  String toString() => mensaje;
}

/// Direcciones que no salen a internet: este equipo, el emulador o la red de la clínica.
bool esRedLocal(String host) {
  final ip = InternetAddress.tryParse(host);
  if (ip == null) {
    final nombre = host.toLowerCase();
    return nombre == 'localhost' || nombre.endsWith('.local');
  }
  if (ip.isLoopback || ip.isLinkLocal) return true;
  final b = ip.rawAddress;
  if (ip.type == InternetAddressType.IPv6) return (b[0] & 0xfe) == 0xfc;
  return b[0] == 10 || (b[0] == 172 && b[1] >= 16 && b[1] <= 31) || (b[0] == 192 && b[1] == 168);
}

/// Por qué no se puede usar esa dirección, o null si está bien.
/// http viaja sin cifrar, así que solo se acepta dentro de la red local; por internet, https.
String? problemaServidor(String direccion) {
  final u = Uri.tryParse(direccion);
  if (u == null || u.host.isEmpty || !(u.isScheme('http') || u.isScheme('https'))) {
    return 'La dirección del servidor no es válida. Ejemplo: http://192.168.1.20:4000';
  }
  if (u.isScheme('https') || esRedLocal(u.host)) return null;
  return 'Fuera de la red de la clínica la dirección debe empezar con https://, para que los datos viajen cifrados.';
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

  /// Dirección completa de una ruta. Todas las peticiones pasan por aquí.
  Uri _uri(String ruta) {
    final problema = problemaServidor(servidor);
    if (problema != null) throw ErrorApi(problema);
    return Uri.parse('$servidor/api$ruta');
  }

  Future<dynamic> pedir(String ruta, {String metodo = 'GET', Object? cuerpo}) async {
    final cliente = HttpClient()..connectionTimeout = const Duration(seconds: 6);
    try {
      final peticion = await cliente.openUrl(metodo, _uri(ruta));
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
      final peticion = await cliente.getUrl(_uri(ruta));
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
      final peticion = await cliente.postUrl(_uri(ruta));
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
