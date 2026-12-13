import { useState } from 'react';
import type { DatabasePack } from '../types';

// Explicit foreign keys for the six training schemas.
const links: Record<string, [string, string, string, string?][]> = {
  quanlytour: [['DIEMDL','TINHTP','MaTTP'], ['CHITIET','TOUR','MaTour'], ['CHITIET','DIEMDL','MaDDL']],
  quanlybanhang: [['HOADON','KHACHHANG','MaKH'], ['HOADON','NHANVIEN','MaNV'], ['CTHD','HOADON','SoHD'], ['CTHD','SANPHAM','MaSP']],
  quanlysinhvien: [['SINHVIEN','KHOA','MaKhoa'], ['MONHOC','KHOA','MaKhoa'], ['KETQUA','SINHVIEN','MaSV'], ['KETQUA','MONHOC','MaMH']],
  quanlydean: [['NHANVIEN','NHANVIEN','MaNQL','MaNV'], ['NHANVIEN','PHONGBAN','MaPB'], ['DEAN','PHONGBAN','MaPB'],
    ['PHANCONG','NHANVIEN','MaNV'], ['PHANCONG','DEAN','MaDA'], ['THANNHAN','NHANVIEN','MaNV']],
  'tonghop-khachsan': [['PHONG','LOAIPHONG','MaLP'], ['DATPHONG','KHACHHANG','MaKH'], ['DATPHONG','PHONG','MaPhong'],
    ['SUDUNGDV','DATPHONG','MaDP'], ['SUDUNGDV','DICHVU','MaDV']],
  quanlythuvien: [['SACH','THELOAI','MaTL'], ['PHIEUMUON','DOCGIA','MaDG'], ['CTMUON','PHIEUMUON','MaPM'], ['CTMUON','SACH','MaSach']],
};

function joinPath(dbId: string, start: string, end: string) {
  const queue = [{ table: start, sql: 'FROM ' + start }];
  const visited = new Set([start]);
  for (const {table, sql} of queue) {
    for (const [child, parent, fk, pk = fk] of links[dbId] || []) {
      if (table !== child && table !== parent) continue;
      const other = child === table ? parent : child;
      if (other === table && table === start && start === end)
        return sql + '\nJOIN ' + table + ' AS manager ON ' + table + '.' + fk + ' = manager.' + pk;
      if (visited.has(other)) continue;
      const next = sql + '\nJOIN ' + other + ' ON ' + child + '.' + fk + ' = ' + parent + '.' + pk;
      if (other === end) return next;
      visited.add(other);
      queue.push({ table: other, sql: next });
    }
  }
  return '';
}

export function JoinExplorer({ db, insert }: { db: DatabasePack; insert?: (sql: string) => void }) {
  const [from, setFrom] = useState(db.tables[0]?.name);
  const [to, setTo] = useState(db.tables[1]?.name);
  const path = joinPath(db.id, from, to);
  return <section className="p-3 rounded-xl bg-sky-500/5 border border-sky-500/25 space-y-3 text-xs text-slate-700 dark:text-slate-200">
    <div className="flex justify-between items-center">
      <strong>Tìm đường nối qua khóa ngoại</strong>
      {path && insert && <button className="font-semibold text-sky-700 dark:text-sky-300" onClick={() => insert(path)}>Chèn SQL</button>}
    </div>
    <div className="flex gap-2 items-center">
      {[from, to].map((value, i) => <select key={i} aria-label={i ? 'Bảng đích' : 'Bảng nguồn'} value={value}
        onChange={e => (i ? setTo : setFrom)(e.target.value)}
        className="flex-1 min-w-0 border border-slate-500/25 bg-white dark:bg-[#111622] rounded-md p-2">
        {db.tables.map(t => <option key={t.name}>{t.name}</option>)}
      </select>)}
    </div>
    <pre className="whitespace-pre-wrap break-words leading-5">{path || 'Không có đường nối phù hợp. Chọn bảng khác.'}</pre>
  </section>;
}
