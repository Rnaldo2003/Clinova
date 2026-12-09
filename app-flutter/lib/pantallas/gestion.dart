// Cobros, inventario y reportes.
import 'package:flutter/material.dart';
import '../api.dart';
import '../comun.dart';
import '../formulario.dart';
import '../widgets.dart';
import 'pacientes.dart';

/* ============================== Cobros ============================== */

const metodosPago = [('Efectivo', 'Efectivo'), ('Tarjeta', 'Tarjeta'), ('Transferencia', 'Transferencia'), ('Otro', 'Otro')];

Color _colorCobro(String e) => switch (e) {
      'Pagado' => verde,
      'Parcial' => morado,
      'Pendiente' => ambar,
      'Vencido' => rojo,
      _ => const Color(0xFF64748B),
    };

class FilaCobro extends StatelessWidget {
  const FilaCobro(this.g, {super.key, required this.alVolver, this.conPaciente = false});
  final Map<String, dynamic> g;
  final VoidCallback alVolver;
  final bool conPaciente;
  @override
  Widget build(BuildContext context) => Card(
        child: ListTile(
          title: Text('${g['concepto'] ?? 'Cobro'}', style: const TextStyle(fontWeight: FontWeight.w700)),
          subtitle: Text('${conPaciente ? '${g['paciente']}\n' : ''}${fechaCorta(g['fecha'])} · ${dinero(g['monto_pagado'])} de ${dinero(g['monto_total'])}'),
          isThreeLine: conPaciente,
          trailing: Etiqueta('${g['estado']}', _colorCobro('${g['estado']}')),
          onTap: () => abrir(context, DetalleCobro((g['id'] as num).toInt())).then((_) => alVolver()),
        ),
      );
}

class ListaCobros extends StatefulWidget {
  const ListaCobros({super.key});
  @override
  State<ListaCobros> createState() => _ListaCobrosState();
}

class _ListaCobrosState extends State<ListaCobros> {
  String estado = '', q = '';
  int version = 0;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Cobros')),
      floatingActionButton: FloatingActionButton.extended(
        key: const Key('nuevoCobroLista'),
        icon: const Icon(Icons.add),
        label: const Text('Nuevo cobro'),
        onPressed: () async {
          await abrir(context, const FormCobro());
          if (mounted) setState(() => version++);
        },
      ),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 4),
          child: TextField(onChanged: (v) => setState(() => q = v), decoration: const InputDecoration(hintText: 'Paciente o concepto', prefixIcon: Icon(Icons.search))),
        ),
        SizedBox(
          height: 48,
          child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 12), children: [
            for (final e in const {'': 'Todos', 'porcobrar': 'Por cobrar', 'Pagado': 'Pagados', 'Anulado': 'Anulados'}.entries)
              Padding(padding: const EdgeInsets.all(4), child: ChoiceChip(label: Text(e.value), selected: estado == e.key, onSelected: (_) => setState(() => estado = e.key))),
          ]),
        ),
        Expanded(
          child: Cargador<(Map<String, dynamic>, List<Map<String, dynamic>>)>(
            key: ValueKey('$estado-$q-$version'),
            pedir: () async => ((await sesion.pedir('/pagos/resumen') as Map).cast<String, dynamic>(), await sesion.lista('/pagos?q=${Uri.encodeQueryComponent(q.trim())}${estado.isEmpty ? '' : '&estado=$estado'}')),
            construir: (context, d, recargar) {
              final (r, l) = d;
              return [
                Row(children: [
                  Expanded(child: _Cifra('Cobrado hoy', dinero(r['cobrado']), Icons.payments_outlined, verde)),
                  Expanded(child: _Cifra('Por cobrar', dinero(r['por_cobrar']), Icons.hourglass_bottom, ambar)),
                ]),
                if (l.isEmpty) const Vacio('No hay cobros', icono: Icons.payments_outlined),
                for (final g in l) FilaCobro(g, alVolver: recargar, conPaciente: true),
              ];
            },
          ),
        ),
      ]),
    );
  }
}

