CREATE TABLE LOAIPHONG (
    MaLP      VARCHAR(10)   NOT NULL PRIMARY KEY,
    TenLP     NVARCHAR(100) NOT NULL,
    DonGia    DECIMAL(12,0) NOT NULL,
    SoNguoiTD INT           NOT NULL
);
GO

CREATE TABLE PHONG (
    MaPhong   VARCHAR(10)   NOT NULL PRIMARY KEY,
    Tang      INT           NOT NULL,
    MaLP      VARCHAR(10)   NOT NULL FOREIGN KEY REFERENCES LOAIPHONG(MaLP),
    TrangThai NVARCHAR(30)  NOT NULL
);
GO

CREATE TABLE KHACHHANG (
    MaKH      VARCHAR(10)   NOT NULL PRIMARY KEY,
    HoTen     NVARCHAR(100) NOT NULL,
    QuocTich  NVARCHAR(50)  NOT NULL,
    HangTV    NVARCHAR(20)  NOT NULL
);
GO

CREATE TABLE DATPHONG (
    MaDP      VARCHAR(10)   NOT NULL PRIMARY KEY,
    MaKH      VARCHAR(10)   NOT NULL FOREIGN KEY REFERENCES KHACHHANG(MaKH),
    MaPhong   VARCHAR(10)   NOT NULL FOREIGN KEY REFERENCES PHONG(MaPhong),
    NgayNhan  DATE          NOT NULL,
    NgayTra   DATE          NOT NULL,
    SoKhach   INT           NOT NULL,
    TrangThai NVARCHAR(30)  NOT NULL
);
GO

CREATE TABLE DICHVU (
    MaDV      VARCHAR(10)   NOT NULL PRIMARY KEY,
    TenDV     NVARCHAR(100) NOT NULL,
    NhomDV    NVARCHAR(50)  NOT NULL,
    DonGiaDV  DECIMAL(12,0) NOT NULL
);
GO

CREATE TABLE SUDUNGDV (
    MaDP      VARCHAR(10)   NOT NULL FOREIGN KEY REFERENCES DATPHONG(MaDP),
    MaDV      VARCHAR(10)   NOT NULL FOREIGN KEY REFERENCES DICHVU(MaDV),
    SoLuong   INT           NOT NULL,
    CONSTRAINT PK_SUDUNGDV PRIMARY KEY (MaDP, MaDV)
);
GO

INSERT INTO LOAIPHONG VALUES
('LP01', N'Standard', 800000,  2),
('LP02', N'Deluxe',   1500000, 3),
('LP03', N'Suite',    3200000, 4);
GO

INSERT INTO PHONG VALUES
('P101', 1, 'LP01', N'Sẵn sàng'),
('P102', 1, 'LP01', N'Sẵn sàng'),
('P201', 2, 'LP02', N'Sẵn sàng'),
('P202', 2, 'LP02', N'Bảo trì'),
('P301', 3, 'LP03', N'Sẵn sàng'),
('P302', 3, 'LP03', N'Sẵn sàng');
GO

INSERT INTO KHACHHANG VALUES
('KH01', N'Nguyễn Gia Huy',  N'Việt Nam', N'Gold'),
('KH02', N'Trần Bảo Trâm',   N'Việt Nam', N'Platinum'),
('KH03', N'Kenji Sato',      N'Nhật Bản', N'Platinum'),
('KH04', N'Emily Watson',    N'Mỹ',       N'Silver'),
('KH05', N'Lê Minh Khang',   N'Việt Nam', N'Silver');
GO

INSERT INTO DATPHONG VALUES
('DP01', 'KH01', 'P101', '2026-04-01', '2026-04-04', 2, N'Hoàn tất'),
('DP02', 'KH02', 'P301', '2026-04-02', '2026-04-06', 3, N'Hoàn tất'),
('DP03', 'KH03', 'P301', '2026-04-10', '2026-04-13', 2, N'Hoàn tất'),
('DP04', 'KH02', 'P201', '2026-05-01', '2026-05-03', 2, N'Hoàn tất'),
('DP05', 'KH04', 'P102', '2026-05-05', '2026-05-07', 2, N'Đã hủy'),
('DP06', 'KH03', 'P201', '2026-05-10', '2026-05-15', 3, N'Hoàn tất');
GO

INSERT INTO DICHVU VALUES
('DV01', N'Spa thư giãn',      N'Cao cấp', 600000),
('DV02', N'Đưa đón sân bay',   N'Cao cấp', 450000),
('DV03', N'Buffet sáng',       N'Ẩm thực', 250000),
('DV04', N'Giặt ủi nhanh',     N'Tiện ích', 150000),
('DV05', N'Phòng gym VIP',     N'Cao cấp', 300000);
GO

INSERT INTO SUDUNGDV VALUES
('DP01', 'DV03', 3),
('DP01', 'DV04', 1),
('DP02', 'DV01', 2),
('DP02', 'DV02', 1),
('DP02', 'DV05', 2),
('DP02', 'DV03', 4),
('DP03', 'DV01', 1),
('DP03', 'DV02', 1),
('DP04', 'DV03', 2),
('DP06', 'DV05', 3);
GO
