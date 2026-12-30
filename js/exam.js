// Phòng thi: dựng phiếu, lưu nháp tự động, đếm giờ, chấm và nộp bài.
(() => {
  const student = requireStudent();
  if (!student) return;

  const examId = new URLSearchParams(location.search).get("id");
  if (!examId || sessionStorage.getItem(`vni_exam_ok_${examId}`) !== "1") {
    location.replace("home.html");
    return;
  }

  const DRAFT_SAVE_DELAY_MS = 400;
  const SBD_LENGTH = 8;
  const PART1_QUESTION_COUNT = 40;
  const PART2_QUESTION_COUNT = 8;
  const PART3_QUESTION_COUNT = 6;

  const statusBar = document.getElementById("status");
  const timerBadge = document.getElementById("timer");
  const submitButton = document.getElementById("submit-btn");
  const sheet = document.getElementById("omr");
  const key = attemptKey(student.sbd, examId);

  let exam = null;
  let stopCountdown = () => {};
  let unwatchAttempt = () => {};
  let saveTimer = null;
  let lastSavedJson = null;
  let submitting = false;

  // ---------- Dựng phiếu ----------
  const bubbleColumn = (name, count) => {
    const column = document.createElement("div");
    column.className = "bubble-col";
    for (let value = 0; value < count; value++) {
      const id = `${name}-${value}`;
      column.insertAdjacentHTML(
        "beforeend",
        `<input type="radio" class="sync-radio" name="${name}" id="${id}" value="${value}"><label for="${id}">${value}</label>`
      );
    }
    return column;
  };

  const textBox = (id, value = "") => {
    const input = document.createElement("input");
    input.type = "text";
    input.id = id;
    input.className = "sync-input";
    input.maxLength = 1;
    input.value = value;
    return input;
  };

  const buildCodeBlock = (prefix, length, values, bubbleCount) => {
    const inputs = document.getElementById(`${prefix}-inputs`);
    const bubbles = document.getElementById(`${prefix}-bubbles`);
    for (let i = 0; i < length; i++) {
      inputs.appendChild(textBox(`${prefix}-txt-${i}`, values[i] ?? ""));
      bubbles.appendChild(bubbleColumn(`${prefix}-${i}`, bubbleCount));
    }
  };

  const buildPart1 = () => {
    const container = document.getElementById("part1");
    const letters = ["A", "B", "C", "D"];
    for (let start = 1; start <= PART1_QUESTION_COUNT; start += 10) {
      const column = document.createElement("div");
      column.className = "part1-col";
      column.innerHTML = `<div class="part1-header"><div></div>${letters.map((l) => `<div>${l}</div>`).join("")}</div>`;
      for (let q = start; q < start + 10; q++) {
        const options = letters
          .map((letter) => `<div class="option"><input type="radio" class="sync-radio" name="p1-q${q}" id="p1-q${q}-${letter}" value="${letter}"></div>`)
          .join("");
        column.insertAdjacentHTML("beforeend", `<div class="part1-row"><div class="q-num">${q}</div>${options}</div>`);
      }
      container.appendChild(column);
    }
  };

  const buildPart2 = () => {
    const container = document.getElementById("part2");
    for (let q = 1; q <= PART2_QUESTION_COUNT; q++) {
      const rows = ["a", "b", "c", "d"]
        .map(
          (item) =>
            `<tr><td>${item})</td>` +
            `<td><input type="radio" class="sync-radio" name="p2-q${q}-${item}" id="p2-q${q}-${item}-D" value="D"></td>` +
            `<td><input type="radio" class="sync-radio" name="p2-q${q}-${item}" id="p2-q${q}-${item}-S" value="S"></td></tr>`
        )
        .join("");
      container.insertAdjacentHTML(
        "beforeend",
        `<table class="part2-table"><tr><th colspan="3">Câu ${q}</th></tr><tr><td>Lệnh</td><td>Đúng</td><td>Sai</td></tr>${rows}</table>`
      );
    }
  };

  const buildPart3 = () => {
    const container = document.getElementById("part3");
    for (let q = 1; q <= PART3_QUESTION_COUNT; q++) {
      const boxes = [0, 1, 2, 3].map((col) => textBox(`p3-txt-${q}-${col}`).outerHTML).join("");
      container.insertAdjacentHTML(
        "beforeend",
        `<div class="part3-box"><div class="part3-q-title">Câu ${q}</div><div class="part3-inputs">${boxes}</div></div>`
      );
    }
  };

  const buildSheet = (examData, studentData) => {
    document.getElementById("exam-title").textContent = `Phiếu trả lời trắc nghiệm (${examData.title})`;
    document.getElementById("info-4").value = studentData.name;
    buildCodeBlock("sbd", SBD_LENGTH, studentData.sbd.split(""), 10);
    buildCodeBlock("made", 3, [], 10);
    buildPart1();
    buildPart2();
    buildPart3();
  };

  // ---------- Đọc / ghi đáp án ----------
  // Nháp: giữ đúng từng ô để khôi phục khi tải lại trang.
  const collectDraft = () => {
    const texts = {};
    document.querySelectorAll(".sync-input").forEach((input) => {
      if (input.value) texts[input.id] = input.value;
    });
    const radios = {};
    document.querySelectorAll(".sync-radio").forEach((radio) => {
      if (radio.checked) radios[radio.name] = radio.value;
    });
    return { texts, radios };
  };

  const applyDraft = (draft) => {
    if (!draft) return;
    Object.entries(draft.texts || {}).forEach(([id, value]) => {
      const input = document.getElementById(id);
      if (input) input.value = value;
    });
    Object.entries(draft.radios || {}).forEach(([name, value]) => {
      document.getElementsByName(name).forEach((radio) => {
        radio.checked = radio.value === value;
      });
    });
  };

  // Đáp án theo đúng định dạng dùng để chấm điểm.
  const checkedValue = (name) => {
    const checked = document.querySelector(`input[name="${name}"]:checked`);
    return checked ? checked.value : "";
  };

  const collectAnswers = () => {
    const answers = { part1: {}, part2: {}, part3: {} };

    for (let q = 1; q <= PART1_QUESTION_COUNT; q++) {
      const value = checkedValue(`p1-q${q}`);
      if (value) answers.part1[String(q)] = value;
    }

    for (let q = 1; q <= PART2_QUESTION_COUNT; q++) {
      answers.part2[String(q)] = {};
      ["a", "b", "c", "d"].forEach((item) => {
        const value = checkedValue(`p2-q${q}-${item}`);
        if (value) answers.part2[String(q)][item] = value;
      });
    }

    for (let q = 1; q <= PART3_QUESTION_COUNT; q++) {
      let text = "";
      for (let col = 0; col < 4; col++) {
        text += document.getElementById(`p3-txt-${q}-${col}`).value.trim();
      }
      if (text) answers.part3[String(q)] = text;
    }

    return answers;
  };

  // ---------- Lưu nháp và đồng bộ ----------
  const saveDraftNow = () => {
    const draft = collectDraft();
    const json = JSON.stringify(draft);
    if (json === lastSavedJson) return;
    lastSavedJson = json;
    DB.saveDraft(key, draft).catch((error) => console.error("Không lưu được nháp:", error));
  };

  const scheduleDraftSave = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveDraftNow, DRAFT_SAVE_DELAY_MS);
  };

  const watchForRemoteChanges = () => {
    unwatchAttempt = DB.watchAttempt(key, (data, hasPendingWrites) => {
      if (!data || data.submitted || hasPendingWrites) return;
      const json = JSON.stringify(data.draft || {});
      if (json === lastSavedJson) return;
      lastSavedJson = json;
      applyDraft(data.draft);
    });
  };

  // ---------- Nộp bài ----------
  const showResult = (score, { scroll = true } = {}) => {
    document.getElementById("score-display").textContent = `${score} / 10 Điểm`;
    document.getElementById("summary-text").innerHTML =
      "<p class='text-success'><b>✓ Hệ thống đã ghi nhận bài làm.</b></p>";
    const resultZone = document.getElementById("result-zone");
    resultZone.style.display = "block";
    if (scroll) resultZone.scrollIntoView({ behavior: "smooth" });
    statusBar.textContent = "Đã nộp bài.";
  };

  const submitExam = async (isAutomatic) => {
    if (submitting) return;
    if (!isAutomatic && !confirm("Bạn có chắc chắn muốn nộp bài trắc nghiệm này không?")) return;

    submitting = true;
    submitButton.disabled = true;
    stopCountdown();
    unwatchAttempt();
    clearTimeout(saveTimer);

    try {
      const answers = collectAnswers();
      const score = calculateScore(exam.answerKey, answers);
      await DB.submitAttempt(key, answers, score, collectDraft());
      DB.addAttemptEvent(key, { type: isAutomatic ? "auto-submit" : "submit" }).catch(() => {});
      showResult(score);
    } catch (error) {
      console.error(error);
      alert(error.message || "Không nộp được bài. Thử lại sau.");
      submitting = false;
      submitButton.disabled = false;
    }
  };

  // ---------- Đề PDF bên trái, phiếu bên phải ----------
  // Chỉ chia đôi khi đề có pdfUrl. Nút ẩn/hiện để phiếu trở lại chiều rộng đầy đủ.
  const setupPdfViewer = (examData) => {
    if (!examData.pdfUrl) return;

    const layout = document.getElementById("exam-layout");
    const toggleButton = document.getElementById("pdf-open");
    const frame = document.getElementById("pdf-frame");
    // exam.html cũ chưa có khung xem PDF: bỏ qua thay vì làm lỗi cả trang.
    if (!layout || !toggleButton || !frame) return;

    // Link Drive dạng /preview là link đã đầy đủ; đường dẫn tương đối (pdfs/...) cần mã hóa.
    const url = examData.pdfUrl;
    frame.src = /^https?:/.test(url) ? url : encodeURI(url);

    layout.classList.add("has-pdf");
    toggleButton.hidden = false;
    toggleButton.textContent = "Ẩn đề thi";
    toggleButton.addEventListener("click", () => {
      const shown = layout.classList.toggle("has-pdf");
      toggleButton.textContent = shown ? "Ẩn đề thi" : "Hiện đề thi";
    });
  };

  // ---------- Khởi động ----------
  const startExam = async () => {
    exam = await DB.getExam(examId);
    if (!exam) {
      statusBar.textContent = "Đề thi không tồn tại.";
      return;
    }

    if (exam.allowedSbds?.length && !exam.allowedSbds.includes(student.sbd)) {
      statusBar.textContent = `SBD ${student.sbd} không nằm trong danh sách dự thi của đề này.`;
      submitButton.disabled = true;
      return;
    }

    const now = Date.now();
    const closeAt = examCloseAt(exam);
    const late = closeAt !== null && now > closeAt;
    const existing = await DB.getAttempt(key);
    if (!existing && late && !examLateAllowed(exam)) {
      statusBar.textContent = "Đã hết hạn nộp bài. Bạn không thể bắt đầu làm bài này.";
      submitButton.disabled = true;
      return;
    }

    buildSheet(exam, student);
    setupPdfViewer(exam);
    submitButton.addEventListener("click", () => submitExam(false));
    sheet.addEventListener("input", scheduleDraftSave);
    sheet.addEventListener("change", (event) => {
      scheduleDraftSave();
      // Ghi lại từng lần chọn đáp án, kèm thời điểm. Ô nhập chữ chỉ ghi khi rời ô (change), không ghi theo từng phím.
      const target = event.target;
      if (!target.name && !target.id) return;
      DB.addAttemptEvent(key, {
        type: "answer",
        question: target.name || target.id,
        value: target.value,
      }).catch(() => {});
    });

    const durationMs = (exam.durationMinutes ?? EXAM_DURATION_MINUTES) * 60 * 1000;
    // Bài bắt đầu trước hạn: hết giờ tại hạn nộp. Bài bắt đầu sau hạn (cho phép nộp muộn): đủ thời lượng, đánh dấu muộn.
    const deadline = late || closeAt === null ? now + durationMs : Math.min(now + durationMs, closeAt);
    const attempt = await DB.ensureAttempt(key, {
      name: student.name,
      sbd: student.sbd,
      classCode: student.classCode || "",
      examId: String(examId),
      examTitle: exam.title,
      startedAt: now,
      deadline,
      late,
      submitted: false,
      draft: { texts: {}, radios: {} },
    });

    if (attempt.submitted) {
      // Chế độ xem lại: hiện lại bài đã tô, khóa phiếu, không đếm giờ.
      applyDraft(attempt.draft);
      sheet.querySelectorAll("input").forEach((input) => (input.disabled = true));
      submitButton.style.display = "none";
      timerBadge.textContent = "ĐÃ NỘP";
      showResult(attempt.score, { scroll: false });
      statusBar.textContent = "Chế độ xem lại · Bài đã nộp, không thể sửa.";
      return;
    }

    // Chỉ ghi "bắt đầu" khi bài vừa được tạo (startedAt trùng mốc vừa tạo).
    if (attempt.startedAt === now) DB.addAttemptEvent(key, { type: "start" }).catch(() => {});

    applyDraft(attempt.draft);
    lastSavedJson = JSON.stringify(attempt.draft || {});
    watchForRemoteChanges();

    stopCountdown = startCountdown(attempt.deadline, {
      onTick: (leftMs) => {
        timerBadge.textContent = formatClock(leftMs);
        timerBadge.classList.toggle("warning", leftMs <= 5 * 60 * 1000);
      },
      onExpire: () => {
        alert("Hết giờ làm bài. Hệ thống sẽ nộp bài với đáp án bạn đã chọn.");
        submitExam(true);
      },
    });

    statusBar.textContent = attempt.late
      ? "Đã quá hạn nộp · Bài này sẽ được đánh dấu nộp muộn."
      : `Đã kết nối · Bài làm được lưu tự động (Phòng thi: ${examId}_${student.sbd})`;
  };

  startExam().catch((error) => {
    console.error(error);
    statusBar.textContent = "Không tải được đề thi. Kiểm tra cấu hình Firebase.";
  });
})();
