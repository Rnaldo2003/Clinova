// Frena a quien prueba contraseñas a ciegas: tras varios intentos fallidos con el mismo
// correo desde la misma dirección, hay que esperar. Se guarda en memoria (se borra al reiniciar).
function limitarIntentos({ maximo = 5, minutos = 15, contarTodo = false } = {}) {
  const intentos = new Map(); // clave -> { n, hasta }
  return (req, res, next) => {
    const ahora = Date.now();
    for (const [k, v] of intentos) if (v.hasta <= ahora) intentos.delete(k);
    const clave = `${req.ip}|${String((req.body && req.body.email) || '').trim().toLowerCase()}`;
    const previo = intentos.get(clave);
    if (previo && previo.n >= maximo) {
      const faltan = Math.ceil((previo.hasta - ahora) / 60000);
      return res.status(429).json({ error: `Demasiados intentos. Espera ${faltan} min y vuelve a probar.` });
    }
    // Se cuenta antes de responder para que muchas peticiones a la vez no se salten el límite
    const actual = previo || { n: 0, hasta: ahora + minutos * 60000 };
    actual.n += 1;
    intentos.set(clave, actual);
    res.on('finish', () => {
      if (contarTodo) return;
      if (res.statusCode < 400) intentos.delete(clave);       // entró bien: se olvidan los fallos
      else if (res.statusCode !== 401) actual.n -= 1;         // solo cuentan las contraseñas incorrectas
    });
    next();
  };
}

module.exports = limitarIntentos;