class _Cifra extends StatelessWidget {
  const _Cifra(this.etiqueta, this.valor, this.icono, this.color);
  final String etiqueta, valor;
  final IconData icono;
  final Color color;
  @override
  Widget build(BuildContext context) => Card(
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Icon(icono, color: color),
            const SizedBox(height: 6),
            Text(valor, style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
            Text(etiqueta, style: const TextStyle(fontSize: 12)),
          ]),
        ),
      );
}

class DetalleCobro extends StatelessWidget {
  const DetalleCobro(this.id, {super.key});
  final int id;
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('Cobro #$id')),
      body: Cargador<Map<String, dynamic>>(
        pedir: () async => (await sesion.pedir('/pagos/$id') as Map).cast<String, dynamic>(),
        construir: (context, g, recargar) {
          final abonos = (g['abonos'] as List).cast<Map<String, dynamic>>();
          final estado = '${g['estado']}';
          final saldo = num.tryParse('${g['saldo']}') ?? 0;
          return [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 14, 20, 4),
              child: Row(children: [
                Expanded(child: Text('${g['concepto']}', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800))),
                Etiqueta(estado, _colorCobro(estado)),
              ]),
            ),
            Padding(padding: const EdgeInsets.symmetric(horizontal: 20), child: Text('${g['paciente']} · ${fechaCorta(g['fecha'])}')),
            Row(children: [
              Expanded(child: _Cifra('Total', dinero(g['monto_total']), Icons.receipt_long_outlined, azulOscuro)),
              Expanded(child: _Cifra('Saldo', dinero(g['saldo']), Icons.hourglass_bottom, saldo > 0 ? ambar : verde)),
            ]),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Wrap(spacing: 8, runSpacing: 8, children: [
                if (estado != 'Anulado' && saldo > 0)
                  FilledButton.icon(
                    key: const Key('abonar'),
                    icon: const Icon(Icons.add),
                    label: const Text('Registrar pago'),
                    onPressed: () async {
                      final ok = await abrirFormulario(context, titulo: 'Pago del cobro #$id', textoBoton: 'Registrar pago', campos: [
                        CampoForm('monto', 'Monto (L)', tipo: Tipo.numero, requerido: true, inicial: saldo),
                        const CampoForm('metodo', 'Método de pago', tipo: Tipo.seleccion, requerido: true, inicial: 'Efectivo', opciones: metodosPago),
                      ], guardar: (d) => sesion.pedir('/pagos/$id/abonos', metodo: 'POST', cuerpo: d));
                      if (ok) recargar();
                    },
                  ),
                if (estado != 'Anulado' && sesion.puede('cobrosAnular'))
                  OutlinedButton.icon(
                    icon: const Icon(Icons.block, color: rojo),
                    label: const Text('Anular', style: TextStyle(color: rojo)),
                    onPressed: () async {
                      if (!await confirmar(context, '¿Anular este cobro? Queda el registro, pero deja de contar.', si: 'Anular', peligro: true)) return;
                      if (context.mounted && await hacer(context, () => sesion.pedir('/pagos/$id/anular', metodo: 'PATCH', cuerpo: {}), exito: 'Cobro anulado')) recargar();
                    },
                  ),
                OutlinedButton.icon(icon: const Icon(Icons.folder_shared_outlined), label: const Text('Expediente'), onPressed: () => abrir(context, FichaPaciente((g['paciente_id'] as num).toInt()))),
              ]),
            ),
            const Titulo('Pagos recibidos'),
            if (abonos.isEmpty) const Vacio('Todavía no hay pagos', icono: Icons.hourglass_empty),
            for (final a in abonos)
              Card(child: ListTile(title: Text(dinero(a['monto']), style: const TextStyle(fontWeight: FontWeight.w800)), subtitle: Text('${a['metodo']} · ${fechaCorta(a['fecha'])}${a['recibido_por'] != null ? ' · ${a['recibido_por']}' : ''}'))),
            const Padding(padding: EdgeInsets.all(16), child: Text('Control interno: este recibo no es una factura fiscal.', style: TextStyle(fontSize: 12))),
          ];
        },
      ),
    );
  }
}

