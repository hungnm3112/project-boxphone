# Project-BoxPhone — Nền tảng Điều khiển Tập trung, Tường Màn hình 38+ Máy & Tự động hóa Kịch bản Lai (On-Premise LAN)

Nền tảng Web nội bộ (**Next.js 16 App Router BFF + NestJS 11 + MongoDB + WebCodecs H.264 60FPS**) điều khiển tập trung dàn **38+ thiết bị BoxPhone Android vật lý** (`Samsung SM-G950F` `1080×2220` & `SM-N770F` `1080×2400`) kết nối qua cổng Ethernet OTG (`eth0`, `ADB TCP :5555`) trong mạng LAN `192.168.1.0/24`.

---

## 1. Kiến trúc Tổng thể & Cổng Dịch vụ

| Thành phần | Công nghệ cốt lõi | Cổng mặc định | Vai trò vận hành |
|---|---|:---:|---|
| **Frontend Web & BFF** | Next.js 16 (App Router, SSR, Tailwind CSS, WebCodecs `VideoDecoder`) | **`1300`** | Giao diện điều khiển, giữ JWT trong `httpOnly` Cookie (0 `localStorage`), Proxy truyền luồng `.apk` `300MB` |
| **Backend Orchestrator** | NestJS 11, Mongoose 8, `nestjs-pino`, Raw `ws` Binary Gateway | **`1860`** | 45 REST APIs (`/api/v1/*`), luồng nhị phân `/ws/streams`, `scrcpy-server v1.25` H.264, Queue Worker `JOB-02` |
| **Cơ sở dữ liệu** | MongoDB (`boxphone_db`) | **`27017`** | Lưu trữ 10 Collections (Định danh cố định `Serial + MAC OTG`, Kho APK, Kịch bản, `ExecutionJob`, `ExecutionLog` SoD) |
| **Cầu nối Phần cứng ADB** | ADB SmartSocket (`127.0.0.1`) | **`5037, 5038`** | Giao tiếp trực tiếp qua TCP SmartSocket tới 38+ máy Android `:5555` (tự khởi chạy `adb.exe` nền khi bật máy) |

---

## 2. Hướng dẫn Cài đặt & Khởi chạy Nhanh trên Máy chủ Windows LAN

### Yêu cầu môi trường
- **Node.js** `>= 20.x` và **pnpm** `>= 9.x` (Dự án chuẩn hóa 100% bằng `pnpm`).
- **MongoDB** đang chạy tại `mongodb://127.0.0.1:27017/boxphone_db`.
- Tệp thực thi `adb.exe` (tự động nhận từ `C:\Program Files (x86)\xiaowei_android\tools\adb.exe` hoặc `PATH`).

### Thiết lập biến môi trường lần đầu
Sao chép tệp mẫu nếu chưa có `.env`:
```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
pnpm install
```
> **Bảo mật khi vận hành chính thức:** Hãy đổi `JWT_ACCESS_SECRET` sang chuỗi ngẫu nhiên tối thiểu 64 ký tự và đổi mật khẩu tài khoản quản trị ngay tại lần đăng nhập đầu tiên.

### 3 Cách Khởi động & Dừng Hệ thống

1. **Cách 1 — Qua VS Code Tasks (Khuyến nghị hằng ngày):**
   - Nhấn `Ctrl + Shift + P` ➔ `Tasks: Run Task` ➔ chọn **`BoxPhone: Start All 2 Servers (1860 + 1300)`**.
   - Khi cần dừng: chọn **`BoxPhone: Stop All 2 Servers (1860 + 1300)`**.
2. **Cách 2 — Qua Script PowerShell tự động:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\start_boxphone_lan.ps1
   # Dừng hệ thống Web (giữ nguyên ADB & MongoDB):
   powershell -ExecutionPolicy Bypass -File .\scripts\stop_boxphone_lan.ps1
   ```
3. **Cách 3 — Chạy trực tiếp từ Terminal gốc:**
   ```powershell
   pnpm dev
   ```

Truy cập trình duyệt tại: **`http://localhost:1300/login`** (hoặc `http://<IP-LAN-May-Chu>:1300/login`).
- Tài khoản khởi tạo mặc định: `admin` / `ChangeMe@2026` *(Khuyến nghị bấm nút **Mật khẩu** ở góc trái dưới để đổi mật khẩu riêng ngay sau khi đăng nhập)*.

---

## 3. Cẩm nang Vận hành Thực chiến 38+ Máy BoxPhone

### 3.1. Tường Màn hình (`Live Grid Wall`) & Bảo vệ 8 Máy Livestream FB
- **Quét nhanh LAN (`:5555`):** Bấm nút xanh **`Quét nhanh LAN (:5555)`** ngay trên thanh công cụ `/screen-wall` để tự động nhận diện toàn bộ dàn máy, khớp cố định `Serial + MAC OTG (00:E0:9A)` để không bao giờ nhảy số ô khi Router cấp lại IP DHCP.
- **Công tắc `Cách ly 8 máy FB`:**
  - Khi **BẬT**: Bảo vệ 3 tầng (`Serial + MAC + IP`) tuyệt đối không chạm vào 8 máy Livestream (`01, 04, 07, 09, 15, 31, 32, 35`).
  - Khi **TẮT** (ngoài giờ Livestream): Cho phép quét, xem và điều khiển trọn vẹn **38/38 máy**.
