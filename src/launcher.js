const path    = require('path');
const fs      = require('fs');
const axios   = require('axios');
const { spawn } = require('child_process');

const MC_DIR        = path.join(process.env.APPDATA || '', '.minecraft');
const MC_VERSION    = '26.1.2';
const FABRIC_LOADER = '0.19.2';
const FABRIC_ID     = `fabric-loader-${FABRIC_LOADER}-${MC_VERSION}`;
const CLIENT_ID     = '00000000402b5328';

// ── Java ──────────────────────────────────────────────────────────────────────

function findJava(component) {
  const store = path.join(
    process.env.LOCALAPPDATA || '',
    'Packages', 'Microsoft.4297127D64EC6_8wekyb3d8bbwe',
    'LocalCache', 'Local', 'runtime'
  );
  const candidates = [
    path.join(store, component, 'windows-x64', component, 'bin', 'javaw.exe'),
    path.join(MC_DIR, 'runtime', component, 'windows-x64', component, 'bin', 'javaw.exe'),
    'javaw.exe',
  ];
  return candidates.find(p => fs.existsSync(p)) || 'javaw.exe';
}

// ── Convertit les coordonnées Maven en chemin de fichier ─────────────────────

function mavenToPath(name) {
  // "net.fabricmc:fabric-loader:0.19.2" → "net/fabricmc/fabric-loader/0.19.2/fabric-loader-0.19.2.jar"
  const [group, artifact, version] = name.split(':');
  const groupPath = group.replace(/\./g, '/');
  return `${groupPath}/${artifact}/${version}/${artifact}-${version}.jar`;
}

// ── Installation Fabric loader ────────────────────────────────────────────────

async function ensureFabric(sendStatus) {
  const fabricDir  = path.join(MC_DIR, 'versions', FABRIC_ID);
  const fabricJson = path.join(fabricDir, `${FABRIC_ID}.json`);

  if (fs.existsSync(fabricJson)) {
    // Vérifier quand même que toutes les libs sont présentes
    const data = JSON.parse(fs.readFileSync(fabricJson, 'utf8'));
    await downloadFabricLibs(data.libraries || [], sendStatus);
    return;
  }

  sendStatus('Installation du Fabric loader...');

  const url = `https://meta.fabricmc.net/v2/versions/loader/${MC_VERSION}/${FABRIC_LOADER}/profile/json`;
  const { data } = await axios.get(url);

  fs.mkdirSync(fabricDir, { recursive: true });
  fs.writeFileSync(fabricJson, JSON.stringify(data, null, 2), 'utf8');

  await downloadFabricLibs(data.libraries || [], sendStatus);
}

async function downloadFabricLibs(libs, sendStatus) {
  let done = 0;
  for (const lib of libs) {
    let libPath, libUrl;

    if (lib.downloads?.artifact) {
      // Format standard avec URL directe
      libPath = lib.downloads.artifact.path;
      libUrl  = lib.downloads.artifact.url;
    } else if (lib.name && lib.url) {
      // Format Maven : "net.fabricmc:fabric-loader:0.19.2" + base URL
      libPath = mavenToPath(lib.name);
      libUrl  = lib.url.replace(/\/$/, '') + '/' + libPath;
    } else {
      continue;
    }

    const dest = path.join(MC_DIR, 'libraries', libPath);
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const res = await axios.get(libUrl, { responseType: 'arraybuffer' });
      fs.writeFileSync(dest, Buffer.from(res.data));
    }
    done++;
    sendStatus(`Fabric : ${done} / ${libs.length} librairies...`);
  }
}

// ── Classpath ─────────────────────────────────────────────────────────────────

function buildClasspath(vanillaJson, fabricJson) {
  const jars = new Set();

  // Librairies vanilla
  for (const lib of vanillaJson.libraries || []) {
    if (!libAllowed(lib)) continue;
    const p = lib.downloads?.artifact?.path;
    if (!p) continue;
    const full = path.join(MC_DIR, 'libraries', p);
    if (fs.existsSync(full)) jars.add(full);
  }

  // Librairies Fabric (format standard OU Maven)
  for (const lib of fabricJson.libraries || []) {
    if (!libAllowed(lib)) continue;
    const p = lib.downloads?.artifact?.path || (lib.name ? mavenToPath(lib.name) : null);
    if (!p) continue;
    const full = path.join(MC_DIR, 'libraries', p);
    if (fs.existsSync(full)) jars.add(full);
  }

  // JAR vanilla (requis)
  jars.add(path.join(MC_DIR, 'versions', MC_VERSION, `${MC_VERSION}.jar`));

  return [...jars].join(';');
}

