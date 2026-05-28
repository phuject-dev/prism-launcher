╔════════════════════════════════════════════════════════════════════════════╗
║           MINECRAFT LAUNCHER - COMPLETE ELECTRON APP                       ║
║                     avec 2 Serveurs (Survival + Coming Soon)              ║
╚════════════════════════════════════════════════════════════════════════════╝

📁 PROJECT LOCATION: /home/claude/minecraft-launcher

================================================================================
🚀 QUICK START
================================================================================

1️⃣  INSTALL DEPENDENCIES
   cd /home/claude/minecraft-launcher
   npm install

2️⃣  START BACKEND SERVER (Terminal 1)
   node server.js

   Output attendu:
   ✓ Minecraft Launcher Server running on http://localhost:3000
   ✓ 🌍 Survival Plus - online
   ✓ ⚡ Tech World (Coming Soon) - coming_soon

3️⃣  START LAUNCHER (Terminal 2)
   npm start
   ou
   electron .

   Cela ouvrira une fenêtre Electron avec l'interface du launcher !

================================================================================
📦 WHAT'S INCLUDED
================================================================================

✅ LAUNCHER (Electron App)
   • Interface moderne avec dark theme
   • Sélection de serveurs avec sidebar
   • Détails du serveur avec stats
   • Installation des mods avec progression
   • Double barre de progression (globale + fichier actuel)
   • Liste des mods avec statut (⏳ ⬇️ ✓ ✗)
   • Bouton "Lancer Minecraft"
   • Modales de succès et d'erreur
   • Vérification d'intégrité (SHA256)
   • Détection des mods installés

✅ BACKEND (Express Server)
   • Serveur sur localhost:3000
   • API REST pour les manifests
   • Streaming des fichiers mods
   • Support multi-serveurs
   • Endpoint de santé (/health)

✅ 2 SERVEURS CONFIGURÉS
   🌍 Survival Plus (ACTIF)
      • 15 mods d'optimisation + fonctionnalités
      • Version 1.20.1
      • ~1.2 GB total
      
   ⚡ Tech World (À venir)
      • Prêt pour l'ajout de mods
      • Version 1.20.1

================================================================================
🎮 HOW TO USE
================================================================================

LANCER LE LAUNCHER:

Terminal 1 (Backend):
   cd /home/claude/minecraft-launcher
   node server.js

Terminal 2 (Frontend):
   cd /home/claude/minecraft-launcher
   npm start

DANS L'APP:

1. Attendre le chargement des serveurs
2. Cliquer sur "🌍 Survival Plus" (sidebar gauche)
3. Voir les détails et les 15 mods
4. Cliquer "📥 Installer les mods"
5. Observer la progression:
   - Barre globale (tous les mods)
   - Barre fichier (mod actuel)
   - Liste avec statuts en temps réel
6. Une fois fini → bouton "▶️ Lancer le jeu" activé
7. Cliquer pour lancer Minecraft

================================================================================
🛠️ STRUCTURE DU PROJET
================================================================================

minecraft-launcher/
│
├── package.json              ← Dépendances & scripts
├── server.js                 ← Backend (mods, manifests)
├── start.sh                  ← Script de démarrage rapide
├── README.md                 ← Documentation complète
│
└── src/
    ├── main.js              ← Electron main process
    │                         • Gestion fichiers
    │                         • IPC channels
    │                         • Téléchargements
    │
    ├── preload.js           ← Pont IPC sécurisé
    │                         • contextBridge
    │                         • Validation
    │
    ├── renderer.js          ← Logique UI & état
    │                         • Event listeners
    │                         • Appels API
    │                         • Updates UI
    │
    ├── index.html           ← Interface HTML
    │                         • Layout moderne
    │                         • Responsive design
    │
    └── styles.css           ← Tous les styles
                              • Dark theme
                              • Animations
                              • Responsive

================================================================================
🔌 API ENDPOINTS
================================================================================

GET /api/servers
   → Liste de tous les serveurs

GET /api/manifest/survival
   → Manifest du serveur Survival Plus

GET /api/manifest/tech
   → Manifest du serveur Tech World

GET /mods/survival/fabric-api-0.92.0.jar
   → Télécharger un mod spécifique

GET /health
   → Vérifier si le serveur fonctionne

================================================================================
⚙️ CONFIGURATION
================================================================================

CHANGER L'URL DU SERVEUR DE MODS:
   Fichier: src/main.js
   Ligne: const MODS_SERVER = 'http://localhost:3000'
   Change to: const MODS_SERVER = 'https://your-server.com'

