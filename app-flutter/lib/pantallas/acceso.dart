// Inicio de sesión y cambio de contraseña.
import 'package:flutter/material.dart';
import '../api.dart';
import '../comun.dart';

class PantallaAcceso extends StatefulWidget {
  const PantallaAcceso({super.key, required this.alEntrar});
  final VoidCallback alEntrar;
  @override
  State<PantallaAcceso> createState() => _PantallaAccesoState();
}

class _PantallaAccesoState extends State<PantallaAcceso> {
  final correo = TextEditingController();
  final clave = TextEditingController();
  final servidor = TextEditingController(text: sesion.servidor);
  bool entrando = false, verClave = false, verServidor = false;
  String? error;

  Future<void> entrar() async {
    if (correo.text.trim().isEmpty || clave.text.isEmpty) {
      return setState(() => error = 'Completa tu correo y contraseña');
    }
    setState(() { entrando = true; error = null; });
    sesion.servidor = servidor.text.trim().replaceAll(RegExp(r'/+$'), '');
    try {
      await sesion.entrar(correo.text.trim(), clave.text);
      widget.alEntrar();
    } on ErrorApi catch (e) {
      sesion.salir();
      if (mounted) setState(() { entrando = false; error = e.mensaje; });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.all(24), children: [
          const SizedBox(height: 28),
          Image.asset('assets/logo.png', height: 74),
          const SizedBox(height: 28),
          Text('Bienvenido', textAlign: TextAlign.center, style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
          const SizedBox(height: 4),
          const Text('Inicia sesión para ver tu agenda y tus pacientes', textAlign: TextAlign.center),
          const SizedBox(height: 28),
          TextField(
            key: const Key('correo'),
            controller: correo,
            keyboardType: TextInputType.emailAddress,
            autocorrect: false,
            textInputAction: TextInputAction.next,
            decoration: const InputDecoration(labelText: 'Correo electrónico', prefixIcon: Icon(Icons.mail_outline)),
          ),
          const SizedBox(height: 12),
          TextField(
            key: const Key('clave'),
            controller: clave,
            obscureText: !verClave,
            onSubmitted: (_) => entrar(),
            decoration: InputDecoration(
              labelText: 'Contraseña',
              prefixIcon: const Icon(Icons.lock_outline),
              suffixIcon: IconButton(
                icon: Icon(verClave ? Icons.visibility : Icons.visibility_off),
                onPressed: () => setState(() => verClave = !verClave),
              ),
            ),
          ),
          if (error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(error!, style: const TextStyle(color: rojo))),
          const SizedBox(height: 18),
          FilledButton(key: const Key('entrar'), onPressed: entrando ? null : entrar, child: Text(entrando ? 'Entrando…' : 'Iniciar sesión')),
          const SizedBox(height: 20),
          TextButton(onPressed: () => setState(() => verServidor = !verServidor), child: const Text('Dirección del servidor')),
          if (verServidor)
            TextField(
              controller: servidor,
              keyboardType: TextInputType.url,
              autocorrect: false,
              decoration: const InputDecoration(helperText: 'Emulador: http://10.0.2.2:4000 · Teléfono: http:// y la IP de tu computadora · Por internet: https://', helperMaxLines: 3),
            ),
        ]),
      ),
    );
  }
}

class PantallaClave extends StatefulWidget {
  const PantallaClave({super.key, required this.alTerminar, this.obligatoria = false});
  final VoidCallback alTerminar;
  final bool obligatoria;
  @override
  State<PantallaClave> createState() => _PantallaClaveState();
}

class _PantallaClaveState extends State<PantallaClave> {
  final actual = TextEditingController();
  final nueva = TextEditingController();
  final repetir = TextEditingController();
  bool guardando = false;
  String? error;

  Future<void> guardar() async {
    if (actual.text.isEmpty || nueva.text.isEmpty) return setState(() => error = 'Completa los tres campos');
    if (nueva.text != repetir.text) return setState(() => error = 'Las contraseñas nuevas no coinciden');
    setState(() { guardando = true; error = null; });
    try {
      await sesion.cambiarClave(actual.text, nueva.text);
      if (!mounted) return;
      avisar(context, 'Contraseña actualizada');
      widget.alTerminar();
    } on ErrorApi catch (e) {
      if (mounted) setState(() { guardando = false; error = e.mensaje; });
    }
  }

  Widget campo(String llave, String etiqueta, TextEditingController c) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: TextField(key: Key(llave), controller: c, obscureText: true, decoration: InputDecoration(labelText: etiqueta)),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Cambiar contraseña'), automaticallyImplyLeading: !widget.obligatoria),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        if (widget.obligatoria)
          const Padding(
            padding: EdgeInsets.only(bottom: 16),
            child: Text('Tu contraseña es temporal o fácil de adivinar. Crea una nueva para continuar.'),
          ),
        campo('actual', 'Contraseña actual', actual),
        campo('nueva', 'Nueva (8 o más, letras y números)', nueva),
        campo('repetir', 'Repite la nueva', repetir),
        if (error != null) Padding(padding: const EdgeInsets.only(bottom: 12), child: Text(error!, style: const TextStyle(color: rojo))),
        FilledButton(key: const Key('guardarClave'), onPressed: guardando ? null : guardar, child: const Text('Cambiar contraseña')),
        if (widget.obligatoria)
          TextButton(
            onPressed: () {
              sesion.salir();
              widget.alTerminar();
            },
            child: const Text('Cerrar sesión'),
          ),
      ]),
    );
  }
}
