// Reglas de contraseñas, usadas por el personal y por el portal de pacientes.
const crypto = require('crypto');

const MINIMO = 8;
const REGLA = `al menos ${MINIMO} caracteres, con letras y números`;

// Claves demasiado conocidas que cumplen la regla pero se adivinan enseguida
const COMUNES = new Set([
  'password1', 'password12', 'password123', 'passw0rd', 'contrasena1', 'contraseña1', 'contrasena123', 'contraseña123',
  'clinnova1', 'clinnova123', 'clinova123', 'admin123', 'admin1234', 'abc12345', 'abcd1234', 'a1234567',
  '1234567a', '12345678a', '123456789a', 'qwerty123', 'qwerty12', 'hola1234', 'honduras1', 'honduras123', 'medico123', 'doctor123',
]);

// Devuelve por qué la contraseña no sirve, o null si está bien
function problemaClave(clave, email = '') {
  if (typeof clave !== 'string' || !clave) return 'Escribe una contraseña';
  if ([...clave].length < MINIMO) return `La contraseña debe tener ${REGLA}`;
  if (Buffer.byteLength(clave, 'utf8') > 72) return 'La contraseña es demasiado larga (máximo 72 caracteres)'; // límite de bcrypt
  if (!/\p{L}/u.test(clave) || !/\d/.test(clave)) return `La contraseña debe tener ${REGLA}`;
  const baja = clave.toLowerCase();
  if (COMUNES.has(baja)) return 'Esa contraseña es muy fácil de adivinar. Elige otra';
  const usuario = String(email || '').split('@')[0].toLowerCase();
  if (usuario.length >= 4 && baja.includes(usuario)) return 'La contraseña no debe contener tu correo';
  return null;
}

// Se puede apagar (EXIGIR_CAMBIO_PASSWORD=0) solo para demostraciones con las cuentas de prueba
const exigirCambio = () => process.env.EXIGIR_CAMBIO_PASSWORD !== '0';

// Huella de la contraseña guardada. Va dentro del token: al cambiar la contraseña,
// las sesiones abiertas antes dejan de servir.
const huella = (hash) => crypto.createHash('sha256').update(String(hash || '')).digest('hex').slice(0, 16);

module.exports = { MINIMO, REGLA, problemaClave, exigirCambio, huella };
