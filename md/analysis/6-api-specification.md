# BƯỚC 6: ĐẶC TẢ TÀI LIỆU RESTFUL API & GIAO THỨC WEBSOCKET (API SPECIFICATION)

> **Tham chiếu đầu vào:**
> - [`md/analysis/3-dfd-context-diagram.md`](./3-dfd-context-diagram.md) *(Bảng 5 Cột Input/Output của 14 hành động)*
> - [`md/analysis/4-fdd-and-rbac.md`](./4-fdd-and-rbac.md) *(12 Chức năng Cấp 2, Nhịp IPO Cấp 3 & Ma trận Phân quyền RBAC)*
> - [`md/analysis/db/5-database-design.md`](./db/5-database-design.md) *(10 Collection `PascalCase`, Bảng 4 Cột & Ràng buộc Chặn xóa `409`)*
>
> **Đầu ra phục vụ trực tiếp cho:**
> - Bước 7: Triển khai Backend NestJS 11, Tầng BFF Next.js 16 & Bộ Collection Kiểm thử Postman (`md/analysis/7-implementation-plan.md`)

---

## Phần 0 — Kịch bản Luồng gọi API theo Màn hình (FE-First Sequence Scenarios)

### 0.1. Kịch bản 1: Đăng nhập, Lưu `httpOnly` Cookie qua BFF & Xoay vòng Token (`FDD-01`)

```mermaid
%%{init: {'theme': 'dark', 'themeVariables': {'fontSize': '13px'}}}%%
sequenceDiagram
    autonumber
    actor Admin as Quản trị viên (Browser)
    participant BFF as Next.js 16 BFF (/api/auth/*)
    participant API as NestJS 11 (/api/v1/*)
    participant DB as MongoDB (User / RefreshToken)

    Admin->>BFF: POST /api/auth/login { username, password }
    BFF->>API: POST /api/v1/auth/login { username, password }
    API->>DB: Tìm User (status = 1) & đối chiếu password sha512
    API->>DB: Lưu RefreshToken (băm sha512, expired_at = +7d)
    API-->>BFF: 200 OK { data: { access_token, refresh_token, user } }
    BFF-->>Admin: Set-Cookie: access_token, refresh_token (httpOnly, sameSite=lax) + { success: true, data: user }

    Note over Admin,DB: Khi Access Token hết hạn (sau 15-30 phút)
    Admin->>BFF: Gọi trang/action cần xác thực (kèm httpOnly Cookie)
    BFF->>API: GET /api/v1/devices (Bearer <expired_token>)
    API-->>BFF: 401 UNAUTHORIZED (TOKEN_EXPIRED)
    BFF->>API: POST /api/v1/auth/refresh-token { refresh_token }
    API->>DB: Kiểm tra RefreshToken (status=1) -> Hủy token cũ (status=0) -> Cấp cặp mới
    API-->>BFF: 200 OK { data: { access_token, refresh_token } }
    BFF->>API: Retry GET /api/v1/devices (Bearer <new_access_token>)
    API-->>BFF: 200 OK { data: { items, pagination } }
    BFF-->>Admin: Cập nhật httpOnly Cookie mới + Trả dữ liệu mượt không rớt phiên
```

### 0.2. Kịch bản 2: Quét LAN `:5555`, Tường Màn hình 38+ Máy & Điều khiển Đồng bộ (`FDD-03`, `FDD-06`, `FDD-07`)

```mermaid
%%{init: {'theme': 'dark', 'themeVariables': {'fontSize': '13px'}}}%%
sequenceDiagram
    autonumber
    actor Admin as Quản trị viên (Browser)
    participant BFF as Next.js 16 BFF (api.ts)
    participant API as NestJS 11 (REST + /ws/streams)
    participant ADB as Cụm 38+ Máy Android (:5555 / Scrcpy)

    Admin->>BFF: Bấm "Quét mạng LAN"
    BFF->>API: POST /api/v1/devices/lan-scans {}
    API->>ADB: Quét song song TCP :5555 -> Đọc serial, eth0 MAC (00:E0:9A:*), wm size
    ADB-->>API: Trả thông số phần cứng của các máy Online
    API-->>BFF: 200 OK { data: { scanned_total, online_count, matched_updated, newly_added } }
    BFF-->>Admin: Hiển thị Toast kết quả & làm mới lưới thiết bị

    Admin->>BFF: Mở trang Tường Màn hình (Screen Wall)
    BFF->>API: POST /api/v1/streams/tickets (Bearer <access_token>)
    API-->>BFF: 201 Created { data: { stream_ticket, expires_in_sec: 60 } }
    BFF-->>Admin: Trả stream_ticket dùng 1 lần
    Admin->>API: Kết nối WebSocket ws://<host>:1860/ws/streams?ticket=<stream_ticket>
    Admin->>API: emit "stream:subscribe_grid" { device_ids: [...38 máy], fps: 3, max_size: 320 }
    API->>ADB: Khởi chạy scrcpy-server (2-5 FPS, 320px)
    ADB-->>API: Đẩy luồng khung hình nén thời gian thực
    API-->>Admin: Binary Event "stream:frame" (Header device_id + Frame) -> Render <canvas>

    Note over Admin,ADB: Bật Phóng to Máy Chính (Note 10 Lite) & Đồng bộ sang Nhóm Máy Phụ (S8)
    Admin->>API: emit "stream:subscribe_focus" { master_device_id, slave_device_ids, fps: 30, max_size: 1080 }
    Admin->>API: emit "control:input" { action_type: "tap", x_ratio: 0.5, y_ratio: 0.75, master_device_id, slave_device_ids }
    API->>ADB: Nhân tỷ lệ (0.5, 0.75) với riêng 1080x2400 & 1080x2220 -> Gửi lệnh chạm đồng loạt
```

### 0.3. Kịch bản 3: Kích hoạt Kịch bản Lai Bất đồng bộ (`202 Accepted`) & Theo dõi Log (`FDD-10`, `FDD-11`, `FDD-12`)

```mermaid
%%{init: {'theme': 'dark', 'themeVariables': {'fontSize': '13px'}}}%%
sequenceDiagram
    autonumber
    actor Admin as Quản trị viên (Browser)
    participant BFF as Next.js 16 BFF
    participant API as NestJS 11 + Queue Worker (JOB-02)
    participant ADB as Cụm Thiết bị Đích (:5555)
    participant DB as MongoDB (ExecutionJob / ExecutionLog)

    Admin->>BFF: Chọn Kịch bản + Nhóm máy -> Bấm "Chạy kịch bản"
    BFF->>API: POST /api/v1/execution-jobs { job_type: "run_script", script_id, target_device_ids }
    API->>DB: Tạo ExecutionJob (ID: "JOB0001", job_status: "pending") & khóa Device = "busy"
    API-->>BFF: 202 Accepted { data: { job_id, ID: "JOB0001", job_status: "pending", message: "..." } }
    BFF-->>Admin: Hiện Toast đã vào hàng đợi & mở bảng theo dõi tiến độ

    par Thực thi song song & Cô lập lỗi độc lập trên từng máy
        API->>ADB: Thực thi từng bước (open_app / uiautomator dump / input_text Unicode / swipe_ratio)
        ADB-->>API: Kết quả bước lệnh (hoặc lỗi rớt mạng trên riêng 1 máy)
        API->>DB: Ghi dòng ExecutionLog bất biến & cập nhật ExecutionJob.device_results[]
        API-->>Admin: WS Event "job:progress_updated" { job_id, success_count, failed_count, device_result }
    end

    Admin->>BFF: Lọc chi tiết nhật ký bước lỗi
    BFF->>API: GET /api/v1/execution-logs?job_id=...&log_status=failed&page=1&limit=20
    API->>DB: Truy vấn theo Compound Index (job_id, device_id, createdAt) với .select().lean()
    API-->>BFF: 200 OK { data: { items, pagination } }
    BFF-->>Admin: Hiển thị chi tiết bước lỗi & nguyên nhân
```

