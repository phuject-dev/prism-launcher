const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron');

// Désactive l'accélération GPU qui crash sur certains drivers Windows
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-gpu-sandbox');
app.commandLine.appendSwitch('disable-software-rasterizer');

if (process.env.NODE_ENV === 'development') {
  try {
    require('electron-reload')(__dirname, {
      electron: require(`${__dirname}/../node_modules/electron`),
      hardResetMethod: 'exit'
    });
  } catch { }
}
const path = require('path');
const fs = require('fs');
const { authenticate } = require('./auth');
const { launch } = require('./launcher');
const axios = require('axios');
const crypto = require('crypto');
const { spawn } = require('child_process');

let mainWindow;
const MODS_SERVER = 'http://localhost:3000'; // Change for production
const MINECRAFT_DIR = path.join(app.getPath('appData'), '.minecraft');

// Ensure directories exist
function ensureDirectories() {
  const dirs = [
    MINECRAFT_DIR,
    path.join(MINECRAFT_DIR, 'mods'),
    path.join(MINECRAFT_DIR, 'libraries'),
    path.join(MINECRAFT_DIR, 'assets'),
    path.join(MINECRAFT_DIR, 'versions')
  ];
  dirs.forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });
}

// Create window
function createWindow() {
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1100,
    height: 750,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#09090B',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false
    },
    icon: path.join(__dirname, 'assets/icon.png')
  });

  mainWindow.loadFile('src/index.html');

  // Redirige les console.log du renderer vers le terminal
  mainWindow.webContents.on('console-message', (_, level, msg) => {
    console.log(`[renderer] ${msg}`);
  });

  if (process.argv.includes('--debug')) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// IPC: Window controls
ipcMain.on('window-control', (event, action) => {
  if (!mainWindow) return;
  if (action === 'close') mainWindow.close();
  else if (action === 'minimize') mainWindow.minimize();
  else if (action === 'maximize') mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
});

