# Digital Twin - Systeme 3 cuves

Nom: ABComputer

## Description

Ce projet est un jumeau numerique React/Vite pour simuler un systeme industriel de stockage, preparation, chauffage et distribution d'eau avec trois cuves: C1, C2 et CS.

## Lancement

Utiliser le fichier `Open Digital Twin.vbs` fourni dans le dossier principal pour ouvrir automatiquement les trois postes:

- Poste Supervision
- Poste Operateur
- Poste Automate / PLCSIM

Le projet peut aussi etre lance en mode developpement avec:

```bash
npm run dev
```

## Partie Simulation

La page `Partie Simulation` permet de tester les entrees et les defauts du systeme:

- defaut PT100
- defaut niveau analogique
- defaut debitmetre
- defaut pompe
- defaut melangeur
- surpression
- niveau bas
- niveau haut
- perte heartbeat
- coupure OPC UA
- defaut bypass
- arret d'urgence

Cette partie sert a verifier que les securites, alarmes et reactions automatiques du systeme fonctionnent correctement.

## Versions synchronisees

Les trois postes partagent le meme etat de simulation. Une action faite dans un poste est visible dans les autres postes.
