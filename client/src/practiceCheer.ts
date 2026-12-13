import type { Question, QuestionProgress } from './types';

const everyday = [
  'Đúng rồi đó! Bạn làm mình vui lây luôn rồi nè.',
  'Chính xác! Cảm giác thấy kết quả khớp thật đã nhỉ?',
  'Đẹp quá! Câu này bạn xử lý ngon lành rồi.',
  'Một tràng pháo tay cho đáp án vừa rồi!',
  'Khớp rồi kìa! Cho bạn một cái đập tay thật kêu nào 🙌',
  'Làm được rồi kìa! Nhớ công nhận công sức của mình nhé.',
  'Có người đang học SQL rất ra dáng rồi nha!',
  'Vừa có thêm một lý do để tự tin khi vào phòng thi rồi đấy.',
  'Chuẩn luôn! Mình thích màu xanh này ghê.',
  'Lại thêm một câu SQL cho ra đúng kết quả. Hay lắm!',
  'Có người vừa chinh phục thêm một bài SQL đây này.',
  'Đáp án đúng rồi. Chạm tay ăn mừng nào!',
  'Câu này bạn xử lý được rồi đấy. Giỏi lắm!',
  'Ê, làm được thật rồi kìa! Mình tự hào về bạn đấy.',
  'Nộp bài, thấy màu xanh, thở phào. Tuyệt!',
  'Đề hỏi gì là bạn tìm ra đúng cái đó. Chuẩn ghê!',
  'Một bài nữa đã nằm trong tầm tay.',
  'Đúng ý đề luôn. Cho mình xin phép vỗ tay nhé!',
  'Xanh rồi! Mình mà ngồi cạnh là đập tay với bạn ngay.',
  'Kết quả nói thay tất cả rồi. Làm tốt lắm!',
  'Bài này đã có lời giải của riêng bạn rồi.',
  'Mình biết là bạn làm được mà!',
  'Ăn mừng một chút đã, câu tiếp theo đợi được.',
  'Lần này SQL Server và bạn cùng chung ý kiến rồi!',
  'Được đấy! Bạn vừa biến yêu cầu của đề thành một câu lệnh chạy đúng.',
  'Bạn thấy công sức mình bỏ ra bắt đầu có kết quả rồi chứ? Giỏi lắm!',
  'Chính xác! Đừng đánh giá thấp khả năng của mình nha.',
  'Xong đẹp! Hôm nay bạn có chuyện để khoe rồi đấy.',
  'Bạn vừa ghi thêm một điểm cho đội yêu SQL!',
  'Đúng rồi đó. Cứ học theo nhịp của bạn nhé.',
  'Bạn vừa cho mình thêm một lý do để cổ vũ hết mình rồi!',
  'Thấy bạn làm đúng mà mình cũng cười theo luôn.',
  'Ngon rồi! Cứ giải được từng câu thế này là lên tay đấy.',
  'Khoan bấm câu tiếp theo, cho mình khen bạn giỏi một cái đã!',
  'Hôm nay có thêm một bài SQL bạn tự giải được rồi.',
  'Đúng yêu cầu, khớp kết quả. Mời bạn nhận một cái đập tay!',
  'Thêm một bài bạn có thể tự tin nói “câu này mình làm được” rồi!',
  'Bài này coi như đã thu phục xong!',
  'Đáp án vừa rồi xứng đáng được khoanh một vòng thật to.',
  'Bạn làm được rồi! Mình ngồi đây cổ vũ tiếp nhé.',
  'Cứ đà này thì gặp SQL trong phòng thi cũng đỡ run hẳn nhỉ!',
  'Giỏi thế này mà không khen thì phí quá!',
  'Câu này bạn thắng rồi. Đề bài xin chịu thua!',
  'Màu xanh hợp với bài làm của bạn ghê.',
  'Công ngồi luyện SQL của bạn đáng giá lắm đấy. Nhìn kết quả kìa!',
  'Chuẩn bài! Mình đang âm thầm cổ vũ mà giờ muốn reo lên luôn rồi.',
  'Một điểm cho SQL, mười điểm cho tinh thần chịu khó của bạn!',
  'Bài làm đã qua kiểm tra. Bạn có quyền tự hào về mình đấy.',
  'Mình vừa thấy một lời giải đúng. Tác giả đang ngồi trước màn hình kìa!',
  'Tới công chuyện rồi, có người sắp thành cao thủ SQL rồi đây 😎',
  'Đúng rồi, thở phào được rồi nha. Bạn làm tốt lắm!',
  'Giải được câu này rồi thì cứ mạnh dạn tin vào mình thêm chút nữa nhé.',
  'SQL ra đề, bạn đáp gọn bằng một lần làm đúng. Quá đẹp!',
  'Nhìn kết quả này là mình muốn bấm nút vỗ tay ngay.',
  'Xử lý đẹp quá! Cho mình góp một tiếng “yeah” với!',
  'Bạn và SQL vừa có một cuộc trò chuyện rất ăn ý.',
  'Đáp án khớp rồi! Mình thích cái cách bạn chịu khó ngồi luyện thế này.',
  'Thêm một câu có thể tự tin gạch khỏi danh sách cần làm.',
  'Bạn đang làm rất tốt. Mình vẫn ở đây cổ vũ cho bạn nè!',
  'Xin chúc mừng người vừa làm cho màn hình chuyển xanh!',
];