AJOUTER UN NOUVEAU SERVEUR:
   Fichier: server.js
   
   1. Ajouter à const servers:
      {
        id: 'new-server',
        name: 'New Server Name',
        icon: '🎯',
        description: 'Description',
        status: 'online'
      }
   
   2. Ajouter à const modpacks:
      'new-server': {
        id: 'new-server',
        name: 'New Server Name',
        icon: '🎯',
        // ... config
        mods: [
          { name: '...', filename: '...', sha256: '...', size: ... },
          // ...
        ]
      }

AJOUTER DES MODS À UN SERVEUR:
   1. Ajouter l'entrée dans l'array mods
   2. Spécifier:
      • name: Nom lisible
      • filename: Nom du fichier .jar
      • sha256: Hash SHA256 du fichier
      • size: Taille en bytes

   Pour calculer le hash:
   $ sha256sum mon-mod.jar

================================================================================
🔐 SÉCURITÉ
================================================================================

✅ Vérification SHA256 de chaque mod
✅ IPC sécurisé avec preload script
✅ Contexte isolé (contextIsolation: true)
✅ Pas de Node integration en contexte renderer
✅ Validation des réponses du serveur
✅ Gestion des erreurs complète

================================================================================
💾 DONNÉES UTILISATEUR
================================================================================

Les mods sont installés dans:

Windows:
   C:\Users\[Username]\AppData\Roaming\minecraft-launcher\

Linux:
   ~/.config/minecraft-launcher/

macOS:
   ~/Library/Application Support/minecraft-launcher/

Structure:
   minecraft-launcher/
   ├── mods/           ← Tous les .jar installés
   ├── libraries/      ← Dépendances Java
   ├── assets/         ← Assets Minecraft
   └── versions/       ← Données de versions

================================================================================
🐛 TROUBLESHOOTING
================================================================================

❌ "Cannot connect to server"
   → Vérifier que server.js est lancé
   → Vérifier le port 3000 (pas de conflit)
   → Tester: curl http://localhost:3000/health

❌ "Mods won't download"
   → Vérifier la connexion internet
   → Vérifier les fichiers sur le serveur
   → Regarder les logs du serveur

❌ "Installation stuck at X%"
   → Vérifier l'espace disque disponible
   → Supprimer le mod problématique et relancer
   → Redémarrer le launcher

❌ "Minecraft won't launch"
   → Vérifier que Java 17+ est installé
   → Vérifier le chemin Java dans main.js
   → Vérifier les logs de la console

================================================================================
📈 PROCHAINES ÉTAPES
================================================================================

1. REMPLACER LES FICHIERS DUMMY
   → Télécharger les vrais mods de CurseForge
   → Calculer les hashes SHA256
   → Ajouter au server.js
   → Placer les fichiers dans un dossier /mods

2. COMPLÉTER TECH WORLD
   → Ajouter les mods au server.js
   → Configurer le manifest
   → Tester l'installation

3. METTRE EN PRODUCTION
   → Héberger sur un serveur cloud (AWS, DigitalOcean, etc.)
   → Configurer HTTPS
   → Mettre à jour l'URL du serveur dans main.js
   → Build les exécutables: npm run build

4. AJOUTER DES FONCTIONNALITÉS
   → Système de compte Minecraft
   → Synchronisation du cloud (worlds, configs)
   → Intégration Discord
   → Sélection de shaders
   → Auto-updater du launcher
   → Gestion de plusieurs versions de Minecraft

================================================================================
📚 FICHIERS IMPORTANTS
================================================================================

main.js (src/)
   • Gère les fichiers et téléchargements
   • Implémente les IPC handlers
   • Lance Minecraft
   • Vérifie les hashes

renderer.js (src/)
   • Logique de l'interface
   • Met à jour l'UI en temps réel
   • Gère les modales
   • Communication avec le backend

server.js
   • Définit les serveurs et modpacks
   • Endpoints API
   • Simule le streaming des mods
   • À remplacer par une vraie implémentation

styles.css (src/)
   • Design moderne dark theme
   • Responsive & animations
   • Variables CSS pour personnalisation
   • 2000+ lignes de CSS pur

================================================================================
❓ QUESTIONS?
================================================================================

Consulte le README.md pour plus de détails:
   cat /home/claude/minecraft-launcher/README.md

Ou explore le code:
   • src/main.js pour comprendre le système de fichiers
   • server.js pour ajouter de nouveaux serveurs
   • renderer.js pour modifier l'UI
   • styles.css pour le design

================================================================================

🎉 READY TO GO! 🎉

Pour démarrer, exécute simplement:

Terminal 1:  cd /home/claude/minecraft-launcher && node server.js
Terminal 2:  cd /home/claude/minecraft-launcher && npm start

Le launcher s'ouvrira automatiquement!

================================================================================
