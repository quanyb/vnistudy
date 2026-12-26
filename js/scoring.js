// Chấm điểm thuần (không đụng DOM, không gọi mạng).
// Phần I: 0.25đ/câu đúng.
// Phần II: lũy tiến theo số ý đúng trong một câu (1 ý = 0.1, 2 ý = 0.25, 3 ý = 0.5, 4 ý = 1.0).
// Phần III: 0.5đ/câu đúng, so sánh chuỗi sau khi cắt khoảng trắng.

const PART2_SCORE_BY_CORRECT_COUNT = [0, 0.1, 0.25, 0.5, 1.0];

function calculateScore(answerKey, studentAnswers) {
  if (!answerKey || !studentAnswers) return 0;

  let score = 0;

  const key1 = answerKey.part1 || {};
  const answers1 = studentAnswers.part1 || {};
  for (const question of Object.keys(key1)) {
    if (answers1[question] === key1[question]) score += 0.25;
  }

  const key2 = answerKey.part2 || {};
  const answers2 = studentAnswers.part2 || {};
  for (const question of Object.keys(key2)) {
    const studentChoices = answers2[question] || {};
    const correctCount = Object.keys(key2[question]).filter(
      (item) => studentChoices[item] === key2[question][item]
    ).length;
    score += PART2_SCORE_BY_CORRECT_COUNT[correctCount];
  }

  const key3 = answerKey.part3 || {};
  const answers3 = studentAnswers.part3 || {};
  for (const question of Object.keys(key3)) {
    const studentValue = String(answers3[question] ?? "").trim();
    if (studentValue === String(key3[question] ?? "").trim()) score += 0.5;
  }

  return Math.round(score * 100) / 100;
}

if (typeof module !== "undefined") {
  module.exports = { calculateScore, PART2_SCORE_BY_CORRECT_COUNT };
}
