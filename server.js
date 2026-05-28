const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

// Serve mods files
app.use('/mods', express.static(path.join(__dirname, 'mods')));

// Server data
const servers = [
  {
    id: 'prism',
    name: 'PRISM',
    description: 'Serveur Minecraft communautaire',
    status: 'online'
  }
];

// Modpacks data
const modpacks = {
  prism: {
    id: 'prism',
    name: 'PRISM',
    description: 'Serveur Minecraft communautaire',
    serverIp: 'play.prism-mc.fr',
    mcVersion: '26.1.2',
    modLoader: 'fabric',
    javaargs: '-Xmx4G -Xms2G -XX:+UseG1GC -XX:MaxGCPauseMillis=200',
    totalSize: 1258291200,
    mods: [
      {
        name: 'Fabric API',
        filename: 'fabric-api-0.92.0.jar',
        sha256: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6',
        size: 1524000
      },
      {
        name: 'Sodium (Performance)',
        filename: 'sodium-0.5.3.jar',
        sha256: 'b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7',
        size: 1256000
      },
      {
        name: 'Lithium',
        filename: 'lithium-0.11.2.jar',
        sha256: 'c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8',
        size: 856000
      },
      {
        name: 'Starlight',
        filename: 'starlight-1.1.2.jar',
        sha256: 'd4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9',
        size: 512000
      },
      {
        name: 'Iris Shaders',
        filename: 'iris-1.7.4.jar',
        sha256: 'e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0',
        size: 5248000
      },
      {
        name: 'EMI (Crafting Guide)',
        filename: 'emi-1.0.24.jar',
        sha256: 'f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1',
        size: 2048000
      },
      {
        name: 'Inventory Essentials',
        filename: 'inv-essence-0.3.1.jar',
        sha256: 'g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2',
        size: 1024000
      },
      {
        name: 'Better Beacon',
        filename: 'better-beacon-1.0.0.jar',
        sha256: 'h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3',
        size: 512000
      },
      {
        name: 'Adorn',
        filename: 'adorn-3.4.0.jar',
        sha256: 'i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4',
        size: 3048000
      },
      {
        name: 'Waystones',
        filename: 'waystones-3.1.0.jar',
        sha256: 'j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5',
        size: 1856000
      },
      {
        name: 'No Chat Reports',
        filename: 'nochats-0.3.2.jar',
        sha256: 'k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6',
        size: 256000
      },
      {
        name: 'Mod Menu',
        filename: 'modmenu-7.2.2.jar',
        sha256: 'l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6a7',
        size: 512000
      },
      {
        name: 'Continuity',
        filename: 'continuity-3.0.7.jar',
        sha256: 'm3n4o5p6q7r8s9t0u1v2w3x4y5z6a7b8',
        size: 1024000
      },
      {
        name: 'Indium',
        filename: 'indium-1.0.28.jar',
        sha256: 'n4o5p6q7r8s9t0u1v2w3x4y5z6a7b8c9',
        size: 512000
      },
      {
        name: 'Entity Culling',
        filename: 'entity-culling-1.6.2.jar',
        sha256: 'o5p6q7r8s9t0u1v2w3x4y5z6a7b8c9d0',
        size: 768000
      }
    ]
  },
};

// Routes

// Get list of servers
app.get('/api/servers', (req, res) => {
  res.json(servers);
});

// Get server manifest
app.get('/api/manifest/:serverId', (req, res) => {
  const { serverId } = req.params;

  const modpack = modpacks[serverId];
  if (!modpack) {
    return res.status(404).json({ error: 'Server not found' });
  }

  res.json(modpack);
});

// Download mod file (simulated)
app.get('/mods/:serverId/:filename', (req, res) => {
  const { serverId, filename } = req.params;

  // In production, serve real files from disk
  // For now, simulate file download with dummy data
  const modpack = modpacks[serverId];
  if (!modpack) {
    return res.status(404).json({ error: 'Server not found' });
  }

  const mod = modpack.mods.find(m => m.filename === filename);
  if (!mod) {
    return res.status(404).json({ error: 'Mod not found' });
  }

  // Simulate file download
  res.setHeader('Content-Length', mod.size);
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  // Send dummy data (in production, send real file)
  const buffer = Buffer.alloc(mod.size);
  res.send(buffer);
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Start server
app.listen(PORT, () => {
  console.log(`\n🚀 Minecraft Launcher Server running on http://localhost:${PORT}`);
  console.log(`\n📦 Available Servers:`);
  servers.forEach(s => {
    console.log(`   ${s.icon} ${s.name} - ${s.status}`);
  });
  console.log(`\n📝 API Endpoints:`);
  console.log(`   GET  /api/servers              - List all servers`);
  console.log(`   GET  /api/manifest/:serverId   - Get server manifest`);
  console.log(`   GET  /mods/:serverId/:filename - Download mod`);
  console.log(`   GET  /health                   - Health check`);
  console.log('\n');
});
