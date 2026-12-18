# BƯỚC 5: THIẾT KẾ CƠ SỞ DỮ LIỆU & BẢNG ĐẶC TẢ 4 CỘT (MONGODB DATABASE SPECIFICATION)

> **Tham chiếu đầu vào:**
> - [`md/analysis/3-dfd-context-diagram.md`](../3-dfd-context-diagram.md) *(Bảng 5 Cột: Dữ liệu Input / Output của 14 hành động)*
> - [`md/analysis/4-fdd-and-rbac.md`](../4-fdd-and-rbac.md) *(12 Chức năng Cấp 2, Nhịp IPO Cấp 3 & Ma trận RBAC / 10 Bảng DB dự kiến)*
> - **Sơ đồ Đặc tả 4 Cột Draw.io trực quan:** [`md/analysis/db/5-database-design.drawio`](./5-database-design.drawio)
>
> **Đầu ra phục vụ trực tiếp cho:**
> - Bước 6: Đặc tả Tài liệu RESTful API (`md/analysis/6-api-specification.md`)
> - Bước 7: Triển khai Mongoose Schema & DTO Validation tại Backend NestJS 11

---

## 1. Tổng quan Ánh xạ từ FDD sang 10 Collection (`PascalCase`) & Sơ đồ Liên kết ERD

### 1.1. Quy tắc Chuẩn hóa Áp dụng Xuyên suốt
- **Tên Collection (`PascalCase` tường minh):** Khai báo `{ collection: '<CollectionName>', timestamps: true }` cho toàn bộ 10 bảng: `Role`, `User`, `RefreshToken`, `SystemSetting`, `DeviceGroup`, `Device`, `ApkPackage`, `Script`, `ExecutionJob`, `ExecutionLog`.
- **Tên Trường (`snake_case`):** 100% trường dữ liệu dùng `snake_case` *(ngoại lệ duy nhất theo chuẩn: `_id`, `ID`, `createdAt`, `updatedAt`)*.
- **Cơ chế Định danh (`_id` vs `ID`):**
  - `_id` (`ObjectId`): Khóa chính kỹ thuật & khóa ngoại tham chiếu (`ref`) bắt buộc trên mọi bảng.
  - `ID` (`String, unique`): Chỉ áp dụng cho bảng phiên chạy tác vụ **`ExecutionJob`** (`JOB0001`, `JOB0002`...) để phục vụ tra cứu đối soát phiên chạy nhanh trên giao diện. Bảng **`Device`** định danh vật lý bằng `serial` (`unique`) + `mac_address` (`Partial Unique`) + `slot_number` (`Partial Unique`), không sinh dư trường `ID`.
- **Khóa mềm vs Trạng thái Vận hành:** Trường `status: Number, Index, default = 1` (`1`: hoạt động, `0`: khóa mềm/thu hồi) được tách biệt hoàn toàn với `Device.connection_status`, `ExecutionJob.job_status` và `ExecutionLog.log_status`.

### 1.2. Sơ đồ Quan hệ Thực thể (`erDiagram`)

```mermaid
%%{init: {'theme': 'dark', 'themeVariables': {'fontSize': '13px'}}}%%
erDiagram
    Role ||--o{ User : "role_id"
    User ||--o{ RefreshToken : "user_id"
    User ||--o{ ExecutionJob : "triggered_by"
    DeviceGroup ||--o{ Device : "group_id"
    DeviceGroup ||--o{ ExecutionJob : "group_id"
    ApkPackage ||--o{ Script : "steps.apk_id"
    ApkPackage ||--o{ ExecutionJob : "apk_id"
    Script ||--o{ ExecutionJob : "script_id"
    Script ||--o{ ExecutionLog : "script_id"
    ExecutionJob ||--o{ ExecutionLog : "job_id"
    Device ||--o{ ExecutionLog : "device_id"
    ExecutionJob |o--o{ Device : "target_device_ids / current_job_id"

    Role {
        ObjectId _id PK
        String name UK
        Array permissions
        Number status
    }
    User {
        ObjectId _id PK
        String username UK
        String password
        ObjectId role_id FK
        String unsign_search
        Number status
    }
    RefreshToken {
        ObjectId _id PK
        ObjectId user_id FK
        String token UK
        Date expired_at
        Number status
    }
    SystemSetting {
        ObjectId _id PK
        String setting_key UK
        String lan_subnet
        Number adb_port
        Number grid_fps
        Number focus_fps
        Number status
    }
    DeviceGroup {
        ObjectId _id PK
        String name UK
        String color
        String unsign_search
        Number status
    }
    Device {
        ObjectId _id PK
        String serial UK
        String mac_address UK
        Number slot_number UK
        String ip_address
        ObjectId group_id FK
        String connection_status
        String unsign_search
        Number status
    }
    ApkPackage {
        ObjectId _id PK
        String name
        String package_name
        String version_name
        String file_path
        String unsign_search
        Number status
    }
    Script {
        ObjectId _id PK
        String name UK
        Number loop_count
        Array steps
        String unsign_search
        Number status
    }
    ExecutionJob {
        ObjectId _id PK
        String ID UK
        String job_type
        ObjectId script_id FK
        ObjectId apk_id FK
        Array target_device_ids
        Array device_results
        String job_status
        Number status
    }
    ExecutionLog {
        ObjectId _id PK
        ObjectId job_id FK
        ObjectId device_id FK
        ObjectId script_id FK
        Number step_order
        String log_status
        Number status
    }
```

