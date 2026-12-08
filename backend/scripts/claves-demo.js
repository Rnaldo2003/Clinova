// ============================================================
//  Antes de publicar el sistema en un enlace: cambia las cuentas que aún usan la
//  contraseña de prueba (es pública, está en el README) por contraseñas al azar.
//  Las guarda en backend/claves-demo.txt, que NO se sube a git.
//
//  Uso:  node scripts/claves-demo.js        (desde la carpeta backend)
//  Para volver a una cuenta concreta:  npm run crear-usuario -- <email> <clave> <rol>
// ============================================================
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
process.chdir(path.join(__dirname, '..'));
require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../db');
const { problemaClave } = require('../services/claves');

const DE_PRUEBA = '123456';
const ARCHIVO = path.join(__dirname, '..', 'claves-demo.txt');

// Sin letras ni números que se confunden (0/O, 1/l/I) para poder dictarla
const LETRAS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', NUMEROS = '23456789';
function nueva(email) {
  for (;;) {
    const c = Array.from({ length: 14 }, () => { const s = LETRAS + NUMEROS; return s[crypto.randomInt(s.length)]; }).join('');
    if (!problemaClave(c, email)) return c;
  }
}

(async () => {
  try {
    const lineas = [];
    for (const [tabla, filtro, quien] of [['usuarios', 'activo = 1', 'Personal'], ['pacientes', 'activo = 1 AND portal_activo = 1', 'Paciente']]) {
      const [cuentas] = await pool.query(`SELECT id, email, password_hash FROM ${tabla} WHERE ${filtro}`);
      for (const c of cuentas) {
        if (!c.password_hash || !(await bcrypt.compare(DE_PRUEBA, c.password_hash))) continue;
        const clave = nueva(c.email);
        await pool.query(`UPDATE ${tabla} SET password_hash = ?, debe_cambiar_password = 0 WHERE id = ?`, [await bcrypt.hash(clave, 10), c.id]);
        lineas.push(`${quien.padEnd(9)} ${c.email.padEnd(32)} ${clave}`);
      }
    }
    if (!lineas.length) return console.log('Ninguna cuenta usa la contraseña de prueba. No se cambió nada.');
    fs.appendFileSync(ARCHIVO, `# ${new Date().toLocaleString('es-HN')}\n${lineas.join('\n')}\n`);
    console.log(`OK: ${lineas.length} cuentas cambiadas. Las contraseñas están en backend/claves-demo.txt`);
  } catch (e) {
    console.error('ERROR:', pool.explicarErrorMySQL(e));
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
