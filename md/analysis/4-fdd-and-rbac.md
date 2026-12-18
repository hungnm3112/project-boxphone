# BƯỚC 4: SƠ ĐỒ PHÂN RÃ CHỨC NĂNG (FDD 3 CẤP) & MA TRẬN PHÂN QUYỀN RBAC

> **Tham chiếu đầu vào:**
> - [`md/analysis/1-problem-survey.md`](./1-problem-survey.md) *(Mục tiêu hệ thống & Quyết định kiến trúc đã chốt)*
> - [`md/analysis/2-actor-identification.md`](./2-actor-identification.md) *(Bảng 1: Actor con người & Bảng 2: 2 Tác vụ tự động chạy ngầm `JOB-01`, `JOB-02`)*
> - [`md/analysis/3-dfd-context-diagram.md`](./3-dfd-context-diagram.md) *(Bảng Đặc tả 5 Cột: 14 Hành động Actor & các cột Input/Output)*
>
> **Đầu ra phục vụ trực tiếp cho:**
> - Bước 5: Thiết kế Cơ sở Dữ liệu & Bảng Đặc tả 4 Cột (`md/analysis/db/5-database-design.md`)
> - Bước 6: Đặc tả Tài liệu RESTful API (`md/analysis/6-api-specification.md`)

---

## 1. Kiểm chứng Nguyên tắc MECE & Công thức Bảo toàn Chức năng Cấp 2

1. **Chuyển góc nhìn từ *"Ai làm (Who)"* sang *"Hệ thống có gì (What)"*:** Mở Hộp đen `Process 0` thành **5 Phân hệ Nghiệp vụ Cấp 1** xoay quanh các miền thực thể cốt lõi (`Tài khoản & Cấu hình`, `Thiết bị & Nhóm máy`, `Luồng Màn hình & Điều khiển`, `Kho APK & Kịch bản`, `Tiến trình & Nhật ký thực thi`), tuân thủ 100% cú pháp **`Động từ + Danh từ`**.
2. **Đối chiếu Công thức Bảo toàn Chức năng Cấp 2:**
   - **Tổng Hành động Actor ở Bước 3:** `14` hành động (`10` hành động `[Admin - 01..10]` + `4` hành động `[Thiết bị Android - 01..04]`).
   - **Số Hành động đối ứng / trùng nghiệp vụ giữa các Actor:** `4` cặp hợp nhất (`[Admin - 03]` ⟷ `[Thiết bị Android - 01]`, `[Admin - 05]` ⟷ `[Thiết bị Android - 02]`, `[Admin - 06]` ⟷ `[Thiết bị Android - 03]`, `JOB-02` ⟷ `[Thiết bị Android - 04]`).
   - **Số Tác vụ tự động chạy ngầm từ Bước 2:** `2` tác vụ (`JOB-01`, `JOB-02`).
   - **Tổng số Chức năng Cấp 2 chuẩn MECE:**
     $$\text{Tổng Chức năng Cấp 2} = 14 - 4 + 2 = 12 \text{ chức năng } (\texttt{FDD-01} \rightarrow \texttt{FDD-12})$$

---

## 2. Sơ đồ Cây Phân rã Chức năng FDD 4 Tầng (`Cấp 0 ➔ Cấp 1 ➔ Cấp 2 ➔ Cấp 3`)