---

## 2. Bảng Đặc tả Chi tiết 4 Cột cho 10 Collection & 2 Sub-Schema Nhúng

### 2.1. Collection `Role` — Vai trò & Danh mục Quyền RBAC *(Ánh xạ `FDD-01`)*
> **Khai báo Mongoose:** `{ collection: 'Role', timestamps: true }` | **Chính sách xóa:** Cấm `DELETE` cứng (chỉ khóa mềm `status = 0`).

| field | type | required | des |
|---|---|---|---|
| _id | ObjectId | true | _id hệ thống tự sinh |
| name | String, unique | true | Mã vai trò duy nhất viết thường không dấu (ví dụ: `'admin'`) |
| display_name | String | true | Tên hiển thị tiếng Việt của vai trò (ví dụ: `'Quản trị viên hệ thống'`) |
| permissions | Array\<String\> | true, default : [ ] | Danh sách mã quyền chuẩn `'<resource>.<action>'` với `action` thuộc `'read'`, `'write'`, `'delete'` |
| description | String | false, default: null | Mô tả phạm vi quyền hạn của vai trò |
| status | Number, Index | true, default = 1 | Trạng thái hoạt động (`1`: đang hoạt động, `0`: dừng hoạt động / khóa mềm) |
| createdAt | Date | true | Thời điểm tạo bản ghi (`timestamps` tự sinh) |
| updatedAt | Date | true | Thời điểm cập nhật gần nhất (`timestamps` tự sinh) |

---

### 2.2. Collection `User` — Tài khoản Quản trị viên *(Ánh xạ `FDD-01`)*
> **Khai báo Mongoose:** `{ collection: 'User', timestamps: true }` | **Chính sách xóa:** Cấm `DELETE` cứng (chỉ khóa mềm `status = 0`, thu hồi toàn bộ `RefreshToken` khi khóa).

| field | type | required | des |
|---|---|---|---|
| _id | ObjectId | true | _id hệ thống tự sinh |
| username | String, unique | true | Tên đăng nhập duy nhất của Chủ hệ thống (chữ thường, không chứa HTML) |
| password | String | true | Mật khẩu đã mã hóa chuẩn `sha512` (bắt buộc khai báo `select: false` trong Schema) |
| full_name | String | true | Họ và tên hiển thị của quản trị viên |
| role_id | ObjectId, Index | true | Khóa ngoại tham chiếu `Role._id` |
| last_login_at | Date | false, default: null | Thời điểm đăng nhập thành công gần nhất |
| unsign_search | String, Index | true | Chuỗi tìm kiếm tiếng Việt tự sinh (lưu cả có dấu và không dấu chữ thường của `username`, `full_name`) |
| status | Number, Index | true, default = 1 | Trạng thái tài khoản (`1`: đang hoạt động, `0`: đã khóa — không cho đăng nhập hoặc refresh token) |
| createdAt | Date | true | Thời điểm tạo bản ghi (`timestamps` tự sinh) |
| updatedAt | Date | true | Thời điểm cập nhật gần nhất (`timestamps` tự sinh) |

---

### 2.3. Collection `RefreshToken` — Phiên Làm mới Token JWT *(Ánh xạ `FDD-01`)*
> **Khai báo Mongoose:** `{ collection: 'RefreshToken', timestamps: true }` | **Chính sách xóa:** Cấm `DELETE` từ API ngoài; thu hồi bằng `status = 0` khi Rotation / Đăng xuất / Đổi mật khẩu.

