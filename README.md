# VniStudy (chạy tĩnh, không cần Flask)

Mở trực tiếp `index.html` bằng trình duyệt để dùng. Dữ liệu được lưu trên Firebase Firestore nên học sinh và admin dùng chung được trên nhiều máy.

## Cài đặt một lần

1. Vào https://console.firebase.google.com, tạo project mới.
2. Trong project: **Build > Firestore Database > Create database**, chọn chế độ production hoặc test.
3. **Project settings > Your apps > Web (</>)**, đăng ký app, rồi copy khối `firebaseConfig`.
4. Mở `js/config.js`, dán các giá trị đó vào `FIREBASE_CONFIG`.
5. (Tùy chọn) Đổi `ADMIN_PASSWORD` và `EXAM_DURATION_MINUTES` trong cùng file.

## Quy trình dùng

1. Mở `admin.html`, nhập mật khẩu admin.
2. **Nhập đề cũ**: chọn file `exams.json` cũ và bấm Nhập (nếu có).
3. **Tạo đề mới**: điền tiêu đề, mật khẩu đề, danh sách SBD, đáp án rồi phát hành.
4. **Thêm học sinh**: nhập họ tên, mã lớp, SBD (8 số), username, mật khẩu (hoặc bấm Tạo). Gửi username và mật khẩu cho học sinh.
5. Học sinh mở `index.html`, đăng nhập, chọn đề, nhập mật khẩu đề, rồi làm bài.

## Cấu trúc thư mục

```
index.html        đăng nhập học sinh
home.html         danh sách đề
exam.html         phiếu trắc nghiệm + đồng hồ
ranking.html      bảng xếp hạng
admin.html        khu vực admin
css/              style.css (chung), exam.css (phiếu trắc nghiệm)
js/config.js      cấu hình Firebase, mật khẩu admin, thời gian làm bài
js/db.js          toàn bộ truy cập Firestore
js/scoring.js     chấm điểm (cùng logic với app.py cũ)
js/timer.js       đồng hồ đếm ngược
js/auth.js        đăng nhập học sinh và admin
pdfs/             file đề PDF
```

## Lưu ý

- **Quy tắc bảo mật Firestore**: chế độ test cho phép bất kỳ ai đọc, ghi dữ liệu và hết hạn sau 30 ngày. Khi thi thật, hãy viết quy tắc hạn chế, và cân nhắc chấm điểm trên server để học sinh không thấy đáp án.
- Mật khẩu admin và mật khẩu học sinh đều nằm trong dữ liệu phía trình duyệt, nên đây chỉ là rào chắn mức cơ bản.
- Đồng hồ dùng giờ của máy thi để ghi mốc bắt đầu. Mốc này được lưu trên Firestore nên tải lại trang hoặc đổi thiết bị không làm đếm lại từ đầu.
# vnistudy
