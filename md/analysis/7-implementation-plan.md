# KẾ HOẠCH TRIỂN KHAI MÃ NGUỒN & KIỂM THỬ THEO TỪNG GIAI ĐOẠN (PHASED IMPLEMENTATION & VERIFICATION PLAN)

> **Mục tiêu tài liệu:** Chia nhỏ quá trình lập trình **Bước 7** thành các giai đoạn độc lập, vừa vặn ngân sách Token của mỗi phiên làm việc, đảm bảo **mỗi giai đoạn đều chạy được — kiểm thử được ngay — chốt Commit sạch** trước khi sang giai đoạn kế tiếp để hạn chế tối đa phát sinh bug dây chuyền.
>
> **Tham chiếu đầu vào:**
> - Yêu cầu & Phần cứng thực tế (38 máy `SM-G950F` & `SM-N770F` qua LAN `:5555`): [`md/requirement.md`](../requirement.md)
> - Chức năng & Ma trận RBAC (`FDD-01` ➔ `FDD-12`): [`md/analysis/4-fdd-and-rbac.md`](./4-fdd-and-rbac.md)
> - Đặc tả Database 4 cột (10 Collection `PascalCase`): [`md/analysis/db/5-database-design.md`](./db/5-database-design.md)
> - Đặc tả 45 REST APIs & WebSocket `/ws/streams`: `md/analysis/6-api-specification.md` *(hoàn tất tại Giai đoạn 0.1)*

---

## 1. Chiến lược Kiểm soát Token & Chống Phát sinh Bug Xuyên suốt

### 1.1. Bốn Nguyên tắc Chống Quá tải Token (Token-Budgeting Rules)
1. **Chia nhỏ mỗi Giai đoạn thành 2 Nhịp (`Nhịp A: Backend` ➔ `Nhịp B: Frontend & Tích hợp`):**
   - Tuyệt đối không viết dồn cả Backend lẫn Frontend của nhiều phân hệ trong cùng một lượt phản hồi.
   - Mỗi nhịp chỉ tạo/sửa tối đa **5–10 file**, mỗi file bắt buộc **$\le 300$ dòng code** (vượt quá phải tách sub-component hoặc helper/service theo quy chuẩn Monorepo).
2. **Tận dụng Tài liệu Đặc tả Đã Chốt làm "Bộ nhớ Ngoài":**
   - Giữa các giai đoạn lớn (ví dụ sau Giai đoạn 2, Giai đoạn 4, Giai đoạn 6), người dùng có thể dùng lệnh `/compact` (hoặc mở phiên mới). Agent chỉ cần đọc lại file đặc tả tương ứng trong `md/analysis/` là nắm trọn vẹn schema và contract mà không tốn token lưu lịch sử hội thoại cũ.
3. **Khóa chặt Core Helpers & Shared Types ngay từ Giai đoạn 0:**
   - Viết chuẩn một lần duy nhất các khối dùng chung (`HttpExceptionFilter`, `TransformResponseInterceptor`, `api.ts` BFF wrapper, `unsign_search`, `sha512`, `Toast` / `ConfirmModal`). Các giai đoạn sau chỉ việc import lại, không viết lặp code.
4. **Không Cài Thư viện Thừa / Luôn dùng `pnpm`:**
   - Quản lý tập trung qua `pnpm-workspace.yaml` (`pnpm --filter backend ...`, `pnpm --filter frontend ...`), cấm tuyệt đối `npm` / `yarn`.