| field | type | required | des |
|---|---|---|---|
| _id | ObjectId | true | _id hệ thống tự sinh |
| user_id | ObjectId, Index | true | Khóa ngoại tham chiếu `User._id` sở hữu phiên đăng nhập |
| token | String, unique | true | Giá trị Refresh Token đã băm chuẩn `sha512` |
| user_agent | String | false, default: null | Thông tin trình duyệt và hệ điều hành khởi tạo phiên |
| ip_address | String | false, default: null | Địa chỉ IPv4 của trình duyệt khi đăng nhập / làm mới phiên |
| expired_at | Date, Index | true | Thời điểm hết hạn của Refresh Token (mặc định `+7 ngày` kể từ lúc cấp) |
| revoked_at | Date | false, default: null | Thời điểm phiên bị thu hồi hoặc đã xoay vòng sang token mới |
| status | Number, Index | true, default = 1 | Trạng thái hiệu lực của token (`1`: còn hiệu lực, `0`: đã thu hồi / đã xoay vòng) |
| createdAt | Date | true | Thời điểm cấp phát token (`timestamps` tự sinh) |
| updatedAt | Date | true | Thời điểm cập nhật trạng thái gần nhất (`timestamps` tự sinh) |

---

### 2.4. Collection `SystemSetting` — Cấu hình Tham số Nền tảng *(Ánh xạ `FDD-02`, `FDD-04`, `FDD-06`)*
> **Khai báo Mongoose:** `{ collection: 'SystemSetting', timestamps: true }` | **Chính sách xóa:** Bản ghi Singleton (`setting_key = 'default'`), cấm `DELETE`.

| field | type | required | des |
|---|---|---|---|
| _id | ObjectId | true | _id hệ thống tự sinh |
| setting_key | String, unique | true, default = 'default' | Khóa định danh cấu hình duy nhất của hệ thống (`'default'`) |
| lan_subnet | String | true, default = '192.168.1.1-254' | Dải IPv4 mạng LAN mặc định để quét thiết bị BoxPhone |
| adb_port | Number | true, default = 5555 | Cổng TCP mặc định giao tiếp ADB over LAN (`1..65535`) |
| grid_fps | Number | true, default = 3 | Số khung hình/giây mặc định cho chế độ tường màn hình 38+ máy (`1..10`) |
| grid_max_size | Number | true, default = 320 | Kích thước cạnh tối đa (px) của khung hình thu nhỏ trên Grid Wall |
| focus_fps | Number | true, default = 30 | Số khung hình/giây mặc định khi mở phóng to hoặc chọn máy Master đồng bộ (`15..60`) |
| focus_max_size | Number | true, default = 1080 | Kích thước cạnh tối đa (px) cho luồng điều khiển chi tiết Focus / Master |
| focus_bitrate | Number | true, default = 4000000 | Mức Bitrate luồng H.264 (bps) ở chế độ điều khiển trực tiếp (mặc định `4 Mbps`) |
| heartbeat_interval_sec | Number | true, default = 20 | Chu kỳ chạy ngầm (giây) của Watchdog `JOB-01` kiểm tra kết nối `:5555` |
| status | Number, Index | true, default = 1 | Trạng thái cấu hình (`1`: đang áp dụng, `0`: tạm ngưng) |
| createdAt | Date | true | Thời điểm khởi tạo cấu hình (`timestamps` tự sinh) |
| updatedAt | Date | true | Thời điểm cập nhật cấu hình gần nhất (`timestamps` tự sinh) |

---

### 2.5. Collection `DeviceGroup` — Nhóm Thiết bị BoxPhone *(Ánh xạ `FDD-05`)*
> **Khai báo Mongoose:** `{ collection: 'DeviceGroup', timestamps: true }` | **Chính sách xóa:** Chặn `409 CONFLICT` nếu đang có `Device.group_id` hoặc `ExecutionJob.group_id` tham chiếu.

| field | type | required | des |
|---|---|---|---|
| _id | ObjectId | true | _id hệ thống tự sinh |
| name | String, unique | true | Tên nhóm thiết bị duy nhất (ví dụ: `'Box 01 - Dàn Note 10 Lite'`) |
| color | String | true, default = '#10b981' | Mã màu HEX hiển thị thẻ phân nhóm trên giao diện tường màn hình |
| description | String | false, default: null | Mô tả mục đích vận hành của nhóm máy |
| unsign_search | String, Index | true | Chuỗi tìm kiếm tiếng Việt tự sinh (có dấu & không dấu chữ thường của `name`, `description`) |
| status | Number, Index | true, default = 1 | Trạng thái nhóm (`1`: đang hoạt động, `0`: khóa mềm) |
| createdAt | Date | true | Thời điểm tạo bản ghi (`timestamps` tự sinh) |
| updatedAt | Date | true | Thời điểm cập nhật gần nhất (`timestamps` tự sinh) |

---

