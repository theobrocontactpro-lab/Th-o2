# Station Zéro — Jeu de déduction sociale multijoueur (2D low poly)

**Station Zéro** est un jeu multijoueur temps réel sur navigateur inspiré des mécaniques de déduction sociale (rôles secrets, missions, éliminations, réunions, votes et sabotages), intégré à la plateforme **JEUX1THEODORE**.

## Fonctionnalités

- **Moteur 2D Phaser 3** : carte vue du dessus style maquette low poly avec calques séparés (fond spatial, coque/murs, sols colorés par salle, mobilier/props, portes verrouillables, zones d’interaction, personnages modulaires et masque d’obscurité).
- **Serveur autoritaire Node.js + Socket.IO** :
  - Boucle de simulation à 20 Hz.
  - Gestion stricte des rôles secrets (aucun rôle adverse envoyé au client avant la fin de partie).
  - Validation des collisions (murs, meubles et portes sabotées), des déplacements, des éliminations (rôle, distance, temps de recharge), des sabotages, des missions, du chat (canal fantômes isolé) et des votes.
  - Codes de salon uniques à 4 lettres et reconnexion automatique.
- **4 à 15 joueurs** (+ ajout/retrait de **bots** par l’hôte pour compléter un salon ou tester seul).
- **Personnalisation modulaire (256 combinaisons)** :
  - 16 couleurs distinctes (grille 4×4, unicité garantie par salon).
  - 16 accessoires indépendants (grille 4×4).
  - Sprites modulaires partagés entre l’interface SVG et les textures Canvas mises en cache dans Phaser 3.
- **Carte 1 : Station Spatiale (8 salles interconnectées)** :
  - Cafétéria (centre, bouton de réunion d’urgence), Réacteur, Serre, Navigation, Infirmerie, Stockage, Communication et Maintenance.
  - Couloirs larges formant plusieurs boucles (aucune impasse inutile).
- **Catalogue complet des 30 missions interactives** :
  - **Maintenance (01–05)** : Relier les câbles, Nettoyer le filtre, Réparer le circuit, Ajuster la pression, Rediriger l’énergie (2 étapes).
  - **Infirmerie (06–09)** : Scanner médical, Classer les échantillons, Désinfecter les surfaces, Préparer les analyses.
  - **Navigation (10–14)** : Saisir le code, Télécharger les données (2 étapes), Aligner les anneaux, Synchroniser les horloges, Trier les données.
  - **Réacteur (15–18)** : Stabiliser le noyau, Reproduire les lumières, Recharger la batterie, Remplacer les fusibles.
  - **Serre (19–22)** : Arroser les plantes, Remplir les réservoirs, Identifier les plantes, Cultiver les graines.
  - **Stockage (23–26)** : Trier les caisses, Distribuer les colis (2 étapes), Scanner les stocks, Débloquer le convoyeur.
  - **Communication (27–30)** : Régler l’antenne, Décrypter le message, Régler les fréquences, Connecter les satellites.
- **Sabotages avec réparations interactives** :
  - Extinction partielle des lumières (Maintenance).
  - Dysfonctionnement critique du réacteur avec compte à rebours fatal (Réacteur).
  - Perte de communication masquant la barre de progression et les marqueurs de carte (Communication).
  - Fermeture temporaire des portes de la Cafétéria (10 s).

## Contrôles

- **Clavier (PC)** : `ZQSD` / `WASD` / Flèches pour se déplacer, `E` pour interagir, `R` pour signaler, `K` pour éliminer (Saboteur), `M` ou `Tab` pour ouvrir la mini-carte.
- **Tactile (Mobile / Tablette)** : joystick virtuel à gauche et boutons d’action contextuels à droite.

## Installation et lancement en local

```bash
npm install
npm run dev
```

Ouvre ensuite `http://localhost:3000` (ou directement `http://localhost:3000/?mode=station`).

## Build et déploiement en production

```bash
npm run build
npm run lint
```

Le serveur HTTP/WebSocket démarre sur le port défini par `process.env.PORT` (3000 par défaut) via `node server.ts` (ou `npx tsx server.ts`).

## Structure des fichiers principaux

- `src/shared/station/types.ts` — Types partagés client/serveur.
- `src/shared/station/customization.ts` — Catalogue des 16 couleurs et 16 skins.
- `src/shared/station/mapData.ts` — Coordonnées des 8 salles, couloirs, meubles, portes et collisions partagées.
- `src/shared/station/missionsData.ts` — Catalogue des 30 missions et de leurs consoles.
- `server/stationEngine.ts` — Moteur serveur autoritaire (Socket.IO).
- `src/game/station/characterCanvas.ts` — Générateur de textures modulaires pour Phaser.
- `src/game/station/StationScene.ts` — Scène Phaser 3 et boucle de rendu 2D.
- `src/components/station/missions/` — Les 30 mini-jeux interactifs et réparations de sabotage.
- `src/components/station/` — Menus, personnalisation, salon, HUD, mini-carte, réunions/votes et écran de fin.
