// Danh sách đề của học sinh: kiểm tra mật khẩu đề và SBD, rồi mở phòng thi.
(() => {
  const student = requireStudent();
  if (!student) return;

  document.getElementById("welcome").textContent =
    `Xin chào ${student.name} · Mã lớp: ${studentClassCodes(student).join(", ") || "—"} · SBD: ${student.sbd}`;
  const listBox = document.getElementById("exam-list");

  // Trả về thông báo lỗi, hoặc chuỗi rỗng nếu học sinh được vào đề.
  const checkAccess = (exam, password) => {
    if (exam.allowedSbds?.length && !exam.allowedSbds.includes(student.sbd)) {
      return `SBD ${student.sbd} không nằm trong danh sách dự thi của đề này.`;
    }
    if (exam.examPassword && password !== exam.examPassword) {
      return "Sai mật khẩu kỳ thi.";
    }
    return "";
  };

  const openExam = (exam) => {
    sessionStorage.setItem(`vni_exam_ok_${exam.id}`, "1");
    location.href = `exam.html?id=${encodeURIComponent(exam.id)}`;
  };

  // Đề đã nộp: chỉ mở để xem lại (không cần mật khẩu, vì bài làm gắn với SBD này).
  const markSubmitted = (card, exam) => {
    const startButton = card.querySelector(".start-btn");
    const passwordInput = card.querySelector(".pwd-input");
    if (passwordInput) passwordInput.hidden = true;
    startButton.textContent = "Xem lại bài";
    startButton.classList.replace("btn-vni", "btn-outline-secondary");
  };

  const renderExam = (exam) => {
    const card = document.createElement("div");
    card.className = "exam-card";
    card.innerHTML = `
      <div>
        <div class="fw-bold">${escapeHtml(exam.title)}</div>
        <div class="small text-muted">Thời gian làm bài: ${exam.durationMinutes ?? EXAM_DURATION_MINUTES} phút${examCloseAt(exam) ? ` · Hạn nộp: ${closeAtText(examCloseAt(exam))}` : ""}</div>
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
        if (attempt?.submitted) {
          markSubmitted(card, exam);
          openExam(exam);
          return;
        }
        const error = checkAccess(exam, password);
        if (error) {
          alert(error);
          return;
        }
        openExam(exam);
      } catch (err) {
        console.error(err);
        alert("Không kiểm tra được đề. Thử lại sau.");
      } finally {
        button.disabled = false;
      }
    });

    // Hiện nút "Xem lại bài" ngay từ đầu nếu học sinh đã nộp đề này.
    DB.getAttempt(attemptKey(student.sbd, exam.id))
      .then((attempt) => {
        if (attempt?.submitted) markSubmitted(card, exam);
      })
      .catch((error) => console.error(error));

    return card;
  };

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