### 2.6. Collection `Device` — Thiết bị Điện thoại Android BoxPhone *(Ánh xạ `FDD-03`, `FDD-04`, `FDD-06`, `FDD-07`)*
> **Khai báo Mongoose:** `{ collection: 'Device', timestamps: true }` | **Chính sách xóa:** Chặn `409 CONFLICT` nếu máy đang `busy` hoặc đã phát sinh `ExecutionJob` / `ExecutionLog`.

| field | type | required | des |
|---|---|---|---|
| _id | ObjectId | true | _id hệ thống tự sinh |
| serial | String, unique | true | Mã Serial phần cứng cố định đọc từ `ro.boot.serialno` (ví dụ: `'RF8NA0XYGWV'`, `'ce0218225d8bb73b02'`) |
| mac_address | String, Partial Unique Index | false, default: null | Địa chỉ MAC cổng Ethernet OTG `eth0` (`'00:E0:9A:xx:xx:xx'`, chỉ áp dụng `unique` khi giá trị là chuỗi khác `null`) |
| slot_number | Number, Partial Unique Index | false, default: null | Số thứ tự vị trí ô vật lý trên BoxPhone (`1..38`, chỉ áp dụng `unique` khi giá trị là số khác `null`) |
| name | String | true | Tên hiển thị của điện thoại trên tường màn hình (mặc định sinh từ `slot_number` + `model`, cho phép Admin sửa) |
| ip_address | String, Index | true | Địa chỉ IPv4 hiện tại trên mạng LAN (tự động cập nhật khi quét LAN `:5555` dù Router đổi DHCP) |
| adb_port | Number | true, default = 5555 | Cổng TCP kết nối ADB của thiết bị |
| model | String | false, default: null | Mã dòng máy phần cứng (ví dụ: `'SM-G950F'`, `'SM-N770F'`) |
| android_version | String | false, default: null | Phiên bản hệ điều hành Android (ví dụ: `'9'`, `'11'`) |
| sdk_int | Number | false, default = 0 | Cấp độ Android SDK API (ví dụ: `28`, `30`) |
| cpu_abi | String | false, default: null | Kiến trúc CPU của thiết bị (ví dụ: `'arm64-v8a'`) |
| is_rooted | Boolean | true, default: false | Cờ đánh dấu thiết bị có quyền Root (`/system/bin/su`) hay không |
| screen_width | Number | true, default = 1080 | Chiều rộng độ phân giải màn hình thực tế (px) dùng để quy đổi `x_ratio` |
| screen_height | Number | true, default = 2220 | Chiều cao độ phân giải màn hình thực tế (px) dùng để quy đổi `y_ratio` (`2220` với S8, `2400` với Note 10 Lite) |
| screen_density | Number | true, default = 420 | Mật độ điểm ảnh màn hình (`dpi`) |
| battery_level | Number | true, default = 100 | Phần trăm mức pin / nguồn đọc từ thiết bị (`0..100`) |
| group_id | ObjectId, Index | false, default: null | Khóa ngoại tham chiếu `DeviceGroup._id` (`null` nếu chưa gán vào nhóm nào) |
| connection_status | String, Index | true, default = 'offline' | Trạng thái kết nối thực tế (`'online'`: sẵn sàng, `'offline'`: ngắt kết nối `:5555`, `'busy'`: đang thực thi phiên chạy) |
| current_job_id | ObjectId | false, default: null | Khóa ngoại tham chiếu `ExecutionJob._id` đang chạy trên máy (`null` khi máy rảnh) |
| last_seen_at | Date | false, default: null | Mốc thời gian gần nhất máy phản hồi kết nối ADB thành công |
| note | String | false, default: null | Ghi chú quản lý riêng của Admin cho thiết bị |
| unsign_search | String, Index | true | Chuỗi tìm kiếm tiếng Việt tự sinh (`serial`, `mac_address`, `name`, `ip_address`, `model`, `note`) |
| status | Number, Index | true, default = 1 | Trạng thái quản lý (`1`: đang vận hành & quét Watchdog, `0`: khóa mềm tạm ngừng quản lý) |
| createdAt | Date | true | Thời điểm thêm thiết bị lần đầu (`timestamps` tự sinh) |
| updatedAt | Date | true | Thời điểm cập nhật gần nhất (`timestamps` tự sinh) |

---

### 2.7. Collection `ApkPackage` — Kho Tệp Ứng dụng APK *(Ánh xạ `FDD-08`)*
> **Khai báo Mongoose:** `{ collection: 'ApkPackage', timestamps: true }` | **Chính sách xóa:** Chặn `409 CONFLICT` nếu đang được `Script.steps.apk_id` hoặc `ExecutionJob.apk_id` tham chiếu.

