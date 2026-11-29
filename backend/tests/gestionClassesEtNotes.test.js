/**
 * Tests automatisés pour les exigences de Gestion des Étudiants par Classe et Gestion des Notes
 */

const request = require('supertest');
const app = require('../src/app');
const jwt = require('jsonwebtoken');
const userRepository = require('../src/repositories/userRepository');
const etudiantRepository = require('../src/repositories/etudiantRepository');
const matiereRepository = require('../src/repositories/matiereRepository');
const noteRepository = require('../src/repositories/noteRepository');
const enseignantMatiereRepository = require('../src/repositories/enseignantMatiereRepository');
const jwtConfig = require('../src/config/jwt');

describe('Exigences Spécifiques : Classes, Étudiants, Matières et Notes', () => {

  const adminToken = jwt.sign({ id: 1, email: 'admin@gestion-notes.tn', role: 'ADMIN' }, jwtConfig.secret, { expiresIn: '1h' });
  const profToken = jwt.sign({ id: 2, email: 'prof.math@gestion-notes.tn', role: 'ENSEIGNANT' }, jwtConfig.secret, { expiresIn: '1h' });
  const etudiantToken = jwt.sign({ id: 3, email: 'amine.benali@etudiant.tn', role: 'ETUDIANT', etudiant_id: 1 }, jwtConfig.secret, { expiresIn: '1h' });

  beforeEach(() => {
    jest.spyOn(userRepository, 'findById').mockImplementation(async (id) => {
      if (id === 1) return { id: 1, nom: 'Admin', prenom: 'Sys', email: 'admin@gestion-notes.tn', role: 'ADMIN', actif: 1 };
      if (id === 2) return { id: 2, nom: 'Prof', prenom: 'Kais', email: 'prof.math@gestion-notes.tn', role: 'ENSEIGNANT', actif: 1 };
      if (id === 3) return { id: 3, nom: 'Ben Ali', prenom: 'Amine', email: 'amine.benali@etudiant.tn', role: 'ETUDIANT', actif: 1, etudiant_id: 1 };
      return null;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('1. Gestion des étudiants par classe', () => {
    test('GET /api/etudiants/classes retourne la liste des classes distinctes', async () => {
      jest.spyOn(etudiantRepository, 'findClasses').mockResolvedValue(['2ème Info', '3ème Info']);

      const res = await request(app)
        .get('/api/etudiants/classes')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toEqual(['2ème Info', '3ème Info']);
    });

    test('GET /api/etudiants/classe/:classe retourne UNIQUEMENT les étudiants de cette classe', async () => {
      const mockEtudiants2emeInfo = [
        { id: 1, nom: 'Ben Ali', prenom: 'Amine', classe: '2ème Info', email: 'amine.benali@etudiant.tn' },
        { id: 2, nom: 'Trabelsi', prenom: 'Fatma', classe: '2ème Info', email: 'fatma.trabelsi@etudiant.tn' }
      ];
      jest.spyOn(etudiantRepository, 'findByClasse').mockResolvedValue(mockEtudiants2emeInfo);

      const res = await request(app)
        .get(`/api/etudiants/classe/${encodeURIComponent('2ème Info')}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.classe).toBe('2ème Info');
      expect(res.body.data).toHaveLength(2);
      expect(res.body.data.every(e => e.classe === '2ème Info')).toBe(true);
    });

    test('POST /api/etudiants refuse si l\'email existe déjà (HTTP 409)', async () => {
      jest.spyOn(etudiantRepository, 'emailExists').mockResolvedValue(true);

      const res = await request(app)
        .post('/api/etudiants')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          nom: 'Nouveau',
          prenom: 'Etudiant',
          classe: '2ème Info',
          email: 'amine.benali@etudiant.tn'
        });

      expect(res.status).toBe(409);
      expect(res.body.message).toContain('déjà utilisé');
    });

    test('POST /api/etudiants enregistre avec succès un nouvel étudiant (HTTP 201)', async () => {
      jest.spyOn(etudiantRepository, 'emailExists').mockResolvedValue(false);
      jest.spyOn(etudiantRepository, 'create').mockResolvedValue({
        id: 99,
        nom: 'Nouveau',
        prenom: 'Testeur',
        classe: '2ème Info',
        email: 'nouveau.testeur@etudiant.tn'
      });

      const res = await request(app)
        .post('/api/etudiants')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          nom: 'Nouveau',
          prenom: 'Testeur',
          classe: '2ème Info',
          email: 'nouveau.testeur@etudiant.tn'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBe(99);
    });
  });

  describe('2. Gestion des matières', () => {
    test('POST /api/matieres valide que le coefficient doit être strictement positif', async () => {
      const res = await request(app)
        .post('/api/matieres')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ intitule: 'Physique', coefficient: 0 });

      expect(res.status).toBe(400);
    });

    test('DELETE /api/matieres/:id refuse si des notes sont associées (HTTP 409)', async () => {
      jest.spyOn(matiereRepository, 'findById').mockResolvedValue({ id: 1, intitule: 'Mathématiques', coefficient: 3 });
      jest.spyOn(matiereRepository, 'hasNotes').mockResolvedValue(true);

      const res = await request(app)
        .delete('/api/matieres/1')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(409);
      expect(res.body.message).toContain('notes y sont associées');
    });
  });

  describe('3. Gestion des notes', () => {
    test('GET /api/notes retourne la liste des notes pour l\'ADMIN', async () => {
      const mockNotes = [
        { id: 1, id_etudiant: 1, id_matiere: 1, valeur: 15, type: 'DS', etudiant_nom: 'Ben Ali', matiere_intitule: 'Math' }
      ];
      jest.spyOn(noteRepository, 'findAll').mockResolvedValue(mockNotes);

      const res = await request(app)
        .get('/api/notes')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
    });

    test('GET /api/notes/etudiant/:id permet à un étudiant de voir ses propres notes', async () => {
      jest.spyOn(noteRepository, 'findByEtudiant').mockResolvedValue([
        { id: 1, valeur: 14.5, type: 'DS', matiere: 'Mathématiques' }
      ]);
      jest.spyOn(etudiantRepository, 'findById').mockResolvedValue({ id: 1, nom: 'Ben Ali', prenom: 'Amine' });

      const res = await request(app)
        .get('/api/notes/etudiant/1')
        .set('Authorization', `Bearer ${etudiantToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    test('GET /api/notes/etudiant/:id INTERDIT à un étudiant de voir les notes d\'un autre étudiant (HTTP 403)', async () => {
      const res = await request(app)
        .get('/api/notes/etudiant/2')
        .set('Authorization', `Bearer ${etudiantToken}`);

      expect(res.status).toBe(403);
    });

    test('POST /api/notes enregistre une note avec succès (HTTP 201)', async () => {
      jest.spyOn(etudiantRepository, 'findById').mockResolvedValue({ id: 1 });
      jest.spyOn(matiereRepository, 'findById').mockResolvedValue({ id: 1 });
      jest.spyOn(noteRepository, 'create').mockResolvedValue({ id: 10, id_etudiant: 1, id_matiere: 1, valeur: 16.5, type: 'DS' });

      const res = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          id_etudiant: 1,
          id_matiere: 1,
          type: 'DS',
          valeur: 16.5
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.valeur).toBe(16.5);
    });

    test('PUT /api/notes/:id modifie une note existante', async () => {
      jest.spyOn(noteRepository, 'findById').mockResolvedValue({ id: 1, id_matiere: 1 });
      jest.spyOn(noteRepository, 'update').mockResolvedValue(true);

      const res = await request(app)
        .put('/api/notes/1')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ valeur: 17.0, type: 'EXAMEN' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toContain('modifiée avec succès');
    });

    test('DELETE /api/notes/:id supprime une note par ADMIN', async () => {
      jest.spyOn(noteRepository, 'findById').mockResolvedValue({ id: 1 });
      jest.spyOn(noteRepository, 'delete').mockResolvedValue(true);

      const res = await request(app)
        .delete('/api/notes/1')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toContain('supprimée avec succès');
    });

    test('DELETE /api/notes/:id est INTERDIT à un étudiant (HTTP 403)', async () => {
      const res = await request(app)
        .delete('/api/notes/1')
        .set('Authorization', `Bearer ${etudiantToken}`);

      expect(res.status).toBe(403);
    });
  });
});
