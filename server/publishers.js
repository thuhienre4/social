import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { getTikTokAccessToken } from './tiktok-auth.js';
import { getYouTubeAccessToken } from './youtube-auth.js';

const graphVersion = 'v20.0';
const threadsVersion = process.env.THREADS_API_VERSION || 'v1.0';

function authHeaders(token) {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

async function getJson(url, token) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(formatPlatformError(data, response.statusText));
  return data;
}

async function postJson(url, token, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(formatPlatformError(data, response.statusText));
  return data;
}

async function postForm(url, token, form) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(formatPlatformError(data, response.statusText));
  return data;
}

function mediaMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const types = {
    '.mp4': 'video/mp4',
    '.mov': 'video/quicktime',
    '.webm': 'video/webm',
    '.avi': 'video/x-msvideo'
  };
  return types[ext] || 'application/octet-stream';
}

function formatPlatformError(data, fallback) {
  const error = data.error || {};
  const message = error.message || data.message || fallback;

  if (error.code === 200 && /timeline/i.test(message)) {
    return [
      'Facebook không cho API đăng lên timeline cá nhân.',
      'Bạn đang dùng Facebook profile/user ID hoặc token chưa phải Page token.',
      'Hãy dùng Facebook Page ID và Page access token có quyền publish phù hợp.'
    ].join(' ');
  }

  if (error.code === 200) {
    return [
      'Facebook từ chối quyền đăng bài.',
      'Kiểm tra Page access token, Page ID, quyền của app và trạng thái App Review.',
      message
    ].join(' ');
  }

  return message;
}

function localUploadPath(mediaUrl) {
  if (!mediaUrl?.startsWith('/uploads/')) return null;
  const uploadRoot = path.join(process.cwd(), 'uploads');
  const resolved = path.resolve(process.cwd(), mediaUrl.slice(1));
  if (!resolved.startsWith(uploadRoot)) return null;
  return resolved;
}

async function fetchFacebookAccounts() {
  const configuredToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;
  if (!configuredToken) {
    throw new Error('Thiếu FACEBOOK_PAGE_ACCESS_TOKEN trong file .env.');
  }

  const accounts = await getJson(
    `https://graph.facebook.com/${graphVersion}/me/accounts?fields=id,name,access_token&limit=100`,
    configuredToken
  );
  return accounts.data || [];
}

export async function listFacebookPages() {
  const configuredPageId = process.env.FACEBOOK_PAGE_ID;
  const configuredToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;

  try {
    const pages = await fetchFacebookAccounts();
    if (pages.length === 0) {
      throw new Error('Token Facebook không trả về Page nào từ /me/accounts. Hãy dùng tài khoản đang quản lý Page và cấp quyền pages_show_list, pages_read_engagement, pages_manage_posts.');
    }

    return {
      pages: pages.map(({ id, name }) => ({ id, name })),
      defaultPageId: pages.some((page) => page.id === configuredPageId) ? configuredPageId : pages[0].id,
      limited: false
    };
  } catch (error) {
    if (!configuredPageId) throw error;
    let configuredPageName = 'Page đã cấu hình';
    try {
      const profile = await getJson(
        `https://graph.facebook.com/${graphVersion}/me?fields=id,name`,
        configuredToken
      );
      if (profile.id === configuredPageId && profile.name) configuredPageName = profile.name;
    } catch {
      // Keep the safe fallback label when token introspection is unavailable.
    }
    return {
      pages: [{ id: configuredPageId, name: configuredPageName }],
      defaultPageId: configuredPageId,
      limited: true,
      warning: 'Token hiện tại không thể liệt kê tất cả Page. Chỉ hiển thị Page trong cấu hình.'
    };
  }
}

