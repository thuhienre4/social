import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import OpenAI from 'openai';
import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { listFacebookPages, publishToPlatforms } from './publishers.js';
import {
  completeTikTokAuthorization,
  createTikTokAuthorizationUrl,
  disconnectTikTok,
  getTikTokAccessToken,
  getTikTokConnectionStatus,
  tiktokFrontendRedirect
} from './tiktok-auth.js';
import {
  completeYouTubeAuthorization,
  createYouTubeAuthorizationUrl,
  disconnectYouTube,
  getYouTubeAccessToken,
  listYouTubeAccounts,
  youtubeFrontendRedirect
} from './youtube-auth.js';

const app = express();
const port = Number(process.env.PORT || 4100);
const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

const dataDir = path.join(process.cwd(), 'data');
const postsFile = path.join(dataDir, 'posts.json');
const posts = [];

async function loadPosts() {
  try {
    const saved = JSON.parse(await readFile(postsFile, 'utf8'));
    if (Array.isArray(saved)) posts.splice(0, posts.length, ...saved);
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Không đọc được dữ liệu bài đăng:', error);
  }
}

async function persistPosts() {
  await mkdir(dataDir, { recursive: true });
  await writeFile(postsFile, JSON.stringify(posts, null, 2), 'utf8');
}
const baseChannels = [
  { id: 'facebook', name: 'Facebook Page', enabled: Boolean(process.env.FACEBOOK_PAGE_ID && process.env.FACEBOOK_PAGE_ACCESS_TOKEN), needs: ['FACEBOOK_PAGE_ID', 'FACEBOOK_PAGE_ACCESS_TOKEN'] },
  { id: 'instagram', name: 'Instagram Business', enabled: Boolean(process.env.INSTAGRAM_ACCOUNT_ID && process.env.INSTAGRAM_ACCESS_TOKEN), needs: ['INSTAGRAM_ACCOUNT_ID', 'INSTAGRAM_ACCESS_TOKEN'] },
  { id: 'threads', name: 'Threads', enabled: Boolean(process.env.THREADS_ACCESS_TOKEN), needs: ['THREADS_ACCESS_TOKEN'] },
];

async function currentChannels() {
  const [tiktok, youtube] = await Promise.all([
    getTikTokConnectionStatus(),
    listYouTubeAccounts()
  ]);
  return [
    ...baseChannels,
    {
      id: 'tiktok',
      name: 'TikTok',
      enabled: tiktok.connected,
      configured: tiktok.configured,
      needs: ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET', 'TIKTOK_REDIRECT_URI']
    },
    {
      id: 'youtube',
      name: 'YouTube',
      enabled: youtube.accounts.length > 0,
      configured: youtube.configured,
      accountCount: youtube.accounts.length,
      needs: ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET', 'YOUTUBE_REDIRECT_URI']
    }
  ];
}

app.use(cors());
app.use(express.json({ limit: '128mb' }));
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

app.get('/api/health', async (_req, res) => {
  res.json({ ok: true, openai: Boolean(openai), channels: await currentChannels() });
});

app.get('/api/posts', (_req, res) => {
  res.json(posts);
});

app.get('/api/facebook/pages', async (_req, res) => {
  try {
    res.json(await listFacebookPages());
  } catch (error) {
    res.status(400).json({ error: error.message || 'Không lấy được danh sách Facebook Page.' });
  }
});

app.get('/api/tiktok/status', async (_req, res) => {
  res.json(await getTikTokConnectionStatus());
});

app.get('/api/tiktok/auth-url', (_req, res) => {
  try {
    res.json({ url: createTikTokAuthorizationUrl() });
  } catch (error) {
    res.status(400).json({ error: error.message || 'Không tạo được TikTok OAuth URL.' });
  }
});

app.get('/api/tiktok/oauth/callback', async (req, res) => {
  try {
    if (req.query.error) {
      throw new Error(req.query.error_description || req.query.error);
    }
    if (!req.query.code) throw new Error('TikTok không trả về authorization code.');
    await completeTikTokAuthorization({ code: req.query.code, state: req.query.state });
    res.redirect(tiktokFrontendRedirect('connected'));
  } catch (error) {
    res.redirect(tiktokFrontendRedirect('error', error.message || 'Kết nối TikTok thất bại.'));
  }
});

