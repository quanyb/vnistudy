// Khu vực admin: tạo / sửa / xóa đề, thêm học sinh (mã lớp, username, SBD, mật khẩu), xem và hủy bài nộp.
(() => {
  if (!requireAdmin()) return;

  const $ = (id) => document.getElementById(id);
  const esc = (text) =>
    String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const PART1_COUNT = 12;
  const PART2_COUNT = 4;
  const PART3_COUNT = 6;
  const PART2_ITEMS = ["a", "b", "c", "d"];

  let examsById = {};
  let submissions = [];
  let editingExamId = null;

  // ---------- Lưới đáp án ----------
  const buildKeyGrid = (prefix) => {
    $(`${prefix}-p1`).innerHTML = Array.from({ length: PART1_COUNT }, (_, i) => {
      const q = i + 1;
      const options = ["A", "B", "C", "D"].map((c) => `<option value="${c}">${c}</option>`).join("");
      return `<label class="d-flex align-items-center justify-content-between gap-1 mb-0">Câu ${q}:
        <select id="${prefix}-p1-${q}" class="form-select form-select-sm" style="width: 70px">${options}</select></label>`;
    }).join("");

    $(`${prefix}-p2`).innerHTML = Array.from({ length: PART2_COUNT }, (_, i) => {
      const q = i + 1;
      const items = PART2_ITEMS.map(
        (item) =>
          `${item}) <select id="${prefix}-p2-${q}-${item}" class="form-select form-select-sm d-inline-block" style="width: 70px">` +
          `<option value="D">Đ</option><option value="S">S</option></select>`
      ).join(" ");
      return `<div class="border rounded p-1 bg-white"><b>Câu ${q}</b><br>${items}</div>`;
    }).join("");

    $(`${prefix}-p3`).innerHTML = Array.from({ length: PART3_COUNT }, (_, i) => {
      const q = i + 1;
      return `<label class="d-flex align-items-center justify-content-between gap-1 mb-0">Câu ${q}:
        <input type="text" id="${prefix}-p3-${q}" class="form-control form-control-sm" style="width: 90px" /></label>`;
    }).join("");
  };

  const readKeyGrid = (prefix) => {
    const answerKey = { part1: {}, part2: {}, part3: {} };
    for (let q = 1; q <= PART1_COUNT; q++) {
      answerKey.part1[q] = $(`${prefix}-p1-${q}`).value;
    }
    for (let q = 1; q <= PART2_COUNT; q++) {
      answerKey.part2[q] = {};
      PART2_ITEMS.forEach((item) => {
        answerKey.part2[q][item] = $(`${prefix}-p2-${q}-${item}`).value;
      });
    }
    for (let q = 1; q <= PART3_COUNT; q++) {
      answerKey.part3[q] = $(`${prefix}-p3-${q}`).value.trim();
    }
    return answerKey;
  };

  const fillKeyGrid = (prefix, answerKey = {}) => {
    for (let q = 1; q <= PART1_COUNT; q++) {
      $(`${prefix}-p1-${q}`).value = answerKey.part1?.[q] ?? "A";
    }
    for (let q = 1; q <= PART2_COUNT; q++) {
      PART2_ITEMS.forEach((item) => {
        $(`${prefix}-p2-${q}-${item}`).value = answerKey.part2?.[q]?.[item] ?? "D";
      });
    }
    for (let q = 1; q <= PART3_COUNT; q++) {
      $(`${prefix}-p3-${q}`).value = answerKey.part3?.[q] ?? "";
    }
  };

  // ---------- Tiện ích ----------
  // Thời gian làm bài: số nguyên từ 1 đến 300 phút, mặc định 90.
  const clampDuration = (value) => {
    const minutes = Math.round(Number(value)) || EXAM_DURATION_MINUTES;
    return Math.min(300, Math.max(1, minutes));
  };

  const parseSbdList = (text) =>
    text
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

  // Chấp nhận cả định dạng cũ (exams.json: pdf_url, exam_password, ...) và định dạng mới.
  const normalizeExam = (raw) => ({
    title: raw.title ?? "",
    pdfUrl: raw.pdfUrl ?? raw.pdf_url ?? null,
    examPassword: raw.examPassword ?? raw.exam_password ?? "",
    allowedSbds: raw.allowedSbds ?? raw.allowed_sbds ?? [],
    durationMinutes: raw.durationMinutes ?? EXAM_DURATION_MINUTES,
    answerKey: raw.answerKey ?? raw.answer_key ?? { part1: {}, part2: {}, part3: {} },
  });

  const openModal = (id) => $(id).classList.add("open");
  const closeModal = (id) => $(id).classList.remove("open");

  // ---------- Làm mới danh sách ----------
  const refreshExams = async () => {
    const exams = await DB.listExams();
    examsById = Object.fromEntries(exams.map((exam) => [exam.id, exam]));
    $("exam-table-body").innerHTML = exams.length
      ? exams
          .map(
            (exam) => `
            <tr>
              <td>${esc(exam.id)}</td>
              <td><b>${esc(exam.title)}</b> <small class="text-muted">(${exam.durationMinutes ?? EXAM_DURATION_MINUTES} phút)</small></td>
              <td class="d-flex gap-1">
                <button class="btn btn-warning btn-sm" data-action="edit-exam" data-id="${esc(exam.id)}">Sửa đáp án</button>
                <button class="btn btn-danger btn-sm" data-action="delete-exam" data-id="${esc(exam.id)}">Xóa</button>
              </td>
            </tr>`
          )
          .join("")
      : '<tr><td colspan="3" class="text-muted">Chưa có đề thi.</td></tr>';
  };

  const refreshStudents = async () => {
    const students = await DB.listStudents();
    $("student-table-body").innerHTML = students.length
      ? students
          .map(
            (student) => `
            <tr>
              <td>${esc(student.classCode)}</td>
              <td>${esc(student.name)}</td>
              <td><code>${esc(student.username)}</code></td>
              <td><code>${esc(student.sbd)}</code></td>
              <td><code>${esc(student.password)}</code></td>
              <td><button class="btn btn-danger btn-sm" data-action="delete-student" data-id="${esc(student.username)}">Xóa</button></td>
            </tr>`
          )
          .join("")
      : '<tr><td colspan="6" class="text-muted">Chưa có học sinh.</td></tr>';
  };

  const refreshSubmissions = async () => {
    submissions = await DB.listSubmitted();
    $("submission-table-body").innerHTML = submissions.length
      ? submissions
          .map(
            (item) => `
            <tr>
              <td><code>${esc(item.sbd)}</code></td>
              <td><b>${esc(item.name)}</b></td>
              <td>${esc(item.classCode || "—")}</td>
              <td>${esc(item.examTitle)}</td>
              <td><span class="text-danger fw-bold">${Number(item.score).toFixed(2)}đ</span></td>
              <td class="d-flex gap-1">
                <button class="btn btn-info btn-sm" data-action="view-submission" data-id="${esc(item.id)}">Xem</button>
                <button class="btn btn-danger btn-sm" data-action="delete-submission" data-id="${esc(item.id)}">Hủy</button>
              </td>
            </tr>`
          )
          .join("")
      : '<tr><td colspan="6" class="text-muted">Chưa có bài nộp.</td></tr>';
  };

  // ---------- Sửa đáp án ----------
  const openEditAnswers = (examId) => {
    const exam = examsById[examId];
    if (!exam) return;
    editingExamId = examId;
    $("edit-title").textContent = `Sửa đáp án đề: ${exam.title}`;
    fillKeyGrid("edit", exam.answerKey);
    $("edit-duration").value = exam.durationMinutes ?? EXAM_DURATION_MINUTES;
    openModal("edit-modal");
  };

  // ---------- Xem bài làm ----------
  const cell = (label, studentValue, correctValue, isCorrect) =>
    `<div>${label}: <span class="${isCorrect ? "text-success" : "text-danger"} fw-bold">${esc(studentValue || "Trống")}</span> (Gốc: ${esc(correctValue)})</div>`;

  const openSubmission = (attemptId) => {
    const item = submissions.find((s) => s.id === attemptId);
    if (!item) return;
    const correct = examsById[item.examId]?.answerKey ?? { part1: {}, part2: {}, part3: {} };
    const answers = item.answers ?? { part1: {}, part2: {}, part3: {} };

    let html = `<p><b>Đề:</b> ${esc(item.examTitle)} | <b>Điểm:</b> <span class="text-danger fw-bold fs-5">${Number(item.score).toFixed(2)}đ</span></p><hr>`;

    html += `<b>Phần I</b><div class="d-grid gap-1" style="grid-template-columns: repeat(3, 1fr)">`;
    for (let q = 1; q <= PART1_COUNT; q++) {
      const studentValue = answers.part1?.[q] ?? "";
      const correctValue = correct.part1?.[q];
      html += cell(`Câu ${q}`, studentValue, correctValue, studentValue === correctValue);
    }
    html += `</div><br><b>Phần II</b>`;
    for (let q = 1; q <= PART2_COUNT; q++) {
      html += `<div class="mb-1">Câu ${q}: `;
      PART2_ITEMS.forEach((sub) => {
        const studentValue = answers.part2?.[q]?.[sub] ?? "";
        const correctValue = correct.part2?.[q]?.[sub];
        html += `[Ý ${sub}: <span class="${studentValue === correctValue ? "text-success" : "text-danger"} fw-bold">${esc(studentValue || "Trống")}</span> (Gốc: ${esc(correctValue)})] `;
      });
      html += `</div>`;
    }
    html += `<br><b>Phần III</b><div class="d-grid gap-1" style="grid-template-columns: repeat(2, 1fr)">`;
    for (let q = 1; q <= PART3_COUNT; q++) {
      const studentValue = String(answers.part3?.[q] ?? "").trim();
      const correctValue = String(correct.part3?.[q] ?? "").trim();
      html += cell(`Câu ${q}`, studentValue, correctValue, studentValue === correctValue);
    }
    html += `</div>`;

    $("view-title").textContent = `Thí sinh: ${item.name} (SBD: ${item.sbd})`;
    $("view-body").innerHTML = html;
    openModal("view-modal");
  };

  // ---------- Sự kiện ----------
  const handleAction = async (action, id) => {
    if (action === "edit-exam") return openEditAnswers(id);

    if (action === "delete-exam") {
      if (!confirm(`Xóa đề ${id}? Thao tác này không hoàn tác.`)) return;
      await DB.deleteExam(id);
      return refreshExams();
    }

    if (action === "delete-student") {
      if (!confirm(`Xóa học sinh có username "${id}"?`)) return;
      await DB.deleteStudent(id);
      return refreshStudents();
    }

    if (action === "view-submission") return openSubmission(id);

    if (action === "delete-submission") {
      if (!confirm("Hủy bài nộp này? Thí sinh sẽ được làm lại đề này.")) return;
      await DB.deleteAttempt(id);
      return refreshSubmissions();
    }
  };

  document.addEventListener("click", (event) => {
    const closeTarget = event.target.closest("[data-close-modal]");
    if (closeTarget) return closeModal(closeTarget.dataset.closeModal);
    if (event.target.classList.contains("modal-backdrop-custom")) return closeModal(event.target.id);

    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) return;
    handleAction(actionButton.dataset.action, actionButton.dataset.id).catch((error) => {
      console.error(error);
      alert(`Lỗi: ${error.message}`);
    });
  });

  $("admin-logout").addEventListener("click", (event) => {
    event.preventDefault();
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    location.href = "index.html";
  });

  // ---------- Kéo thả file PDF ----------
  let pendingPdf = null;
  const DEFAULT_PDF_TEXT = "📄 Kéo file PDF vào đây, hoặc bấm để chọn";
  const dropZone = $("pdf-drop");
  const pdfInput = $("pdf-file");
  const pdfLabel = $("pdf-drop-text");

  const showPdfChoice = (file) => {
    if (!file) return;
    if (file.type !== "application/pdf") return alert("Chỉ nhận file PDF.");
    pendingPdf = file;
    pdfLabel.textContent = `📄 ${file.name}`;
    dropZone.classList.add("has-file");
  };

  const resetPdfPicker = () => {
    pendingPdf = null;
    pdfInput.value = "";
    pdfLabel.textContent = DEFAULT_PDF_TEXT;
    dropZone.classList.remove("has-file");
  };

  dropZone.addEventListener("click", () => pdfInput.click());
  pdfInput.addEventListener("change", () => showPdfChoice(pdfInput.files[0]));
  dropZone.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropZone.classList.add("dragging");
  });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragging"));
  dropZone.addEventListener("drop", (event) => {
    event.preventDefault();
    dropZone.classList.remove("dragging");
    showPdfChoice(event.dataTransfer.files[0]);
  });

  $("exam-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      let pdfUrl = null;
      if (pendingPdf) {
        pdfLabel.textContent = "Đang tải file PDF lên...";
        pdfUrl = await DB.uploadPdf(pendingPdf);
      }
      const exam = {
        title: $("exam-title").value.trim(),
        pdfUrl,
        examPassword: $("exam-password").value.trim(),
        allowedSbds: parseSbdList($("exam-sbds").value),
        durationMinutes: clampDuration($("exam-duration").value),
        answerKey: readKeyGrid("new"),
      };
      const examId = await DB.nextExamId();
      await DB.saveExam(examId, exam);
      event.target.reset();
      resetPdfPicker();
      await refreshExams();
      alert(`Đã phát hành đề số ${examId}.`);
    } catch (error) {
      console.error(error);
      pdfLabel.textContent = pendingPdf ? `📄 ${pendingPdf.name}` : DEFAULT_PDF_TEXT;
      alert(`Không tạo được đề: ${error.message}`);
    }
  });

  $("edit-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await DB.updateExamSettings(editingExamId, { durationMinutes: clampDuration($("edit-duration").value) });
      await DB.updateExamKey(editingExamId, readKeyGrid("edit"));
      closeModal("edit-modal");
      await Promise.all([refreshExams(), refreshSubmissions()]);
      alert("Đã cập nhật đáp án và chấm lại toàn bộ bài nộp.");
    } catch (error) {
      console.error(error);
      alert(`Không cập nhật được đáp án: ${error.message}`);
    }
  });

  $("import-btn").addEventListener("click", async () => {
    const file = $("import-file").files[0];
    if (!file) return alert("Chọn file exams.json trước.");
    if (!confirm("Nhập đề sẽ ghi đè các đề có cùng mã. Tiếp tục?")) return;
    try {
      const raw = JSON.parse(await file.text());
      const normalized = Object.fromEntries(Object.entries(raw).map(([id, exam]) => [id, normalizeExam(exam)]));
      const count = await DB.importExams(normalized);
      await refreshExams();
      alert(`Đã nhập ${count} đề.`);
    } catch (error) {
      console.error(error);
      alert(`Không nhập được file: ${error.message}`);
    }
  });

  $("generate-password").addEventListener("click", () => {
    $("student-password").value = Math.random().toString(36).slice(2, 8).toUpperCase();
  });

  $("student-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const errorBox = $("student-error");
    const showError = (message) => {
      errorBox.textContent = message;
      errorBox.hidden = false;
    };
    errorBox.hidden = true;

    const student = {
      name: $("student-name").value.trim(),
      classCode: $("student-class").value.trim(),
      sbd: $("student-sbd").value.trim(),
      username: $("student-username").value.trim(),
      password: $("student-password").value.trim(),
    };

    if (!/^\d{8}$/.test(student.sbd)) return showError("Số báo danh phải đúng 8 chữ số.");
    if (!/^[A-Za-z0-9._-]{3,}$/.test(student.username)) {
      return showError("Username phải từ 3 ký tự, chỉ gồm chữ, số, dấu chấm, gạch dưới hoặc gạch ngang.");
    }

    try {
      const sameSbd = await DB.findStudentBySbd(student.sbd);
      if (sameSbd) return showError(`SBD này đã thuộc về ${sameSbd.name} (${sameSbd.username}).`);

      await DB.addStudent({ ...student, createdAt: Date.now() });
      event.target.reset();
      await refreshStudents();
      alert(`Đã thêm học sinh ${student.name}.`);
    } catch (error) {
      console.error(error);
      showError(error.message);
    }
  });

  // ---------- Khởi động ----------
  buildKeyGrid("new");
  buildKeyGrid("edit");
  fillKeyGrid("new");

  Promise.all([refreshExams(), refreshStudents(), refreshSubmissions()]).catch((error) => {
    console.error(error);
    alert(`Không tải được dữ liệu: ${error.message}`);
  });
})();
