import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BarChart3,
  Bell,
  Bot,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Facebook,
  FileText,
  Film,
  Globe2,
  Download,
  ExternalLink,
  ImagePlus,
  Instagram,
  Link2,
  Gift,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Play,
  Plus,
  Radio,
  Search,
  Send,
  Settings,
  Share2,
  Sparkles,
  ThumbsUp,
  WandSparkles,
  X,
  Youtube
} from 'lucide-react';
import './styles.css';

const isLocalPreview = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const apiBase = import.meta.env.VITE_API_BASE_URL || ((import.meta.env.DEV || isLocalPreview) ? 'http://127.0.0.1:4100' : '');
const api = `${apiBase}/api`;

const platformMeta = {
  facebook: { label: 'Facebook', icon: Facebook, color: '#1877f2' },
  instagram: { label: 'Instagram', icon: Instagram, color: '#d62976' },
  threads: { label: 'Threads', icon: Send, color: '#111111' },
  tiktok: { label: 'TikTok', icon: Film, color: '#ff3b5c' },
  youtube: { label: 'YouTube', icon: Youtube, color: '#ff0033' }
};

const brands = [
  {
    id: 'reviewhub',
    name: 'ReviewHub',
    description: 'Nội dung đánh giá sản phẩm, dịch vụ và trải nghiệm khách hàng.',
    initials: 'RH',
    color: '#6847e8',
    channels: {
      youtube: {
        channelId: 'UCIKGIMqTniSVh5g1pk3vu6w',
        title: 'Reviewhub',
        handle: '@VinhNguyen-wl1vo',
        url: 'https://www.youtube.com/@VinhNguyen-wl1vo'
      }
    }
  },
  { id: 'edigital-marketing', name: 'eDigital Marketing', description: 'Chiến dịch marketing, kiến thức số và nội dung tăng trưởng.', initials: 'ED', color: '#1685d8' },
  { id: 'alocoupound', name: 'Alocoupound', description: 'Ưu đãi, coupon và nội dung mua sắm dành cho cộng đồng.', initials: 'AC', color: '#ef7a45' }
];

const metricMeta = [
  { id: 'queue', label: 'Bài trong hàng chờ', icon: FileText, tone: 'violet' },
  { id: 'platforms', label: 'Nền tảng đã chọn', icon: Radio, tone: 'blue' },
  { id: 'integrations', label: 'Kết nối hoạt động', icon: Link2, tone: 'teal' },
  { id: 'success', label: 'Đã đăng thành công', icon: CheckCircle2, tone: 'green' }
];

function mediaSrc(mediaUrl) {
  if (!mediaUrl) return '';
  return mediaUrl.startsWith('/uploads/') ? `${apiBase}${mediaUrl}` : mediaUrl;
}

function isVideo(mediaUrl) {
  return /\.(mp4|mov|webm|avi)$/i.test(mediaUrl || '');
}

function classifyYouTubeVideo(file) {
  if (!file?.type?.startsWith('video/')) return Promise.resolve({ format: 'video', label: '' });

  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    video.preload = 'metadata';

    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const verticalOrSquare = video.videoHeight >= video.videoWidth;
      const isShort = verticalOrSquare && duration > 0 && duration <= 180;
      resolve({
        format: isShort ? 'short' : 'video',
        label: isShort
          ? `Short auto (${Math.round(duration)}s, ${video.videoWidth}x${video.videoHeight})`
          : `Video auto (${Math.round(duration)}s, ${video.videoWidth}x${video.videoHeight})`
      });
    };

    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ format: 'video', label: 'Video auto' });
    };

    video.src = url;
  });
}

function parseTags(value) {
  return value
    .split(/[,\n ]+/)
    .map((tag) => tag.trim())
    .filter(Boolean)
    .map((tag) => tag.startsWith('#') ? tag : `#${tag}`);
}

function formatSchedule(value) {
  if (!value) return '';
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(new Date(value));
}

function formatBytes(value) {
  if (!value) return '';
  return value >= 1024 * 1024
    ? `${(value / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.round(value / 1024)} KB`;
}

function formatDuration(value) {
  const total = Math.max(0, Number(value || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function formatCompactNumber(value) {
  return new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value || 0));
}

function formatPublished(value) {
  if (!value) return '';
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date(value));
}

function ResultList({ results }) {
  if (!results?.length) return null;

  return (
    <div className="result-list">
      {results.map((result) => (
        <div className={result.ok ? 'result-card ok' : 'result-card error'} key={result.platform}>
          <strong>{platformMeta[result.platform]?.label || result.platform}</strong>
          <span>{result.ok ? (result.dryRun ? 'Test payload OK' : 'Đã gửi API') : 'Chưa đăng được'}</span>
          {!result.ok && <p>{result.error}</p>}
          {result.ok && result.data?.endpoint && <p>Endpoint: {result.data.endpoint}</p>}
        </div>
      ))}
    </div>
  );
}