| field | type | required | des |
|---|---|---|---|
| _id | ObjectId | true | _id hệ thống tự sinh |
| name | String | true | Tên gợi nhớ của ứng dụng trong kho lưu trữ APK |
| package_name | String, Index | true | Định danh gói ứng dụng Android (ví dụ: `'com.ss.android.ugc.trill'`) |
| version_name | String | true | Chuỗi phiên bản ứng dụng (ví dụ: `'35.1.4'`) |
| file_name | String | true | Tên tệp lưu trên đĩa đã chuẩn hóa không dấu `'{slug}-{timestamp}.apk'` |
| file_path | String | true | Đường dẫn lưu trữ tệp vật lý được quản lý tập trung qua `FilesService` |
| file_size | Number | true, default = 0 | Kích thước tệp `.apk` tính theo đơn vị byte |
| description | String | false, default: null | Ghi chú về bản cài đặt hoặc hướng dẫn sử dụng |
| unsign_search | String, Index | true | Chuỗi tìm kiếm tiếng Việt tự sinh (`name`, `package_name`, `version_name`, `description`) |
| status | Number, Index | true, default = 1 | Trạng thái gói APK (`1`: cho phép chọn cài đặt, `0`: khóa mềm) |
| createdAt | Date | true | Thời điểm tải tệp lên kho (`timestamps` tự sinh) |
| updatedAt | Date | true | Thời điểm cập nhật gần nhất (`timestamps` tự sinh) |

---

### 2.8. Collection `Script` & Sub-Schema `ScriptStep` — Kịch bản Tự động Lai *(Ánh xạ `FDD-09`)*
> **Khai báo Mongoose:** `{ collection: 'Script', timestamps: true }` | **Chính sách xóa:** Chặn `409 CONFLICT` nếu đã có `ExecutionJob.script_id` hoặc `ExecutionLog.script_id` tham chiếu.

#### A. Bảng chính `Script`

| field | type | required | des |
|---|---|---|---|
| _id | ObjectId | true | _id hệ thống tự sinh |
| name | String, unique | true | Tên kịch bản tự động duy nhất |
| description | String | false, default: null | Mô tả mục đích và lưu ý khi chạy kịch bản |
| loop_count | Number | true, default = 1 | Số lần lặp lại toàn bộ chuỗi bước lệnh trên mỗi thiết bị (`>= 1`) |
| steps | Array\<ScriptStep\> | true, default : [ ] | Danh sách nhúng các bước lệnh tuần tự (cấu trúc chi tiết từng phần tử tại Bảng B `ScriptStep`) |
| total_steps | Number | true, default = 0 | Tổng số bước lệnh hiện có trong mảng `steps` (Server tự gán khi tạo/cập nhật) |
| unsign_search | String, Index | true | Chuỗi tìm kiếm tiếng Việt tự sinh (`name`, `description`) |
| status | Number, Index | true, default = 1 | Trạng thái kịch bản (`1`: sẵn sàng chạy, `0`: khóa mềm / tạm dừng sử dụng) |
| createdAt | Date | true | Thời điểm tạo kịch bản (`timestamps` tự sinh) |
| updatedAt | Date | true | Thời điểm chỉnh sửa gần nhất (`timestamps` tự sinh) |

#### B. Sub-Schema nhúng `ScriptStep` *(Cấu trúc mỗi phần tử trong `Script.steps[]`, `_id: false`)*

