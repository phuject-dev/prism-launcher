/**
 * Prism Launcher — Générateur de bloc mod
 * Usage : node add-mod.js <nom du mod>
 * Exemple : node add-mod.js sodium
 */

const https  = require('https');
const http   = require('http');
const fs     = require('fs');
const crypto = require('crypto');
const path   = require('path');
const os     = require('os');

const MC_VERSION  = '26.1.2';
const MOD_LOADER  = 'fabric';

// ── Helpers ───────────────────────────────────────────────────────────────────

function get(url) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    client.get(url, { headers: { 'User-Agent': 'PrismLauncher/1.0' } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return get(res.headers.location).then(resolve).catch(reject);
      }
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch { resolve(data); }
      });
    }).on('error', reject);
  });
}

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    client.get(url, { headers: { 'User-Agent': 'PrismLauncher/1.0' } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return download(res.headers.location, dest).then(resolve).catch(reject);
      }
      const file = fs.createWriteStream(dest);
      res.pipe(file);
      file.on('finish', () => file.close(resolve));
    }).on('error', reject);
  });
}

function sha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(filePath)
      .on('data', d => hash.update(d))
      .on('end',  () => resolve(hash.digest('hex')))
      .on('error', reject);
  });
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  const query = process.argv.slice(2).join(' ').trim();
  if (!query) {
    console.error('Usage : node add-mod.js <nom du mod>');
    console.error('Ex    : node add-mod.js sodium');
    process.exit(1);
  }

  console.log(`\n🔍 Recherche de "${query}" sur Modrinth pour MC ${MC_VERSION} (${MOD_LOADER})...\n`);

  // 1. Chercher le projet
  const searchUrl = `https://api.modrinth.com/v2/search?query=${encodeURIComponent(query)}&facets=%5B%5B%22project_type%3Amod%22%5D%5D&limit=5`;
  const search = await get(searchUrl);

  if (!search.hits || search.hits.length === 0) {
    console.error('❌ Aucun mod trouvé.');
    process.exit(1);
  }

  // Afficher les résultats si plusieurs
  const hits = search.hits;
  if (hits.length > 1) {
    console.log('Plusieurs résultats trouvés, je prends le premier :\n');
    hits.slice(0, 3).forEach((h, i) => console.log(`  ${i + 1}. ${h.title} — ${h.description.slice(0, 60)}...`));
    console.log();
  }

  const project = hits[0];
  console.log(`✅ Mod trouvé : ${project.title}`);

  // 2. Chercher la version pour MC_VERSION
  const versionsUrl = `https://api.modrinth.com/v2/project/${project.project_id}/version?game_versions=%5B%22${MC_VERSION}%22%5D&loaders=%5B%22${MOD_LOADER}%22%5D`;
  const versions = await get(versionsUrl);

  if (!Array.isArray(versions) || versions.length === 0) {
    console.error(`❌ Aucune version pour MC ${MC_VERSION} avec ${MOD_LOADER}.`);
    console.error('   Vérifie que le mod supporte cette version.');
    process.exit(1);
  }

  const version = versions[0];
  const file    = version.files.find(f => f.primary) || version.files[0];

  console.log(`📦 Version : ${version.version_number}`);
  console.log(`📁 Fichier : ${file.filename}`);
  console.log(`⬇️  Téléchargement pour calcul du hash...`);

  // 3. Télécharger pour calculer le SHA256
  const tmpPath = path.join(os.tmpdir(), file.filename);
  await download(file.url, tmpPath);
  const hash = await sha256(tmpPath);
  fs.unlinkSync(tmpPath);

  // 4. Afficher le bloc JSON
  const block = {
    name:     project.title,
    filename: file.filename,
    url:      file.url,
    sha256:   hash,
    size:     file.size
  };

  console.log('\n' + '─'.repeat(60));
  console.log('✅ Bloc à coller dans ton Gist :\n');
  console.log(JSON.stringify(block, null, 2));
  console.log('─'.repeat(60) + '\n');
}

main().catch(err => {
  console.error('Erreur :', err.message);
  process.exit(1);
});