### 1.2. Năm Chốt chặn Chống Bug ở Cuối Mỗi Nhịp (Zero-Bug Quality Gates)
Trước khi đánh dấu hoàn thành bất kỳ giai đoạn nào, bắt buộc chạy qua 5 chốt chặn:
1. **Chốt chặn 1 — TypeScript Strict & Lint:** `tsc --noEmit` (`strict: true`, **0 lỗi**, **0 `any`**) và `eslint` sạch 100%.
2. **Chốt chặn 2 — Unit Test Tự động (`Jest`):** Test ngay các hàm xử lý chuỗi, băm token, quy đổi tỷ lệ màn hình `(0.0 ➔ 1.0)` và các nhánh chặn lỗi `400 / 401 / 403 / 404 / 409`.
3. **Chốt chặn 3 — Kiểm thử API / BFF Thực tế:** Gọi thật endpoint vừa viết (kiểm tra đúng cấu trúc `{ "data": ... }` / `{ "error": ... }`, không lộ `password`, `unsign_search`, `__v`, không lặp `statusCode` trong body).
4. **Chốt chặn 4 — Kiểm thử Phần cứng An toàn theo Cấp độ (`1–2 máy mẫu` ➔ `38 máy`):** Với các tính năng chạm xuống dàn BoxPhone, luôn test trên **1 máy `SM-G950F` + 1 máy `SM-N770F`** trước; khi ổn định 100% mới chạy đồng loạt 38 máy.
5. **Chốt chặn 5 — Git Checkpoint trên Nhánh Làm việc Riêng:** Tách nhánh làm việc riêng (ví dụ `dev` hoặc `hungnm`, không code trực tiếp trên `main`), commit đúng chuẩn chữ thường tiếng Việt không dấu sau mỗi giai đoạn xanh để luôn có điểm quay lui an toàn.

---

## 2. Sơ đồ Lộ trình 8 Giai đoạn Triển khai (`Giai đoạn 0` ➔ `Giai đoạn 7`)

```mermaid
%%{init: {'theme': 'dark', 'themeVariables': {'fontSize': '13px'}, 'flowchart': {'nodeSpacing': 20, 'rankSpacing': 42, 'padding': 14}}}%%
flowchart TD
    S0["<b>Giai đoạn 0</b><br/>Xuất file 6-api-specification.md,<br/>Tách nhánh Git & Dựng khung Monorepo pnpm"]
    S1["<b>Giai đoạn 1 (FDD-01, FDD-02)</b><br/>Auth JWT + Refresh Rotation (sha512),<br/>RBAC Guards, BFF Cookie & Cấu hình hệ thống"]
    S2["<b>Giai đoạn 2 (FDD-03, FDD-04, FDD-05)</b><br/>1 Đầu mối ADB, Quét LAN :5555 (Serial+MAC),<br/>Watchdog JOB-01, Quản lý Thiết bị & Nhóm máy"]
    S3["<b>Giai đoạn 3 (FDD-06)</b><br/>Tường Màn hình 38+ Máy (Live Grid Wall)<br/>scrcpy-server 2-5 FPS + WebSocket Binary"]
    S4["<b>Giai đoạn 4 (FDD-07)</b><br/>Phóng to 30-60 FPS, Điều khiển Trực tiếp,<br/>Gõ Tiếng Việt Clipboard & Đồng bộ Nhiều Máy"]
    S5["<b>Giai đoạn 5 (FDD-08, FDD-09)</b><br/>FilesModule Upload Kho APK &<br/>Trình Thiết kế Kịch bản Tự động Lai (9 Action)"]
    S6["<b>Giai đoạn 6 (FDD-10, FDD-11, FDD-12)</b><br/>Queue Worker JOB-02 Chạy Kịch bản/Cài APK,<br/>UIAutomator XML, Cô lập Lỗi & ExecutionLog"]
    S7["<b>Giai đoạn 7</b><br/>Kiểm thử Tải Thực tế Toàn Dàn 38 Máy,<br/>Audit Bảo mật/300-dòng & Đóng gói On-Premise"]

    S0 ==> S1 ==> S2 ==> S3 ==> S4 ==> S5 ==> S6 ==> S7
```

---

## 3. Chi tiết Kế hoạch Từng Giai đoạn, Ngân sách File & Kịch bản Kiểm thử

