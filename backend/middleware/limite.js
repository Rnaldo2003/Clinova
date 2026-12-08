// Frena a quien prueba contraseñas a ciegas: tras varios intentos fallidos hay que esperar.
// Se guarda en memoria (se borra al reiniciar la API).

// Sin tildes ni mayúsculas: MySQL trata "cárlos@" y "carlos@" como el mismo correo
const normalizar = (v) => (typeof v === 'string' ? v.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase() : '');
const porCorreo = (req) => `${req.ip}|${normalizar(req.body && req.body.email)}`;

// maximo           intentos fallidos permitidos en la ventana
// clave            a quién se le cuenta (por defecto: dirección + correo)
// contarTodo       cuenta cada petición, falle o no (envío de correos)
// perdonaAlEntrar  un acierto borra la cuenta de fallos
// esFallo          qué respuesta se considera contraseña incorrecta
function limitarIntentos({
  maximo = 5, minutos = 15, contarTodo = false, clave = porCorreo, perdonaAlEntrar = true,
  esFallo = (res) => res.statusCode === 401,
} = {}) {
  const intentos = new Map(); // clave -> { n, hasta }
  return (req, res, next) => {
    const ahora = Date.now();
    for (const [k, v] of intentos) if (v.hasta <= ahora) intentos.delete(k);
    const k = String(clave(req));
    const previo = intentos.get(k);
    if (previo && previo.n >= maximo) {
      const faltan = Math.ceil((previo.hasta - ahora) / 60000);
      return res.status(429).json({ error: `Demasiados intentos. Espera ${faltan} min y vuelve a probar.` });
    }
    // Se cuenta antes de responder para que muchas peticiones a la vez no se salten el límite
    const actual = previo || { n: 0, hasta: ahora + minutos * 60000 };
    actual.n += 1;
    intentos.set(k, actual);
    res.on('finish', () => {
      if (contarTodo) return;
      if (perdonaAlEntrar && res.statusCode < 400) intentos.delete(k);
      else if (!esFallo(res)) actual.n -= 1; // solo cuentan las contraseñas incorrectas
    });
    next();
  };
}

// Inicio de sesión: pocos fallos por cuenta y, además, un tope por dirección
// (para quien prueba la misma contraseña con muchos correos)
const limitarLogin = () => [
  limitarIntentos(),
  limitarIntentos({ maximo: 30, clave: (req) => req.ip, perdonaAlEntrar: false }),
];

// Cambiar contraseña: aunque alguien tenga una sesión abierta, no puede adivinar la clave actual
const limitarCambioClave = () => limitarIntentos({
  clave: (req) => (req.usuario ? 'u' + req.usuario.id : 'p' + (req.paciente && req.paciente.id)),
  esFallo: (res) => res.locals.claveIncorrecta === true,
});

module.exports = limitarIntentos;
module.exports.limitarLogin = limitarLogin;
module.exports.limitarCambioClave = limitarCambioClave;
