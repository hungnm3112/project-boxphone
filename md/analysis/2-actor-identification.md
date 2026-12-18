# BƯỚC 2: TRUY VẾT & BÓC TÁCH TÁC NHÂN (ACTOR IDENTIFICATION & SYSTEM BOUNDARY)

> **Tham chiếu đầu vào:** [`md/analysis/1-problem-survey.md`](./1-problem-survey.md)  
> **Đầu ra phục vụ trực tiếp cho:**
> - **Bảng 1 (Actor chuẩn hóa)** ➔ Bước 3: Sơ đồ Ngữ cảnh DFD Level 0 (`md/analysis/3-dfd-context-diagram.md`)
> - **Bảng 2 (Tác vụ tự động chạy ngầm)** ➔ Bước 4: Cây Phân rã Chức năng FDD (`md/analysis/4-fdd-and-rbac.md`)
> - **Bảng 3 (Thực thể dữ liệu bị loại trừ)** ➔ Bước 5: Thiết kế Cơ sở Dữ liệu (`md/analysis/5-database-design.md`)

---

## 1. Truy vết 7 Câu hỏi Bóc tách Actor (Ánh xạ từ Bước 1)

| Thứ tự | Câu hỏi truy vết Actor | Đối tượng tìm kiếm | Nguồn dữ liệu từ Bước 1 | Kết quả phân tích & Truy vết |
|:---:|---|---|---|---|
| **Câu 1** | **Ai trực tiếp đưa dữ liệu mới vào hệ thống?** | **Primary Actor** *(Người nhập liệu, khởi phát quy trình)* | • Câu 2 (Quy trình hiện tại)<br/>• Câu 4 (Ai sử dụng) | **Chủ hệ thống / Quản trị viên (`Admin`):** trực tiếp khởi phát quét mạng LAN (`:5555`), cập nhật tên/số thứ tự slot & phân nhóm thiết bị, tải lên tệp APK, thiết kế kịch bản tự động mới, gửi thao tác điều khiển/đồng bộ màn hình và bấm kích hoạt chạy kịch bản. |
| **Câu 2** | **Ai tiếp nhận, duyệt hoặc xử lý bước tiếp theo?** | **Secondary Actor** *(Người xử lý quy trình kế tiếp)* | • Câu 3 (Vấn đề quy trình)<br/>• Câu 4 (Ai sử dụng) | **Không có Secondary Actor con người tách biệt:** hệ thống nội bộ phục vụ 1 Chủ hệ thống duy nhất, không có khâu phê duyệt trung gian; chính `Admin` tự kiểm thử kịch bản trên máy mẫu, can thiệp xử lý máy lỗi và dừng tiến trình. |
| **Câu 3** | **Ai xem báo cáo, giám sát và ra quyết định?** | **Supervisory Actor** *(Người quản lý, giám sát, đối soát)* | • Câu 4 (Ai sử dụng)<br/>• Câu 5 (Kết quả mong muốn) | **Chính Chủ hệ thống / Quản trị viên (`Admin`):** trực tiếp giám sát tường 38+ màn hình thời gian thực, xem thống kê trạng thái thiết bị (`Online` / `Offline` / `Busy`), tra cứu nhật ký thực thi (`Execution Logs`) từng bước và ra quyết định vận hành. |
| **Câu 4** | **Khách hàng / Người dùng cuối tương tác trực tiếp hay gián tiếp?** | **Self-service User** vs **Data Entity** | • Câu 2 (Kênh tiếp nhận)<br/>• Câu 4 (Ai sử dụng) | **Không có khách hàng hay người dùng cuối bên ngoài đăng nhập (`Self-service User = Không`):** toàn bộ các đối tượng thụ động do `Admin` khai báo và quản lý gồm **Nhóm thiết bị**, **Kịch bản tự động**, **Kho tệp APK** và **Tiến trình / Nhật ký thực thi** bị loại khỏi Actor và chuyển thành **Thực thể dữ liệu (`Data Entity`)** ở Bước 5. |
| **Câu 5** | **Hệ thống có trao đổi dữ liệu tự động với bên thứ 3 nào không?** | **External System Actor** *(Hệ thống / Phần cứng giao tiếp tự động 2 chiều)* | • Câu 1 (Ranh giới hệ thống)<br/>• Câu 5 (Kết quả mong muốn) | **Có 1 Actor Hệ thống/Phần cứng ngoài duy nhất:** **Cụm Thiết bị Android BoxPhone** (38+ bo mạch điện thoại `SM-G950F` & `SM-N770F` trên mạng LAN `192.168.1.0/24`) giao tiếp tự động 2 chiều với Backend qua `ADB TCP :5555` và `Scrcpy Socket`. Hệ thống chạy độc lập trong LAN, không phụ thuộc bất kỳ API Cloud bên thứ 3 nào khác. |
| **Câu 6** | **Có nghiệp vụ nào tự động chạy ngầm theo thời gian / hàng đợi không?** | **Automated Process / Background Job** *(Cron Job, Queue Worker)* | • Câu 3 (Khâu thủ công cần tự động)<br/>• Câu 5 (Tự động hóa) | **Có 2 tác vụ tự động chạy ngầm bên trong ranh giới hệ thống:**<br/>1. **Watchdog định kỳ kiểm tra kết nối (`:5555`)** & tự động kết nối lại ADB khi thiết bị hồi phục.<br/>2. **Queue Worker thực thi bất đồng bộ** kịch bản tự động & cài đặt APK hàng loạt song song trên nhiều máy (cô lập lỗi từng máy và ghi `Execution Logs`). |
| **Câu 7** | **Ai quản trị tài khoản, phân quyền và cấu hình nền tảng?** | **System Admin** *(Quản trị viên hệ thống)* | • Câu 4 (Ai sử dụng)<br/>• Quyết định kiến trúc #01, #05 | **Chính Chủ hệ thống / Quản trị viên (`Admin`) duy nhất:** tự quản lý bảo mật phiên đăng nhập JWT / đổi mật khẩu cá nhân và cấu hình các tham số nền tảng (dải IP LAN quét mặc định, cổng ADB `5555`, thông số chất lượng Stream FPS/độ phân giải mặc định). |

