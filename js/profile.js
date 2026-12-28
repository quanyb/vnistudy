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

  DB.getStudent(student.username)
    .then((profile) => {
      const current = { ...(profile || student), username: student.username };
      if (current.isTeacher && pageTitle) pageTitle.textContent = "👩‍🏫 Hồ sơ giáo viên";
      renderCard(current);
      return renderClasses(current);
    })
    .catch((error) => {
      console.error(error);
      card.innerHTML = '<p class="text-danger mb-0">Không tải được hồ sơ.</p>';
    });
})();