async function resolveFacebookPage(preferredPageId) {
  const configuredToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;
  const configuredPageId = process.env.FACEBOOK_PAGE_ID;
  const targetPageId = preferredPageId || configuredPageId;
  if (!configuredToken) {
    throw new Error('Thiếu FACEBOOK_PAGE_ACCESS_TOKEN trong file .env.');
  }

  try {
    const pages = await fetchFacebookAccounts();
    if (pages.length === 0) {
      throw new Error('Token Facebook không trả về Page nào từ /me/accounts. Hãy cấp quyền pages_show_list, pages_read_engagement và pages_manage_posts.');
    }
    const matchedPage = targetPageId
      ? pages.find((page) => page.id === targetPageId)
      : pages[0];

    if (!matchedPage) {
      throw new Error(`Không tìm thấy Page ${targetPageId} trong danh sách Page mà tài khoản đang quản lý.`);
    }

    return {
      pageId: matchedPage.id,
      token: matchedPage.access_token,
      pageName: matchedPage.name,
      autoResolved: matchedPage.id !== configuredPageId
    };
  } catch (error) {
    const isConfiguredPage = targetPageId && targetPageId === configuredPageId;
    if (!isConfiguredPage || error.message?.startsWith('Không tìm thấy Page')) {
      throw error;
    }
    // A Page token may not support /me/accounts; it can still publish to its configured Page.
  }

  return {
    pageId: targetPageId,
    token: configuredToken,
    pageName: '',
    autoResolved: false
  };
}

function platformContent(post, platform) {
  const limits = { facebook: 5000, threads: 500, tiktok: 2200, youtube: 5000 };
  const base = String(post.variants?.[platform] || post.content || '').trim();
  const tags = (post.hashtags || [])
    .filter((tag) => tag && !base.toLocaleLowerCase().includes(String(tag).toLocaleLowerCase()))
    .join(' ');
  const credit = String(post.mediaAttribution?.creditLine || '').trim();
  const suffix = [tags, credit].filter(Boolean).join('\n\n');
  const limit = limits[platform] || 5000;
  if (!suffix) return base.slice(0, limit).trim();
  const availableForBase = Math.max(0, limit - suffix.length - 2);
  return `${base.slice(0, availableForBase).trim()}\n\n${suffix}`.trim().slice(0, limit);
}

function youtubeContent(post) {
  const content = platformContent(post, 'youtube');
  if (post.youtubeFormat !== 'short') return content;
  return /#shorts/i.test(content) ? content : `${content}\n\n#Shorts`;
}

async function facebook(post, dryRun) {
  const page = dryRun
    ? {
        pageId: post.facebookPageId || process.env.FACEBOOK_PAGE_ID || ':page-id',
        token: '',
        pageName: post.facebookPageName || '',
        autoResolved: false
      }
    : await resolveFacebookPage(post.facebookPageId);
  const token = page.token;
  const pageId = page.pageId;
  const localImage = localUploadPath(post.mediaUrl);
  if (localImage) {
    const body = {
      caption: platformContent(post, 'facebook'),
      source: post.mediaUrl,
      pageId,
      pageName: page.pageName,
      autoResolved: page.autoResolved
    };
    if (dryRun) return { endpoint: `/${pageId || ':page-id'}/photos`, body };
    const file = await readFile(localImage);
    const form = new FormData();
    form.set('caption', body.caption);
    form.set('source', new Blob([file]), path.basename(localImage));
    return postForm(`https://graph.facebook.com/${graphVersion}/${pageId}/photos`, token, form);
  }

  const body = { message: platformContent(post, 'facebook') };
  body.pageId = pageId;
  if (page.pageName) body.pageName = page.pageName;
  if (page.autoResolved) body.autoResolved = true;
  if (post.mediaUrl) body.link = post.mediaUrl;
  if (dryRun) return { endpoint: `/${pageId || ':page-id'}/feed`, body };
  return postJson(`https://graph.facebook.com/${graphVersion}/${pageId}/feed`, token, body);
}

