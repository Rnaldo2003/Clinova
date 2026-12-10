// Agenda, detalle de una cita y cita nueva.
import 'package:flutter/material.dart';
import '../api.dart';
import '../comun.dart';
import '../widgets.dart';
import 'clinico.dart';
import 'gestion.dart';
import 'pacientes.dart';

const estadosCita = ['Pendiente', 'Confirmada', 'En espera', 'En consulta', 'Atendida', 'Cancelada', 'No asistio'];
const tiposCita = ['Consulta general', 'Control', 'Seguimiento', 'Primera consulta', 'Resultado de laboratorio', 'Otro'];

class FilaCita extends StatelessWidget {
  const FilaCita(this.cita, {super.key, required this.alCambiar});
  final Map<String, dynamic> cita;
  final VoidCallback alCambiar;
  @override
  Widget build(BuildContext context) {
    final estado = '${cita['estado']}';
    return Card(
      child: ListTile(
        leading: Text(horaCorta(cita['hora_inicio']), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
        title: Text('${cita['paciente']}', style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: Text('${cita['tipo']}'),
        trailing: Etiqueta(textoEstado(estado), colorEstado(estado)),
        onTap: () async {
          await abrir(context, DetalleCita(cita));
          alCambiar();
        },
      ),
    );
  }
}

class Agenda extends StatefulWidget {
  const Agenda({super.key});
  @override
  State<Agenda> createState() => _AgendaState();
}

class _AgendaState extends State<Agenda> {
  DateTime dia = DateTime.now();
  String filtro = 'Todas';
  int version = 0;

  @override
  Widget build(BuildContext context) {
    final lunes = dia.subtract(Duration(days: dia.weekday - 1));
    final mias = sesion.rol == 'medico' ? '&medico_id=${sesion.id}' : '';
    return Scaffold(
      appBar: AppBar(title: const Text('Agenda'), actions: [
        IconButton(
          icon: const Icon(Icons.calendar_month),
          onPressed: () async {
            final d = await showDatePicker(context: context, initialDate: dia, firstDate: DateTime(2024), lastDate: DateTime(2030));
            if (d != null) setState(() => dia = d);
          },
        ),
      ]),
      floatingActionButton: sesion.puedeCitas
          ? FloatingActionButton.extended(
              key: const Key('nuevaCita'),
              icon: const Icon(Icons.add),
              label: const Text('Nueva cita'),
              onPressed: () async {
                final guardada = await Navigator.of(context).push<DateTime>(MaterialPageRoute(builder: (_) => NuevaCita(dia: dia)));
                if (guardada != null) setState(() { dia = guardada; version = version + 1; });
              },
            )
          : null,
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10),
          child: Row(children: [
            for (var i = 0; i < 7; i++)
              Expanded(child: _Dia(lunes.add(Duration(days: i)), diasSemana[i], dia, (d) => setState(() => dia = d))),
          ]),
        ),
        SizedBox(
          height: 52,
          child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 12), children: [
            for (final f in ['Todas', 'En consulta', 'En espera', 'Confirmada', 'Pendiente'])
              Padding(
                padding: const EdgeInsets.all(4),
                child: ChoiceChip(label: Text(f), selected: filtro == f, onSelected: (_) => setState(() => filtro = f)),
              ),
          ]),
        ),
        Expanded(
          child: Cargador<List<Map<String, dynamic>>>(
            key: ValueKey('${isoDia(dia)}-$version'),
            cada: const Duration(seconds: 20),
            pedir: () => sesion.lista('/citas?fecha=${isoDia(dia)}$mias'),
            construir: (context, citas, recargar) {
              final ver = citas.where((c) => filtro == 'Todas' || c['estado'] == filtro).toList();
              return [
                if (ver.isEmpty) Vacio(filtro == 'Todas' ? 'No hay citas este día' : 'Sin citas con este estado', icono: Icons.event_busy),
                for (final c in ver) FilaCita(c, alCambiar: recargar),
              ];
            },
          ),
        ),
      ]),
    );
  }
}

