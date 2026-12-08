CREATE TABLE THELOAI (
    MaTL     VARCHAR(10)   NOT NULL PRIMARY KEY,
    TenTL    NVARCHAR(100) NOT NULL
);
GO

CREATE TABLE SACH (
    MaSach    VARCHAR(10)   NOT NULL PRIMARY KEY,
    TenSach   NVARCHAR(150) NOT NULL,
    TacGia    NVARCHAR(100) NOT NULL,
    MaTL      VARCHAR(10)   NOT NULL FOREIGN KEY REFERENCES THELOAI(MaTL),
    NamXB     INT           NOT NULL,
    SoBan     INT           NOT NULL,
    GiaBia    DECIMAL(12,0) NOT NULL
);
GO

CREATE TABLE DOCGIA (
    MaDG      VARCHAR(10)   NOT NULL PRIMARY KEY,
    HoTen     NVARCHAR(100) NOT NULL,
    LoaiDG    NVARCHAR(30)  NOT NULL,
    NgayHetHan DATE         NOT NULL
);
GO

CREATE TABLE PHIEUMUON (
    MaPM      VARCHAR(10)   NOT NULL PRIMARY KEY,
    MaDG      VARCHAR(10)   NOT NULL FOREIGN KEY REFERENCES DOCGIA(MaDG),
    NgayMuon  DATE          NOT NULL,
    HanTra    DATE          NOT NULL
);
GO

CREATE TABLE CTMUON (
    MaPM      VARCHAR(10)   NOT NULL FOREIGN KEY REFERENCES PHIEUMUON(MaPM),
    MaSach    VARCHAR(10)   NOT NULL FOREIGN KEY REFERENCES SACH(MaSach),
    NgayTraTT DATE          NULL,
    TienPhat  DECIMAL(12,0) NOT NULL DEFAULT 0,
    CONSTRAINT PK_CTMUON PRIMARY KEY (MaPM, MaSach)
);
GO

INSERT INTO THELOAI VALUES
('TL01', N'Công nghệ thông tin'),
('TL02', N'Kinh tế'),
('TL03', N'Văn học'),
('TL04', N'Lịch sử');
GO

INSERT INTO SACH VALUES
('S01', N'Hệ quản trị CSDL SQL Server', N'Nguyễn Văn A', 'TL01', 2023, 5, 180000),
('S02', N'Thuật toán và Lập trình',     N'Lê Minh Hoàng','TL01', 2022, 4, 210000),
('S03', N'Kiến trúc Hệ thống',          N'Trần Quốc Bảo','TL01', 2024, 3, 250000),
('S04', N'Kinh tế học Vi mô',           N'Mankiw',       'TL02', 2021, 6, 320000),
('S05', N'Quản trị Tài chính',          N'Phạm Thị Lan', 'TL02', 2023, 2, 195000),
('S06', N'Dế Mèn Phiêu Lưu Ký',         N'Tô Hoài',      'TL03', 2020, 8,  85000),
('S07', N'Số Đỏ',                       N'Vũ Trọng Phụng','TL03',2019, 4,  95000),
('S08', N'Lịch sử Việt Nam cận đại',    N'Đào Duy Anh',  'TL04', 2022, 3, 240000);
GO

INSERT INTO DOCGIA VALUES
('DG01', N'Nguyễn Thảo Vy',   N'Sinh viên', '2027-06-30'),
('DG02', N'Trần Quốc Đạt',    N'Giảng viên','2027-12-31'),
('DG03', N'Lê Hoàng Phúc',    N'Sinh viên', '2026-12-31'),
('DG04', N'Phạm Mỹ Linh',     N'Sinh viên', '2026-09-30'),
('DG05', N'Võ Thành Nam',     N'Giảng viên','2027-03-31');
GO

INSERT INTO PHIEUMUON VALUES
('PM01', 'DG01', '2026-03-01', '2026-03-15'),
('PM02', 'DG01', '2026-03-20', '2026-04-03'),
('PM03', 'DG02', '2026-03-05', '2026-03-19'),
('PM04', 'DG03', '2026-03-10', '2026-03-24'),
('PM05', 'DG04', '2026-04-01', '2026-04-15');
GO

INSERT INTO CTMUON VALUES
('PM01', 'S01', '2026-03-12',     0),
('PM01', 'S02', '2026-03-18', 15000),
('PM02', 'S03', '2026-04-01',     0),
('PM02', 'S04', NULL,             0),
('PM03', 'S01', '2026-03-15',     0),
('PM03', 'S04', '2026-03-22', 15000),
('PM03', 'S05', '2026-03-19',     0),
('PM04', 'S06', '2026-03-20',     0),
('PM04', 'S07', '2026-03-29', 25000),
('PM05', 'S01', NULL,             0);
GO