app.post('/api/tiktok/disconnect', async (_req, res) => {
  await disconnectTikTok();
  res.json({ ok: true });
});

app.post('/api/tiktok/refresh', async (_req, res) => {
  try {
    await getTikTokAccessToken(30 * 60 * 1000);
    res.json({ ok: true, status: await getTikTokConnectionStatus() });
  } catch (error) {
    res.status(400).json({ error: error.message || 'Không refresh được TikTok token.' });
  }
});

app.get('/api/youtube/accounts', async (_req, res) => {
  try {
    res.json(await listYouTubeAccounts());
  } catch (error) {
    res.status(400).json({ error: error.message || 'Không lấy được danh sách kênh YouTube.' });
  }
});

app.get('/api/youtube/auth-url', (_req, res) => {
  try {
    res.json({ url: createYouTubeAuthorizationUrl() });
  } catch (error) {
    res.status(400).json({ error: error.message || 'Không tạo được YouTube OAuth URL.' });
  }
});

app.get('/api/youtube/oauth/callback', async (req, res) => {
  try {
    if (req.query.error) throw new Error(req.query.error_description || req.query.error);
    if (!req.query.code) throw new Error('Google không trả về authorization code.');
    await completeYouTubeAuthorization({ code: req.query.code, state: req.query.state });
    res.redirect(youtubeFrontendRedirect('connected'));
  } catch (error) {
    res.redirect(youtubeFrontendRedirect('error', error.message || 'Kết nối YouTube thất bại.'));
  }
});

app.post('/api/youtube/accounts/:channelId/disconnect', async (req, res) => {
  try {
    await disconnectYouTube(req.params.channelId);
    res.json({ ok: true, ...(await listYouTubeAccounts()) });
  } catch (error) {
    res.status(400).json({ error: error.message || 'Không thể ngắt kết nối kênh YouTube.' });
  }
});

function shouldSchedule(scheduleAt) {
  if (!scheduleAt) return false;
  const time = new Date(scheduleAt).getTime();
  return Number.isFinite(time) && time > Date.now();
}

function createFallbackContent({ topic, audience, callToAction, platforms }) {
  const cleanTopic = topic.trim().replace(/\s+/g, ' ');
  const cleanAudience = audience?.trim() || 'khách hàng Việt Nam';
  const cta = callToAction?.trim() || 'Liên hệ với chúng tôi để biết thêm chi tiết.';
  const title = cleanTopic.slice(0, 90);
  const corePost = [
    cleanTopic,
    `Nội dung này được chuẩn bị dành cho ${cleanAudience}.`,
    cta
  ].join('\n\n');
  const keywordTags = cleanTopic
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-zA-Z0-9]+/)
    .filter((word) => word.length >= 4)
    .slice(0, 3)
    .map((word) => `#${word}`);
  const hashtags = [...new Set([...keywordTags, '#CapNhat'])].slice(0, 4);
  const variants = {};

  for (const platform of platforms) {
    if (platform === 'instagram') {
      variants[platform] = `${cleanTopic}\n\n${cta}`;
    } else if (platform === 'threads') {
      variants[platform] = `${cleanTopic}\n\nBạn quan tâm nhất điều gì về chủ đề này?\n\n${cta}`.slice(0, 500);
    } else if (platform === 'tiktok') {
      variants[platform] = `${cleanTopic}\n\nXem nội dung và chia sẻ cảm nhận của bạn. ${cta}`;
    } else if (platform === 'youtube') {
      variants[platform] = `${cleanTopic}\n\nVideo dành cho ${cleanAudience}. ${cta}`;
    } else {
      variants[platform] = corePost;
    }
  }

  return { title, corePost, hashtags, variants };
}

