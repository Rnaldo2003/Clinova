// Colección "automaticos" (MongoDB): qué avisos automáticos ya se hicieron, para no repetirlos.
const { Schema, model } = require('mongoose');

const automaticoSchema = new Schema({
  clave: { type: String, required: true, unique: true },
  creado_en: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 120 }, // MongoDB los borra a los 120 días
});

module.exports = model('Automatico', automaticoSchema, 'automaticos');
