# BƯỚC 3: THIẾT KẾ SƠ ĐỒ NGỮ CẢNH (DFD LEVEL 0 — CONTEXT DIAGRAM)

> **Tham chiếu đầu vào:**
> - [`md/analysis/1-problem-survey.md`](./1-problem-survey.md) *(Ranh giới hệ thống & Quyết định kiến trúc đã chốt)*
> - [`md/analysis/2-actor-identification.md`](./2-actor-identification.md) *(Bảng 1: Danh sách 2 Actor chuẩn hóa ngoài ranh giới hệ thống)*
>
> **Đầu ra phục vụ trực tiếp cho:**
> - Bước 4: Sơ đồ Phân rã Chức năng FDD 3 Cấp & Ma trận RBAC (`md/analysis/4-fdd-and-rbac.md`)
> - Bước 5: Thiết kế Cơ sở Dữ liệu (`md/analysis/5-database-design.md`)

---

## 1. Nguyên tắc Hộp đen (Yourdon–DeMarco) & Ranh giới Ngữ cảnh

1. **Khối xử lý trung tâm (`Process 0`):** Toàn bộ phần mềm Web & Backend (`Next.js 16 + NestJS 11 + MongoDB`) được đóng gói thành **1 Hộp đen duy nhất**: **`Hệ Thống Quản Lý & Điều Khiển BoxPhone (Process 0)`**. Không biểu diễn bảng dữ liệu nội bộ, phân hệ con hay các tiến trình chạy ngầm (`JOB-01`, `JOB-02`) trên sơ đồ ngữ cảnh.
2. **Các Tác nhân bên ngoài (External Entities):** Chỉ gồm đúng **2 Actor chuẩn hóa** từ Bảng 1 của Bước 2:
   - **`ACT-01: Quản trị viên (Admin)`** — Chủ hệ thống trực tiếp vận hành toàn trình qua giao diện Web.
   - **`ACT-02: Cụm Thiết bị Android BoxPhone`** — Dàn 38+ thiết bị vật lý (`SM-G950F`, `SM-N770F`) trên mạng LAN `192.168.1.0/24` giao tiếp hai chiều với hệ thống qua `ADB TCP :5555` và `Scrcpy Socket`.
3. **Quy ước màu sắc luồng dữ liệu:**
   - **Màu xanh lá (`#10b981` — Input):** Luồng dữ liệu từ **Actor gửi vào Hệ thống**.
   - **Màu cam (`#f97316` — Output):** Luồng dữ liệu từ **Hệ thống trả ra cho Actor**.

---

## 2. Sơ đồ Ngữ cảnh DFD Level 0 (Yourdon–DeMarco)

```mermaid
%%{init: {
  'theme': 'dark',
  'themeVariables': {
    'fontSize': '14px'
  },
  'flowchart': {
    'nodeSpacing': 70,
    'rankSpacing': 110,
    'padding': 24,
    'curve': 'basis'
  }
}}%%
flowchart LR
    ACT01["<b>ACT-01: Quản trị viên</b><br/>(Admin)"]
    SYS(("<b>Hệ Thống Quản Lý &<br/>Điều Khiển BoxPhone</b><br/>Process 0"))
    ACT02["<b>ACT-02: Cụm Thiết bị<br/>Android BoxPhone</b>"]

    %% Cặp luồng song song giữa Admin và Process 0
    ACT01 -->|"Cấu hình, kịch bản<br/>& lệnh điều khiển"| SYS
    SYS -->|"Luồng màn hình,<br/>trạng thái & log"| ACT01

    %% Cặp luồng song song giữa Process 0 và Cụm Thiết bị Android BoxPhone
    SYS -->|"Lệnh ADB, Scrcpy,<br/>APK & kịch bản"| ACT02
    ACT02 -->|"Thông số, hình ảnh<br/>& kết quả lệnh"| SYS

    %% Định dạng Hộp đen Process 0 (#4338ca) và 2 khối Actor
    classDef processNode fill:#4338ca,stroke:#a5b4fc,stroke-width:3px,color:#ffffff;
    classDef actorNode fill:#1e293b,stroke:#94a3b8,stroke-width:2px,color:#f8fafc;

    class SYS processNode;
    class ACT01,ACT02 actorNode;

    %% Định dạng màu mũi tên: Xanh lá (#10b981) = Input vào Hệ thống | Cam (#f97316) = Output ra Actor
    linkStyle 0,3 stroke:#10b981,stroke-width:2.5px,color:#6ee7b7;
    linkStyle 1,2 stroke:#f97316,stroke-width:2.5px,color:#fdba74;
```

---