function stripHtml(value = '') {
  return String(value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function searchKeywords(value = '') {
  const stopWords = new Set(['cho', 'của', 'và', 'với', 'các', 'một', 'những', 'được', 'tại', 'trong', 'the', 'and', 'for']);
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2 && !stopWords.has(word));
}

function commonsSearchTerm(query) {
  const normalized = query.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
  const translations = [
    ['ca phe', 'coffee'], ['du lich', 'travel'], ['bai bien', 'beach'], ['bien', 'ocean'],
    ['am thuc', 'food'], ['nau an', 'cooking'], ['thien nhien', 'nature'], ['cong nghe', 'technology'],
    ['the thao', 'sports'], ['suc khoe', 'health'], ['lam dep', 'beauty'], ['thoi trang', 'fashion'],
    ['xe hoi', 'car'], ['bat dong san', 'real estate'], ['giao duc', 'education'], ['kinh doanh', 'business'],
    ['khuyen mai', 'shopping'], ['hoa', 'flowers'], ['dong vat', 'animals'], ['thu cung', 'pets']
  ];
  const translated = translations.find(([term]) => normalized.includes(term))?.[1];
  if (translated) return translated;
  return searchKeywords(query).slice(0, 5).join(' ');
}

function metadataValue(metadata, key) {
  return stripHtml(metadata?.[key]?.value || '');
}

function parseYouTubeChannelReference(value) {
  const input = String(value || '').trim();
  if (!input) return null;
  if (/^UC[\w-]{20,}$/i.test(input)) return { type: 'id', value: input };
  if (/^@[\w.-]+$/i.test(input)) return { type: 'handle', value: input };

  try {
    const candidate = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    const url = new URL(candidate);
    if (!/(^|\.)youtube\.com$/i.test(url.hostname)) return null;
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts[0] === 'channel' && parts[1]) return { type: 'id', value: parts[1] };
    if (parts[0] === 'user' && parts[1]) return { type: 'username', value: parts[1] };
    if (parts[0]?.startsWith('@')) return { type: 'handle', value: parts[0] };
    if (parts[0] === 'c' && parts[1]) return { type: 'search', value: parts[1] };
  } catch {
    return null;
  }
  return null;
}