---

## Mục 1 — Quy ước Chung & Ma trận Phân quyền (RBAC)

### 1.1. Quy ước Giao tiếp, Xác thực & BFF
1. **Base URL Backend:** `http://<lan_server_ip>:1860/api/v1` (biến môi trường Frontend `NEXT_PUBLIC_API_URL` đã chứa sẵn `/api/v1`; khi gọi qua `src/lib/api.ts` chỉ truyền `'/devices'`, tuyệt đối không lặp `'/api/v1/devices'`).
2. **Header Xác thực:**
   - Trình duyệt ➔ BFF Next.js: tự động gửi `httpOnly` Cookie (`access_token`, `refresh_token` với `sameSite: 'lax'`, `secure: true` trên production). **CẤM** lưu token trong `localStorage` / `sessionStorage`.
   - BFF Next.js ➔ Backend NestJS: gắn header `Authorization: Bearer <access_token>`.
   - Trình duyệt ➔ WebSocket `/ws/streams`: xác thực lúc bắt tay qua query `?ticket=<stream_ticket>` (vé ngẫu nhiên dùng 1 lần, tự hết hạn sau `60 giây`, xin từ `POST /api/v1/streams/tickets`).
3. **Quy ước Đặt tên & Định dạng Dữ liệu:**
   - **URI:** Danh từ số nhiều, `kebab-case`, không chứa động từ; route tĩnh (`/statistics`, `/lookup`) khai báo **trên** route động `/:id`.
   - **HTTP Methods:** Chỉ dùng `GET`, `POST`, `PUT`, `DELETE` (**CẤM dùng `PATCH`**).
   - **Query Parameters (`GET` danh sách):** 100% `snake_case`, hỗ trợ bộ tham số chuẩn:
     `?page=1&limit=20&keyword=...&status=1&from_date=YYYY-MM-DD&to_date=YYYY-MM-DD` (ngày chuẩn ISO 8601 `YYYY-MM-DD`).
   - **JSON Payload & Response:** 100% `snake_case`, bọc trong `{ "data": ... }` khi thành công và `{ "error": { "code", "message", "details" } }` khi thất bại. **TUYỆT ĐỐI KHÔNG** lặp `statusCode` trong body; ẩn hoàn toàn `password`, `unsign_search`, `__v`.

### 1.2. Ma trận Phân quyền RBAC & Danh mục Mã Quyền (`Role.permissions`)

| Phân hệ | Tài nguyên (`<resource>`) | Danh sách mã quyền chuẩn (`<resource>.<action>`) | Role `admin` | `SYSTEM_INTERNAL` *(Worker/Watchdog)* |
|---|---|---|:---:|:---:|
| **Cấu hình hệ thống** | `settings` | `settings.read`, `settings.write` | Toàn quyền | Chỉ đọc nội bộ |
| **Thiết bị BoxPhone** | `devices` | `devices.read`, `devices.write`, `devices.delete` | Toàn quyền *(chặn xóa `409`)* | Cập nhật `connection_status`, `battery_level`, `last_seen_at` |
| **Nhóm thiết bị** | `device_groups` | `device_groups.read`, `device_groups.write`, `device_groups.delete` | Toàn quyền *(chặn xóa `409`)* | Chỉ đọc nội bộ |
| **Stream & Điều khiển** | `streams` | `streams.read`, `streams.write` | Toàn quyền | Điều phối `scrcpy-server` |
| **Kho ứng dụng APK** | `apk_packages` | `apk_packages.read`, `apk_packages.write`, `apk_packages.delete` | Toàn quyền *(chặn xóa `409`)* | Đọc tệp `.apk` để đẩy cài đặt |
| **Kịch bản tự động** | `scripts` | `scripts.read`, `scripts.write`, `scripts.delete` | Toàn quyền *(chặn xóa `409`)* | Đọc mảng `steps[]` để thực thi |
| **Phiên chạy tác vụ** | `execution_jobs` | `execution_jobs.read`, `execution_jobs.write` | Khởi tạo, xem & dừng phiên *(cấm xóa)* | Cập nhật `job_status`, `device_results[]` |
| **Nhật ký thực thi** | `execution_logs` | `execution_logs.read` | **Chỉ đọc (`read`)** *(cấm sửa/xóa)* | **Độc quyền ghi sinh log (`SoD`)** |

---

## Mục 2 — Bảng Danh sách Tổng hợp API (45 REST Endpoints & 1 WebSocket Gateway)

