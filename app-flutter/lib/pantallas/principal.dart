// Barra inferior y las pantallas Inicio, Agenda y Perfil.
import 'package:flutter/material.dart';
import '../api.dart';
import '../comun.dart';
import '../main.dart';
import 'acceso.dart';
import 'citas.dart';
import 'mensajes.dart';
import 'pacientes.dart';

class PantallaPrincipal extends StatefulWidget {
  const PantallaPrincipal({super.key, required this.alSalir});
  final VoidCallback alSalir;
  @override
  State<PantallaPrincipal> createState() => _PantallaPrincipalState();
}

class _PantallaPrincipalState extends State<PantallaPrincipal> {
  int actual = 0;
  int vuelta = 0; // al volver a una pestaña se piden los datos otra vez

  @override
  Widget build(BuildContext context) {
    final pestanas = <(String, IconData, Widget)>[
      ('Inicio', Icons.home_outlined, const Inicio()),
      ('Agenda', Icons.calendar_today_outlined, const Agenda()),
      ('Pacientes', Icons.people_outline, const Pacientes()),
      if (sesion.puedeMensajes) ('Mensajes', Icons.chat_bubble_outline, const Mensajes()),
      ('Perfil', Icons.person_outline, Perfil(alSalir: widget.alSalir)),
    ];
    return Scaffold(
      body: SafeArea(child: KeyedSubtree(key: ValueKey('$actual-$vuelta'), child: pestanas[actual].$3)),
      bottomNavigationBar: NavigationBar(
        selectedIndex: actual,
        onDestinationSelected: (i) => setState(() {
          actual = i;
          vuelta++;
        }),
        destinations: [for (final p in pestanas) NavigationDestination(icon: Icon(p.$2), label: p.$1)],
      ),
    );
  }
}

class DatosInicio {
  DatosInicio(this.citas, this.controles, this.avisos, this.sinLeer);
  final List<Map<String, dynamic>> citas, controles, avisos;
  final int sinLeer;
}

class Inicio extends StatelessWidget {
  const Inicio({super.key});

  Future<DatosInicio> pedir() async {
    final mias = sesion.rol == 'medico' ? '&medico_id=${sesion.id}' : '';
    Future<List<Map<String, dynamic>>> opcional(String ruta) => sesion.lista(ruta).catchError((_) => <Map<String, dynamic>>[]);
    final r = await Future.wait([
      sesion.lista('/citas?fecha=${isoDia(DateTime.now())}$mias'),
      sesion.puedeCitas ? opcional('/seguimientos?vencidos=1') : Future.value(<Map<String, dynamic>>[]),
      opcional('/notificaciones?limite=30'),
      sesion.puedeMensajes ? opcional('/mensajes') : Future.value(<Map<String, dynamic>>[]),
    ]);
    final sinLeer = r[3].fold<int>(0, (a, c) => a + ((c['mis_no_leidos'] as num?)?.toInt() ?? 0));
    return DatosInicio(r[0], r[1], r[2], sinLeer);
  }

  @override
  Widget build(BuildContext context) {
    return Cargador<DatosInicio>(
      pedir: pedir,
      construir: (context, d, recargar) {
        int contar(String e) => d.citas.where((c) => c['estado'] == e).length;
        final activas = d.citas.where((c) => !['Cancelada', 'No asistio'].contains(c['estado'])).length;
        final siguiente = [
          ...d.citas.where((c) => c['estado'] == 'En espera'),
          ...d.citas.where((c) => ['Confirmada', 'Pendiente'].contains(c['estado'])),
        ].firstOrNull;
        final nuevos = d.avisos.where((a) => a['leida'] != true).length;
        final nombre = '${sesion.yo['nombre'] ?? ''}';
        return [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 16, 12, 8),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('Hola, ${sesion.rol == 'medico' ? 'Dr. ${nombre.split(' ').last}' : nombre.split(' ').first}',
                      style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
                  Text(fechaCorta(DateTime.now().toIso8601String())),
                ]),
              ),
              IconButton(
                key: const Key('avisos'),
                onPressed: () async {
                  await abrir(context, const Notificaciones());
                  recargar();
                },
                icon: Badge(isLabelVisible: nuevos > 0, label: Text('$nuevos'), child: const Icon(Icons.notifications_outlined)),
              ),
            ]),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Row(children: [
              _Numero('Citas hoy', activas, Icons.people_outline, azulOscuro),
              _Numero('En espera', contar('En espera'), Icons.schedule, ambar),
              sesion.puedeMensajes
                  ? _Numero('Mensajes', d.sinLeer, Icons.chat_bubble_outline, morado)
                  : _Numero('Atendidas', contar('Atendida'), Icons.check_circle_outline, verde),
            ]),
          ),
          const Titulo('Siguiente paciente'),
          siguiente == null ? const Card(child: Vacio('No quedan pacientes pendientes hoy')) : FilaCita(siguiente, alCambiar: recargar),
          if (d.controles.isNotEmpty) ...[
            const Titulo('Seguimientos por atender'),
            for (final s in d.controles.take(5))
              Card(
                child: ListTile(
                  title: Text('${s['paciente']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text('${s['descripcion'] ?? 'Control'} · ${fechaCorta(s['fecha_programada'])}'),
                  onTap: () => abrir(context, FichaPaciente((s['paciente_id'] as num).toInt())),
                  trailing: TextButton(
                    onPressed: () async {
                      try {
                        await sesion.pedir('/seguimientos/${s['id']}/estado', metodo: 'PATCH', cuerpo: {'estado': 'Completado'});
                        if (context.mounted) avisar(context, 'Seguimiento hecho');
                        recargar();
                      } on ErrorApi catch (e) {
                        if (context.mounted) avisar(context, e.mensaje, error: true);
                      }
                    },
                    child: const Text('Hecho'),
                  ),
                ),
              ),
          ],
          const Titulo('Agenda de hoy'),
          if (d.citas.isEmpty) const Vacio('No hay citas para hoy', icono: Icons.event_available),
          for (final c in d.citas) FilaCita(c, alCambiar: recargar),
        ];
      },
    );
  }
}

