# Clinova

Sistema de gestión médica para clínicas y consultorios — proyecto de la clase de Aplicaciones de Vanguardia.

## Contenido

| Archivo / carpeta | Qué es |
|---|---|
| `login.html` | Pantalla de inicio de sesión (llama a la API) |
| `portal.html` + `portal/` | **Portal de pacientes** (pensado para celular): citas, recetas, mensajes con la clínica y perfil |
| `Clinnova.html` + `panel/` | Panel web completo (ver abajo). `panel/app.js` es el núcleo y `panel/views/` tiene una sección por archivo |
| `clinnova.sql` | Script de la base de datos MySQL `clinnova` (tablas + datos de ejemplo) |
| `backend/` | API REST en Node.js + Express + MySQL + MongoDB — ver [backend/README.md](backend/README.md) |
| `Sistema_para_Doctores.docx` | Documento de presentación del producto |
| `app-movil/` | App móvil del personal (HTML/CSS/JS) — con la API corriendo muestra datos reales (http://localhost:4000/app-movil/index.html); sin servidor lo avisa y ofrece un modo demo |
| `mockups/` | Mockups de las pantallas de la app móvil |
| `ENTREGA_AVANCE_2.md` | Documentación del Avance 2 (frontend y mockups) |

## Panel web

| Sección | Qué se puede hacer |
|---|---|
| **Inicio** | Citas de hoy, sala de espera, atendidas, mensajes sin leer, stock bajo, siguiente paciente y gráficas |
| **Pacientes** | Buscar, registrar (con expediente automático), editar y desactivar |
| **Agenda** | Citas por día y médico, cambiar estado, agendar, reprogramar, cancelar, signos vitales y "Atender" |
| **Expediente** | Ficha completa con alergias, consultas, recetas, citas, signos vitales, seguimientos, documentos, constancias, cobros y actividad |
| **Consultas** | Atender (motivo, exploración, diagnóstico CIE-10, tratamiento y receta en una sola pantalla), ver y editar |
| **Recetas** | Lista, nueva receta, imprimir / guardar PDF y anular (no se borra: *Ver anuladas* muestra cuándo) |
| **Laboratorio** | Pedir estudios, cargar resultados, revisarlos e imprimirlos. El paciente los ve cuando el médico los marca como revisados |
| **Seguimientos** | Controles pendientes, atrasados y de hoy; se crean desde la consulta o el expediente |
| **Cobros** | Cobrar una cita o un servicio, abonos, anular, caja del día, cuentas por cobrar y recibo imprimible |
| **Reportes** | Citas, ausentismo, diagnósticos frecuentes, actividad por médico e ingresos (solo admin), con impresión y exportación |
| **Mensajes** | Chat con cada paciente y registro de mensajes recibidos (MongoDB) |
| **Inventario** | Existencias, entradas/salidas/ajustes, historial, alertas de stock bajo y vencimiento |
| **Configuración** | Mi perfil y contraseña; usuarios del personal y bitácora (solo admin) |

Arriba: búsqueda de pacientes (**Ctrl + K**) y campana de notificaciones.
### Permisos por rol

| Acción | Admin | Médico | Enfermería | Recepción | Laboratorio |
|---|---|---|---|---|---|
| Ver consultas, recetas, signos y antecedentes | Sí | Sí | Sí | No | No |
| Crear consultas y recetas | Sí | Sí | No | No | No |
| Registrar y editar pacientes | Sí | Sí | Sí | Sí | No |
| Desactivar pacientes y exportar listas | Sí | No | No | No | No |
| Agendar y cambiar citas | Sí | Sí | Sí | Sí | No |
| Mensajes con pacientes | Sí | Sí | Sí | Sí | No |
| Modificar inventario (eliminar: solo admin) | Sí | No | Sí | No | No |
| Ver órdenes de laboratorio | Sí | Sí | Sí | No | Sí |
| Pedir estudios y marcarlos revisados | Sí | Sí | No | No | No |
| Cargar resultados | Sí | No | No | No | Sí |
| Ver seguimientos y marcarlos hechos | Sí | Sí | Sí | Sí | No |
| Crear y editar seguimientos | Sí | Sí | Sí | No | No |
| Cobrar y registrar pagos (anular: solo admin) | Sí | No | No | Sí | No |
| Reportes (los ingresos: solo admin) | Sí | Sí | No | No | No |
| Documentos del paciente | Sí | Sí | Sí | No | Solo resultados |
| Compartir documentos con el paciente | Sí | Sí | No | No | No |
| Emitir constancias, incapacidades y referencias | Sí | Sí | No | No | No |
| Enviar recordatorios de citas | Sí | No | No | Sí | No |
| Crear plantillas de consulta (usarlas: también enfermería puede verlas) | Sí | Sí | No | No | No |
| Datos de la clínica, servicios, precios y especialidades | Sí | No | No | No | No |
| Usuarios y bitácora | Sí | No | No | No | No |

### Documentos, recordatorios y actividad

- **Documentos:** PDF, PNG o JPG de hasta 8 MB. Se guardan en `backend/uploads/` (no se sube a git; inclúyela en tus respaldos). El paciente solo ve los marcados como **Visible**.
- **Constancias y referencias:** se emiten desde la pestaña *Constancias* del expediente y el paciente las ve en su portal.
- **Recordatorios:** en Agenda → *Recordatorios* se avisa por correo a quienes tienen cita (por defecto, mañana). Sin `SMTP_*` en `.env` los correos solo se muestran en la terminal y no se marcan como enviados. Para el envío automático (cada hora, de 8:00 a 18:00) pon `RECORDATORIOS_AUTO=1`.
- **Cobros:** son control interno; el recibo no es una factura fiscal y no se guardan datos de tarjetas.
- **Actividad:** la bitácora registra los cambios y también quién abrió un expediente, consulta, receta, resultado o documento. El admin la ve en el expediente (pestaña *Actividad*).

## App Android (Flutter)

En `app-flutter/` está la aplicación del personal: acceso, inicio, agenda y citas nuevas con horarios libres, pacientes, expediente, consulta, mensajes, notificaciones y perfil.

```bash
cd app-flutter
flutter run                      # con el emulador abierto y la API prendida
flutter build apk --release      # genera el instalable en build/app/outputs/flutter-apk/
```

- En el emulador la API se encuentra en `http://10.0.2.2:4000` (ya viene puesto). En un teléfono real, toca **Dirección del servidor** y pon `http://`, la IP de la computadora y `:4000`.
- `http://` solo funciona dentro de la red local (los datos viajan sin cifrar por esa red). Para usar la app por internet, la API debe tener `https://`.
- La sesión se cierra al cerrar la app.
- Si la carpeta del proyecto está dentro de OneDrive, la compilación puede fallar porque bloquea archivos temporales: reintenta o saca el proyecto de OneDrive.
- Prueba automática (usa datos de prueba): `flutter test integration_test --dart-define=CORREO=... --dart-define=CLAVE=... --dart-define=NUEVA=...`

### Firmar la app (opcional)

Para pruebas no hace falta: sin clave propia, la app se firma con la de depuración de tu computadora. Créala antes de repartir la app al personal de una clínica (para poder actualizarla siempre, aunque cambies de computadora) o de publicarla en Google Play, que la exige. Solo se hace una vez:

1. Genera la clave fuera del proyecto (`keytool` viene con Java y te pedirá una contraseña):

   ```powershell
   keytool -genkeypair -v -keystore "$HOME\clinnova.jks" -storetype PKCS12 -keyalg RSA -keysize 2048 -validity 10000 -alias clinnova
   ```

2. Crea `app-flutter/android/key.properties` (git lo ignora), con `/` en la ruta:

   ```properties
   storeFile=C:/Users/TU_USUARIO/clinnova.jks
   storePassword=TU_CONTRASEÑA
   keyAlias=clinnova
   keyPassword=TU_CONTRASEÑA
   ```

- Guarda copia de `clinnova.jks` y su contraseña: sin ellas no podrás publicar actualizaciones de la app.
- Usa solo letras sin tilde, números y guiones en la contraseña; otros signos pueden leerse mal en ese archivo.
- Si un teléfono ya tiene la app firmada con la clave de depuración, hay que desinstalarla antes de instalar la nueva. Los datos están en el servidor y no se pierden.

## Trabajo diario

- **Ajustes de la clínica** (Configuración, solo admin): nombre y dirección que salen en recetas, constancias y recordatorios; horario y días de atención; servicios con duración y precio; especialidades.
- **Plantillas de consulta:** en *Nueva consulta* se elige una y se llenan los campos, la receta y el control. Lo escrito se puede **guardar como plantilla**, propia o compartida.
- **Repetir receta:** desde Recetas, el expediente o la consulta; también *Repetir la última receta* al atender.
- **Horarios libres:** al agendar o reprogramar se muestran las horas disponibles del médico. El portal usa el mismo horario.
- **Mensajes por área:** el paciente elige a quién escribe y el aviso llega a quien corresponde. Cada rol empieza en *Mi área* y puede ver *Todas*.

| Área | A quién se avisa |
|---|---|
| Clínica | El médico que atiende al paciente y enfermería |
| Recepción (citas) | Recepción |
| Pagos y trámites | Recepción y administración |
| Laboratorio | El médico que atiende al paciente y recepción |

## Automatizaciones

El admin las enciende o apaga en **Configuración → Automatizaciones**, donde también puede **Revisar ahora**.

| Qué pasa | Cuándo | A quién |
|---|---|---|
| Cita agendada, reprogramada, confirmada o cancelada | Al momento | Paciente |
| Resultado revisado o documento compartido | Al momento | Paciente |
| Respuesta de "fuera de horario" (una al día) | Al momento | Paciente |
| Recordatorio de la cita de mañana y del control pendiente | Revisión periódica | Paciente |
| Controles por atender, citas de mañana sin confirmar, mensajes sin respuesta (más de 4 h), órdenes de laboratorio atrasadas y productos por vencer | Revisión periódica | Personal según su rol |
| Marcar "No asistió" las citas viejas sin cerrar (apagado de fábrica) | Revisión periódica | — |

- La revisión periódica corre cada 10 minutos, de 7:00 a 19:00, mientras la API está prendida. `AUTOMATIZACIONES=0` la apaga.
- Los mensajes al paciente llegan a su **portal**; sin portal no se envían. Estas automatizaciones no mandan correos ni SMS.
- Nada se repite: cada aviso queda anotado en MongoDB (colección `automaticos`).

## Seguridad

- **Contraseñas:** mínimo 8 caracteres, con letras y números; se rechazan las más comunes y las que contienen el correo.
- **Cambio obligatorio:** las contraseñas que pone la clínica (usuario nuevo, restablecida o acceso al portal) y las inseguras, como las de prueba, deben cambiarse al entrar. Hasta entonces la API no responde nada más.
- **Sesiones:** al cambiar o restablecer una contraseña, las sesiones abiertas antes dejan de servir.
- **Intentos:** 5 contraseñas incorrectas por correo (o 30 desde la misma dirección) obligan a esperar 15 minutos.
- **CORS:** el sistema que sirve la API funciona sin configurar nada. Otras direcciones se agregan en `CORS_ORIGINS`; si abres los `.html` con doble clic necesitas `CORS_PERMITIR_ARCHIVOS=1`.
- **Para demostraciones** con las cuentas de prueba sin cambiar claves: `EXIGIR_CAMBIO_PASSWORD=0` en `.env`. No lo uses con datos reales.

Antes de usarlo con pacientes reales: servirlo por **HTTPS** (con `NODE_ENV=production` y `TRUST_PROXY=1` si hay un proxy), poner un `JWT_SECRET` propio, un usuario de MySQL que no sea `root`, contraseña en MongoDB y respaldos.

## Portal de pacientes

Abre **http://localhost:4000/portal.html** (o el botón "¿Eres paciente?" del login).
Paciente de prueba: `maria.lopez@correo.hn` / `123456`.

- **Inicio:** próxima cita, mensajes nuevos, recetas y alergias registradas.
- **Citas:** ver próximas y anteriores, **solicitar** (elige médico, día y una hora libre) y cancelar. La clínica recibe el aviso y la cita queda "Por confirmar".
- **Mensajes:** chat con la clínica. Lo que escribe el paciente le llega al personal en Mensajes (con notificación), y las respuestas del personal le llegan aquí. El personal ve "Visto" cuando el paciente las leyó.
- **Recetas:** sus recetas con opción de imprimir.
- **Resultados y documentos:** laboratorio revisado, documentos compartidos, constancias y referencias.
- **Controles pendientes:** en Inicio ve cuándo le pidió volver su médico.
- **Perfil:** sus datos, editar contacto, cambiar contraseña y resumen de consultas.

Para darle acceso a un paciente: **Expediente → "Dar acceso al portal"** (correo y contraseña inicial).
El token del paciente solo sirve para `/api/portal`: no puede ver nada del personal ni de otros pacientes.

## Recuperar contraseña

En el login (personal) y en el portal (pacientes): **"¿Olvidaste tu contraseña?"** → se envía un enlace que vence en 30 minutos.
- Si en `backend/.env` configuras `SMTP_*` (por ejemplo un Gmail con contraseña de aplicación), llega por correo.
- Si no, **el enlace aparece en la terminal** donde corre `npm run dev`.

Los enlaces se guardan en MongoDB (colección `recuperaciones`) y MongoDB los borra solo al vencer (índice TTL).

## Cómo correrlo

1. Ejecuta `clinnova.sql` en MySQL Workbench.
2. Ten MongoDB corriendo (puerto 27017).
3. En `backend/`: `npm install`, copia `.env.example` como `.env` y pon tu contraseña de MySQL.
4. Crea los usuarios de prueba (los del `.sql` no tienen contraseña real). Al entrar por primera vez se pedirá cambiar estas contraseñas:
   ```bash
   npm run crear-usuario -- admin@clinnova.hn 123456 admin
   npm run crear-usuario -- carlos.lopez@clinnova.hn 123456 medico
   npm run crear-usuario -- laura.mejia@clinnova.hn 123456 enfermeria
   npm run crear-usuario -- recepcion@clinnova.hn 123456 recepcion Rosa Paz
   npm run crear-usuario -- laboratorio@clinnova.hn 123456 laboratorio Mario Funes
   npm run seed-mongo
   ```
5. `npm run dev` y abre **http://localhost:4000** (la API también sirve el panel y el portal).

`npm run seed-mongo` carga mensajes y notificaciones de ejemplo, y no toca nada si ya hay alguno. `npm run seed-mongo borrar` **borra todos** (también los reales) y vuelve a cargar los de ejemplo.

Si ya tenías la base de una versión anterior, no hace falta volver a correr el `.sql`: al arrancar, la API agrega sola las tablas y columnas nuevas.