| # | Method | Endpoint | Chức năng (Mã FDD) | Quyền |
|:---:|:---:|---|---|---|
| **01** | `POST` | `/api/v1/auth/login` | Đăng nhập tài khoản Chủ hệ thống (`FDD-01`) | `@Public()` |
| **02** | `POST` | `/api/v1/auth/refresh-token` | Xoay vòng cấp cặp Access & Refresh Token mới (`FDD-01`) | `@Public()` |
| **03** | `POST` | `/api/v1/auth/logout` | Đăng xuất & hủy hiệu lực Refresh Token (`FDD-01`) | `Authenticated` |
| **04** | `GET` | `/api/v1/auth/profile` | Xem hồ sơ tài khoản & danh sách quyền hiện tại (`FDD-01`) | `Authenticated` |
| **05** | `PUT` | `/api/v1/auth/password` | Đổi mật khẩu & thu hồi toàn bộ Refresh Token cũ (`FDD-01`) | `Authenticated` |
| **06** | `GET` | `/api/v1/system-settings` | Lấy cấu hình tham số LAN, Stream & Watchdog (`FDD-02`) | `settings.read` |
| **07** | `PUT` | `/api/v1/system-settings` | Cập nhật cấu hình tham số hệ thống (`FDD-02`) | `settings.write` |
| **08** | `GET` | `/api/v1/devices/statistics` | Thống kê số lượng máy `total / online / offline / busy` (`FDD-03`, `FDD-06`) | `devices.read` |
| **09** | `GET` | `/api/v1/devices/lookup` | Tra cứu danh sách thiết bị rút gọn để chọn nhanh (`FDD-03`) | `devices.read` |
| **10** | `POST` | `/api/v1/devices/lan-scans` | Quét mạng LAN `:5555` & đồng bộ thiết bị theo `serial + mac` (`FDD-03`) | `devices.write` |
| **11** | `GET` | `/api/v1/devices` | Lấy danh sách thiết bị phân trang & lọc đa tiêu chí (`FDD-03`) | `devices.read` |
| **12** | `GET` | `/api/v1/devices/:id` | Xem chi tiết thông số phần cứng của 1 thiết bị (`FDD-03`) | `devices.read` |
| **13** | `PUT` | `/api/v1/devices/:id` | Cập nhật `slot_number`, `name`, `group_id`, `note` thiết bị (`FDD-03`) | `devices.write` |
| **14** | `PUT` | `/api/v1/devices/:id/status` | Khóa mềm / Mở khóa quản lý thiết bị (`FDD-03`) | `devices.write` |
| **15** | `DELETE` | `/api/v1/devices/:id` | Xóa cứng thiết bị chưa phát sinh phiên chạy/log (`FDD-03`) | `devices.delete` |
| **16** | `GET` | `/api/v1/device-groups/lookup` | Tra cứu danh sách nhóm thiết bị rút gọn (`FDD-05`) | `device_groups.read` |
| **17** | `GET` | `/api/v1/device-groups` | Lấy danh sách nhóm thiết bị phân trang kèm số lượng máy (`FDD-05`) | `device_groups.read` |
| **18** | `POST` | `/api/v1/device-groups` | Tạo mới nhóm thiết bị (`FDD-05`) | `device_groups.write` |
| **19** | `GET` | `/api/v1/device-groups/:id` | Xem chi tiết nhóm thiết bị (`FDD-05`) | `device_groups.read` |
| **20** | `PUT` | `/api/v1/device-groups/:id` | Cập nhật tên, mã màu, mô tả nhóm thiết bị (`FDD-05`) | `device_groups.write` |
| **21** | `PUT` | `/api/v1/device-groups/:id/devices` | Gán / cập nhật danh sách thiết bị thuộc nhóm (`FDD-05`) | `device_groups.write` |
| **22** | `PUT` | `/api/v1/device-groups/:id/status` | Khóa mềm / Mở khóa nhóm thiết bị (`FDD-05`) | `device_groups.write` |
| **23** | `DELETE` | `/api/v1/device-groups/:id` | Xóa cứng nhóm thiết bị chưa có máy hoặc phiên chạy (`FDD-05`) | `device_groups.delete` |
| **24** | `POST` | `/api/v1/streams/tickets` | Cấp vé ngắn hạn `stream_ticket` mở kết nối WebSocket (`FDD-06`, `FDD-07`) | `streams.read` |
| **25** | `POST` | `/api/v1/device-commands` | Gửi lệnh điều khiển nhanh (`reboot`, `wake`, `key_event`, `paste_text`) (`FDD-07`) | `streams.write` |
| **26** | `GET` | `/api/v1/apk-packages/lookup` | Tra cứu danh sách gói APK đang hoạt động (`FDD-08`) | `apk_packages.read` |
| **27** | `GET` | `/api/v1/apk-packages` | Lấy danh sách kho tệp APK phân trang (`FDD-08`) | `apk_packages.read` |
| **28** | `POST` | `/api/v1/apk-packages` | Upload tệp `.apk` mới vào kho lưu trữ (`FDD-08`) | `apk_packages.write` |
| **29** | `GET` | `/api/v1/apk-packages/:id` | Xem chi tiết thông tin gói APK (`FDD-08`) | `apk_packages.read` |
| **30** | `PUT` | `/api/v1/apk-packages/:id` | Cập nhật metadata gói APK (`name`, `version_name`, `description`) (`FDD-08`) | `apk_packages.write` |
| **31** | `PUT` | `/api/v1/apk-packages/:id/status` | Khóa mềm / Mở khóa gói APK (`FDD-08`) | `apk_packages.write` |
| **32** | `DELETE` | `/api/v1/apk-packages/:id` | Xóa gói APK chưa được kịch bản / phiên chạy tham chiếu (`FDD-08`) | `apk_packages.delete` |
| **33** | `GET` | `/api/v1/scripts/lookup` | Tra cứu danh sách kịch bản đang hoạt động (`FDD-09`) | `scripts.read` |
| **34** | `GET` | `/api/v1/scripts` | Lấy danh sách kịch bản tự động phân trang (`FDD-09`) | `scripts.read` |
| **35** | `POST` | `/api/v1/scripts` | Tạo mới kịch bản tự động lai kèm mảng `steps[]` (`FDD-09`) | `scripts.write` |
| **36** | `GET` | `/api/v1/scripts/:id` | Xem chi tiết kịch bản & danh sách bước lệnh (`FDD-09`) | `scripts.read` |
| **37** | `POST` | `/api/v1/scripts/:id/clones` | Nhân bản nhanh kịch bản mẫu thành bản sao mới (`FDD-09`) | `scripts.write` |
| **38** | `PUT` | `/api/v1/scripts/:id` | Cập nhật thông tin & danh sách bước lệnh kịch bản (`FDD-09`) | `scripts.write` |
| **39** | `PUT` | `/api/v1/scripts/:id/status` | Khóa mềm / Mở khóa kịch bản tự động (`FDD-09`) | `scripts.write` |
| **40** | `DELETE` | `/api/v1/scripts/:id` | Xóa kịch bản chưa phát sinh lịch sử phiên chạy (`FDD-09`) | `scripts.delete` |
| **41** | `GET` | `/api/v1/execution-jobs` | Lấy danh sách phiên chạy tác vụ phân trang (`FDD-10`, `FDD-12`) | `execution_jobs.read` |
| **42** | `POST` | `/api/v1/execution-jobs` | Khởi tạo phiên chạy kịch bản / cài APK bất đồng bộ (`202`) (`FDD-10`) | `execution_jobs.write` |
| **43** | `GET` | `/api/v1/execution-jobs/:id` | Xem chi tiết phiên chạy & tiến độ từng máy `device_results[]` (`FDD-12`) | `execution_jobs.read` |
| **44** | `PUT` | `/api/v1/execution-jobs/:id/job-status` | Dừng khẩn cấp phiên đang thực thi (`job_status = 'stopped'`) (`FDD-10`) | `execution_jobs.write` |
| **45** | `GET` | `/api/v1/execution-logs` | Tra cứu phân trang sổ nhật ký bước chạy bất biến (`FDD-12`) | `execution_logs.read` |
| **WS** | `WS` | `/ws/streams?ticket=<ticket>` | Kênh Binary Frame 38+ màn hình, điều khiển đồng bộ & push tiến độ (`FDD-06`, `FDD-07`, `FDD-12`) | `streams.read` / `streams.write` |

---

## Mục 3 — Đặc tả Chi tiết Từng Phân hệ API & Giao thức WebSocket

### 3.1. Phân hệ 1A: Xác thực & Bảo mật Tài khoản (`/api/v1/auth` — `FDD-01`)

