# BƯỚC 1: KHẢO SÁT & HIỂU BÀI TOÁN (PROBLEM SURVEY & BUSINESS ANALYSIS)

> **Tham chiếu yêu cầu gốc:** [`md/requirement.md`](../requirement.md)  
> **Đầu ra phục vụ trực tiếp cho:** Bước 2 — Truy vết & Bóc tách Tác nhân (`md/analysis/2-actor-identification.md`)

---

## 1. Mô hình Chuyển hóa Yêu cầu Hệ thống

```mermaid
%%{init: {'theme': 'dark', 'themeVariables': {'fontSize': '14px'}, 'flowchart': {'nodeSpacing': 24, 'rankSpacing': 45, 'padding': 16}}}%%
flowchart LR
    P["<b>1. Pain Points</b><br/>Thao tác tay trên Xiaowei,<br/>xung đột ADB rớt kết nối,<br/>lệch màn hình & thiếu kịch bản"]
    G["<b>2. Business Goals</b><br/>1 đầu mối ADB tập trung,<br/>tường 38+ màn hình & đồng bộ,<br/>chạy kịch bản lai tự động có Log"]
    B["<b>3. System Boundary</b><br/>On-Premise LAN Web App<br/>(Next.js 16 + NestJS 11 + MongoDB)<br/>dành cho Chủ hệ thống (Admin)"]
    A["<b>4. Acceptance Criteria</b><br/>Định danh Serial+MAC bền vững,<br/>Grid 2-5 FPS / Focus 30-60 FPS,<br/>cô lập lỗi từng máy & gõ tiếng Việt"]

    P ==> G ==> B ==> A
```

---

## 2. Năm Câu hỏi Khảo sát & Hiểu Bài toán Gốc

### Câu 1: Tại sao cần xây dựng hệ thống này? *(Mục đích kinh doanh & Ranh giới hệ thống)*

- **Tự chủ nền tảng Web điều khiển nội bộ (On-Premise LAN):** Thay thế hoàn toàn phần mềm đóng bên thứ 3 (như Xiaowei), loại bỏ giới hạn tính năng bản quyền VIP và giải phóng người dùng khỏi việc bị trói buộc trên một máy PC cài phần mềm Desktop duy nhất.
- **Chấm dứt xung đột kết nối phần cứng trên mạng LAN:** Gom toàn bộ việc quản lý dàn 38+ thiết bị Android BoxPhone (giao tiếp qua mạch Ethernet OTG `eth0`, cổng TCP `:5555` trên dải `192.168.1.0/24`) về **1 đầu mối kết nối ADB tập trung duy nhất** tại Backend, khắc phục triệt để tình trạng nhiều tiến trình ADB Server (`5037`, `5038`) tranh chấp làm thiết bị báo mất kết nối.
- **Hợp nhất Giám sát trực quan, Điều khiển đồng bộ & Tự động hóa kịch bản:** Cung cấp trên cùng một giao diện Web cả **Tường màn hình trực tiếp (Live Screen Wall)**, **Điều khiển/Đồng bộ nhiều máy (Synchronizer)** và **Bộ thiết lập & thực thi kịch bản tự động (Hybrid Automation Engine)** tùy biến linh hoạt theo đúng quy trình vận hành thực tế.

---

### Câu 2: Hiện tại quy trình đang làm như thế nào? *(Quy trình thủ công hiện hữu — As-Is)*

1. Người vận hành ngồi trực tiếp trước 1 máy tính trạm Windows cố định (`192.168.1.71`) nối mạng LAN với BoxPhone và mở phần mềm Desktop **Xiaowei**.
2. Truy cập mục OTG, bật cổng mạng mặc định `5555` và bấm quét dải IP `192.168.1.1 - 192.168.1.255` để kết nối và hiển thị 38 màn hình điện thoại (`SM-G950F` và `SM-N770F`).
3. Khi một số điện thoại bị báo *"Điện thoại đã ngắt kết nối"* hoặc treo *"Đang tải..."* (do xung đột với tiến trình ADB Server ngầm khác trên máy hoặc thiết bị đổi IP sau khi khởi động lại), phải bấm quét lại mạng và rà soát thủ công từng vị trí máy.
4. Dùng chuột và bàn phím máy tính để thao tác tay trên từng điện thoại hoặc bật đồng bộ chuột thủ công cho toàn bộ công việc hằng ngày (cài đặt ứng dụng, mở app, chạm, vuốt, nhập chữ); hiện chưa có luồng thiết lập và chạy kịch bản tự động bài bản.
5. Tự quan sát trạng thái và kết quả xử lý trên từng ô màn hình bằng mắt thường, hoàn toàn không có lịch sử tác vụ hay nhật ký lỗi lưu trữ để đối soát.

---