---

## 2. Áp dụng 4 Quy tắc Chuẩn hóa & Loại trừ Sai lầm

1. **Quy tắc 1 — Gộp chức danh trùng quyền:** Các vai trò người nhập liệu khởi phát (Câu 1), người kiểm thử/can thiệp lỗi (Câu 2), người giám sát tường màn hình & xem log (Câu 3), và người cấu hình hệ thống/bảo mật tài khoản (Câu 7) đều thuộc về cùng một chủ thể có toàn quyền trên phần mềm ➔ Hợp nhất thành **1 Actor Con người duy nhất: `ACT-01: Quản trị viên (Admin)`**.
2. **Quy tắc 2 — Phân biệt Actor vs Data Entity:** Các đối tượng không có khả năng tự đăng nhập hoặc chủ động phát sinh giao dịch độc lập với hệ thống (`Nhóm thiết bị`, `Kịch bản tự động`, `Kho tệp APK`, `Tiến trình & Nhật ký thực thi`) bị loại bỏ hoàn toàn khỏi danh sách Actor và đưa thẳng sang danh mục bảng dữ liệu ở Bước 5.
3. **Quy tắc 3 — Loại bỏ Hệ thống ngoài giả định:** Hệ thống On-Premise LAN không kết nối Cloud AI, cổng thanh toán hay dịch vụ OTT ngoài nên tuyệt đối không vẽ hệ thống ngoài giả định. Chỉ giữ duy nhất **`ACT-02: Cụm Thiết bị Android BoxPhone`** vì đây là thực thể phần cứng độc lập nằm ngoài phần mềm Web/Backend, trao đổi gói tin mạng 2 chiều thời gian thực qua giao thức `ADB TCP :5555` và `Scrcpy Socket`.
4. **Quy tắc 4 — Tách riêng Tác vụ tự động chạy ngầm:** Hai tiến trình `Watchdog kiểm tra kết nối ADB` (`JOB-01`) và `Queue Worker thực thi kịch bản / cài APK bất đồng bộ` (`JOB-02`) vận hành **bên trong** ranh giới Backend NestJS nên **không vẽ thành Actor trên DFD Level 0 (Bước 3)**, mà được đóng gói tại **Bảng 2** để bắt buộc chuyển hóa thành chức năng Cấp 2 trên cây FDD ở Bước 4.

