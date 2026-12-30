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

// Xuất bảng xếp hạng ra CSV. Có BOM để Excel đọc đúng tiếng Việt.
const rankingToCsv = (items) => {
  const cell = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const header = ["Hạng", "Họ và tên", "SBD", "Bài kiểm tra", "Điểm", "Nộp muộn"];
  const lines = items.map((item, index) =>
    [index + 1, item.name, item.sbd, item.examTitle, Number(item.score).toFixed(2), item.late ? "Có" : ""]
      .map(cell)
      .join(",")
  );
  return "\uFEFF" + [header.map(cell).join(","), ...lines].join("\r\n");
};

const downloadCsv = (text, fileName) => {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// Tỉ lệ đúng từng câu, gộp theo đề. Câu khó (tỉ lệ đúng thấp) xếp lên đầu.
const analyzeItems = async (submissions) => {
  const byExam = new Map();
  submissions.forEach((item) => {
    if (!byExam.has(item.examId)) byExam.set(item.examId, []);
    byExam.get(item.examId).push(item);
  });

  const groups = [];
  for (const [examId, attempts] of byExam) {
    const exam = await DB.getExam(examId);
    if (!exam) continue;

    const stats = new Map();
    attempts.forEach((attempt) => {
      gradeAttempt(exam.answerKey, attempt.answers).forEach((row) => {
        const key = `${row.part}|${row.label}`;
        if (!stats.has(key)) {
          stats.set(key, { part: row.part, label: row.label, total: 0, correct: 0 });
        }
        const entry = stats.get(key);
        entry.total += 1;
        if (row.ok) entry.correct += 1;
      });
    });

    const rows = [...stats.values()]
      .map((entry) => ({ ...entry, rate: entry.total ? entry.correct / entry.total : 0 }))
      .sort((a, b) => a.rate - b.rate);
    groups.push({ examId, examTitle: exam.title || attempts[0].examTitle, rows });
  }

  return groups.sort((a, b) => Number(a.examId) - Number(b.examId));
};

// ---- Dòng thời gian làm bài ----
const timeLabel = (ms) =>
  new Date(ms).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

const elapsedLabel = (ms) => {
  const total = Math.max(0, Math.round(ms / 1000));
  const pad = (n) => String(n).padStart(2, "0");
  return `+${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
};

// Đổi tên ô đáp án (p1-q3, p2-q2-d, p3-q1) thành nhãn dễ đọc.
const questionLabel = (name = "") => {
  const p1 = /^p1-q(\d+)$/.exec(name);
  if (p1) return `Phần I · Câu ${p1[1]}`;
  const p2 = /^p2-q(\d+)-([a-z])$/i.exec(name);
  if (p2) return `Phần II · Câu ${p2[1]} ý ${p2[2]})`;
  const p3 = /^p3-q(\d+)$/.exec(name);
  if (p3) return `Phần III · Câu ${p3[1]}`;
  return name;
};

const describeEvent = (event) => {
  if (event.type === "start") return "Bắt đầu làm bài";
  if (event.type === "submit") return "Nộp bài";
  if (event.type === "auto-submit") return "Hết giờ, hệ thống tự nộp";
  if (event.type === "answer") {
    const value = PART2_LABEL[event.value] ?? event.value;
    return `Chọn ${questionLabel(event.question)}: ${value || "(xóa)"}`;
  }
  return event.type;
};

const renderTimeline = (events) => {
  const box = document.getElementById("ranking-timeline");
  if (!box) return;
  if (!events.length) {
    box.innerHTML = '<p class="text-muted mb-0">Chưa có thao tác nào được ghi lại. Bài làm trước khi có tính năng này sẽ không có dòng thời gian.</p>';
    return;
  }
  const start = events.find((event) => event.type === "start")?.at ?? events[0].at;
  box.innerHTML = `<ol class="list-unstyled mb-0">${events
    .map(
      (event) => `<li class="d-flex gap-3 py-1 border-bottom">
        <span class="font-monospace text-muted" style="min-width: 80px">${timeLabel(event.at)}</span>
        <span class="font-monospace text-muted" style="min-width: 70px">${elapsedLabel(event.at - start)}</span>
        <span>${escapeHtml(describeEvent(event))}</span>
      </li>`
    )
    .join("")}</ol>`;
};

const setupClassRanking = ({ code, container, isManager }) => {
  const modal = document.createElement("div");
  modal.className = "modal-backdrop-custom";
  modal.innerHTML = '<div class="modal-box" id="ranking-modal-box"></div>';
  document.body.appendChild(modal);
  let stopTimeline = null;
  const closeDetail = () => {
    if (stopTimeline) stopTimeline();
    stopTimeline = null;
    modal.classList.remove("open");
  };

  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeDetail();
  });

  let submissions = [];   // danh sách đang hiển thị (đã lọc theo đề), dùng cho số thứ tự, CSV, xem câu
  let allItems = [];      // toàn bộ bài nộp của lớp, dùng cho phân tích từng câu
  let selectedExamId = ""; // mã đề đang xem, "all" là tất cả

  // Bảng chi tiết: mặc định chỉ hiện câu sai; "showAll" để xem cả câu đúng.
  const openDetail = async (item, showAll = false) => {
    const box = document.getElementById("ranking-modal-box");
    if (stopTimeline) stopTimeline();
    stopTimeline = null;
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

      document.getElementById("ranking-close").addEventListener("click", closeDetail);

      // Dòng thời gian cập nhật theo thời gian thực khi học sinh đang làm bài.
      box.insertAdjacentHTML(
        "beforeend",
        '<div class="mt-4"><h3 class="h6 fw-bold mb-2">Dòng thời gian làm bài <span class="small text-muted fw-normal">(cập nhật trực tiếp)</span></h3><div id="ranking-timeline" class="small"></div></div>'
      );
      stopTimeline = DB.watchAttemptEvents(item.id, renderTimeline);
      document.getElementById("ranking-toggle").addEventListener("click", () => openDetail(item, !showAll));
    } catch (error) {
      console.error(error);
      box.innerHTML = `<p class="text-danger">Không tải được bài làm: ${escapeHtml(error.message || error)}</p>`;
    }
  };

  const render = (items) => {
    allItems = items;
    const exams = [...new Map(items.map((item) => [String(item.examId), item.examTitle])).entries()];
    const known = selectedExamId === "all" || exams.some(([id]) => id === selectedExamId);
    if (!known) selectedExamId = exams.length ? exams[0][0] : "all";
    submissions = selectedExamId === "all" ? items : items.filter((item) => String(item.examId) === selectedExamId);

    const filterHtml = exams.length > 1
      ? `<div class="d-flex gap-2 flex-wrap mb-3" id="ranking-filter">
           ${exams
             .map(([id, title]) => `<button type="button" class="btn btn-sm rounded-pill ${id === selectedExamId ? "btn-vni" : "btn-outline-secondary"}" data-exam="${escapeHtml(id)}">${escapeHtml(title)}</button>`)
             .join("")}
           <button type="button" class="btn btn-sm rounded-pill ${selectedExamId === "all" ? "btn-vni" : "btn-outline-secondary"}" data-exam="all">Tất cả</button>
         </div>`
      : "";

    if (!items.length) {
      container.innerHTML = '<p class="text-center text-muted py-3">Chưa có học sinh nào hoàn thành bài kiểm tra.</p>';
      return;
    }
    const toolbar = isManager
      ? `<div class="d-flex gap-2 flex-wrap mb-3">
           <button class="btn btn-sm btn-outline-success rounded-pill" id="ranking-csv">Tải CSV</button>
           <button class="btn btn-sm btn-outline-primary rounded-pill" id="ranking-items">Phân tích từng câu</button>
         </div>
         <div id="ranking-items-box"></div>`
      : "";
    container.innerHTML = `
      ${toolbar}
      ${filterHtml}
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
                ${isManager ? '<th class="text-center" style="width: 220px">Thao tác</th>' : ""}
              </tr>
            </thead>
            <tbody>
              ${submissions
                .map(
                  (item, index) => `
                    <tr class="${index === 0 ? "top-1" : ""}">
                      <td class="text-center fw-bold">${index + 1}</td>
                      <td class="fw-semibold">${escapeHtml(item.name)}</td>
                      <td class="font-monospace">${escapeHtml(item.sbd)}</td>
                      <td>${escapeHtml(item.examTitle)}</td>
                      <td class="text-center"><span class="badge bg-danger">${Number(item.score).toFixed(2)}</span>${item.late ? ' <span class="badge bg-warning text-dark">Nộp muộn</span>' : ""}</td>
                      ${isManager ? `<td class="text-center text-nowrap"><button class="btn btn-sm btn-outline-primary rounded-pill ranking-detail" data-index="${index}">Xem câu</button> <button class="btn btn-sm btn-outline-danger rounded-pill ranking-retake" data-index="${index}">Cho làm lại</button></td>` : ""}
                    </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  };

  // Thống kê từng học sinh (chỉ giáo viên và admin): số bài đã làm, điểm, nộp muộn, thời gian làm.
  const renderStats = async (items) => {
    if (!isManager) return;
    container.insertAdjacentHTML("beforeend", '<div id="ranking-stats" class="mt-4"></div>');
    const box = container.querySelector("#ranking-stats");
    const [members, exams] = await Promise.all([DB.listClassMembers(code), DB.listClassExams(code)]);

    const assignedExams = (sbd) => exams.filter((exam) => !exam.allowedSbds?.length || exam.allowedSbds.includes(sbd));
    const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

    const rows = members.map((member) => {
      const assigned = assignedExams(member.sbd);
      const mine = items.filter((item) => item.sbd === member.sbd);
      const scores = mine.map((item) => Number(item.score) || 0);
      const durations = mine
        .filter((item) => item.submittedAt && item.startedAt)
        .map((item) => (item.submittedAt - item.startedAt) / 60000);
      const submitTimes = mine.map((item) => item.submittedAt || 0);
      return {
        name: member.name,
        sbd: member.sbd,
        done: mine.length,
        assigned: assigned.length,
        avg: scores.length ? average(scores) : null,
        best: scores.length ? Math.max(...scores) : null,
        late: mine.filter((item) => item.late).length,
        minutes: durations.length ? average(durations) : null,
        last: submitTimes.length ? Math.max(...submitTimes) : null,
      };
    });

    const dateTime = (ms) => (ms ? new Date(ms).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }) : "—");
    const fixed = (value) => (value === null ? "—" : value.toFixed(2));

    box.innerHTML = `
      <h2 class="h6 fw-bold mb-2">Thống kê từng học sinh</h2>
      <div class="section-card">
        <div class="table-responsive">
          <table class="table align-middle mb-0">
            <thead>
              <tr>
                <th>Họ và tên</th>
                <th>SBD</th>
                <th class="text-center">Đã làm</th>
                <th class="text-center">Điểm TB</th>
                <th class="text-center">Cao nhất</th>
                <th class="text-center">Nộp muộn</th>
                <th class="text-center">Thời gian TB</th>
                <th>Nộp gần nhất</th>
              </tr>
            </thead>
            <tbody>
              ${rows
                .map(
                  (row) => `<tr>
                    <td class="fw-semibold">${escapeHtml(row.name)}</td>
                    <td class="font-monospace">${escapeHtml(row.sbd)}</td>
                    <td class="text-center">${row.done} / ${row.assigned} ${row.done < row.assigned ? '<span class="badge bg-secondary">chưa xong</span>' : '<span class="badge bg-success">đủ</span>'}</td>
                    <td class="text-center">${fixed(row.avg)}</td>
                    <td class="text-center">${fixed(row.best)}</td>
                    <td class="text-center">${row.late ? `<span class="badge bg-warning text-dark">${row.late}</span>` : "0"}</td>
                    <td class="text-center">${row.minutes === null ? "—" : `${Math.round(row.minutes)} phút`}</td>
                    <td class="small">${dateTime(row.last)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  };

  const loadRanking = () =>
    DB.listSubmittedByClass(code)
      .then(async (items) => {
        render(items);
        await renderStats(items);
      })
      .catch((error) => {
        console.error(error);
        container.innerHTML = '<p class="text-center text-danger py-3">Không tải được bảng xếp hạng.</p>';
      });

  if (isManager) {
    container.addEventListener("click", async (event) => {
      const filterButton = event.target.closest("[data-exam]");
      if (filterButton) {
        selectedExamId = filterButton.dataset.exam;
        render(allItems);
        return;
      }

      if (event.target.closest("#ranking-csv")) {
        downloadCsv(rankingToCsv(submissions), `bang-xep-hang-${code}.csv`);
        return;
      }

      if (event.target.closest("#ranking-items")) {
        const box = document.getElementById("ranking-items-box");
        box.innerHTML = '<p class="text-muted small">Đang phân tích...</p>';
        try {
          const groups = await analyzeItems(allItems);
          if (!groups.length) {
            box.innerHTML = '<p class="text-muted small">Chưa đủ dữ liệu để phân tích.</p>';
            return;
          }

          // Chọn đề bằng nút ở trên, bảng chỉ hiện đề đang chọn.
          const groupTable = (group) => `
            <div class="table-responsive">
              <table class="table table-sm align-middle mb-0">
                <thead><tr><th>Phần</th><th>Câu</th><th class="text-center">Số bài</th><th class="text-center">Tỉ lệ đúng</th></tr></thead>
                <tbody>${group.rows
                  .map(
                    (row) => `<tr>
                      <td>${escapeHtml(row.part)}</td>
                      <td class="fw-semibold">${escapeHtml(row.label)}</td>
                      <td class="text-center">${row.total}</td>
                      <td class="text-center"><span class="badge ${row.rate < 0.4 ? "bg-danger" : row.rate < 0.7 ? "bg-warning text-dark" : "bg-success"}">${Math.round(row.rate * 100)}%</span></td>
                    </tr>`
                  )
                  .join("")}</tbody>
              </table>
            </div>`;

          box.innerHTML = `
            <div class="section-card mb-3">
              <div class="d-flex gap-2 flex-wrap mb-3" id="ranking-exam-tabs">
                ${groups
                  .map(
                    (group, index) => `<button type="button" class="btn btn-sm rounded-pill ${index === 0 ? "btn-vni" : "btn-outline-secondary"}" data-group="${index}">${escapeHtml(group.examTitle)} <span class="opacity-75">· ${escapeHtml(group.examId)}</span></button>`
                  )
                  .join("")}
              </div>
              <div class="small text-muted mb-2" id="ranking-exam-title"></div>
              <div id="ranking-exam-body"></div>
            </div>`;

          const showGroup = (index) => {
            const group = groups[index];
            box.querySelectorAll("[data-group]").forEach((button) => {
              const active = Number(button.dataset.group) === index;
              button.classList.toggle("btn-vni", active);
              button.classList.toggle("btn-outline-secondary", !active);
            });
            box.querySelector("#ranking-exam-title").textContent = `Sắp xếp từ câu khó nhất (tỉ lệ đúng thấp) đến dễ nhất · ${group.rows.length} câu`;
            box.querySelector("#ranking-exam-body").innerHTML = groupTable(group);
          };

          box.querySelectorAll("[data-group]").forEach((button) => {
            button.addEventListener("click", () => showGroup(Number(button.dataset.group)));
          });
          showGroup(0);
        } catch (error) {
          console.error(error);
          box.innerHTML = '<p class="text-danger small">Không phân tích được.</p>';
        }
        return;
      }

      const detailButton = event.target.closest(".ranking-detail");
      if (detailButton) return openDetail(submissions[Number(detailButton.dataset.index)]);

      // Giáo viên hủy bài nộp để học sinh làm lại đề (giống admin).
      const retakeButton = event.target.closest(".ranking-retake");
      if (!retakeButton) return;
      const item = submissions[Number(retakeButton.dataset.index)];
      if (!item) return;
      if (!confirm(`Hủy bài nộp của ${item.name} (SBD ${item.sbd}) để học sinh làm lại đề này?`)) return;
      retakeButton.disabled = true;
      try {
        await DB.deleteAttempt(item.id);
        await loadRanking();
      } catch (error) {
        console.error(error);
        alert(`Không hủy được bài nộp: ${error.message}`);
        retakeButton.disabled = false;
      }
    });
  }

  container.innerHTML = '<p class="text-center text-muted py-3">Đang tải bảng xếp hạng...</p>';
  loadRanking();
};