## 3. Bảng Đặc tả Actor - Hành động (5 Cột Chuẩn)

| Actor | Mã | Hành động | Dữ liệu Input (Actor gửi vào) | Dữ liệu Output (Actor nhận lại) |
|---|:---:|---|---|---|
| **Quản trị viên (`Admin`)** | `[Admin - 01]` | Xác thực phiên & quản lý bảo mật tài khoản | `username`, `password`, `refresh_token`, `old_password`, `new_password` | `access_token`, `refresh_token` (`httpOnly` cookie), thông tin hồ sơ `Admin`, kết quả đổi mật khẩu / đăng xuất |
| **Quản trị viên (`Admin`)** | `[Admin - 02]` | Quản lý cấu hình tham số hệ thống | `lan_subnet` (`192.168.1.1-254`), `adb_port` (`5555`), `grid_fps`, `grid_max_size`, `focus_fps`, `focus_max_size`, `focus_bitrate`, `heartbeat_interval_sec` | Bản ghi cấu hình tham số hệ thống mới nhất sau khi lưu |
| **Quản trị viên (`Admin`)** | `[Admin - 03]` | Quét mạng LAN & quản lý danh sách thiết bị | Lệnh kích hoạt quét dải LAN `:5555`, thông tin cập nhật (`slot_number`, `name`, `group_id`, `note`, `status`), tham số lọc (`keyword`, `group_id`, `connection_status`, `page`, `limit`) | Kết quả quét & khớp máy cố định theo `serial` + `mac_address`, danh sách phân trang 38+ thiết bị kèm thông số phần cứng & trạng thái kết nối |
| **Quản trị viên (`Admin`)** | `[Admin - 04]` | Quản lý nhóm thiết bị | Thông tin nhóm (`name`, `color`, `description`, `status`), danh sách `device_ids` gán/gỡ nhóm, yêu cầu xóa nhóm | Bản ghi nhóm thiết bị vừa tạo/cập nhật, danh sách nhóm kèm tổng số máy hoặc thông báo chặn xóa `409 CONFLICT` nếu đang có dữ liệu tham chiếu |
| **Quản trị viên (`Admin`)** | `[Admin - 05]` | Giám sát tường màn hình trực tiếp (`Live Grid Wall`) | Yêu cầu mở kênh WebSocket xem lưới theo `group_id` / `device_ids`, cấu hình luồng thu nhỏ (`grid_fps`, `grid_max_size`) | Thống kê nhanh (`total`, `online`, `offline`, `busy`) và luồng khung hình trực tiếp (`2–5 FPS`) của đồng thời 38+ thiết bị |
| **Quản trị viên (`Admin`)** | `[Admin - 06]` | Điều khiển trực tiếp, phím cứng/Reboot & đồng bộ nhiều máy | `master_device_id`, mảng `slave_device_ids`, sự kiện tương tác (`action_type`: `touch` / `swipe` / `keyevent` / `paste_text` / `reboot`), tỷ lệ tọa độ (`x_ratio`, `y_ratio`, `end_x_ratio`, `end_y_ratio`), `key_code`, `unicode_text` | Luồng hình ảnh tốc độ cao (`30–60 FPS`, độ trễ `< 150ms`) của máy chính và trạng thái phản hồi thực thi đồng bộ trên nhóm máy phụ |
| **Quản trị viên (`Admin`)** | `[Admin - 07]` | Quản lý kho tệp ứng dụng APK | Tệp tải lên `.apk`, `name`, `package_name`, `version_name`, `description`, `status`, yêu cầu xóa gói APK | Thông tin gói APK đã lưu (`file_path`, `file_size`, `package_name`) hoặc cảnh báo chặn xóa `409 CONFLICT` nếu đang gắn với kịch bản/phiên chạy |
| **Quản trị viên (`Admin`)** | `[Admin - 08]` | Thiết kế & quản lý kịch bản tự động | `name`, `description`, `loop_count`, mảng `steps[]` (`step_order`, `action_type`, `x_ratio`, `y_ratio`, `end_x_ratio`, `end_y_ratio`, `selector_type`, `selector_value`, `input_text`, `package_name`, `apk_id`, `delay_ms`, `timeout_ms`), `status`, lệnh nhân bản/xóa | Bản ghi kịch bản hoàn chỉnh, danh sách kịch bản phân trang hoặc cảnh báo chặn xóa `409 CONFLICT` nếu kịch bản đã có phiên thực thi tham chiếu |
| **Quản trị viên (`Admin`)** | `[Admin - 09]` | Kích hoạt / Dừng phiên chạy kịch bản & cài APK hàng loạt | `job_type` (`run_script` / `install_apk`), `script_id` hoặc `apk_id`, mảng `target_device_ids` (hoặc `group_id`), lệnh `stop` phiên đang chạy | Phản hồi `202 Accepted` kèm `job_id`, trạng thái khởi tạo/dừng hàng đợi và tiến độ tổng quan của phiên chạy |
| **Quản trị viên (`Admin`)** | `[Admin - 10]` | Tra cứu tiến độ & nhật ký thực thi (`Execution Logs`) | Tiêu chí lọc (`job_id`, `device_id`, `script_id`, `log_status`, `keyword`, `from_date`, `to_date`, `page`, `limit`) | Danh sách phiên chạy, tỷ lệ thiết bị thành công/thất bại và nhật ký chi tiết từng bước (`step_order`, `action_type`, `message`, `error_detail`, `executed_at`) |
| **Cụm Thiết bị Android BoxPhone** | `[Thiết bị Android - 01]` | Phản hồi kết nối ADB `:5555` & trả thông số định danh | Thông số định danh & trạng thái máy gửi về Server (`serial`, `mac_address`, `ip_address`, `model`, `android_version`, `sdk_int`, `screen_width`, `screen_height`, `battery_level`, trạng thái `online`) | Gói tin bắt tay kết nối / kiểm tra sức khỏe `ADB TCP :5555` và lệnh truy vấn thông số (`getprop`, `wm size`, `ip addr`) từ Server |
| **Cụm Thiết bị Android BoxPhone** | `[Thiết bị Android - 02]` | Truyền phát luồng màn hình thời gian thực (`Scrcpy`) | Luồng binary video H.264 / khung hình nén màn hình thời gian thực (`2–5 FPS` chế độ Grid hoặc `30–60 FPS` chế độ Focus) đẩy liên tục về Server | Tệp thực thi `scrcpy-server` đẩy qua ADB kèm tham số cấu hình phiên stream (`max_size`, `max_fps`, `bit_rate`, lệnh bật/tắt luồng) |
| **Cụm Thiết bị Android BoxPhone** | `[Thiết bị Android - 03]` | Tiếp nhận & thực thi điều khiển tương tác trực tiếp | Tín hiệu xác nhận (ACK) thực thi sự kiện điều khiển, trạng thái clipboard hoặc trạng thái khởi động lại thiết bị | Lệnh điều khiển quy đổi theo độ phân giải thực của từng máy (`x_px`, `y_px`), sự kiện `touch`/`swipe`/`keyevent`, dữ liệu `clipboard` tiếng Việt Unicode & lệnh `reboot` |
| **Cụm Thiết bị Android BoxPhone** | `[Thiết bị Android - 04]` | Thực thi bước kịch bản, trích xuất XML `UIAutomator` & cài APK | Nội dung cây giao diện XML (`window_dump.xml`), mã thoát (`exit_code`) và thông báo kết quả thành công/lỗi của từng bước lệnh hoặc kết quả `pm install` | Gói tệp `.apk` đẩy xuống máy, lệnh `pm install`, lệnh mở/đóng app (`am start` / `am force-stop`), lệnh `uiautomator dump` và tuần tự các thao tác của bước kịch bản |

