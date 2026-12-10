// ============================================================
//  Migraciones automáticas: al arrancar, agrega a MySQL las columnas
//  nuevas si tu base es anterior a ellas. Así no hace falta volver a
//  correr clinnova.sql (y no pierdes tus datos).
// ============================================================
const pool = require('./db');

const COLUMNAS = [
  ['pacientes', 'portal_activo', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ['pacientes', 'password_hash', 'VARCHAR(255) NULL'],
  ['pacientes', 'portal_ultimo_acceso', 'DATETIME NULL'],
  ['citas', 'recordatorio_enviado', 'DATETIME NULL'],
  ['pagos', 'concepto', 'VARCHAR(160) NULL'],
  ['documentos', 'mime', 'VARCHAR(60) NULL'],
  ['documentos', 'visible_paciente', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ['usuarios', 'debe_cambiar_password', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ['pacientes', 'debe_cambiar_password', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ['clinicas', 'hora_apertura', "TIME NOT NULL DEFAULT '08:00:00'"],
  ['clinicas', 'hora_cierre', "TIME NOT NULL DEFAULT '17:00:00'"],
  ['clinicas', 'intervalo_min', 'INT NOT NULL DEFAULT 30'],
  ['clinicas', 'dias_atencion', "VARCHAR(20) NOT NULL DEFAULT '1,2,3,4,5,6'"],
  ['clinicas', 'automatizaciones', 'TEXT NULL'],
  ['recetas', 'anulada_en', 'DATETIME NULL'],
  ['recetas', 'anulada_por', 'INT NULL'],
];

const TABLAS = [
  `CREATE TABLE IF NOT EXISTS plantillas_consulta (
     id           INT AUTO_INCREMENT PRIMARY KEY,
     creado_por   INT,
     nombre       VARCHAR(100)  NOT NULL,
     compartida   TINYINT(1)    NOT NULL DEFAULT 0,
     motivo       VARCHAR(255),
     historia     TEXT,
     exploracion  TEXT,
     diagnostico  VARCHAR(255),
     cie10        VARCHAR(10),
     tratamiento  TEXT,
     indicaciones TEXT,
     seg_dias     INT,
     medicamentos TEXT,
     creado_en    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT fk_plantilla_usr FOREIGN KEY (creado_por) REFERENCES usuarios(id)
   ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS pago_abonos (
     id          INT AUTO_INCREMENT PRIMARY KEY,
     pago_id     INT           NOT NULL,
     monto       DECIMAL(10,2) NOT NULL,
     metodo      ENUM('Efectivo','Tarjeta','Transferencia','Otro') NOT NULL DEFAULT 'Efectivo',
     recibido_por INT,
     fecha       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT fk_abono_pago FOREIGN KEY (pago_id) REFERENCES pagos(id) ON DELETE CASCADE,
     CONSTRAINT fk_abono_usr  FOREIGN KEY (recibido_por) REFERENCES usuarios(id)
   ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS constancias (
     id          INT AUTO_INCREMENT PRIMARY KEY,
     paciente_id INT           NOT NULL,
     medico_id   INT           NOT NULL,
     tipo        ENUM('Constancia','Incapacidad') NOT NULL DEFAULT 'Constancia',
     desde       DATE          NOT NULL,
     hasta       DATE          NOT NULL,
     motivo      VARCHAR(500)  NOT NULL,
     fecha       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
     CONSTRAINT fk_const_paciente FOREIGN KEY (paciente_id) REFERENCES pacientes(id),
     CONSTRAINT fk_const_medico   FOREIGN KEY (medico_id)   REFERENCES usuarios(id)
   ) ENGINE=InnoDB`,
];

async function migrar() {
  for (const sql of TABLAS) await pool.query(sql);
  for (const [tabla, col, def] of COLUMNAS) {
    const [rows] = await pool.query(
      `SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`, [tabla, col]);
    if (!rows.length) {
      await pool.query(`ALTER TABLE \`${tabla}\` ADD COLUMN \`${col}\` ${def}`);
      console.log(`  Migración: columna ${tabla}.${col} agregada`);
    }
  }
  // Un cobro se puede anular (no se borra, para que quede el registro)
  const [[estado]] = await pool.query(
    `SELECT COLUMN_TYPE AS tipo FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pagos' AND COLUMN_NAME = 'estado'`);
  if (estado && !estado.tipo.includes('Anulado')) {
    await pool.query("ALTER TABLE pagos MODIFY estado ENUM('Pendiente','Parcial','Pagado','Vencido','Anulado') NOT NULL DEFAULT 'Pendiente'");
    console.log('  Migración: estado Anulado agregado a pagos');
  }
}

module.exports = { migrar };