```mermaid
%%{init: {
  'theme': 'dark',
  'themeVariables': { 'fontSize': '14px' },
  'flowchart': {
    'rankSpacing': 45,
    'nodeSpacing': 16,
    'padding': 16
  }
}}%%
flowchart LR
    %% Cấp 0: Root Node
    ROOT["<b>[0] HỆ THỐNG QUẢN LÝ &<br/>ĐIỀU KHIỂN BOXPHONE</b>"]

    %% Cấp 1: 5 Phân hệ Nghiệp vụ lớn (Động từ + Danh từ)
    M1["<b>PHÂN HỆ 1</b><br/>Quản trị tài khoản &<br/>cấu hình hệ thống"]
    M2["<b>PHÂN HỆ 2</b><br/>Quản lý kết nối &<br/>danh mục thiết bị"]
    M3["<b>PHÂN HỆ 3</b><br/>Truyền phát màn hình &<br/>điều khiển trực tiếp"]
    M4["<b>PHÂN HỆ 4</b><br/>Quản lý ứng dụng APK &<br/>kịch bản tự động"]
    M5["<b>PHÂN HỆ 5</b><br/>Điều phối tiến trình &<br/>nhật ký thực thi"]

    ROOT --> M1 & M2 & M3 & M4 & M5

    %% Cấp 2: 12 Chức năng đơn nhiệm (Động từ + Danh từ)
    F01["<b>FDD-01</b><br/>Xác thực phiên &<br/>bảo mật tài khoản"]
    F02["<b>FDD-02</b><br/>Quản lý cấu hình<br/>tham số hệ thống"]
    M1 --> F01 & F02

    F03["<b>FDD-03</b><br/>Quét mạng LAN &<br/>quản lý thiết bị"]
    F04["<b>FDD-04</b><br/>Giám sát kết nối &<br/>khôi phục phiên ADB"]
    F05["<b>FDD-05</b><br/>Quản lý nhóm thiết bị"]
    M2 --> F03 & F04 & F05

    F06["<b>FDD-06</b><br/>Truyền phát & giám sát<br/>tường màn hình"]
    F07["<b>FDD-07</b><br/>Điều khiển trực tiếp &<br/>đồng bộ thiết bị"]
    M3 --> F06 & F07

    F08["<b>FDD-08</b><br/>Quản lý kho tệp<br/>ứng dụng APK"]
    F09["<b>FDD-09</b><br/>Thiết kế & quản lý<br/>kịch bản tự động"]
    M4 --> F08 & F09

    F10["<b>FDD-10</b><br/>Khởi tạo & kiểm soát<br/>phiên chạy tác vụ"]
    F11["<b>FDD-11</b><br/>Thực thi bất đồng bộ<br/>kịch bản & cài đặt APK"]
    F12["<b>FDD-12</b><br/>Tra cứu tiến độ &<br/>nhật ký thực thi"]
    M5 --> F10 & F11 & F12

    %% Cấp 3: Nhịp IPO (100% Động từ + Danh từ)
    F01 --> IPO01["• <b>Input:</b> Tiếp nhận thông tin đăng nhập, refresh token hoặc mật khẩu mới<br/>• <b>Process:</b> Đối chiếu mật khẩu sha512, xoay vòng token & thu hồi phiên cũ<br/>• <b>Output:</b> Lưu phiên RefreshToken & trả thông tin xác thực httpOnly cookie"]
    F02 --> IPO02["• <b>Input:</b> Tiếp nhận dải IP LAN, cổng ADB, mức FPS/Bitrate & chu kỳ Watchdog<br/>• <b>Process:</b> Kiểm tra giới hạn hợp lệ của dải mạng, cổng TCP & thông số video<br/>• <b>Output:</b> Cập nhật bản ghi SystemSetting & áp dụng cấu hình vận hành mới"]
    F03 --> IPO03["• <b>Input:</b> Tiếp nhận lệnh quét LAN, bộ lọc tra cứu hoặc thông tin sửa thiết bị<br/>• <b>Process:</b> Quét cổng TCP 5555, đọc thông số máy & đối chiếu cố định Serial + MAC<br/>• <b>Output:</b> Lưu trạng thái bảng Device, giữ nguyên slot/nhóm & trả danh sách máy"]
    F04 --> IPO04["• <b>Input:</b> Đọc danh sách thiết bị đang hoạt động & chu kỳ quét từ SystemSetting<br/>• <b>Process:</b> Kiểm tra kết nối định kỳ cổng 5555 & tự động kết nối lại phiên ADB<br/>• <b>Output:</b> Cập nhật trạng thái Online/Offline & mốc kết nối gần nhất vào Device"]
    F05 --> IPO05["• <b>Input:</b> Tiếp nhận thông tin nhóm máy, danh sách thiết bị gán nhóm hoặc lệnh xóa<br/>• <b>Process:</b> Kiểm tra trùng tên nhóm & kiểm tra ràng buộc tham chiếu chặn xóa 409<br/>• <b>Output:</b> Lưu bản ghi DeviceGroup, cập nhật group_id thiết bị & trả kết quả"]
    F06 --> IPO06["• <b>Input:</b> Tiếp nhận yêu cầu mở kênh xem lưới theo nhóm máy & cấu hình Grid FPS<br/>• <b>Process:</b> Khởi chạy scrcpy-server chế độ thu nhỏ 2–5 FPS & điều phối luồng nhị phân<br/>• <b>Output:</b> Đẩy luồng khung hình 38+ máy qua WebSocket & trả thống kê trạng thái"]
    F07 --> IPO07["• <b>Input:</b> Tiếp nhận máy chính, nhóm máy phụ & sự kiện chạm/vuốt/phím/tiếng Việt<br/>• <b>Process:</b> Nâng luồng máy chính 30–60 FPS, quy đổi tỷ lệ tọa độ 0..1 & nạp Clipboard<br/>• <b>Output:</b> Phát lệnh điều khiển đồng thời xuống các máy & trả phản hồi tức thời"]
    F08 --> IPO08["• <b>Input:</b> Tiếp nhận tệp tải lên .apk, thông tin package_name/phiên bản hoặc lệnh xóa<br/>• <b>Process:</b> Kiểm tra định dạng tệp, chuẩn hóa tên lưu trữ & kiểm tra chặn xóa 409<br/>• <b>Output:</b> Lưu tệp vật lý qua FilesService, ghi bảng ApkPackage & trả thông tin gói"]
    F09 --> IPO09["• <b>Input:</b> Tiếp nhận tên kịch bản, số vòng lặp & chuỗi bước lệnh tọa độ/UIAutomator<br/>• <b>Process:</b> Kiểm tra cấu trúc tham số từng bước lệnh, khóa ngoại APK & chặn xóa 409<br/>• <b>Output:</b> Lưu bản ghi Script kèm mảng bước lệnh steps[] & trả chi tiết kịch bản"]
    F10 --> IPO10["• <b>Input:</b> Tiếp nhận loại tác vụ, mã kịch bản/gói APK, danh sách máy đích hoặc lệnh dừng<br/>• <b>Process:</b> Kiểm tra trạng thái sẵn sàng của thiết bị đích & khởi tạo/hủy hàng đợi<br/>• <b>Output:</b> Tạo bản ghi ExecutionJob, đẩy hàng đợi xử lý ngầm & trả mã 202 Accepted"]
    F11 --> IPO11["• <b>Input:</b> Lấy thông tin phiên ExecutionJob, mảng bước kịch bản/tệp APK & máy đích<br/>• <b>Process:</b> Thực thi song song từng bước lệnh/cài APK, đọc XML UIAutomator & cô lập lỗi<br/>• <b>Output:</b> Ghi nhật ký từng bước vào ExecutionLog & cập nhật tiến độ ExecutionJob"]
    F12 --> IPO12["• <b>Input:</b> Tiếp nhận bộ lọc phiên chạy, thiết bị, kịch bản, trạng thái log & khoảng ngày<br/>• <b>Process:</b> Truy vấn phân trang tối ưu chỉ mục & tổng hợp tỷ lệ máy thành công/lỗi<br/>• <b>Output:</b> Trả danh sách phiên ExecutionJob & chi tiết dòng nhật ký ExecutionLog"]

    %% Cố định kích thước khung 4 cột
    classDef rootNode fill:#1e1b4b,stroke:#818cf8,stroke-width:2px,color:#ffffff,width:210px;
    classDef moduleNode fill:#312e81,stroke:#6366f1,stroke-width:1.5px,color:#ffffff,width:240px;
    classDef funcNode fill:#1f2937,stroke:#10b981,stroke-width:1.5px,color:#f4f4f5,width:220px;
    classDef ipoNode fill:#27272a,stroke:#52525b,stroke-width:1px,color:#e4e4e7,text-align:left,white-space:nowrap;

    class ROOT rootNode;
    class M1,M2,M3,M4,M5 moduleNode;
    class F01,F02,F03,F04,F05,F06,F07,F08,F09,F10,F11,F12 funcNode;
    class IPO01,IPO02,IPO03,IPO04,IPO05,IPO06,IPO07,IPO08,IPO09,IPO10,IPO11,IPO12 ipoNode;
```