### Câu 3: Vấn đề (Nỗi đau) hiện tại là gì? *(Chuyển hóa thành Mục tiêu hệ thống)*

| Vấn đề hiện tại (Pain Points) | Hệ quả thực tế | Mục tiêu hệ thống tương ứng (System Objectives) |
|---|---|---|
| **1. Thao tác tay & đồng bộ chuột thủ công lặp đi lặp lại**, chưa có bộ chạy kịch bản tự động | Tốn nhiều thời gian và công sức, bắt buộc người dùng phải ngồi trực máy liên tục, không thể tự chạy chuỗi tác vụ dài trên 38 máy | Xây dựng **Bộ thiết kế & thực thi kịch bản tự động (Automation Engine)** chạy đồng loạt trên danh sách/nhóm thiết bị mà không cần ngồi canh |
| **2. Lệch tỷ lệ màn hình giữa 2 dòng máy** (`SM-G950F` `1080x2220` vs `SM-N770F` `1080x2400`) & **khó nhập tiếng Việt có dấu** | Khi đồng bộ click theo tọa độ điểm ảnh tuyệt đối dễ bị bấm trượt nút; giao thức `adb input text` thuần không gõ được tiếng Việt Unicode | Chuẩn hóa mọi thao tác chạm/vuốt theo **tỷ lệ tương đối `(0.0 ➔ 1.0)`**, kết hợp tìm phần tử UI qua **`UIAutomator`** và nhập tiếng Việt Unicode qua **Clipboard/Scrcpy** |
| **3. Xung đột đa ADB Server (`5037` / `5038`) & thay đổi IP DHCP** trên mạng LAN | Thiết bị thường xuyên bị giằng kết nối dẫn tới báo ngắt kết nối giả; khi khởi động lại Box/Router bị nhảy IP làm đảo lộn thứ tự ô máy | Duy trì **1 đầu mối ADB duy nhất** ở Backend, quét LAN `:5555` và định danh cố định từng máy theo **`serial` phần cứng + `mac_address` (`00:E0:9A:...`)** |
| **4. Phụ thuộc 1 PC cài Xiaowei** (bị giới hạn bản quyền VIP) và **thiếu lưu vết lịch sử** | Không thể mở trình duyệt từ máy khác trong LAN để theo dõi/điều khiển; khi có máy chạy lỗi không biết dừng ở bước nào | Xây dựng **Web Application nội bộ** có xác thực bảo mật, truy cập từ mọi trình duyệt trong LAN và lưu **Nhật ký thực thi (`Execution Logs`)** chi tiết từng bước |

---

### Câu 4: Ai là người tham gia sử dụng? *(Danh sách đối tượng sử dụng sơ bộ)*

| Nhóm đối tượng (thô) | Căn cứ xác định | Nhu cầu chính trên hệ thống |
|---|---|---|
| **Chủ hệ thống / Quản trị viên duy nhất (`Admin`)** | Người dùng xác nhận trực tiếp quản lý và tự vận hành toàn bộ dàn 38+ thiết bị, không phân chia nhân viên phụ | Đăng nhập bảo mật vào hệ thống Web; quét mạng LAN `:5555` và quản lý danh sách/nhóm thiết bị cố định theo Serial+MAC; giám sát tường 38 màn hình thời gian thực; phóng to điều khiển đơn lẻ hoặc đồng bộ nhiều máy; quản lý kho file APK & cài đặt hàng loạt; tự thiết kế, chỉnh sửa, kích hoạt/dừng kịch bản tự động và tra cứu log thực thi |

---

### Câu 5: Kết quả mong muốn là gì? *(Tiêu chí nghiệm thu — Acceptance Criteria)*

