# 🎵 My Music

Website nghe nhạc kiểu YouTube, chỉ phát những bài hát / video **bạn tự chọn**.

## Tính năng
- Phát video YouTube ngay trên trang, tự chuyển bài khi hết.
- Bài trước / bài tiếp, phát ngẫu nhiên 🔀, lặp lại (cả danh sách / một bài) 🔁.
- Chế độ **Chỉ nghe** (ẩn video).
- Tìm kiếm trong danh sách, xoá bài.
- **Kéo thả để sắp xếp** hàng đợi: nắm biểu tượng `⠿` ở đầu mỗi bài rồi kéo lên/xuống (dùng được cả chuột và màn hình cảm ứng). Hoặc chọn `⠿` rồi bấm `Alt + ↑/↓`. Thứ tự được lưu lại; bấm **Xuất JSON** để đưa thứ tự mới vào `songs.json`.
- **Danh mục (category)** do bạn tự đặt tên: bấm `＋ Danh mục` để tạo; mở một danh mục để ✎ đổi tên, ◀ ▶ đổi thứ tự, 🗑 xoá (bài trong đó chuyển sang *Chưa phân loại*, không bị xoá).
- **Di chuyển danh mục**: kéo nút danh mục sang trái/phải, hoặc (ở chế độ *Tất cả*) kéo `⠿` trên tiêu đề nhóm lên/xuống – cả nhóm bài đi theo.
- **Kéo bài vào danh mục**: kéo `⠿` của bài rồi thả lên nút danh mục ở trên, hoặc (ở chế độ *Tất cả*) thả vào nhóm của danh mục đó trong danh sách.
- Khi đang mở một danh mục, trình phát chỉ phát các bài trong danh mục đó; bài mới dán link sẽ vào luôn danh mục đang mở.
- Dán link YouTube để thêm bài ngay trên web (lưu trong trình duyệt của bạn).
- Phím tắt: `Space` phát/dừng, `N` bài tiếp, `P` bài trước.

## Thêm bài hát vĩnh viễn (ai mở web cũng thấy)
Sửa file [`songs.json`](songs.json) ngay trên GitHub (bấm biểu tượng ✏️), thêm bài vào mảng `songs` (`category` để trống `""` nếu chưa phân loại):

```json
{
  "categories": ["Nhạc Việt", "Nhạc Âu Mỹ"],
  "songs": [
    { "title": "Tên bài hát", "url": "https://www.youtube.com/watch?v=XXXXXXXXXXX", "category": "Nhạc Việt" }
  ]
}
```

Các dạng link đều được: `youtube.com/watch?v=...`, `youtu.be/...`, `youtube.com/shorts/...`, `music.youtube.com/watch?v=...`.

> Mẹo: thêm bài trên web bằng ô "Dán link", sau đó bấm **Xuất JSON** để sao chép toàn bộ danh sách rồi dán đè vào `songs.json`.

## Đồng bộ giữa máy tính và điện thoại
Mặc định, thay đổi trên web chỉ lưu trong trình duyệt của máy đó (dòng trạng thái màu vàng "Chỉ lưu trên máy này").
Để mọi máy cùng thấy một danh sách, bật đồng bộ một lần trên **mỗi máy bạn dùng để sửa**:

1. Tạo token tại <https://github.com/settings/personal-access-tokens/new>:
   - *Repository access* → **Only select repositories** → chọn `my-music`
   - *Permissions* → **Contents: Read and write**
   - Bấm **Generate token** và sao chép.
2. Trên web, bấm dòng **☁ Chỉ lưu trên máy này – bấm để bật đồng bộ**, dán token.
3. Dòng trạng thái chuyển sang màu xanh **☁ Đã đồng bộ**. Từ đó mỗi thay đổi tự lưu vào `songs.json`.

Máy chỉ để nghe (không sửa) thì không cần token: web luôn đọc bản mới nhất từ GitHub mỗi khi mở trang.
Token chỉ nằm trong trình duyệt của máy bạn, không nằm trong mã nguồn.

## Lưu ý
Một số video bị chủ sở hữu chặn phát trên trang khác (embed) — web sẽ báo lỗi và tự chuyển bài.