---

## 3. Đặc tả Chi tiết Tác vụ Cấp 3 theo Nhịp IPO (Ánh xạ từ Cột Input/Output Bước 3)

| Mã FDD | Phân hệ Cấp 1 | Chức năng Cấp 2 | Nhịp 1 — Input | Nhịp 2 — Process *(Logic & Ràng buộc nghiệp vụ lõi)* | Nhịp 3 — Output |
|:---:|---|---|---|---|---|
| **`FDD-01`** | Phân hệ 1 | Xác thực phiên & bảo mật tài khoản | Tiếp nhận `username`, `password`, `refresh_token`, `old_password`, `new_password` | Đối chiếu mật khẩu băm `sha512`; kiểm tra `status = 1`; áp dụng Refresh Token Rotation (hủy token cũ `status = 0`, cấp cặp mới); thu hồi toàn bộ refresh token khi đổi mật khẩu | Lưu bản ghi `RefreshToken` băm `sha512` & trả `access_token`, `refresh_token` (`httpOnly` cookie) cùng thông tin `User` |
| **`FDD-02`** | Phân hệ 1 | Quản lý cấu hình tham số hệ thống | Tiếp nhận `lan_subnet`, `adb_port`, `grid_fps`, `grid_max_size`, `focus_fps`, `focus_max_size`, `focus_bitrate`, `heartbeat_interval_sec` | Kiểm tra định dạng dải IPv4 LAN, giới hạn cổng TCP (`1..65535`), ngưỡng FPS (`1..60`) & Bitrate hợp lệ | Cập nhật bản ghi `SystemSetting` và thông báo cho bộ quản lý Stream / Watchdog áp dụng tham số mới |
| **`FDD-03`** | Phân hệ 2 | Quét mạng LAN & quản lý thiết bị | Tiếp nhận lệnh quét LAN `:5555`, bộ lọc (`keyword`, `group_id`, `connection_status`, `status`) hoặc dữ liệu cập nhật (`slot_number`, `name`, `group_id`, `note`, `status`) | Quét song song cổng TCP `:5555`, gọi ADB đọc `serial` (`ro.boot.serialno`), `mac_address` (`00:E0:9A:...`), `model`, `sdk_int`, `screen_width`, `screen_height`; đối chiếu cặp `serial + mac_address` để cập nhật `ip_address` động mà giữ nguyên `slot_number` và `group_id`; tự sinh `unsign_search`; chặn xóa `409` nếu thiết bị đã phát sinh lịch sử chạy | Lưu/cập nhật bảng `Device` và trả danh sách thiết bị phân trang kèm thông số phần cứng & trạng thái kết nối |
| **`FDD-04`** | Phân hệ 2 | Giám sát kết nối & khôi phục phiên ADB | Đọc danh sách thiết bị `status = 1` từ bảng `Device` và `heartbeat_interval_sec` từ `SystemSetting` | Định kỳ kiểm tra phản hồi kết nối ADB `:5555`, đọc mức pin cơ bản; nếu thiết bị rớt kết nối tạm thời thì tự động thử `adb connect` lại (kèm tra ARP theo `mac_address` nếu đổi IP) | Cập nhật `connection_status` (`online` / `offline` / `busy`), `battery_level`, `last_seen_at` vào bảng `Device` |
| **`FDD-05`** | Phân hệ 2 | Quản lý nhóm thiết bị | Tiếp nhận thông tin nhóm (`name`, `color`, `description`, `status`), mảng `device_ids` gán nhóm hoặc lệnh xóa nhóm | Kiểm tra trùng tên nhóm (`unique`), tạo `unsign_search`; kiểm tra tồn tại thiết bị khi gán nhóm; nếu gọi xóa cứng mà nhóm đang có thiết bị gắn kèm hoặc đang được `ExecutionJob` tham chiếu thì chặn xóa `409 CONFLICT` | Lưu bản ghi `DeviceGroup`, cập nhật trường `group_id` trên các bản ghi `Device` liên quan & trả kết quả |
| **`FDD-06`** | Phân hệ 3 | Truyền phát & giám sát tường màn hình | Tiếp nhận yêu cầu mở kênh WebSocket Grid theo `group_id` / `device_ids` và tham số thu nhỏ (`grid_fps`, `grid_max_size`) | Đẩy/khởi chạy `scrcpy-server` ở cấu hình tiết kiệm băng thông (`2–5 FPS`, chiều rộng thu nhỏ `280–360px`), gom và phân phối luồng nhị phân cho trình duyệt | Đẩy luồng khung hình trực tiếp của 38+ thiết bị qua WebSocket và trả số liệu tổng quan (`total`, `online`, `offline`, `busy`) |
| **`FDD-07`** | Phân hệ 3 | Điều khiển trực tiếp & đồng bộ thiết bị | Tiếp nhận `master_device_id`, mảng `slave_device_ids`, sự kiện (`touch`, `swipe`, `keyevent`, `paste_text`, `reboot`), tỷ lệ (`x_ratio`, `y_ratio`, `end_x_ratio`, `end_y_ratio`), `key_code`, `unicode_text` | Nâng luồng máy `master_device_id` lên `30–60 FPS`; nhân tỷ lệ `(0.0 ➔ 1.0)` với `(screen_width, screen_height)` riêng của từng máy (`1080x2220` vs `1080x2400`); nạp tiếng Việt Unicode qua `scrcpy clipboard + paste` | Phát song song gói lệnh điều khiển tới máy chính & các máy phụ, trả luồng mượt `< 150ms` và trạng thái thực thi tức thời |
| **`FDD-08`** | Phân hệ 4 | Quản lý kho tệp ứng dụng APK | Tiếp nhận tệp `.apk` upload, `name`, `package_name`, `version_name`, `description`, `status` hoặc lệnh xóa | Kiểm tra phần mở rộng/dung lượng tệp `.apk`, đổi tên chuẩn `{slug}-{timestamp}.apk` qua `FilesService`, tạo `unsign_search`; chặn xóa `409 CONFLICT` nếu `apk_id` đang được bước kịch bản (`Script`) hoặc `ExecutionJob` tham chiếu | Lưu tệp vật lý vào thư mục lưu trữ, ghi bản ghi `ApkPackage` và trả thông tin gói ứng dụng |
| **`FDD-09`** | Phân hệ 4 | Thiết kế & quản lý kịch bản tự động | Tiếp nhận `name`, `description`, `loop_count`, mảng `steps[]` (tọa độ tỷ lệ, `UIAutomator` selector `text`/`resource-id`/`content-desc`, `input_text`, `package_name`, `apk_id`, `delay_ms`, `timeout_ms`), `status`, lệnh nhân bản/xóa | Kiểm tra tính hợp lệ của từng loại `action_type` và tham số đi kèm trong `steps[]`, kiểm tra tồn tại `apk_id` (nếu có), sinh `unsign_search`; chặn xóa `409 CONFLICT` nếu kịch bản đã phát sinh `ExecutionJob` | Lưu bản ghi `Script` (nhúng mảng `steps[]`) và trả thông tin kịch bản chi tiết |
| **`FDD-10`** | Phân hệ 5 | Khởi tạo & kiểm soát phiên chạy tác vụ | Tiếp nhận `job_type` (`run_script` / `install_apk`), `script_id` hoặc `apk_id`, mảng `target_device_ids` (hoặc `group_id`), hoặc lệnh `stop` dừng phiên | Kiểm tra kịch bản/APK đang hoạt động (`status = 1`), lọc danh sách thiết bị hợp lệ, tránh xung đột hai phiên chạy đè lên cùng 1 thiết bị tại cùng thời điểm, đặt cờ hủy tiến trình khi nhận lệnh `stop` | Khởi tạo bản ghi `ExecutionJob` (`job_status = pending/running`), đẩy vào hàng đợi xử lý ngầm và trả phản hồi `202 Accepted` |
| **`FDD-11`** | Phân hệ 5 | Thực thi bất đồng bộ kịch bản & cài đặt APK | Lấy dữ liệu `ExecutionJob`, chi tiết `Script.steps[]` hoặc đường dẫn `ApkPackage` và kết nối ADB tới từng máy trong `target_device_ids` | Mở luồng xử lý độc lập cho từng máy: đẩy cài `.apk` hoặc chạy tuần tự các bước lệnh theo `loop_count` (bao gồm `uiautomator dump` tìm tọa độ phần tử XML, chạm/vuốt tỷ lệ, dán tiếng Việt, chờ `delay_ms`); **cô lập lỗi** để 1 máy đứt mạng không dừng các máy còn lại | Ghi chi tiết kết quả từng bước vào bảng `ExecutionLog`, giải phóng trạng thái `busy` trên `Device` và cập nhật thống kê kết thúc vào `ExecutionJob` |
| **`FDD-12`** | Phân hệ 5 | Tra cứu tiến độ & nhật ký thực thi | Tiếp nhận tham số lọc (`job_id`, `device_id`, `script_id`, `log_status`, `keyword`, `from_date`, `to_date`, `page`, `limit`) | Truy vấn phân trang sử dụng chỉ mục (`job_id`, `device_id`, `createdAt`) với `.select()` và `.lean()`, tổng hợp số máy thành công/thất bại/đang chạy của từng phiên | Trả danh sách phiên `ExecutionJob` và danh sách dòng nhật ký `ExecutionLog` theo thời gian thực |

