import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const tokenFile = path.join(process.cwd(), 'data', 'youtube-auth.json');
const pendingStates = new Map();
const tokenEndpoint = 'https://oauth2.googleapis.com/token';
let legacyAccountCache = { expiresAt: 0, account: null };

function oauthConfig() {
  return {
    clientId: process.env.YOUTUBE_CLIENT_ID || '',
    clientSecret: process.env.YOUTUBE_CLIENT_SECRET || '',
    redirectUri: process.env.YOUTUBE_REDIRECT_URI || 'http://127.0.0.1:4100/api/youtube/oauth/callback',
    frontendUrl: process.env.YOUTUBE_FRONTEND_URL || 'http://127.0.0.1:5173'
  };
}

function requireOAuthConfig() {
  const config = oauthConfig();
  if (!config.clientId || !config.clientSecret || !config.redirectUri) {
    throw new Error('Thiếu YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET hoặc YOUTUBE_REDIRECT_URI trong file .env.');
  }
  return config;
}

async function readAccounts() {
  try {
    const data = JSON.parse(await readFile(tokenFile, 'utf8'));
    return Array.isArray(data?.accounts) ? data.accounts : [];
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Không đọc được YouTube token store:', error.message);
    return [];
  }
}

async function saveAccounts(accounts) {
  await mkdir(path.dirname(tokenFile), { recursive: true });
  await writeFile(tokenFile, JSON.stringify({ accounts }, null, 2), 'utf8');
}

async function requestToken(body) {
  const response = await fetch(tokenEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) {
    throw new Error(data.error_description || data.error?.message || data.error || `YouTube OAuth lỗi ${response.status}.`);
  }
  return data;
}

async function refreshToken(refreshToken) {
  const { clientId, clientSecret } = requireOAuthConfig();
  return requestToken(new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token'
  }));
}