---

## 3. Danh mục Chuẩn hóa Đầu ra

### Bảng 1: Danh sách Actor Chuẩn hóa *(Nằm ngoài Ranh giới Hệ thống ➔ Đầu vào Bước 3 DFD Level 0)*

| Mã Actor | Tên Actor chuẩn hóa | Nhóm Actor | Vai trò hợp nhất | Mô tả luồng tương tác Input / Output với Hệ thống |
|:---:|---|---|---|---|
| **`ACT-01`** | **Quản trị viên (`Admin`)** | Actor Con người *(Human Actor)* | Primary + Supervisory + System Admin *(Câu 1, 2, 3, 7)* | • **Gửi Input:** Thông tin đăng nhập/đổi mật khẩu, cấu hình tham số LAN/Stream, lệnh quét LAN `:5555`, thông tin cập nhật thiết bị & nhóm thiết bị, thao tác điều khiển/đồng bộ màn hình (chạm, vuốt, phím cứng, tiếng Việt), tệp APK tải lên, định nghĩa kịch bản tự động và lệnh kích hoạt/dừng thực thi.<br/>• **Nhận Output:** Phiên xác thực JWT, danh sách & thống kê trạng thái 38+ thiết bị, luồng hình ảnh tường màn hình (`2–5 FPS`) & màn hình phóng to (`30–60 FPS`), trạng thái tiến trình chạy kịch bản/cài APK và nhật ký `Execution Logs` chi tiết. |
| **`ACT-02`** | **Cụm Thiết bị Android BoxPhone (`Android BoxPhone Devices`)** | Actor Hệ thống / Phần cứng ngoài *(External Hardware System)* | External System *(Câu 5)* | • **Nhận lệnh từ Hệ thống (Output của Hệ thống):** Yêu cầu kết nối `ADB TCP :5555`, đẩy & khởi chạy `scrcpy-server`, lệnh điều khiển `touch`/`swipe`/`keyevent`/dán `clipboard` Unicode, lệnh đẩy & cài đặt gói `.apk`, lệnh khởi chạy ứng dụng (`package_name`) và lệnh trích xuất cây giao diện `uiautomator dump`.<br/>• **Gửi dữ liệu về Hệ thống (Input vào Hệ thống):** Thông số định danh phần cứng (`serial`, `mac_address`, `model`, `android_version`, `resolution`), trạng thái phản hồi kết nối/pin, luồng video/khung hình nén màn hình thời gian thực, dữ liệu XML cây giao diện `UIAutomator` và mã kết quả thực thi từng lệnh ADB. |

---

### Bảng 2: Danh sách Tác vụ Tự động Chạy ngầm *(Nằm trong Ranh giới Hệ thống ➔ Đầu vào Bước 4 FDD)*

