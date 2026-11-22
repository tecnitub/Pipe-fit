// Paysage CRM : calculs (TVA, numérotation, locations, attestation fiscale, QR de virement).
const test = require('node:test');
const assert = require('node:assert');
const C = require('../paysage/js/calc.js');

test('totaux : TVA par taux, part services à la personne, remise', () => {
  const t = C.totaux([
    { designation: 'Taille de haie', qte: 40, pu: 8.5, tva: 10, sap: true },
    { type: 'titre', designation: 'Fournitures' },
    { designation: 'Photinia', qte: 10, pu: 20, tva: 20, sap: false, remise: 10 },
  ]);
  assert.strictEqual(t.ht, 520);
  assert.strictEqual(t.tva, 70);
  assert.strictEqual(t.ttc, 590);
  assert.strictEqual(t.sapTTC, 374);
  assert.deepStrictEqual(t.tvas.map(x => x.taux), [10, 20]);
  assert.strictEqual(C.totaux([{ qte: 2, pu: 50, tva: 20 }], { franchise: true }).ttc, 100);
});

test('numérotation continue par année et par préfixe', () => {
  const c = {};
  assert.strictEqual(C.prochainNumero(c, 'F', '2026-03-01'), 'F-2026-0001');
  assert.strictEqual(C.prochainNumero(c, 'F', '2026-04-01'), 'F-2026-0002');
  assert.strictEqual(C.prochainNumero(c, 'D', '2026-04-01'), 'D-2026-0001');
  assert.strictEqual(C.prochainNumero(c, 'F', '2027-01-02'), 'F-2027-0001');
});

test('statut de facture selon paiements et échéance', () => {
  const f = { id: 'f1', numero: 'F-2026-0001', date: '2026-01-01', echeance: '2026-01-31', lignes: [{ qte: 1, pu: 100, tva: 20 }] };
  assert.strictEqual(C.etatFacture(f, [], '2026-01-10').statut, 'à payer');
  assert.strictEqual(C.etatFacture(f, [], '2026-02-10').statut, 'en retard');
  assert.strictEqual(C.etatFacture(f, [{ factureId: 'f1', montant: 20 }], '2026-01-10').statut, 'partielle');
  assert.strictEqual(C.etatFacture(f, [{ factureId: 'f1', montant: 120 }], '2026-02-10').statut, 'payée');
  assert.strictEqual(C.etatFacture({ ...f, numero: '' }, [], '2026-01-10').statut, 'brouillon');
});

test('location : jours, formules, conflits de réservation', () => {
  const m = { id: 'm1', nom: 'Broyeur', tarifJour: 90, tarifWeekend: 140, tva: 20 };
  assert.strictEqual(C.nbJours('2026-05-01', '2026-05-03'), 3);
  const l = { id: 'l1', debut: '2026-05-01', fin: '2026-05-03', formule: 'jour', lignes: [{ materielId: 'm1', qte: 1 }], statut: 'réservée' };
  assert.strictEqual(C.totaux(C.lignesLocation(l, [m])).ht, 270);
  assert.strictEqual(C.totaux(C.lignesLocation({ ...l, formule: 'weekend' }, [m])).ht, 140);
  const autre = { ...l, id: 'l2', debut: '2026-05-03', fin: '2026-05-04' };
  assert.strictEqual(C.conflits(autre, [l]).length, 1);
  assert.strictEqual(C.conflits({ ...autre, debut: '2026-05-04' }, [l]).length, 0);
});

test('attestation fiscale : paiements de l\'année, prorata SAP, CESU préfinancé', () => {
  const etat = {
    factures: [
      { id: 'a', contactId: 'c', numero: 'F-1', date: '2025-12-20', lignes: [{ designation: 'Taille', qte: 10, unite: 'h', pu: 40, tva: 10, sap: true }] },
      { id: 'b', contactId: 'c', numero: 'F-2', date: '2026-03-01', lignes: [{ designation: 'Tonte', qte: 2, unite: 'h', pu: 50, tva: 10, sap: true }, { designation: 'Arbuste', qte: 1, pu: 110, tva: 0, sap: false }] },
    ],
    paiements: [
      { factureId: 'a', date: '2025-12-28', montant: 440, mode: 'Chèque' },
      { factureId: 'b', date: '2026-03-02', montant: 100, mode: 'CESU préfinancé' },
      { factureId: 'b', date: '2026-03-02', montant: 120, mode: 'Virement' },
    ],
  };
  assert.strictEqual(C.attestation('c', 2025, etat).total, 440);
  const a = C.attestation('c', 2026, etat);
  assert.strictEqual(a.total, 110);   // 220 payés × 110/220 de part SAP
  assert.strictEqual(a.cesu, 50);
  assert.strictEqual(a.heures, 2);
  assert.strictEqual(a.creditEstime, 30);
});

test('QR code de virement (EPC) et contrôle de l\'IBAN', () => {
  assert.ok(C.ibanValide('FR76 3000 6000 0112 3456 7890 189'));
  assert.ok(!C.ibanValide('FR76 3000 6000 0112 3456 7890 188'));
  const q = C.qrVirement({ beneficiaire: 'Jardins', iban: 'FR76 3000 6000 0112 3456 7890 189', bic: 'AGRIFRPP', montant: 49.5, reference: 'F-2026-0001' }).split('\n');
  assert.deepStrictEqual(q.slice(0, 4), ['BCD', '002', '1', 'SCT']);
  assert.strictEqual(q[6], 'FR7630006000011234567890189');
  assert.strictEqual(q[7], 'EUR49.50');
  assert.strictEqual(q[10], 'F-2026-0001');
  assert.strictEqual(C.lienPaiement('https://pay.example/x?amount={montant}&ref={ref}', { montant: 12, reference: 'F 1' }), 'https://pay.example/x?amount=12.00&ref=F%201');
});