#### [API #01] `POST /api/v1/auth/login` | Quyền: `@Public()` *(Throttler: tối đa 5 request / 60 giây / IP)*
- **Request Body:**
```json
{
  "username": "admin",
  "password": "StrongPassword@2026"
}
```
- **Bảng điều kiện Validate:**

| Trường | Bắt buộc | Kiểm tra |
|---|:---:|---|
| `username` | Có | Chuỗi `3..50` ký tự, chữ thường không chứa thẻ HTML |
| `password` | Có | Chuỗi `6..128` ký tự |

- **Logic xử lý ngầm tại Service:** Băm `password` bằng `sha512`, truy vấn `User` kèm populate `Role` (`permissions`); nếu sai trả `401 INVALID_CREDENTIALS`, nếu `user.status == 0` trả `403 ACCOUNT_LOCKED`; sinh `access_token` (JWT, hạn `15m`) và `refresh_token` ngẫu nhiên (băm `sha512` lưu vào `RefreshToken`, hạn `+7 ngày`), cập nhật `last_login_at`.
- **Response `200 OK`:**
```json
{
  "data": {
    "access_token": "eyJhbGciOiJIUzI1NiIs...",
    "refresh_token": "cf83e1357eefb8bdf1542850d66d8007...",
    "user": {
      "_id": "6760a1000000000000000002",
      "username": "admin",
      "full_name": "Quản trị viên BoxPhone",
      "role": {
        "_id": "6760a1000000000000000001",
        "name": "admin",
        "display_name": "Quản trị viên hệ thống",
        "permissions": ["settings.read", "settings.write", "devices.read", "devices.write", "devices.delete"]
      }
    }
  }
}
```
- **Mã lỗi có thể xảy ra:** `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS`, `403 ACCOUNT_LOCKED`, `429 TOO_MANY_REQUESTS`.

#### [API #02] `POST /api/v1/auth/refresh-token` | Quyền: `@Public()`
- **Request Body:** `{ "refresh_token": "cf83e1357eefb8bdf1542850d66d8007..." }`
- **Logic xử lý ngầm:** Băm `sha512` chuỗi gửi lên, tìm trong `RefreshToken`. Nếu không tồn tại, đã hết hạn (`expired_at < now`) hoặc đã bị thu hồi (`status == 0`) ➔ Trả `401 INVALID_REFRESH_TOKEN`. Nếu hợp lệ ➔ Cập nhật bản ghi cũ `status = 0, revoked_at = now` (**Rotation**), kiểm tra `User.status == 1` và cấp cặp `access_token` + `refresh_token` mới.
- **Response `200 OK`:** `{ "data": { "access_token": "...", "refresh_token": "..." } }`.

#### [API #03..#05] Đăng xuất, Xem Hồ sơ & Đổi Mật khẩu
- **`POST /api/v1/auth/logout`** (`Authenticated`): Nhận `{ "refresh_token": "..." }`, đặt `status = 0, revoked_at = now` ➔ `200 OK` `{ "data": { "message": "Đăng xuất thành công" } }`.
- **`GET /api/v1/auth/profile`** (`Authenticated`): Trả `{ "data": { "_id": "...", "username": "admin", "full_name": "...", "role": { ... } } }`.
- **`PUT /api/v1/auth/password`** (`Authenticated`):
  - Body: `{ "old_password": "...", "new_password": "..." }` (`new_password` `8..128` ký tự, khác `old_password`).
  - Logic ngầm: Kiểm tra `old_password` băm `sha512` khớp (sai trả `401 WRONG_PASSWORD`), cập nhật `password` mới và gọi `updateMany` thu hồi **toàn bộ** `RefreshToken` (`status = 0`) của người dùng đó.
  - Response `200 OK`: `{ "data": { "_id": "...", "message": "Đổi mật khẩu thành công, vui lòng đăng nhập lại" } }`.

---

### 3.2. Phân hệ 1B: Cấu hình Tham số Hệ thống (`/api/v1/system-settings` — `FDD-02`)

#### [API #06] `GET /api/v1/system-settings` (`settings.read`) & [API #07] `PUT /api/v1/system-settings` (`settings.write`)
- **Request Body (`PUT` — hỗ trợ `PartialType`):**
```json
{
  "lan_subnet": "192.168.1.1-254",
  "adb_port": 5555,
  "grid_fps": 3,
  "grid_max_size": 320,
  "focus_fps": 30,
  "focus_max_size": 1080,
  "focus_bitrate": 4000000,
  "heartbeat_interval_sec": 20
}
```
- **Bảng điều kiện Validate:**

| Trường | Bắt buộc | Kiểm tra |
|---|:---:|---|
| `lan_subnet` | Tùy chọn | Định dạng dải IPv4 LAN hợp lệ `A.B.C.start-end` (`1 <= start <= end <= 254`) |
| `adb_port` | Tùy chọn | Số nguyên `1..65535` |
| `grid_fps` / `focus_fps` | Tùy chọn | `grid_fps`: số nguyên `1..10`; `focus_fps`: số nguyên `15..60` |
| `grid_max_size` / `focus_max_size` | Tùy chọn | `grid_max_size`: `160..640`; `focus_max_size`: `480..1440` |
| `focus_bitrate` | Tùy chọn | Số nguyên `500000..16000000` (`0.5 Mbps..16 Mbps`) |
| `heartbeat_interval_sec` | Tùy chọn | Số nguyên `10..300` giây |

- **Response `200 OK`:** Trả toàn bộ object `SystemSetting` (`setting_key: "default"`) mới nhất sau khi cập nhật (`{ new: true }`), đồng thời phát tín hiệu nội bộ làm mới chu kỳ `DeviceWatchdogService`.

---

### 3.3. Phân hệ 2A: Quét Mạng LAN & Quản lý Thiết bị (`/api/v1/devices` — `FDD-03`, `FDD-06`)

> **Thứ tự khai báo Route bắt buộc trong `DevicesController`:** `GET /statistics` ➔ `GET /lookup` ➔ `POST /lan-scans` ➔ `GET /` ➔ `GET /:id` ➔ `PUT /:id` ➔ `PUT /:id/status` ➔ `DELETE /:id`.

#### [API #08] `GET /api/v1/devices/statistics` | Quyền: `devices.read`
- **Query Params:** `?group_id=<optional_object_id>`
- **Response `200 OK`:**
```json
{
  "data": {
    "total": 38,
    "online": 35,
    "offline": 3,
    "busy": 0
  }
}
```

#### [API #09] `GET /api/v1/devices/lookup` | Quyền: `devices.read`
- **Query Params:** `?group_id=...&connection_status=online`
- **Logic ngầm:** Chỉ lấy thiết bị `status = 1`, sắp xếp theo `slot_number ASC, name ASC`, chỉ `.select('_id serial slot_number name ip_address model screen_width screen_height connection_status group_id').lean()`.
- **Response `200 OK`:** `{ "data": [ { "_id": "...", "slot_number": 4, "name": "Máy 04 - SM-N770F", "serial": "RF8NA0XYGWV", "connection_status": "online", "screen_width": 1080, "screen_height": 2400 } ] }`.