async function threads(post, dryRun) {
  const token = process.env.THREADS_ACCESS_TOKEN;
  const { userId, username } = dryRun
    ? { userId: process.env.THREADS_USER_ID || ':threads-user-id', username: '' }
    : await resolveThreadsUser(token);
  const createBody = { media_type: 'TEXT', text: platformContent(post, 'threads') };
  if (dryRun) {
    return { endpoint: `/${userId}/threads -> /threads_publish`, body: createBody, username };
  }
  const container = await postJson(`https://graph.threads.net/${threadsVersion}/${userId}/threads`, token, createBody);
  return postJson(`https://graph.threads.net/${threadsVersion}/${userId}/threads_publish`, token, { creation_id: container.id });
}

async function tiktok(post, dryRun) {
  const localVideo = localUploadPath(post.mediaUrl);
  if (!localVideo) {
    throw new Error('TikTok Direct Post cần file video local trong uploads/. Hãy tải hoặc nhập video trước khi đăng.');
  }

  const fileInfo = await stat(localVideo);
  const maxChunkSize = 64 * 1024 * 1024;
  const chunkSize = Math.min(fileInfo.size, maxChunkSize);
  const totalChunkCount = Math.max(1, Math.floor(fileInfo.size / chunkSize));
  const privacyLevel = process.env.TIKTOK_PRIVACY_LEVEL || 'SELF_ONLY';
  const body = {
    post_info: {
      title: platformContent(post, 'tiktok').slice(0, 2200),
      privacy_level: privacyLevel,
      disable_comment: false,
      disable_duet: false,
      disable_stitch: false,
      video_cover_timestamp_ms: 1000
    },
    source_info: {
      source: 'FILE_UPLOAD',
      video_size: fileInfo.size,
      chunk_size: chunkSize,
      total_chunk_count: totalChunkCount
    }
  };
  if (dryRun) {
    return {
      endpoint: '/v2/post/publish/creator_info/query/ -> /v2/post/publish/video/init/ -> upload_url',
      body,
      file: { name: path.basename(localVideo), size: fileInfo.size, chunks: totalChunkCount },
      note: 'Dry run: TikTok Direct Post dùng FILE_UPLOAD và quyền video.publish.'
    };
  }

  const token = await getTikTokAccessToken();
  const creator = await postTikTokJson(
    'https://open.tiktokapis.com/v2/post/publish/creator_info/query/',
    token,
    {}
  );
  const privacyOptions = creator.data?.privacy_level_options || [];
  if (privacyOptions.length && !privacyOptions.includes(privacyLevel)) {
    throw new Error(`TikTok account không cho phép privacy_level=${privacyLevel}. Các mức hợp lệ: ${privacyOptions.join(', ')}.`);
  }

  const initialized = await postTikTokJson(
    'https://open.tiktokapis.com/v2/post/publish/video/init/',
    token,
    body
  );
  const uploadUrl = initialized.data?.upload_url;
  const publishId = initialized.data?.publish_id;
  if (!uploadUrl || !publishId) {
    throw new Error('TikTok không trả về upload_url hoặc publish_id.');
  }

  const file = await readFile(localVideo);
  for (let index = 0; index < totalChunkCount; index += 1) {
    const start = index * chunkSize;
    const endExclusive = index === totalChunkCount - 1 ? fileInfo.size : start + chunkSize;
    const chunk = file.subarray(start, endExclusive);
    const response = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': mediaMimeType(localVideo),
        'Content-Length': String(chunk.length),
        'Content-Range': `bytes ${start}-${endExclusive - 1}/${fileInfo.size}`
      },
      body: chunk
    });
    if (!response.ok && response.status !== 206) {
      throw new Error(`TikTok upload chunk ${index + 1}/${totalChunkCount} thất bại: HTTP ${response.status}.`);
    }
  }

  return {
    publish_id: publishId,
    status_endpoint: '/v2/post/publish/status/fetch/',
    privacy_level: privacyLevel,
    uploaded_bytes: fileInfo.size
  };
}

