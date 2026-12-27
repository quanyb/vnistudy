// Hồ sơ học sinh: tên, SBD, năm sinh, trường và các lớp đang học.
// Học sinh tự sửa năm sinh và trường; tên và SBD do admin cấp.
(() => {
  const student = requireStudent();
  if (!student) return;

  const card = document.getElementById("profile-card");
  const classesBox = document.getElementById("profile-classes");

  if (student.role === ROLE_ADMIN) {
    card.innerHTML = '<p class="text-muted mb-0">Tài khoản admin không có hồ sơ học sinh.</p>';
    classesBox.innerHTML = '<p class="text-muted mb-0">Admin quản lý tất cả các lớp ở mục Lớp học.</p>';
    return;
  }

  const renderCard = (profile) => {
    card.innerHTML = `
      <div class="row g-3 mb-3">
        <div class="col-sm-6">
          <div class="small text-muted">Họ và tên</div>
          <div class="fw-bold fs-5">${escapeHtml(profile.name)}</div>
        </div>
        <div class="col-sm-3">
          <div class="small text-muted">SBD</div>
          <div class="font-monospace">${escapeHtml(profile.sbd)}</div>
        </div>
        <div class="col-sm-3">
          <div class="small text-muted">Tên tài khoản</div>
          <div class="font-monospace">${escapeHtml(profile.username)}</div>
        </div>
      </div>
      <div class="row g-2">
        <div class="col-sm-4">
          <label class="form-label small text-muted mb-1" for="profile-birth-year">Năm sinh</label>
          <input type="number" class="form-control" id="profile-birth-year" min="1950" max="2100" value="${escapeHtml(profile.birthYear ?? "")}" placeholder="Ví dụ: 2008" />
        </div>
        <div class="col-sm-8">
          <label class="form-label small text-muted mb-1" for="profile-school">Trường</label>
          <input type="text" class="form-control" id="profile-school" maxlength="120" value="${escapeHtml(profile.school || "")}" placeholder="Tên trường đang học" />
        </div>
      </div>
      <div class="text-end mt-3">
        <button type="button" class="btn btn-vni fw-bold" id="profile-save">Lưu hồ sơ</button>
      </div>`;

    card.querySelector("#profile-save").addEventListener("click", async () => {
      const yearText = card.querySelector("#profile-birth-year").value.trim();
      const school = card.querySelector("#profile-school").value.trim();
      const birthYear = yearText ? Number(yearText) : null;
      if (birthYear !== null && (!Number.isInteger(birthYear) || birthYear < 1950 || birthYear > 2100)) {
        return alert("Năm sinh không hợp lệ.");
      }

      try {
        await DB.updateStudentProfile(profile.username, { birthYear, school });
        alert("Đã lưu hồ sơ.");
      } catch (error) {
        console.error(error);
        alert(`Không lưu được hồ sơ: ${error.message}`);
      }
    });
  };

  const renderClasses = async (codes) => {
    if (!codes.length) {
      classesBox.innerHTML = '<p class="text-muted mb-0">Bạn chưa học lớp nào.</p>';
      return;
    }
    const classes = await Promise.all(
      codes.map(async (code) => {
        const cls = await DB.getClass(code).catch(() => null);
        return { code, name: cls?.name || "", teacherName: cls?.teacherName || "" };
      })
    );
    classesBox.innerHTML = `<ul class="list-unstyled mb-0">${classes
      .map(
        (cls) => `
          <li class="d-flex justify-content-between align-items-center py-2 border-bottom">
            <span class="fw-semibold">${escapeHtml(cls.name || cls.code)}</span>
            <span class="small text-muted">${cls.teacherName ? `GV: ${escapeHtml(cls.teacherName)} · ` : ""}<a href="class.html?code=${encodeURIComponent(cls.code)}">Vào lớp</a></span>
          </li>`
      )
      .join("")}</ul>`;
  };

  DB.getStudent(student.username)
    .then((profile) => {
      const current = profile || student;
      renderCard({ ...current, username: student.username });
      return renderClasses(studentClassCodes(current));
    })
    .catch((error) => {
      console.error(error);
      card.innerHTML = '<p class="text-danger mb-0">Không tải được hồ sơ.</p>';
    });
})();
