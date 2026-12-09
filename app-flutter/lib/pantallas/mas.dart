// Pestaña "Más": módulos según el rol, perfil y cierre de sesión.
import 'package:flutter/material.dart';
import '../api.dart';
import '../comun.dart';
import 'admin.dart';
import 'clinico.dart';
import 'gestion.dart';
import 'principal.dart';

class Mas extends StatelessWidget {
  const Mas({super.key, required this.alSalir});
  final VoidCallback alSalir;

  @override
  Widget build(BuildContext context) {
    final nombre = '${sesion.yo['nombre'] ?? ''}';
    final modulos = <(String, String, IconData, Widget)>[
      if (sesion.puede('clinicoVer')) ('consultas', 'Consultas', Icons.medical_services_outlined, const ListaConsultas()),
      if (sesion.puede('clinicoVer')) ('recetas', 'Recetas', Icons.medication_outlined, const ListaRecetas()),
      if (sesion.puede('labVer')) ('laboratorio', 'Laboratorio', Icons.science_outlined, const ListaLaboratorio()),
      if (sesion.puede('segVer')) ('seguimientos', 'Seguimientos', Icons.update, const ListaSeguimientos()),
      if (sesion.puede('cobros')) ('cobros', 'Cobros', Icons.payments_outlined, const ListaCobros()),
      ('inventario', 'Inventario', Icons.inventory_2_outlined, const ListaInventario()),
      if (sesion.puede('reportes') || sesion.puede('admin')) ('reportes', 'Reportes', Icons.bar_chart, const Reportes()),
      if (sesion.puede('admin')) ('personal', 'Personal', Icons.badge_outlined, const ListaUsuarios()),
      if (sesion.puede('admin')) ('clinica', 'Clínica', Icons.local_hospital_outlined, const PantallaClinica()),
      if (sesion.puede('admin')) ('servicios', 'Servicios', Icons.sell_outlined, const PantallaServicios()),
      if (sesion.puede('admin')) ('automatizaciones', 'Automatizaciones', Icons.auto_mode, const PantallaAutomatizaciones()),
      if (sesion.puede('admin')) ('bitacora', 'Bitácora', Icons.history, const PantallaBitacora()),
    ];
    return Scaffold(
      appBar: AppBar(title: const Text('Más')),
      body: ListView(padding: const EdgeInsets.only(bottom: 40), children: [
        Card(
          child: ListTile(
            key: const Key('abrirPerfil'),
            leading: Avatar(nombre),
            title: Text(nombre, style: const TextStyle(fontWeight: FontWeight.w800)),
            subtitle: Text('${sesion.yo['especialidad'] ?? Perfil.roles[sesion.rol] ?? sesion.rol}\n${sesion.yo['email'] ?? ''}'),
            isThreeLine: true,
            trailing: const Icon(Icons.chevron_right),
            onTap: () => abrir(context, Scaffold(appBar: AppBar(title: const Text('Perfil')), body: Perfil(alSalir: alSalir))),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
          child: GridView.count(
            crossAxisCount: 3,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
            childAspectRatio: 1.05,
            children: [
              for (final m in modulos)
                Card(
                  margin: EdgeInsets.zero,
                  child: InkWell(
                    key: Key('mas-${m.$1}'),
                    borderRadius: BorderRadius.circular(18),
                    onTap: () => abrir(context, m.$4),
                    child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                      Icon(m.$3, size: 28, color: Theme.of(context).colorScheme.primary),
                      const SizedBox(height: 8),
                      Padding(padding: const EdgeInsets.symmetric(horizontal: 4), child: Text(m.$2, textAlign: TextAlign.center, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700))),
                    ]),
                  ),
                ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(16),
          child: OutlinedButton.icon(key: const Key('salir'), onPressed: alSalir, icon: const Icon(Icons.logout, color: rojo), label: const Text('Cerrar sesión', style: TextStyle(color: rojo))),
        ),
      ]),
    );
  }
}