class _Dia extends StatelessWidget {
  const _Dia(this.fecha, this.nombre, this.elegido, this.alElegir);
  final DateTime fecha, elegido;
  final String nombre;
  final ValueChanged<DateTime> alElegir;
  @override
  Widget build(BuildContext context) {
    final activo = isoDia(fecha) == isoDia(elegido);
    final colores = Theme.of(context).colorScheme;
    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: () => alElegir(fecha),
      child: Container(
        margin: const EdgeInsets.all(2),
        padding: const EdgeInsets.symmetric(vertical: 8),
        decoration: BoxDecoration(color: activo ? colores.primary : Theme.of(context).cardTheme.color, borderRadius: BorderRadius.circular(14)),
        child: Column(children: [
          Text(nombre, style: TextStyle(fontSize: 11, color: activo ? colores.onPrimary : Theme.of(context).hintColor)),
          Text('${fecha.day}', style: TextStyle(fontWeight: FontWeight.w800, color: activo ? colores.onPrimary : null)),
        ]),
      ),
    );
  }
}

class DetalleCita extends StatefulWidget {
  const DetalleCita(this.cita, {super.key});
  final Map<String, dynamic> cita;
  @override
  State<DetalleCita> createState() => _DetalleCitaState();
}

class _DetalleCitaState extends State<DetalleCita> {
  late String estado = '${widget.cita['estado']}';
  late Map<String, dynamic> c = widget.cita;
  bool cancelada = false;

  bool get cerrada => ['Atendida', 'Cancelada', 'No asistio'].contains(estado);

  Future<void> cambiar(String nuevo) async {
    if (nuevo == estado) return;
    if (nuevo == 'Cancelada' || nuevo == 'No asistio') {
      if (!await confirmar(context, '¿Marcar esta cita como "${textoEstado(nuevo)}"?', si: 'Sí')) return;
    }
    if (!mounted) return;
    if (await hacer(context, () => sesion.pedir('/citas/${c['id']}/estado', metodo: 'PATCH', cuerpo: {'estado': nuevo}), exito: 'Estado actualizado') && mounted) {
      setState(() => estado = nuevo);
    }
  }

  Future<void> recargar() async {
    try {
      final r = (await sesion.pedir('/citas/${c['id']}') as Map).cast<String, dynamic>();
      if (mounted) {
        setState(() {
          c = {...c, ...r};
          estado = '${r['estado']}';
        });
      }
    } on ErrorApi {
      // se queda con lo que ya mostraba
    }
  }

  @override
  Widget build(BuildContext context) {
    final pid = (c['paciente_id'] as num).toInt();
    final nombre = '${c['paciente']}';
    return Scaffold(
      appBar: AppBar(title: const Text('Cita')),
      body: ListView(padding: const EdgeInsets.only(bottom: 40), children: [
        const SizedBox(height: 12),
        Center(child: Avatar(nombre, radio: 38)),
        const SizedBox(height: 8),
        Text(nombre, textAlign: TextAlign.center, style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
        Text('${fechaCorta(c['fecha'])} · ${horaCorta(c['hora_inicio'])} · ${c['tipo']}', textAlign: TextAlign.center),
        if (c['medico'] != null) Text('${c['medico']}', textAlign: TextAlign.center),
        const SizedBox(height: 8),
        Center(child: Etiqueta(textoEstado(estado), colorEstado(estado))),
        if (c['motivo'] != null) Card(child: ListTile(title: const Text('Motivo'), subtitle: Text('${c['motivo']}'))),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
          child: Wrap(spacing: 8, runSpacing: 8, children: [
            if (sesion.puede('clinico') && !cerrada)
              FilledButton.icon(
                key: const Key('atender'),
                icon: const Icon(Icons.medical_services_outlined),
                label: const Text('Atender'),
                onPressed: () => abrir(context, NuevaConsulta(pid, nombre, citaId: (c['id'] as num).toInt(), motivo: c['motivo'] as String?)).then((_) => recargar()),
              ),
            if (sesion.puede('signos') && !cerrada)
              OutlinedButton.icon(
                key: const Key('signosCita'),
                icon: const Icon(Icons.monitor_heart_outlined),
                label: const Text('Signos'),
                onPressed: () => formSignos(context, pid, nombre, citaId: (c['id'] as num).toInt()),
              ),
            if (sesion.puedeCitas && !cerrada)
              OutlinedButton.icon(
                key: const Key('editarCita'),
                icon: const Icon(Icons.edit_calendar_outlined),
                label: const Text('Reprogramar'),
                onPressed: () => abrir(context, NuevaCita(dia: DateTime.tryParse('${c['fecha']}') ?? DateTime.now(), cita: c)).then((_) => recargar()),
              ),
            if (sesion.puede('cobros') && !['Cancelada', 'No asistio'].contains(estado))
              OutlinedButton.icon(
                key: const Key('cobrarCita'),
                icon: const Icon(Icons.payments_outlined),
                label: const Text('Cobrar'),
                onPressed: () => abrir(context, FormCobro(paciente: {'id': pid, 'nombre': nombre}, citaId: (c['id'] as num).toInt())),
              ),
            OutlinedButton.icon(icon: const Icon(Icons.folder_shared_outlined), label: const Text('Expediente'), onPressed: () => abrir(context, FichaPaciente(pid))),
            if (sesion.puedeCitas && !['Cancelada', 'Atendida'].contains(estado))
              OutlinedButton.icon(
                key: const Key('cancelarCita'),
                icon: const Icon(Icons.close, color: rojo),
                label: const Text('Cancelar cita', style: TextStyle(color: rojo)),
                onPressed: () => cambiar('Cancelada'),
              ),
          ]),
        ),
        if (sesion.puedeCitas) ...[
          const Titulo('Cambiar estado'),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Wrap(spacing: 8, runSpacing: 4, children: [
              for (final e in estadosCita) ChoiceChip(key: Key('estado-$e'), label: Text(textoEstado(e)), selected: estado == e, onSelected: (_) => cambiar(e)),
            ]),
          ),
        ],
      ]),
    );
  }
}