| Mục tiêu hệ thống | Tiêu chí đạt cụ thể (Kiểm chứng được) |
|---|---|
| **1. Quản lý kết nối ADB tập trung & Định danh thiết bị bền vững** | • Backend NestJS quản lý toàn bộ kết nối thiết bị qua 1 đầu mối ADB duy nhất trên cổng TCP `:5555`, kết nối ổn định đủ 38 thiết bị.<br/>• Chức năng quét LAN (`192.168.1.1-254:5555`) tự động đối chiếu `serial` (`ro.boot.serialno`) + `mac_address` (`00:E0:9A:...`) để cập nhật IP mới mà vẫn giữ nguyên số thứ tự vị trí (`slot_number`), tên máy và nhóm thiết bị đã cấu hình. |
| **2. Tường màn hình trực tiếp (Live Grid Wall) & Điều khiển / Đồng bộ mượt** | • Hiển thị đồng thời 38 màn hình trên giao diện Web ở chế độ lưới tối ưu băng thông (`2–5 FPS`, độ phân giải thu nhỏ) mà không gây treo/lag trình duyệt.<br/>• Khi mở chi tiết 1 máy (Focus) hoặc chọn máy chính để đồng bộ (Master), luồng hình ảnh đạt `30–60 FPS` với độ trễ tương tác `< 150ms`.<br/>• Nhập được tiếng Việt Unicode có dấu, điều khiển đủ phím cứng (`Home`, `Back`, `App Switch`, `Power/Wake`) và đồng bộ thao tác chính xác tỷ lệ giữa `SM-G950F` (`1080x2220`) và `SM-N770F` (`1080x2400`). |
| **3. Thiết lập & Thực thi Kịch bản Lai (Hybrid Automation) kèm Log** | • Tạo, cập nhật, nhân bản và xóa kịch bản gồm chuỗi bước lệnh: Mở/Đóng App theo `package_name`, Cài APK, Chạm/Vuốt theo tỷ lệ tọa độ, Chạm phần tử UI qua `UIAutomator` (`text` / `resource-id` / `content-desc`), Nhập văn bản tiếng Việt, Phím điều hướng, Chờ (`delay`), Vòng lặp (`loop`).<br/>• Kích hoạt chạy hoặc dừng kịch bản trên 1 máy, nhiều máy chọn lẻ hoặc cả nhóm máy; **cô lập lỗi từng thiết bị** (1 máy mất kết nối không làm sập tiến trình của các máy còn lại) và ghi lại log trạng thái từng bước cho mỗi máy. |
| **4. Ứng dụng Web nội bộ bảo mật & tự chủ hoàn toàn** | • Trang đăng nhập bảo mật bằng JWT + Refresh Token lưu trong `httpOnly` Cookie qua tầng BFF Next.js dành cho Chủ hệ thống (`Admin`).<br/>• Hoạt động hoàn chỉnh ngay trên mạng LAN nội bộ, thay thế hoàn toàn Xiaowei trong vận hành hằng ngày. |

---

## 3. Bảng Các Quyết định Nghiệp vụ & Kiến trúc Đã Chốt (Đầu vào cho Bước 2)

| STT | Hạng mục quyết định | Nội dung chốt thiết kế | Trạng thái |
|:---:|---|---|:---:|
| **01** | **Mô hình triển khai (Deployment Topology)** | Triển khai **On-Premise LAN Web Application** (`Next.js 16` + `NestJS 11` + `MongoDB`) đặt trực tiếp trên máy chủ thuộc mạng LAN `192.168.1.0/24` để đạt độ trễ truyền hình ảnh thấp nhất. | `[Đã xác nhận]` |
| **02** | **Cơ chế kết nối & Định danh phần cứng** | Giao tiếp qua **1 đầu mối ADB TCP/IP (`:5555`) duy nhất**; dùng cặp **`serial` phần cứng (`ro.boot.serialno`) + `mac_address` (`00:E0:9A:...`)** làm định danh cố định, cập nhật động `ip_address` khi quét LAN. | `[Đã xác nhận]` |
| **03** | **Kiến trúc truyền hình ảnh & Điều khiển** | Sử dụng **`scrcpy-server`** kết hợp **WebSocket Binary**: tách 2 chế độ *Grid Wall* (`2–5 FPS` tiết kiệm băng thông cho 38+ máy) và *Focus/Master* (`30–60 FPS` độ trễ `< 150ms`); chuẩn hóa tọa độ tương đối `(0.0 ➔ 1.0)` và dán tiếng Việt Unicode qua Clipboard protocol. | `[Đã xác nhận]` |
| **04** | **Kiến trúc Engine Kịch bản tự động** | **Hybrid Script Engine**: kết hợp thao tác vật lý (tỷ lệ tọa độ, vuốt, phím cứng, clipboard text, mở app, cài APK, delay, loop) và thao tác nhận diện giao diện XML (`/system/bin/uiautomator`), chạy bất đồng bộ có cô lập lỗi độc lập từng thiết bị kèm `Execution Logs`. | `[Đã xác nhận]` |
| **05** | **Mô hình Người dùng & Phân quyền** | Hệ thống phục vụ **1 vai trò con người duy nhất là Chủ hệ thống (`Admin`)** toàn quyền vận hành qua cơ chế xác thực JWT + Refresh Token (`httpOnly` Cookie). | `[Đã xác nhận]` |
| **06** | **Ranh giới loại trừ (Out-of-Scope hiện tại)** | Chưa đưa tính năng *Lập lịch hẹn giờ tự động theo khung giờ (Cron Scheduler)*, *Quản lý gán Proxy riêng từng điện thoại* và *Phân quyền nhiều nhân viên phụ (Multi-operator)* vào phiên bản hiện tại để tập trung tối ưu trải nghiệm cốt lõi. | `[Đã xác nhận]` |
