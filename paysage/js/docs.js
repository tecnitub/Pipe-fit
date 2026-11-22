// Paysage CRM : documents au format A4 (devis, facture, avoir, reçu, contrat de location, attestation fiscale).
(function () {
  'use strict';
  const C = window.Calc, A = window.App;
  const { esc } = A;
  const eur = C.eur, fr = C.fr;

  function entete(titre, numero, sousTitre = '') {
    const s = A.S.settings;
    return `<header class="d-head">
      <div class="d-ent">
        ${s.logo ? `<img src="${s.logo}" alt="" class="d-logo">` : ''}
        <strong class="d-nom">${esc(s.nom || 'Votre entreprise')}</strong>
        <div>${esc(s.adresse)}</div><div>${esc([s.cp, s.ville].filter(Boolean).join(' '))}</div>
        <div>${[s.tel && 'Tél. ' + esc(s.tel), esc(s.email)].filter(Boolean).join(' · ')}</div>
        ${s.sapNumero ? `<div class="d-sap">Organisme de services à la personne déclaré n° ${esc(s.sapNumero)}</div>` : ''}
      </div>
      <div class="d-titre"><h2>${esc(titre)}</h2>${numero ? `<div class="d-num">${esc(numero)}</div>` : ''}${sousTitre}</div>
    </header>`;
  }
  function blocClient(c, extra = '') {
    return `<div class="d-client"><div class="d-lbl">Client</div><strong>${esc(A.nomContact(c))}</strong>
      ${c && c.type === 'professionnel' && c.societe && (c.prenom || c.nom) ? `<div>À l'attention de ${esc([c.prenom, c.nom].filter(Boolean).join(' '))}</div>` : ''}
      <div>${esc(c?.adresse)}</div><div>${esc([c?.cp, c?.ville].filter(Boolean).join(' '))}</div>
      ${c?.tel ? `<div>Tél. ${esc(c.tel)}</div>` : ''}${extra}</div>`;
  }
  function pied() {
    const s = A.S.settings;
    return `<footer class="d-pied">${[esc(s.nom), esc(s.forme), s.siret && 'SIRET ' + esc(s.siret), s.ape && 'APE ' + esc(s.ape), esc(s.rcs),
      s.tvaIntra && !s.franchise && 'TVA ' + esc(s.tvaIntra), s.assurance && 'Assurance : ' + esc(s.assurance)].filter(Boolean).join(' · ')}</footer>`;
  }
  function tableLignes(lignes) {
    const aSAP = lignes.some(l => l.sap && l.type !== 'titre');
    return `<table class="d-table"><thead><tr><th>Désignation</th><th class="n">Qté</th><th>Unité</th><th class="n">PU HT</th><th class="n">TVA</th><th class="n">Total HT</th></tr></thead><tbody>
      ${lignes.map(l => l.type === 'titre'
        ? `<tr class="d-sec"><td colspan="6">${esc(l.designation)}</td></tr>`
        : `<tr><td>${esc(l.designation)}${l.sap ? '<sup class="d-star">*</sup>' : ''}${l.description ? `<div class="d-desc">${esc(l.description)}</div>` : ''}${C.num(l.remise) ? `<div class="d-desc">Remise ${C.num(l.remise)} %</div>` : ''}</td>
          <td class="n">${C.num(l.qte).toLocaleString('fr-FR')}</td><td>${esc(l.unite)}</td><td class="n">${eur(l.pu)}</td><td class="n">${A.S.settings.franchise ? '—' : C.num(l.tva).toLocaleString('fr-FR') + ' %'}</td><td class="n">${eur(C.ligneHT(l))}</td></tr>`).join('')}
    </tbody></table>${aSAP ? '<p class="d-note"><sup>*</sup> Prestation de services à la personne (petits travaux de jardinage) ouvrant droit au crédit d\'impôt de 50 % (art. 199 sexdecies du CGI).</p>' : ''}`;
  }
  function blocTotaux(t, extra = '') {
    const s = A.S.settings;
    return `<div class="d-totaux"><table>
      <tr><td>Total HT</td><td class="n">${eur(t.ht)}</td></tr>
      ${s.franchise ? '' : t.tvas.map(x => `<tr><td>TVA ${x.taux.toLocaleString('fr-FR')} % sur ${eur(x.base)}</td><td class="n">${eur(x.montant)}</td></tr>`).join('')}
      <tr class="d-ttc"><td>Total TTC</td><td class="n">${eur(t.ttc)}</td></tr>${extra}
    </table>${s.franchise ? '<p class="d-note">TVA non applicable, art. 293 B du CGI.</p>' : ''}</div>`;
  }

  function devisDoc(d) {
    const s = A.S.settings, c = A.contact(d.contactId), t = C.totaux(d.lignes, { franchise: s.franchise });
    const fin = C.ajouterJours(d.date, d.validite || 30);
    const credit = t.sapTTC ? C.r2(Math.min(t.sapTTC, C.PLAFOND_JARDINAGE) * C.TAUX_CREDIT) : 0;
    return `<article class="paper">${entete('Devis', d.numero, `<div>Date : ${fr(d.date)}</div><div>Valable jusqu'au ${fr(fin)}</div>`)}
      <div class="d-meta">${blocClient(c)}<div class="d-objet">${d.objet ? `<div class="d-lbl">Objet</div><strong>${esc(d.objet)}</strong>` : ''}${d.adresseChantier ? `<div class="d-lbl">Lieu d'intervention</div><div>${esc(d.adresseChantier)}</div>` : ''}${d.intervention ? `<div class="d-lbl">Intervention prévue</div><div>${fr(d.intervention)}</div>` : ''}</div></div>
      ${tableLignes(d.lignes)}
      ${blocTotaux(t, credit && c?.type !== 'professionnel' ? `<tr class="d-credit"><td>Crédit d'impôt estimé (50 %)</td><td class="n">− ${eur(credit)}</td></tr><tr class="d-credit"><td>Coût réel après crédit d'impôt</td><td class="n">${eur(t.ttc - credit)}</td></tr>` : '')}
      ${d.notes ? `<p class="d-texte">${esc(d.notes)}</p>` : ''}${s.mentionsDevis ? `<p class="d-texte">${esc(s.mentionsDevis)}</p>` : ''}
      <div class="d-signs"><div><div class="d-lbl">Pour l'entreprise</div><div>${esc(s.dirigeant)}</div></div>
      <div class="d-accord"><div class="d-lbl">Bon pour accord — date et signature du client</div>${d.signature ? `<img src="${d.signature}" alt="Signature du client"><div>${esc(d.signataire || A.nomContact(c))}, le ${fr(d.signeLe)}</div>` : '<div class="d-vide"></div>'}</div></div>
      ${pied()}</article>`;
  }

  function factureDoc(f) {
    const s = A.S.settings, c = A.contact(f.contactId), e = C.etatFacture(f, A.S.paiements, A.auj());
    const avoir = e.ttc < 0;
    const pays = A.S.paiements.filter(p => p.factureId === f.id);
    const ref = f.numero || 'Brouillon';
    const qr = !avoir && e.reste > 0 && C.ibanValide(s.iban) ? A.qrSVG(C.qrVirement({ beneficiaire: s.titulaire || s.nom, iban: s.iban, bic: s.bic, montant: e.reste, reference: ref }), 110) : '';
    const factureOrigine = f.avoirDe ? A.S.factures.find(x => x.id === f.avoirDe) : null;
    return `<article class="paper">${entete(avoir ? 'Avoir' : 'Facture', f.numero || 'BROUILLON', `<div>Date : ${fr(f.date)}</div>${!avoir ? `<div>Échéance : ${f.echeance && f.echeance !== f.date ? fr(f.echeance) : 'à réception'}</div>` : ''}${factureOrigine ? `<div>Sur facture ${esc(factureOrigine.numero)}</div>` : ''}`)}
      <div class="d-meta">${blocClient(c)}<div class="d-objet">${f.objet ? `<div class="d-lbl">Objet</div><strong>${esc(f.objet)}</strong>` : ''}${f.adresseChantier ? `<div class="d-lbl">Lieu d'intervention</div><div>${esc(f.adresseChantier)}</div>` : ''}${f.intervention ? `<div class="d-lbl">Date d'intervention</div><div>${fr(f.intervention)}</div>` : ''}</div></div>
      ${tableLignes(f.lignes)}
      ${blocTotaux(e, pays.length ? `${pays.map(p => `<tr><td>Réglé le ${fr(p.date)} (${esc(p.mode)})</td><td class="n">− ${eur(p.montant)}</td></tr>`).join('')}<tr class="d-ttc"><td>Reste à payer</td><td class="n">${eur(Math.max(0, e.reste))}</td></tr>` : '')}
      ${!avoir ? `<div class="d-reglement"><div><div class="d-lbl">Règlement</div>
        <div>Par virement, carte bancaire, chèque à l'ordre de ${esc(s.titulaire || s.nom)}, espèces${s.sapNumero ? ' ou CESU' : ''}.</div>
        ${s.iban ? `<div>IBAN : <strong>${esc(s.iban)}</strong>${s.bic ? ' · BIC : ' + esc(s.bic) : ''}</div><div>Référence à indiquer : ${esc(ref)}</div>` : ''}
        ${f.notes ? `<p>${esc(f.notes)}</p>` : ''}<p>${esc(s.mentionsFacture)}</p>${c?.type === 'professionnel' ? `<p>${esc(s.penalites)}</p>` : ''}</div>
        ${qr ? `<div class="d-qr">${qr}<div>Scannez avec votre appli bancaire pour payer par virement</div></div>` : ''}</div>` : ''}
      ${pied()}</article>`;
  }

  function recuDoc(p) {
    const s = A.S.settings, f = A.S.factures.find(x => x.id === p.factureId), c = A.contact(f?.contactId);
    const e = f ? C.etatFacture(f, A.S.paiements, A.auj()) : null;
    return `<article class="paper recu">${entete('Reçu de paiement', '', `<div>Le ${fr(p.date)}</div>`)}
      <div class="d-meta">${blocClient(c)}</div>
      <p class="d-texte">Nous avons reçu de ${esc(A.nomContact(c))} la somme de <strong>${eur(p.montant)}</strong> par ${esc(p.mode)}${p.reference ? ' (' + esc(p.reference) + ')' : ''}, en règlement de la facture ${esc(f?.numero || '')}${f?.objet ? ' — ' + esc(f.objet) : ''}.</p>
      ${e ? `<p class="d-texte">${e.reste > 0.005 ? `Reste à payer sur cette facture : <strong>${eur(e.reste)}</strong>.` : 'La facture est entièrement réglée. Merci !'}</p>` : ''}
      <div class="d-signs"><div><div class="d-lbl">Pour l'entreprise</div><div>${esc(s.dirigeant)}</div></div></div>${pied()}</article>`;
  }

  function locationDoc(l) {
    const s = A.S.settings, c = A.contact(l.contactId);
    const lignes = C.lignesLocation(l, A.S.materiel), t = C.totaux(lignes, { franchise: s.franchise });
    const jours = C.nbJours(l.debut, l.fin);
    const formule = { jour: 'à la journée', demi: 'à la demi-journée', weekend: 'week-end', semaine: 'à la semaine' }[l.formule] || 'à la journée';
    return `<article class="paper">${entete('Contrat de location', l.numero, `<div>Établi le ${fr(l.debut)}</div>`)}
      <div class="d-meta">${blocClient(c, c?.email ? `<div>${esc(c.email)}</div>` : '')}<div class="d-objet"><div class="d-lbl">Période</div><strong>Du ${fr(l.debut)} au ${fr(l.fin)}</strong><div>${jours} jour${jours > 1 ? 's' : ''} · formule ${formule}</div>
        <div class="d-lbl">Caution</div><div>${eur(l.caution)} — ${esc(l.cautionMode || '')} (${esc(l.cautionStatut || 'à recevoir')})</div></div></div>
      ${tableLignes(lignes)}${blocTotaux(t)}
      <div class="d-etats"><div><div class="d-lbl">État au départ</div><p>${esc(l.etatDepart) || '—'}</p></div><div><div class="d-lbl">État au retour</div><p>${esc(l.etatRetour) || '—'}${l.retourLe ? `<br>Rendu le ${fr(l.retourLe)}` : ''}</p></div></div>
      <div class="d-lbl">Conditions de location</div><p class="d-texte petit">${esc(s.conditionsLocation)}</p>
      <div class="d-signs"><div><div class="d-lbl">Le loueur</div><div>${esc(s.dirigeant || s.nom)}</div></div>
      <div class="d-accord"><div class="d-lbl">Le locataire — « lu et approuvé »</div>${l.signature ? `<img src="${l.signature}" alt="Signature du locataire"><div>${esc(l.signataire || A.nomContact(c))}</div>` : '<div class="d-vide"></div>'}</div></div>
      ${pied()}</article>`;
  }

  // Attestation fiscale annuelle (art. D. 7233-1 du code du travail) — mentions obligatoires
  function attestationDoc(contactId, annee) {
    const s = A.S.settings, c = A.contact(contactId), a = C.attestation(contactId, annee, A.S);
    const intervenants = (s.intervenants || s.dirigeant || '').split(',').map(x => x.trim()).filter(Boolean);
    return `<article class="paper">${entete('Attestation fiscale', 'Année ' + annee, `<div>Services à la personne</div><div>Établie le ${fr(A.auj())}</div>`)}
      <div class="d-meta">${blocClient(c)}<div class="d-objet"><div class="d-lbl">Organisme</div><strong>${esc(s.nom)}</strong>
        <div>Déclaration SAP n° ${esc(s.sapNumero || '— à renseigner dans les réglages —')}${s.sapDate ? ' du ' + fr(s.sapDate) : ''}</div>${s.siret ? `<div>SIRET ${esc(s.siret)}</div>` : ''}</div></div>
      <p class="d-texte">Je soussigné(e) <strong>${esc(s.dirigeant || '…')}</strong>, représentant ${esc(s.nom)}, atteste que <strong>${esc(A.nomContact(c))}</strong>, demeurant ${esc(A.adresseContact(c))}, a bénéficié en ${annee} de services à la personne à son domicile : <strong>${esc(a.natures.join(', ') || 'petits travaux de jardinage')}</strong>.</p>
      <table class="d-table"><thead><tr><th>Facture</th><th>Date</th><th>Prestation</th><th class="n">Heures</th><th class="n">Payé en ${annee}</th><th class="n">dont CESU préfinancé</th></tr></thead><tbody>
        ${a.lignes.map(l => `<tr><td>${esc(l.numero)}</td><td>${fr(l.date)}</td><td>${esc(l.objet)}</td><td class="n">${l.heures ? l.heures.toLocaleString('fr-FR') : '—'}</td><td class="n">${eur(l.eligible)}</td><td class="n">${l.cesu ? eur(l.cesu) : '—'}</td></tr>`).join('') || '<tr><td colspan="6">Aucun paiement de services à la personne reçu sur l\'année.</td></tr>'}
      </tbody></table>
      <div class="d-totaux"><table>
        <tr class="d-ttc"><td>Montant total payé par le client en ${annee}</td><td class="n">${eur(a.total)}</td></tr>
        <tr><td>dont réglé en CESU préfinancés</td><td class="n">${eur(a.cesu)}</td></tr>
        <tr><td>Nombre d'heures d'intervention</td><td class="n">${a.heures.toLocaleString('fr-FR')} h</td></tr>
      </table></div>
      <p class="d-texte">Intervenant${intervenants.length > 1 ? 's' : ''} : ${esc(intervenants.join(', ') || '—')}. Modes de paiement : ${esc(a.modes.join(', ') || '—')}.</p>
      <p class="d-texte petit">Les sommes versées ouvrent droit au crédit d'impôt prévu à l'article 199 sexdecies du code général des impôts, égal à 50 % des dépenses, dans la limite de ${eur(a.plafond)} de dépenses par an et par foyer pour les petits travaux de jardinage (et du plafond global des services à la personne). Le montant des CESU préfinancés par l'employeur ou le comité d'entreprise, exonéré d'impôt, doit être déduit de la base du crédit d'impôt. Le client conserve cette attestation pour sa déclaration de revenus.</p>
      <div class="d-signs"><div></div><div class="d-accord"><div class="d-lbl">Fait à ${esc(s.ville || '…')}, le ${fr(A.auj())}</div><div class="d-vide"></div><div>${esc(s.dirigeant)}</div></div></div>
      ${pied()}</article>`;
  }

  // ---------- Visionneuse : aperçu, impression / PDF, partage ----------
  function afficher(titre, pages, { texte = '', tel = '', email = '' } = {}) {
    const v = A.$('#doc');
    v.innerHTML = `<div class="doc-bar"><button type="button" class="btn ghost" data-act="doc-fermer">${A.ico('x')}<span>Fermer</span></button><strong class="grow">${esc(titre)}</strong>
      <button type="button" class="btn primary" data-act="doc-imprimer">${A.ico('imprimer')}<span>Imprimer / PDF</span></button>
      ${texte ? `<button type="button" class="btn" data-act="doc-partager">${A.ico('partage')}<span>Envoyer</span></button>` : ''}</div>
      <div class="doc-pages">${pages}</div>`;
    v.hidden = false; document.body.classList.add('doc-open');
    A.docCourant = { titre, texte, tel, email };
    document.title = titre;
  }
  A.actions['doc-fermer'] = () => { const v = A.$('#doc'); v.hidden = true; v.innerHTML = ''; document.body.classList.remove('doc-open'); A.rendre(); };
  A.actions['doc-imprimer'] = () => {
    try { window.print(); } catch (e) { /* rien */ }
    setTimeout(() => { if (window.PAYSAGE_FICHIER_UNIQUE && window.top !== window) A.toast('L\'impression n\'est pas possible dans l\'aperçu en ligne : ouvrez l\'application installée.'); }, 400);
  };
  A.actions['doc-partager'] = () => {
    const d = A.docCourant; if (!d) return;
    A.fenetre('Envoyer au client', `<p class="aide">Le message reprend le document. Pour joindre le PDF, utilisez « Imprimer / PDF » puis « Enregistrer au format PDF ».</p>
      <textarea id="msg-envoi" rows="7">${esc(d.texte)}</textarea>
      <div class="actions-ligne">${d.tel ? `<a class="btn" href="${A.smsLien(d.tel, d.texte)}" id="lien-sms">${A.ico('sms')}SMS</a>` : ''}
      ${d.email ? `<a class="btn" href="mailto:${esc(d.email)}?subject=${encodeURIComponent(d.titre)}&body=${encodeURIComponent(d.texte)}">${A.ico('mail')}E-mail</a>` : ''}
      <button type="button" class="btn" data-act="envoi-partager">${A.ico('partage')}Partager…</button><button type="button" class="btn" data-act="envoi-copier">${A.ico('copie')}Copier</button></div>`);
  };
  A.actions['envoi-partager'] = () => A.partager(A.docCourant.titre, A.$('#msg-envoi').value);
  A.actions['envoi-copier'] = () => A.copier(A.$('#msg-envoi').value);

  A.docs = { devisDoc, factureDoc, recuDoc, locationDoc, attestationDoc, afficher };
})();
