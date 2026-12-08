# SQL Mastery Trainer (T-SQL Exam Arena)

Ứng dụng web luyện thi và làm chủ SQL Server (T-SQL) với **6 cơ sở dữ liệu (146 câu hỏi)** từ Dễ → Trung bình → Khó → Boss, **Ngân hàng 12 đề thi chuẩn 90 phút** + Sinh đề ngẫu nhiên không giới hạn, thực thi an toàn trong sandbox SQL Server, chấm điểm nghiêm ngặt (`CORRECT` / `WRONG`), Ma trận kỹ năng và Hàng đợi ôn tập điểm yếu.

## Khởi chạy nhanh

```powershell
cd C:\Users\Minht\Desktop\sql_practice\sql-trainer
npm start
```

Mở trình duyệt tại **http://localhost:3001** *(hoặc chạy `npm run dev` để bật chế độ dev hot-reload tại `http://localhost:5173`)*.

- SQL Engine: `.\SQLEXPRESS` (tự động tạo và làm sạch cơ sở dữ liệu sandbox `SQLTrainer_Sandbox` trước mỗi lần chạy, không ảnh hưởng dữ liệu thật).

## 6 Cơ sở dữ liệu (146 câu hỏi)

1. `01-quanlytour` — **Quản lý Tour Du Lịch** (28 câu, bao gồm toàn bộ Đề 1 & Đề 2 gốc + mở rộng)
2. `02-quanlybanhang` — **Quản lý Bán Hàng** (24 câu)
3. `03-quanlysinhvien` — **Quản lý Sinh Viên & Điểm Thi** (24 câu)
4. `04-quanlydean` — **Quản lý Đề Án Công Ty** (24 câu)
5. `05-tonghop-khachsan` — **Tổng Hợp Đa Kỹ Năng: Khách Sạn & Dịch Vụ** (24 câu)
6. `06-quanlythuvien` — **Quản lý Thư Viện & Mượn Trả Sách** (22 câu)

## Ngân hàng Đề Thi (`content/exams/`)

Gồm **12 đề thi chuẩn 90 phút** (9 câu/đề: 1 UPDATE + 1 DELETE + 1 ALTER + 1 TRIGGER + 5 SELECT) trải đều trên cả 6 CSDL, bao gồm Đề 1 gốc và Đề 2 gốc, kèm tính năng **Sinh đề ngẫu nhiên** không giới hạn.

## Cách mở rộng (Scale-up không cần sửa code)

- **Thêm CSDL / câu hỏi:** Tạo thư mục `content/databases/07-.../` gồm `schema.sql` + `meta.json` (hoặc thêm câu hỏi vào `meta.json` có sẵn).
- **Thêm Đề thi mới:** Thêm đối tượng đề vào `content/exams/curated-exams.json` hoặc thả thêm file `.json` mới vào `content/exams/`.
- Nhấn nút **Tải lại (Refresh)** trên thanh trên cùng của web (hoặc `POST /api/reload`) để nạp ngay.
- Chạy `npm run verify-content` để tự động kiểm chứng 100% đáp án mẫu & tính hợp lệ của toàn bộ ngân hàng đề trên SQL Server thật.