class _Numero extends StatelessWidget {
  const _Numero(this.etiqueta, this.valor, this.icono, this.color);
  final String etiqueta;
  final int valor;
  final IconData icono;
  final Color color;
  @override
  Widget build(BuildContext context) => Expanded(
        child: Card(
          margin: const EdgeInsets.all(4),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 6),
            child: Column(children: [
              Icon(icono, color: color),
              const SizedBox(height: 6),
              Text('$valor', style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
              Text(etiqueta, style: const TextStyle(fontSize: 12)),
            ]),
          ),
        ),
      );
}

class Notificaciones extends StatelessWidget {
  const Notificaciones({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Notificaciones')),
        body: Cargador<List<Map<String, dynamic>>>(
          pedir: () async {
            final l = await sesion.lista('/notificaciones?limite=40');
            if (l.any((a) => a['leida'] != true)) await sesion.pedir('/notificaciones/leer-todas', metodo: 'PATCH');
            return l;
          },
          construir: (context, lista, _) => [
            if (lista.isEmpty) const Vacio('No tienes notificaciones', icono: Icons.notifications_off_outlined),
            for (final a in lista)
              Card(
                child: ListTile(
                  leading: Icon(Icons.notifications, color: a['leida'] == true ? Theme.of(context).hintColor : ambar),
                  title: Text('${a['titulo']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text('${a['descripcion'] ?? ''}'),
                ),
              ),
          ],
        ),
      );
}

class Perfil extends StatelessWidget {
  const Perfil({super.key, required this.alSalir});
  final VoidCallback alSalir;

  static const roles = {
    'superadmin': 'Superadmin', 'admin': 'Administrador', 'medico': 'Médico',
    'enfermeria': 'Enfermería', 'recepcion': 'Recepción', 'laboratorio': 'Laboratorio',
  };

  @override
  Widget build(BuildContext context) {
    final nombre = '${sesion.yo['nombre'] ?? ''}';
    final clinica = [sesion.clinica['nombre'], sesion.clinica['ciudad']].where((v) => v != null && '$v'.isNotEmpty).join(' · ');
    return ListView(children: [
      const SizedBox(height: 24),
      Center(child: Avatar(nombre, radio: 40)),
      const SizedBox(height: 10),
      Text(nombre, textAlign: TextAlign.center, style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
      Text('${sesion.yo['especialidad'] ?? roles[sesion.rol] ?? sesion.rol}', textAlign: TextAlign.center),
      const SizedBox(height: 16),
      Card(
        child: Column(children: [
          ListTile(leading: const Icon(Icons.mail_outline), title: Text('${sesion.yo['email'] ?? ''}')),
          ListTile(leading: const Icon(Icons.local_hospital_outlined), title: Text(clinica.isEmpty ? 'Clinnova' : clinica)),
        ]),
      ),
      Card(
        child: Column(children: [
          ValueListenableBuilder<bool>(
            valueListenable: modoOscuro,
            builder: (_, oscuro, _) => SwitchListTile(
              secondary: const Icon(Icons.dark_mode_outlined),
              title: const Text('Modo oscuro'),
              value: oscuro,
              onChanged: (v) => modoOscuro.value = v,
            ),
          ),
          ListTile(
            leading: const Icon(Icons.shield_outlined),
            title: const Text('Cambiar contraseña'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => abrir(context, Builder(builder: (c) => PantallaClave(alTerminar: () => Navigator.pop(c)))),
          ),
        ]),
      ),
      Padding(
        padding: const EdgeInsets.all(16),
        child: OutlinedButton.icon(
          key: const Key('salir'),
          onPressed: alSalir,
          icon: const Icon(Icons.logout, color: rojo),
          label: const Text('Cerrar sesión', style: TextStyle(color: rojo)),
        ),
      ),
    ]);
  }
}