### Giai đoạn 0: Chốt Đặc tả API Bước 6 & Khởi tạo Nền móng Monorepo (`pnpm`)
- **Phạm vi công việc:**
  - **0.1:** Xuất file đặc tả chính thức `md/analysis/6-api-specification.md` (sau khi người dùng xác nhận `"OK"` bản tổng hợp Q&A Bước 6).
  - **0.2:** Tạo nhánh Git phát triển riêng (ví dụ `git checkout -b hungnm`), cấu hình `pnpm-workspace.yaml`, `.gitignore`, `.env.example`, `commitlint.config.js`.
  - **0.3 (`backend/` — NestJS 11):** Cấu hình `ConfigModule`, kết nối `MongooseModule`, logger `nestjs-pino` (gắn Correlation ID, cấm `console.log`), `helmet`, CORS whitelist, `@nestjs/throttler`, `ValidationPipe` toàn cục, `HttpExceptionFilter` chuẩn 8 tầng lỗi `{ error }`, `TransformInterceptor` bọc `{ data }` và bộ helper lõi (`sha512.helper.ts`, `unsign-search.helper.ts`, `sanitize-content.helper.ts`).
  - **0.4 (`frontend/` — Next.js 16):** Cấu hình App Router, TailwindCSS v3+, Path Alias `@/*`, Fetch Wrapper tập trung `src/lib/api.ts` (`apiGet`, `apiPost`, `apiPut`, `apiDelete`), hệ thống `Toast` & `ConfirmModal` dùng chung (thay thế hoàn toàn `alert`/`confirm`), cùng bộ 3 file bắt buộc `loading.tsx`, `error.tsx`, `not-found.tsx`.
- **Quy mô ước tính:** ~14 file nền tảng ngắn gọn (100% file `< 150` dòng) — **1 đến 2 lượt hội thoại**.
- **Tiêu chí Kiểm thử Nghiệm thu (Gate 0):**
  - [ ] `pnpm install`, `pnpm --filter backend build` và `pnpm --filter frontend build` thành công 0 lỗi.
  - [ ] Unit Test Jest đầu tiên cho `generate_unsign_search()` và `hash_sha512()` chạy `PASS`.
  - [ ] Backend lên cổng `8060` kết nối thông suốt MongoDB, Frontend lên cổng `3000`.

---

### Giai đoạn 1: Xác thực JWT, Phân quyền RBAC & Cấu hình Hệ thống (`FDD-01`, `FDD-02`)
- **Tham chiếu API:** `#01` ➔ `#07` (`/api/v1/auth/*`, `/api/v1/system-settings`).
- **Nhịp 1A — Backend (`Role`, `User`, `RefreshToken`, `SystemSetting`):**
  - Tạo 4 Mongoose Schema chuẩn `PascalCase` collection + OnModuleInit Seeder tự tạo Role `admin`, tài khoản Chủ hệ thống mặc định và cấu hình `SystemSetting` (`'default'`: `192.168.1.1-254`, cổng `5555`).
  - Xây dựng `JwtAuthGuard`, `RolesGuard`, `@Public()`, `@Permissions()`, Rate Limit 5 lần/60s trên `/auth/login`, cơ chế **Refresh Token Rotation** lưu băm `sha512` và thu hồi toàn bộ phiên khi đổi mật khẩu.
- **Nhịp 1B — Frontend (BFF Auth Cookie + Màn hình Login & Cấu hình Hệ thống):**
  - Tạo BFF Route Handlers `/api/auth/*` lưu/xóa `httpOnly` Cookie (`sameSite: 'lax'`) và cơ chế tự làm mới token khi hết hạn.
  - Xây dựng trang Đăng nhập `(auth)/login`, Layout quản trị `(admin)/layout.tsx` (Sidebar điều hướng, thông tin Admin, đổi mật khẩu, đăng xuất) và trang Cấu hình Tham số Hệ thống `(admin)/settings` (dải IP LAN, cổng ADB, FPS/Bitrate cho Grid & Focus, chu kỳ Watchdog).