#### [API #10] `POST /api/v1/devices/lan-scans` | Quyền: `devices.write` *(Throttler: tối đa 3 lần / 30 giây)*
- **Request Body:** `{ "lan_subnet": "192.168.1.1-254", "adb_port": 5555 }` *(tùy chọn; nếu bỏ trống tự lấy từ `SystemSetting`)*.
- **Logic xử lý ngầm tại `AdbManagerService`:**
  1. Quét song song TCP trên toàn dải IP với timeout `1500ms`, kết nối qua **1 đầu mối ADB duy nhất** của Backend.
  2. Với mỗi IP mở cổng `:5555`, đọc `ro.boot.serialno`, địa chỉ MAC `eth0` (`00:E0:9A:...`), `ro.product.model`, `ro.build.version.release`, `ro.build.version.sdk`, `ro.product.cpu.abi`, `wm size`, `wm density`, quyền `su`, mức pin.
  3. Dùng `bulkWrite` đối chiếu theo `serial` (hoặc `mac_address` nếu trùng phần cứng): nếu đã tồn tại thì **chỉ cập nhật `ip_address`, thông số màn hình, `connection_status = 'online'`, `last_seen_at`** và **giữ nguyên `slot_number`, `name`, `group_id`**; nếu là thiết bị mới tinh thì thêm mới vào bảng `Device` kèm sinh `unsign_search`.
- **Response `200 OK`:**
```json
{
  "data": {
    "lan_subnet": "192.168.1.1-254",
    "scanned_ips": 254,
    "online_found": 35,
    "newly_added": 0,
    "matched_updated": 35,
    "offline_count": 3
  }
}
```

#### [API #11] `GET /api/v1/devices` | Quyền: `devices.read`
- **Query Params chuẩn:** `?page=1&limit=20&keyword=...&status=1&group_id=...&connection_status=online&from_date=2026-12-01&to_date=2026-12-31`
- **Response `200 OK`:**
```json
{
  "data": {
    "items": [
      {
        "_id": "6760b2000000000000000004",
        "serial": "RF8NA0XYGWV",
        "mac_address": "00:E0:9A:1C:67:F8",
        "slot_number": 4,
        "name": "Máy 04 - SM-N770F",
        "ip_address": "192.168.1.42",
        "adb_port": 5555,
        "model": "SM-N770F",
        "android_version": "11",
        "sdk_int": 30,
        "is_rooted": true,
        "screen_width": 1080,
        "screen_height": 2400,
        "battery_level": 100,
        "connection_status": "online",
        "group": { "_id": "6760b1000000000000000001", "name": "Box 01 - Note 10 Lite", "color": "#10b981" },
        "last_seen_at": "2026-12-19T03:00:00.000Z",
        "status": 1,
        "createdAt": "2026-12-18T01:00:00.000Z",
        "updatedAt": "2026-12-19T03:00:00.000Z"
      }
    ],
    "pagination": { "page": 1, "limit": 20, "total": 38, "total_pages": 2 }
  }
}
```

#### [API #12..#15] Chi tiết, Cập nhật, Khóa mềm & Xóa Thiết bị
- **`GET /api/v1/devices/:id`** (`devices.read`): Kiểm tra `ObjectId.isValid(id)` (sai trả `400`), không thấy trả `404`; trả `{ "data": { ... } }`.
- **`PUT /api/v1/devices/:id`** (`devices.write`):
  - Body: `{ "slot_number": 4, "name": "Máy 04 - Note10L", "group_id": "6760b1000000000000000001", "note": "Máy chính" }`.
  - Validate & Logic: `slot_number` nguyên dương `1..500` (nếu trùng `slot_number` của máy khác trả `409 DUPLICATE_SLOT_NUMBER`); nếu truyền `group_id != null` phải kiểm tra nhóm tồn tại và `status = 1` (không có trả `404`); cập nhật lại `unsign_search`. Trả bản ghi mới nhất `200 OK`.
- **`PUT /api/v1/devices/:id/status`** (`devices.write`): Body `{ "status": 0 }` (`0` hoặc `1`). Nếu khóa `status = 0` khi máy đang `busy` chạy phiên tác vụ thì chặn `409 DEVICE_BUSY`. Trả `200 OK` `{ "data": { "_id": "...", "status": 0 } }`.
- **`DELETE /api/v1/devices/:id`** (`devices.delete`): Kiểm tra `connection_status == 'busy'`, `ExecutionJob.target_device_ids` và `ExecutionLog.device_id`. Nếu có tham chiếu ➔ Chặn `409 CONFLICT`; chưa có ➔ Xóa và trả `200 OK` `{ "data": { "_id": "...", "message": "Xóa thiết bị thành công" } }`.

---

### 3.4. Phân hệ 2B: Quản lý Nhóm Thiết bị (`/api/v1/device-groups` — `FDD-05`)

- **`GET /api/v1/device-groups/lookup`** (`#16`, đặt trên `/:id`) & **`GET /api/v1/device-groups`** (`#17`): Trả danh sách nhóm kèm trường tổng hợp `device_count` (số máy đang thuộc nhóm).
- **`POST /api/v1/device-groups`** (`#18`, `201 Created`) & **`PUT /api/v1/device-groups/:id`** (`#20`, `200 OK`):
  - Body: `{ "name": "Box 01 - Dàn Note 10 Lite", "color": "#10b981", "description": "Nhóm máy cấu hình cao" }`.
  - Validate: `name` bắt buộc khi tạo (`2..100` ký tự, cấm HTML, trùng tên trả `409 DUPLICATE_GROUP_NAME`), `color` khớp mã HEX `^#[0-9A-Fa-f]{6}$`; tự sinh `unsign_search`.
- **`GET /api/v1/device-groups/:id`** (`#19`, `200 OK`): Trả thông tin nhóm kèm danh sách thiết bị rút gọn thuộc nhóm.
- **`PUT /api/v1/device-groups/:id/devices`** (`#21`, `200 OK`):
  - Body: `{ "device_ids": ["6760b2000000000000000004", "6760b2000000000000000005"] }`.
  - Logic ngầm: Kiểm tra mọi phần tử là `ObjectId` tồn tại; dùng `updateMany` gỡ các máy cũ không còn trong mảng (`group_id = null`) và gán `group_id` cho các máy trong mảng. Trả `{ "data": { "_id": "...", "assigned_count": 2 } }`.
- **`PUT /api/v1/device-groups/:id/status`** (`#22`, `200 OK`): `{ "status": 0 }` ➔ `{ "data": { "_id": "...", "status": 0 } }`.
- **`DELETE /api/v1/device-groups/:id`** (`#23`, `200 OK`): Chặn `409 CONFLICT` nếu `Device.countDocuments({ group_id: id }) > 0` hoặc `ExecutionJob.countDocuments({ group_id: id }) > 0`.

---

