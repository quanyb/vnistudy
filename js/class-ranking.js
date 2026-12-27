// Tab Bảng xếp hạng của lớp: các bài đã nộp của học sinh trong lớp, sắp theo điểm giảm dần.
// Giáo viên và admin bấm "Chi tiết" để xem từng câu của học sinh: đúng, sai và đáp án đúng.

const PART2_LABEL = { D: "Đúng", S: "Sai" };

// So sánh bài làm với đáp án. Trả về danh sách từng câu/ý để hiển thị.
const gradeAttempt = (answerKey = {}, answers = {}) => {
  const rows = [];

  Object.keys(answerKey.part1 || {}).forEach((q) => {
    const correct = answerKey.part1[q];
    const student = answers.part1?.[q] ?? "";
    rows.push({ part: "Phần I", label: `Câu ${q}`, student: student || "Không chọn", correct, ok: student === correct });
  });

  Object.keys(answerKey.part2 || {}).forEach((q) => {
    Object.keys(answerKey.part2[q]).forEach((item) => {
      const correct = answerKey.part2[q][item];
      const student = answers.part2?.[q]?.[item] ?? "";
      rows.push({
        part: "Phần II",
        label: `Câu ${q} ý ${item})`,
        student: student ? PART2_LABEL[student] : "Không chọn",
        correct: PART2_LABEL[correct] ?? correct,
        ok: student === correct,
      });
    });
  });

  Object.keys(answerKey.part3 || {}).forEach((q) => {
    const correct = String(answerKey.part3[q] ?? "").trim();
    const student = String(answers.part3?.[q] ?? "").trim();
    rows.push({ part: "Phần III", label: `Câu ${q}`, student: student || "Không điền", correct, ok: student === correct });
  });

  return rows;
};

const setupClassRanking = ({ code, container, isManager }) => {
  const modal = document.createElement("div");
  modal.className = "modal-backdrop-custom";
  modal.innerHTML = '<div class="modal-box" id="ranking-modal-box"></div>';
  document.body.appendChild(modal);
  modal.addEventListener("click", (event) => {
    if (event.target === modal) modal.classList.remove("open");
  });

  let submissions = [];

  // Bảng chi tiết: mặc định chỉ hiện câu sai; "showAll" để xem cả câu đúng.
  const openDetail = async (item, showAll = false) => {
    const box = document.getElementById("ranking-modal-box");
    modal.classList.add("open");
    box.innerHTML = '<p class="text-center text-muted py-3">Đang tải bài làm...</p>';

    try {
      const exam = await DB.getExam(item.examId);
      if (!exam) {
        box.innerHTML = '<p class="text-danger">Không tìm thấy đề thi của bài làm này.</p>';
        return;
      }
      const rows = gradeAttempt(exam.answerKey, item.answers);
      const wrong = rows.filter((row) => !row.ok);
      const visible = showAll ? rows : wrong;

      const tableRows = visible.length
        ? visible
            .map(
              (row) => `
                <tr class="${row.ok ? "" : "table-danger"}">
                  <td>${row.part}</td>
                  <td class="fw-semibold">${escapeHtml(row.label)}</td>
                  <td>${escapeHtml(row.student)}</td>
                  <td>${escapeHtml(row.correct)}</td>
                  <td class="text-center">${row.ok ? '<span class="badge bg-success">Đúng</span>' : '<span class="badge bg-danger">Sai</span>'}</td>
                </tr>`
            )
            .join("")
        : '<tr><td colspan="5" class="text-center text-success py-3">Không có câu sai.</td></tr>';

      box.innerHTML = `
        <div class="d-flex justify-content-between align-items-start mb-3">
          <div>
            <h2 class="h5 fw-bold mb-1">${escapeHtml(item.name)}</h2>
            <div class="small text-muted">SBD ${escapeHtml(item.sbd)} · ${escapeHtml(item.examTitle)}</div>
          </div>
          <button class="btn btn-sm btn-outline-secondary" id="ranking-close">Đóng</button>
        </div>
        <div class="d-flex gap-2 flex-wrap mb-3">
          <span class="badge bg-danger fs-6">Điểm: ${Number(item.score).toFixed(2)} / 10</span>
          <span class="badge bg-secondary fs-6">Câu sai: ${wrong.length} / ${rows.length}</span>
          <button class="btn btn-sm btn-outline-primary rounded-pill" id="ranking-toggle">${showAll ? "Chỉ xem câu sai" : "Xem cả câu đúng"}</button>
        </div>
        <div class="table-responsive">
          <table class="table table-sm align-middle mb-0">
            <thead><tr><th>Phần</th><th>Câu</th><th>Học sinh chọn</th><th>Đáp án đúng</th><th class="text-center">Kết quả</th></tr></thead>
            <tbody>${tableRows}</tbody>
          </table>
        </div>`;

      document.getElementById("ranking-close").addEventListener("click", () => modal.classList.remove("open"));
      document.getElementById("ranking-toggle").addEventListener("click", () => openDetail(item, !showAll));
    } catch (error) {
      console.error(error);
      box.innerHTML = '<p class="text-danger">Không tải được bài làm.</p>';
    }
  };

  const render = (items) => {
    submissions = items;
    if (!items.length) {
      container.innerHTML = '<p class="text-center text-muted py-3">Chưa có học sinh nào hoàn thành bài kiểm tra.</p>';
      return;
    }
    container.innerHTML = `
      <div class="section-card">
        <div class="table-responsive">
          <table class="table align-middle mb-0">
            <thead>
              <tr>
                <th class="text-center" style="width: 70px">Hạng</th>
                <th>Họ và tên</th>
                <th>SBD</th>
                <th>Bài kiểm tra</th>
                <th class="text-center" style="width: 110px">Điểm</th>
                ${isManager ? '<th class="text-center" style="width: 110px">Chi tiết</th>' : ""}
              </tr>
            </thead>
            <tbody>
              ${items
                .map(
                  (item, index) => `
                    <tr class="${index === 0 ? "top-1" : ""}">
                      <td class="text-center fw-bold">${index + 1}</td>
                      <td class="fw-semibold">${escapeHtml(item.name)}</td>
                      <td class="font-monospace">${escapeHtml(item.sbd)}</td>
                      <td>${escapeHtml(item.examTitle)}</td>
                      <td class="text-center"><span class="badge bg-danger">${Number(item.score).toFixed(2)}</span></td>
                      ${isManager ? `<td class="text-center"><button class="btn btn-sm btn-outline-primary rounded-pill ranking-detail" data-index="${index}">Xem câu</button></td>` : ""}
                    </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  };

  if (isManager) {
    container.addEventListener("click", (event) => {
      const button = event.target.closest(".ranking-detail");
      if (button) openDetail(submissions[Number(button.dataset.index)]);
    });
  }

  container.innerHTML = '<p class="text-center text-muted py-3">Đang tải bảng xếp hạng...</p>';
  DB.listSubmittedByClass(code)
    .then(render)
    .catch((error) => {
      console.error(error);
      container.innerHTML = '<p class="text-center text-danger py-3">Không tải được bảng xếp hạng.</p>';
    });
};