- **Quy mô ước tính:** Nhịp 1A (~10 file), Nhịp 1B (~9 file) — **2 lượt hội thoại tách biệt**.
- **Tiêu chí Kiểm thử Nghiệm thu (Gate 1):**
  - [ ] Unit Test Jest: kiểm tra đăng nhập sai mật khẩu trả `401`, vượt 5 lần/60s trả `429`, dùng lại Refresh Token cũ sau khi xoay vòng trả `401`, đổi mật khẩu làm vô hiệu mọi Refresh Token cũ.
  - [ ] Trên trình duyệt: đăng nhập thành công, F5 giữ nguyên phiên, kiểm tra DevTools `localStorage` trống 100%, Cookie mang cờ `HttpOnly`; cập nhật cấu hình LAN/FPS lưu thành công và hiện Toast xanh 3 giây.

---

### Giai đoạn 2: Cầu nối 1 Đầu mối ADB, Quét LAN `:5555`, Thiết bị & Nhóm Máy (`FDD-03`, `FDD-04`, `FDD-05`)
- **Tham chiếu API:** `#08` ➔ `#23` (`/api/v1/devices/*`, `/api/v1/device-groups/*`) + Tiến trình ngầm `JOB-01`.
- **Nhịp 2A — Backend (`DeviceGroup`, `Device`, `AdbManagerService`, `Watchdog`):**
  - Tạo Schema `DeviceGroup` và `Device` (kèm **Partial Unique Index** trên `mac_address` và `slot_number` để các máy mới quét chưa gán số ô vẫn để `null` an toàn).
  - Xây dựng `AdbManagerService`: giao tiếp thống nhất qua **1 đầu mối ADB duy nhất**, quét nhanh song song cổng TCP `:5555` trên dải `lan_subnet`, đọc thông số thật (`ro.boot.serialno`, MAC `eth0` `00:E0:9A:...`, `model`, `android_version`, `sdk_int`, `wm size`, `su`, `battery`), tự động đối chiếu `serial + mac_address` để cập nhật `ip_address` mới mà bảo toàn `slot_number` & `group_id`.
  - Xây dựng `DeviceWatchdogService` (`JOB-01`): chạy ngầm theo `heartbeat_interval_sec` kiểm tra kết nối `:5555`, cập nhật `online`/`offline` và tự kết nối lại khi máy hồi phục.
  - Hoàn thiện CRUD, gán nhóm và kiểm tra **chặn xóa `409 CONFLICT`** cho cả `DeviceGroup` và `Device`.
- **Nhịp 2B — Frontend (Màn hình Nhóm Thiết bị & Danh sách 38+ Thiết bị):**
  - Xây dựng trang `(admin)/device-groups` và `(admin)/devices`: đầy đủ bộ lọc chuẩn (`keyword`, `from_date`, `to_date`, `group_id`, `connection_status`, `page`, `limit`), thẻ thống kê `Total / Online / Offline / Busy`, nút **Quét mạng LAN** khóa chống click đúp kèm spinner, modal sửa nhanh `slot_number` (`01..38`) / tên máy / nhóm máy.
- **Quy mô ước tính:** Nhịp 2A (~11 file), Nhịp 2B (~9 file) — **2 lượt hội thoại tách biệt**.
- **Tiêu chí Kiểm thử Nghiệm thu (Gate 2 — Thực chiến LAN Lần 1):**
  - [ ] Unit Test Jest: kiểm tra logic khớp `serial + mac_address` khi đổi IP giả lập và kiểm tra chặn xóa `409 CONFLICT` khi nhóm đang chứa thiết bị.
  - [ ] Kiểm thử thật trên mạng LAN `192.168.1.0/24`: bấm **Quét mạng LAN** trên Web nhận diện đầy đủ dàn máy `SM-G950F` (`1080x2220`) & `SM-N770F` (`1080x2400`) đang mở cổng `5555`, gán thử số ô và phân nhóm thành công.