### 3.5. Phân hệ 3: Truyền phát Màn hình & Điều khiển Đồng bộ (`/api/v1/streams/*`, `/api/v1/device-commands` & WebSocket `/ws/streams` — `FDD-06`, `FDD-07`)

#### [API #24] `POST /api/v1/streams/tickets` | Quyền: `streams.read`
- **Mục đích:** Cấp vé dùng 1 lần (`TTL = 60 giây`) lưu trên bộ nhớ RAM của Backend để trình duyệt mở kết nối WebSocket mà không cần đọc token từ `localStorage`.
- **Response `201 Created`:** `{ "data": { "stream_ticket": "st_9f82c1e4a7b3...", "ws_path": "/ws/streams", "expires_in_sec": 60 } }`.

#### [API #25] `POST /api/v1/device-commands` | Quyền: `streams.write`
- **Mục đích:** Gửi nhanh các lệnh hệ thống đồng loạt (`reboot`, `wake`, `key_event`, `paste_text`) từ bảng danh sách hoặc menu ngữ cảnh mà không cần mở khung phóng to.
- **Request Body:**
```json
{
  "device_ids": ["6760b2000000000000000004", "6760b2000000000000000005"],
  "command_type": "key_event",
  "key_code": 3,
  "unicode_text": null
}
```
- **Validate:** `device_ids` mảng tối thiểu 1 `ObjectId`; `command_type` $\in \{\texttt{reboot}, \texttt{wake}, \texttt{key\_event}, \texttt{paste\_text}\}$. Nếu tất cả thiết bị đích đều `offline` trả `502 DEVICE_ADB_UNREACHABLE`.
- **Response `200 OK`:** `{ "data": { "total": 2, "succeeded": 2, "failed": 0 } }`.

#### Đặc tả Giao thức WebSocket `/ws/streams?ticket=<stream_ticket>`

| Chiều | Tên Sự kiện (Event) | Định dạng Payload (`snake_case` / Binary) | Mô tả xử lý |
|:---:|---|---|---|
| **Client ➔ Server** | `stream:subscribe_grid` | `{ "device_ids": ["..."], "fps": 3, "max_size": 320 }` | Đăng ký nhận khung hình thu nhỏ `2–5 FPS` cho các máy đang hiển thị trên Tường màn hình |
| **Client ➔ Server** | `stream:unsubscribe_grid` | `{ "device_ids": ["..."] }` | Hủy nhận luồng các máy đã khuất tầm nhìn; nếu không còn người xem thì dừng `scrcpy-server` trên máy đó |
| **Client ➔ Server** | `stream:subscribe_focus` | `{ "master_device_id": "...", "slave_device_ids": ["..."], "fps": 30, "max_size": 1080, "bitrate": 4000000 }` | Nâng máy chính lên luồng `30–60 FPS` độ trễ `< 150ms` và gắn danh sách máy phụ đồng bộ |
| **Client ➔ Server** | `control:input` | `{ "master_device_id": "...", "slave_device_ids": ["..."], "action_type": "tap \| swipe \| touch_down \| touch_move \| touch_up \| key_event \| paste_text", "x_ratio": 0.5, "y_ratio": 0.72, "end_x_ratio": null, "end_y_ratio": null, "duration_ms": 250, "key_code": null, "unicode_text": null }` | Server nhân `(x_ratio, y_ratio)` với `(screen_width, screen_height)` riêng của từng máy (`1080x2220` vs `1080x2400`) và phát lệnh song song xuống máy Master + Slaves |
| **Server ➔ Client** | `stream:frame` | **Binary Buffer:** `[24 bytes ASCII device_id][1 byte codec_flag][4 bytes width/height][Frame Bytes]` | Đẩy trực tiếp dữ liệu khung hình nhị phân không qua Base64 để `<canvas>` / `VideoDecoder` giải mã tức thì |
| **Server ➔ Client** | `device:status_changed` | `{ "device_id": "...", "connection_status": "online", "ip_address": "192.168.1.42", "battery_level": 100, "current_job_id": null }` | Cập nhật tức thời trạng thái máy lên UI khi Watchdog `JOB-01` hoặc Worker thay đổi trạng thái |
| **Server ➔ Client** | `job:progress_updated` | `{ "job_id": "...", "ID": "JOB0001", "job_status": "running", "success_count": 12, "failed_count": 1, "device_result": { "device_id": "...", "device_status": "running", "current_loop": 1, "current_step": 4 } }` | Đẩy tiến độ thực thi kịch bản / cài APK thời gian thực từ Worker `JOB-02` |

---

### 3.6. Phân hệ 4A: Quản lý Kho Tệp Ứng dụng APK (`/api/v1/apk-packages` — `FDD-08`)

- **`GET /api/v1/apk-packages/lookup`** (`#26`, đặt trên `/:id`) & **`GET /api/v1/apk-packages`** (`#27`): Phân trang chuẩn `?page=1&limit=20&keyword=...&status=1&from_date=...&to_date=...`.
- **`POST /api/v1/apk-packages`** (`#28`, `apk_packages.write`, `201 Created`):
  - Content-Type: `multipart/form-data` gồm trường `file` (tệp `.apk`, tối đa `300MB`, kiểm tra magic bytes ZIP/APK, lưu qua `FilesService` theo tên `{slug}-{timestamp}.apk`) cùng các trường `name`, `package_name`, `version_name`, `description`.
  - Validate: `name`, `package_name` (khớp regex Android package `^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$`), `version_name` bắt buộc, cấm chứa HTML.
- **`GET /api/v1/apk-packages/:id`** (`#29`), **`PUT /api/v1/apk-packages/:id`** (`#30`), **`PUT /api/v1/apk-packages/:id/status`** (`#31`): Xem chi tiết, sửa metadata và khóa mềm.
- **`DELETE /api/v1/apk-packages/:id`** (`#32`, `apk_packages.delete`, `200 OK`): Chặn `409 CONFLICT` nếu `Script.countDocuments({ 'steps.apk_id': id }) > 0` hoặc `ExecutionJob.countDocuments({ apk_id: id }) > 0`; nếu chưa có tham chiếu thì xóa bản ghi DB và gọi `FilesService` xóa tệp vật lý.

---

### 3.7. Phân hệ 4B: Thiết kế & Quản lý Kịch bản Tự động Lai (`/api/v1/scripts` — `FDD-09`)

- **`GET /api/v1/scripts/lookup`** (`#33`, đặt trên `/:id`) & **`GET /api/v1/scripts`** (`#34`): Trả danh sách kịch bản phân trang (ẩn mảng `steps` nặng ở danh sách tổng, chỉ trả `total_steps`, `loop_count` để tối ưu `.select().lean()`).
- **`POST /api/v1/scripts`** (`#35`, `201 Created`) & **`PUT /api/v1/scripts/:id`** (`#38`, `200 OK`):
  - **Request Body mẫu:**