---

## 4. Thống kê Kiểm soát Đầu vào cho Bước 4 (FDD 3 Cấp)

- **Tổng số Hành động Actor ở Bước 3:** `10` hành động của `Admin` + `4` hành động của `Cụm Thiết bị Android BoxPhone` = **`14` hành động**.
- **Các cặp Hành động đối ứng 2 đầu cùng 1 nghiệp vụ (gộp trùng khi mở Hộp đen sang FDD ở Bước 4):** **`4` cặp**
  1. `[Admin - 03]` ⟷ `[Thiết bị Android - 01]` *(Quét LAN, kết nối ADB & đồng bộ định danh thiết bị)*
  2. `[Admin - 05]` ⟷ `[Thiết bị Android - 02]` *(Truyền phát & giám sát tường màn hình trực tiếp)*
  3. `[Admin - 06]` ⟷ `[Thiết bị Android - 03]` *(Điều khiển trực tiếp & đồng bộ thao tác nhiều máy)*
  4. `[Admin - 09]` / `JOB-02` ⟷ `[Thiết bị Android - 04]` *(Thực thi kịch bản tự động, `UIAutomator` & cài APK)*
- **Số Tác vụ tự động chạy ngầm từ Bước 2 (Bảng 2):** **`2` tác vụ** (`JOB-01`, `JOB-02`).
- **Dự báo Công thức Bảo toàn Chức năng Cấp 2 ở Bước 4:** `14 − 4 + 2 = 12` Chức năng Cấp 2 chuẩn MECE.
