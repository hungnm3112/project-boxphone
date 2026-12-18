# BƯỚC 0: YÊU CẦU GỐC & BỐI CẢNH HỆ THỐNG (SYSTEM REQUIREMENT)

## 1. Bối cảnh Thực tế & Hạ tầng Phần cứng (Business & Hardware Context)

- **Quy mô phần cứng hiện hữu:** Cụm **BoxPhone 38 thiết bị Android vật lý** đang vận hành thực tế trong mạng LAN nội bộ (`192.168.1.0/24`).
- **Phương thức kết nối phần cứng:** Toàn bộ bo mạch điện thoại kết nối trực tiếp vào mạng LAN qua mạch **OTG USB-to-Ethernet (`eth0`, dải MAC OUI `00:E0:9A:xx:xx:xx`)**, giao tiếp qua giao thức **ADB over TCP/IP (cổng `:5555`)**.
- **Cấu hình thiết bị thực tế (kiểm chứng trực tiếp qua LAN):**
  1. **Samsung Galaxy S8 (`SM-G950F`):** Android 9 (`SDK 28`), kiến trúc `arm64-v8a`, độ phân giải `1080x2220` (gốc `1440x2960`, `480 dpi`), hỗ trợ `uiautomator`, `screenrecord`, `screencap`, `input`.
  2. **Samsung Galaxy Note 10 Lite (`SM-N770F`):** Android 11 (`SDK 30`), kiến trúc `arm64-v8a`, độ phân giải `1080x2400` (`420 dpi`), có quyền Root (`/system/bin/su`), hỗ trợ mã hóa phần cứng H.264 (`OMX.Exynos.avc`), `uiautomator`, `input`.
- **Hiện trạng & Nỗi đau vận hành:**
  - Đang phải kết hợp các phần mềm bên thứ 3 rời rạc trên máy trạm Windows (`192.168.1.71`) như **Xiaowei** (trình chiếu màn hình/điều khiển) và công cụ chạy tự động khác (như **GenFarmer**).
  - Phát sinh **xung đột nhiều tiến trình ADB Server chạy song song** (`127.0.0.1:5037` và `127.0.0.1:5038`) cùng tranh chấp kết nối TCP `:5555`, khiến thiết bị thường xuyên báo ngắt kết nối giả hoặc đứt luồng điều khiển.
  - Phụ thuộc vào bản quyền VIP đóng của bên thứ 3, khó tùy biến kịch bản chuyên biệt, gõ tiếng Việt/đồng bộ thao tác giữa 2 dòng máy khác tỷ lệ màn hình gặp hạn chế, và chỉ thao tác được trên 1 máy cài phần mềm Desktop thay vì truy cập linh hoạt qua Web.

---

## 2. Mục tiêu Cốt lõi của Hệ thống (System Objectives)

Xây dựng **Hệ thống Quản lý Tập trung, Truyền phát Màn hình Thời gian thực & Tự động hóa Kịch bản BoxPhone** trên nền tảng Web (**Next.js 16 + NestJS 11 + MongoDB**):

1. **Quản lý Kết nối & Định danh Thiết bị Tập trung:**
   - Thống nhất **1 đầu mối quản lý kết nối ADB duy nhất** tại Backend NestJS trên mạng LAN, chấm dứt xung đột đa ADB Server.
   - Tự động quét mạng LAN (`:5555`) và định danh cố định từng thiết bị bằng **`serial` phần cứng (`ro.boot.serialno`) + `mac_address` (`00:E0:9A:...`)** để không bị xáo trộn thứ tự máy/nhóm khi Router cấp lại IP DHCP.
2. **Hiển thị Màn hình Hàng loạt & Điều khiển Thời gian thực (Live Screen Wall & Sync Control):**
   - Hiển thị đồng thời toàn bộ 38+ màn hình thiết bị trên giao diện Web dạng lưới (Grid Wall) với luồng nén tối ưu băng thông (`scrcpy-server` + WebSocket).
   - Phóng to điều khiển mượt 1 thiết bị ở tốc độ khung hình cao (`30–60 FPS`, độ trễ thấp) và hỗ trợ **đồng bộ thao tác (Synchronizer)** từ 1 máy chính sang nhóm máy phụ theo tỷ lệ tọa độ chuẩn hóa `(0.0 ➔ 1.0)` (tương thích chéo giữa `1080x2220` và `1080x2400`).
3. **Thiết lập & Điều phối Chạy Kịch bản Tự động (Automation Script Builder & Execution Engine):**
   - Cho phép người dùng tạo, chỉnh sửa và lưu trữ các kịch bản thao tác tự động (mở ứng dụng, chạm/vuốt theo tỷ lệ tọa độ hoặc tìm phần tử UI qua `UIAutomator`, nhập văn bản tiếng Việt Unicode, phím điều hướng, chờ `delay`, vòng lặp...).
   - Phân phối chạy kịch bản đồng loạt hoặc theo nhóm thiết bị qua hàng đợi, cô lập lỗi từng thiết bị độc lập và lưu vết nhật ký thực thi (`Execution Logs`).
4. **Phân nhóm Tài nguyên & Phân quyền Vận hành (Grouping & RBAC):**
   - Tổ chức thiết bị theo Box / Nhóm nghiệp vụ và phân quyền truy cập rõ ràng cho đội ngũ quản trị & vận hành.

---

## 3. Luồng Nghiệp vụ Tổng thể (End-to-End Pipeline)

1. **Quét & Đồng bộ Thiết bị:** Hệ thống quét dải LAN `:5555` ➔ Kết nối ADB ➔ Đọc thông số phần cứng (`serial`, `mac`, `model`, `os`, `resolution`) ➔ Cập nhật trạng thái Online/Offline và gắn vị trí slot trên BoxPhone.
2. **Giám sát & Điều khiển Trực tiếp:** Hiển thị tường màn hình 38+ máy trên Web ➔ Chọn 1 máy hoặc bật chế độ Đồng bộ nhóm máy ➔ Tương tác chạm, vuốt, nhập chữ, cài APK, khởi động lại hoặc gán Proxy.
3. **Thiết kế Kịch bản:** Khởi tạo kịch bản mới ➔ Cấu hình danh sách bước lệnh (Action Steps) & tham số đầu vào ➔ Lưu và kiểm thử kịch bản trên 1 máy mẫu.
4. **Thực thi & Giám sát Tiến trình:** Chọn kịch bản + Chọn danh sách/nhóm thiết bị đích ➔ Kích hoạt chạy (hoặc dừng khẩn cấp) ➔ Theo dõi trạng thái từng máy thời gian thực và tra cứu lịch sử/log kết quả.
