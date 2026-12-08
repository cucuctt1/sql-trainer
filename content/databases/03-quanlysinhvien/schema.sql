CREATE TABLE KHOA (
    MaKhoa  VARCHAR(10)   NOT NULL PRIMARY KEY,
    TenKhoa NVARCHAR(100) NOT NULL
);
GO

CREATE TABLE SINHVIEN (
    MaSV     VARCHAR(10)   NOT NULL PRIMARY KEY,
    HoTen    NVARCHAR(100) NOT NULL,
    Phai     NVARCHAR(10)  NOT NULL,
    NamSinh  INT           NOT NULL,
    MaKhoa   VARCHAR(10)   NOT NULL FOREIGN KEY REFERENCES KHOA(MaKhoa)
);
GO

CREATE TABLE MONHOC (
    MaMH     VARCHAR(10)   NOT NULL PRIMARY KEY,
    TenMH    NVARCHAR(100) NOT NULL,
    SoTC     INT           NOT NULL,
    MaKhoa   VARCHAR(10)   NOT NULL FOREIGN KEY REFERENCES KHOA(MaKhoa)
);
GO

CREATE TABLE KETQUA (
    MaSV     VARCHAR(10)   NOT NULL FOREIGN KEY REFERENCES SINHVIEN(MaSV),
    MaMH     VARCHAR(10)   NOT NULL FOREIGN KEY REFERENCES MONHOC(MaMH),
    LanThi   INT           NOT NULL,
    Diem     DECIMAL(4,2)  NOT NULL,
    CONSTRAINT PK_KETQUA PRIMARY KEY (MaSV, MaMH, LanThi)
);
GO

INSERT INTO KHOA VALUES
('CNTT', N'Công nghệ thông tin'),
('KT',   N'Kinh tế'),
('NN',   N'Ngoại ngữ');
GO

INSERT INTO SINHVIEN VALUES
('SV01', N'Nguyễn Minh Khôi', N'Nam', 2005, 'CNTT'),
('SV02', N'Trần Ngọc Mai',    N'Nữ',  2005, 'CNTT'),
('SV03', N'Lê Gia Bảo',       N'Nam', 2004, 'CNTT'),
('SV04', N'Phạm Thị Hoa',     N'Nữ',  2005, 'KT'),
('SV05', N'Đỗ Anh Tuấn',      N'Nam', 2004, 'KT'),
('SV06', N'Vũ Khánh Linh',    N'Nữ',  2005, 'NN');
GO

INSERT INTO MONHOC VALUES
('MH01', N'Cơ sở dữ liệu',    3, 'CNTT'),
('MH02', N'Cấu trúc dữ liệu', 4, 'CNTT'),
('MH03', N'Mạng máy tính',    3, 'CNTT'),
('MH04', N'Kinh tế vi mô',    3, 'KT'),
('MH05', N'Kế toán đại cương',3, 'KT'),
('MH06', N'Tiếng Anh chuyên ngành', 2, 'NN');
GO

INSERT INTO KETQUA VALUES
('SV01', 'MH01', 1, 8.50),
('SV01', 'MH02', 1, 7.50),
('SV01', 'MH03', 1, 9.00),
('SV02', 'MH01', 1, 4.00),
('SV02', 'MH01', 2, 7.00),
('SV02', 'MH02', 1, 8.50),
('SV02', 'MH03', 1, 8.00),
('SV03', 'MH01', 1, 3.50),
('SV03', 'MH02', 1, 6.00),
('SV04', 'MH04', 1, 9.00),
('SV04', 'MH05', 1, 8.50),
('SV04', 'MH01', 1, 8.00),
('SV05', 'MH04', 1, 4.50),
('SV05', 'MH04', 2, 5.50);
GO