---

### Giai đoạn 3: Tường Màn hình 38+ Thiết bị (`Live Grid Wall`) qua WebSocket Binary (`FDD-06`)
- **Tham chiếu API:** `#24` (`POST /api/v1/streams/tickets`) + WebSocket `/ws/streams` (`stream:subscribe_grid`, `stream:frame`, `device:status_changed`).
- **Nhịp 3A — Backend (`ScrcpyStreamService` & `StreamsGateway`):**
  - Triển khai cơ chế cấp và xác thực vé ngắn hạn `stream_ticket` (TTL 60s, tự hủy sau lần bắt tay đầu tiên).
  - Quản lý vòng đời `scrcpy-server` trên thiết bị Android ở chế độ **Grid Thumbnail (`2–5 FPS`, `max_size = 320px`, bitrate thấp)**: dùng cơ chế **Multiplexing / Shared Producer** (nếu 2 tab trình duyệt cùng xem 1 máy thì dùng chung 1 luồng từ máy đó, khi số người xem về `0` tự động dừng `scrcpy-server` để máy mát và nhẹ CPU).
  - Truyền khung hình qua WebSocket dạng **Binary Frame** (header nhị phân chứa `device_id` + payload khung hình).
- **Nhịp 3B — Frontend (Giao diện Tường Màn hình 38+ Máy `(admin)/screen-wall`):**
  - Lưới thẻ màn hình co giãn linh hoạt (tùy chỉnh số cột `6 / 8 / 10 máy/hàng`), lọc nhanh theo Nhóm máy, vẽ khung hình trực tiếp lên `<canvas>` bằng WebSocket Binary, chỉ subscribe những máy đang hiển thị trên trang/khung nhìn và giải phóng hoàn toàn buffer khi chuyển trang.
- **Quy mô ước tính:** Nhịp 3A (~8 file), Nhịp 3B (~7 file) — **2 lượt hội thoại tách biệt**.
- **Tiêu chí Kiểm thử Nghiệm thu (Gate 3 — Thực chiến LAN Lần 2):**
  - [ ] Bước 1: Mở xem thử đúng **2 máy** (`1 SM-G950F` + `1 SM-N770F`) kiểm tra tỷ lệ khung hình không bị méo.
  - [ ] Bước 2: Bật xem đồng loạt **toàn bộ 35–38 máy đang Online** liên tục trong 10 phút: trình duyệt mượt, tổng băng thông LAN `< 10 Mbps`, đóng tab Web thì tiến trình stream trên Backend tự thu hồi sạch sẽ.

---

### Giai đoạn 4: Phóng to Mượt (`30–60 FPS`), Điều khiển Trực tiếp & Đồng bộ Nhiều Máy (`FDD-07`)
- **Tham chiếu API:** `#25` (`POST /api/v1/device-commands`) + WebSocket `/ws/streams` (`stream:subscribe_focus`, `control:input`).
- **Nhịp 4A — Backend (`RemoteControl & Synchronizer Engine`):**
  - Nâng luồng máy chính (`master_device_id`) lên chế độ **Focus (`30–60 FPS`, `max_size = 1080`, H.264/khung hình tốc độ cao)**.
  - Bộ quy đổi tọa độ chuẩn hóa: nhận `(x_ratio, y_ratio)` $\in [0.0, 1.0]$ từ Web, nhân với `(screen_width, screen_height)` riêng của từng máy đích để phát song song lệnh `tap`, `swipe`, `touch_down/move/up`, phím cứng (`HOME`, `BACK`, `APP_SWITCH`, `POWER`), `reboot` và **dán tiếng Việt Unicode** (`scrcpy clipboard + paste`) xuống máy Master + toàn bộ danh sách `slave_device_ids`.