const comeback = [
  'Sửa được rồi! Công thử lại vừa nãy đáng giá đấy.',
  'Từ đỏ sang xanh rồi kìa. Mừng cho bạn quá!',
  'Lần trước chưa khớp, lần này thì chuẩn rồi!',
  'Cảm giác tự sửa được lỗi của mình thích thật nhỉ?',
  'Bạn đã quay lại và giải được câu này. Đáng tự hào lắm!',
  'Cú lội ngược dòng thành công!',
  'Chỗ vướng vừa rồi đã được tháo gỡ. Hay lắm!',
  'May mà bạn thử thêm lần nữa. Đúng rồi đấy!',
  'Chính cái lúc bạn quyết định thử lại ấy, mình thấy bạn rất ngầu.',
  'Lần thử trước đã giúp bạn đi đến lời giải này rồi.',
  'Câu này từng làm khó bạn, giờ thì bạn giải được rồi!',
  'Biết sai rồi sửa được mới đáng nể chứ. Bạn làm được rồi đó!',
  'Kiên trì có thưởng! Câu trả lời lần này chính xác.',
  'Đổi được kết quả từ sai sang đúng, đáng để ăn mừng gấp đôi!',
  'Bài này cuối cùng cũng chịu hiện màu xanh rồi.',
  'Thấy chưa, lần nộp trước đâu phải kết thúc của bài này.',
  'Bạn đã tìm được cách vượt qua chỗ khó rồi. Đập tay nào!',
  'Nhìn màu xanh này mà xem, công bạn ngồi sửa đâu có uổng!',
  'Làm lại và làm được. Mình thích tinh thần này!',
  'Kết quả lần này đã đúng. Cảm ơn bạn vì đã không bỏ cuộc nhé.',
];

const firstTry = [
  'Đúng ngay lần nộp đầu tiên. Khởi đầu đẹp đấy!',
  'Một lần nộp, một dấu tích xanh. Quá đã!',
  'Vừa chấm lần đầu đã có tin vui rồi!',
  'Ơ, mới nộp lần đầu đã đúng luôn rồi à? Đỉnh ghê!',
  'Câu này qua ngay lượt đầu. Chúc mừng nhé!',
  'Một phát trúng đích! Bạn giải đúng ngay lần nộp đầu.',
  'Chưa cần nộp lại đã thấy màu xanh. Hay lắm!',
  'Lượt đầu tiên và đáp án đã khớp. Đáng khen!',
  'Bài này chỉ cần một lần chấm là đủ rồi!',
  'Lần nộp đầu suôn sẻ thế này thì vui thật đấy.',
];

const difficult = [
  'Một bài khó đã được giải quyết. Bạn làm tốt lắm!',
  'Đề ra thử thách lớn, bạn đáp lại bằng một lời giải đúng.',
  'Bài khó thế này mà bạn cũng giải được. Nể thật đấy!',
  'Qua được bài khó thế này, bạn có thêm lý do để tin vào mình rồi.',
  'Bài khó mà vẫn xanh! Mình vỗ tay lâu hơn một chút nhé.',
  'Bài này mình phải đứng dậy vỗ tay mới đủ. Bạn giỏi ghê!',
  'Một thử thách khó đã có lời giải. Đáng công luyện tập!',
  'Câu này nặng ký đấy. Bạn vượt qua rồi!',
  'Đề khó cũng có ngày gặp đúng người giải được nó.',
  'Qua ải khó rồi! Có ai đó vừa khiến mình phải trầm trồ đây này.',
];

