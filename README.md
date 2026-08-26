# Social Admin Publisher

Dashboard admin de tao noi dung bang OpenAI va chuan bi dang len Facebook Page, Threads, TikTok va YouTube.

## Tim video khong can API key

Trong muc soan bai, dung `Tim video cung chu de` de:

- Tim video co giay phep mo tu Wikimedia Commons.
- Xep hang theo tu khoa, thoi luong, dung luong va huong video.
- Xem truoc, chon va tai video ve thu muc `uploads/`.
- Tu dong luu dong ghi nguon/tac gia/giay phep vao bai dang.

Tinh nang nay khong can API key rieng. Hay kiem tra trang nguon cua tung video; noi dung CC BY-SA co the yeu cau ghi tac gia, dan giay phep va chia se ban phai sinh theo cung giay phep.

Huong dan dang bai chi tiet: `HUONG_DAN_DANG_BAI.md`

## Chay local

```bash
npm install
copy .env.example .env
npm run dev
```

Frontend: `http://127.0.0.1:5173`
Backend: `http://127.0.0.1:4100`

## Lay video tu kenh YouTube chinh thuc

Trong buoc them media, chon tab `Kenh chinh thuc`, dan URL dang
`https://www.youtube.com/@brand` hoac `https://www.youtube.com/channel/UC...`,
sau do co the loc theo tu khoa TVC/campaign/san pham.

Tinh nang doc video cong khai can mot trong hai cau hinh:

```env
YOUTUBE_API_KEY=...
```

hoac bo OAuth da co san:

```env
YOUTUBE_ACCESS_TOKEN=...
YOUTUBE_REFRESH_TOKEN=...
YOUTUBE_CLIENT_ID=...
YOUTUBE_CLIENT_SECRET=...
YOUTUBE_REDIRECT_URI=http://127.0.0.1:4100/api/youtube/oauth/callback
YOUTUBE_FRONTEND_URL=http://127.0.0.1:5173
```

## Kết nối nhiều kênh YouTube

1. Trong Google Cloud Console, thêm Authorized redirect URI chính xác:
   `http://127.0.0.1:4100/api/youtube/oauth/callback`.
2. Khởi động app, tại **Tích hợp kênh > YouTube** bấm **Thêm kênh**.
3. Đăng nhập tài khoản sở hữu kênh, chọn đúng hồ sơ YouTube và cấp quyền.
4. Lặp lại với kênh thứ hai. Khi soạn bài, chọn kênh đích trong mục
   **Kênh YouTube sẽ đăng**.

Token của các kênh kết nối qua giao diện được lưu server-side tại
`data/youtube-auth.json` và file này đã được gitignore. Cấu hình token YouTube
cũ trong `.env` vẫn hoạt động như một kênh tương thích ngược.

App chi lay metadata, thumbnail va link nguon tu YouTube Data API; app khong tai
file video tu YouTube. De dang lai, hay dung file do brand cap quyen va tai len tu may.

## Cau hinh API

Them cac bien sau vao `.env`:

```bash
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-4.1-mini
FACEBOOK_PAGE_ID=...
FACEBOOK_PAGE_ACCESS_TOKEN=...
THREADS_USER_ID=...
THREADS_ACCESS_TOKEN=...
TIKTOK_ACCESS_TOKEN=...
YOUTUBE_ACCESS_TOKEN=...
```

Nut "Test dang" hien dang goi backend o che do `dryRun`, nghia la app tao payload va endpoint mau nhung chua dang that. Khi token, OAuth scope, App Review va quota da san sang, doi `dryRun` thanh `false` trong `src/App.jsx` de goi adapter that.

## Luu y trien khai that

- Facebook Page can Page access token va quyen publish duoc phe duyet trong Meta App Review.
- Threads dung luong tao media container roi publish container.
- TikTok Content Posting API thuong yeu cau app review, user authorization va video source hop le.
- YouTube upload video that can OAuth token co scope upload va quy trinh upload file/resumable upload.

## Ket noi TikTok Content Posting API

1. Tao app tai `https://developers.tiktok.com/`.
2. Them **Login Kit** va **Content Posting API** vao app.
3. Dang ky redirect URI public HTTPS:
   `https://YOUR-DOMAIN/api/tiktok/oauth/callback`.
4. Xin scope `user.info.basic` va `video.publish`.
5. Dien vao `.env`:

```bash
TIKTOK_CLIENT_KEY=...
TIKTOK_CLIENT_SECRET=...
TIKTOK_REDIRECT_URI=https://YOUR-DOMAIN/api/tiktok/oauth/callback
TIKTOK_FRONTEND_URL=http://127.0.0.1:5173
TIKTOK_SCOPES=user.info.basic,video.publish
TIKTOK_PRIVACY_LEVEL=SELF_ONLY
```

6. Khoi dong lai API va bam **Ket noi** tai dong TikTok trong giao dien.

Token nguoi dung va refresh token duoc luu server-side tai
`data/tiktok-auth.json` (file nay da duoc gitignore). Adapter dang video dung
`FILE_UPLOAD`, truy van `creator_info` truoc khi khoi tao Direct Post va tu lam
moi access token khi can. Client chua duoc TikTok audit chi nen thu nghiem voi
`SELF_ONLY`; muon dang cong khai can hoan tat audit va UX/consent theo yeu cau
cua TikTok.

Tai lieu chinh thuc nen kiem tra truoc khi dua vao production:

- OpenAI Responses API: https://developers.openai.com/api/docs/guides/text
- YouTube videos.insert: https://developers.google.com/youtube/v3/docs/videos/insert
- TikTok Content Posting API: https://developers.tiktok.com/doc/content-posting-api-get-started
- Meta Graph API: https://developers.facebook.com/docs/graph-api