---

## 4. Ma trận Truy vết RBAC, Phân tách Trách nhiệm (SoD) & Ánh xạ Database

### 4.1. Nguyên tắc Phân tách Trách nhiệm (Separation of Duties — SoD)
- **Tách bạch Tác nhân Con người (`Role: admin`) và Tiến trình Nội bộ (`SYSTEM_INTERNAL`):**
  - Tài khoản Chủ hệ thống (`admin`) nắm toàn bộ quyền quản trị cấu hình, danh mục thiết bị, điều khiển màn hình, thiết kế kịch bản và khởi tạo phiên chạy thông qua bảng `Role` (chuẩn mã quyền `<resource>.<action>` với `action` $\in \{\texttt{read}, \texttt{write}, \texttt{delete}\}$).
  - Các chức năng chạy ngầm `FDD-04` (`JOB-01`) và `FDD-11` (`JOB-02`) thuộc đặc quyền thực thi nội bộ `SYSTEM_INTERNAL` của Backend.
  - **Bảo vệ tính bất biến của Nhật ký thực thi (`Audit / Log Immutability`):** Role `admin` chỉ được cấp quyền `execution_logs.read` (không tồn tại quyền `execution_logs.write` hay `execution_logs.delete` từ API ngoài); chỉ `SYSTEM_INTERNAL` (`FDD-11`) mới được ghi sinh bản ghi vào `ExecutionLog`.

