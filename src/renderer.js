let currentManifest = null;
const SERVER_ID = 'prism';

function windowControl(action) {
  window.electron.windowControl(action);
}

// Ctrl+Shift+M → ouvre le gestionnaire de mods (admin)
document.addEventListener('keydown', e => {
  if (e.ctrlKey && e.shiftKey && e.key === 'M') {
    window.electron.invoke('open-mod-manager');
  }
});

// ── Init ────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  loadServer();
  pingServer();
  setInterval(pingServer, 30_000);
});

function setupEventListeners() {
  window.electron.on('mod-progress',          updateModProgress);
  window.electron.on('mod-downloading',       updateModDownloading);
  window.electron.on('mod-download-progress', updateFileProgress);
  window.electron.on('minecraft-error',  data => showError(data.error));
  window.electron.on('launch-status',    msg  => setStatus(msg, 'warning'));
}

// ── Load single server ───────────────────────────────────────────────────────
async function loadServer() {
  setStatus('Connexion au serveur...', 'warning');

  const result = await window.electron.invoke('get-manifest', SERVER_ID);

  if (!result.success) {
    setStatus(`Impossible de contacter le serveur : ${result.error}`, 'error');
    return;
  }

  currentManifest = result.data;
  renderServerInfo(currentManifest);
  await checkInstallStatus(); // toujours vérifier, même pour 0 mods
}

function renderServerInfo(manifest) {
  const mods = manifest.mods || [];
  document.getElementById('serverDescription').textContent = manifest.description || 'Serveur Minecraft communautaire';
  document.getElementById('versionCount').textContent = manifest.mcVersion || '—';

  const hasMods = mods.length > 0;
  document.getElementById('modsCount').textContent = mods.length;
  const vEl = document.getElementById('manifestVersion');
  if (vEl) vEl.textContent = manifest.version ? `v${manifest.version}` : '';

  if (hasMods) {
    const modsList = document.getElementById('modsList');
    modsList.innerHTML = mods.map(mod => `
      <div class="mod-item pending" data-mod="${mod.name}">
        <span class="mod-dot"></span>
        <span class="mod-name">${mod.name}</span>
      </div>
    `).join('');
    document.getElementById('modsPanel').style.display = 'flex';
    document.getElementById('modsPanel').style.flexDirection = 'column';
  }
}

