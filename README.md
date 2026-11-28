# AI Wrapper — Vỏ điều khiển AI + Cầu nối máy tính (Mã nguồn mở)

Dự án gồm 2 phần, cả hai đều **mã nguồn mở**, bạn đọc toàn bộ code trước khi chạy:

```
ai-wrapper/
├─ start.py / start.bat / start.sh  → CHẠY CÁI NÀY: tự mở app, không cần làm gì thêm
├─ src/               → Giao diện web PWA (vỏ)
│  ├─ index.html
│  ├─ app.js
│  ├─ manifest.json
│  └─ sw.js
├─ bridge/
│  └─ bridge.py        → Cầu nối hệ thống chạy trên máy bạn (Windows/macOS/Linux)
├─ build.js             → Chỉ sao chép, không ẩn giấu gì
├─ package.json
├─ .github/workflows/build-release.yml  → Tự động đóng gói zip khi push lên GitHub
└─ README.md
```

## 0. Cách nhanh nhất — chạy như một "app" (chỉ cần Python đã cài sẵn)

- **Windows**: bấm đúp `start.bat`
- **macOS / Linux**: mở Terminal, gõ `./start.sh` (hoặc `python3 start.py`)

Script sẽ tự cài 3 thư viện cần thiết (nếu chưa có), tự chạy Cầu nối Hệ thống, và tự mở
giao diện bằng trình duyệt mặc định — bạn không cần gõ lệnh pip hay mở `index.html` thủ công nữa.
Yêu cầu máy đã cài Python 3 (tải tại python.org nếu chưa có).

## 0b. Lấy file thực thi (.exe / binary) không cần cài Python — qua GitHub

Khi bạn đẩy code lên GitHub (xem mục 3), job **"Build App"** trong GitHub Actions sẽ tự động
dùng PyInstaller để đóng gói thành 3 file thực thi độc lập:
- `AI-Wrapper-Windows.zip` → chứa `AI-Wrapper.exe`
- `AI-Wrapper-macOS.zip` → chứa file chạy được trên macOS
- `AI-Wrapper-Linux.zip` → chứa file chạy được trên Linux

Vào tab **Actions** (hoặc **Releases**) của repo sau khi push, tải file zip đúng hệ điều hành của
bạn về, giải nén và chạy trực tiếp — không cần cài Python hay chạy lệnh pip nào nữa. Đây vẫn là
bản dựng công khai từ đúng mã nguồn trong repo, không có bước làm rối hay ẩn giấu nào.

## 1. Chạy giao diện web (thủ công, nếu không dùng start.py)

Mở trực tiếp `src/index.html` bằng trình duyệt (Chrome/Edge/Safari/Firefox) trên PC, Mac, Linux,
Android hoặc iOS. Có thể bấm "Thêm vào màn hình chính" để cài như một app độc lập.

Vào **⚙ Cài đặt API Key** và nhập key cho AI Chính và AI Giám Sát (Anthropic, OpenAI hoặc Gemini).
Key chỉ lưu trong `localStorage` của trình duyệt bạn, không gửi đi đâu khác.

## 2. Chạy Cầu nối Hệ thống (để điều khiển máy tính thật)

```bash
pip install websockets pyautogui pillow
python bridge/bridge.py
```

Bridge chỉ lắng nghe trên `127.0.0.1:8765` (không mở ra Internet). Khi giao diện web mở,
mục "Cầu nối máy tính" ở cột trái sẽ chuyển sang **Online**. Bạn có thể:
- Chụp màn hình qua nút 📷
- Chạy lệnh terminal qua ô nhập lệnh (lệnh nguy hiểm sẽ hỏi xác nhận ngay trong cửa sổ terminal)
- Dùng **Kill Switch** để ngắt kết nối ngay lập tức

### Chế độ Tự động điều khiển máy (cột phải)

Gõ một nhiệm vụ (vd: "mở Notepad và gõ xin chào") rồi bấm **▶ Bắt đầu**. AI Chính sẽ:
chụp màn hình → tự quyết định hành động (click, gõ phím, phím tắt, lệnh terminal) → thực thi qua
bridge → lặp lại cho đến khi xong hoặc tối đa 20 bước. Model cần hỗ trợ xem ảnh (vision) —
dùng Claude, GPT-4o hoặc Gemini đều được.

Mỗi hành động được đánh dấu `risky` sẽ hiện hộp thoại xác nhận trước khi chạy. Bấm **■ Dừng**
hoặc **Kill Switch** để dừng ngay lập tức bất cứ lúc nào.

## 3. Đăng lên GitHub

```bash
git init
git add .
git commit -m "Init AI Wrapper (open source)"
git branch -M main
git remote add origin https://github.com/<ten-ban>/<ten-repo>.git
git push -u origin main
```

Mỗi lần push lên nhánh `main`, GitHub Actions sẽ tự động đóng gói và xuất file
`AI-Wrapper-OpenSource.zip` vào mục **Releases** của repo — ai cũng tải về xem được toàn bộ mã nguồn.

## Lưu ý an toàn

- Bridge chạy với quyền của tài khoản bạn đang đăng nhập — chỉ chạy nó khi bạn chủ động cần,
  và luôn đọc lệnh trước khi gõ "y" xác nhận.
- Không public key API của bạn trong repo; key chỉ nhập qua giao diện, không hề nằm trong code.
