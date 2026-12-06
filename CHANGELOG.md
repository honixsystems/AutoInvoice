# Changelog

## [1.7.0] - 2026-12-06
- Facturation garage : lignes de prestations depuis le catalogue (forfait ou main d'œuvre à l'heure) ou libres, un taux de TVA par ligne
- Trois styles de factures au choix (Classique, Moderne, Épuré), le style actuel restant celui par défaut
- TVA : réglage « prix saisis HT ou TTC » par type de facture, et correction du calcul (la TVA affichée ne correspondait pas au total à payer)
- Langue des factures par client (français, anglais, allemand)
- Numérotation configurable : format actuel, par année ou continue, avec préfixe et premier numéro
- Factures électroniques sans connexion : Peppol UBL (Belgique) et Factur-X (France, Allemagne), conformes aux règles officielles
- Export comptable : archive ZIP des factures d'une période avec un récapitulatif Excel
- Sauvegardes automatiques quotidiennes, copie de la base avant chaque mise à jour, sauvegarde et restauration en un clic
- Réglage de la taille du texte des conditions générales de vente
- Montants affichés au format monétaire (fini les « 166.39999999999998 € ») et lignes vides masquées dans les encadrés
- QR code de paiement corrigé : le numéro de facture apparaît bien comme communication du virement
- Palette de commandes accessible sous Windows avec Ctrl+K
- La fiche d'un client n'affiche plus les factures de vente des autres clients
- Nouveau README en anglais

## [1.6.0] - 2026-11-19
- AutoInvoice devient open source (licence MIT)
- Suppression du système de licence : plus aucune activation ni connexion à un serveur de licence
- Les mises à jour automatiques et les téléchargements passent par les releases GitHub
- Les icônes sont intégrées à l'application, qui fonctionne désormais entièrement hors-ligne

## [1.5.0] - 2025-09-23
- Ajout du paramètrage de la facturation de vente
- Ajout du paramètrage de la facturation de transport

## [1.4.4] - 2025-05-04
- Amélioration de l'interface de configuration
- Amélioration de l'interface d'accueil
- Amélioration de l'interface de génération de factures
- Début de développement de la facturation de garage

## [1.4.3] - 2025-04-26
- Ajout de la pagination sur les factures et les clients
- Résolution d'un problème concernant les couleurs de l'application
- Ajout du modèle de facture de transport

## [1.4.2] - 2025-04-25
- Résolution du problème de CORS avec le serveur de license
- Résolution du problème de la configuration initiale

## [1.4.1] - 2025-04-24
- Ajout du système de license dans le logiciel
- Retravail de l'interface de paramètres
- Ajout de la possibilité de retirer la license

## [1.4.0] - 2025-04-23
- Amélioration de la génération des factures (Typst)
- Ajout du template de facture de vente
- Ajout d'un numéro de facture plus simple
- Ajout de la fonctionnalité d'annulation de facture
- Ajout d'un QR Code sur les factures pour le règlement
- Ajout d'un bouton pour exporter les factures en CSV
- Ajout de l'export PDF
- Amélioration de la prévisualisation des factures
- Ajout de l'IBAN et du BIC dans les paramètres de l'entreprise
- Ajout d'une carte de statistique des ventes
- Ouverture automatique des fichiers exportés

## [1.3.0] - 2025-04-09

- Ajout d'un systeme de multi-page pour les factures
- Amélioration de l'UX lors de la sauvegarde des factures
- Résolution des problèmes de permissions sur Windows
- Résolution des problèmes d'impression des factures
- Résolution du problème d'édition des factures
- Suppression automatique des factures lors de la suppression d'un client
- Suppression de l'enregistrement en PDF pour toutes les factures (à venir dans la prochaine version)
- Résolution de problèmes mineurs

## [1.2.2] - 2025-04-06

- Ajout d'une page de visualisation des factures
- Ajout d'une palette de commande pour la navigation
- Ajout de raccourcis clavier pour les actions principales

## [1.2.1] - 2025-04-04

- Résolution du problème de dark mode
- Ajout d'un indicateur d'enregistrement automatique dans les paramètres
- Formatage de la date de la mise à jour
- Résolution d'un problème de permissions pour le logo sur Windows

## [1.2.0] - 2025-04-04

- Ajout d'une page de configuration initiale
- Changement du logo de l'application

## [1.1.4] - 2025-04-04

- Amélioration de l'affichage
- Ajout du choix des fonctionnalités affichées
- Résolution des problèmes avec les factures de transport

## [1.1.3] - 2025-04-03

- Ajout du numéro de TVA dans les paramètres de l'entreprise
- Amélioration de l'affichage des factures


## [1.1.2] - 2025-04-03

- Ajout d'une page de gestion des clients
- Ajout d'une table pour afficher les clients
- Ajout d'un formulaire pour créer un client
- Ajout d'un formulaire pour modifier un client
- Ajout d'un bouton pour supprimer un client

## [1.1.1] - 2025-04-02

- Ajout du bouton de modification du client
- Ajout du bouton de suppression du client
- Ajout du bouton de création du client
- Ajout du bouton de modification du véhicule
- Ajout du bouton de suppression du véhicule

## [1.1.0] - 2025-04-01

- Ajout des paramètres de l'application
- Ajout des mises à jour automatiques
- Ajout de la possibilité de choisir la couleur primaire de la facture
- Ajout de la possibilité de choisir le thème de l'application
- Ajout de la possibilité de choisir les notifications de l'application
- Ajout de la possibilité de choisir les mises à jour automatiques

## [1.0.0] - 2025-03-31

- Première version du logiciel