```json
{
  "name": "Kịch bản Mở App & Đăng nhập Tiếng Việt",
  "description": "Chạy tương thích cả S8 và Note 10 Lite",
  "loop_count": 1,
  "steps": [
    {
      "step_order": 1,
      "name": "Mở ứng dụng đích",
      "action_type": "open_app",
      "package_name": "com.example.targetapp",
      "delay_ms": 2500,
      "on_error": "stop_device"
    },
    {
      "step_order": 2,
      "name": "Bấm nút Đăng nhập qua UIAutomator",
      "action_type": "tap_selector",
      "selector_type": "text",
      "selector_value": "Đăng nhập",
      "timeout_ms": 10000,
      "delay_ms": 1000,
      "on_error": "stop_device"
    },
    {
      "step_order": 3,
      "name": "Nhập lời chào tiếng Việt Unicode",
      "action_type": "input_text",
      "input_text": "Xin chào hệ thống BoxPhone",
      "delay_ms": 1000,
      "on_error": "continue"
    },
    {
      "step_order": 4,
      "name": "Vuốt cuộn lên theo tỷ lệ màn hình",
      "action_type": "swipe_ratio",
      "x_ratio": 0.5,
      "y_ratio": 0.8,
      "end_x_ratio": 0.5,
      "end_y_ratio": 0.25,
      "duration_ms": 350,
      "delay_ms": 1500,
      "on_error": "continue"
    }
  ]
}
```
  - **Bảng điều kiện Validate (`@ValidateNested({ each: true })`):**

| Trường | Bắt buộc | Kiểm tra |
|---|:---:|---|
| `name` | Có (`POST`) | `2..150` ký tự, `unique` (trùng trả `409 DUPLICATE_SCRIPT_NAME`), cấm HTML |
| `loop_count` | Có | Số nguyên `1..1000` |
| `steps` | Có | Mảng từ `1..200` bước lệnh |
| `steps[].action_type` | Có | Thuộc `open_app`, `close_app`, `install_apk`, `tap_ratio`, `swipe_ratio`, `tap_selector`, `input_text`, `key_event`, `wait` |
| `steps[].x_ratio`, `y_ratio` | Theo lệnh | Bắt buộc thuộc `[0.0, 1.0]` khi `action_type` là `tap_ratio` hoặc `swipe_ratio` (`swipe_ratio` bắt buộc thêm `end_x_ratio`, `end_y_ratio`) |
| `steps[].selector_type/value` | Theo lệnh | Bắt buộc khi `action_type = 'tap_selector'` (`selector_type` thuộc `text`, `resource_id`, `content_desc`) |
| `steps[].apk_id` | Theo lệnh | Bắt buộc là `ObjectId` tồn tại trong `ApkPackage` (`status = 1`) khi `action_type = 'install_apk'` |

- **`GET /api/v1/scripts/:id`** (`#36`, `200 OK`): Trả chi tiết kịch bản kèm toàn bộ mảng `steps[]`.
- **`POST /api/v1/scripts/:id/clones`** (`#37`, `201 Created`): Tạo bản sao mới với tên `"<Tên gốc> (Bản sao <timestamp>)"`, sao chép nguyên vẹn `loop_count` & `steps[]`.
- **`PUT /api/v1/scripts/:id/status`** (`#39`, `200 OK`) & **`DELETE /api/v1/scripts/:id`** (`#40`, `200 OK` — chặn `409 CONFLICT` nếu kịch bản đã phát sinh `ExecutionJob` hoặc `ExecutionLog`).

---

### 3.8. Phân hệ 5: Điều phối Phiên Chạy Tác vụ & Nhật ký Thực thi (`/api/v1/execution-jobs`, `/api/v1/execution-logs` — `FDD-10`, `FDD-11`, `FDD-12`)

#### [API #42] `POST /api/v1/execution-jobs` | Quyền: `execution_jobs.write` | HTTP Header: **`202 Accepted`**
- **Request Body:**
```json
{
  "job_type": "run_script",
  "script_id": "6760c1000000000000000001",
  "apk_id": null,
  "group_id": null,
  "target_device_ids": [
    "6760b2000000000000000004",
    "6760b2000000000000000005"
  ]
}
```
- **Bảng điều kiện Validate & Ràng buộc:**
  - `job_type` $\in \{\texttt{run\_script}, \texttt{install\_apk}\}$: nếu `run_script` bắt buộc có `script_id` đang hoạt động (`status = 1`); nếu `install_apk` bắt buộc có `apk_id` đang hoạt động (`status = 1`).
  - Phải truyền `target_device_ids` (tối thiểu 1 máy) hoặc `group_id` (Server tự lấy toàn bộ máy `status = 1` trong nhóm).
  - Nếu có thiết bị đích đang bận (`connection_status == 'busy'`) ➔ Chặn `409 DEVICE_ALREADY_BUSY` (hoặc liệt kê rõ máy đang bận trong `details`) để chống 2 kịch bản đè nhau trên cùng 1 điện thoại.
- **Logic ngầm:** Sinh mã `ID` tự tăng (`"JOB0001"`), tạo bản ghi `ExecutionJob` (`job_status = 'pending'`), đánh dấu `connection_status = 'busy'` cho các máy đích, đẩy vào `ExecutionWorkerService` (`JOB-02`) và trả ngay `202 Accepted`.
- **Response `202 Accepted`:**
```json
{
  "data": {
    "job_id": "6760d1000000000000000001",
    "ID": "JOB0001",
    "job_status": "pending",
    "total_devices": 2,
    "message": "Đã đưa phiên thực thi vào hàng đợi xử lý ngầm"
  }
}
```

#### [API #41, #43, #44] Danh sách, Chi tiết & Dừng Khẩn cấp Phiên chạy
- **`GET /api/v1/execution-jobs`** (`#41`, `execution_jobs.read`): Lọc theo `?page=1&limit=20&keyword=JOB0001&job_type=run_script&job_status=running&script_id=...&from_date=2026-12-01&to_date=2026-12-31` (ẩn `device_results` nặng ở danh sách tổng, chỉ trả `total_devices`, `success_count`, `failed_count`).
- **`GET /api/v1/execution-jobs/:id`** (`#43`, `execution_jobs.read`): Trả chi tiết phiên kèm toàn bộ mảng `device_results[]` (populate tên & `slot_number` thiết bị).
- **`PUT /api/v1/execution-jobs/:id/job-status`** (`#44`, `execution_jobs.write`):
  - Body: `{ "job_status": "stopped" }`.
  - Logic ngầm: Nếu phiên đã `completed` / `failed` / `stopped` trả `409 JOB_ALREADY_FINISHED`; nếu đang `pending` / `running` thì bật cờ hủy tức thời trong `ExecutionWorkerService`, giải phóng các thiết bị về `online` và trả `200 OK` `{ "data": { "_id": "...", "job_status": "stopped" } }`.