- **Kích Pin ảo `100% & Đang sạc`:** Bấm nút màu xanh cyan **`⚡ Kích Pin 100% & Sạc`** để phát lệnh `dumpsys battery` đồng loạt giúp mạch nguồn DC không báo pin yếu hay bóp xung màn hình/CPU.

### 3.2. Điều khiển Đồng bộ Nhiều Máy Thời gian thực (Chuẩn thao tác Xiaowei, Độ trễ `~5ms`)
1. **Chọn Máy Chính (Master `60 FPS` H.264):** **Nhấp đúp chuột (`Double-click`)** vào màn hình máy bất kỳ trên lưới để mở cột điều khiển cố định bên phải.
2. **Chọn Máy Phụ Đồng bộ (`Sync`):**
   - **Click đơn (`1 click`)** thẳng lên màn hình các máy khác trên lưới để bật/tắt viền xanh đồng bộ; **HOẶC**
   - **Giữ chuột trái và kéo khung chữ nhật (`Marquee Drag`)** quét qua một cụm máy để chọn/bỏ chọn hàng loạt.
3. **Thao tác trên màn hình Master:**
   - Chạm, kéo vuốt cảm ứng ngón tay thật (`SOURCE_TOUCHSCREEN`), **lăn con lăn chuột giữa** để cuộn trang web/TikTok/YouTube, **gõ trực tiếp bàn phím PC / `Ctrl+V`** khi bấm vào ô địa chỉ trình duyệt, hoặc gửi chuỗi **Tiếng Việt Unicode có dấu** từ cột công cụ dọc.
   - Mọi tọa độ `(x_ratio, y_ratio)` tự động co giãn chính xác sang cả `SM-G950F (1080×2220)` lẫn `SM-N770F (1080×2400)`.

### 3.3. Kho Ứng dụng APK & Kịch bản Tự động Lai (`UIAutomator` + Tỷ lệ Tọa độ)
- **Kho APK (`/apk-packages`):** Tải lên tệp `.apk` tối đa `300MB` (kiểm tra chữ ký nhị phân `PK\x03\x04`), bấm **`▶ Cài dàn máy`** để đẩy cài đặt hàng loạt (tự động điều tiết Semaphore tối đa `6` luồng đẩy APK đồng thời chống nghẽn switch LAN 100Mbps).
- **Thiết kế Kịch bản (`/scripts/new`):** Kết hợp 9 loại lệnh (`open_app`, `close_app`, `install_apk`, `tap_ratio`, `swipe_ratio`, `tap_selector` dò phần tử XML `UIAutomator`, `input_text` Tiếng Việt, `key_event`, `wait`) cùng khung **Màn hình Mẫu chấm tọa độ trực tiếp** bên phải.
- **Phiên chạy & Nhật ký Bất biến (`/execution-jobs`, `/execution-logs`):** Cô lập lỗi độc lập từng máy, theo dõi tiến độ trực tiếp qua WebSocket, nút đỏ **`Dừng khẩn cấp`** ngắt tức thì (`< 120ms`) và sổ đối soát `ExecutionLog` chỉ-đọc theo chuẩn phân tách nhiệm vụ **SoD**.

---

## 4. Kiểm thử Chất lượng & Bản Build Sản phẩm

```powershell
# Kiểm tra kiểu tĩnh TypeScript & chuẩn ESLint toàn Monorepo
pnpm typecheck
pnpm lint

# Chạy toàn bộ các bộ Unit Test Jest trên Backend
pnpm test

# Biên dịch bản Production Build
pnpm build:backend
```

---

## 5. Tài liệu Phân tích & Thiết kế Hệ thống (`md/analysis/`)
- [requirement.md](md/requirement.md) — Đặc tả yêu cầu bài toán BoxPhone.
- [1-problem-survey.md](md/analysis/1-problem-survey.md) ➔ [4-fdd-and-rbac.md](md/analysis/4-fdd-and-rbac.md) — Khảo sát phần cứng thực tế, Kiến trúc 4 cột, Phân rã chức năng FDD & Ma trận quyền RBAC.
- [5-database-design.md](md/analysis/db/5-database-design.md) — Thiết kế chi tiết 10 Collections MongoDB & Sơ đồ ERD `.drawio`.
- [6-api-specification.md](md/analysis/6-api-specification.md) — Hợp đồng giao diện 45 REST APIs & Giao thức nhị phân `/ws/streams`.
- [7-implementation-plan.md](md/analysis/7-implementation-plan.md) — Lộ trình triển khai 7 giai đoạn & nghiệm thu thực chiến LAN.
