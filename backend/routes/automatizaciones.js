// AUTOMATIZACIONES  ->  /api/automatizaciones   (solo admin; se protege en server.js)
const router = require('express').Router();
const { OPCIONES, ajustes, guardarAjustes, ejecutar } = require('../services/automatizaciones');

router.get('/', async (_req, res, next) => {
  try {
    const a = await ajustes();
    res.json(OPCIONES.map(([clave, texto]) => ({ clave, texto, activa: a[clave] })));
  } catch (e) { next(e); }
});

// Body: { <clave>: true|false, ... }
router.put('/', async (req, res, next) => {
  try {
    await guardarAjustes(req.body || {});
    res.json({ mensaje: 'Automatizaciones guardadas' });
  } catch (e) { next(e); }
});

// Revisar ahora, sin esperar al siguiente turno
router.post('/ejecutar', async (_req, res, next) => {
  try {
    const r = await ejecutar();
    if (r.ocupado) return res.status(409).json({ error: 'Ya se está revisando. Espera un momento.' });
    if (r.sin_mongo) return res.status(503).json({ error: 'MongoDB no está disponible' });
    res.json(r);
  } catch (e) { next(e); }
});

module.exports = router;