### 4.2. Bảng Ma trận Truy vết 6 Cột Chuẩn

| STT | Mã FDD | Tên chức năng Cấp 2 | Nguồn Hành động / Tác vụ (Bước 2 & 3) | Bảng DB dự kiến (`PascalCase`) | Quyền theo từng Role |
|:---:|:---:|---|---|---|---|
| **01** | **`FDD-01`** | Xác thực phiên & bảo mật tài khoản | `[Admin - 01]` | `Role`, `User`, `RefreshToken` | • `@Public()`: `POST /auth/login`, `POST /auth/refresh-token`<br/>• `admin` *(Authenticated)*: xem hồ sơ, đổi mật khẩu, đăng xuất |
| **02** | **`FDD-02`** | Quản lý cấu hình tham số hệ thống | `[Admin - 02]` | `SystemSetting` | • `admin`: `settings.read`, `settings.write` |
| **03** | **`FDD-03`** | Quét mạng LAN & quản lý thiết bị | `[Admin - 03]`, `[Thiết bị Android - 01]` | `Device` | • `admin`: `devices.read`, `devices.write`, `devices.delete` *(chặn `409` nếu thiết bị đã phát sinh phiên chạy/log)* |
| **04** | **`FDD-04`** | Giám sát kết nối & khôi phục phiên ADB | `JOB-01` *(Bước 2)* | `Device`, `SystemSetting` | • `SYSTEM_INTERNAL` *(Watchdog định kỳ tự chạy trong Backend)* |
| **05** | **`FDD-05`** | Quản lý nhóm thiết bị | `[Admin - 04]` | `DeviceGroup`, `Device` | • `admin`: `device_groups.read`, `device_groups.write`, `device_groups.delete` |
| **06** | **`FDD-06`** | Truyền phát & giám sát tường màn hình | `[Admin - 05]`, `[Thiết bị Android - 02]` | `Device`, `SystemSetting` | • `admin`: `streams.read` |
| **07** | **`FDD-07`** | Điều khiển trực tiếp & đồng bộ thiết bị | `[Admin - 06]`, `[Thiết bị Android - 03]` | `Device` | • `admin`: `streams.write` |
| **08** | **`FDD-08`** | Quản lý kho tệp ứng dụng APK | `[Admin - 07]` | `ApkPackage` | • `admin`: `apk_packages.read`, `apk_packages.write`, `apk_packages.delete` |
| **09** | **`FDD-09`** | Thiết kế & quản lý kịch bản tự động | `[Admin - 08]` | `Script` | • `admin`: `scripts.read`, `scripts.write`, `scripts.delete` |
| **10** | **`FDD-10`** | Khởi tạo & kiểm soát phiên chạy tác vụ | `[Admin - 09]` | `ExecutionJob` | • `admin`: `execution_jobs.read`, `execution_jobs.write` |
| **11** | **`FDD-11`** | Thực thi bất đồng bộ kịch bản & cài đặt APK | `JOB-02` *(Bước 2)*, `[Thiết bị Android - 04]` | `ExecutionJob`, `ExecutionLog`, `Device` | • `SYSTEM_INTERNAL` *(Queue Worker thực thi & độc quyền ghi sinh `ExecutionLog`)* |
| **12** | **`FDD-12`** | Tra cứu tiến độ & nhật ký thực thi | `[Admin - 10]` | `ExecutionJob`, `ExecutionLog` | • `admin`: `execution_jobs.read`, `execution_logs.read` |
