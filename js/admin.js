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
                <button class="btn btn-warning btn-sm" data-action="edit-exam" data-id="${esc(exam.id)}">Sửa đề</button>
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
              <td>${esc(studentClassCodes(student).join(", "))}</td>
              <td>${esc(student.name)}</td>
              <td><code>${esc(student.username)}</code>${student.isTeacher ? ' <span class="badge bg-info text-dark">GV</span>' : ""}</td>
              <td><code>${esc(student.sbd)}</code></td>
              <td><code>${esc(student.password)}</code></td>
              <td class="text-nowrap">
                <button class="btn btn-outline-secondary btn-sm" data-action="edit-profile" data-id="${esc(student.username)}">Hồ sơ</button>
                <button class="btn btn-outline-primary btn-sm" data-action="toggle-teacher" data-id="${esc(student.username)}" data-flag="${student.isTeacher ? "0" : "1"}">${student.isTeacher ? "Gỡ GV" : "Làm GV"}</button>
                <button class="btn btn-danger btn-sm" data-action="delete-student" data-id="${esc(student.username)}">Xóa</button>
              </td>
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
    $("edit-title").textContent = `Sửa đề thi: ${exam.title}`;
    $("edit-exam-title").value = exam.title ?? "";
    $("edit-duration").value = exam.durationMinutes ?? EXAM_DURATION_MINUTES;
    $("edit-password").value = exam.examPassword ?? "";
    $("edit-close").value = closeAtToInput(examCloseAt(exam));
    $("edit-late").checked = examLateAllowed(exam);
    $("edit-pdf-link").value = exam.pdfUrl ?? "";
    $("edit-sbds").value = (exam.allowedSbds ?? []).join("\n");
    fillKeyGrid("edit", exam.answerKey);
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

    // Hộp thoại sửa hồ sơ: admin sửa tên và các trường riêng của học sinh hoặc giáo viên.
    const openProfileEditor = (person) => {
      const fields = profileFieldsFor(person);
      const modal = document.createElement("div");
      modal.style.cssText = "position:fixed;inset:0;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;z-index:1050;padding:16px";
      modal.innerHTML = `
        <div style="background:var(--vni-surface);border-radius:16px;padding:20px;max-width:620px;width:100%;max-height:90vh;overflow:auto">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h2 class="h5 fw-bold mb-0">Sửa hồ sơ ${person.isTeacher ? "giáo viên" : "học sinh"}</h2>
            <button type="button" class="btn-close" data-close aria-label="Đóng"></button>
          </div>
          <div class="row g-2 mb-2">
            <div class="col-sm-6">
              <label class="form-label small text-muted mb-1" for="ap-name">Họ và tên</label>
              <input type="text" class="form-control" id="ap-name" value="${esc(person.name)}" />
            </div>
            <div class="col-sm-6">
              <label class="form-label small text-muted mb-1">Tên tài khoản</label>
              <input type="text" class="form-control" value="${esc(person.username)}" disabled />
            </div>
          </div>
          <div class="row g-2">${profileInputsHtml(fields, person, "ap")}</div>
          <div class="d-flex justify-content-end gap-2 mt-3">
            <button type="button" class="btn btn-outline-secondary" data-close>Hủy</button>
            <button type="button" class="btn btn-vni fw-bold" id="ap-save">Lưu hồ sơ</button>
          </div>
        </div>`;

      const close = () => modal.remove();
      modal.addEventListener("click", (event) => {
        if (event.target === modal || event.target.closest("[data-close]")) close();
      });

      modal.querySelector("#ap-save").addEventListener("click", async () => {
        const name = modal.querySelector("#ap-name").value.trim();
        if (!name) return alert("Nhập họ và tên.");
        const values = readProfileInputs(modal, fields, "ap");
        if (!values) return;
        try {
          await DB.updateStudentProfile(person.username, { ...values, name });
          close();
          await refreshStudents();
        } catch (error) {
          console.error(error);
          alert(`Không lưu được hồ sơ: ${error.message}`);
        }
      });

      document.body.appendChild(modal);
    };

    if (action === "edit-profile") {
      const person = await DB.getStudent(id);
      if (!person) return alert("Không tìm thấy hồ sơ.");
      return openProfileEditor(person);
    }

    // Cấp hoặc gỡ quyền giáo viên. Giáo viên đăng nhập lại để quyền có hiệu lực.
    if (action === "toggle-teacher") {
      const button = document.querySelector(`[data-action="toggle-teacher"][data-id="${CSS.escape(id)}"]`);
      const makeTeacher = button?.dataset.flag === "1";
      if (!confirm(makeTeacher ? `Cấp quyền giáo viên cho "${id}"?` : `Gỡ quyền giáo viên của "${id}"?`)) return;
      await DB.setTeacherFlag(id, makeTeacher);
      return refreshStudents();
    }

    if (action === "view-submission") return openSubmission(id);

    if (action === "delete-submission") {
      if (!confirm("Hủy bài nộp này? Thí sinh sẽ được làm lại đề này.")) return;
      await DB.deleteAttempt(id);
      return refreshSubmissions();
    }
  };

  // Sao lưu: tải toàn bộ dữ liệu thành file JSON. File chứa mật khẩu, hãy cất kỹ.
  document.getElementById("purge-orphans")?.addEventListener("click", async (event) => {
    if (!confirm("Xóa toàn bộ bài làm của những SBD không còn học sinh nào? Thao tác này không hoàn tác được.")) return;
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const count = await DB.purgeOrphanAttempts();
      await refreshSubmissions();
      alert(`Đã xóa ${count} bài làm của học sinh đã bị xóa.`);
    } catch (error) {
      console.error(error);
      alert(`Không dọn được: ${error.message}`);
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById("backup-export")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const data = await DB.exportAllData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const stamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `vnistudy-backup-${stamp}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error(error);
      alert(`Không xuất được dữ liệu: ${error.message}`);
    } finally {
      button.disabled = false;
    }
  });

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

  // ---------- Link PDF từ Google Drive ----------
  // Chuyển link chia sẻ của Drive thành link xem trực tiếp để nhúng vào trang làm bài.
  const toDrivePreviewUrl = (link) => {
    const text = link.trim();
    if (!text) return null;
    const match = text.match(/\/d\/([a-zA-Z0-9_-]+)/) || text.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (!match) {
      throw new Error("Link Google Drive không hợp lệ. Hãy dán link dạng https://drive.google.com/file/d/...");
    }
    return `https://drive.google.com/file/d/${match[1]}/preview`;
  };

  $("exam-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const pdfUrl = toDrivePreviewUrl($("exam-pdf-link").value);
      const exam = {
        title: $("exam-title").value.trim(),
        pdfUrl,
        examPassword: $("exam-password").value.trim(),
        allowedSbds: parseSbdList($("exam-sbds").value),
        durationMinutes: clampDuration($("exam-duration").value),
        closeAt: closeAtFromInput($("exam-close").value),
        lateAllowed: $("exam-late").checked,
        answerKey: readKeyGrid("new"),
      };
      const examId = await DB.nextExamId();
      await DB.saveExam(examId, exam);
      event.target.reset();
      await refreshExams();
      alert(`Đã phát hành đề số ${examId}.`);
    } catch (error) {
      console.error(error);
      alert(`Không tạo được đề: ${error.message}`);
    }
  });

  $("edit-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const title = $("edit-exam-title").value.trim();
      if (!title) throw new Error("Tên đề không được để trống.");
      const pdfUrl = toDrivePreviewUrl($("edit-pdf-link").value);
      await DB.updateExamSettings(editingExamId, {
        title,
        pdfUrl,
        examPassword: $("edit-password").value.trim(),
        allowedSbds: parseSbdList($("edit-sbds").value),
        durationMinutes: clampDuration($("edit-duration").value),
        closeAt: closeAtFromInput($("edit-close").value),
        lateAllowed: $("edit-late").checked,
      });
      await DB.updateExamKey(editingExamId, readKeyGrid("edit"));
      closeModal("edit-modal");
      await Promise.all([refreshExams(), refreshSubmissions()]);
      alert("Đã cập nhật đề thi và chấm lại toàn bộ bài nộp.");
    } catch (error) {
      console.error(error);
      alert(`Không cập nhật được đề: ${error.message}`);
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
