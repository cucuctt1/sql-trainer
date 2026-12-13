const CHEER_MESSAGES = [
  'Tuyệt vời! Câu SQL của bạn đã rất gọn gàng và tối ưu — chuẩn phong độ 10 điểm đi thi!',
  'Quá đỉnh! Truy vấn ngắn gọn, mạch lạc, không cần tối ưu thêm nữa!',
  'Xuất sắc! Cách viết của bạn vừa sạch, vừa nhanh gõ, vừa đúng chuẩn T-SQL!',
  'Chuẩn chỉnh! Đây chính là cách viết tối ưu nhất cho dạng bài này — tiếp tục phát huy nhé!',
];

function stripCommentsAndNormalize(sql) {
  return (sql || '')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--.*$/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function countPattern(str, regex) {
  const m = str.match(regex);
  return m ? m.length : 0;
}

function analyzeOptimization(userSql, question) {
  const uNorm = stripCommentsAndNormalize(userSql);
  const rNorm = stripCommentsAndNormalize(question.referenceSql || '');
  const tips = [];

  const uSelects = countPattern(uNorm, /\bSELECT\b/gi);
  const rSelects = countPattern(rNorm, /\bSELECT\b/gi);
  const uIns = countPattern(uNorm, /\bIN\s*\(\s*SELECT\b/gi);
  const rIns = countPattern(rNorm, /\bIN\s*\(\s*SELECT\b/gi);

  // 1. Implicit comma join: FROM tbl1 a, tbl2 b
  if (/\bFROM\s+[\w\[\]]+(\s+(?:AS\s+)?\w+)?\s*,\s*[\w\[\]]+/i.test(uNorm)) {
    tips.push(
      'Nên dùng JOIN ... ON ... tường minh thay vì liệt kê nhiều bảng bằng dấu phẩy (FROM A, B) để tránh lỗi tích Đề-các và dễ đọc hơn.'
    );
  }

  // 2. Excess subqueries compared to reference
  if (question.type === 'select' && uSelects >= rSelects + 2) {
    tips.push(
      `Bạn đang dùng ${uSelects} câu SELECT lồng nhau; có thể rút gọn xuống còn ${rSelects} câu bằng JOIN trực tiếp để ngắn hơn và nhanh gõ hơn khi đi thi.`
    );
  } else if (uIns >= 2 && uIns > rIns) {
    tips.push(
      'Có nhiều subquery IN (SELECT ...) lồng nhau — bạn có thể thay bằng JOIN hoặc EXISTS để câu lệnh gọn và thực thi nhanh hơn.'
    );
  }

  // 3. Derived table wrapper FROM (SELECT ...) when reference doesn't need it
  if (
    !question.skills?.includes('DIVISION') &&
    /\bFROM\s*\(\s*SELECT\b/i.test(uNorm) &&
    !/\bFROM\s*\(\s*SELECT\b/i.test(rNorm) &&
    !/\bWITH\b/i.test(rNorm)
  ) {
    tips.push(
      'Không cần bọc truy vấn con trong FROM (SELECT ...) — dùng JOIN / GROUP BY trực tiếp sẽ ngắn gọn và dễ kiểm soát cột hơn.'
    );
  }

  // 4. Verbose Top-N when TOP (1) WITH TIES is available
  if (
    /\bTOP\s*\(?\s*1\s*\)?\s+WITH\s+TIES\b/i.test(rNorm) &&
    !/\bWITH\s+TIES\b/i.test(uNorm) &&
    uSelects > rSelects
  ) {
    tips.push(
      'Với bài toán "nhiều nhất / cao nhất (đồng hạng)" trong T-SQL, dùng SELECT TOP (1) WITH TIES ... ORDER BY ... DESC sẽ ngắn hơn rất nhiều so với subquery MAX/ALL!'
    );
  }

  // 5. NOT IN (SELECT ...) -> NOT EXISTS (NULL-safe)
  if (/\bNOT\s+IN\s*\(\s*SELECT\b/i.test(uNorm) && /\bNOT\s+EXISTS\b/i.test(rNorm)) {
    tips.push(
      'Nên ưu tiên NOT EXISTS thay vì NOT IN (SELECT ...) để an toàn khi dữ liệu có giá trị NULL và tối ưu hơn trên bảng lớn.'
    );
  }

  // 6. Trigger using scalar variable assignment instead of set-based IF EXISTS
  if (
    question.type === 'trigger' &&
    /\bDECLARE\s+@/i.test(uNorm) &&
    !/\bDECLARE\s+@/i.test(rNorm)
  ) {
    tips.push(
      'Trong Trigger T-SQL, dùng trực tiếp IF EXISTS (SELECT 1 FROM inserted ...) thay vì DECLARE biến sẽ ngắn hơn và luôn an toàn khi INSERT/UPDATE nhiều dòng.'
    );
  }

  // 7. Significantly more verbose than reference SQL
  if (
    tips.length === 0 &&
    rNorm.length > 0 &&
    uNorm.length > rNorm.length * 1.45 &&
    uNorm.length - rNorm.length > 55 &&
    uSelects >= rSelects
  ) {
    tips.push(
      'Câu truy vấn của bạn đúng kết quả nhưng hơi dài. Bạn có thể tham khảo phiên bản rút gọn dưới đây để tiết kiệm thời gian gõ khi làm bài thi.'
    );
  }

  if (tips.length === 0) {
    const idx = Math.abs(
      (question.id || '').split('').reduce((a, c) => a + c.charCodeAt(0), uNorm.length)
    ) % CHEER_MESSAGES.length;
    return {
      hasOptimization: false,
      cheerMessage: CHEER_MESSAGES[idx],
      tips: [],
      suggestedSql: null,
    };
  }

  return {
    hasOptimization: true,
    cheerMessage: null,
    tips,
    suggestedSql: question.referenceSql,
  };
}

module.exports = { analyzeOptimization };
