import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

const tokenFile = path.join(process.cwd(), 'data', 'tiktok-auth.json');
const pendingStates = new Map();
const tokenEndpoint = 'https://open.tiktokapis.com/v2/oauth/token/';

function oauthConfig() {
  return {
    clientKey: process.env.TIKTOK_CLIENT_KEY || '',
    clientSecret: process.env.TIKTOK_CLIENT_SECRET || '',
    redirectUri: process.env.TIKTOK_REDIRECT_URI || '',
    frontendUrl: process.env.TIKTOK_FRONTEND_URL || 'http://127.0.0.1:5173'
  };
}

function requireOAuthConfig() {
  const config = oauthConfig();
  if (!config.clientKey || !config.clientSecret || !config.redirectUri) {
    throw new Error('Thiếu TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET hoặc TIKTOK_REDIRECT_URI trong file .env.');
  }
  return config;
}

async function readTokenBundle() {
  try {
    return JSON.parse(await readFile(tokenFile, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Không đọc được TikTok token store:', error.message);
    return null;
  }
}

async function saveTokenBundle(data, previous = {}) {
  const now = Date.now();
  const bundle = {
    openId: data.open_id || previous.openId || '',
    scope: data.scope || previous.scope || '',
    accessToken: data.access_token,
    refreshToken: data.refresh_token || previous.refreshToken || '',
    expiresAt: now + Number(data.expires_in || 86400) * 1000,
    refreshExpiresAt: data.refresh_expires_in
      ? now + Number(data.refresh_expires_in) * 1000
      : previous.refreshExpiresAt || 0,
    updatedAt: new Date(now).toISOString()
  };
  await mkdir(path.dirname(tokenFile), { recursive: true });
  await writeFile(tokenFile, JSON.stringify(bundle, null, 2), 'utf8');
  return bundle;
}

async function requestToken(body) {
  const response = await fetch(tokenEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) {
    throw new Error(data.error_description || data.message || data.error || `TikTok OAuth lỗi ${response.status}.`);
  }
  return data;
}

export function createTikTokAuthorizationUrl() {
  const { clientKey, redirectUri } = requireOAuthConfig();
  const state = randomBytes(24).toString('hex');
  const codeVerifier = randomBytes(32).toString('hex');
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('hex');
  pendingStates.set(state, {
    expiresAt: Date.now() + 10 * 60 * 1000,
    codeVerifier
  });

  for (const [key, pending] of pendingStates) {
    if (pending.expiresAt < Date.now()) pendingStates.delete(key);
  }

  const params = new URLSearchParams({
    client_key: clientKey,
    response_type: 'code',
    scope: process.env.TIKTOK_SCOPES || 'user.info.basic,video.publish',
    redirect_uri: redirectUri,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256'
  });
  return `https://www.tiktok.com/v2/auth/authorize/?${params}`;
}

export async function completeTikTokAuthorization({ code, state }) {
  const pending = pendingStates.get(state);
  pendingStates.delete(state);
  if (!state || !pending || pending.expiresAt < Date.now()) {
    throw new Error('TikTok OAuth state không hợp lệ hoặc đã hết hạn. Hãy kết nối lại.');
  }

  const { clientKey, clientSecret, redirectUri } = requireOAuthConfig();
  const data = await requestToken(new URLSearchParams({
    client_key: clientKey,
    client_secret: clientSecret,
    code,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
    code_verifier: pending.codeVerifier
  }));
  return saveTokenBundle(data);
}

export async function getTikTokAccessToken(minimumValidityMs = 5 * 60 * 1000) {
  const configuredToken = process.env.TIKTOK_ACCESS_TOKEN;
  const stored = await readTokenBundle();
  if (!stored) {
    if (configuredToken) return configuredToken;
    throw new Error('TikTok chưa được kết nối. Hãy hoàn tất OAuth hoặc cấu hình TIKTOK_ACCESS_TOKEN.');
  }

  if (stored.accessToken && stored.expiresAt > Date.now() + minimumValidityMs) {
    return stored.accessToken;
  }
  if (!stored.refreshToken) {
    if (configuredToken) return configuredToken;
    throw new Error('TikTok access token đã hết hạn và không có refresh token.');
  }

  const { clientKey, clientSecret } = requireOAuthConfig();
  const data = await requestToken(new URLSearchParams({
    client_key: clientKey,
    client_secret: clientSecret,
    grant_type: 'refresh_token',
    refresh_token: stored.refreshToken
  }));
  return (await saveTokenBundle(data, stored)).accessToken;
}

export async function getTikTokConnectionStatus() {
  const config = oauthConfig();
  const stored = await readTokenBundle();
  const manualToken = Boolean(process.env.TIKTOK_ACCESS_TOKEN);
  const now = Date.now();
  const accessTokenValid = Boolean(stored?.accessToken && stored.expiresAt > now);
  const refreshTokenValid = Boolean(
    stored?.refreshToken && (!stored.refreshExpiresAt || stored.refreshExpiresAt > now)
  );
  return {
    configured: Boolean(config.clientKey && config.clientSecret && config.redirectUri),
    connected: Boolean(manualToken || accessTokenValid || refreshTokenValid),
    openId: stored?.openId || '',
    scope: stored?.scope || '',
    expiresAt: stored?.expiresAt || null,
    refreshAvailable: refreshTokenValid,
    refreshExpiresAt: stored?.refreshExpiresAt || null,
    redirectUri: config.redirectUri
  };
}

export async function disconnectTikTok() {
  try {
    await unlink(tokenFile);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

export function tiktokFrontendRedirect(status, message = '') {
  const { frontendUrl } = oauthConfig();
  const url = new URL(frontendUrl);
  url.searchParams.set('tiktok', status);
  if (message) url.searchParams.set('message', message.slice(0, 180));
  return url.toString();
}