class FormCobro extends StatefulWidget {
  const FormCobro({super.key, this.paciente, this.citaId});
  final Map<String, dynamic>? paciente;
  final int? citaId;
  @override
  State<FormCobro> createState() => _FormCobroState();
}

class _FormCobroState extends State<FormCobro> {
  Map<String, dynamic>? paciente;
  List<Map<String, dynamic>> servicios = [];
  int? servicio;
  final concepto = TextEditingController();
  final total = TextEditingController();
  final abono = TextEditingController();
  String metodo = 'Efectivo';
  String? error;
  bool guardando = false;

  @override
  void initState() {
    super.initState();
    paciente = widget.paciente;
    sesion.pedir('/catalogos').then((c) {
      if (mounted) setState(() => servicios = (c['servicios'] as List).cast<Map<String, dynamic>>());
    }).catchError((_) {});
  }

  Future<void> guardar() async {
    if (paciente == null) return setState(() => error = 'Elige un paciente');
    if (concepto.text.trim().isEmpty) return setState(() => error = 'Escribe el concepto del cobro');
    final t = num.tryParse(total.text.trim().replaceAll(',', '.'));
    if (t == null || t <= 0) return setState(() => error = 'El total debe ser mayor que cero');
    final a = abono.text.trim().isEmpty ? null : num.tryParse(abono.text.trim().replaceAll(',', '.'));
    if (abono.text.trim().isNotEmpty && a == null) return setState(() => error = 'El pago de ahora debe ser un número');
    setState(() {
      guardando = true;
      error = null;
    });
    try {
      await sesion.pedir('/pagos', metodo: 'POST', cuerpo: {'paciente_id': paciente!['id'], 'cita_id': widget.citaId, 'concepto': concepto.text.trim(), 'monto_total': t, 'abono': a, 'metodo': metodo});
      if (!mounted) return;
      avisar(context, 'Cobro registrado');
      Navigator.pop(context, true);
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
      appBar: AppBar(title: const Text('Nuevo cobro')),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 60), children: [
        CampoPaciente(paciente: paciente, alElegir: (p) => setState(() => paciente = p)),
        const SizedBox(height: 12),
        DropdownButtonFormField<int?>(
          key: const Key('servicioCobro'),
          value: servicio,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'Servicio'),
          items: [
            const DropdownMenuItem<int?>(value: null, child: Text('Otro concepto')),
            for (final s in servicios) DropdownMenuItem<int?>(value: (s['id'] as num).toInt(), child: Text('${s['nombre']} · ${dinero(s['precio'])}')),
          ],
          onChanged: (v) {
            setState(() => servicio = v);
            final s = servicios.where((x) => x['id'] == v).firstOrNull;
            if (s != null) {
              concepto.text = '${s['nombre']}';
              total.text = '${num.tryParse('${s['precio']}') ?? ''}';
            }
          },
        ),
        const SizedBox(height: 12),
        TextField(key: const Key('conceptoCobro'), controller: concepto, decoration: const InputDecoration(labelText: 'Concepto *')),
        const SizedBox(height: 12),
        TextField(key: const Key('totalCobro'), controller: total, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: const InputDecoration(labelText: 'Total (L) *')),
        const SizedBox(height: 12),
        TextField(key: const Key('abonoCobro'), controller: abono, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: const InputDecoration(labelText: 'Paga ahora (L)', helperText: 'Déjalo vacío si paga después')),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          value: metodo,
          decoration: const InputDecoration(labelText: 'Método de pago'),
          items: [for (final m in metodosPago) DropdownMenuItem(value: m.$1, child: Text(m.$2))],
          onChanged: (v) => setState(() => metodo = v ?? metodo),
        ),
      ]),
      bottomNavigationBar: barraGuardar(
        error: error,
        llaveError: const Key('error-cobro'),
        boton: FilledButton(key: const Key('guardarCobro'), onPressed: guardando ? null : guardar, child: const Text('Registrar cobro')),
      ),
    );
  }
}

/* ============================== Inventario ============================== */

const tiposInventario = [('Medicamento', 'Medicamento'), ('Material', 'Material'), ('Insumo', 'Insumo')];