const division = [
  'Phép chia quan hệ đã có lời giải. Bạn làm được rồi!',
  'Chữ “tất cả” trong đề lần này không làm khó được bạn.',
  'Qua được bài phép chia mà vẫn giữ đúng giới hạn của đề. Hay lắm!',
  'Thêm một bài phép chia chuyển xanh. Đáng để ăn mừng!',
  'Đụng ngay phép chia mà vẫn lấy được dấu xanh. Quá chiến!',
  'Đây rồi! Giải được phép chia thế này thì phải tự hào một chút chứ!',
  'Tìm đủ những trường hợp thỏa điều kiện của phép chia rồi đấy!',
  'Phép chia quan hệ vừa mất thêm một cơ hội làm khó bạn.',
  'Bạn vừa xử lý được một dạng bài rất dễ sót trường hợp. Giỏi lắm!',
  'Phép chia cũng phải nhường đường cho bạn hôm nay rồi! 🔥',
];

const review = [
  'Lại đúng nữa rồi! Lần trước mà còn nghi mình gặp may thì giờ tin vào mình được rồi nha.',
  'Gặp lại bài này mà vẫn xử lý ngon lành. Phong độ ổn áp ghê!',
  'Đúng tiếp rồi kìa! Mình bắt đầu thấy bạn với SQL hợp nhau rồi đó.',
  'Làm được một lần đã vui, làm lại vẫn đúng còn đã hơn! 🙌',
  'Bài cũ mà mình vẫn muốn khen bạn một câu mới. Vững tay lắm rồi đấy!',
  'Bạn chịu khó quay lại luyện cả bài đã làm đúng. Mình nể nhất chỗ đó.',
  'Câu này lại chịu thua bạn rồi. Cho nó xin trận phục thù nữa không? 😄',
  'Đúng thêm lần nữa! Có bằng chứng để tự tin hơn rồi nha.',
  'Này, bạn làm được lần nữa rồi đấy! Đừng có bảo là mình không giỏi nha.',
  'Lại xanh! Mình thích cái cách bạn cứ âm thầm luyện rồi tiến bộ từng chút một.',
  'Làm lại vẫn chuẩn thế này thì vào phòng thi cứ tự tin lên nhé!',
  'Bài này gặp bạn chắc phải tự bật đèn xanh luôn quá!',
  'Vẫn đúng như lần trước. Mình yên tâm về bạn thêm một chút rồi đó.',
  'Có người luyện đến khi làm được rồi vẫn chịu luyện tiếp. Đáng khen ghê!',
  'Giữ được phong độ thế này là giỏi lắm rồi. Đập tay cái nào!',
  'Thấy chưa, bạn có thể làm được chuyện này nhiều hơn một lần mà!',
  'Quay lại gặp đề cũ, bạn vẫn thắng. Mình đứng về đội bạn quả là sáng suốt!',
  'Đáp án vẫn chuẩn. Tự tin lên, bạn có cơ sở để tin vào mình rồi đấy!',
  'Bạn lại làm được rồi! Mình vui nhất là thấy bạn vẫn chịu khó luyện đều như vậy.',
  'Xanh thêm lần nữa! Hôm nay cho mình làm fan của bạn nhé.',
];

const storageKey = 'sql-trainer.recent-cheers.v1';
let recent: string[] = [];
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (Array.isArray(saved)) recent = saved.filter(v => typeof v === 'string').slice(-40);
} catch { /* In-memory rotation still works without browser storage. */ }

export function practiceCheer(question: Question, previous?: QuestionProgress) {
  const pools: string[][] = [];
  if (previous?.needsReview) pools.push(comeback);
  else if (previous?.status === 'solved') pools.push(review);
  else if (!previous?.attempts) pools.push(firstTry);
  if (question.skills.includes('DIVISION')) pools.push(division);
  if (['hard', 'boss'].includes(question.difficulty)) pools.push(difficult);

  const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)];
  const fresh = (line: string) => !recent.includes(line);
  const special = pools.map(pool => pool.filter(fresh)).filter(pool => pool.length);
  const useSpecial = special.length && Math.random() < (previous?.needsReview ? 0.85 : 0.55);
  const message = pick(useSpecial ? pick(special) : everyday.filter(fresh));
  recent = [...recent.slice(-39), message];
  try { localStorage.setItem(storageKey, JSON.stringify(recent)); } catch { /* Optional cache. */ }
  return message;
}