async function youtubeApi(resource, params) {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${resource}`);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, String(value)));
  const headers = {};

  if (process.env.YOUTUBE_API_KEY) {
    url.searchParams.set('key', process.env.YOUTUBE_API_KEY);
  } else {
    const token = await getYouTubeAccessToken();
    if (!token) {
      throw new Error('Can cau hinh YOUTUBE_API_KEY hoac bo token YouTube trong file .env.');
    }
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, { headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && !process.env.YOUTUBE_API_KEY) {
      throw new Error('Token YouTube da het han hoac khong hop le. Hay cap nhat token OAuth hoac them YOUTUBE_API_KEY vao .env.');
    }
    throw new Error(data.error?.message || `YouTube API tra ve loi ${response.status}.`);
  }
  return data;
}

function youtubeDurationSeconds(value) {
  const match = String(value || '').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return 0;
  return (Number(match[1] || 0) * 3600) + (Number(match[2] || 0) * 60) + Number(match[3] || 0);
}

app.get('/api/youtube/official-videos', async (req, res) => {
  const reference = parseYouTubeChannelReference(req.query.channel);
  const query = String(req.query.q || '').trim().toLocaleLowerCase();
  if (!reference) {
    return res.status(400).json({ error: 'Hay nhap URL kenh YouTube chinh thuc, @handle hoac channel ID.' });
  }

  try {
    let channel;
    if (reference.type === 'search') {
      const search = await youtubeApi('search', {
        part: 'snippet', type: 'channel', maxResults: 5, q: reference.value
      });
      const normalized = reference.value.toLocaleLowerCase();
      const match = search.items?.find((item) => (
        item.snippet?.channelTitle?.toLocaleLowerCase() === normalized
        || item.snippet?.title?.toLocaleLowerCase() === normalized
      )) || search.items?.[0];
      if (match?.snippet?.channelId) {
        const channels = await youtubeApi('channels', {
          part: 'snippet,contentDetails,statistics', id: match.snippet.channelId, maxResults: 1
        });
        channel = channels.items?.[0];
      }
    } else {
      const lookupKey = reference.type === 'handle'
        ? 'forHandle'
        : reference.type === 'username' ? 'forUsername' : 'id';
      const channels = await youtubeApi('channels', {
        part: 'snippet,contentDetails,statistics', [lookupKey]: reference.value, maxResults: 1
      });
      channel = channels.items?.[0];
    }

    if (!channel) return res.status(404).json({ error: 'Khong tim thay kenh YouTube nay.' });
    const uploadsPlaylist = channel.contentDetails?.relatedPlaylists?.uploads;
    if (!uploadsPlaylist) return res.status(404).json({ error: 'Kenh khong co danh sach video cong khai.' });

    const playlist = await youtubeApi('playlistItems', {
      part: 'snippet,contentDetails', playlistId: uploadsPlaylist, maxResults: 30
    });
    const videoIds = (playlist.items || []).map((item) => item.contentDetails?.videoId).filter(Boolean);
    const details = videoIds.length
      ? await youtubeApi('videos', { part: 'contentDetails,statistics,status', id: videoIds.join(',') })
      : { items: [] };
    const detailById = new Map((details.items || []).map((item) => [item.id, item]));

    const videos = (playlist.items || [])
      .map((item) => {
        const id = item.contentDetails?.videoId;
        const detail = detailById.get(id);
        const snippet = item.snippet || {};
        if (!id || detail?.status?.privacyStatus !== 'public') return null;
        const searchable = `${snippet.title || ''} ${snippet.description || ''}`.toLocaleLowerCase();
        if (query && !query.split(/\s+/).some((word) => word && searchable.includes(word))) return null;
        const thumbnails = snippet.thumbnails || {};
        return {
          id,
          title: snippet.title || 'YouTube video',
          description: snippet.description || '',
          channelId: channel.id,
          channelTitle: channel.snippet?.title || snippet.channelTitle || '',
          publishedAt: snippet.publishedAt || item.contentDetails?.videoPublishedAt || '',
          thumbnailUrl: thumbnails.maxres?.url || thumbnails.high?.url || thumbnails.medium?.url || thumbnails.default?.url || '',
          sourcePage: `https://www.youtube.com/watch?v=${id}`,
          embedUrl: `https://www.youtube.com/embed/${id}`,
          duration: youtubeDurationSeconds(detail?.contentDetails?.duration),
          viewCount: Number(detail?.statistics?.viewCount || 0)
        };
      })
      .filter(Boolean);

    res.json({
      channel: {
        id: channel.id,
        title: channel.snippet?.title || '',
        description: channel.snippet?.description || '',
        thumbnailUrl: channel.snippet?.thumbnails?.default?.url || '',
        subscriberCount: Number(channel.statistics?.subscriberCount || 0),
        sourcePage: `https://www.youtube.com/channel/${channel.id}`
      },
      videos
    });
  } catch (error) {
    res.status(502).json({ error: error.message || 'Khong lay duoc video tu kenh YouTube.' });
  }
});

function rankCommonsVideo(item, keywords, orientation) {
  const searchable = `${item.title} ${item.description} ${item.categories}`.toLocaleLowerCase();
  const matches = keywords.reduce((score, keyword) => score + (searchable.includes(keyword) ? 5 : 0), 0);
  const vertical = item.height >= item.width;
  const orientationScore = orientation === 'vertical'
    ? (vertical ? 8 : -3)
    : orientation === 'horizontal'
      ? (!vertical ? 5 : -2)
      : 0;
  const durationScore = item.duration > 0 && item.duration <= 180 ? 4 : 0;
  const sizeScore = item.size > 0 && item.size <= 80 * 1024 * 1024 ? 2 : -10;
  return matches + orientationScore + durationScore + sizeScore;
}