function App() {
  const [activeView, setActiveView] = useState('overview');
  const [selectedBrandId, setSelectedBrandId] = useState(brands[0].id);
  const [health, setHealth] = useState(null);
  const [posts, setPosts] = useState([]);
  const [busy, setBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiNotice, setAiNotice] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [videoQuery, setVideoQuery] = useState('');
  const [videoResults, setVideoResults] = useState([]);
  const [videoSearching, setVideoSearching] = useState(false);
  const [videoSearchError, setVideoSearchError] = useState('');
  const [importingVideoId, setImportingVideoId] = useState('');
  const [mediaMode, setMediaMode] = useState('search');
  const [videoOrientation, setVideoOrientation] = useState('auto');
  const [officialChannelUrl, setOfficialChannelUrl] = useState('');
  const [officialVideoQuery, setOfficialVideoQuery] = useState('');
  const [officialChannel, setOfficialChannel] = useState(null);
  const [officialVideos, setOfficialVideos] = useState([]);
  const [officialSearching, setOfficialSearching] = useState(false);
  const [officialError, setOfficialError] = useState('');
  const [officialReference, setOfficialReference] = useState(null);
  const [selected, setSelected] = useState([]);
  const [previewPlatform, setPreviewPlatform] = useState('');
  const [facebookPages, setFacebookPages] = useState([]);
  const [facebookPageId, setFacebookPageId] = useState('');
  const [facebookPageError, setFacebookPageError] = useState('');
  const [facebookPagesLoading, setFacebookPagesLoading] = useState(true);
  const [tiktokConnecting, setTikTokConnecting] = useState(false);
  const [tiktokError, setTikTokError] = useState('');
  const [youtubeAccounts, setYouTubeAccounts] = useState([]);
  const [youtubeChannelId, setYouTubeChannelId] = useState('');
  const [youtubeAccountsLoading, setYouTubeAccountsLoading] = useState(true);
  const [youtubeConnecting, setYouTubeConnecting] = useState(false);
  const [youtubeError, setYouTubeError] = useState('');
  const [form, setForm] = useState({
    topic: 'Ra mắt chương trình ưu đãi cuối tuần cho khách hàng mới',
    tone: 'thân thiện, chuyên nghiệp',
    audience: 'khách hàng Việt Nam từ 22-40 tuổi',
    callToAction: 'Nhắn tin để nhận tư vấn'
  });
  const [manual, setManual] = useState({
    title: 'Bài đăng mới',
    content: '',
    hashtags: '',
    mediaUrl: '',
    mediaName: '',
    mediaAttribution: null,
    youtubeFormat: 'video',
    youtubeFormatLabel: '',
    scheduleAt: ''
  });
  const [draft, setDraft] = useState(null);
  const channelsInitialized = useRef(false);

  const readyChannels = useMemo(() => health?.channels?.filter((item) => item.enabled).length || 0, [health]);
  const totalChannels = health?.channels?.length || 5;
  const activeTitle = draft?.title || manual.title;
  const activeCoreContent = draft?.corePost || manual.content;
  const activePreviewPlatform = selected.includes(previewPlatform) ? previewPlatform : selected[0];
  const activeContent = draft?.variants?.[activePreviewPlatform] || activeCoreContent;
  const activeTags = draft?.hashtags || parseTags(manual.hashtags);
  const selectedFacebookPage = facebookPages.find((page) => page.id === facebookPageId);
  const selectedYouTubeAccount = youtubeAccounts.find((account) => account.channelId === youtubeChannelId);
  const selectedBrand = brands.find((brand) => brand.id === selectedBrandId) || brands[0];
  const needsFacebookPage = selected.includes('facebook');
  const needsYouTubeChannel = selected.includes('youtube');
  const canSave = activeTitle.trim()
    && activeCoreContent.trim()
    && selected.length > 0
    && (!needsFacebookPage || facebookPageId)
    && (!needsYouTubeChannel || youtubeChannelId);
  const workflowStage = !activeCoreContent.trim() ? 1 : !manual.mediaUrl ? 2 : 3;

  async function load() {
    const [healthRes, postsRes] = await Promise.all([fetch(`${api}/health`), fetch(`${api}/posts`)]);
    const nextHealth = await healthRes.json();
    setHealth(nextHealth);
    if (!channelsInitialized.current) {
      const readyPlatforms = (nextHealth.channels || [])
        .filter((channel) => channel.enabled)
        .map((channel) => channel.id);
      setSelected(readyPlatforms);
      setPreviewPlatform(readyPlatforms[0] || '');
      channelsInitialized.current = true;
    }
    setPosts(await postsRes.json());
  }

  async function loadFacebookPages() {
    setFacebookPagesLoading(true);
    setFacebookPageError('');
    try {
      const res = await fetch(`${api}/facebook/pages`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setFacebookPages(data.pages || []);
      setFacebookPageId((current) => (
        data.pages?.some((page) => page.id === current)
          ? current
          : data.defaultPageId || data.pages?.[0]?.id || ''
      ));
      if (data.warning) setFacebookPageError(data.warning);
    } catch (error) {
      setFacebookPages([]);
      setFacebookPageError(error.message || 'Không tải được danh sách Facebook Page.');
    } finally {
      setFacebookPagesLoading(false);
    }
  }

  async function loadYouTubeAccounts() {
    setYouTubeAccountsLoading(true);
    try {
      const res = await fetch(`${api}/youtube/accounts`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setYouTubeAccounts(data.accounts || []);
      setYouTubeChannelId((current) => (
        data.accounts?.some((account) => account.channelId === current)
          ? current
          : data.defaultChannelId || data.accounts?.[0]?.channelId || ''
      ));
    } catch (error) {
      setYouTubeAccounts([]);
      setYouTubeError(error.message || 'Không tải được danh sách kênh YouTube.');
    } finally {
      setYouTubeAccountsLoading(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('tiktok') === 'error') {
      setTikTokError(params.get('message') || 'Kết nối TikTok thất bại.');
    }
    if (params.get('youtube') === 'error') {
      setYouTubeError(params.get('message') || 'Kết nối YouTube thất bại.');
    }
    if (params.get('youtube') === 'connected') {
      setYouTubeError('');
    }
    if (params.has('tiktok') || params.has('youtube')) {
      params.delete('tiktok');
      params.delete('youtube');
      params.delete('message');
      const nextQuery = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`);
    }
    load().catch(console.error);
    loadFacebookPages();
    loadYouTubeAccounts();
    const timer = setInterval(() => load().catch(console.error), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const preferredChannelId = selectedBrand.channels?.youtube?.channelId;
    if (preferredChannelId && youtubeAccounts.some((account) => account.channelId === preferredChannelId)) {
      setYouTubeChannelId(preferredChannelId);
    }
  }, [selectedBrandId, youtubeAccounts]);

  async function connectTikTok() {
    setTikTokConnecting(true);
    setTikTokError('');
    try {
      const response = await fetch(`${api}/tiktok/auth-url`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      window.location.assign(data.url);
    } catch (error) {
      setTikTokError(error.message || 'Không bắt đầu được kết nối TikTok.');
      setTikTokConnecting(false);
    }
  }

  async function connectYouTube() {
    setYouTubeConnecting(true);
    setYouTubeError('');
    try {
      const response = await fetch(`${api}/youtube/auth-url`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      window.location.assign(data.url);
    } catch (error) {
      setYouTubeError(error.message || 'Không bắt đầu được kết nối YouTube.');
      setYouTubeConnecting(false);
    }
  }

  async function removeYouTubeAccount() {
    if (!selectedYouTubeAccount?.removable) return;
    setYouTubeError('');
    try {
      const response = await fetch(`${api}/youtube/accounts/${encodeURIComponent(selectedYouTubeAccount.channelId)}/disconnect`, {
        method: 'POST'
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setYouTubeAccounts(data.accounts || []);
      setYouTubeChannelId(data.defaultChannelId || data.accounts?.[0]?.channelId || '');
      await load();
    } catch (error) {
      setYouTubeError(error.message || 'Không thể ngắt kết nối kênh YouTube.');
    }
  }

  async function generate() {
    setBusy(true);
    setAiError('');
    setAiNotice('');
    try {
      const res = await fetch(`${api}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, platforms: selected })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setDraft(data);
      setAiNotice(data.warning || '');
      setManual((current) => ({
        ...current,
        title: data.title || current.title,
        content: data.corePost || current.content,
        hashtags: data.hashtags?.join(' ') || current.hashtags
      }));
    } catch (error) {
      setDraft(null);
      setAiNotice('');
      setAiError(error.message || 'Không tạo được nội dung bằng AI.');
    } finally {
      setBusy(false);
    }
  }

  async function uploadMedia(file) {
    if (!file) return;
    setUploading(true);
    setUploadError('');
    const youtubeMeta = await classifyYouTubeVideo(file);

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch(`${api}/uploads`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dataUrl: reader.result, name: file.name })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setManual((current) => ({
          ...current,
          mediaUrl: data.mediaUrl,
          mediaName: file.name,
          mediaAttribution: null,
          youtubeFormat: youtubeMeta.format,
          youtubeFormatLabel: youtubeMeta.label
        }));
      } catch (error) {
        setUploadError(error.message || 'Không tải được ảnh lên.');
      } finally {
        setUploading(false);
      }
    };
    reader.onerror = () => {
      setUploadError('Không đọc được file ảnh.');
      setUploading(false);
    };
    reader.readAsDataURL(file);
  }

  async function searchVideos() {
    const query = videoQuery.trim() || form.topic.trim();
    if (!query) {
      setVideoSearchError('Hãy nhập chủ đề để tìm video.');
      return;
    }
    setVideoSearching(true);
    setVideoSearchError('');
    try {
      const orientation = videoOrientation === 'auto'
        ? (selected.includes('tiktok') ? 'vertical' : 'any')
        : videoOrientation;
      const params = new URLSearchParams({ q: query, orientation });
      const res = await fetch(`${api}/media/search?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setVideoResults(data.videos || []);
      if (!data.videos?.length) setVideoSearchError('Chưa tìm thấy video phù hợp. Hãy thử từ khóa ngắn hơn hoặc bằng tiếng Anh.');
    } catch (error) {
      setVideoResults([]);
      setVideoSearchError(error.message || 'Không tìm được video.');
    } finally {
      setVideoSearching(false);
    }
  }

  async function importVideo(video) {
    setImportingVideoId(video.id);
    setVideoSearchError('');
    try {
      const res = await fetch(`${api}/media/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(video)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const isShort = video.height >= video.width && video.duration > 0 && video.duration <= 180;
      setManual((current) => ({
        ...current,
        mediaUrl: data.mediaUrl,
        mediaName: data.fileName,
        mediaAttribution: data.attribution,
        youtubeFormat: isShort ? 'short' : 'video',
        youtubeFormatLabel: `${isShort ? 'Short' : 'Video'} từ Wikimedia (${Math.round(video.duration || 0)}s, ${video.width}x${video.height})`
      }));
    } catch (error) {
      setVideoSearchError(error.message || 'Không nhập được video.');
    } finally {
      setImportingVideoId('');
    }
  }

  async function searchOfficialVideos() {
    if (!officialChannelUrl.trim()) {
      setOfficialError('Hãy nhập URL kênh YouTube chính thức của brand.');
      return;
    }
    setOfficialSearching(true);
    setOfficialError('');
    try {
      const params = new URLSearchParams({ channel: officialChannelUrl.trim() });
      if (officialVideoQuery.trim()) params.set('q', officialVideoQuery.trim());
      const res = await fetch(`${api}/youtube/official-videos?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setOfficialChannel(data.channel || null);
      setOfficialVideos(data.videos || []);
      if (!data.videos?.length) {
        setOfficialError('Kênh hợp lệ nhưng chưa có video công khai phù hợp từ khóa.');
      }
    } catch (error) {
      setOfficialChannel(null);
      setOfficialVideos([]);
      setOfficialError(error.message || 'Không lấy được video từ kênh chính thức.');
    } finally {
      setOfficialSearching(false);
    }
  }

  function selectOfficialVideo(video) {
    const attribution = {
      author: video.channelTitle,
      license: 'Nguồn kênh YouTube chính thức do người dùng xác nhận',
      licenseUrl: '',
      sourcePage: video.sourcePage,
      creditLine: `YouTube: ${video.channelTitle} - ${video.title}`
    };
    setOfficialReference(video);
    setManual((current) => ({
      ...current,
      mediaAttribution: attribution,
      youtubeFormat: video.duration > 0 && video.duration <= 180 ? 'short' : current.youtubeFormat,
      youtubeFormatLabel: `Nguồn chính thức: ${video.channelTitle}`
    }));
  }

  function removeMedia() {
    setManual((current) => ({
      ...current,
      mediaUrl: '',
      mediaName: '',
      mediaAttribution: null,
      youtubeFormat: 'video',
      youtubeFormatLabel: ''
    }));
  }

  async function saveDraft() {
    if (!canSave) return;
    const res = await fetch(`${api}/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: activeTitle,
        content: activeCoreContent,
        hashtags: activeTags,
        variants: draft?.variants || {},
        platforms: selected,
        brandId: selectedBrand.id,
        brandName: selectedBrand.name,
        facebookPageId: needsFacebookPage ? facebookPageId : '',
        facebookPageName: needsFacebookPage ? selectedFacebookPage?.name || '' : '',
        youtubeChannelId: needsYouTubeChannel ? youtubeChannelId : '',
        youtubeChannelName: needsYouTubeChannel ? selectedYouTubeAccount?.title || '' : '',
        mediaUrl: manual.mediaUrl,
        mediaAttribution: manual.mediaAttribution,
        youtubeFormat: manual.youtubeFormat,
        scheduleAt: manual.scheduleAt ? new Date(manual.scheduleAt).toISOString() : null
      })
    });
    const post = await res.json();
    setPosts([post, ...posts]);
    setDraft(null);
  }

  async function publish(id, dryRun = true) {
    const res = await fetch(`${api}/posts/${id}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dryRun })
    });
    const updated = await res.json();
    setPosts(posts.map((item) => (item.id === id ? updated : item)));
  }

  function togglePlatform(id) {
    setDraft(null);
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  return (
    <>
      <a className="skip-link" href="#main-content">Chuyển đến nội dung chính</a>
      <main className="shell">
      <aside className="sidebar" aria-label="Điều hướng quản trị">
        <div className="brand">
          <span className="brand-mark"><Sparkles size={19} /></span>
          <span className="brand-copy">
            <strong>LMS Social</strong>
            <small>Social Workspace</small>
          </span>
        </div>

        <nav className="nav-list" aria-label="Chức năng chính">
          <span className="nav-heading">Không gian làm việc</span>
          <button type="button" className={activeView === 'overview' ? 'nav active' : 'nav'} aria-current={activeView === 'overview' ? 'page' : undefined} onClick={() => setActiveView('overview')}><BarChart3 size={17} /><span>Tổng quan</span><ChevronRight className="nav-arrow" size={15} /></button>
          <button type="button" className={activeView === 'brands' ? 'nav active' : 'nav'} aria-current={activeView === 'brands' ? 'page' : undefined} onClick={() => setActiveView('brands')}><Radio size={17} /><span>Thương hiệu</span><ChevronRight className="nav-arrow" size={15} /></button>
          <button type="button" className="nav"><Link2 size={17} /><span>Tài khoản mạng xã hội</span><ChevronRight className="nav-arrow" size={15} /></button>
          <button type="button" className="nav"><FileText size={17} /><span>Nội dung</span><ChevronRight className="nav-arrow" size={15} /></button>
          <button type="button" className="nav"><CalendarClock size={17} /><span>Lịch đăng</span><ChevronRight className="nav-arrow" size={15} /></button>
          <button type="button" className="nav"><Bot size={17} /><span>AI Writer</span><ChevronRight className="nav-arrow" size={15} /></button>
          <button type="button" className="nav"><CheckCircle2 size={17} /><span>Phê duyệt</span><ChevronRight className="nav-arrow" size={15} /></button>
          <button type="button" className="nav"><Settings size={17} /><span>Cài đặt</span><ChevronRight className="nav-arrow" size={15} /></button>
        </nav>

        <div className="sidebar-card">
          <div className="sidebar-card-head">
            <span className="sidebar-label">Trạng thái hệ thống</span>
            <span className="live-dot" aria-hidden="true" />
          </div>
          <div className="sidebar-progress"><span style={{ width: `${(readyChannels / totalChannels) * 100}%` }} /></div>
          <strong>{readyChannels}/{totalChannels} kênh sẵn sàng</strong>
          <small>Hệ thống tự đồng bộ trạng thái mỗi 30 giây.</small>
        </div>
      </aside>

      <section className={activeView === 'brands' ? 'workspace show-brands' : 'workspace'} id="main-content" aria-labelledby="page-title">
        <header className="topbar">
          <div>
            <h1 id="page-title">{activeView === 'brands' ? 'Thương hiệu' : 'Tổng quan'}</h1>
            <p>{activeView === 'brands' ? 'Quản lý thương hiệu và các kênh mạng xã hội liên kết.' : 'Quản lý nội dung và hiệu quả các kênh mạng xã hội.'}</p>
          </div>
          <div className="top-actions">
            <label className="global-search">
              <Search size={16} />
              <input placeholder="Tìm kiếm..." aria-label="Tìm kiếm" />
              <kbd>⌘ K</kbd>
            </label>
            <button type="button" className="top-icon" aria-label="Quà tặng"><Gift size={17} /></button>
            <button type="button" className="top-icon has-alert" aria-label="Thông báo"><Bell size={17} /></button>
            <span className="profile" aria-label="Tài khoản quản trị">SA</span>
            <span className="profile-copy"><strong>Admin</strong><small>Owner</small></span>
          </div>
        </header>

        <section className="brand-workspace" aria-label="Quản lý thương hiệu">
          <div className="brand-page-head">
            <div>
              <span className="section-kicker">Không gian thương hiệu</span>
              <h2>Chọn thương hiệu</h2>
              <p>Mỗi thương hiệu được gán một bộ kênh Facebook, Instagram, Threads, TikTok và YouTube.</p>
            </div>
            <span className="brand-total">{brands.length} thương hiệu</span>
          </div>

          <div className="brand-picker">
            {brands.map((brand) => (
              <button
                type="button"
                className={brand.id === selectedBrandId ? 'brand-option selected' : 'brand-option'}
                key={brand.id}
                onClick={() => setSelectedBrandId(brand.id)}
                style={{ '--brand-card-color': brand.color }}
              >
                <span className="brand-avatar">{brand.initials}</span>
                <span className="brand-option-copy">
                  <strong>{brand.name}</strong>
                  <small>5 kênh mạng xã hội</small>
                </span>
                <CheckCircle2 className="brand-check" size={18} />
              </button>
            ))}
          </div>

          <article className="brand-detail" style={{ '--brand-card-color': selectedBrand.color }}>
            <header className="brand-detail-head">
              <span className="brand-avatar large">{selectedBrand.initials}</span>
              <div>
                <span>Thương hiệu đang chọn</span>
                <h2>{selectedBrand.name}</h2>
                <p>{selectedBrand.description}</p>
              </div>
              <button type="button" className="brand-settings"><Settings size={16} /> Cài đặt thương hiệu</button>
            </header>

            <div className="brand-channel-heading">
              <div><strong>Kênh mạng xã hội</strong><small>5 kênh được gán cho {selectedBrand.name}</small></div>
              <span>{readyChannels}/{totalChannels} kênh sẵn sàng</span>
            </div>

            <div className="brand-channels">
              {Object.entries(platformMeta).map(([id, meta]) => {
                const Icon = meta.icon;
                const assignedChannel = selectedBrand.channels?.[id];
                const channelReady = id === 'youtube' && assignedChannel
                  ? youtubeAccounts.some((account) => account.channelId === assignedChannel.channelId)
                  : health?.channels?.find((channel) => channel.id === id)?.enabled;
                return (
                  <article className="brand-channel-card" key={`${selectedBrand.id}-${id}`} style={{ '--channel-color': meta.color }}>
                    <span className="brand-channel-icon" data-platform={id}><Icon size={20} /></span>
                    <div>
                      <strong>{meta.label}</strong>
                      <small title={assignedChannel?.url || ''}>
                        {assignedChannel ? `${assignedChannel.title} · ${assignedChannel.handle}` : selectedBrand.name}
                      </small>
                    </div>
                    <span className={channelReady ? 'channel-state ready' : 'channel-state todo'}>
                      <i /> {channelReady ? 'Đã liên kết' : assignedChannel ? 'Chờ cấp quyền' : 'Cần token'}
                    </span>
                  </article>
                );
              })}
            </div>
          </article>
        </section>

        <section className="dashboard-toolbar" aria-label="Bộ lọc tổng quan">
          <button type="button" className="date-filter"><CalendarClock size={16} /> 7 ngày qua <span>12/05/2024 - 18/05/2024</span></button>
          <span className={health?.openai ? 'status-pill ok' : 'status-pill warn'}>
            <CheckCircle2 size={15} />
            {health?.openai ? 'AI đã kết nối' : 'Chưa kết nối AI'}
          </span>
        </section>

        <section className="stats" aria-label="Tổng quan">
          {metricMeta.map((metric) => {
            const Icon = metric.icon;
            const publishedCount = posts.filter((post) => post.status === 'published').length;
            const value = metric.id === 'queue' ? posts.length : metric.id === 'platforms' ? selected.length : metric.id === 'success' ? publishedCount : readyChannels;
            const helper = metric.id === 'queue' ? 'Đang chờ xuất bản' : metric.id === 'platforms' ? `Trên ${totalChannels} nền tảng` : metric.id === 'success' ? 'Trong 7 ngày gần đây' : `${totalChannels - readyChannels} kết nối cần thiết lập`;
            return (
              <article className={`metric ${metric.tone}`} key={metric.id}>
                <span className="metric-icon"><Icon size={19} /></span>
                <div className="metric-copy">
                  <span>{metric.label}</span>
                  <strong>{value}</strong>
                  <small>{helper}</small>
                </div>
              </article>
            );
          })}
        </section>

        <section className="main-grid" aria-label="Soạn và xem trước bài đăng">
          <div className="composer">
            <div className="section-title">
              <div>
                <span className="section-kicker">Nội dung mới</span>
                <h2>Soạn bài đăng</h2>
                <p>Cung cấp brief cho AI hoặc viết nội dung theo cách của bạn.</p>
              </div>
              <button type="button" className="primary" onClick={generate} disabled={busy || selected.length === 0}>
                {busy ? <Loader2 className="spin" size={17} /> : <Sparkles size={17} />}
                {busy ? 'Đang viết' : 'Viết bằng AI'}
              </button>
            </div>

            <div className="ai-brief">
              <div className="subsection-head">
                <span className="subsection-icon"><WandSparkles size={17} /></span>
                <div><strong>Brief cho AI</strong><small>AI sẽ dựa trên thông tin này để tạo bản nháp.</small></div>
              </div>
              <label>
                Chủ đề AI
                <textarea value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="Bạn muốn chia sẻ điều gì?" />
              </label>
              <div className="two">
                <label>
                  Giọng văn
                  <input value={form.tone} onChange={(e) => setForm({ ...form, tone: e.target.value })} />
                </label>
                <label>
                  Đối tượng
                  <input value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })} />
                </label>
              </div>
              <label>
                Kêu gọi hành động
                <input value={form.callToAction} onChange={(e) => setForm({ ...form, callToAction: e.target.value })} />
              </label>
            </div>

            <div className="manual-box">
              <div className="subsection-head">
                <span className="subsection-icon neutral"><FileText size={17} /></span>
                <div><strong>Nội dung bài đăng</strong><small>Tinh chỉnh nội dung trước khi xuất bản.</small></div>
              </div>
              <label>
                Tiêu đề
                <input value={manual.title} onChange={(e) => {
                  setDraft(null);
                  setManual({ ...manual, title: e.target.value });
                }} />
              </label>
              <label>
                Nội dung bài đăng
                <textarea className="post-textarea" value={manual.content} onChange={(e) => {
                  setDraft(null);
                  setManual({ ...manual, content: e.target.value });
                }} placeholder="Nhập nội dung muốn đăng tại đây..." />
              </label>
              <label>
                Hashtag
                <input value={manual.hashtags} onChange={(e) => {
                  setDraft(null);
                  setManual({ ...manual, hashtags: e.target.value });
                }} placeholder="#khuyenmai #sanpham" />
              </label>
              <label>
                Thời gian đăng
                <input type="datetime-local" value={manual.scheduleAt} onChange={(e) => setManual({ ...manual, scheduleAt: e.target.value })} />
              </label>

              <div className="media-workspace">
                <div className="media-workspace-head">
                  <div>
                    <span className="section-kicker">Bước 2</span>
                    <strong>Thêm ảnh hoặc video</strong>
                    <small>Chọn một nguồn media cho bài đăng.</small>
                  </div>
                  <div className="media-tabs" role="tablist" aria-label="Nguồn media">
                    <button type="button" role="tab" aria-selected={mediaMode === 'search'} className={mediaMode === 'search' ? 'active' : ''} onClick={() => setMediaMode('search')}>
                      <Search size={15} /> Kho video
                    </button>
                    <button type="button" role="tab" aria-selected={mediaMode === 'upload'} className={mediaMode === 'upload' ? 'active' : ''} onClick={() => setMediaMode('upload')}>
                      <ImagePlus size={15} /> Tải từ máy
                    </button>
                    <button type="button" role="tab" aria-selected={mediaMode === 'official'} className={mediaMode === 'official' ? 'active' : ''} onClick={() => setMediaMode('official')}>
                      <Youtube size={15} /> Kênh chính thức
                    </button>
                  </div>
                </div>

                {manual.mediaUrl && (
                  <div className="selected-media">
                    {isVideo(manual.mediaUrl)
                      ? <video src={mediaSrc(manual.mediaUrl)} controls preload="metadata" />
                      : <img src={mediaSrc(manual.mediaUrl)} alt="Media đã chọn" />}
                    <div>
                      <span className="selected-label"><CheckCircle2 size={14} /> Media đã chọn</span>
                      <strong>{manual.mediaName}</strong>
                      <small>{manual.youtubeFormatLabel || 'Sẵn sàng gắn vào bài đăng'}</small>
                    </div>
                    <button type="button" className="remove-media" onClick={removeMedia} aria-label="Bỏ media đã chọn"><X size={17} /></button>
                  </div>
                )}

                {mediaMode === 'upload' && (
                  <div className="upload-panel">
                    <label className="file-picker">
                      <input type="file" accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,video/mp4,video/quicktime,video/webm,video/x-msvideo" onChange={(e) => uploadMedia(e.target.files?.[0])} />
                      {uploading ? <Loader2 className="spin" size={22} /> : <ImagePlus size={22} />}
                      <strong>{uploading ? 'Đang tải media...' : 'Chọn ảnh hoặc video từ máy'}</strong>
                      <small>PNG, JPG, WebP, GIF, MP4, MOV hoặc WebM</small>
                    </label>
                    {uploadError && <p className="field-error">{uploadError}</p>}
                  </div>
                )}

                {mediaMode === 'official' && (
                  <div className="official-video-finder">
                    <div className="official-search-grid">
                      <label>
                        URL kênh chính thức
                        <input
                          value={officialChannelUrl}
                          onChange={(event) => setOfficialChannelUrl(event.target.value)}
                          placeholder="https://www.youtube.com/@brand"
                        />
                      </label>
                      <label>
                        Lọc video quảng cáo
                        <input
                          value={officialVideoQuery}
                          onChange={(event) => setOfficialVideoQuery(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              searchOfficialVideos();
                            }
                          }}
                          placeholder="TVC, campaign, sản phẩm..."
                        />
                      </label>
                      <button type="button" className="secondary" onClick={searchOfficialVideos} disabled={officialSearching}>
                        {officialSearching ? <Loader2 className="spin" size={16} /> : <Search size={16} />}
                        {officialSearching ? 'Đang lấy' : 'Lấy video'}
                      </button>
                    </div>
                    <p className="media-source-note">Chỉ lấy metadata, thumbnail và link video công khai. Để đăng lại, hãy tải file được brand cấp quyền lên từ máy.</p>
                    {officialError && <p className="field-error">{officialError}</p>}
                    {officialReference && (
                      <div className="official-reference">
                        <CheckCircle2 size={16} />
                        <span>Đã chọn nguồn: <strong>{officialReference.title}</strong></span>
                        <button type="button" onClick={() => setMediaMode('upload')}>Tải file được cấp quyền</button>
                      </div>
                    )}
                    {officialChannel && (
                      <div className="official-channel-card">
                        {officialChannel.thumbnailUrl && <img src={officialChannel.thumbnailUrl} alt="" />}
                        <div><strong>{officialChannel.title}</strong><small>{formatCompactNumber(officialChannel.subscriberCount)} người đăng ký</small></div>
                        <a href={officialChannel.sourcePage} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Xem kênh</a>
                      </div>
                    )}
                    {officialVideos.length > 0 && (
                      <div className="video-results official-video-results">
                        {officialVideos.map((video) => (
                          <article className="video-result official-video-result" key={video.id}>
                            <a className="video-frame official-thumbnail" href={video.sourcePage} target="_blank" rel="noreferrer">
                              <img src={video.thumbnailUrl} alt={video.title} />
                              <span className="official-play"><Play size={22} fill="currentColor" /></span>
                              <span className="duration-badge">{formatDuration(video.duration)}</span>
                            </a>
                            <div className="video-result-copy">
                              <strong title={video.title}>{video.title}</strong>
                              <small>{formatPublished(video.publishedAt)} · {formatCompactNumber(video.viewCount)} lượt xem</small>
                              <small>{video.channelTitle}</small>
                            </div>
                            <div className="video-result-actions">
                              <a href={video.sourcePage} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Video gốc</a>
                              <button type="button" onClick={() => selectOfficialVideo(video)}>
                                <CheckCircle2 size={15} /> Chọn làm nguồn
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {mediaMode === 'search' && (
                  <div className="video-finder">
                    <div className="video-search-row">
                      <div className="search-input-wrap">
                        <Search size={17} />
                        <input
                          value={videoQuery}
                          onChange={(event) => setVideoQuery(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              searchVideos();
                            }
                          }}
                          placeholder={form.topic || 'Ví dụ: cà phê, du lịch biển...'}
                        />
                      </div>
                      <select value={videoOrientation} onChange={(event) => setVideoOrientation(event.target.value)} aria-label="Hướng video">
                        <option value="auto">Tự động</option>
                        <option value="vertical">Video dọc</option>
                        <option value="horizontal">Video ngang</option>
                        <option value="any">Tất cả</option>
                      </select>
                      <button type="button" className="secondary" onClick={searchVideos} disabled={videoSearching}>
                        {videoSearching ? <Loader2 className="spin" size={16} /> : <Search size={16} />}
                        {videoSearching ? 'Đang tìm' : 'Tìm video'}
                      </button>
                    </div>
                    <p className="media-source-note">Video giấy phép mở từ Wikimedia Commons · Không cần API key</p>
                    {videoSearchError && <p className="field-error">{videoSearchError}</p>}
                    {videoResults.length > 0 && (
                      <>
                        <div className="result-summary"><strong>{videoResults.length} video phù hợp</strong><span>Sắp xếp theo độ liên quan</span></div>
                        <div className="video-results">
                          {videoResults.map((video) => (
                            <article className="video-result" key={video.id}>
                              <div className="video-frame">
                                <video controls preload="none" poster={video.thumbnailUrl} src={video.url}>
                                  Trình duyệt không hỗ trợ xem trước video.
                                </video>
                                <span className="duration-badge">{Math.round(video.duration || 0)}s</span>
                                <span className="orientation-badge">{video.height >= video.width ? 'Dọc' : 'Ngang'}</span>
                              </div>
                              <div className="video-result-copy">
                                <strong title={video.title}>{video.title}</strong>
                                <small>{video.width}×{video.height} · {formatBytes(video.size)}</small>
                                <small>{video.author} · {video.license}</small>
                              </div>
                              <div className="video-result-actions">
                                <a href={video.sourcePage} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Nguồn</a>
                                <button type="button" onClick={() => importVideo(video)} disabled={Boolean(importingVideoId)}>
                                  {importingVideoId === video.id ? <Loader2 className="spin" size={15} /> : <Download size={15} />}
                                  {importingVideoId === video.id ? 'Đang nhập' : 'Chọn video'}
                                </button>
                              </div>
                            </article>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {manual.mediaAttribution && (
                  <div className="media-credit">
                    <CheckCircle2 size={15} />
                    <span>Đã lưu ghi nguồn: {manual.mediaAttribution.creditLine}</span>
                  </div>
                )}
              </div>
              {manual.mediaUrl && isVideo(manual.mediaUrl) && (
                <label>
                  YouTube format
                  <select value={manual.youtubeFormat} onChange={(e) => setManual({ ...manual, youtubeFormat: e.target.value })}>
                    <option value="short">Short</option>
                    <option value="video">Video thường</option>
                  </select>
                  {manual.youtubeFormatLabel && <small>{manual.youtubeFormatLabel}</small>}
                </label>
              )}
            </div>

            <div className="platforms" aria-label="Chọn nền tảng">
              <div className="platform-heading">
                <strong>Kênh phân phối</strong>
                <span>Chọn ít nhất một nền tảng</span>
              </div>
              {Object.entries(platformMeta).map(([id, meta]) => {
                const Icon = meta.icon;
                const channelReady = health?.channels?.find((channel) => channel.id === id)?.enabled;
                return (
                  <button
                    key={id}
                    type="button"
                    className={selected.includes(id) ? 'platform selected' : 'platform'}
                    data-platform={id}
                    onClick={() => togglePlatform(id)}
                    disabled={health && !channelReady}
                    style={{ '--platform-color': meta.color }}
                    aria-pressed={selected.includes(id)}
                    title={channelReady ? `Soạn nội dung cho ${meta.label}` : `${meta.label} chưa có token`}
                  >
                    <Icon size={16} />
                    {meta.label}{health && !channelReady ? ' · Chưa có token' : ''}
                  </button>
                );
              })}
              {needsFacebookPage && (
                <div className="page-selector">
                  <span className="page-selector-icon"><Facebook size={18} /></span>
                  <label>
                    Page Facebook sẽ đăng
                    <select
                      value={facebookPageId}
                      onChange={(event) => setFacebookPageId(event.target.value)}
                      disabled={facebookPagesLoading || facebookPages.length === 0}
                    >
                      {facebookPagesLoading && <option value="">Đang tải danh sách Page...</option>}
                      {!facebookPagesLoading && facebookPages.length === 0 && <option value="">Không tìm thấy Page</option>}
                      {facebookPages.map((page) => (
                        <option value={page.id} key={page.id}>{page.name} · {page.id}</option>
                      ))}
                    </select>
                  </label>
                  <button type="button" className="refresh-pages" onClick={loadFacebookPages} disabled={facebookPagesLoading}>
                    {facebookPagesLoading ? <Loader2 className="spin" size={15} /> : <Radio size={15} />}
                    Làm mới
                  </button>
                  {facebookPageError && <small className="page-selector-error">{facebookPageError}</small>}
                </div>
              )}
              {needsYouTubeChannel && (
                <div className="page-selector youtube-selector">
                  <span className="page-selector-icon"><Youtube size={18} /></span>
                  <label>
                    Kênh YouTube sẽ đăng
                    <select
                      value={youtubeChannelId}
                      onChange={(event) => setYouTubeChannelId(event.target.value)}
                      disabled={youtubeAccountsLoading || youtubeAccounts.length === 0}
                    >
                      {youtubeAccountsLoading && <option value="">Đang tải danh sách kênh...</option>}
                      {!youtubeAccountsLoading && youtubeAccounts.length === 0 && <option value="">Chưa kết nối kênh YouTube</option>}
                      {youtubeAccounts.map((account) => (
                        <option value={account.channelId} key={account.channelId}>{account.title} · {account.channelId}</option>
                      ))}
                    </select>
                  </label>
                  <button type="button" className="refresh-pages" onClick={connectYouTube} disabled={youtubeConnecting}>
                    {youtubeConnecting ? <Loader2 className="spin" size={15} /> : <Plus size={15} />}
                    Thêm kênh
                  </button>
                  {selectedYouTubeAccount?.removable && (
                    <button type="button" className="refresh-pages" onClick={removeYouTubeAccount}>
                      <X size={15} /> Gỡ kênh
                    </button>
                  )}
                  {youtubeError && <small className="page-selector-error">{youtubeError}</small>}
                </div>
              )}
            </div>
          </div>

          <aside className="right-rail">
            <div className="panel">
              <div className="section-title compact">
                <div><span className="section-kicker">Kết nối</span><h2>Tích hợp kênh</h2></div>
                <span className="connection-count">{readyChannels}/{totalChannels}</span>
              </div>
              {health?.channels?.map((channel) => (
                <div className="channel" key={channel.id}>
                  <span className="channel-name">
                    <span className="channel-icon" data-platform={channel.id} style={{ '--channel-color': platformMeta[channel.id]?.color }}>
                      {React.createElement(platformMeta[channel.id]?.icon || Link2, { size: 16 })}
                    </span>
                    {channel.name}
                  </span>
                  {channel.id === 'youtube' ? (
                    <button type="button" className="channel-connect" onClick={connectYouTube} disabled={youtubeConnecting}>
                      {youtubeConnecting ? <Loader2 className="spin" size={13} /> : <Plus size={13} />}
                      {channel.configured ? `Thêm kênh${channel.accountCount ? ` (${channel.accountCount})` : ''}` : 'Cấu hình OAuth'}
                    </button>
                  ) : channel.id === 'tiktok' && !channel.enabled ? (
                    <button type="button" className="channel-connect" onClick={connectTikTok} disabled={tiktokConnecting}>
                      {tiktokConnecting ? <Loader2 className="spin" size={13} /> : <ExternalLink size={13} />}
                      {channel.configured ? 'Kết nối' : 'Cấu hình API'}
                    </button>
                  ) : (
                    <strong className={channel.enabled ? 'ready' : 'todo'}><span />{channel.enabled ? 'Hoạt động' : 'Cần token'}</strong>
                  )}
                </div>
              ))}
              {tiktokError && <p className="channel-error">{tiktokError}</p>}
              {youtubeError && <p className="channel-error">{youtubeError}</p>}
            </div>

            <div className="preview">
              <div className="preview-head">
                <div><span className="section-kicker">Xem trước</span><h2>Bản xem trước</h2></div>
                <span className="status-pill neutral">Live</span>
              </div>
              {busy && <div className="loading"><Loader2 className="spin" /> AI đang tạo nội dung...</div>}
              {!busy && aiError && (
                <div className="error-box">
                  <h3>Không tạo được nội dung AI</h3>
                  <p>{aiError}</p>
                  <small>Bạn vẫn có thể nhập bài thủ công, tải ảnh và bấm “Lưu vào queue”.</small>
                </div>
              )}
              {!busy && aiNotice && (
                <div className="ai-notice">
                  <strong>Bản nháp dự phòng</strong>
                  <p>{aiNotice}</p>
                </div>
              )}
              {!busy && !activeContent && !aiError && <p className="empty-copy">Nhập nội dung thủ công hoặc bấm “Viết bằng AI”.</p>}
              {!busy && activeContent && (
                <article className="social-preview">
                  <div className="social-author">
                    <span className="social-avatar">SA</span>
                    <div><strong>Social Admin</strong><small>Vừa xong · Công khai</small></div>
                  </div>
                  {manual.mediaUrl && (
                    isVideo(manual.mediaUrl)
                      ? <video className="media-preview" src={mediaSrc(manual.mediaUrl)} controls preload="metadata" />
                      : <img className="media-preview" src={mediaSrc(manual.mediaUrl)} alt="Ảnh bài đăng" />
                  )}
                  <h3>{activeTitle}</h3>
                  {draft?.variants && selected.length > 1 && (
                    <label className="preview-channel-select">
                      Xem phiên bản
                      <select value={activePreviewPlatform} onChange={(event) => setPreviewPlatform(event.target.value)}>
                        {selected.map((id) => <option value={id} key={id}>{platformMeta[id]?.label || id}</option>)}
                      </select>
                    </label>
                  )}
                  {activePreviewPlatform && <small className="preview-platform">Bản tối ưu cho {platformMeta[activePreviewPlatform]?.label}</small>}
                  <p>{activeContent}</p>
                  {manual.scheduleAt && <div className="schedule-note"><CalendarClock size={15} /> Đặt lịch: {formatSchedule(manual.scheduleAt)}</div>}
                  <div className="tags">{activeTags.map((tag) => <span key={tag}>{tag}</span>)}</div>
                  <button type="button" className="secondary" onClick={saveDraft} disabled={!canSave}>
                    <Plus size={16} /> {manual.scheduleAt ? 'Lưu lịch đăng' : 'Lưu vào queue'}
                  </button>
                </article>
              )}
            </div>
          </aside>
        </section>

        <section className="queue facebook-queue" aria-labelledby="queue-title">
          <div className="facebook-queue-head">
            <div className="facebook-queue-heading">
              <span className="facebook-queue-mark"><Facebook size={20} fill="currentColor" /></span>
              <div>
                <span className="section-kicker">Trung tâm nội dung</span>
                <h2 id="queue-title">Hàng đợi bài đăng</h2>
                <p>Xem trước, kiểm tra và xuất bản nội dung như trên Facebook.</p>
              </div>
            </div>
            <div className="facebook-queue-count">
              <strong>{posts.length}</strong>
              <span>bài đang quản lý</span>
            </div>
          </div>

          {posts.length === 0 && (
            <div className="empty facebook-empty">
              <span className="facebook-empty-icon"><FileText size={22} /></span>
              <strong>Hàng đợi đang trống</strong>
              <p>Nhập nội dung ở trình soạn thảo và lưu vào hàng đợi để xem trước tại đây.</p>
            </div>
          )}

          <div className="facebook-feed">
            {posts.map((post) => (
              <article key={post.id} className="post facebook-post">
                <div className="facebook-post-head">
                  <span className="facebook-post-avatar">SA</span>
                  <div className="facebook-post-author">
                    <strong>{post.facebookPageName || 'Social Admin'}</strong>
                    <span>
                      {post.scheduleAt
                        ? <><Clock3 size={12} /> {formatSchedule(post.scheduleAt)}</>
                        : <>Sẵn sàng xuất bản</>}
                      <i>·</i><Globe2 size={12} />
                    </span>
                  </div>
                  <span className={`facebook-status is-${post.status || 'draft'}`}>{post.status || 'draft'}</span>
                  <MoreHorizontal className="facebook-more" size={20} aria-hidden="true" />
                </div>

                <div className="facebook-post-copy">
                  <h3>{post.title}</h3>
                  <p>{post.content}</p>
                  <div className="tags facebook-tags">
                    {post.platforms.map((id) => <span key={id}>{platformMeta[id]?.label || id}</span>)}
                  </div>
                </div>

                {post.mediaUrl && (
                  isVideo(post.mediaUrl)
                    ? <video className="post-media facebook-post-media" src={mediaSrc(post.mediaUrl)} controls preload="metadata" />
                    : <img className="post-media facebook-post-media" src={mediaSrc(post.mediaUrl)} alt="Ảnh bài đăng" />
                )}
                {post.mediaAttribution && <small className="post-credit facebook-credit">{post.mediaAttribution.creditLine}</small>}

                <div className="facebook-engagement" aria-hidden="true">
                  <span><ThumbsUp size={15} fill="currentColor" /> Bản xem trước</span>
                  <span>0 bình luận · 0 lượt chia sẻ</span>
                </div>

                <div className="post-actions facebook-actions">
                  <button type="button" className="ghost" onClick={() => publish(post.id, true)}><MessageCircle size={17} /> Test đăng</button>
                  <button type="button" className="publish" onClick={() => publish(post.id, false)}><Share2 size={17} /> Đăng bài ngay</button>
                </div>

                {post.facebookPageName && <div className="post-destination facebook-destination"><Facebook size={14} /> Đích đến: {post.facebookPageName}</div>}
                {post.youtubeChannelName && <div className="post-destination facebook-destination"><Youtube size={14} /> YouTube: {post.youtubeChannelName}</div>}
                <ResultList results={post.results} />
              </article>
            ))}
          </div>
        </section>
      </section>
      </main>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
