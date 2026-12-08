// Protecciones generales del servidor: desde qué páginas se puede llamar a la API (CORS)
// y las cabeceras de seguridad que reciben el navegador.
const cors = require('cors');

const enProduccion = () => process.env.NODE_ENV === 'production';

function origenDe(url) {
  try { return new URL(String(url).trim()).origin; } catch { return null; }
}

// El panel que sirve la propia API no necesita CORS. Esto solo decide quién MÁS puede llamarla.
function origenPermitido(origen) {
  if (!origen) return false;
  // Páginas abiertas como archivo (file://): el navegador las manda como "null"
  if (origen === 'null') return process.env.CORS_PERMITIR_ARCHIVOS === '1';
  const lista = [process.env.APP_URL, ...String(process.env.CORS_ORIGINS || '').split(',')].map(origenDe).filter(Boolean);
  if (lista.includes(origen)) return true;
  // En desarrollo, cualquier servidor de esta misma computadora (Live Server, Vite…)
  return !enProduccion() && /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origen);
}

const controlOrigen = cors({
  origin: (origen, listo) => listo(null, origenPermitido(origen)),
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 600,
});

// 'unsafe-inline' hace falta porque las páginas tienen scripts y estilos dentro del HTML
const POLITICA = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self' http://localhost:4000 http://127.0.0.1:4000",
  "frame-src 'self' blob:",
  "object-src 'self' blob:", // visor de PDF de los documentos
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

function cabeceras(req, res, next) {
  res.set({
    'Content-Security-Policy': POLITICA,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'no-referrer', // el enlace de "restablecer contraseña" lleva un código en la dirección
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  });
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=15552000'); // solo cuando ya se usa HTTPS
  // Las respuestas de la API llevan datos de pacientes: que no queden guardadas en el navegador
  if (req.path.toLowerCase().startsWith('/api/')) res.set('Cache-Control', 'no-store');
  next();
}

// Los filtros de la dirección (?a=b) siempre llegan como texto, nunca como listas u objetos
const leerConsulta = (texto) => Object.fromEntries(new URLSearchParams(texto || ''));

module.exports = { controlOrigen, cabeceras, leerConsulta, origenPermitido, enProduccion };
