/**
 * Configuration de la Base de Données MySQL (mysql2/promise)
 * Connexion réelle et directe avec la base de données MySQL `gestion_notes`.
 * Conforme à l'exigence de persistance réelle obligatoire.
 */

const mysql = require('mysql2/promise');
require('dotenv').config();

// Créer le pool de connexions MySQL natif
const nativePool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'gestion_notes',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

let isDbConnected = false;

// Tester la connexion à MySQL
async function testConnection() {
  try {
    const connection = await nativePool.getConnection();
    console.log('✅ Connecté avec succès à MySQL — Base de données:', process.env.DB_NAME || 'gestion_notes');
    connection.release();
    isDbConnected = true;
    return true;
  } catch (error) {
    console.error('❌ Erreur de connexion au serveur MySQL :', error.message);
    isDbConnected = false;
    return false;
  }
}

// Tester immédiatement au chargement du module sauf en test Jest
if (process.env.NODE_ENV !== 'test') {
  testConnection();
}

const pool = {
  async execute(query, params = []) {
    try {
      const result = await nativePool.execute(query, params);
      isDbConnected = true;
      return result;
    } catch (err) {
      if (err.code === 'ECONNREFUSED' || err.code === 'PROTOCOL_CONNECTION_LOST') {
        isDbConnected = false;
      }
      throw err;
    }
  },

  async query(query, params = []) {
    return this.execute(query, params);
  },

  async getConnection() {
    return await nativePool.getConnection();
  }
};

module.exports = {
  pool,
  nativePool,
  testConnection,
  getIsConnected: () => isDbConnected
};