| field | type | required | des |
|---|---|---|---|
| step_order | Number | true | Số thứ tự thực thi của bước lệnh trong kịch bản (`1, 2, 3...`) |
| name | String | true | Nhãn mô tả ngắn gọn bước thao tác để hiển thị trên UI & dòng Log |
| action_type | String | true | Loại lệnh thực thi (`'open_app'`, `'close_app'`, `'install_apk'`, `'tap_ratio'`, `'swipe_ratio'`, `'tap_selector'`, `'input_text'`, `'key_event'`, `'wait'`) |
| x_ratio | Number | false, default: null | Tỷ lệ tọa độ ngang điểm bắt đầu (`0.0 ➔ 1.0`) cho lệnh `'tap_ratio'` / `'swipe_ratio'` |
| y_ratio | Number | false, default: null | Tỷ lệ tọa độ dọc điểm bắt đầu (`0.0 ➔ 1.0`) cho lệnh `'tap_ratio'` / `'swipe_ratio'` |
| end_x_ratio | Number | false, default: null | Tỷ lệ tọa độ ngang điểm kết thúc (`0.0 ➔ 1.0`) cho lệnh `'swipe_ratio'` |
| end_y_ratio | Number | false, default: null | Tỷ lệ tọa độ dọc điểm kết thúc (`0.0 ➔ 1.0`) cho lệnh `'swipe_ratio'` |
| duration_ms | Number | true, default = 300 | Thời lượng nhấn giữ hoặc vuốt tính bằng mili-giây (`ms`) |
| selector_type | String | false, default: null | Tiêu chí tìm phần tử XML `UIAutomator` khi `action_type = 'tap_selector'` (`'text'`, `'resource_id'`, `'content_desc'`) |
| selector_value | String | false, default: null | Giá trị chuỗi cần khớp của phần tử `UIAutomator` (ví dụ: `'Đăng nhập'`, `'com.app:id/btn_submit'`) |
| input_text | String | false, default: null | Nội dung văn bản tiếng Việt Unicode cần dán qua Clipboard khi `action_type = 'input_text'` |
| key_code | Number | false, default: null | Mã phím cứng Android khi `action_type = 'key_event'` (`3`: HOME, `4`: BACK, `187`: APP_SWITCH, `26`: POWER) |
| package_name | String | false, default: null | Tên gói ứng dụng Android cần mở hoặc đóng (`'open_app'` / `'close_app'`) |
| apk_id | ObjectId | false, default: null | Khóa ngoại tham chiếu `ApkPackage._id` khi `action_type = 'install_apk'` |
| delay_ms | Number | true, default = 1000 | Thời gian chờ nghỉ sau khi hoàn thành bước lệnh (hoặc thời gian chờ của bước `'wait'`, đơn vị `ms`) |
| timeout_ms | Number | true, default = 10000 | Thời gian chờ tối đa khi dò tìm phần tử giao diện `UIAutomator` trước khi báo lỗi (`ms`) |
| on_error | String | true, default = 'stop_device' | Chính sách xử lý khi bước này thất bại trên máy (`'stop_device'`: dừng riêng máy đó, `'continue'`: ghi log cảnh báo và qua bước kế tiếp) |

---

### 2.9. Collection `ExecutionJob` & Sub-Schema `JobDeviceResult` — Phiên Chạy Tác vụ Hàng loạt *(Ánh xạ `FDD-10`, `FDD-11`, `FDD-12`)*
> **Khai báo Mongoose:** `{ collection: 'ExecutionJob', timestamps: true }` | **Chính sách xóa:** Chứng từ lịch sử thực thi, cấm `DELETE` cứng (phiên đang chạy chỉ dừng qua lệnh `stop`).

#### A. Bảng chính `ExecutionJob`

| field | type | required | des |
|---|---|---|---|
| _id | ObjectId | true | _id hệ thống tự sinh |
| ID | String, unique | true | Mã định danh nghiệp vụ tự tăng của phiên chạy (ví dụ: `'JOB0001'`, `'JOB0002'`) để tra cứu nhanh |
| job_type | String, Index | true | Loại phiên tác vụ (`'run_script'`: chạy kịch bản tự động, `'install_apk'`: cài đặt APK hàng loạt) |
| script_id | ObjectId, Index | false, default: null | Khóa ngoại tham chiếu `Script._id` (`null` nếu `job_type = 'install_apk'`) |
| apk_id | ObjectId, Index | false, default: null | Khóa ngoại tham chiếu `ApkPackage._id` (`null` nếu `job_type = 'run_script'`) |
| group_id | ObjectId, Index | false, default: null | Khóa ngoại tham chiếu `DeviceGroup._id` nếu chọn chạy theo cả nhóm (`null` nếu chọn danh sách máy lẻ) |
| triggered_by | ObjectId, Index | true | Khóa ngoại tham chiếu `User._id` đã khởi tạo phiên chạy |
| target_device_ids | Array\<ObjectId\>, Index | true, default : [ ] | Mảng danh sách `Device._id` đích được giao thực thi trong phiên |
| device_results | Array\<JobDeviceResult\> | true, default : [ ] | Mảng nhúng tiến độ và kết quả độc lập của từng thiết bị (cấu trúc chi tiết tại Bảng B `JobDeviceResult`) |
| total_devices | Number | true, default = 0 | Tổng số thiết bị đưa vào phiên thực thi |
| success_count | Number | true, default = 0 | Số lượng thiết bị đã hoàn tất toàn bộ bước lệnh thành công |
| failed_count | Number | true, default = 0 | Số lượng thiết bị bị lỗi dừng giữa chừng (đã cô lập độc lập) |
| job_status | String, Index | true, default = 'pending' | Trạng thái phiên chạy (`'pending'`: chờ hàng đợi, `'running'`: đang thực thi, `'completed'`: đã xong, `'stopped'`: Admin bấm dừng, `'failed'`: thất bại toàn bộ) |
| started_at | Date | false, default: null | Thời điểm Queue Worker bắt đầu xử lý phiên |
| finished_at | Date | false, default: null | Thời điểm phiên kết thúc hoàn toàn hoặc bị dừng |
| unsign_search | String, Index | true | Chuỗi tìm kiếm tiếng Việt tự sinh (gồm mã `ID` phiên và tên kịch bản / gói APK lúc khởi chạy) |
| status | Number, Index | true, default = 1 | Trạng thái lưu trữ bản ghi (`1`: hiệu lực đối soát lịch sử) |
| createdAt | Date, Index | true | Thời điểm khởi tạo phiên chạy (`timestamps` tự sinh) |
| updatedAt | Date | true | Thời điểm cập nhật tiến độ gần nhất (`timestamps` tự sinh) |