- **Nhịp 4B — Frontend (Khung Điều khiển Phóng to & Thanh Công cụ Đồng bộ):**
  - Giao diện phóng to máy Master ngay cạnh lưới máy Slave đang được chọn đồng bộ: bắt sự kiện chuột kéo-vuốt/click mượt mà, cụm phím điều hướng vật lý Android, thanh nhập nhanh văn bản tiếng Việt có dấu để gửi đồng loạt và nút chọn nhanh *"Đồng bộ cả nhóm / Bỏ chọn tất cả"*.
- **Quy mô ước tính:** Nhịp 4A (~6 file), Nhịp 4B (~6 file) — **2 lượt hội thoại tách biệt**.
- **Tiêu chí Kiểm thử Nghiệm thu (Gate 4 — Thực chiến LAN Lần 3):**
  - [ ] Unit Test Jest: kiểm tra hàm quy đổi `(x_ratio, y_ratio)` ra pixel chính xác trên cả `1080x2220` (`SM-G950F`) và `1080x2400` (`SM-N770F`), chặn giá trị ngoài đoạn `[0, 1]`.
  - [ ] Thực nghiệm thực tế: lấy 1 máy `SM-N770F` điều khiển đồng bộ sang 3 máy `SM-G950F` — thao tác vuốt màn hình, mở trình duyệt/ứng dụng, gõ chuỗi tiếng Việt *"Xin chào BoxPhone Việt Nam"* hiển thị đúng 100% có dấu, độ trễ cảm nhận `< 150ms`.

---

### Giai đoạn 5: Kho Tệp Ứng dụng APK (`FilesModule`) & Thiết kế Kịch bản Lai (`FDD-08`, `FDD-09`)
- **Tham chiếu API:** `#26` ➔ `#40` (`/api/v1/apk-packages/*`, `/api/v1/scripts/*`).
- **Nhịp 5A — Backend (`FilesService`, `ApkPackage`, `Script` + `ScriptStep`):**
  - Xây dựng `FilesModule` tập trung lưu tệp `.apk` chuẩn tên không dấu `{slug}-{timestamp}.apk`, kiểm tra chặt phần mở rộng/kích thước tệp.
  - Xây dựng CRUD `ApkPackage` và `Script` (nhúng mảng `steps[]` hỗ trợ 9 loại `action_type`: `open_app`, `close_app`, `install_apk`, `tap_ratio`, `swipe_ratio`, `tap_selector`, `input_text`, `key_event`, `wait` kèm `loop_count`, `on_error`), API nhân bản kịch bản `POST /scripts/:id/clones` và kiểm tra chặn xóa `409 CONFLICT` chéo giữa `ApkPackage` ⟷ `Script`.
- **Nhịp 5B — Frontend (Trang Kho APK & Trình Soạn thảo Kịch bản Trực quan):**
  - Trang `(admin)/apk-packages`: tải lên tệp `.apk`, quản lý phiên bản, khóa/xóa có Confirm Modal.
  - Trang `(admin)/scripts` & `(admin)/scripts/[id]`: trình dựng từng bước kịch bản trực quan (sắp xếp lên/xuống bước lệnh, form tham số động theo từng `action_type`, công cụ click lên ảnh màn hình mẫu để chấm tự động `x_ratio, y_ratio`).
- **Quy mô ước tính:** Nhịp 5A (~10 file), Nhịp 5B (~9 file) — **2 lượt hội thoại tách biệt**.
- **Tiêu chí Kiểm thử Nghiệm thu (Gate 5):**
  - [ ] Unit Test Jest: kiểm tra `@ValidateNested` của `CreateScriptDto` (ví dụ chọn `tap_selector` mà bỏ trống `selector_value` phải trả `400 VALIDATION_ERROR`; xóa gói APK đang nằm trong 1 bước của `Script` phải trả `409 CONFLICT`).
  - [ ] Trên trình duyệt: tải lên 1 gói `.apk` mẫu, tạo mới 1 kịch bản lai gồm đủ các bước Mở App + `UIAutomator` + Nhập tiếng Việt + Vuốt + Chờ, thử nhân bản kịch bản thành công.