/// Cita nueva, o reprogramación si se pasa [cita]. [paciente] = {id, nombre} la deja elegida.
class NuevaCita extends StatefulWidget {
  const NuevaCita({super.key, required this.dia, this.paciente, this.cita});
  final DateTime dia;
  final Map<String, dynamic>? paciente;
  final Map<String, dynamic>? cita;
  @override
  State<NuevaCita> createState() => _NuevaCitaState();
}

class _NuevaCitaState extends State<NuevaCita> {
  List<Map<String, dynamic>> medicos = [];
  List<String> libres = [];
  Map<String, dynamic>? paciente;
  int? medico;
  String tipo = tiposCita.first;
  String? hora, error, notaHorario;
  late DateTime fecha;
  final motivo = TextEditingController();
  bool guardando = false;

  bool get edita => widget.cita != null;

  @override
  void initState() {
    super.initState();
    final hoy = DateUtils.dateOnly(DateTime.now());
    final c = widget.cita;
    if (c != null) {
      paciente = {'id': (c['paciente_id'] as num).toInt(), 'nombre': '${c['paciente']}'};
      medico = (c['medico_id'] as num?)?.toInt();
      tipo = tiposCita.contains(c['tipo']) ? '${c['tipo']}' : tiposCita.first;
      hora = horaCorta(c['hora_inicio']);
      motivo.text = '${c['motivo'] ?? ''}';
      fecha = DateUtils.dateOnly(DateTime.tryParse('${c['fecha']}') ?? hoy);
    } else {
      paciente = widget.paciente;
      fecha = widget.dia.isBefore(hoy) ? hoy : DateUtils.dateOnly(widget.dia);
    }
    cargar();
  }

  Future<void> cargar() async {
    try {
      final cat = await sesion.pedir('/catalogos');
      if (!mounted) return;
      setState(() {
        medicos = (cat['medicos'] as List).cast<Map<String, dynamic>>();
        // El médico de la cita puede estar desactivado: se agrega para no cambiarlo sin querer
        if (edita && medico != null && !medicos.any((m) => (m['id'] as num).toInt() == medico)) {
          medicos = [
            {'id': medico, 'nombre': '${widget.cita!['medico']} (inactivo)'},
            ...medicos,
          ];
        }
        medico ??= sesion.rol == 'medico' ? sesion.id : (medicos.firstOrNull?['id'] as num?)?.toInt();
      });
      await cargarHorarios();
    } on ErrorApi catch (e) {
      if (mounted) setState(() => error = e.mensaje);
    }
  }

  /// Minutos que dura la cita que se reprograma (el servidor la conserva); null si no tiene hora de fin.
  int? get duracion {
    int? minutos(Object? h) {
      final p = '${h ?? ''}'.split(':');
      final horas = int.tryParse(p.first), min = p.length > 1 ? int.tryParse(p[1]) : null;
      return horas == null || min == null ? null : horas * 60 + min;
    }

    final ini = minutos(widget.cita?['hora_inicio']), fin = minutos(widget.cita?['hora_fin']);
    return ini == null || fin == null || fin <= ini ? null : fin - ini;
  }

