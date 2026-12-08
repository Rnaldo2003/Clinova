// Agenda, detalle de una cita y cita nueva.
import 'package:flutter/material.dart';
import '../api.dart';
import '../comun.dart';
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

  Future<void> cambiar(String nuevo) async {
    if (nuevo == estado) return;
    if (nuevo == 'Cancelada' || nuevo == 'No asistio') {
      final si = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          content: Text('¿Marcar esta cita como "${textoEstado(nuevo)}"?'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('No')),
            FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Sí')),
          ],
        ),
      );
      if (si != true) return;
    }
    try {
      await sesion.pedir('/citas/${widget.cita['id']}/estado', metodo: 'PATCH', cuerpo: {'estado': nuevo});
      if (!mounted) return;
      setState(() => estado = nuevo);
      avisar(context, 'Estado actualizado');
    } on ErrorApi catch (e) {
      if (mounted) avisar(context, e.mensaje, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.cita;
    return Scaffold(
      appBar: AppBar(title: const Text('Cita')),
      body: ListView(children: [
        Center(child: Avatar('${c['paciente']}', radio: 38)),
        const SizedBox(height: 8),
        Text('${c['paciente']}', textAlign: TextAlign.center, style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
        Text('${horaCorta(c['hora_inicio'])} · ${c['tipo']}', textAlign: TextAlign.center),
        const SizedBox(height: 8),
        Center(child: Etiqueta(textoEstado(estado), colorEstado(estado))),
        if (c['motivo'] != null) Card(child: ListTile(title: const Text('Motivo'), subtitle: Text('${c['motivo']}'))),
        Padding(
          padding: const EdgeInsets.all(16),
          child: FilledButton.icon(
            icon: const Icon(Icons.folder_shared_outlined),
            label: const Text('Ver expediente'),
            onPressed: () => abrir(context, FichaPaciente((c['paciente_id'] as num).toInt())),
          ),
        ),
        if (sesion.puedeCitas) ...[
          const Titulo('Cambiar estado'),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Wrap(spacing: 8, runSpacing: 4, children: [
              for (final e in estadosCita)
                ChoiceChip(key: Key('estado-$e'), label: Text(textoEstado(e)), selected: estado == e, onSelected: (_) => cambiar(e)),
            ]),
          ),
        ],
      ]),
    );
  }
}

class NuevaCita extends StatefulWidget {
  const NuevaCita({super.key, required this.dia});
  final DateTime dia;
  @override
  State<NuevaCita> createState() => _NuevaCitaState();
}

class _NuevaCitaState extends State<NuevaCita> {
  List<Map<String, dynamic>> pacientes = [], medicos = [];
  List<String> libres = [];
  int? paciente, medico;
  String tipo = tiposCita.first;
  String? hora, error, notaHorario;
  late DateTime fecha;
  final motivo = TextEditingController();
  bool guardando = false;

  @override
  void initState() {
    super.initState();
    final hoy = DateUtils.dateOnly(DateTime.now());
    fecha = widget.dia.isBefore(hoy) ? hoy : widget.dia;
    cargar();
  }

  Future<void> cargar() async {
    try {
      final p = await sesion.lista('/pacientes');
      final cat = await sesion.pedir('/catalogos');
      if (!mounted) return;
      setState(() {
        pacientes = p;
        medicos = (cat['medicos'] as List).cast<Map<String, dynamic>>();
        medico = sesion.rol == 'medico' ? sesion.id : (medicos.firstOrNull?['id'] as num?)?.toInt();
      });
      await cargarHorarios();
    } on ErrorApi catch (e) {
      if (mounted) setState(() => error = e.mensaje);
    }
  }

  Future<void> cargarHorarios() async {
    if (medico == null) return;
    try {
      final r = await sesion.pedir('/citas/disponibilidad?medico_id=$medico&fecha=${isoDia(fecha)}');
      if (!mounted) return;
      setState(() {
        libres = (r['horarios'] as List).cast<String>();
        hora = libres.contains(hora) ? hora : null;
        notaHorario = r['abierto'] != true ? 'La clínica no atiende ese día' : (libres.isEmpty ? 'No quedan horarios libres' : null);
      });
    } on ErrorApi catch (e) {
      if (mounted) setState(() => notaHorario = e.mensaje);
    }
  }

  Future<void> guardar() async {
    if (paciente == null || hora == null) return setState(() => error = 'Elige paciente y hora');
    setState(() { guardando = true; error = null; });
    try {
      await sesion.pedir('/citas', metodo: 'POST', cuerpo: {
        'paciente_id': paciente,
        'medico_id': medico,
        'fecha': isoDia(fecha),
        'hora_inicio': hora,
        'tipo': tipo,
        'motivo': motivo.text.trim().isEmpty ? null : motivo.text.trim(),
      });
      if (!mounted) return;
      avisar(context, 'Cita agendada');
      Navigator.pop(context, fecha);
    } on ErrorApi catch (e) {
      if (mounted) setState(() { guardando = false; error = e.mensaje; });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Nueva cita')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        DropdownButtonFormField<int>(
          key: const Key('paciente'),
          value: paciente,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'Paciente'),
          items: [for (final p in pacientes) DropdownMenuItem(value: (p['id'] as num).toInt(), child: Text('${p['nombres']} ${p['apellidos']}'))],
          onChanged: (v) => setState(() => paciente = v),
        ),
        const SizedBox(height: 12),
        if (sesion.rol != 'medico' && medicos.isNotEmpty) ...[
          DropdownButtonFormField<int>(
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
          icon: const Icon(Icons.calendar_month),
          label: Text('Fecha: ${fechaCorta(isoDia(fecha))}'),
          onPressed: () async {
            final hoy = DateUtils.dateOnly(DateTime.now());
            final d = await showDatePicker(context: context, initialDate: fecha, firstDate: hoy, lastDate: hoy.add(const Duration(days: 365)));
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
        if (error != null) Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(error!, style: const TextStyle(color: rojo))),
        FilledButton(key: const Key('agendar'), onPressed: guardando ? null : guardar, child: const Text('Agendar cita')),
      ]),
    );
  }
}