---

### Giai đoạn 6: Queue Worker Thực thi Kịch bản / Cài APK (`JOB-02`) & Nhật ký Bất biến (`FDD-10`, `FDD-11`, `FDD-12`)
- **Tham chiếu API:** `#41` ➔ `#45` (`/api/v1/execution-jobs/*`, `/api/v1/execution-logs`).
- **Nhịp 6A — Backend (`ExecutionJob`, `ExecutionLog`, `ExecutionWorkerService`):**
  - Tạo Schema `ExecutionJob` (tự sinh mã `ID` dạng `JOB0001`, mảng tiến độ từng máy `device_results[]`) và `ExecutionLog` (Compound Index `{ job_id: 1, device_id: 1, createdAt: -1 }`, bất biến theo SoD).
  - Xây dựng `ExecutionWorkerService` (`JOB-02`):
    - Nhận phiên chạy `202 Accepted`, giới hạn số luồng cài APK đồng thời hợp lý (ví dụ batch 6–8 máy song song khi đẩy file `.apk` nặng, và 38 máy song song cho bước lệnh kịch bản nhẹ) để mạng LAN luôn mượt.
    - Tích hợp bộ phân tích XML từ `/system/bin/uiautomator dump` trích xuất tọa độ `bounds="[x1,y1][x2,y2]"` để chạm chính xác phần tử theo `text` / `resource_id` / `content_desc`.
    - **Cô lập lỗi độc lập từng máy** (1 máy đứt cáp/tắt nguồn chỉ đánh dấu `failed` máy đó, các máy còn lại chạy tiếp bình thường) và kiểm tra cờ dừng tức thì khi Admin gọi `PUT /execution-jobs/:id/job-status` (`{ "job_status": "stopped" }`).
    - Đẩy tiến độ thời gian thực qua sự kiện WebSocket `job:progress_updated`.
- **Nhịp 6B — Frontend (Kích hoạt Tác vụ Hàng loạt, Theo dõi Tiến độ & Tra cứu `ExecutionLog`):**
  - Hộp thoại chọn nhanh Kịch bản / Gói APK chạy ngay từ Tường màn hình hoặc trang Kịch bản.
  - Trang `(admin)/execution-jobs` & `(admin)/execution-logs`: hiển thị tiến độ trực tiếp của từng máy trong phiên, nút **Dừng khẩn cấp**, bảng tra cứu log chi tiết từng bước lọc theo `job_id`, `device_id`, `log_status`, `keyword`, `from_date..to_date`.
- **Quy mô ước tính:** Nhịp 6A (~10 file), Nhịp 6B (~8 file) — **2 lượt hội thoại tách biệt**.
- **Tiêu chí Kiểm thử Nghiệm thu (Gate 6 — Thực chiến LAN Lần 4):**
  - [ ] Unit Test Jest: kiểm tra bộ parser `UIAutomator` XML tính đúng tâm `(cx, cy)` từ chuỗi `bounds="[120,800][960,940]"` và kiểm tra quyền SoD (không tồn tại API sửa/xóa `ExecutionLog`).
  - [ ] Thực nghiệm thực tế: chạy kịch bản lai trên 2 máy mẫu (`SM-G950F` + `SM-N770F`), kiểm tra nút **Dừng khẩn cấp** dừng ngay lập tức và kiểm tra dòng log ghi đủ `duration_ms`, `message`, `step_order`.

---

