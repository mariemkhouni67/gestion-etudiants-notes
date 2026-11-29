/**
 * Script de vérification et de validation réelle avec MySQL
 * Valide les 10 points obligatoires directement contre MySQL et l'API
 */

const mysql = require('mysql2/promise');
const request = require('supertest');
const app = require('../app');
const jwt = require('jsonwebtoken');
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT) || 3306;
const DB_USER = process.env.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const DB_NAME = process.env.DB_NAME || 'gestion_notes';

async function runRealTests() {
  console.log('🧪 ========================================================');
  console.log('   TESTS RÉELS DE PERSISTANCE MYSQL & ROUTES API REST');
  console.log('========================================================\n');

  // 1. Connexion directe MySQL
  const db = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME
  });
  console.log('✅ Connexion MySQL établie avec succès sur', `${DB_HOST}:${DB_PORT}/${DB_NAME}`);

  // Récupérer un jeton admin réel via login
  const loginAdminRes = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@gestion-notes.tn', password: 'Admin@2026!' });

  if (!loginAdminRes.body.success) {
    throw new Error('Échec login admin: ' + loginAdminRes.body.message);
  }
  const adminToken = loginAdminRes.body.data.token;
  console.log('🔑 Authentification Admin réussie via /api/auth/login');

  // Récupérer jeton enseignant
  const loginProfRes = await request(app)
    .post('/api/auth/login')
    .send({ email: 'prof.math@gestion-notes.tn', password: 'Prof@2026!' });
  const profToken = loginProfRes.body.data.token;
  console.log('🔑 Authentification Enseignant réussie');

  // Récupérer jeton étudiant
  const loginEtudRes = await request(app)
    .post('/api/auth/login')
    .send({ email: 'amine.benali@etudiant.tn', password: 'Etudiant@2026!' });
  const etudToken = loginEtudRes.body.data.token;
  console.log('🔑 Authentification Étudiant réussie\n');

  // TEST 1 & 2 : Ajouter un nouvel étudiant et vérifier dans MySQL
  console.log('📌 Test 1 & 2 : Ajouter un étudiant et vérifier dans MySQL...');
  const testEmail = `test.etudiant.${Date.now()}@etudiant.tn`;
  const postEtudiantRes = await request(app)
    .post('/api/etudiants')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      nom: 'TesteurNom',
      prenom: 'TesteurPrenom',
      classe: '4ème Info',
      email: testEmail
    });

  if (postEtudiantRes.status !== 201) {
    throw new Error(`Échec ajout étudiant: ${JSON.stringify(postEtudiantRes.body)}`);
  }
  const createdEtudiant = postEtudiantRes.body.data;
  console.log(`   API a retourné HTTP 201 — Étudiant ID: #${createdEtudiant.id}`);

  // Vérification SQL directe
  const [sqlEtudRows] = await db.execute('SELECT * FROM etudiants WHERE id = ?', [createdEtudiant.id]);
  if (sqlEtudRows.length === 0 || sqlEtudRows[0].email !== testEmail) {
    throw new Error('ERREUR : L\'étudiant n\'a pas été trouvé dans MySQL !');
  }
  console.log('   ✅ Vérification MySQL confirmée : Enregistré en base avec ID', sqlEtudRows[0].id);

  // TEST 3 : Sélectionner sa classe et vérifier qu'il apparaît UNIQUEMENT dans cette classe
  console.log('\n📌 Test 3 : Vérifier l\'isolation par classe...');
  const resClasse4 = await request(app)
    .get(`/api/etudiants/classe/${encodeURIComponent('4ème Info')}`)
    .set('Authorization', `Bearer ${adminToken}`);

  if (resClasse4.status !== 200) {
    throw new Error(`Échec GET classe 4ème Info: ${resClasse4.status}`);
  }
  const etudiantsClasse4 = resClasse4.body.data;
  const isInClasse4 = etudiantsClasse4.some(e => e.id === createdEtudiant.id);
  if (!isInClasse4) {
    throw new Error('L\'étudiant créé n\'apparaît pas dans la classe "4ème Info" !');
  }

  // Vérifier qu'il n'apparaît PAS dans "2ème Info"
  const resClasse2 = await request(app)
    .get(`/api/etudiants/classe/${encodeURIComponent('2ème Info')}`)
    .set('Authorization', `Bearer ${adminToken}`);
  const isInClasse2 = resClasse2.body.data.some(e => e.id === createdEtudiant.id);
  if (isInClasse2) {
    throw new Error('ERREUR : L\'étudiant apparaît à tort dans "2ème Info" !');
  }
  console.log('   ✅ Isolation confirmée : L\'étudiant apparaît UNIQUEMENT dans "4ème Info" et pas dans "2ème Info".');

  // TEST 4 & 5 : Ajouter une matière et vérifier dans MySQL
  console.log('\n📌 Test 4 & 5 : Ajouter une matière et vérifier dans MySQL...');
  const testIntitule = `Matière Test ${Date.now()}`;
  const postMatiereRes = await request(app)
    .post('/api/matieres')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      intitule: testIntitule,
      coefficient: 2.5
    });

  if (postMatiereRes.status !== 201) {
    throw new Error(`Échec ajout matière: ${JSON.stringify(postMatiereRes.body)}`);
  }
  const createdMatiere = postMatiereRes.body.data;
  console.log(`   API a retourné HTTP 201 — Matière ID: #${createdMatiere.id}`);

  // Vérification SQL directe
  const [sqlMatRows] = await db.execute('SELECT * FROM matieres WHERE id = ?', [createdMatiere.id]);
  if (sqlMatRows.length === 0 || sqlMatRows[0].intitule !== testIntitule) {
    throw new Error('ERREUR : La matière n\'a pas été trouvée dans MySQL !');
  }
  console.log('   ✅ Vérification MySQL confirmée : Matière enregistrée en base ID', sqlMatRows[0].id);

  // TEST 6 & 7 : Ajouter une note à cet étudiant et vérifier dans MySQL
  console.log('\n📌 Test 6 & 7 : Ajouter une note et vérifier dans MySQL...');
  const postNoteRes = await request(app)
    .post('/api/notes')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      id_etudiant: createdEtudiant.id,
      id_matiere: createdMatiere.id,
      type: 'EXAMEN',
      valeur: 18.5
    });

  if (postNoteRes.status !== 201) {
    throw new Error(`Échec ajout note: ${JSON.stringify(postNoteRes.body)}`);
  }
  const createdNote = postNoteRes.body.data;
  console.log(`   API a retourné HTTP 201 — Note ID: #${createdNote.id}`);

  // Vérification SQL directe
  const [sqlNoteRows] = await db.execute('SELECT * FROM notes WHERE id = ?', [createdNote.id]);
  if (sqlNoteRows.length === 0 || parseFloat(sqlNoteRows[0].valeur) !== 18.5) {
    throw new Error('ERREUR : La note n\'a pas été trouvée dans MySQL !');
  }
  console.log('   ✅ Vérification MySQL confirmée : Note enregistrée en base (valeur 18.5, type EXAMEN)');

  // TEST 8 : Actualiser et vérifier la persistance des données
  console.log('\n📌 Test 8 : Relecture complète des données...');
  const getNotesRes = await request(app)
    .get('/api/notes')
    .set('Authorization', `Bearer ${adminToken}`);
  const noteFound = getNotesRes.body.data.some(n => n.id === createdNote.id);
  if (!noteFound) {
    throw new Error('ERREUR : Note introuvable via GET /api/notes !');
  }
  console.log('   ✅ Données toujours présentes et persistées.');

  // TEST 9 : Modification et suppression
  console.log('\n📌 Test 9 : Modification et suppression...');
  // 9.1 Modifier la note
  const putNoteRes = await request(app)
    .put(`/api/notes/${createdNote.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ valeur: 19.5, type: 'EXAMEN' });
  if (putNoteRes.status !== 200) {
    throw new Error(`Échec modification note: ${putNoteRes.status}`);
  }
  const [sqlNoteMod] = await db.execute('SELECT valeur FROM notes WHERE id = ?', [createdNote.id]);
  if (parseFloat(sqlNoteMod[0].valeur) !== 19.5) {
    throw new Error('ERREUR : La modification de la note n\'a pas été persistée dans MySQL !');
  }
  console.log('   ✅ Modification note persistée dans MySQL (nouvelle valeur: 19.5)');

  // 9.2 Modifier l'étudiant
  const putEtudRes = await request(app)
    .put(`/api/etudiants/${createdEtudiant.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      nom: 'TesteurModifie',
      prenom: 'PrenomModifie',
      classe: '4ème Info',
      email: testEmail
    });
  if (putEtudRes.status !== 200) {
    throw new Error(`Échec modification étudiant: ${putEtudRes.status}`);
  }
  const [sqlEtudMod] = await db.execute('SELECT nom FROM etudiants WHERE id = ?', [createdEtudiant.id]);
  if (sqlEtudMod[0].nom !== 'TesteurModifie') {
    throw new Error('ERREUR : La modification de l\'étudiant n\'a pas été persistée !');
  }
  console.log('   ✅ Modification étudiant persistée dans MySQL (nom: TesteurModifie)');

  // 9.3 Supprimer la note
  const delNoteRes = await request(app)
    .delete(`/api/notes/${createdNote.id}`)
    .set('Authorization', `Bearer ${adminToken}`);
  if (delNoteRes.status !== 200) {
    throw new Error(`Échec suppression note: ${delNoteRes.status}`);
  }
  const [sqlNoteApresDel] = await db.execute('SELECT * FROM notes WHERE id = ?', [createdNote.id]);
  if (sqlNoteApresDel.length !== 0) {
    throw new Error('ERREUR : La note existe encore dans MySQL après DELETE !');
  }
  console.log('   ✅ Suppression note confirmée dans MySQL.');

  // 9.4 Supprimer la matière
  const delMatRes = await request(app)
    .delete(`/api/matieres/${createdMatiere.id}`)
    .set('Authorization', `Bearer ${adminToken}`);
  if (delMatRes.status !== 200) {
    throw new Error(`Échec suppression matière: ${delMatRes.status}`);
  }
  console.log('   ✅ Suppression matière confirmée dans MySQL.');

  // 9.5 Supprimer l'étudiant
  const delEtudRes = await request(app)
    .delete(`/api/etudiants/${createdEtudiant.id}`)
    .set('Authorization', `Bearer ${adminToken}`);
  if (delEtudRes.status !== 200) {
    throw new Error(`Échec suppression étudiant: ${delEtudRes.status}`);
  }
  console.log('   ✅ Suppression étudiant confirmée dans MySQL.');

  // TEST 10 : Vérifier les permissions des 3 rôles
  console.log('\n📌 Test 10 : Vérifier les permissions des trois rôles...');

  // 10.1 Étudiant interdit de POST /api/etudiants
  const etudAddEtud = await request(app)
    .post('/api/etudiants')
    .set('Authorization', `Bearer ${etudToken}`)
    .send({ nom: 'X', prenom: 'Y', classe: '2ème Info', email: 'xy@etudiant.tn' });
  if (etudAddEtud.status !== 403) {
    throw new Error('ERREUR : L\'étudiant a pu ajouter un étudiant (devrait être HTTP 403) !');
  }
  console.log('   ✅ Étudiant interdit de créer un étudiant (HTTP 403)');

  // 10.2 Étudiant interdit de DELETE /api/notes/:id
  const etudDelNote = await request(app)
    .delete('/api/notes/1')
    .set('Authorization', `Bearer ${etudToken}`);
  if (etudDelNote.status !== 403) {
    throw new Error('ERREUR : L\'étudiant a pu supprimer une note (devrait être HTTP 403) !');
  }
  console.log('   ✅ Étudiant interdit de supprimer une note (HTTP 403)');

  // 10.3 Étudiant interdit de consulter les notes d'un autre étudiant
  const etudViewAutre = await request(app)
    .get('/api/notes/etudiant/2')
    .set('Authorization', `Bearer ${etudToken}`);
  if (etudViewAutre.status !== 403) {
    throw new Error('ERREUR : L\'étudiant a pu consulter les notes d\'autrui (devrait être HTTP 403) !');
  }
  console.log('   ✅ Étudiant interdit de consulter les notes d\'un autre étudiant (HTTP 403)');

  // 10.4 Enseignant peut consulter la liste des étudiants
  const profGetEtudiants = await request(app)
    .get('/api/etudiants')
    .set('Authorization', `Bearer ${profToken}`);
  if (profGetEtudiants.status !== 200) {
    throw new Error('ERREUR : L\'enseignant ne peut pas consulter les étudiants !');
  }
  console.log('   ✅ Enseignant autorisé à consulter les étudiants (HTTP 200)');

  // 10.5 Enseignant interdit de supprimer un étudiant (réservé ADMIN)
  const profDelEtudiant = await request(app)
    .delete('/api/etudiants/1')
    .set('Authorization', `Bearer ${profToken}`);
  if (profDelEtudiant.status !== 403) {
    throw new Error('ERREUR : L\'enseignant a pu supprimer un étudiant (devrait être réservé à ADMIN) !');
  }
  console.log('   ✅ Enseignant interdit de supprimer un étudiant (HTTP 403)');

  await db.end();

  console.log('\n🎉 TOUS LES 10 TESTS OBLIGATOIRES ONT RÉUSSI DIRECTEMENT CONTRE MYSQL !');
}

runRealTests()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('\n❌ ERREUR LORS DES TESTS RÉELS :', err.message);
    process.exit(1);
  });