// ── Vérification des mods ────────────────────────────────────────────────────
async function checkInstallStatus() {
  const installBtn = document.getElementById('installBtn');
  const launchBtn  = document.getElementById('launchBtn');
  const installSec = document.getElementById('installationSection');
  const readySt    = document.getElementById('readyState');

  // Sécurité : si le manifest n'est pas chargé, on attend
  if (!currentManifest) {
    console.log('[CHECK] currentManifest null, skip');
    return;
  }

  const total = currentManifest.mods ? currentManifest.mods.length : 0;

  // Cas simple : 0 mods requis → pas besoin de vérifier des fichiers
  if (total === 0) {
    console.log('[CHECK] 0 mods requis → prêt à jouer');
    launchBtn.disabled = false;
    installBtn.style.display = 'none';
    installSec.style.display = 'none';
    document.getElementById('installedCount').textContent = '0 / 0';
    setStatus('0 mod installé — prêt à jouer', 'success');
    readySt.innerHTML = `
      <div class="ready-icon" style="color:#4ADE80;opacity:0.8">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none">
          <path d="M20 6L9 17l-5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>
      <p class="ready-text">Aucun mod requis</p>
      <p class="ready-sub">Clique sur "Jouer" pour rejoindre le serveur</p>
    `;
    return;
  }

  // Il y a des mods : vérifier les fichiers sur disque
  setStatus('Vérification des mods...', '');

  let result;
  try {
    result = await window.electron.invoke('check-installed', currentManifest);
    console.log('[CHECK] résultat :', JSON.stringify(result));
  } catch (err) {
    console.log('[CHECK] erreur IPC :', err.message);
    setStatus('Erreur de vérification — ' + err.message, 'error');
    return;
  }

  if (!result || !result.success) {
    console.log('[CHECK] succès false :', result?.error);
    setStatus('Erreur : ' + (result?.error || 'inconnue'), 'error');
    return;
  }

  const installed = result.installed;
  const missing   = result.missing;

  document.getElementById('installedCount').textContent = `${installed} / ${total}`;

  if (missing === 0) {
    // ✅ Tous les mods sont présents
    launchBtn.disabled = false;
    installBtn.style.display = '';
    installBtn.innerHTML = svgCheck() + ' Réinstaller';
    installSec.style.display = 'none';
    setStatus(`${installed} mod${installed > 1 ? 's' : ''} installé${installed > 1 ? 's' : ''} — prêt à jouer`, 'success');
    readySt.innerHTML = `
      <div class="ready-icon" style="color:#4ADE80;opacity:0.8">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none">
          <path d="M20 6L9 17l-5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>
      <p class="ready-text">${installed} mod${installed > 1 ? 's' : ''} installé${installed > 1 ? 's' : ''}</p>
      <p class="ready-sub">Clique sur "Jouer" pour rejoindre le serveur</p>
    `;
  } else if (installed > 0) {
    // ⚠️ Partiel
    launchBtn.disabled = true;
    installBtn.style.display = '';
    installBtn.innerHTML = svgDownload() + ` Finaliser (${missing} manquant${missing > 1 ? 's' : ''})`;
    installSec.style.display = 'block';
    document.getElementById('globalPercent').textContent = result.installPercent + '%';
    document.getElementById('globalBar').style.width     = result.installPercent + '%';
    document.getElementById('globalInfo').textContent    = `${installed} / ${total} mods`;
    setStatus(`${installed} / ${total} mods — ${missing} manquant${missing > 1 ? 's' : ''}`, 'warning');
  } else {
    // ❌ Rien d'installé
    launchBtn.disabled = true;
    installBtn.style.display = '';
    installBtn.innerHTML = svgDownload() + ` Installer ${total} mod${total > 1 ? 's' : ''}`;
    installSec.style.display = 'none';
    setStatus(`${total} mod${total > 1 ? 's' : ''} à installer`, '');
  }
}

// ── Install ──────────────────────────────────────────────────────────────────
async function startInstallation() {
  if (!currentManifest) return;

  const installBtn = document.getElementById('installBtn');
  const launchBtn  = document.getElementById('launchBtn');

  installBtn.disabled = true;
  launchBtn.disabled  = true;

  document.getElementById('installationSection').style.display = 'block';
  document.getElementById('readyState').style.display = 'none';

  setStatus('Installation en cours...', 'warning');
  document.getElementById('globalBar').style.width = '0%';
  document.getElementById('globalPercent').textContent = '0%';
  document.getElementById('fileBar').style.width = '0%';
  document.getElementById('filePercent').textContent = '0%';

  const result = await window.electron.invoke('install-mods', SERVER_ID, currentManifest);

  if (result.success) {
    setStatus(`Installation complète — ${result.installed.length} mods installés`, 'success');
    launchBtn.disabled = false;
    showSuccessModal(`${result.installed.length} mods installés avec succès.`);
  } else {
    setStatus(`Erreur : ${result.error}`, 'error');
    showError(result.error);
  }

  installBtn.disabled = false;
  await checkInstallStatus();
}

// ── Progress callbacks ───────────────────────────────────────────────────────
function updateModProgress(data) {
  const pct = Math.round(data.progress);
  document.getElementById('globalPercent').textContent = pct + '%';
  document.getElementById('globalBar').style.width = pct + '%';
  document.getElementById('globalInfo').textContent = `${data.current} / ${data.total} mods`;

  const item = document.querySelector(`.mod-item[data-mod="${data.mod}"]`);
  if (item) { item.className = 'mod-item done'; }
}

function updateModDownloading(data) {
  const item = document.querySelector(`.mod-item[data-mod="${data.mod}"]`);
  if (item) { item.className = 'mod-item downloading'; }
  document.getElementById('fileInfo').textContent = `Téléchargement : ${data.mod}`;
}

