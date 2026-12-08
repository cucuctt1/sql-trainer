CREATE TABLE KHACHHANG (
    MaKH    VARCHAR(10)   NOT NULL PRIMARY KEY,
    HoTen   NVARCHAR(100) NOT NULL,
    DiaChi  NVARCHAR(100) NOT NULL,
    LoaiKH  NVARCHAR(20)  NOT NULL,
    DoanhSo DECIMAL(14,0) NOT NULL
);
GO

CREATE TABLE NHANVIEN (
    MaNV    VARCHAR(10)   NOT NULL PRIMARY KEY,
    HoTen   NVARCHAR(100) NOT NULL,
    NgayVL  DATE          NOT NULL
);
GO

CREATE TABLE SANPHAM (
    MaSP    VARCHAR(10)   NOT NULL PRIMARY KEY,
    TenSP   NVARCHAR(100) NOT NULL,
    NuocSX  NVARCHAR(50)  NOT NULL,
    Gia     DECIMAL(12,0) NOT NULL,
    TonKho  INT           NOT NULL
);
GO

CREATE TABLE HOADON (
    SoHD    INT           NOT NULL PRIMARY KEY,
    NgHD    DATE          NOT NULL,
    MaKH    VARCHAR(10)   NOT NULL FOREIGN KEY REFERENCES KHACHHANG(MaKH),
    MaNV    VARCHAR(10)   NOT NULL FOREIGN KEY REFERENCES NHANVIEN(MaNV),
    TriGia  DECIMAL(14,0) NOT NULL
);
GO

CREATE TABLE CTHD (
    SoHD    INT           NOT NULL FOREIGN KEY REFERENCES HOADON(SoHD),
    MaSP    VARCHAR(10)   NOT NULL FOREIGN KEY REFERENCES SANPHAM(MaSP),
    SL      INT           NOT NULL,
    CONSTRAINT PK_CTHD PRIMARY KEY (SoHD, MaSP)
);
GO

INSERT INTO KHACHHANG VALUES
('KH01', N'Nguyễn Văn An',   N'TP.HCM',  N'VIP',    15000000),
('KH02', N'Trần Thị Bình',   N'Hà Nội',  N'Thường',  4200000),
('KH03', N'Lê Hoàng Cường',  N'Đà Nẵng', N'VIP',     9800000),
('KH04', N'Phạm Minh Dung',  N'TP.HCM',  N'Thường',  1200000),
('KH05', N'Võ Quốc Em',      N'Cần Thơ', N'Thường',        0);
GO

INSERT INTO NHANVIEN VALUES
('NV01', N'Hoàng Thanh Hải', '2022-03-10'),
('NV02', N'Đặng Thu Lan',    '2023-06-15'),
('NV03', N'Bùi Quang Minh',  '2024-01-20');
GO

INSERT INTO SANPHAM VALUES
('SP01', N'Bút bi Thiên Long', N'Việt Nam',   5000, 200),
('SP02', N'Tập 200 trang',     N'Việt Nam',  18000, 150),
('SP03', N'Balo học sinh',     N'Việt Nam', 350000,  40),
('SP04', N'Máy tính Casio',    N'Nhật Bản', 650000,  25),
('SP05', N'Bút máy Pilot',     N'Nhật Bản', 280000,  30),
('SP06', N'Giấy A4 Double A',  N'Thái Lan',  95000,  80),
('SP07', N'Bìa còng Plus',     N'Nhật Bản',  75000,  60);
GO

INSERT INTO HOADON VALUES
(1001, '2026-01-10', 'KH01', 'NV01', 1005000),
(1002, '2026-01-15', 'KH01', 'NV02',  930000),
(1003, '2026-02-02', 'KH02', 'NV01',  445000),
(1004, '2026-02-14', 'KH03', 'NV02', 1300000),
(1005, '2026-03-05', 'KH01', 'NV01',  150000),
(1006, '2026-03-20', 'KH04', 'NV02',  350000);
GO

INSERT INTO CTHD VALUES
(1001, 'SP01', 10),
(1001, 'SP02', 10),
(1001, 'SP03',  1),
(1001, 'SP06',  4),
(1002, 'SP04',  1),
(1002, 'SP05',  1),
(1003, 'SP01', 10),
(1003, 'SP06',  4),
(1004, 'SP04',  2),
(1005, 'SP07',  2),
(1006, 'SP03',  1);
GO