app.get('/api/media/search', async (req, res) => {
  const query = String(req.query.q || '').trim();
  const orientation = ['vertical', 'horizontal'].includes(req.query.orientation) ? req.query.orientation : 'any';
  if (!query) return res.status(400).json({ error: 'Bạn cần nhập chủ đề video.' });

  try {
    const searchTerm = commonsSearchTerm(query);
    if (!searchTerm) return res.status(400).json({ error: 'Chủ đề chưa có đủ từ khóa để tìm video.' });
    const params = new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrsearch: `${searchTerm} filetype:video`,
      gsrnamespace: '6',
      gsrlimit: '18',
      prop: 'imageinfo',
      iiprop: 'url|mime|size|extmetadata',
      iiurlwidth: '480',
      format: 'json',
      origin: '*'
    });
    const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, {
      headers: { 'User-Agent': 'SocialAdminPublisher/1.0 (local content tool)' }
    });
    if (!response.ok) throw new Error(`Wikimedia trả về lỗi ${response.status}.`);
    const data = await response.json();
    const keywords = [...new Set([...searchKeywords(query), ...searchKeywords(searchTerm)])];
    const videos = Object.values(data.query?.pages || {})
      .map((page) => {
        const info = page.imageinfo?.[0];
        const metadata = info?.extmetadata || {};
        if (!info?.url || !['video/mp4', 'video/webm'].includes(info.mime)) return null;
        const item = {
          id: String(page.pageid),
          title: page.title.replace(/^File:/, ''),
          description: metadataValue(metadata, 'ImageDescription'),
          categories: metadataValue(metadata, 'Categories'),
          url: info.url,
          thumbnailUrl: info.thumburl || '',
          sourcePage: info.descriptionurl || '',
          mimeType: info.mime,
          size: Number(info.size || 0),
          width: Number(info.width || 0),
          height: Number(info.height || 0),
          duration: Number(info.duration || 0),
          author: metadataValue(metadata, 'Artist') || 'Tác giả Wikimedia Commons',
          license: metadataValue(metadata, 'LicenseShortName') || metadataValue(metadata, 'UsageTerms') || 'Xem giấy phép tại trang nguồn',
          licenseUrl: metadataValue(metadata, 'LicenseUrl')
        };
        return { ...item, score: rankCommonsVideo(item, keywords, orientation) };
      })
      .filter((item) => item && item.size <= 80 * 1024 * 1024)
      .sort((a, b) => b.score - a.score)
      .slice(0, 9);

    res.json({ query, searchTerm, source: 'Wikimedia Commons', videos });
  } catch (error) {
    res.status(502).json({ error: error.message || 'Không tìm được video từ Wikimedia Commons.' });
  }
});

app.post('/api/media/import', async (req, res) => {
  try {
    const sourceUrl = new URL(req.body.url);
    if (sourceUrl.protocol !== 'https:' || sourceUrl.hostname !== 'upload.wikimedia.org') {
      return res.status(400).json({ error: 'Chỉ hỗ trợ video trực tiếp từ Wikimedia Commons.' });
    }

    const response = await fetch(sourceUrl, {
      headers: { 'User-Agent': 'SocialAdminPublisher/1.0 (local content tool)' }
    });
    if (!response.ok || !response.body) throw new Error(`Không tải được video nguồn (${response.status}).`);
    const contentLength = Number(response.headers.get('content-length') || 0);
    if (contentLength > 80 * 1024 * 1024) {
      return res.status(413).json({ error: 'Video lớn hơn giới hạn 80 MB.' });
    }
    const contentType = response.headers.get('content-type') || req.body.mimeType || '';
    if (!contentType.startsWith('video/')) {
      return res.status(400).json({ error: 'Tệp nguồn không phải video hợp lệ.' });
    }

    const sourceExt = path.extname(sourceUrl.pathname).toLowerCase();
    const allowedExtensions = new Set(['.mp4', '.webm']);
    const ext = allowedExtensions.has(sourceExt) ? sourceExt : '.webm';
    const safeName = path.parse(req.body.title || 'commons-video').name
      .replace(/[^a-z0-9._-]/gi, '-')
      .slice(0, 70) || 'commons-video';
    const fileName = `${Date.now()}-${randomUUID()}-${safeName}${ext}`;
    const uploadDir = path.join(process.cwd(), 'uploads');
    const filePath = path.join(uploadDir, fileName);
    await mkdir(uploadDir, { recursive: true });
    await pipeline(Readable.fromWeb(response.body), createWriteStream(filePath));

    const attribution = {
      author: stripHtml(req.body.author || 'Tác giả Wikimedia Commons'),
      license: stripHtml(req.body.license || 'Xem giấy phép tại trang nguồn'),
      licenseUrl: String(req.body.licenseUrl || ''),
      sourcePage: String(req.body.sourcePage || ''),
      creditLine: [
        `Video: ${stripHtml(req.body.author || 'Wikimedia Commons')}`,
        stripHtml(req.body.license || ''),
        String(req.body.sourcePage || '')
      ].filter(Boolean).join(' · ')
    };
    res.status(201).json({
      mediaUrl: `/uploads/${fileName}`,
      fileName,
      mimeType: contentType,
      attribution
    });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Không nhập được video.' });
  }
});