#### B. Sub-Schema nhúng `JobDeviceResult` *(Cấu trúc mỗi phần tử trong `ExecutionJob.device_results[]`, `_id: false`)*

| field | type | required | des |
|---|---|---|---|
| device_id | ObjectId | true | Khóa ngoại tham chiếu `Device._id` |
| device_status | String | true, default = 'pending' | Trạng thái riêng của máy trong phiên (`'pending'`, `'running'`, `'completed'`, `'failed'`, `'stopped'`) |
| current_loop | Number | true, default = 0 | Vòng lặp hiện tại máy đang thực hiện (`0..loop_count`) |
| current_step | Number | true, default = 0 | Thứ tự bước lệnh hiện tại máy đang xử lý (`0..total_steps`) |
| error_message | String | false, default: null | Tóm tắt nguyên nhân lỗi nếu `device_status = 'failed'` |
| started_at | Date | false, default: null | Thời điểm bắt đầu chạy trên riêng thiết bị này |
| finished_at | Date | false, default: null | Thời điểm kết thúc hoặc dừng lỗi trên riêng thiết bị này |

---

### 2.10. Collection `ExecutionLog` — Sổ Nhật ký Bước chạy Bất biến *(Ánh xạ `FDD-11`, `FDD-12`)*
> **Khai báo Mongoose:** `{ collection: 'ExecutionLog', timestamps: true }` | **Compound Index bắt buộc:** `{ job_id: 1, device_id: 1, createdAt: -1 }` | **Chính sách xóa:** Bất biến theo nguyên tắc SoD (chỉ `SYSTEM_INTERNAL` ghi, `admin` chỉ đọc `execution_logs.read`).

| field | type | required | des |
|---|---|---|---|
| _id | ObjectId | true | _id hệ thống tự sinh |
| job_id | ObjectId, Index | true | Khóa ngoại tham chiếu `ExecutionJob._id` |
| device_id | ObjectId, Index | true | Khóa ngoại tham chiếu `Device._id` thực hiện bước lệnh |
| script_id | ObjectId, Index | false, default: null | Khóa ngoại tham chiếu `Script._id` (`null` nếu là phiên cài đặt gói APK độc lập) |
| loop_index | Number | true, default = 1 | Lần lặp thứ mấy của kịch bản tại thời điểm ghi dòng log (`1..loop_count`) |
| step_order | Number | true, default = 1 | Thứ tự bước lệnh tương ứng trong kịch bản (`1..total_steps`) |
| action_type | String | true | Loại lệnh vừa thực hiện (`'open_app'`, `'tap_ratio'`, `'tap_selector'`, `'input_text'`, `'install_apk'`...) |
| log_status | String, Index | true | Kết quả bước thực thi (`'success'`: thành công, `'failed'`: lỗi, `'skipped'`: lỗi nhưng bỏ qua theo cờ `on_error = 'continue'`) |
| duration_ms | Number | true, default = 0 | Thời gian thực thi thực tế của bước lệnh trên thiết bị (`ms`) |
| message | String | true | Nội dung nhật ký mô tả kết quả bước chạy hiển thị cho Admin |
| error_detail | String | false, default: null | Chuỗi thông báo lỗi chi tiết từ ADB / Scrcpy / `UIAutomator` khi `log_status != 'success'` |
| status | Number, Index | true, default = 1 | Trạng thái dòng log (`1`: bản ghi đối soát bất biến) |
| createdAt | Date, Index | true | Thời điểm ghi nhận dòng log (`timestamps` tự sinh, phục vụ lọc từ ngày – đến ngày) |
| updatedAt | Date | true | Thời điểm cập nhật hệ thống (`timestamps` tự sinh) |

---

