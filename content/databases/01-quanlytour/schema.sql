-- 1. Danh sách tỉnh/thành
CREATE TABLE TINHTP (
    MaTTP   CHAR(4)       NOT NULL,
    TenTTP  NVARCHAR(100) NOT NULL,
    Mien    NVARCHAR(20)  NOT NULL,
    CONSTRAINT PK_TINHTP PRIMARY KEY (MaTTP)
);
GO

-- 2. Thông tin tour
CREATE TABLE TOUR (
    MaTour  VARCHAR(10)   NOT NULL,
    TenTour NVARCHAR(150) NOT NULL,
    SoNgay  INT           NOT NULL,
    SoDem   INT           NOT NULL,
    PT_Di   NVARCHAR(30)  NOT NULL,
    PT_Ve   NVARCHAR(30)  NOT NULL,
    GiaLe   DECIMAL(12,0) NOT NULL,
    GiaNhom DECIMAL(12,0) NOT NULL,
    CONSTRAINT PK_TOUR PRIMARY KEY (MaTour)
);
GO

-- 3. Các điểm du lịch
CREATE TABLE DIEMDL (
    MaDDL     VARCHAR(10)   NOT NULL,
    TenDDL    NVARCHAR(150) NOT NULL,
    MaTTP     CHAR(4)       NOT NULL,
    Dactrung  NVARCHAR(50)  NOT NULL,
    CONSTRAINT PK_DIEMDL PRIMARY KEY (MaDDL),
    CONSTRAINT FK_DIEMDL_TINHTP
        FOREIGN KEY (MaTTP) REFERENCES TINHTP(MaTTP)
);
GO

-- 4. Các điểm nằm trong lịch trình của từng tour
CREATE TABLE CHITIET (
    MaTour VARCHAR(10) NOT NULL,
    MaDDL  VARCHAR(10) NOT NULL,
    Ngay   INT         NOT NULL,
    Dem    INT         NOT NULL,
    CONSTRAINT PK_CHITIET PRIMARY KEY (MaTour, MaDDL),
    CONSTRAINT FK_CHITIET_TOUR
        FOREIGN KEY (MaTour) REFERENCES TOUR(MaTour),
    CONSTRAINT FK_CHITIET_DIEMDL
        FOREIGN KEY (MaDDL) REFERENCES DIEMDL(MaDDL)
);
GO

INSERT INTO TINHTP (MaTTP, TenTTP, Mien) VALUES
('0071', N'TP. Hồ Chí Minh', N'Miền Nam'),
('0072', N'Cần Thơ',        N'Miền Nam'),
('0073', N'Kiên Giang',     N'Miền Nam'),
('0074', N'Bạc Liêu',       N'Miền Nam'),
('0011', N'Hà Nội',         N'Miền Bắc'),
('0012', N'Lào Cai',        N'Miền Bắc'),
('0013', N'Quảng Ninh',     N'Miền Bắc'),
('0041', N'Đà Nẵng',        N'Miền Trung'),
('0042', N'Quảng Nam',      N'Miền Trung');
GO

INSERT INTO TOUR (MaTour, TenTour, SoNgay, SoDem, PT_Di, PT_Ve, GiaLe, GiaNhom) VALUES
('T001', N'Khám phá TP. Hồ Chí Minh cuối tuần', 2, 1, N'Máy bay', N'Máy bay', 3500000, 3000000),
('T002', N'Biển và núi miền Bắc',              4, 3, N'Máy bay', N'Ô tô',    8500000, 7800000),
('T003', N'Hà Nội - Đà Nẵng - Hội An',          3, 2, N'Máy bay', N'Ô tô',    7200000, 6600000),
('T004', N'Hành trình miền Tây',                4, 3, N'Ô tô',    N'Ô tô',    5000000, 4500000),
('T005', N'Khám phá các điểm miền Nam',         5, 4, N'Máy bay', N'Ô tô',    9800000, 9000000);
GO

INSERT INTO DIEMDL (MaDDL, TenDDL, MaTTP, Dactrung) VALUES
('D001', N'Chợ Bến Thành',       '0071', N'Mua sắm'),
('D002', N'Biển Cần Giờ',        '0071', N'Tắm biển'),
('D003', N'Bến Ninh Kiều',       '0072', N'Mua sắm'),
('D004', N'Đảo Phú Quốc',        '0073', N'Tắm biển'),
('D005', N'Hồ Gươm',             '0011', N'Mua sắm'),
('D006', N'Fansipan',            '0012', N'Leo núi'),
('D007', N'Bản Cát Cát',         '0012', N'Leo núi'),
('D008', N'Vịnh Hạ Long',        '0013', N'Tắm biển'),
('D009', N'Núi Yên Tử',          '0013', N'Leo núi'),
('D010', N'Biển Mỹ Khê',         '0041', N'Tắm biển'),
('D011', N'Ngũ Hành Sơn',        '0041', N'Leo núi'),
('D012', N'Phố cổ Hội An',       '0042', N'Mua sắm');
GO

INSERT INTO CHITIET (MaTour, MaDDL, Ngay, Dem) VALUES
('T001', 'D001', 1, 0),
('T001', 'D002', 2, 1),
('T002', 'D005', 1, 0),
('T002', 'D008', 2, 1),
('T002', 'D009', 3, 2),
('T002', 'D006', 4, 3),
('T003', 'D005', 1, 0),
('T003', 'D010', 2, 1),
('T003', 'D012', 3, 2),
('T004', 'D001', 1, 0),
('T004', 'D003', 3, 2),
('T005', 'D001', 1, 0),
('T005', 'D002', 2, 1),
('T005', 'D003', 3, 2),
('T005', 'D004', 5, 4);
GO