async function publishScheduledPosts() {
  const now = Date.now();
  const duePosts = posts.filter((post) => post.status === 'scheduled' && post.scheduleAt && new Date(post.scheduleAt).getTime() <= now);

  for (const post of duePosts) {
    post.status = 'publishing';
    post.results = await publishToPlatforms(post, false);
    post.status = post.results.every((item) => item.ok) ? 'published' : 'needs_attention';
    post.publishedAt = new Date().toISOString();
  }

  if (duePosts.length > 0) await persistPosts();
}

app.post('/api/uploads', async (req, res) => {
  const { dataUrl, name = 'media' } = req.body;
  const match = /^data:((image\/(png|jpeg|jpg|webp|gif))|(video\/(mp4|quicktime|webm|x-msvideo)));base64,(.+)$/i.exec(dataUrl || '');
  if (!match) {
    return res.status(400).json({ error: 'File khong hop le. Chi ho tro anh png, jpg, jpeg, webp, gif hoac video mp4, mov, webm, avi.' });
  }

  const mimeType = match[1].toLowerCase();
  const extMap = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/quicktime': 'mov',
    'video/webm': 'webm',
    'video/x-msvideo': 'avi'
  };
  const ext = extMap[mimeType];
  const safeName = path.parse(name).name.replace(/[^a-z0-9._-]/gi, '-').slice(0, 80) || 'media';
  const fileName = `${Date.now()}-${randomUUID()}-${safeName}.${ext}`;
  const uploadDir = path.join(process.cwd(), 'uploads');
  const filePath = path.join(uploadDir, fileName);

  await mkdir(uploadDir, { recursive: true });
  await writeFile(filePath, Buffer.from(match[6], 'base64'));

  res.status(201).json({
    mediaUrl: `/uploads/${fileName}`,
    fileName,
    mimeType
  });
});

app.post('/api/generate', async (req, res) => {
  const { topic, tone, audience, platforms, callToAction } = req.body;
  const supportedPlatforms = ['facebook', 'instagram', 'threads', 'tiktok', 'youtube'];
  const requestedPlatforms = [...new Set(
    (Array.isArray(platforms) ? platforms : []).filter((platform) => supportedPlatforms.includes(platform))
  )];
  if (!topic?.trim()) {
    return res.status(400).json({ error: 'Bạn cần nhập chủ đề.' });
  }
  if (requestedPlatforms.length === 0) {
    return res.status(400).json({ error: 'Bạn cần chọn ít nhất một nền tảng.' });
  }
  if (!openai) {
    return res.status(400).json({ error: 'Thiếu OPENAI_API_KEY trong file .env.' });
  }

  try {
    const variantProperties = Object.fromEntries(
      requestedPlatforms.map((platform) => [platform, { type: 'string' }])
    );
    const response = await openai.responses.create({
      model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
      max_output_tokens: 1400,
      input: [
        {
          role: 'system',
          content: [
            'Bạn là chuyên gia social media Việt Nam.',
            'Viết tự nhiên, súc tích, mở đầu có hook, một thông điệp chính và CTA rõ.',
            'Không bịa số liệu, ưu đãi, tính năng hoặc cam kết chưa có trong brief.',
            'Mỗi variant phải hoàn chỉnh và tối ưu riêng: Facebook dễ đọc; Threads đối thoại và tối đa 500 ký tự;',
            'TikTok giàu nhịp điệu, hợp caption video; YouTube giàu từ khóa nhưng không nhồi nhét.',
            'Không lặp hashtag trong variant vì hashtag được trả riêng.'
          ].join(' ')
        },
        {
          role: 'user',
          content: JSON.stringify({
            task: 'Tạo một nội dung lõi và các phiên bản chỉ cho những nền tảng được chọn',
            topic: topic.trim(),
            tone: tone?.trim() || 'tự nhiên, chuyên nghiệp',
            audience: audience?.trim() || 'khách hàng Việt Nam',
            platforms: requestedPlatforms,
            callToAction: callToAction?.trim() || '',
            constraints: {
              title: 'ngắn, rõ, không giật tít sai',
              corePost: '80-180 từ',
              hashtags: '3-5 hashtag liên quan, viết liền không dấu cách'
            }
          })
        }
      ],
      text: {
        format: {
          type: 'json_schema',
          name: 'social_post',
          strict: true,
          schema: {
            type: 'object',
            additionalProperties: false,
            required: ['title', 'corePost', 'hashtags', 'variants'],
            properties: {
              title: { type: 'string' },
              corePost: { type: 'string' },
              hashtags: { type: 'array', items: { type: 'string' } },
              variants: {
                type: 'object',
                additionalProperties: false,
                required: requestedPlatforms,
                properties: variantProperties
              }
            }
          }
        }
      }
    });

    const generated = JSON.parse(response.output_text);
    res.json({
      ...generated,
      usage: response.usage ? {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        totalTokens: response.usage.total_tokens
      } : null
    });
  } catch (error) {
    const quotaExceeded = error?.status === 429 || /\b429\b|quota|billing/i.test(error?.message || '');
    if (quotaExceeded) {
      return res.json({
        ...createFallbackContent({
          topic,
          audience,
          callToAction,
          platforms: requestedPlatforms
        }),
        fallback: true,
        warning: 'OpenAI đã hết quota. Hệ thống đang dùng bản nháp dự phòng; bạn nên kiểm tra và tinh chỉnh trước khi đăng.'
      });
    }
    res.status(500).json({ error: error.message || 'Không tạo được nội dung.' });
  }
});