List<CampoForm> _camposArticulo(Map<String, dynamic>? a) => [
      CampoForm('nombre', 'Nombre', requerido: true, inicial: a?['nombre']),
      CampoForm('tipo', 'Tipo', tipo: Tipo.seleccion, requerido: true, inicial: a?['tipo'] ?? 'Medicamento', opciones: tiposInventario),
      if (a == null) const CampoForm('existencia', 'Existencia inicial', tipo: Tipo.numero, inicial: 0),
      CampoForm('stock_minimo', 'Stock mínimo', tipo: Tipo.numero, inicial: a?['stock_minimo'] ?? 0, ayuda: 'Avisa cuando queda esto o menos'),
      CampoForm('lote', 'Lote', inicial: a?['lote']),
      CampoForm('vencimiento', 'Vencimiento', tipo: Tipo.fecha, inicial: a?['vencimiento'] == null ? null : '${a!['vencimiento']}'.split(' ').first),
      CampoForm('proveedor', 'Proveedor', inicial: a?['proveedor']),
    ];

class ListaInventario extends StatefulWidget {
  const ListaInventario({super.key});
  @override
  State<ListaInventario> createState() => _ListaInventarioState();
}

class _ListaInventarioState extends State<ListaInventario> {
  String tipo = '', q = '';
  bool bajo = false;
  int version = 0;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Inventario')),
      floatingActionButton: sesion.puede('inventario')
          ? FloatingActionButton.extended(
              key: const Key('nuevoArticulo'),
              icon: const Icon(Icons.add),
              label: const Text('Artículo'),
              onPressed: () async {
                final ok = await abrirFormulario(context, titulo: 'Nuevo artículo', textoBoton: 'Crear', campos: _camposArticulo(null), guardar: (d) => sesion.pedir('/inventario', metodo: 'POST', cuerpo: d));
                if (ok && mounted) setState(() => version++);
              },
            )
          : null,
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 4),
          child: TextField(onChanged: (v) => setState(() => q = v), decoration: const InputDecoration(hintText: 'Buscar artículo', prefixIcon: Icon(Icons.search))),
        ),
        SizedBox(
          height: 48,
          child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 12), children: [
            for (final e in const {'': 'Todos', 'Medicamento': 'Medicamentos', 'Material': 'Material', 'Insumo': 'Insumos'}.entries)
              Padding(padding: const EdgeInsets.all(4), child: ChoiceChip(label: Text(e.value), selected: !bajo && tipo == e.key, onSelected: (_) => setState(() {
                tipo = e.key;
                bajo = false;
              }))),
            Padding(padding: const EdgeInsets.all(4), child: ChoiceChip(label: const Text('Stock bajo'), selected: bajo, onSelected: (_) => setState(() {
                tipo = '';
                bajo = !bajo;
              }))),
          ]),
        ),
        Expanded(
          child: Cargador<List<Map<String, dynamic>>>(
            key: ValueKey('$tipo-$bajo-$version'),
            pedir: () => sesion.lista('/inventario${bajo ? '?bajo=1' : ''}'),
            construir: (context, lista, recargar) {
              final nq = q.trim().toLowerCase();
              final ver = lista.where((a) => (tipo.isEmpty || a['tipo'] == tipo) && '${a['nombre']}'.toLowerCase().contains(nq)).toList();
              return [
                if (ver.isEmpty) const Vacio('No hay artículos', icono: Icons.inventory_2_outlined),
                for (final a in ver)
                  Card(
                    child: ListTile(
                      title: Text('${a['nombre']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                      subtitle: Text('${a['tipo']} · mínimo ${a['stock_minimo']}${a['vencimiento'] != null ? ' · vence ${fechaCorta(a['vencimiento'])}' : ''}'),
                      trailing: Etiqueta('${a['existencia']}', (a['existencia'] as num) <= (a['stock_minimo'] as num) ? rojo : verde),
                      onTap: () => abrir(context, DetalleArticulo(a)).then((_) => recargar()),
                    ),
                  ),
              ];
            },
          ),
        ),
      ]),
    );
  }
}

class DetalleArticulo extends StatefulWidget {
  const DetalleArticulo(this.articulo, {super.key});
  final Map<String, dynamic> articulo;
  @override
  State<DetalleArticulo> createState() => _DetalleArticuloState();
}