function updateFileProgress(data) {
  const pct = Math.round(data.progress);
  document.getElementById('filePercent').textContent = pct + '%';
  document.getElementById('fileBar').style.width = pct + '%';
  const mb      = (data.downloaded / 1024 / 1024).toFixed(1);
  const totalMb = (data.total / 1024 / 1024).toFixed(1);
  document.getElementById('fileInfo').textContent = `${mb} MB / ${totalMb} MB`;
}

// ── Launch ───────────────────────────────────────────────────────────────────
async function launchMinecraft() {
  const launchBtn = document.getElementById('launchBtn');
  launchBtn.disabled = true;
  launchBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="3" fill="currentColor"/></svg> Lancement...';

  setStatus('Lancement de Minecraft...', 'warning');

  const result = await window.electron.invoke('launch-minecraft');

  if (result.success) {
    setStatus(`Connecté en tant que ${result.username} — bon jeu sur ${result.serverIp} !`, 'success');
    setTimeout(() => { launchBtn.disabled = false; launchBtn.innerHTML = svgPlay() + ' Jouer'; }, 10000);
  } else {
    setStatus(`Erreur au lancement : ${result.error}`, 'error');
    showError(result.error);
    launchBtn.disabled = false;
    launchBtn.innerHTML = svgPlay() + ' Jouer';
  }
}

// ── Ping serveur ─────────────────────────────────────────────────────────────
async function pingServer() {
  const dot   = document.getElementById('pingDot');
  const count = document.getElementById('playersCount');
  const badge = document.getElementById('statusBadge');
  const text  = document.getElementById('statusText');

  try {
    const r = await window.electron.invoke('ping-server');
    if (r?.online) {
      count.textContent = r.players !== null ? `${r.players} / ${r.maxPlayers}` : 'En ligne';
      dot.className = 'stat-ping-dot online';
      if (text) text.textContent = 'En ligne';
    } else {
      throw new Error('offline');
    }
  } catch {
    count.textContent = 'Hors ligne';
    dot.className = 'stat-ping-dot offline';
    if (text) text.textContent = 'Hors ligne';
  }
}

// ── Open external ────────────────────────────────────────────────────────────
async function openExternal(url) {
  await window.electron.invoke('open-external', url);
}

// ── Copy IP ──────────────────────────────────────────────────────────────────
function copyIP() {
  const ip = document.getElementById('ipText').textContent;
  navigator.clipboard.writeText(ip).then(() => {
    const btn = document.getElementById('ipCopyBtn');
    btn.querySelector('.ip-copy-icon').style.display = 'none';
    btn.querySelector('.ip-check-icon').style.display = 'inline';
    setTimeout(() => {
      btn.querySelector('.ip-copy-icon').style.display = 'inline';
      btn.querySelector('.ip-check-icon').style.display = 'none';
    }, 2000);
  });
}

// ── Open folder ──────────────────────────────────────────────────────────────
async function openModsFolder() {
  await window.electron.invoke('open-mods-folder');
}

// ── Helpers ──────────────────────────────────────────────────────────────────
function setStatus(msg, type) {
  const box = document.getElementById('statusBox');
  box.textContent = msg;
  box.className = 'status-box' + (type ? ' ' + type : '');
}

function svgDownload() {
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function svgPlay() {
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><polygon points="5,3 19,12 5,21" fill="currentColor"/></svg>`;
}

function svgCheck() {
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M20 6L9 17l-5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

// ── Modals ───────────────────────────────────────────────────────────────────
function showError(message) {
  document.getElementById('errorMessage').textContent = message;
  document.getElementById('errorModal').classList.add('show');
}

function closeErrorModal() {
  document.getElementById('errorModal').classList.remove('show');
}

function showSuccessModal(message) {
  document.getElementById('successMessage').textContent = message;
  document.getElementById('successModal').classList.add('show');
  setTimeout(closeSuccessModal, 4000);
}

function closeSuccessModal() {
  document.getElementById('successModal').classList.remove('show');
}

document.addEventListener('click', e => {
  if (e.target === document.getElementById('errorModal'))  closeErrorModal();
  if (e.target === document.getElementById('successModal')) closeSuccessModal();
});
