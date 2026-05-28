const { BrowserWindow } = require('electron');
const path  = require('path');
const fs    = require('fs');
const axios = require('axios');

const CLIENT_ID   = '00000000402b5328';
const REDIRECT    = 'https://login.live.com/oauth20_desktop.srf';
const CACHE_PATH  = path.join(process.env.APPDATA || '', 'prism-mc-launcher', 'auth.json');

// ── Cache ────────────────────────────────────────────────────────────────────

function loadCache() {
  try {
    if (fs.existsSync(CACHE_PATH)) return JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'));
  } catch {}
  return null;
}

function saveCache(data) {
  const dir = path.dirname(CACHE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(CACHE_PATH, JSON.stringify(data, null, 2), 'utf8');
}

// ── Fenêtre de login Microsoft ───────────────────────────────────────────────

function openLoginWindow() {
  return new Promise((resolve, reject) => {
    const loginUrl =
      `https://login.live.com/oauth20_authorize.srf` +
      `?client_id=${CLIENT_ID}` +
      `&response_type=code` +
      `&redirect_uri=${encodeURIComponent(REDIRECT)}` +
      `&scope=XboxLive.signin%20offline_access` +
      `&prompt=select_account`;

    const win = new BrowserWindow({
      width: 480,
      height: 640,
      title: 'Connexion Microsoft — PRISM',
      webPreferences: { nodeIntegration: false, contextIsolation: true },
      resizable: false,
      minimizable: false,
      autoHideMenuBar: true
    });

    win.loadURL(loginUrl);

    let settled = false;

    const done = (code, error) => {
      if (settled) return;
      settled = true;
      if (!win.isDestroyed()) win.destroy();
      if (code) resolve(code);
      else reject(new Error(error || 'Connexion annulée'));
    };

    // Interception réseau — la plus fiable, capture même les redirections JS
    win.webContents.session.webRequest.onBeforeRequest(
      { urls: [`${REDIRECT}*`] },
      (details, callback) => {
        try {
          const params = new URL(details.url).searchParams;
          const code  = params.get('code');
          const error = params.get('error_description') || params.get('error');
          done(code, error);
        } catch {}
        callback({ cancel: true }); // inutile de charger l'URL
      }
    );

    win.on('closed', () => done(null, 'Fenêtre fermée avant la connexion'));
  });
}

// ── Échange de tokens Microsoft ──────────────────────────────────────────────

async function exchangeCode(code) {
  const body = new URLSearchParams({
    client_id:    CLIENT_ID,
    code,
    grant_type:   'authorization_code',
    redirect_uri: REDIRECT,
  });
  const res = await axios.post('https://login.live.com/oauth20_token.srf', body.toString(), {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
  });
  return res.data; // { access_token, refresh_token, expires_in }
}

async function refreshTokens(refreshToken) {
  const body = new URLSearchParams({
    client_id:     CLIENT_ID,
    refresh_token: refreshToken,
    grant_type:    'refresh_token',
    redirect_uri:  REDIRECT,
  });
  const res = await axios.post('https://login.live.com/oauth20_token.srf', body.toString(), {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
  });
  return res.data;
}

// ── Chaîne Xbox → Minecraft ──────────────────────────────────────────────────

async function getXBLToken(msAccessToken) {
  const res = await axios.post('https://user.auth.xboxlive.com/user/authenticate', {
    Properties: {
      AuthMethod: 'RPS',
      SiteName:   'user.auth.xboxlive.com',
      RpsTicket:  `d=${msAccessToken}`,
    },
    RelyingParty: 'http://auth.xboxlive.com',
    TokenType:    'JWT',
  }, { headers: { 'Content-Type': 'application/json', Accept: 'application/json' } });

  return {
    token: res.data.Token,
    uhs:   res.data.DisplayClaims.xui[0].uhs,
  };
}

async function getXSTSToken(xblToken) {
  const res = await axios.post('https://xsts.auth.xboxlive.com/xsts/authorize', {
    Properties: {
      SandboxId:  'RETAIL',
      UserTokens: [xblToken],
    },
    RelyingParty: 'rp://api.minecraftservices.com/',
    TokenType:    'JWT',
  }, { headers: { 'Content-Type': 'application/json', Accept: 'application/json' } });

  return {
    token: res.data.Token,
    uhs:   res.data.DisplayClaims.xui[0].uhs,
  };
}

async function getMCToken(uhs, xstsToken) {
  const res = await axios.post('https://api.minecraftservices.com/authentication/login_with_xbox', {
    identityToken: `XBL3.0 x=${uhs};${xstsToken}`,
  }, { headers: { 'Content-Type': 'application/json' } });

  return res.data.access_token;
}

async function getMCProfile(mcToken) {
  const res = await axios.get('https://api.minecraftservices.com/minecraft/profile', {
    headers: { Authorization: `Bearer ${mcToken}` }
  });
  return { uuid: res.data.id, username: res.data.name };
}

// Récupère un token Minecraft frais depuis un access_token Microsoft
async function mcTokenFromMS(msAccessToken) {
  const xbl  = await getXBLToken(msAccessToken);
  const xsts = await getXSTSToken(xbl.token);
  const mc   = await getMCToken(xsts.uhs, xsts.token);
  const profile = await getMCProfile(mc);
  return { mcToken: mc, profile };
}

// ── Point d'entrée public ────────────────────────────────────────────────────

async function authenticate() {
  let cache = loadCache();

  // Pas de cache → login complet
  if (!cache) {
    const code   = await openLoginWindow();
    const tokens = await exchangeCode(code);
    cache = {
      refreshToken: tokens.refresh_token,
      accessToken:  tokens.access_token,
      expiresAt:    Date.now() + tokens.expires_in * 1000,
    };
    saveCache(cache);
  }

  // Access token MS expiré → on le renouvelle avec le refresh token
  if (Date.now() > cache.expiresAt - 60_000) {
    try {
      const tokens = await refreshTokens(cache.refreshToken);
      cache = {
        refreshToken: tokens.refresh_token || cache.refreshToken,
        accessToken:  tokens.access_token,
        expiresAt:    Date.now() + tokens.expires_in * 1000,
      };
      saveCache(cache);
    } catch {
      // Refresh échoué → re-login complet
      const code   = await openLoginWindow();
      const tokens = await exchangeCode(code);
      cache = {
        refreshToken: tokens.refresh_token,
        accessToken:  tokens.access_token,
        expiresAt:    Date.now() + tokens.expires_in * 1000,
      };
      saveCache(cache);
    }
  }

  // Token Minecraft frais (rapide, pas d'interaction utilisateur)
  return await mcTokenFromMS(cache.accessToken);
}

module.exports = { authenticate };