class _DetalleArticuloState extends State<DetalleArticulo> {
  late Map<String, dynamic> a = widget.articulo;
  int version = 0;

  @override
  Widget build(BuildContext context) {
    final id = (a['id'] as num).toInt();
    return Scaffold(
      appBar: AppBar(title: Text('${a['nombre']}')),
      body: Cargador<List<Map<String, dynamic>>>(
        key: ValueKey(version),
        pedir: () async {
          final lista = await sesion.lista('/inventario');
          final fresco = lista.where((x) => x['id'] == a['id']).firstOrNull;
          if (fresco != null) a = fresco;
          return sesion.lista('/inventario/$id/movimientos');
        },
        construir: (context, movs, recargar) => [
          Row(children: [
            Expanded(child: _Cifra('Existencia', '${a['existencia']}', Icons.inventory_2_outlined, (a['existencia'] as num) <= (a['stock_minimo'] as num) ? rojo : verde)),
            Expanded(child: _Cifra('Mínimo', '${a['stock_minimo']}', Icons.flag_outlined, azulOscuro)),
          ]),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Dato('Tipo', a['tipo']),
                Dato('Lote', a['lote']),
                Dato('Vencimiento', a['vencimiento'] == null ? null : fechaCorta(a['vencimiento'])),
                Dato('Proveedor', a['proveedor']),
              ]),
            ),
          ),
          if (sesion.puede('inventario'))
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Wrap(spacing: 8, runSpacing: 8, children: [
                FilledButton.icon(
                  key: const Key('registrarMovimiento'),
                  icon: const Icon(Icons.swap_vert),
                  label: const Text('Registrar movimiento'),
                  onPressed: () async {
                    final ok = await abrirFormulario(context, titulo: 'Movimiento · ${a['nombre']}', textoBoton: 'Registrar', campos: const [
                      CampoForm('tipo', 'Tipo', tipo: Tipo.seleccion, requerido: true, inicial: 'Entrada', opciones: [('Entrada', 'Entrada (suma)'), ('Salida', 'Salida (resta)'), ('Ajuste', 'Ajuste (corrige, puede ser negativo)')]),
                      CampoForm('cantidad', 'Cantidad', tipo: Tipo.numero, requerido: true),
                      CampoForm('motivo', 'Motivo'),
                    ], guardar: (d) => sesion.pedir('/inventario/$id/movimiento', metodo: 'POST', cuerpo: d));
                    if (ok) setState(() => version++);
                  },
                ),
                OutlinedButton.icon(
                  icon: const Icon(Icons.edit_outlined),
                  label: const Text('Editar'),
                  onPressed: () async {
                    final ok = await abrirFormulario(context, titulo: 'Editar artículo', campos: _camposArticulo(a), guardar: (d) => sesion.pedir('/inventario/$id', metodo: 'PUT', cuerpo: d));
                    if (ok) setState(() => version++);
                  },
                ),
                if (sesion.puede('admin'))
                  OutlinedButton.icon(
                    icon: const Icon(Icons.delete_outline, color: rojo),
                    label: const Text('Eliminar', style: TextStyle(color: rojo)),
                    onPressed: () async {
                      if (!await confirmar(context, '¿Eliminar "${a['nombre']}" y sus movimientos?', si: 'Eliminar', peligro: true)) return;
                      if (context.mounted && await hacer(context, () => sesion.pedir('/inventario/$id', metodo: 'DELETE'), exito: 'Artículo eliminado') && context.mounted) Navigator.pop(context);
                    },
                  ),
              ]),
            ),
          const Titulo('Movimientos'),
          if (movs.isEmpty) const Vacio('Sin movimientos', icono: Icons.swap_vert),
          for (final m in movs)
            Card(
              child: ListTile(
                leading: Icon(m['tipo'] == 'Salida' ? Icons.arrow_upward : Icons.arrow_downward, color: m['tipo'] == 'Salida' ? rojo : verde),
                title: Text('${m['tipo']} · ${m['cantidad']}'),
                subtitle: Text('${fechaCorta(m['creado_en'])}${m['motivo'] != null ? ' · ${m['motivo']}' : ''}'),
              ),
            ),
        ],
      ),
    );
  }
}