// Calculate file hash
async function calculateHash(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', data => hash.update(data));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

// Download file with progress
async function downloadFile(url, destPath, onProgress) {
  try {
    const response = await axios.get(url, {
      responseType: 'stream'
    });

    const totalLength = response.headers['content-length'];
    let downloadedLength = 0;

    return new Promise((resolve, reject) => {
      const file = fs.createWriteStream(destPath);

      response.data.on('data', chunk => {
        downloadedLength += chunk.length;
        if (onProgress) {
          onProgress({
            progress: (downloadedLength / totalLength) * 100,
            downloaded: downloadedLength,
            total: totalLength
          });
        }
      });

      response.data.pipe(file);
      file.on('finish', () => {
        file.close();
        resolve();
      });
      file.on('error', err => {
        fs.unlink(destPath, () => { });
        reject(err);
      });
    });
  } catch (error) {
    throw new Error(`Download failed for ${url}: ${error.message}`);
  }
}

// ── URL du manifest distant ───────────────────────────────────────────────────
// Pour mettre à jour les mods sans rebuild : modifie le fichier à cette URL
const MANIFEST_URL = 'https://gist.githubusercontent.com/phuject-dev/57f2f5bc7f90897dc3d23e920dffb5ba/raw/gistfile1.txt';

const MANIFEST_CACHE_PATH = path.join(
  app.getPath('appData'), 'prism-mc-launcher', 'manifest.json'
);

// Manifest embarqué — utilisé si offline ET pas de cache
const FALLBACK_MANIFEST = {
  id: 'prism',
  name: 'PRISM',
  description: 'Serveur Minecraft communautaire',
  serverIp: 'pipoudou3.aternos.me',
  mcVersion: '26.1.2',
  modLoader: 'fabric',
  totalSize: 0,
  mods: [
    {
      name: 'Fabric API',
      filename: 'fabric-api-0.149.1+26.1.2.jar',
      url: 'https://cdn.modrinth.com/data/P7dR8mSH/versions/BLz7ETCw/fabric-api-0.149.1%2B26.1.2.jar',
      sha256: '0600d64398609e11d3566dd1335f03ed1b6905b484c8f6dd5a4b2e7319fd18e0',
      size: 2493299
    },
    {
      name: "Xaero's Minimap",
      filename: 'xaerominimap-fabric-26.1.2-25.3.14.jar',
      url: 'https://cdn.modrinth.com/data/1bokaNcj/versions/65OfA4xM/xaerominimap-fabric-26.1.2-25.3.14.jar',
      sha256: '2090cf7e800e693522d42f1bc22c61898dd925bd6750e85bcc851096a1eefe01',
      size: 2165398
    }
  ]
};

// ── Ping serveur Minecraft (SLP natif, aucune dépendance) ────────────────────
function pingMinecraftServer(host, port = 25565, timeoutMs = 5000) {
  const net = require('net');

  const varInt = (val) => {
    const out = [];
    do {
      let b = val & 0x7F;
      val >>>= 7;
      if (val) b |= 0x80;
      out.push(b);
    } while (val);
    return Buffer.from(out);
  };

  const readVarInt = (buf, offset) => {
    let val = 0, shift = 0, read = 0;
    while (true) {
      const b = buf[offset + read++];
      if (b === undefined) return null;
      val |= (b & 0x7F) << shift;
      if (!(b & 0x80)) return { val, read };
      shift += 7;
      if (shift >= 32) return null;
    }
  };

  return new Promise((resolve) => {
    let settled = false;
    const done = (r) => { if (!settled) { settled = true; socket.destroy(); resolve(r); } };
    const timer = setTimeout(() => done({ online: false }), timeoutMs);

    const socket = net.createConnection({ host, port });

    socket.on('connect', () => {
      const hostBuf = Buffer.from(host, 'utf8');
      const handshakeData = Buffer.concat([
        varInt(0x00),
        varInt(764),
        varInt(hostBuf.length), hostBuf,
        Buffer.from([(port >> 8) & 0xFF, port & 0xFF]),
        varInt(1),
      ]);
      socket.write(Buffer.concat([varInt(handshakeData.length), handshakeData]));
      socket.write(Buffer.from([0x01, 0x00]));
    });

    let buf = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      try {
        const pktLen = readVarInt(buf, 0);
        if (!pktLen || buf.length < pktLen.read + pktLen.val) return;
        const pktId = readVarInt(buf, pktLen.read);
        if (!pktId || pktId.val !== 0x00) return;
        const off = pktLen.read + pktId.read;
        const strLen = readVarInt(buf, off);
        if (!strLen) return;
        const json = buf.slice(off + strLen.read, off + strLen.read + strLen.val).toString('utf8');
        const data = JSON.parse(json);
        clearTimeout(timer);
        done({
          online: true,
          players: data.players?.online ?? 0,
          maxPlayers: data.players?.max ?? 0,
          motd: data.description?.text ?? (typeof data.description === 'string' ? data.description : ''),
          version: data.version?.name ?? '',
        });
      } catch { }
    });

    socket.on('error', () => { clearTimeout(timer); done({ online: false }); });
  });
}

// Extrait le vrai host:port depuis le MOTD du proxy Aternos
function parseAternosRedirect(motd) {
  const text = typeof motd === 'string' ? motd : (motd?.text ?? '');
  const match = text.match(/([a-zA-Z0-9._-]+):(\d+)/);
  if (match) return { host: match[1], port: parseInt(match[2]) };
  return null;
}

let cachedRealPort = 25565;

ipcMain.handle('ping-server', async () => {
  // Ping le proxy Aternos — détermine si le serveur est allumé
  const proxy = await pingMinecraftServer('pipoudou3.aternos.me', 25565, 5000);
  if (!proxy.online) return { online: false };

  // Extraire le vrai port depuis le MOTD pour le lancement
  const redirect = parseAternosRedirect(proxy.motd);
  if (redirect) cachedRealPort = redirect.port;

  // Aternos ne donne pas les vrais joueurs via SLP — on retourne juste online
  return { online: true, players: null, maxPlayers: null };
});

