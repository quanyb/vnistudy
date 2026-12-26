// Danh sách đề của học sinh: kiểm tra mật khẩu đề và SBD, rồi mở phòng thi.
(() => {
  const student = requireStudent();
  if (!student) return;

  document.getElementById("welcome").textContent =
    `Xin chào ${student.name} · Mã lớp: ${student.classCode || "—"} · SBD: ${student.sbd}`;
  document.getElementById("logout-link").addEventListener("click", (event) => {
    event.preventDefault();
    logoutStudent();
  });

  const listBox = document.getElementById("exam-list");

  // Trả về thông báo lỗi, hoặc chuỗi rỗng nếu học sinh được vào đề.
  const checkAccess = (exam, password, attempt) => {
    if (exam.allowedSbds?.length && !exam.allowedSbds.includes(student.sbd)) {
      return `SBD ${student.sbd} không nằm trong danh sách dự thi của đề này.`;
    }
    if (exam.examPassword && password !== exam.examPassword) {
      return "Sai mật khẩu kỳ thi.";
    }
    if (attempt?.submitted) {
      return "Bạn đã nộp bài đề này rồi!";
    }
    return "";
  };

  const renderExam = (exam) => {
    const card = document.createElement("div");
    card.className = "exam-card";
    card.innerHTML = `
      <div>
        <div class="fw-bold">${escapeHtml(exam.title)}</div>
        <div class="small text-muted">Thời gian làm bài: ${exam.durationMinutes ?? EXAM_DURATION_MINUTES} phút</div>
      </div>
      <div class="d-flex gap-2 align-items-center">
        ${exam.examPassword ? '<input type="password" class="form-control form-control-sm pwd-input" placeholder="Mật khẩu đề" style="width: 150px" />' : ""}
        <button class="btn btn-vni btn-sm fw-bold start-btn">Bắt đầu làm bài</button>
      </div>`;

    card.querySelector(".start-btn").addEventListener("click", async (event) => {
      const button = event.currentTarget;
      const password = card.querySelector(".pwd-input")?.value.trim() ?? "";
      button.disabled = true;
      try {
        const attempt = await DB.getAttempt(attemptKey(student.sbd, exam.id));
        const error = checkAccess(exam, password, attempt);
        if (error) {
          alert(error);
          return;
        }
        sessionStorage.setItem(`vni_exam_ok_${exam.id}`, "1");
        location.href = `exam.html?id=${encodeURIComponent(exam.id)}`;
      } catch (err) {
        console.error(err);
        alert("Không kiểm tra được đề. Thử lại sau.");
      } finally {
        button.disabled = false;
      }
    });

    return card;
  };

  const escapeHtml = (text) =>
    String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  DB.listExams()
    .then((exams) => {
      listBox.innerHTML = "";
      if (!exams.length) {
        listBox.innerHTML = '<div class="alert alert-info">Hiện chưa có đề thi nào được phát hành.</div>';
        return;
      }
      exams.forEach((exam) => listBox.appendChild(renderExam(exam)));
    })
    .catch((error) => {
      console.error(error);
      listBox.innerHTML = '<div class="alert alert-danger">Không tải được danh sách đề. Kiểm tra cấu hình Firebase.</div>';
    });
})();
