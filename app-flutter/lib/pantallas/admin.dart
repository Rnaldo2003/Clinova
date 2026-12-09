// Administración: personal, datos de la clínica, servicios, automatizaciones y bitácora (solo administradores).
import 'package:flutter/material.dart';
import '../api.dart';
import '../comun.dart';
import '../formulario.dart';
import '../widgets.dart';

const rolesNombre = {
  'superadmin': 'Superadmin',
  'admin': 'Administrador',
  'medico': 'Médico',
  'enfermeria': 'Enfermería',
  'recepcion': 'Recepción',
  'laboratorio': 'Laboratorio',
};

/* ============================== Personal ============================== */

class ListaUsuarios extends StatefulWidget {
  const ListaUsuarios({super.key});
  @override
  State<ListaUsuarios> createState() => _ListaUsuariosState();
}

class _ListaUsuariosState extends State<ListaUsuarios> {
  int version = 0;

  Future<List<CampoForm>> campos({Map<String, dynamic>? u}) async {
    final cat = await sesion.pedir('/catalogos');
    final roles = [for (final r in (cat['roles'] as List)) if (r['nombre'] != 'superadmin' || sesion.rol == 'superadmin') ((r['id'] as num).toInt(), rolesNombre['${r['nombre']}'] ?? '${r['nombre']}')];
    final esp = [for (final e in (cat['especialidades'] as List)) ((e['id'] as num).toInt(), '${e['nombre']}')];
    return [
      CampoForm('nombres', 'Nombres', requerido: true, inicial: u?['nombres']),
      CampoForm('apellidos', 'Apellidos', requerido: true, inicial: u?['apellidos']),
      CampoForm('email', 'Correo', tipo: Tipo.correo, requerido: true, inicial: u?['email']),
      CampoForm('telefono', 'Teléfono', tipo: Tipo.telefono, inicial: u?['telefono']),
      CampoForm('rol_id', 'Rol', tipo: Tipo.seleccion, requerido: true, inicial: u?['rol_id'] ?? 3, opciones: roles),
      CampoForm('especialidad_id', 'Especialidad', tipo: Tipo.seleccion, inicial: u?['especialidad_id'], opciones: esp, ayuda: 'Solo para médicos'),
      CampoForm('colegiatura', 'N.º de colegiación', inicial: u?['colegiatura'], ayuda: 'Solo para médicos; sale en las recetas'),
      if (u == null) const CampoForm('password', 'Contraseña inicial', tipo: Tipo.clave, requerido: true, ayuda: 'Mínimo 8 caracteres, con letras y números. La cambiará al entrar'),
    ];
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Personal')),
      floatingActionButton: FloatingActionButton.extended(
        key: const Key('nuevoUsuario'),
        icon: const Icon(Icons.person_add_alt),
        label: const Text('Usuario'),
        onPressed: () async {
          final c = await campos();
          if (!context.mounted) return;
          final ok = await abrirFormulario(context, titulo: 'Nuevo usuario', textoBoton: 'Crear usuario', campos: c, guardar: (d) => sesion.pedir('/auth/register', metodo: 'POST', cuerpo: d));
          if (ok && mounted) setState(() => version++);
        },
      ),
      body: Cargador<List<Map<String, dynamic>>>(
        key: ValueKey(version),
        pedir: () => sesion.lista('/usuarios'),
        construir: (context, lista, recargar) => [
          for (final u in lista)
            Card(
              child: Opacity(
                opacity: u['activo'] == 1 || u['activo'] == true ? 1 : .55,
                child: ListTile(
                  leading: Avatar('${u['nombres']} ${u['apellidos']}'),
                  title: Text('${u['nombres']} ${u['apellidos']}${u['id'] == sesion.id ? ' (tú)' : ''}', style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text('${u['email']}\n${rolesNombre['${u['rol']}'] ?? u['rol']}${u['especialidad'] != null ? ' · ${u['especialidad']}' : ''} · ${u['ultimo_acceso'] != null ? 'entró ${haceCuanto(u['ultimo_acceso'])}' : 'nunca ha entrado'}'),
                  isThreeLine: true,
                  trailing: PopupMenuButton<String>(
                    onSelected: (a) async {
                      if (a == 'editar') {
                        final c = await campos(u: u);
                        if (!context.mounted) return;
                        if (await abrirFormulario(context, titulo: 'Editar usuario', campos: c, guardar: (d) => sesion.pedir('/usuarios/${u['id']}', metodo: 'PUT', cuerpo: d))) recargar();
                      } else if (a == 'clave') {
                        final ok = await abrirFormulario(context, titulo: 'Nueva contraseña · ${u['nombres']}', textoBoton: 'Restablecer', nota: 'Es temporal: la persona la cambiará al entrar y sus sesiones abiertas se cierran.', campos: const [
                          CampoForm('password', 'Nueva contraseña', tipo: Tipo.clave, requerido: true, ayuda: 'Mínimo 8 caracteres, con letras y números'),
                        ], guardar: (d) => sesion.pedir('/usuarios/${u['id']}/password', metodo: 'PATCH', cuerpo: d));
                        if (ok && u['id'] == sesion.id) {
                          sesion.salir();
                          if (context.mounted) Navigator.of(context).popUntil((r) => r.isFirst);
                        }
                      } else if (a == 'activo') {
                        final activar = !(u['activo'] == 1 || u['activo'] == true);
                        if (!activar && !await confirmar(context, '¿Desactivar a ${u['nombres']} ${u['apellidos']}? Ya no podrá iniciar sesión.', si: 'Desactivar', peligro: true)) return;
                        if (!context.mounted) return;
                        if (await hacer(context, () => sesion.pedir('/usuarios/${u['id']}/activo', metodo: 'PATCH', cuerpo: {'activo': activar}), exito: activar ? 'Usuario activado' : 'Usuario desactivado')) recargar();
                      }
                    },
                    itemBuilder: (_) => [
                      const PopupMenuItem(value: 'editar', child: Text('Editar')),
                      const PopupMenuItem(value: 'clave', child: Text('Restablecer contraseña')),
                      if (u['id'] != sesion.id) PopupMenuItem(value: 'activo', child: Text(u['activo'] == 1 || u['activo'] == true ? 'Desactivar' : 'Activar')),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/* ============================== Clínica ============================== */

class PantallaClinica extends StatefulWidget {
  const PantallaClinica({super.key});
  @override
  State<PantallaClinica> createState() => _PantallaClinicaState();
}

class _PantallaClinicaState extends State<PantallaClinica> {
  Map<String, dynamic>? c;
  final controles = {for (final k in ['nombre', 'ciudad', 'direccion', 'telefono']) k: TextEditingController()};
  String apertura = '08:00', cierre = '17:00';
  int intervalo = 30;
  Set<int> dias = {};
  String? error;
  bool guardando = false;

  @override
  void initState() {
    super.initState();
    cargar();
  }

  Future<void> cargar() async {
    try {
      final r = (await sesion.pedir('/ajustes/clinica') as Map).cast<String, dynamic>();
      if (!mounted) return;
      setState(() {
        c = r;
        for (final k in controles.keys) {
          controles[k]!.text = '${r[k] ?? ''}';
        }
        apertura = '${r['apertura']}';
        cierre = '${r['cierre']}';
        intervalo = (r['intervalo'] as num).toInt();
        dias = {for (final d in (r['dias'] as List)) (d as num).toInt()};
      });
    } on ErrorApi catch (e) {
      if (mounted) setState(() => error = e.mensaje);
    }
  }

  Future<void> hora(bool abre) async {
    final h = (abre ? apertura : cierre).split(':');
    final t = await showTimePicker(context: context, initialTime: TimeOfDay(hour: int.parse(h[0]), minute: int.parse(h[1])));
    if (t == null) return;
    final v = '${'${t.hour}'.padLeft(2, '0')}:${'${t.minute}'.padLeft(2, '0')}';
    setState(() => abre ? apertura = v : cierre = v);
  }

  Future<void> guardar() async {
    setState(() {
      guardando = true;
      error = null;
    });
    try {
      await sesion.pedir('/ajustes/clinica', metodo: 'PUT', cuerpo: {
        for (final k in controles.keys) k: controles[k]!.text.trim().isEmpty ? null : controles[k]!.text.trim(),
        'apertura': apertura,
        'cierre': cierre,
        'intervalo': intervalo,
        'dias': dias.toList()..sort(),
      });
      await sesion.cargarCuenta();
      if (!mounted) return;
      avisar(context, 'Datos de la clínica guardados');
      setState(() => guardando = false);
    } on ErrorApi catch (e) {
      if (mounted) {
        setState(() {
          guardando = false;
          error = e.mensaje;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (c == null) return Scaffold(appBar: AppBar(title: const Text('Clínica')), body: error != null ? Vacio(error!) : const Center(child: CircularProgressIndicator()));
    const nombresDias = [(1, 'Lun'), (2, 'Mar'), (3, 'Mié'), (4, 'Jue'), (5, 'Vie'), (6, 'Sáb'), (0, 'Dom')];
    return Scaffold(
      appBar: AppBar(title: const Text('Clínica')),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 60), children: [
        const Titulo('Datos que salen en recetas y constancias'),
        for (final e in const {'nombre': 'Nombre de la clínica', 'ciudad': 'Ciudad', 'direccion': 'Dirección', 'telefono': 'Teléfono'}.entries)
          Padding(padding: const EdgeInsets.only(bottom: 12), child: TextField(key: Key('clinica-${e.key}'), controller: controles[e.key], decoration: InputDecoration(labelText: e.value))),
        const Titulo('Horario de atención'),
        Row(children: [
          Expanded(child: OutlinedButton(onPressed: () => hora(true), child: Text('Abre $apertura'))),
          const SizedBox(width: 10),
          Expanded(child: OutlinedButton(onPressed: () => hora(false), child: Text('Cierra $cierre'))),
        ]),
        const SizedBox(height: 12),
        DropdownButtonFormField<int>(
          value: intervalo,
          decoration: const InputDecoration(labelText: 'Horarios cada', helperText: 'Separación entre las horas que se ofrecen al agendar'),
          items: [for (final m in [10, 15, 20, 30, 45, 60]) DropdownMenuItem(value: m, child: Text('$m minutos'))],
          onChanged: (v) => setState(() => intervalo = v ?? intervalo),
        ),
        const SizedBox(height: 12),
        Wrap(spacing: 8, children: [
          for (final d in nombresDias) FilterChip(label: Text(d.$2), selected: dias.contains(d.$1), onSelected: (s) => setState(() => s ? dias.add(d.$1) : dias.remove(d.$1))),
        ]),
        if (error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(error!, style: const TextStyle(color: rojo))),
        const SizedBox(height: 16),
        FilledButton(key: const Key('guardarClinica'), onPressed: guardando ? null : guardar, child: const Text('Guardar cambios')),
      ]),
    );
  }
}

/* ============================== Servicios y especialidades ============================== */

class PantallaServicios extends StatefulWidget {
  const PantallaServicios({super.key});
  @override
  State<PantallaServicios> createState() => _PantallaServiciosState();
}

class _PantallaServiciosState extends State<PantallaServicios> {
  int version = 0;

  Future<void> servicio([Map<String, dynamic>? s]) async {
    final ok = await abrirFormulario(context, titulo: s == null ? 'Nuevo servicio' : 'Editar servicio', textoBoton: s == null ? 'Crear' : 'Guardar', campos: [
      CampoForm('nombre', 'Nombre', requerido: true, inicial: s?['nombre']),
      CampoForm('duracion_min', 'Duración (minutos)', tipo: Tipo.numero, requerido: true, inicial: s?['duracion_min'] ?? 30),
      CampoForm('precio', 'Precio (L)', tipo: Tipo.numero, requerido: true, inicial: s?['precio']),
      if (s != null) CampoForm('activo', 'Estado', tipo: Tipo.seleccion, requerido: true, inicial: s['activo'] == 1 || s['activo'] == true ? 1 : 0, opciones: const [(1, 'Activo'), (0, 'Inactivo (no se ofrece)')]),
    ], guardar: (d) => sesion.pedir('/ajustes/servicios${s == null ? '' : '/${s['id']}'}', metodo: s == null ? 'POST' : 'PUT', cuerpo: d));
    if (ok && mounted) setState(() => version++);
  }

  Future<void> especialidad([Map<String, dynamic>? e]) async {
    final ok = await abrirFormulario(context, titulo: e == null ? 'Nueva especialidad' : 'Editar especialidad', campos: [CampoForm('nombre', 'Nombre', requerido: true, inicial: e?['nombre'])],
        guardar: (d) => sesion.pedir('/ajustes/especialidades${e == null ? '' : '/${e['id']}'}', metodo: e == null ? 'POST' : 'PUT', cuerpo: d));
    if (ok && mounted) setState(() => version++);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Servicios y especialidades')),
      body: Cargador<(List<Map<String, dynamic>>, List<Map<String, dynamic>>)>(
        key: ValueKey(version),
        pedir: () async => (await sesion.lista('/ajustes/servicios'), await sesion.lista('/ajustes/especialidades')),
        construir: (context, d, recargar) {
          final (servicios, esp) = d;
          return [
            Titulo('Servicios y precios'),
            Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Align(alignment: Alignment.centerLeft, child: FilledButton.icon(key: const Key('nuevoServicio'), icon: const Icon(Icons.add), label: const Text('Nuevo servicio'), onPressed: () => servicio()))),
            for (final s in servicios)
              Card(
                child: Opacity(
                  opacity: s['activo'] == 1 || s['activo'] == true ? 1 : .55,
                  child: ListTile(
                    title: Text('${s['nombre']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text('${s['duracion_min']} min · ${dinero(s['precio'])}'),
                    trailing: const Icon(Icons.edit_outlined),
                    onTap: () => servicio(s),
                  ),
                ),
              ),
            const Titulo('Especialidades'),
            Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Align(alignment: Alignment.centerLeft, child: OutlinedButton.icon(icon: const Icon(Icons.add), label: const Text('Nueva especialidad'), onPressed: () => especialidad()))),
            for (final e in esp)
              Card(
                child: ListTile(
                  title: Text('${e['nombre']}'),
                  subtitle: Text('${e['usuarios']} persona(s)'),
                  onTap: () => especialidad(e),
                  trailing: e['usuarios'] == 0
                      ? IconButton(
                          icon: const Icon(Icons.delete_outline, color: rojo),
                          onPressed: () async {
                            if (!await confirmar(context, '¿Eliminar la especialidad "${e['nombre']}"?', si: 'Eliminar', peligro: true)) return;
                            if (context.mounted && await hacer(context, () => sesion.pedir('/ajustes/especialidades/${e['id']}', metodo: 'DELETE'), exito: 'Especialidad eliminada')) recargar();
                          },
                        )
                      : null,
                ),
              ),
          ];
        },
      ),
    );
  }
}

/* ============================== Automatizaciones ============================== */

class PantallaAutomatizaciones extends StatefulWidget {
  const PantallaAutomatizaciones({super.key});
  @override
  State<PantallaAutomatizaciones> createState() => _PantallaAutomatizacionesState();
}

class _PantallaAutomatizacionesState extends State<PantallaAutomatizaciones> {
  List<Map<String, dynamic>>? lista;
  String? error, resultado;
  bool trabajando = false;

  @override
  void initState() {
    super.initState();
    cargar();
  }

  Future<void> cargar() async {
    try {
      final l = await sesion.lista('/automatizaciones');
      if (mounted) setState(() => lista = l);
    } on ErrorApi catch (e) {
      if (mounted) setState(() => error = e.mensaje);
    }
  }

  Future<void> cambiar(Map<String, dynamic> o, bool v) async {
    setState(() => o['activa'] = v);
    if (!await hacer(context, () => sesion.pedir('/automatizaciones', metodo: 'PUT', cuerpo: {o['clave']: v}))) {
      setState(() => o['activa'] = !v);
    }
  }

  Future<void> revisar() async {
    setState(() => trabajando = true);
    try {
      final r = await sesion.pedir('/automatizaciones/ejecutar', metodo: 'POST', cuerpo: {});
      if (mounted) {
        setState(() => resultado = 'Recordatorios de citas: ${r['recordatorios_cita']}. De controles: ${r['recordatorios_control']}. '
            'Avisos al personal: ${r['avisos_personal']}. Citas marcadas "No asistió": ${r['no_asistio']}. Lo ya avisado no se repite.');
      }
    } on ErrorApi catch (e) {
      if (mounted) avisar(context, e.mensaje, error: true);
    } finally {
      if (mounted) setState(() => trabajando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Automatizaciones')),
      body: lista == null
          ? (error != null ? Vacio(error!) : const Center(child: CircularProgressIndicator()))
          : ListView(padding: const EdgeInsets.only(bottom: 40), children: [
              const Padding(padding: EdgeInsets.fromLTRB(20, 12, 20, 4), child: Text('Lo que el sistema hace solo. Los mensajes al paciente llegan a su portal; no se envían correos ni SMS.')),
              for (final o in lista!)
                Card(child: SwitchListTile(key: Key('auto-${o['clave']}'), title: Text('${o['texto']}', style: const TextStyle(fontSize: 14)), value: o['activa'] == true, onChanged: (v) => cambiar(o, v))),
              Padding(
                padding: const EdgeInsets.all(16),
                child: FilledButton.icon(key: const Key('revisarAhora'), icon: const Icon(Icons.play_arrow), label: Text(trabajando ? 'Revisando…' : 'Revisar ahora'), onPressed: trabajando ? null : revisar),
              ),
              if (resultado != null) Padding(padding: const EdgeInsets.symmetric(horizontal: 20), child: Text(resultado!, key: const Key('resultado-auto'))),
            ]),
    );
  }
}

/* ============================== Bitácora ============================== */

class PantallaBitacora extends StatelessWidget {
  const PantallaBitacora({super.key});

  String _accion(Map<String, dynamic> r) {
    if ('${r['ruta']}'.endsWith('/login')) return 'Entró';
    return {'GET': 'Abrió', 'POST': 'Creó', 'PUT': 'Editó', 'PATCH': 'Cambió', 'DELETE': 'Eliminó'}['${r['metodo']}'] ?? '${r['metodo']}';
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Bitácora')),
      body: Cargador<(List<Map<String, dynamic>>, Map<int, String>)>(
        pedir: () async {
          final regs = await sesion.lista('/bitacora?limite=150');
          final us = await sesion.lista('/usuarios');
          return (regs, {for (final u in us) (u['id'] as num).toInt(): '${u['nombres']} ${u['apellidos']}'});
        },
        construir: (context, d, recargar) {
          final (regs, nombres) = d;
          return [
            const Padding(padding: EdgeInsets.fromLTRB(20, 12, 20, 4), child: Text('Últimas acciones: cambios, inicios de sesión y aperturas de expedientes.')),
            if (regs.isEmpty) const Vacio('Sin registros'),
            for (final r in regs)
              Card(
                child: ListTile(
                  dense: true,
                  leading: Icon((r['status'] as num) < 400 ? Icons.check_circle_outline : Icons.error_outline, color: (r['status'] as num) < 400 ? verde : rojo),
                  title: Text('${_accion(r)} · ${r['ruta']}'.replaceFirst('/api/', ''), maxLines: 1, overflow: TextOverflow.ellipsis),
                  subtitle: Text('${r['usuario_id'] != null ? (nombres[(r['usuario_id'] as num).toInt()] ?? 'Usuario #${r['usuario_id']}') : r['paciente_id'] != null ? 'Paciente #${r['paciente_id']} (portal)' : 'Sin sesión'} · ${haceCuanto(r['fecha'])}'),
                ),
              ),
          ];
        },
      ),
    );
  }
}
