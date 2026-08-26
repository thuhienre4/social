# Huong dan dang bai bang Social Admin Publisher

Tai lieu nay huong dan quy trinh tu cau hinh API den tao bai, test payload va bat dang that.

## 1. Chuan bi truoc khi dang

Can co cac thong tin sau trong file `.env`:

```env
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4.1-mini

FACEBOOK_PAGE_ID=100068292254878
FACEBOOK_PAGE_ACCESS_TOKEN=

THREADS_USER_ID=
THREADS_ACCESS_TOKEN=

TIKTOK_ACCESS_TOKEN=
YOUTUBE_ACCESS_TOKEN=
```

Luu y quan trong:

- Token da tung gui trong chat hoac luu cong khai nen thu hoi va tao token moi.
- File `.env` da duoc them vao `.gitignore`, khong commit token len Git.
- Facebook/Threads/TikTok/YouTube deu can OAuth scope, app review hoac quyen publish tuy theo tai khoan va loai ung dung.

## 2. Chay cong cu

Mo terminal tai thu muc `C:\Social` va chay:

```bash
npm run dev
```

Sau do mo:

```text
http://127.0.0.1:5173
```

Backend API chay tai:

```text
http://127.0.0.1:4100
```

## 3. Tao noi dung bang AI

Trong dashboard:

1. Mo tab `AI Composer`.
2. Nhap `Chu de`, vi du: "Khuyen mai cuoi tuan cho khach hang moi".
3. Nhap `Giong van`, vi du: "than thien, chuyen nghiep".
4. Nhap `Doi tuong`, vi du: "khach hang Viet Nam tu 22-40 tuoi".
5. Nhap `Keu goi hanh dong`, vi du: "Nhan tin de nhan tu van".
6. Chon nen tang muon dang: Facebook, Threads, TikTok, YouTube.
7. Bam `Viet bai`.

Neu `OPENAI_API_KEY` dung, app se tao ban nhap gom tieu de, noi dung va hashtag.

Neu OpenAI bi loi quota hoac khong dung duoc, bo qua nut AI va dung muc `Noi dung dang thu cong`.

## 3.1. Dang bai thu cong va tai anh tu may tinh

1. Nhap `Tieu de`.
2. Nhap `Noi dung bai dang`.
3. Nhap hashtag, vi du: `#khuyenmai #sanpham`.
4. Bam `Tai anh tu may tinh` neu muon dinh kem anh.
5. Chon nen tang muon dang.
6. Neu muon hen gio, chon `Thoi gian dang`.
7. Kiem tra khung `Preview`.
8. Bam `Luu vao queue` hoac `Luu lich dang`.

Anh duoc luu trong thu muc `uploads/` cua project va hien lai trong preview/queue.

Khi dang Facebook that, neu bai co anh local, backend se goi endpoint dang anh cua Facebook Page. Cac nen tang khac co the yeu cau public URL, video file hoac quy trinh upload rieng tuy API.

## 3.2. Dat lich dang bai

Tai o `Thoi gian dang`, chon ngay va gio muon dang. Neu thoi gian nam trong tuong lai, bai se duoc luu voi trang thai `scheduled`.

Backend se kiem tra moi 30 giay. Khi den gio, bai se tu dong goi API dang that, tuong duong bam nut `Dang bai`.

Luu y:

- May tinh va server local phai dang mo.
- Token/API cua nen tang phai con hop le tai thoi diem dang.
- Neu tat server qua gio hen, khi mo lai server bai da den han se duoc xu ly trong lan kiem tra tiep theo.

## 4. Luu bai vao queue

Sau khi co ban nhap:

1. Kiem tra lai noi dung trong khung `Preview`.
2. Neu noi dung on, bam `Luu vao queue`.
3. Bai moi se xuat hien trong muc `Queue bai dang`.

Queue giup admin duyet lai truoc khi dang, tranh gui thang noi dung chua kiem tra len Page/kenh that.

## 5. Test truoc khi dang that

Nut `Test dang` hien dang chay o che do `dryRun`.

Che do nay khong dang bai that. No chi tra ve:

- Nen tang se dang.
- Endpoint du kien goi.
- Payload noi dung se gui.
- Loi thieu token hoac cau hinh neu co.

Dung `Test dang` de kiem tra:

- Noi dung co dung khong.
- Hashtag co bi lap khong.
- Kenh da duoc chon dung chua.
- Token va ID da duoc nhan trong backend chua.

## 6. Bat dang that

Sau khi token va quyen API da san sang, mo file `src/App.jsx`, tim doan:

```js
body: JSON.stringify({ dryRun: true })
```

Doi thanh:

```js
body: JSON.stringify({ dryRun: false })
```

Sau do restart server:

```bash
npm run dev
```

Khi do nut `Test dang` se goi adapter dang that trong `server/publishers.js`.

## 7. Luu y rieng tung nen tang

### Facebook Page

Can:

- `FACEBOOK_PAGE_ID`
- `FACEBOOK_PAGE_ACCESS_TOKEN`
- Quyen publish Page tu Meta App Review neu app khong chi dung noi bo.

Adapter hien tai goi Page feed endpoint de tao post text/link.

Khong dung Facebook profile/user ID. Neu gap loi:

```text
(#200) This app is not allowed to publish to other users' timelines.
```

Nghia la token/ID dang tro toi timeline ca nhan hoac app khong co quyen dang Page. Meta Graph API khong cho dang len trang ca nhan bang app. Hay tao/ket noi Facebook Page, lay dung Page ID va Page access token, roi restart server.

### Threads

Can:

- `THREADS_USER_ID`
- `THREADS_ACCESS_TOKEN`

Luong hien tai tao media container dang text, sau do publish container.

### TikTok

Can:

- `TIKTOK_ACCESS_TOKEN`
- App duoc phe duyet Content Posting API.
- Video URL hoac quy trinh upload file hop le neu dang video that.

Mac dinh adapter de `privacy_level: SELF_ONLY` de test an toan. Khi production, can doi theo chinh sach va quyen cua tai khoan.

### YouTube

Can:

- `YOUTUBE_ACCESS_TOKEN`
- OAuth scope upload video.
- File video hoac resumable upload flow.

Adapter hien tai moi tao metadata/payload. De upload video that on dinh, nen bo sung luong upload file hoac resumable upload rieng.

## 8. Xu ly loi thuong gap

### Bao thieu OpenAI key

Kiem tra `.env`:

```env
OPENAI_API_KEY=sk-...
```

Sau khi sua `.env`, phai restart server.

### Facebook bao thieu token

Kiem tra:

```env
FACEBOOK_PAGE_ID=100068292254878
FACEBOOK_PAGE_ACCESS_TOKEN=token_moi
```

Token phai la Page access token hop le, khong phai token da het han hoac da bi thu hoi.

### Bam dang khong thay len page

Kiem tra cac diem sau:

- App co dang o `dryRun: true` khong.
- Token co dung Page khong.
- Page ID co dung khong.
- Meta App co quyen publish can thiet khong.
- API co tra loi trong block ket qua JSON tren dashboard khong.

## 9. Tai lieu chinh thuc nen kiem tra

- OpenAI Responses API: https://developers.openai.com/api/docs/guides/text
- YouTube videos.insert: https://developers.google.com/youtube/v3/docs/videos/insert
- TikTok Content Posting API: https://developers.tiktok.com/doc/content-posting-api-get-started
- Meta Graph API: https://developers.facebook.com/docs/graph-api
