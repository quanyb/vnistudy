// Danh sách lớp học. Học sinh chỉ thấy lớp của mình (theo mã lớp); admin thấy tất cả và tạo lớp mới.
(() => {
  const student = requireStudent();
  if (!student) return;

  const isAdminUser = student.role === ROLE_ADMIN;
  const listBox = document.getElementById("class-list");

  // Bảng màu cho dải trên thẻ lớp, chọn ổn định theo mã lớp.
  const PALETTES = [
    ["#ff6600", "#ffb27a"],
    ["#2563eb", "#7dd3fc"],
    ["#7c3aed", "#c4b5fd"],
    ["#059669", "#6ee7b7"],
    ["#db2777", "#f9a8d4"],
    ["#d97706", "#fcd34d"],
  ];
  const paletteFor = (code) => {
    const hash = [...code].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
    return PALETTES[hash % PALETTES.length];
  };

  const classCard = (cls) => {
    const [from, to] = paletteFor(cls.code);
    const label = cls.name || cls.code;
    const avatarUrl = toDirectImageUrl(cls.avatarUrl);
    const avatar = avatarUrl
      ? `<img src="${escapeHtml(avatarUrl)}" alt="" referrerpolicy="no-referrer" style="width:100%;height:100%;object-fit:cover;border-radius:12px" />`
      : escapeHtml(label.charAt(0).toUpperCase());
    const memberLine = isAdminUser ? `<div class="small text-muted mt-1">${cls.memberCount} học sinh</div>` : "";
    const teacherLine = `<div class="small mt-2"><span class="text-muted">Giáo viên:</span> <span class="fw-semibold">${escapeHtml(cls.teacherName || "Chưa có")}</span></div>`;
    const datesLine = `<div class="small text-muted">📅 ${escapeHtml(classDatesText(cls))}</div>`;
    return `
      <div class="col-sm-6 col-lg-4">
        <a class="text-decoration-none text-reset d-block h-100" href="class.html?code=${encodeURIComponent(cls.code)}">
          <div class="class-card" style="--band-from: ${from}; --band-to: ${to}">
            <div class="class-card-band"><div class="class-card-avatar">${avatar}</div></div>
            <div class="class-card-body">
              <div class="fw-bold fs-5">${escapeHtml(label)}</div>
              <span class="badge rounded-pill" style="background: ${from}">${escapeHtml(cls.code)}</span>
              ${teacherLine}
              ${datesLine}
              ${memberLine}
            </div>
          </div>
        </a>
      </div>`;
  };

  // Admin thấy đủ mọi lớp: lớp đã tạo, cộng các mã lớp đang có học sinh nhưng chưa tạo hồ sơ.
  const loadAllClassesForAdmin = async () => {
    const [created, students] = await Promise.all([DB.listClasses(), DB.listStudents()]);
    const byCode = new Map();
    created.forEach((cls) => byCode.set(cls.id, { ...cls, code: cls.id }));
    students.forEach((member) => {
      studentClassCodes(member).forEach((code) => {
        if (!byCode.has(code)) byCode.set(code, { code, name: "" });
      });
    });
    students.forEach((member) => {
      studentClassCodes(member).forEach((code) => {
        const entry = byCode.get(code);
        if (entry) entry.memberCount = (entry.memberCount || 0) + 1;
      });
    });
    return [...byCode.values()]
      .map((cls) => ({ ...cls, memberCount: cls.memberCount || 0 }))
      .sort((a, b) => (a.name || a.code).localeCompare(b.name || b.code, "vi"));
  };

  const renderClasses = async () => {
    listBox.innerHTML = '<p class="text-muted text-center">Đang tải danh sách lớp...</p>';
    try {
      if (isAdminUser) {
        const classes = await loadAllClassesForAdmin();
        listBox.innerHTML = classes.length
          ? classes.map(classCard).join("")
          : '<p class="text-center text-muted">Chưa có lớp nào. Hãy tạo lớp mới ở trên.</p>';
        return;
      }

      // Học sinh có thể học nhiều lớp: hiện tất cả lớp trong hồ sơ.
      const codes = studentClassCodes(student);
      if (!codes.length) {
        listBox.innerHTML = '<p class="text-center text-muted">Bạn chưa được xếp vào lớp nào.</p>';
        return;
      }
      // Lớp có thể chưa được admin tạo hồ sơ; vẫn cho vào bằng mã lớp.
      const classes = await Promise.all(
        codes.map(async (code) => {
          const cls = await DB.getClass(code).catch(() => null);
          return { ...cls, code, name: cls?.name || "" };
        })
      );
      listBox.innerHTML = classes.map(classCard).join("");
    } catch (error) {
      console.error(error);
      listBox.innerHTML = '<p class="text-center text-danger">Không tải được danh sách lớp.</p>';
    }
  };

  if (isAdminUser) {
    document.getElementById("create-class").hidden = false;
    document.getElementById("create-class-btn").addEventListener("click", async () => {
      const code = document.getElementById("new-class-code").value.trim();
      const name = document.getElementById("new-class-name").value.trim();
      if (!code || !name) return alert("Nhập đủ mã lớp và tên lớp.");
      if (code.includes("/")) return alert("Mã lớp không được chứa dấu /.");
      try {
        await DB.createClass(code, name);
        document.getElementById("new-class-code").value = "";
        document.getElementById("new-class-name").value = "";
        await renderClasses();
      } catch (error) {
        alert(error.message);
      }
    });
  }

  renderClasses();
})();