### Giai đoạn 7: Kiểm thử Chịu tải Toàn Dàn 38 Máy, Rà soát Chuẩn Code & Đóng gói Vận hành
- **Phạm vi công việc:**
  - Kiểm tra rà soát tự động toàn bộ mã nguồn:
    - Không có bất kỳ file `.ts` / `.tsx` nào vượt quá **300 dòng**.
    - Không còn bất kỳ từ khóa `any`, `console.log`, `alert()`, `confirm()`, thẻ `<img>` hay `<a>` trần, hay class Tailwind cũ đã deprecated (`flex-shrink-0` ➔ `shrink-0`...).
    - Toàn bộ truy vấn đọc MongoDB đều có `.select(...)` và `.lean()`.
  - Thực hiện bài test tổng lực trên toàn bộ dàn 38 máy BoxPhone (vừa mở Tường màn hình 38 máy vừa kích hoạt phiên chạy kịch bản đồng loạt).
  - Hoàn thiện tài liệu hướng dẫn vận hành `README.md`, script khởi chạy nhanh trên máy chủ Windows LAN và tạo Pull Request từ nhánh làm việc về `main`.
- **Quy mô ước tính:** Tinh chỉnh nhỏ & viết tài liệu vận hành — **1 lượt hội thoại**.
- **Tiêu chí Nghiệm thu Cuối cùng (Final Release Gate):**
  - [ ] 100% Unit Tests (`pnpm --filter backend test`) và Production Build của cả Backend & Frontend chạy xanh.
  - [ ] Hệ thống thay thế trọn vẹn Xiaowei trên dàn 38 máy thực tế trong mạng LAN `192.168.1.0/24`.

---

## 4. Bảng Tóm tắt Dự toán Phiên Làm việc & Điểm Khuyến nghị `/compact`

| Giai đoạn | Nội dung cốt lõi | Số nhịp chia nhỏ | Số file / nhịp | Khuyến nghị dọn ngữ cảnh |
|:---:|---|:---:|:---:|---|
| **Giai đoạn 0** | Xuất `6-api-specification.md` + Dựng khung Monorepo `pnpm` | 1–2 nhịp | ~7–10 file | Giữ nguyên ngữ cảnh sang Giai đoạn 1 |
| **Giai đoạn 1** | Auth JWT, Rotation `sha512`, RBAC, BFF Cookie & Settings | 2 nhịp (`1A`, `1B`) | ~9–10 file | Khuyến nghị `/compact` sau khi Commit Gate 1 |
| **Giai đoạn 2** | 1 Đầu mối ADB, Quét LAN `:5555`, Watchdog, Thiết bị & Nhóm | 2 nhịp (`2A`, `2B`) | ~9–11 file | Khuyến nghị `/compact` sau khi Commit Gate 2 |
| **Giai đoạn 3** | Tường 38+ Màn hình `scrcpy` (`2–5 FPS`) + WebSocket Binary | 2 nhịp (`3A`, `3B`) | ~7–8 file | Giữ nguyên ngữ cảnh sang Giai đoạn 4 |
| **Giai đoạn 4** | Phóng to `30–60 FPS`, Điều khiển, Tiếng Việt & Đồng bộ | 2 nhịp (`4A`, `4B`) | ~6 file | Khuyến nghị `/compact` sau khi Commit Gate 4 |
| **Giai đoạn 5** | `FilesModule` Kho APK & Trình Thiết kế Kịch bản Lai | 2 nhịp (`5A`, `5B`) | ~9–10 file | Giữ nguyên ngữ cảnh sang Giai đoạn 6 |
| **Giai đoạn 6** | Queue Worker `JOB-02`, `UIAutomator` XML & `ExecutionLog` | 2 nhịp (`6A`, `6B`) | ~8–10 file | Khuyến nghị `/compact` sau khi Commit Gate 6 |
| **Giai đoạn 7** | Stress Test 38 máy, Audit 300-dòng/Bảo mật & Đóng gói | 1 nhịp | Tinh chỉnh & Docs | Sẵn sàng Merge PR vào `main` |