  Future<void> cargarHorarios() async {
    if (medico == null) return;
    try {
      final r = await sesion.pedir('/citas/disponibilidad?medico_id=$medico&fecha=${isoDia(fecha)}${edita ? '&excluir=${widget.cita!['id']}' : ''}${duracion == null ? '' : '&duracion=$duracion'}');
      if (!mounted) return;
      setState(() {
        libres = (r['horarios'] as List).cast<String>();
        if (!libres.contains(hora)) hora = null;
        notaHorario = r['abierto'] != true ? 'La clínica no atiende ese día' : (libres.isEmpty ? 'No quedan horarios libres' : null);
      });
    } on ErrorApi catch (e) {
      if (mounted) setState(() => notaHorario = e.mensaje);
    }
  }

  Future<void> guardar() async {
    if (paciente == null || hora == null) return setState(() => error = 'Elige paciente y hora');
    setState(() {
      guardando = true;
      error = null;
    });
    final cuerpo = {
      'paciente_id': paciente!['id'],
      'medico_id': medico,
      'fecha': isoDia(fecha),
      'hora_inicio': hora,
      'tipo': tipo,
      'motivo': motivo.text.trim().isEmpty ? null : motivo.text.trim(),
    };
    try {
      if (edita) {
        await sesion.pedir('/citas/${widget.cita!['id']}', metodo: 'PUT', cuerpo: cuerpo);
      } else {
        await sesion.pedir('/citas', metodo: 'POST', cuerpo: cuerpo);
      }
      if (!mounted) return;
      avisar(context, edita ? 'Cita actualizada' : 'Cita agendada');
      Navigator.pop(context, fecha);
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
    return Scaffold(
      appBar: AppBar(title: Text(edita ? 'Reprogramar cita' : 'Nueva cita')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (edita)
          InputDecorator(decoration: const InputDecoration(labelText: 'Paciente'), child: Text('${paciente!['nombre']}'))
        else
          CampoPaciente(paciente: paciente, alElegir: (p) => setState(() => paciente = p)),
        const SizedBox(height: 12),
        if (sesion.rol != 'medico' && medicos.isNotEmpty) ...[
          DropdownButtonFormField<int>(
            key: const Key('medicoCita'),
            value: medico,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Médico'),
            items: [for (final m in medicos) DropdownMenuItem(value: (m['id'] as num).toInt(), child: Text('${m['nombre']}'))],
            onChanged: (v) {
              setState(() => medico = v);
              cargarHorarios();
            },
          ),
          const SizedBox(height: 12),
        ],
        DropdownButtonFormField<String>(
          value: tipo,
          decoration: const InputDecoration(labelText: 'Tipo de cita'),
          items: [for (final t in tiposCita) DropdownMenuItem(value: t, child: Text(t))],
          onChanged: (v) => setState(() => tipo = v ?? tipo),
        ),
        const SizedBox(height: 12),
        OutlinedButton.icon(
          key: const Key('fechaCita'),
          icon: const Icon(Icons.calendar_month),
          label: Text('Fecha: ${fechaCorta(isoDia(fecha))}'),
          onPressed: () async {
            final hoy = DateUtils.dateOnly(DateTime.now());
            final d = await showDatePicker(context: context, initialDate: fecha.isBefore(hoy) ? hoy : fecha, firstDate: hoy, lastDate: hoy.add(const Duration(days: 365)));
            if (d == null) return;
            setState(() => fecha = d);
            cargarHorarios();
          },
        ),
        const Padding(padding: EdgeInsets.only(top: 14, bottom: 6), child: Text('Horarios libres', style: TextStyle(fontWeight: FontWeight.w700))),
        if (notaHorario != null) Text(notaHorario!),
        Wrap(spacing: 8, runSpacing: 4, children: [
          for (final h in libres) ChoiceChip(key: Key('hora-$h'), label: Text(h), selected: hora == h, onSelected: (_) => setState(() => hora = h)),
        ]),
        const SizedBox(height: 14),
        TextField(key: const Key('motivo'), controller: motivo, maxLength: 200, decoration: const InputDecoration(labelText: 'Motivo (opcional)')),
      ]),
      bottomNavigationBar: barraGuardar(
        error: error,
        llaveError: const Key('error-cita'),
        boton: FilledButton(key: const Key('agendar'), onPressed: guardando ? null : guardar, child: Text(edita ? 'Guardar cambios' : 'Agendar cita')),
      ),
    );
  }
}