async function fetchManifest() {
  if (!MANIFEST_URL || MANIFEST_URL === 'REMPLACE_PAR_TON_URL') {
    return FALLBACK_MANIFEST;
  }

  const dir = path.dirname(MANIFEST_CACHE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  try {
    const { data } = await axios.get(MANIFEST_URL, {
      timeout: 8000,
      headers: {
        'Cache-Control': 'no-cache, no-store',
        'Pragma': 'no-cache',
        'Accept': 'application/json, text/plain'
      }
    });

    // Valider que c'est bien un manifest (pas une page HTML d'erreur)
    const manifest = typeof data === 'string' ? JSON.parse(data) : data;
    if (!manifest || !Array.isArray(manifest.mods)) {
      throw new Error('Réponse invalide — pas un manifest JSON valide');
    }

    // Détecter une mise à jour
    if (fs.existsSync(MANIFEST_CACHE_PATH)) {
      const cached = JSON.parse(fs.readFileSync(MANIFEST_CACHE_PATH, 'utf8'));
      if (cached.version && manifest.version && cached.version !== manifest.version) {
        console.log(`[MANIFEST] Mise à jour : v${cached.version} → v${manifest.version}`);
      }
    }

    fs.writeFileSync(MANIFEST_CACHE_PATH, JSON.stringify(manifest, null, 2), 'utf8');
    console.log(`[MANIFEST] OK — ${manifest.mods.length} mods${manifest.version ? ` (v${manifest.version})` : ''}`);
    return manifest;
  } catch (err) {
    console.log('[MANIFEST] Fetch échoué :', err.message);
    if (fs.existsSync(MANIFEST_CACHE_PATH)) {
      try {
        const cached = JSON.parse(fs.readFileSync(MANIFEST_CACHE_PATH, 'utf8'));
        if (Array.isArray(cached.mods)) {
          console.log(`[MANIFEST] Cache utilisé — ${cached.mods.length} mods`);
          return cached;
        }
      } catch {}
    }
    console.log(`[MANIFEST] Fallback — ${FALLBACK_MANIFEST.mods.length} mods`);
    return FALLBACK_MANIFEST;
  }
}

// IPC: Get server manifest (distant avec cache offline)
ipcMain.handle('get-manifest', async () => {
  const manifest = await fetchManifest();
  return { success: true, data: manifest };
});

// IPC: Install mods
ipcMain.handle('install-mods', async (event, serverId, manifest) => {
  try {
    const modsDir = path.join(MINECRAFT_DIR, 'mods');
    const installedMods = [];
    const failedMods = [];

    for (let i = 0; i < manifest.mods.length; i++) {
      const mod = manifest.mods[i];
      const filePath = path.join(modsDir, mod.filename);

      try {
        // Check if file exists and hash matches
        if (fs.existsSync(filePath)) {
          const fileHash = await calculateHash(filePath);
          if (fileHash === mod.sha256) {
            installedMods.push({
              name: mod.name,
              status: 'already_installed'
            });
            mainWindow.webContents.send('mod-progress', {
              mod: mod.name,
              progress: ((i + 1) / manifest.mods.length) * 100,
              total: manifest.mods.length,
              current: i + 1
            });
            continue;
          }
        }

        // Download mod
        mainWindow.webContents.send('mod-downloading', {
          mod: mod.name,
          current: i + 1,
          total: manifest.mods.length
        });

        const modUrl = mod.url;

        await downloadFile(modUrl, filePath, (progress) => {
          mainWindow.webContents.send('mod-download-progress', {
            mod: mod.name,
            ...progress
          });
        });

        // Verify hash
        const downloadedHash = await calculateHash(filePath);
        if (downloadedHash !== mod.sha256) {
          throw new Error('Hash mismatch');
        }

        installedMods.push({
          name: mod.name,
          status: 'downloaded'
        });

        mainWindow.webContents.send('mod-progress', {
          mod: mod.name,
          progress: ((i + 1) / manifest.mods.length) * 100,
          total: manifest.mods.length,
          current: i + 1
        });

      } catch (error) {
        failedMods.push({
          name: mod.name,
          error: error.message
        });
      }
    }

    return {
      success: failedMods.length === 0,
      installed: installedMods,
      failed: failedMods,
      modsDir: MINECRAFT_DIR
    };

  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
});

// IPC: Launch Minecraft — auth Microsoft + lancement direct
ipcMain.handle('launch-minecraft', async () => {
  const SERVER_IP = 'pipoudou3.aternos.me';
  const SERVER_PORT = String(cachedRealPort);

  try {
    // 1. Auth Microsoft (fenêtre de login si besoin, sinon token caché)
    mainWindow.webContents.send('launch-status', 'Authentification Microsoft...');
    const { mcToken, profile } = await authenticate();

    // 2. Lancement direct du jeu avec connexion au serveur
    const sendStatus = (msg) => mainWindow.webContents.send('launch-status', msg);
    sendStatus(`Lancement pour ${profile.username}...`);
    await launch({ mcToken, profile, serverIp: SERVER_IP, serverPort: SERVER_PORT, sendStatus });

    return { success: true, serverIp: SERVER_IP, username: profile.username };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// IPC: Open external URL
ipcMain.handle('open-external', (event, url) => {
  shell.openExternal(url);
  return { success: true };
});

// IPC: Check installed mods
ipcMain.handle('check-installed', async (event, manifest) => {
  try {
    // Aucun mod requis → prêt à jouer directement
    if (!manifest.mods || manifest.mods.length === 0) {
      return { success: true, installed: 0, missing: 0, total: 0, installPercent: 100 };
    }

    const modsDir = path.join(MINECRAFT_DIR, 'mods');
    const installed = [];
    const missing = [];

    for (const mod of manifest.mods) {
      const filePath = path.join(modsDir, mod.filename);

      if (fs.existsSync(filePath)) {
        const fileHash = await calculateHash(filePath);
        if (fileHash === mod.sha256) {
          installed.push(mod.name);
        } else {
          missing.push(mod.name);
        }
      } else {
        missing.push(mod.name);
      }
    }

    return {
      success: true,
      installed: installed.length,
      missing: missing.length,
      total: manifest.mods.length,
      installPercent: Math.floor((installed.length / manifest.mods.length) * 100)
    };

  } catch (error) {
    return { success: false, error: error.message };
  }
});

// IPC: Get mods directory
ipcMain.handle('get-mods-dir', () => {
  return {
    success: true,
    path: path.join(MINECRAFT_DIR, 'mods'),
    minecraftDir: MINECRAFT_DIR
  };
});

ipcMain.handle('open-mods-folder', () => {
  const modsDir = path.join(MINECRAFT_DIR, 'mods');
  if (!fs.existsSync(modsDir)) fs.mkdirSync(modsDir, { recursive: true });
  shell.openPath(modsDir);
});

// ── Gestionnaire de mods ──────────────────────────────────────────────────────

let modManagerWindow = null;

function openModManager() {
  if (modManagerWindow) { modManagerWindow.focus(); return; }

  modManagerWindow = new BrowserWindow({
    width: 700, height: 600,
    minWidth: 600, minHeight: 500,
    frame: false,
    backgroundColor: '#0F0F1A',
    parent: mainWindow,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    }
  });

  modManagerWindow.loadFile('src/mod-manager.html');
  modManagerWindow.on('closed', () => { modManagerWindow = null; });
}

ipcMain.handle('open-mod-manager', () => openModManager());

ipcMain.on('mod-manager-close', () => {
  if (modManagerWindow) modManagerWindow.close();
});

ipcMain.handle('mod-manager-search', async (event, query) => {
  // Certains mods utilisent "26.1" d'autres "26.1.2" sur Modrinth
  const MC_VERSIONS = ['26.1.2', '26.1'];
  const LOADER      = 'fabric';

  async function getVersions(projectId) {
    for (const mcv of MC_VERSIONS) {
      const url = `https://api.modrinth.com/v2/project/${projectId}/version?game_versions=%5B%22${mcv}%22%5D&loaders=%5B%22${LOADER}%22%5D`;
      const { data } = await axios.get(url);
      if (data?.length) return data;
    }
    return [];
  }

  try {
    const searchUrl = `https://api.modrinth.com/v2/search?query=${encodeURIComponent(query)}&facets=%5B%5B%22project_type%3Amod%22%5D%5D&limit=8`;
    const { data: search } = await axios.get(searchUrl);

    if (!search.hits?.length) return { results: [] };

    const results = [];
    for (const hit of search.hits) {
      if (results.length >= 5) break;
      const versions = await getVersions(hit.project_id);
      if (!versions.length) continue;
      const v    = versions[0];
      const file = v.files.find(f => f.primary) || v.files[0];
      results.push({
        name:        hit.title,
        description: (hit.description || '').slice(0, 100) + '...',
        version:     v.version_number,
        filename:    file.filename,
        url:         file.url,
        size:        file.size,
      });
    }
    return { results };
  } catch (err) {
    return { error: err.message, results: [] };
  }
});

ipcMain.handle('mod-manager-hash', async (event, mod) => {
  const os   = require('os');
  const tmp  = path.join(os.tmpdir(), mod.filename);
  try {
    await downloadFile(mod.url, tmp, () => {});
    const hash = await calculateHash(tmp);
    fs.unlinkSync(tmp);
    return {
      block: {
        name:     mod.name,
        filename: mod.filename,
        url:      mod.url,
        sha256:   hash,
        size:     mod.size,
      }
    };
  } catch (err) {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    return { error: err.message };
  }
});

// App events
app.on('ready', () => {
  ensureDirectories();
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});