function libAllowed(lib) {
  if (!lib.rules) return true;
  let allowed = false;
  for (const rule of lib.rules) {
    const osOk = !rule.os || !rule.os.name || rule.os.name === 'windows';
    if (rule.action === 'allow'    &&  osOk) allowed = true;
    if (rule.action === 'disallow' &&  osOk) return false;
  }
  return allowed;
}

// ── Variables & arguments ─────────────────────────────────────────────────────

function sub(str, vars) {
  return String(str).replace(/\$\{([^}]+)\}/g, (_, k) => vars[k] ?? '');
}

function resolveArgs(rawArgs, vars, features) {
  const out = [];
  for (const arg of rawArgs) {
    if (typeof arg === 'string') { out.push(sub(arg, vars)); continue; }
    if (!arg.rules || !rulesMatch(arg.rules, features)) continue;
    const vals = Array.isArray(arg.value) ? arg.value : [arg.value];
    vals.forEach(v => out.push(sub(v, vars)));
  }
  return out;
}

function rulesMatch(rules, features) {
  for (const rule of rules) {
    if (rule.os) {
      const nameOk = !rule.os.name || rule.os.name === 'windows';
      const archOk = !rule.os.arch || rule.os.arch === 'x64';
      if (rule.action === 'allow'    && !(nameOk && archOk)) return false;
      if (rule.action === 'disallow' &&   nameOk && archOk)  return false;
    }
    if (rule.features) {
      const [k, v] = Object.entries(rule.features)[0];
      if (rule.action === 'allow'    && features[k] !== v) return false;
      if (rule.action === 'disallow' && features[k] === v) return false;
    }
  }
  return true;
}

// ── Lancement ─────────────────────────────────────────────────────────────────

async function launch({ mcToken, profile, serverIp, serverPort, sendStatus }) {
  // 1. Installer Fabric si absent
  await ensureFabric(sendStatus);

  // 2. Lire les deux JSON (vanilla + fabric)
  const vanillaJson = JSON.parse(
    fs.readFileSync(path.join(MC_DIR, 'versions', MC_VERSION, `${MC_VERSION}.json`), 'utf8')
  );
  const fabricJson = JSON.parse(
    fs.readFileSync(path.join(MC_DIR, 'versions', FABRIC_ID, `${FABRIC_ID}.json`), 'utf8')
  );

  const javaComponent = vanillaJson.javaVersion?.component || 'java-runtime-gamma';
  const JAVA = findJava(javaComponent);

  const classpath  = buildClasspath(vanillaJson, fabricJson);
  const nativesDir = path.join(MC_DIR, 'versions', MC_VERSION, 'natives');
  if (!fs.existsSync(nativesDir)) fs.mkdirSync(nativesDir, { recursive: true });

  const vars = {
    natives_directory:    nativesDir,
    launcher_name:        'PrismMC',
    launcher_version:     '1.0.0',
    classpath,
    auth_player_name:     profile.username,
    version_name:         FABRIC_ID,
    game_directory:       MC_DIR,
    assets_root:          path.join(MC_DIR, 'assets'),
    assets_index_name:    vanillaJson.assets,
    auth_uuid:            profile.uuid,
    auth_access_token:    mcToken,
    clientid:             CLIENT_ID,
    auth_xuid:            '',
    user_type:            'msa',
    version_type:         'release',
    quickPlayMultiplayer: `${serverIp}:${serverPort}`,
  };

  const features  = { is_quick_play_multiplayer: true };
  const jvmArgs   = resolveArgs(vanillaJson.arguments.jvm,  vars, features);
  const gameArgs  = resolveArgs(vanillaJson.arguments.game, vars, features);

  // Fabric remplace le mainClass vanilla
  const mainClass = fabricJson.mainClass || vanillaJson.mainClass;

  const allArgs = ['-Xmx4G', '-Xms2G', ...jvmArgs, mainClass, ...gameArgs];

  sendStatus(`Lancement avec Fabric ${FABRIC_LOADER}...`);

  const proc = spawn(JAVA, allArgs, {
    cwd:   MC_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  return new Promise((resolve, reject) => {
    let stderr = '';
    proc.stderr.on('data', d => { stderr += d.toString(); });
    proc.on('exit', code => {
      if (code !== 0) reject(new Error(`Java a quitté (code ${code}):\n${stderr.slice(0, 800)}`));
    });
    proc.on('error', err => reject(new Error(`Impossible de lancer Java : ${err.message}`)));
    setTimeout(() => { proc.unref(); resolve(proc.pid); }, 5000);
  });
}

module.exports = { launch };