async function channelProfile(accessToken) {
  const response = await fetch('https://www.googleapis.com/youtube/v3/channels?part=id,snippet&mine=true', {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `YouTube API lỗi ${response.status}.`);
  const channel = data.items?.[0];
  if (!channel?.id) {
    throw new Error('Tài khoản Google này chưa có kênh YouTube hoặc chưa chọn đúng hồ sơ kênh.');
  }
  return {
    channelId: channel.id,
    title: channel.snippet?.title || channel.id,
    thumbnailUrl: channel.snippet?.thumbnails?.default?.url || ''
  };
}

async function legacyAccessToken() {
  const refresh = process.env.YOUTUBE_REFRESH_TOKEN;
  if (refresh && process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET) {
    try {
      return (await refreshToken(refresh)).access_token;
    } catch (error) {
      if (!process.env.YOUTUBE_ACCESS_TOKEN) throw error;
    }
  }
  return process.env.YOUTUBE_ACCESS_TOKEN || '';
}

async function legacyAccount() {
  if (legacyAccountCache.expiresAt > Date.now()) return legacyAccountCache.account;
  const accessToken = await legacyAccessToken();
  if (!accessToken) return null;
  try {
    const profile = await channelProfile(accessToken);
    legacyAccountCache = {
      expiresAt: Date.now() + 5 * 60 * 1000,
      account: { ...profile, source: 'env', removable: false }
    };
    return legacyAccountCache.account;
  } catch (error) {
    console.error('Không xác định được kênh YouTube từ token .env:', error.message);
    legacyAccountCache = { expiresAt: Date.now() + 60 * 1000, account: null };
    return null;
  }
}

export function createYouTubeAuthorizationUrl() {
  const { clientId, redirectUri } = requireOAuthConfig();
  const state = randomBytes(24).toString('hex');
  pendingStates.set(state, { expiresAt: Date.now() + 10 * 60 * 1000 });
  for (const [key, pending] of pendingStates) {
    if (pending.expiresAt < Date.now()) pendingStates.delete(key);
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: [
      'https://www.googleapis.com/auth/youtube.upload',
      'https://www.googleapis.com/auth/youtube.readonly'
    ].join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export async function completeYouTubeAuthorization({ code, state }) {
  const pending = pendingStates.get(state);
  pendingStates.delete(state);
  if (!state || !pending || pending.expiresAt < Date.now()) {
    throw new Error('YouTube OAuth state không hợp lệ hoặc đã hết hạn. Hãy kết nối lại.');
  }

  const { clientId, clientSecret, redirectUri } = requireOAuthConfig();
  const token = await requestToken(new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    code,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri
  }));
  const profile = await channelProfile(token.access_token);
  const accounts = await readAccounts();
  const previous = accounts.find((account) => account.channelId === profile.channelId);
  const now = Date.now();
  const account = {
    ...profile,
    accessToken: token.access_token,
    refreshToken: token.refresh_token || previous?.refreshToken || '',
    expiresAt: now + Number(token.expires_in || 3600) * 1000,
    scope: token.scope || previous?.scope || '',
    updatedAt: new Date(now).toISOString()
  };
  await saveAccounts([account, ...accounts.filter((item) => item.channelId !== profile.channelId)]);
  return publicAccount(account);
}

function publicAccount(account) {
  return {
    channelId: account.channelId,
    title: account.title,
    thumbnailUrl: account.thumbnailUrl || '',
    source: account.source || 'oauth',
    removable: account.removable !== false,
    warning: account.warning || ''
  };
}

export async function listYouTubeAccounts() {
  const stored = (await readAccounts()).map(publicAccount);
  const legacy = await legacyAccount();
  const accounts = legacy && !stored.some((item) => item.channelId === legacy.channelId)
    ? [...stored, publicAccount(legacy)]
    : stored;
  const config = oauthConfig();
  return {
    accounts,
    defaultChannelId: accounts[0]?.channelId || '',
    configured: Boolean(config.clientId && config.clientSecret && config.redirectUri),
    redirectUri: config.redirectUri
  };
}

export async function getYouTubeAccessToken(channelId = '', minimumValidityMs = 5 * 60 * 1000) {
  const accounts = await readAccounts();
  const stored = channelId
    ? accounts.find((account) => account.channelId === channelId)
    : accounts[0];

  if (stored) {
    if (stored.accessToken && stored.expiresAt > Date.now() + minimumValidityMs) {
      return stored.accessToken;
    }
    if (!stored.refreshToken) {
      throw new Error(`Kênh ${stored.title} đã hết hạn token. Hãy kết nối lại kênh.`);
    }
    const token = await refreshToken(stored.refreshToken);
    const updated = {
      ...stored,
      accessToken: token.access_token,
      expiresAt: Date.now() + Number(token.expires_in || 3600) * 1000,
      scope: token.scope || stored.scope,
      updatedAt: new Date().toISOString()
    };
    await saveAccounts(accounts.map((account) => account.channelId === stored.channelId ? updated : account));
    return updated.accessToken;
  }

  const legacy = await legacyAccount();
  if (!channelId || channelId === 'legacy-env' || legacy?.channelId === channelId) {
    const token = await legacyAccessToken();
    if (token) return token;
  }
  throw new Error('Không tìm thấy quyền đăng cho kênh YouTube đã chọn. Hãy kết nối lại kênh.');
}

export async function disconnectYouTube(channelId) {
  const accounts = await readAccounts();
  if (!accounts.some((account) => account.channelId === channelId)) {
    throw new Error('Kênh cấu hình trong .env không thể xóa trên giao diện. Hãy xóa token khỏi .env nếu cần.');
  }
  await saveAccounts(accounts.filter((account) => account.channelId !== channelId));
}

export function youtubeFrontendRedirect(status, message = '') {
  const { frontendUrl } = oauthConfig();
  const url = new URL(frontendUrl);
  url.searchParams.set('youtube', status);
  if (message) url.searchParams.set('message', message.slice(0, 180));
  return url.toString();
}