/* ============================== Reportes ============================== */

class Reportes extends StatefulWidget {
  const Reportes({super.key});
  @override
  State<Reportes> createState() => _ReportesState();
}

class _ReportesState extends State<Reportes> {
  int dias = 30;
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Reportes')),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: SegmentedButton<int>(
            segments: const [ButtonSegment(value: 7, label: Text('7 días')), ButtonSegment(value: 30, label: Text('30 días')), ButtonSegment(value: 90, label: Text('90 días'))],
            selected: {dias},
            onSelectionChanged: (s) => setState(() => dias = s.first),
          ),
        ),
        Expanded(
          child: Cargador<Map<String, dynamic>>(
            key: ValueKey(dias),
            pedir: () async {
              final hoy = DateTime.now();
              return (await sesion.pedir('/reportes?desde=${isoDia(hoy.subtract(Duration(days: dias - 1)))}&hasta=${isoDia(hoy)}') as Map).cast<String, dynamic>();
            },
            construir: (context, r, recargar) {
              final t = (r['totales'] as Map).cast<String, dynamic>();
              final medicos = (r['por_medico'] as List).cast<Map<String, dynamic>>();
              final diag = (r['diagnosticos'] as List).cast<Map<String, dynamic>>();
              final estados = (r['estados'] as List).cast<Map<String, dynamic>>();
              final ing = r['ingresos'] as Map?;
              return [
                Row(children: [
                  Expanded(child: _Cifra('Citas', '${t['citas']}', Icons.event_outlined, azulOscuro)),
                  Expanded(child: _Cifra('Atendidas', '${t['atendidas']}', Icons.check_circle_outline, verde)),
                ]),
                Row(children: [
                  Expanded(child: _Cifra('Ausentismo', '${t['ausentismo']}%', Icons.person_off_outlined, ambar)),
                  Expanded(child: _Cifra('Consultas', '${t['consultas']}', Icons.medical_services_outlined, morado)),
                ]),
                Row(children: [
                  Expanded(child: _Cifra('Pacientes nuevos', '${t['pacientes_nuevos']}', Icons.person_add_alt, azulOscuro)),
                  Expanded(child: _Cifra('Órdenes de lab.', '${t['ordenes_laboratorio']}', Icons.science_outlined, verde)),
                ]),
                if (ing != null) ...[
                  const Titulo('Ingresos'),
                  Row(children: [
                    Expanded(child: _Cifra('Cobrado', dinero(ing['total']), Icons.payments_outlined, verde)),
                    Expanded(child: _Cifra('Por cobrar', dinero(ing['por_cobrar']), Icons.hourglass_bottom, ambar)),
                  ]),
                  for (final m in (ing['por_metodo'] as List)) Card(child: ListTile(dense: true, title: Text('${m['metodo']}'), trailing: Text(dinero(m['total']), style: const TextStyle(fontWeight: FontWeight.w800)))),
                ],
                const Titulo('Citas por estado'),
                for (final e in estados) Card(child: ListTile(dense: true, title: Text(textoEstado('${e['estado']}')), trailing: Text('${e['total']}', style: const TextStyle(fontWeight: FontWeight.w800)))),
                const Titulo('Por médico'),
                if (medicos.isEmpty) const Vacio('Sin citas en el periodo'),
                for (final m in medicos) Card(child: ListTile(title: Text('${m['medico']}'), subtitle: Text('${m['citas']} citas · ${m['atendidas']} atendidas · ${m['ausencias']} ausencias'))),
                const Titulo('Diagnósticos más frecuentes'),
                if (diag.isEmpty) const Vacio('Sin consultas en el periodo'),
                for (final d in diag) Card(child: ListTile(dense: true, title: Text('${d['diagnostico']}${d['cie10'] != null ? ' · ${d['cie10']}' : ''}'), trailing: Text('${d['total']}', style: const TextStyle(fontWeight: FontWeight.w800)))),
              ];
            },
          ),
        ),
      ]),
    );
  }
}