#### [API #45] `GET /api/v1/execution-logs` | Quyền: `execution_logs.read` *(Bất biến theo SoD — Chỉ Đọc)*
- **Query Params:** `?page=1&limit=50&job_id=...&device_id=...&script_id=...&log_status=failed&keyword=...&from_date=2026-12-01&to_date=2026-12-31`
- **Response `200 OK`:**
```json
{
  "data": {
    "items": [
      {
        "_id": "6760e1000000000000000099",
        "job_id": "6760d1000000000000000001",
        "device": { "_id": "6760b2000000000000000004", "slot_number": 4, "name": "Máy 04 - SM-N770F" },
        "loop_index": 1,
        "step_order": 2,
        "action_type": "tap_selector",
        "log_status": "success",
        "duration_ms": 640,
        "message": "Đã chạm phần tử UIAutomator text='Đăng nhập' tại tọa độ (540, 1780)",
        "error_detail": null,
        "createdAt": "2026-12-19T03:05:12.400Z"
      }
    ],
    "pagination": { "page": 1, "limit": 50, "total": 1, "total_pages": 1 }
  }
}
```

---

## Mục 4 — Bảng Tổng hợp Điều kiện Chặn xóa (`403 / 409`), 8 Tầng Mã Lỗi & Chuẩn Postman

### 4.1. Bảng Chính sách Xóa & Điều kiện Chặn Xóa (`409 CONFLICT`)

| Endpoint / Tài nguyên | Chính sách xóa | Các `Bảng.Trường` kiểm tra tham chiếu | Mã lỗi & Thông báo chuẩn khi chặn |
|---|---|---|---|
| `User`, `Role` | **Không mở `DELETE`** | — | Chỉ cho phép khóa mềm `status = 0`; cấm tự khóa chính mình (`403 CANNOT_LOCK_SELF`). |
| `SystemSetting`, `RefreshToken`, `ExecutionJob`, `ExecutionLog` | **Không mở `DELETE`** | — | Bảo toàn cấu hình gốc và sổ nhật ký thực thi bất biến theo nguyên tắc SoD. |
| `DELETE /api/v1/devices/:id` | Xóa có điều kiện | `Device.connection_status == 'busy'`, `ExecutionJob.target_device_ids`, `ExecutionLog.device_id` | `409 DEVICE_IN_USE`: *"Thiết bị đang bận hoặc đã có lịch sử thực thi, vui lòng chuyển sang khóa mềm"* |
| `DELETE /api/v1/device-groups/:id` | Xóa có điều kiện | `Device.group_id`, `ExecutionJob.group_id` | `409 DEVICE_GROUP_IN_USE`: *"Nhóm đang chứa thiết bị hoặc đã gắn với phiên chạy, vui lòng gỡ máy hoặc khóa mềm"* |
| `DELETE /api/v1/apk-packages/:id` | Xóa có điều kiện | `Script.steps.apk_id`, `ExecutionJob.apk_id` | `409 APK_PACKAGE_IN_USE`: *"Gói APK đang được kịch bản hoặc phiên cài đặt tham chiếu, vui lòng khóa mềm"* |
| `DELETE /api/v1/scripts/:id` | Xóa có điều kiện | `ExecutionJob.script_id`, `ExecutionLog.script_id` | `409 SCRIPT_IN_USE`: *"Kịch bản đã phát sinh lịch sử thực thi, vui lòng chuyển sang khóa mềm"* |

### 4.2. Thứ tự 8 Tầng Kiểm soát Request & Bảng Mã Lỗi Toàn Hệ thống

Mọi response lỗi đều đặt HTTP Status ở Header (không có `statusCode` trong body) và tuân thủ đúng cấu trúc:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dữ liệu đầu vào không hợp lệ",
    "details": [{ "field": "slot_number", "message": "Số thứ tự ô máy phải là số nguyên dương" }]
  }
}
```

| Thứ tự ưu tiên | HTTP Header | Nhóm Mã lỗi (`error.code`) | Tầng xử lý & Trường hợp kích hoạt |
|:---:|:---:|---|---|
| **Tầng 1** | `401` | `UNAUTHORIZED`, `TOKEN_EXPIRED`, `INVALID_CREDENTIALS`, `INVALID_REFRESH_TOKEN`, `WRONG_PASSWORD` | `JwtAuthGuard` / `AuthService`: Thiếu token, token hết hạn/sai, sai mật khẩu, refresh token đã thu hồi |
| **Tầng 2** | `403` | `FORBIDDEN`, `ACCOUNT_LOCKED`, `CANNOT_LOCK_SELF` | `RolesGuard`: Thiếu quyền `<resource>.<action>` hoặc tài khoản bị khóa (`status = 0`) |
| **Tầng 3** | `400` | `VALIDATION_ERROR`, `INVALID_OBJECT_ID`, `INVALID_APK_FILE` | `ValidationPipe`: Sai kiểu DTO, chứa thẻ HTML bị cấm, `:id` không phải `ObjectId`, tệp upload không phải `.apk` |
| **Tầng 4** | `404` | `NOT_FOUND`, `FOREIGN_KEY_NOT_FOUND` | `Service`: Không tìm thấy bản ghi theo `:id` hoặc khóa ngoại (`group_id`, `apk_id`, `script_id`) không tồn tại / đã khóa |
| **Tầng 5** | `409` | `CONFLICT`, `DUPLICATE_VALUE`, `DEVICE_IN_USE`, `DEVICE_GROUP_IN_USE`, `APK_PACKAGE_IN_USE`, `SCRIPT_IN_USE`, `DEVICE_ALREADY_BUSY`, `JOB_ALREADY_FINISHED` | `Service`: Trùng trường `unique` (`name`, `serial`, `slot_number`) hoặc vi phạm toàn vẹn tham chiếu khi xóa / chạy đè máy đang bận |
| **Tầng 6** | `429` | `TOO_MANY_REQUESTS` | `ThrottlerGuard`: Quá 5 lần đăng nhập / 60s hoặc spam quét mạng LAN |
| **Tầng 7** | `502` / `504` | `DEVICE_ADB_UNREACHABLE`, `DEVICE_COMMAND_TIMEOUT` | `AdbManagerService`: Thiết bị Android đích mất kết nối `:5555` đột ngột hoặc quá hạn phản hồi lệnh trực tiếp |
| **Tầng 8** | `500` | `INTERNAL_SERVER_ERROR` | `HttpExceptionFilter`: Lỗi hệ thống bất ngờ (ghi log qua `nestjs-pino` kèm Correlation ID, tuyệt đối không lộ stack trace) |

### 4.3. Quy chuẩn Thiết lập Collection Kiểm thử Postman
- Tổ chức thành **5 Folder chính** khớp 5 Phân hệ FDD, tên mỗi Request gắn kèm mã FDD (ví dụ: `[FDD-03] POST Quét mạng LAN :5555`).
- Sử dụng biến môi trường đồng bộ: `{{base_url}}` (`http://localhost:1860/api/v1`), `{{access_token}}`, `{{refresh_token}}`, `{{device_id}}`, `{{group_id}}`, `{{apk_id}}`, `{{script_id}}`, `{{job_id}}`.
- Cấu hình `Bearer Token` (`{{access_token}}`) ở cấp Root Collection để các Request con kế thừa (`Inherit auth from parent`).