| Mã Tác vụ | Tên tác vụ tự động chạy ngầm | Loại tiến trình | Nguồn truy vết | Nhiệm vụ xử lý bên trong hệ thống |
|:---:|---|---|---|---|
| **`JOB-01`** | **Giám sát kết nối & Tự động kết nối lại ADB (`Device Heartbeat & Auto-Reconnect Watchdog`)** | Tiến trình định kỳ *(Interval Timer)* | Câu 6 *(từ Nỗi đau #3 & Mục tiêu #1 Bước 1)* | Chạy ngầm theo chu kỳ cố định để kiểm tra kết nối TCP `:5555` tới từng thiết bị trong danh mục, cập nhật tức thời trạng thái `Online` / `Offline` và tự động thực hiện `adb connect` (kèm đối chiếu `serial` + `mac_address` nếu đổi IP) khi thiết bị vừa khởi động lại. |
| **`JOB-02`** | **Điều phối thực thi kịch bản & cài APK bất đồng bộ (`Async Script & APK Execution Worker`)** | Hàng đợi xử lý ngầm *(Background Queue Worker)* | Câu 6 *(từ Nỗi đau #1, #4 & Mục tiêu #3 Bước 1)* | Tiếp nhận yêu cầu chạy kịch bản hoặc cài APK hàng loạt từ hàng đợi, mở các luồng thực thi độc lập song song xuống từng thiết bị đích, tuần tự chạy từng bước lệnh (tọa độ / `UIAutomator` / tiếng Việt / vòng lặp), cô lập lỗi nếu có máy rớt mạng và ghi lưu `Execution Logs` theo thời gian thực. |

---

### Bảng 3: Đối tượng Bị Loại trừ khỏi Actor *(Chuyển thành Thực thể Dữ liệu ➔ Đầu vào Bước 5 Database)*

| STT | Tên đối tượng nghiệp vụ | Lý do loại trừ khỏi Actor | Đích ánh xạ dự kiến ở Bước 5 |
|:---:|---|---|---|
| **01** | **Nhóm thiết bị (`DeviceGroup`)** | Danh mục phân nhóm logic do `Admin` tạo để gom các máy theo mục đích vận hành, không tự tương tác. | Collection `DeviceGroup` |
| **02** | **Kịch bản tự động (`Script`)** | Tập hợp cấu hình các bước lệnh tự động hóa do `Admin` thiết kế và lưu trữ. | Collection `Script` |
| **03** | **Tệp ứng dụng Android (`ApkPackage`)** | Kho lưu trữ thông tin tệp `.apk` và `package_name` do `Admin` tải lên để cài đặt xuống dàn máy. | Collection `ApkPackage` |
| **04** | **Tiến trình & Nhật ký thực thi (`ExecutionJob` / `ExecutionLog`)** | Bản ghi lịch sử phiên chạy kịch bản/cài APK và kết quả từng bước trên từng thiết bị. | Collection `ExecutionJob` / `ExecutionLog` |

---

## 4. Sơ đồ Phân loại Actor & Ranh giới Hệ thống

```mermaid
%%{init: {
  'theme': 'dark',
  'themeVariables': {
    'fontSize': '14px'
  },
  'flowchart': {
    'subGraphTitleMargin': { 'top': 25, 'bottom': 45 },
    'nodeSpacing': 25,
    'rankSpacing': 50,
    'padding': 20
  }
}}%%
flowchart LR
    subgraph K1["1. BÊN NGOÀI RANH GIỚI HỆ THỐNG — CÁC ACTOR CHUẨN HÓA"]
        direction TB
        subgraph HUM["Actor Con người (Human Actors)"]
            direction LR
            ACT01["<b>ACT-01: Quản trị viên (Admin)</b><br/>Phân loại: Primary / Supervisory / System Admin"]
        end
        subgraph SYS_EXT["Actor Hệ thống ngoài (External Systems)"]
            direction LR
            ACT02["<b>ACT-02: Cụm Thiết bị Android BoxPhone</b><br/>Phân loại: External Hardware (38+ máy qua LAN :5555 & Scrcpy)"]
        end
    end

    subgraph K2["2. BÊN TRONG RANH GIỚI HỆ THỐNG — CÁC TÁC VỤ TỰ ĐỘNG CHẠY NGẦM"]
        direction TB
        JOB01["<b>JOB-01: Device Heartbeat Watchdog</b><br/>Kiểm tra kết nối định kỳ & Tự động kết nối lại ADB :5555"]
        JOB02["<b>JOB-02: Async Execution Worker</b><br/>Thực thi bất đồng bộ kịch bản / cài APK & Ghi Execution Logs"]
    end

    subgraph K3["3. ĐỐI TƯỢNG BỊ LOẠI TRỪ KHỎI ACTOR — CHUYỂN THÀNH THỰC THỂ DỮ LIỆU"]
        direction TB
        ENT01["<b>Nhóm thiết bị (DeviceGroup)</b>"]
        ENT02["<b>Kịch bản tự động (Script)</b>"]
        ENT03["<b>Kho tệp ứng dụng (ApkPackage)</b>"]
        ENT04["<b>Tiến trình & Nhật ký thực thi (ExecutionJob / Log)</b>"]
    end

    K1 ===>|"Đầu vào Bước 3"| B3(("Bước 3:<br/>Sơ đồ DFD Level 0"))
    K2 -.->|"Đầu vào Bước 4"| B4(("Bước 4:<br/>Cây chức năng FDD"))
    K3 -.->|"Đầu vào Bước 5"| B5(("Bước 5:<br/>Bảng Database"))
```