async function postTikTokJson(url, token, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || (data.error?.code && data.error.code !== 'ok')) {
    throw new Error(data.error?.message || data.error?.code || `TikTok API lỗi ${response.status}.`);
  }
  return data;
}

async function resolveThreadsUser(token) {
  if (!token) {
    throw new Error('Thiếu THREADS_ACCESS_TOKEN trong file .env.');
  }
  if (process.env.THREADS_USER_ID) {
    return { userId: process.env.THREADS_USER_ID, username: '' };
  }

  const profile = await getJson(
    `https://graph.threads.net/${threadsVersion}/me?fields=id,username`,
    token
  );
  if (!profile.id) {
    throw new Error('Không lấy được Threads user ID từ token. Hãy kiểm tra token Threads và quyền threads_basic.');
  }
  return { userId: profile.id, username: profile.username || '' };
}

async function youtube(post, dryRun) {
  const token = dryRun ? '' : await getYouTubeAccessToken(post.youtubeChannelId);
  if (!dryRun && !token) {
    throw new Error('Thiếu YOUTUBE_ACCESS_TOKEN hoặc bộ YOUTUBE_REFRESH_TOKEN/YOUTUBE_CLIENT_ID/YOUTUBE_CLIENT_SECRET trong file .env.');
  }
  const metadata = {
    snippet: {
      title: post.title,
      description: youtubeContent(post),
      tags: [
        ...(post.hashtags?.map((tag) => tag.replace('#', '')) || []),
        ...(post.youtubeFormat === 'short' ? ['Shorts'] : [])
      ]
    },
    status: { privacyStatus: 'public' }
  };
  if (dryRun) {
    return {
      endpoint: '/youtube/v3/videos?uploadType=resumable&part=snippet,status',
      body: metadata,
      channel: { id: post.youtubeChannelId || '', name: post.youtubeChannelName || '' },
      note: 'Dry run: chưa tạo video trên YouTube.'
    };
  }

  const localVideo = localUploadPath(post.mediaUrl);
  if (!localVideo) {
    throw new Error('YouTube cần file video local trong uploads/. Hãy tải video lên rồi đăng lại.');
  }

  const fileInfo = await stat(localVideo);
  const mimeType = mediaMimeType(localVideo);
  if (!mimeType.startsWith('video/')) {
    throw new Error('YouTube chỉ hỗ trợ đăng file video.');
  }

  const initResponse = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': mimeType,
      'X-Upload-Content-Length': String(fileInfo.size)
    },
    body: JSON.stringify(metadata)
  });
  const initData = await initResponse.json().catch(() => ({}));
  if (!initResponse.ok) throw new Error(formatPlatformError(initData, initResponse.statusText));

  const uploadUrl = initResponse.headers.get('location');
  if (!uploadUrl) throw new Error('YouTube không trả về resumable upload URL.');

  const file = await readFile(localVideo);
  const uploadResponse = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': mimeType,
      'Content-Length': String(file.length)
    },
    body: file
  });
  const data = await uploadResponse.json().catch(() => ({}));
  if (!uploadResponse.ok) throw new Error(formatPlatformError(data, uploadResponse.statusText));
  return data;

  if (dryRun || !post.mediaUrl) {
    return { endpoint: '/youtube/v3/videos?part=snippet,status', body: metadata, note: 'Upload thật cần file video hoặc resumable upload URL.' };
  }
  return postJson('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', token, metadata);
}

const publishers = { facebook, threads, tiktok, youtube };

export async function publishToPlatforms(post, dryRun = true) {
  const targets = post.platforms?.length ? post.platforms : Object.keys(publishers);
  const results = [];

  for (const platform of targets) {
    try {
      if (!publishers[platform]) throw new Error('Nền tảng chưa được hỗ trợ.');
      const data = await publishers[platform](post, dryRun);
      results.push({ platform, ok: true, dryRun, data });
    } catch (error) {
      results.push({ platform, ok: false, dryRun, error: error.message });
    }
  }

  return results;
}
