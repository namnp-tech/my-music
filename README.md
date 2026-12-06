# 🎵 My Music

Website nghe nhạc kiểu YouTube, chỉ phát những bài hát / video **bạn tự chọn**.

## Tính năng
- Phát video YouTube ngay trên trang, tự chuyển bài khi hết.
- Bài trước / bài tiếp, phát ngẫu nhiên 🔀, lặp lại (cả danh sách / một bài) 🔁.
- Chế độ **Chỉ nghe** (ẩn video).
- Tìm kiếm trong danh sách, xoá bài.
- **Kéo thả để sắp xếp** hàng đợi: nắm biểu tượng `⠿` ở đầu mỗi bài rồi kéo lên/xuống (dùng được cả chuột và màn hình cảm ứng). Hoặc chọn `⠿` rồi bấm `Alt + ↑/↓`. Thứ tự được lưu lại; bấm **Xuất JSON** để đưa thứ tự mới vào `songs.json`.
- Dán link YouTube để thêm bài ngay trên web (lưu trong trình duyệt của bạn).
- Phím tắt: `Space` phát/dừng, `N` bài tiếp, `P` bài trước.

## Thêm bài hát vĩnh viễn (ai mở web cũng thấy)
Sửa file [`songs.json`](songs.json) ngay trên GitHub (bấm biểu tượng ✏️), thêm dòng theo mẫu:

```json
{ "title": "Tên bài hát", "url": "https://www.youtube.com/watch?v=XXXXXXXXXXX" }
```

Các dạng link đều được: `youtube.com/watch?v=...`, `youtu.be/...`, `youtube.com/shorts/...`, `music.youtube.com/watch?v=...`.

> Mẹo: thêm bài trên web bằng ô "Dán link", sau đó bấm **Xuất JSON** để sao chép toàn bộ danh sách rồi dán đè vào `songs.json`.

## Lưu ý
Một số video bị chủ sở hữu chặn phát trên trang khác (embed) — web sẽ báo lỗi và tự chuyển bài.