## 3. Ma trận Toàn vẹn Tham chiếu, Khóa ngoại & Điều kiện Chặn xóa (`409 CONFLICT`)

### 3.1. Bảng Kiểm soát Xóa cứng (`DELETE`) vs Khóa mềm (`PUT /:id/status`)

| STT | Collection | Cho phép `DELETE`? | Các `Bảng.Trường` bắt buộc kiểm tra trước khi `DELETE` | Mã lỗi & Hành vi chuẩn khi vi phạm |
|:---:|---|:---:|---|---|
| **01** | **`Role`** | **Cấm tuyệt đối** | — | Không mở endpoint `DELETE`; chỉ khóa mềm qua `PUT /:id/status` (`status = 0`), chặn nếu đang có `User` hoạt động gắn vai trò này. |
| **02** | **`User`** | **Cấm tuyệt đối** | — | Không mở endpoint `DELETE`; chỉ khóa mềm `PUT /:id/status` (`status = 0`), chặn `403 FORBIDDEN` nếu tự khóa chính mình; thu hồi mọi `RefreshToken` của user bị khóa. |
| **03** | **`RefreshToken`** | **Cấm tuyệt đối** | — | Chỉ hủy hiệu lực (`status = 0`, `revoked_at = Date.now`) thông qua luồng Rotation / Logout / Đổi mật khẩu. |
| **04** | **`SystemSetting`** | **Cấm tuyệt đối** | — | Cấu hình Singleton `'default'` của toàn hệ thống, chỉ cho phép đọc và cập nhật (`GET` / `PUT`). |
| **05** | **`DeviceGroup`** | Có điều kiện | • `Device.group_id`<br/>• `ExecutionJob.group_id` | Nếu số bản ghi tham chiếu `> 0` ➔ Chặn xóa **`409 CONFLICT`**, yêu cầu gỡ thiết bị khỏi nhóm hoặc chuyển sang khóa mềm (`status = 0`). |
| **06** | **`Device`** | Có điều kiện | • `Device.connection_status == 'busy'`<br/>• `ExecutionJob.target_device_ids`<br/>• `ExecutionLog.device_id` | Nếu thiết bị đang bận hoặc đã từng tham gia phiên chạy / có log ➔ Chặn xóa **`409 CONFLICT`**, yêu cầu dùng khóa mềm (`status = 0`). |
| **07** | **`ApkPackage`** | Có điều kiện | • `Script.steps.apk_id`<br/>• `ExecutionJob.apk_id` | Nếu gói APK đang nằm trong bất kỳ kịch bản hoặc phiên chạy nào ➔ Chặn xóa **`409 CONFLICT`**; nếu chưa có tham chiếu ➔ Xóa bản ghi DB & xóa tệp `.apk` vật lý. |
| **08** | **`Script`** | Có điều kiện | • `ExecutionJob.script_id`<br/>• `ExecutionLog.script_id` | Nếu kịch bản đã từng phát sinh phiên thực thi ➔ Chặn xóa **`409 CONFLICT`**, yêu cầu dùng khóa mềm (`status = 0`). |
| **09** | **`ExecutionJob`** | **Cấm tuyệt đối** | — | Bảo toàn lịch sử điều phối; phiên đang chạy (`pending`/`running`) chỉ dừng bằng `POST /execution-jobs/:id/stop` (hoặc `PUT /:id/status`). |
| **10** | **`ExecutionLog`** | **Cấm tuyệt đối** | — | Bất biến hoàn toàn theo nguyên tắc SoD; cấm sửa và cấm xóa dưới mọi hình thức từ API. |

### 3.2. Danh sách Chỉ mục Tối ưu Truy vấn (Compound & Partial Unique Indexes)

1. **`Device` — Partial Unique Index cho `mac_address` & `slot_number`:**
   - `{ mac_address: 1 }` với `{ unique: true, partialFilterExpression: { mac_address: { $type: 'string' } } }`
   - `{ slot_number: 1 }` với `{ unique: true, partialFilterExpression: { slot_number: { $type: 'number' } } }`
   *(Cho phép nhiều thiết bị mới quét lần đầu chưa gán `slot_number` cùng mang giá trị `null` mà không lỗi trùng khóa `E11000`).*
2. **`ExecutionLog` — Compound Index phục vụ lọc Log thời gian thực:**
   - `{ job_id: 1, device_id: 1, createdAt: -1 }`
   - `{ device_id: 1, log_status: 1, createdAt: -1 }`
3. **`ExecutionJob` — Compound Index phục vụ màn hình Lịch sử Phiên chạy:**
   - `{ job_status: 1, createdAt: -1 }`
