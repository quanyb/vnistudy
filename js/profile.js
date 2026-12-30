// Hồ sơ. Học sinh: năm sinh, trường và các lớp đang học.
// Giáo viên: môn giảng dạy, trường công tác, giới thiệu và các lớp phụ trách.
// Admin sửa hồ sơ của học sinh và giáo viên ở trang Admin.
(() => {
  const student = requireStudent();
  if (!student) return;

  const card = document.getElementById("profile-card");
  const classesBox = document.getElementById("profile-classes");
  const pageTitle = document.getElementById("profile-title");

  if (student.role === ROLE_ADMIN) {
    card.innerHTML = '<p class="text-muted mb-0">Tài khoản admin không có hồ sơ học sinh hay giáo viên. Sửa hồ sơ người khác ở trang Admin.</p>';
    classesBox.innerHTML = '<p class="text-muted mb-0">Admin quản lý tất cả các lớp ở mục Lớp học.</p>';
    const passwordCard = document.getElementById("password-card");
    passwordCard.previousElementSibling.hidden = true;
    passwordCard.hidden = true;
    return;
  }

  // Thẻ đầu hồ sơ: giáo viên màu xanh navy, học sinh màu cam.
  const headHtml = (profile, teacher) => {
    const band = teacher
      ? "linear-gradient(135deg, #1f2a44 0%, #3b4f7a 100%)"
      : "linear-gradient(135deg, #ff6600 0%, #ffb27a 100%)";
    const roleBadge = teacher
      ? '<span class="badge rounded-pill" style="background: #1f2a44">👩‍🏫 Giáo viên</span>'
      : '<span class="badge rounded-pill text-bg-warning">🎓 Học sinh</span>';
    return `
      <div class="rounded-3 p-3 mb-3 text-white d-flex align-items-center gap-3" style="background: ${band}">
        <div class="rounded-circle bg-white d-flex align-items-center justify-content-center fw-bold fs-4" style="width: 56px; height: 56px; color: ${teacher ? "#1f2a44" : "#ff6600"}">${escapeHtml((profile.name || "?").charAt(0).toUpperCase())}</div>
        <div class="flex-grow-1">
          <div class="fw-bold fs-5">${escapeHtml(profile.name)}</div>
          <div class="small opacity-75">SBD ${escapeHtml(profile.sbd)} · ${escapeHtml(profile.username)}</div>
        </div>
        ${roleBadge}
      </div>`;
  };

  const renderCard = (profile) => {
    const teacher = profile.isTeacher === true;
    const fields = profileFieldsFor(profile);
    card.innerHTML = `
      ${headHtml(profile, teacher)}
      <div class="row g-2">${profileInputsHtml(fields, profile, "pf")}</div>
      <div class="text-end mt-3">
        <button type="button" class="btn btn-vni fw-bold" id="profile-save">Lưu hồ sơ</button>
      </div>`;

    card.querySelector("#profile-save").addEventListener("click", async () => {
      const values = readProfileInputs(card, fields, "pf");
      if (!values) return;
      try {
        await DB.updateStudentProfile(profile.username, values);
        alert("Đã lưu hồ sơ.");
      } catch (error) {
        console.error(error);
        alert(`Không lưu được hồ sơ: ${error.message}`);
      }
    });
  };

  // Một danh sách lớp: tên lớp, giáo viên và đường vào lớp.
  const classList = (classes) =>
    `<ul class="list-unstyled mb-0">${classes
      .map(
        (cls) => `
          <li class="d-flex justify-content-between align-items-center py-2 border-bottom">
            <span class="fw-semibold">${escapeHtml(cls.name || cls.code)}</span>
            <span class="small text-muted">${cls.teacherName ? `GV: ${escapeHtml(cls.teacherName)} · ` : ""}<a href="class.html?code=${encodeURIComponent(cls.code)}">Vào lớp</a></span>
          </li>`
      )
      .join("")}</ul>`;

  const loadClassInfo = async (code) => {
    const cls = await DB.getClass(code).catch(() => null);
    return { code, name: cls?.name || "", teacherName: cls?.teacherName || "" };
  };

  // Giáo viên: lớp mình phụ trách lên trước, rồi các lớp đang học.
  const renderClasses = async (profile) => {
    const teacher = profile.isTeacher === true;
    const joinedCodes = studentClassCodes(profile);
    const owned = teacher
      ? (await DB.listClasses()).filter((cls) => cls.teacher === profile.username).map((cls) => ({
          code: cls.id,
          name: cls.name || "",
          teacherName: cls.teacherName || "",
        }))
      : [];
    const ownedCodes = new Set(owned.map((cls) => cls.code));
    const joined = await Promise.all(joinedCodes.filter((code) => !ownedCodes.has(code)).map(loadClassInfo));

    if (!teacher) {
      classesBox.innerHTML = joined.length ? classList(joined) : '<p class="text-muted mb-0">Bạn chưa học lớp nào.</p>';
      return;
    }

    const ownedHtml = owned.length
      ? classList(owned)
      : '<p class="text-muted mb-0">Bạn chưa phụ trách lớp nào.</p>';
    const joinedHtml = joined.length
      ? `<h3 class="h6 fw-bold mt-4 mb-2">Lớp đang học</h3>${classList(joined)}`
      : "";
    classesBox.innerHTML = `<h3 class="h6 fw-bold mb-2">Lớp phụ trách</h3>${ownedHtml}${joinedHtml}`;
  };

  // Biểu đồ điểm các bài kiểm tra đã nộp, theo thời gian (thang 10).
  const renderScoreChart = async (profile) => {
    const box = document.getElementById("score-chart");
    const attempts = await DB.listSubmittedBySbd(profile.sbd).catch(() => []);
    if (!attempts.length) {
      box.innerHTML = '<p class="text-muted mb-0">Chưa có bài kiểm tra nào đã nộp.</p>';
      return;
    }

    const W = 640;
    const H = 220;
    const P = 36;
    const step = attempts.length > 1 ? (W - 2 * P) / (attempts.length - 1) : 0;
    const x = (i) => (attempts.length > 1 ? P + i * step : W / 2);
    const y = (score) => H - P - (Math.max(0, Math.min(10, Number(score) || 0)) / 10) * (H - 2 * P);

    const grid = [0, 2.5, 5, 7.5, 10]
      .map(
        (value) =>
          `<line x1="${P}" x2="${W - P}" y1="${y(value)}" y2="${y(value)}" stroke="#e2e8f0" /><text x="${P - 8}" y="${y(value) + 4}" font-size="11" text-anchor="end" fill="#64748b">${value}</text>`
      )
      .join("");
    const line = attempts.map((attempt, i) => `${x(i)},${y(attempt.score)}`).join(" ");
    const dots = attempts
      .map(
        (attempt, i) => `
          <circle cx="${x(i)}" cy="${y(attempt.score)}" r="5" fill="#ff6600"><title>${escapeHtml(attempt.examTitle || "")}: ${Number(attempt.score).toFixed(2)}</title></circle>
          <text x="${x(i)}" y="${y(attempt.score) - 10}" font-size="11" text-anchor="middle" fill="#1e293b" font-weight="600">${Number(attempt.score).toFixed(2)}</text>`
      )
      .join("");

    const diff = Number(attempts[attempts.length - 1].score) - Number(attempts[0].score);
    const trend = diff >= 0 ? "bg-success" : "bg-danger";
    box.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-2">
        <div class="small text-muted">Điểm qua ${attempts.length} bài kiểm tra (thang 10)</div>
        <span class="badge ${trend}">${diff >= 0 ? "▲" : "▼"} ${Math.abs(diff).toFixed(2)} so với bài đầu</span>
      </div>
      <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Biểu đồ điểm qua các bài kiểm tra">
        ${grid}
        <polyline points="${line}" fill="none" stroke="#ff6600" stroke-width="3" stroke-linejoin="round" />
        ${dots}
      </svg>`;
  };

  // Đổi mật khẩu: học sinh và giáo viên tự đổi, cần nhập mật khẩu hiện tại.
  const setupPasswordCard = (username) => {
    const currentBox = document.getElementById("pw-current");
    const newBox = document.getElementById("pw-new");
    const confirmBox = document.getElementById("pw-confirm");
    const saveButton = document.getElementById("pw-save");

    saveButton.addEventListener("click", async () => {
      const current = currentBox.value;
      const next = newBox.value;
      const confirmValue = confirmBox.value;

      if (!current || !next || !confirmValue) return alert("Nhập đủ cả ba ô mật khẩu.");
      if (next.length < 6) return alert("Mật khẩu mới phải có ít nhất 6 ký tự.");
      if (next !== confirmValue) return alert("Hai lần nhập mật khẩu mới chưa khớp.");
      if (next === current) return alert("Mật khẩu mới phải khác mật khẩu hiện tại.");

      saveButton.disabled = true;
      try {
        await DB.changeStudentPassword(username, current, next);
        currentBox.value = "";
        newBox.value = "";
        confirmBox.value = "";
        alert("Đã đổi mật khẩu. Lần đăng nhập sau hãy dùng mật khẩu mới.");
      } catch (error) {
        console.error(error);
        alert(error.message);
      } finally {
        saveButton.disabled = false;
      }
    });
  };

  setupPasswordCard(student.username);

  DB.getStudent(student.username)
    .then((profile) => {
      const current = { ...(profile || student), username: student.username };
      if (current.isTeacher && pageTitle) pageTitle.textContent = "👩‍🏫 Hồ sơ giáo viên";
      renderCard(current);
      renderScoreChart(current);
      return renderClasses(current);
    })
    .catch((error) => {
      console.error(error);
      card.innerHTML = '<p class="text-danger mb-0">Không tải được hồ sơ.</p>';
    });
})();
