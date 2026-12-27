// Lưới nhập đáp án dùng chung cho form tạo đề của giáo viên.
// Số câu khớp với form admin (12 câu phần I, 4 câu phần II, 6 câu phần III).
const KEY_PART1_COUNT = 12;
const KEY_PART2_COUNT = 4;
const KEY_PART3_COUNT = 6;
const KEY_PART2_ITEMS = ["a", "b", "c", "d"];

// Dựng lưới đáp án vào các ô có id: `${prefix}-p1`, `${prefix}-p2`, `${prefix}-p3`.
const buildAnswerKeyGrid = (prefix) => {
  document.getElementById(`${prefix}-p1`).innerHTML = Array.from({ length: KEY_PART1_COUNT }, (_, i) => {
    const q = i + 1;
    const options = ["A", "B", "C", "D"].map((c) => `<option value="${c}">${c}</option>`).join("");
    return `<label class="d-flex align-items-center justify-content-between gap-1 mb-0">Câu ${q}:
      <select id="${prefix}-p1-${q}" class="form-select form-select-sm" style="width: 70px">${options}</select></label>`;
  }).join("");

  document.getElementById(`${prefix}-p2`).innerHTML = Array.from({ length: KEY_PART2_COUNT }, (_, i) => {
    const q = i + 1;
    const items = KEY_PART2_ITEMS.map(
      (item) =>
        `${item}) <select id="${prefix}-p2-${q}-${item}" class="form-select form-select-sm d-inline-block" style="width: 70px">` +
        `<option value="D">Đ</option><option value="S">S</option></select>`
    ).join(" ");
    return `<div class="border rounded p-1 bg-white"><b>Câu ${q}</b><br>${items}</div>`;
  }).join("");

  document.getElementById(`${prefix}-p3`).innerHTML = Array.from({ length: KEY_PART3_COUNT }, (_, i) => {
    const q = i + 1;
    return `<label class="d-flex align-items-center justify-content-between gap-1 mb-0">Câu ${q}:
      <input type="text" id="${prefix}-p3-${q}" class="form-control form-control-sm" style="width: 90px" /></label>`;
  }).join("");
};

// Đọc đáp án theo đúng định dạng mà calculateScore dùng.
const readAnswerKeyGrid = (prefix) => {
  const val = (id) => document.getElementById(id).value;
  const answerKey = { part1: {}, part2: {}, part3: {} };
  for (let q = 1; q <= KEY_PART1_COUNT; q++) {
    answerKey.part1[q] = val(`${prefix}-p1-${q}`);
  }
  for (let q = 1; q <= KEY_PART2_COUNT; q++) {
    answerKey.part2[q] = {};
    KEY_PART2_ITEMS.forEach((item) => {
      answerKey.part2[q][item] = val(`${prefix}-p2-${q}-${item}`);
    });
  }
  for (let q = 1; q <= KEY_PART3_COUNT; q++) {
    answerKey.part3[q] = val(`${prefix}-p3-${q}`).trim();
  }
  return answerKey;
};
