// Archivos subidos (PDF e imágenes). Se guardan en backend/uploads, fuera de lo que publica el servidor:
// solo salen por rutas que comprueban la sesión.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const CARPETA = path.join(__dirname, '..', 'uploads');
const MAX_MB = 8;

// El tipo se reconoce por el contenido, no por el nombre que diga el navegador
const TIPOS = [
  { mime: 'application/pdf', ext: 'pdf', firma: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  { mime: 'image/png',       ext: 'png', firma: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mime: 'image/jpeg',      ext: 'jpg', firma: [0xff, 0xd8, 0xff] },
];
const reconocer = (buf) => TIPOS.find((t) => buf.length > t.firma.length && t.firma.every((b, i) => buf[i] === b)) || null;

// Solo nombres generados aquí (evita salir de la carpeta)
const rutaDe = (nombre) => (/^[a-f0-9]{32}\.(pdf|png|jpg)$/.test(String(nombre || '')) ? path.join(CARPETA, nombre) : null);

async function guardar(buf, tipo) {
  await fs.promises.mkdir(CARPETA, { recursive: true });
  const nombre = `${crypto.randomBytes(16).toString('hex')}.${tipo.ext}`;
  await fs.promises.writeFile(path.join(CARPETA, nombre), buf, { flag: 'wx' });
  return nombre;
}
const borrar = (nombre) => { const r = rutaDe(nombre); return r ? fs.promises.rm(r, { force: true }) : Promise.resolve(); };

// Responde con el archivo de un documento { archivo_url, mime, titulo }
function responder(res, doc, next) {
  const ruta = rutaDe(doc.archivo_url);
  if (!ruta || !fs.existsSync(ruta)) return res.status(404).json({ error: 'El archivo ya no está disponible' });
  const ext = path.extname(ruta);
  const nombre = String(doc.titulo || 'documento').replace(/[^\wáéíóúñÁÉÍÓÚÑ .-]/g, '').trim().slice(0, 80) || 'documento';
  res.set({
    'Content-Type': doc.mime,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
    'Content-Disposition': `inline; filename="documento${ext}"; filename*=UTF-8''${encodeURIComponent(nombre + ext)}`,
  });
  fs.createReadStream(ruta).on('error', next).pipe(res);
}

module.exports = { MAX_MB, reconocer, guardar, borrar, responder };