app.post('/api/posts', async (req, res) => {
  const scheduleAt = req.body.scheduleAt || null;
  const post = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    status: shouldSchedule(scheduleAt) ? 'scheduled' : 'draft',
    title: req.body.title || 'Bài đăng mới',
    content: req.body.content || '',
    hashtags: req.body.hashtags || [],
    variants: req.body.variants && typeof req.body.variants === 'object' ? req.body.variants : {},
    platforms: req.body.platforms || [],
    brandId: req.body.brandId || '',
    brandName: req.body.brandName || '',
    facebookPageId: req.body.facebookPageId || '',
    facebookPageName: req.body.facebookPageName || '',
    youtubeChannelId: req.body.youtubeChannelId || '',
    youtubeChannelName: req.body.youtubeChannelName || '',
    youtubeFormat: req.body.youtubeFormat || 'auto',
    scheduleAt,
    mediaUrl: req.body.mediaUrl || '',
    mediaAttribution: req.body.mediaAttribution || null,
    results: []
  };
  posts.unshift(post);
  await persistPosts();
  res.status(201).json(post);
});

app.post('/api/posts/:id/publish', async (req, res) => {
  const post = posts.find((item) => item.id === req.params.id);
  if (!post) return res.status(404).json({ error: 'Không tìm thấy bài đăng.' });

  post.status = 'publishing';
  post.results = await publishToPlatforms(post, req.body?.dryRun !== false);
  post.status = post.results.every((item) => item.ok) ? 'published' : 'needs_attention';
  await persistPosts();
  res.json(post);
});

await loadPosts();

app.listen(port, () => {
  console.log(`Social Admin Publisher API: http://127.0.0.1:${port}`);
});

setInterval(() => {
  publishScheduledPosts().catch((error) => {
    console.error('Scheduled publish failed:', error);
  });
}, 30000);

async function maintainTikTokToken() {
  const status = await getTikTokConnectionStatus();
  if (!status.connected) return;
  await getTikTokAccessToken(30 * 60 * 1000);
}

setTimeout(() => {
  maintainTikTokToken().catch((error) => console.error('TikTok token maintenance failed:', error.message));
}, 5000);

setInterval(() => {
  maintainTikTokToken().catch((error) => console.error('TikTok token maintenance failed:', error.message));
}, 15 * 60 * 1000);
