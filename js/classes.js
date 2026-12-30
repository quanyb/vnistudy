// Trang Lớp học. "Lớp của bạn": lớp đang học hoặc đang phụ trách (trừ lớp đã ẩn hoặc đã đóng).
// "Các lớp đang mở": lớp công khai mà học sinh có thể tự tham gia.
// "Các lớp đã ẩn và đóng": lớp học sinh tự ẩn, hoặc lớp đã qua ngày đóng.
(() => {
  const student = requireStudent();
  if (!student) return;

  const isAdminUser = student.role === ROLE_ADMIN;
  const yourBox = document.getElementById("class-list");
  const openBox = document.getElementById("open-list");
  const openSection = document.getElementById("open-section");
  const hiddenBox = document.getElementById("hidden-list");
  const hiddenSection = document.getElementById("hidden-section");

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

  const todayIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  // Lớp đã qua ngày đóng (so sánh chuỗi YYYY-MM-DD).
  const isClosedClass = (cls) => !!cls.closeDate && cls.closeDate < todayIso();

  const visibilityBadge = (cls) =>
    isPublicClass(cls)
      ? '<span class="badge rounded-pill bg-success ms-1">Công khai</span>'
      : '<span class="badge rounded-pill bg-secondary ms-1">Riêng tư</span>';

  // Menu ⋮ ở góc phải trên của lớp học sinh đã tham gia.
  const classMenu = (cls, me) => {
    const hidden = (me.hiddenClassCodes || []).includes(cls.code);
    const muted = (me.mutedClassCodes || []).includes(cls.code);
    const dots = `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="8" cy="3" r="1.6"/><circle cx="8" cy="8" r="1.6"/><circle cx="8" cy="13" r="1.6"/></svg>`;
    return `
      <div class="class-menu position-absolute top-0 end-0 m-2" style="z-index: 3">
        <button type="button" class="class-menu-toggle" data-code="${escapeHtml(cls.code)}" aria-label="Tùy chọn lớp" aria-expanded="false">${dots}</button>
        <div class="class-menu-panel" role="menu">
          <a class="class-menu-item" role="menuitem" href="class.html?code=${encodeURIComponent(cls.code)}"><span class="class-menu-icon">🚪</span>Vào lớp</a>
          <div class="class-menu-divider"></div>
          <button type="button" class="class-menu-item class-hide" role="menuitem" data-code="${escapeHtml(cls.code)}"><span class="class-menu-icon">${hidden ? "👁️" : "🙈"}</span>${hidden ? "Bỏ ẩn lớp" : "Ẩn lớp"}</button>
          <button type="button" class="class-menu-item class-mute" role="menuitem" data-code="${escapeHtml(cls.code)}"><span class="class-menu-icon">${muted ? "🔔" : "🔕"}</span>${muted ? "Bật thông báo" : "Tắt thông báo"}</button>
        </div>
      </div>`;
  };

  // actionsHtml: nút tham gia hoặc rời lớp, đặt dưới thẻ (ngoài liên kết).
  // menuHtml: menu ⋮ (chỉ với lớp đã tham gia).
  const classCard = (cls, { actionsHtml = "", menuHtml = "", muted = false } = {}) => {
    const [from, to] = paletteFor(cls.code);
    const label = cls.name || cls.code;
    const avatarUrl = toDirectImageUrl(cls.avatarUrl);
    const avatar = avatarUrl
      ? `<img src="${escapeHtml(avatarUrl)}" alt="" referrerpolicy="no-referrer" style="width:100%;height:100%;object-fit:cover;border-radius:12px" />`
      : escapeHtml(label.charAt(0).toUpperCase());
    const memberLine = isAdminUser ? `<div class="small text-muted mt-1">${cls.memberCount ?? 0} học sinh</div>` : "";
    const teacherLine = `<div class="small mt-2"><span class="text-muted">Giáo viên:</span> <span class="fw-semibold">${escapeHtml(cls.teacherName || "Chưa có")}</span></div>`;
    const datesLine = `<div class="small text-muted">📅 ${escapeHtml(classDatesText(cls))}</div>`;
    const mutedBadge = muted ? '<span class="badge rounded-pill bg-light text-dark ms-1" title="Đã tắt thông báo">🔕</span>' : "";
    return `
      <div class="col-sm-6 col-lg-4">
        <div class="position-relative h-100">
          <a class="text-decoration-none text-reset d-block h-100" data-code="${escapeHtml(cls.code)}" href="class.html?code=${encodeURIComponent(cls.code)}">
            <div class="class-card" style="--band-from: ${from}; --band-to: ${to}">
              <div class="class-card-band"><div class="class-card-avatar">${avatar}</div></div>
              <div class="class-card-body">
                <div class="fw-bold fs-5">${escapeHtml(label)}</div>
                <span class="badge rounded-pill" style="background: ${from}">${escapeHtml(cls.code)}</span>
                ${visibilityBadge(cls)}${mutedBadge}
                ${cls.status === "pending" ? '<span class="badge rounded-pill text-bg-warning ms-1">Chờ admin duyệt</span>' : ""}
                ${teacherLine}
                ${datesLine}
                ${memberLine}
              </div>
            </div>
          </a>
          ${menuHtml}
        </div>
        ${actionsHtml ? `<div class="mt-2 d-flex gap-2">${actionsHtml}</div>` : ""}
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

  // Lấy hồ sơ mới nhất từ máy chủ (có thể đã đổi ở thiết bị khác) và cập nhật phiên.
  const refreshMe = async () => {
    const fresh = await DB.getStudent(student.username);
    const me = { ...(fresh || student), username: student.username };
    saveStudentSession(me);
    return me;
  };

  // Lớp của tôi: lớp trong hồ sơ, cộng lớp mình phụ trách. Lớp chờ duyệt chỉ hiện với giáo viên phụ trách.
  const loadMine = async (me) => {
    const all = await DB.listClasses();
    const byCode = new Map(all.map((cls) => [cls.id, { ...cls, code: cls.id }]));
    const ownedCodes = all.filter((cls) => cls.teacher === me.username).map((cls) => cls.id);
    const codes = [...new Set([...studentClassCodes(me), ...ownedCodes])];
    const classes = codes
      .map((code) => byCode.get(code) || { code, name: "" })
      .filter((cls) => cls.status !== "pending" || cls.teacher === me.username);
    return { all, classes };
  };

  const isMemberOf = (cls, me) => studentClassCodes(me).includes(cls.code);

  const joinButton = (cls) =>
    `<button type="button" class="btn btn-sm btn-vni fw-bold class-join" data-code="${escapeHtml(cls.code)}">Tham gia lớp</button>`;

  // Học sinh rời lớp công khai. Lớp riêng tư và lớp mình phụ trách không có nút này.
  const leaveButton = (cls, me) =>
    isPublicClass(cls) && cls.teacher !== me.username && isMemberOf(cls, me)
      ? `<button type="button" class="btn btn-sm btn-outline-secondary class-leave" data-code="${escapeHtml(cls.code)}">Rời lớp</button>`
      : "";

  // Tìm kiếm: lọc thẻ lớp theo chữ đang gõ, và liệt kê đề thi khớp mà học sinh được làm.
  let searchExams = null;
  const applySearch = async (me) => {
    const input = document.getElementById("global-search");
    const results = document.getElementById("search-results");
    const query = input.value.trim().toLowerCase();
    document.querySelectorAll("#class-list > div, #open-list > div, #hidden-list > div").forEach((card) => {
      card.hidden = Boolean(query) && !card.textContent.toLowerCase().includes(query);
    });
    if (!query) {
      results.innerHTML = "";
      return;
    }
    if (searchExams === null) searchExams = await DB.listExams().catch(() => []);
    const matched = searchExams.filter((exam) => {
      if (!String(exam.title || "").toLowerCase().includes(query)) return false;
      if (isAdminUser) return true;
      return !exam.allowedSbds?.length || exam.allowedSbds.includes(me?.sbd);
    });
    results.innerHTML = matched.length
      ? `<div class="section-card py-2"><div class="small text-muted mb-1">Đề thi khớp với "${escapeHtml(query)}"</div>${matched
          .map((exam) => `<a class="d-block py-1 text-decoration-none" href="home.html">📝 ${escapeHtml(exam.title)}</a>`)
          .join("")}</div>`
      : "";
  };

  const setupSearch = (me) => {
    document.getElementById("global-search").addEventListener("input", debounce(() => applySearch(me)));
  };

  // Chấm "Mới" cho lớp có bài tập hoặc thông báo đăng sau lần xem cuối trên thiết bị này.
  const markNewClasses = async () => {
    const anchors = [...document.querySelectorAll("a[data-code]")];
    await Promise.all(
      anchors.map(async (anchor) => {
        const code = anchor.dataset.code;
        const key = `vni_seen_${code}`;
        const seen = Number(localStorage.getItem(key) || 0);
        // Lần đầu trên thiết bị: đặt mốc hiện tại, không đánh dấu mới.
        if (!seen) return localStorage.setItem(key, String(Date.now()));
        const latest = await DB.latestClassActivity(code).catch(() => 0);
        const body = anchor.querySelector(".class-card-body");
        if (latest > seen && body && !body.querySelector(".new-dot")) {
          body.insertAdjacentHTML("afterbegin", '<span class="badge bg-danger new-dot mb-2">Mới</span>');
        }
      })
    );
  };

  const renderEmpty = (box, text) => {
    box.innerHTML = `<p class="text-center text-muted">${text}</p>`;
  };

  const renderClasses = async (me) => {
    yourBox.innerHTML = '<p class="text-muted text-center">Đang tải danh sách lớp...</p>';
    try {
      if (isAdminUser) {
        const classes = await loadAllClassesForAdmin();
        yourBox.innerHTML = classes.length
          ? classes.map((cls) => classCard(cls)).join("")
          : '<p class="text-center text-muted">Chưa có lớp nào. Hãy tạo lớp mới ở trên.</p>';
        openSection.hidden = true;
        hiddenSection.hidden = true;
        return;
      }

      const { all, classes } = await loadMine(me);
      const hiddenCodes = new Set(me.hiddenClassCodes || []);
      const mutedCodes = new Set(me.mutedClassCodes || []);

      // Lớp đã ẩn hoặc đã đóng đưa xuống mục riêng; các lớp còn lại ở "Lớp của bạn".
      const active = classes.filter((cls) => !hiddenCodes.has(cls.code) && !isClosedClass(cls));
      const archived = classes.filter((cls) => hiddenCodes.has(cls.code) || isClosedClass(cls));

      const menuFor = (cls) => classMenu(cls, me);
      const cardOptions = (cls) => ({ actionsHtml: leaveButton(cls, me), menuHtml: menuFor(cls), muted: mutedCodes.has(cls.code) });

      yourBox.innerHTML = active.length
        ? active.map((cls) => classCard(cls, cardOptions(cls))).join("")
        : '<p class="text-center text-muted">Bạn chưa có lớp nào đang học. Chọn lớp công khai bên dưới để tham gia.</p>';

      // Các lớp đang mở: lớp công khai chưa tham gia (không hiện lớp đã ẩn hoặc đóng).
      const mine = new Set(classes.map((cls) => cls.code));
      const open = all.filter((cls) => isPublicClass(cls) && cls.status !== "pending" && !mine.has(cls.id) && !isClosedClass(cls));
      openSection.hidden = false;
      openBox.innerHTML = open.length
        ? open.map((cls) => classCard({ ...cls, code: cls.id }, { actionsHtml: joinButton({ code: cls.id }) })).join("")
        : '<p class="text-center text-muted">Hiện chưa có lớp công khai nào.</p>';

      // Các lớp đã ẩn và đóng.
      hiddenSection.hidden = false;
      document.getElementById("hidden-count").textContent = archived.length;
      hiddenBox.innerHTML = archived.length
        ? archived.map((cls) => classCard(cls, cardOptions(cls))).join("")
        : '<p class="text-center text-muted col-12">Không có lớp nào đã ẩn hoặc đã đóng.</p>';
      markNewClasses();
      applySearch(me);
    } catch (error) {
      console.error(error);
      yourBox.innerHTML = '<p class="text-center text-danger">Không tải được danh sách lớp.</p>';
    }
  };

  // Mở/đóng từng mục (▼ quay khi thu lại).
  const setupSectionToggles = () => {
    document.querySelectorAll(".section-toggle").forEach((toggle) => {
      const target = document.getElementById(toggle.dataset.target);
      const caret = toggle.querySelector(".section-caret");
      const setCollapsed = (collapsed) => {
        target.hidden = collapsed;
        caret.style.transform = collapsed ? "rotate(-90deg)" : "";
      };
      setCollapsed(toggle.dataset.startCollapsed === "1");
      toggle.addEventListener("click", () => setCollapsed(!target.hidden));
    });
  };

  // Tham gia, rời lớp, ẩn/bỏ ẩn, bật/tắt thông báo, và mở menu ⋮.
  const setupClassActions = (me) => {
    const persist = async (field, codes) => {
      await DB.updateStudentProfile(me.username, { [field]: codes });
      const fresh = await refreshMe();
      await renderClasses(fresh);
    };

    const toggleList = (list, code) => {
      const set = new Set(list || []);
      set.has(code) ? set.delete(code) : set.add(code);
      return [...set];
    };

    const handle = async (event) => {
      const menuToggle = event.target.closest(".class-menu-toggle");
      if (menuToggle) {
        event.preventDefault();
        event.stopPropagation();
        const panel = menuToggle.parentElement.querySelector(".class-menu-panel");
        document.querySelectorAll(".class-menu-panel.show").forEach((open) => {
          if (open !== panel) open.classList.remove("show");
        });
        const opening = !panel.classList.contains("show");
        panel.classList.toggle("show", opening);
        menuToggle.setAttribute("aria-expanded", String(opening));
        return;
      }

      const joinBtn = event.target.closest(".class-join");
      const leaveBtn = event.target.closest(".class-leave");
      const hideBtn = event.target.closest(".class-hide");
      const muteBtn = event.target.closest(".class-mute");
      const button = joinBtn || leaveBtn || hideBtn || muteBtn;
      if (!button) return;

      const code = button.dataset.code;
      try {
        if (joinBtn) {
          await DB.joinPublicClass(code, me.username);
          return renderClasses(await refreshMe());
        }
        if (leaveBtn) {
          if (!confirm(`Rời lớp ${code}?`)) return;
          await DB.removeStudentFromClass(me.username, code);
          return renderClasses(await refreshMe());
        }
        if (hideBtn) return persist("hiddenClassCodes", toggleList(me.hiddenClassCodes, code));
        if (muteBtn) return persist("mutedClassCodes", toggleList(me.mutedClassCodes, code));
      } catch (error) {
        alert(error.message);
      }
    };

    yourBox.addEventListener("click", handle);
    openBox.addEventListener("click", handle);
    hiddenBox.addEventListener("click", handle);

    // Bấm ra ngoài thì đóng menu ⋮.
    document.addEventListener("click", (event) => {
      if (event.target.closest(".class-menu")) return;
      document.querySelectorAll(".class-menu-panel.show").forEach((open) => open.classList.remove("show"));
    });
  };

  // ---- Giáo viên: gửi yêu cầu mở lớp ----
  const setupRequestForm = (me) => {
    document.getElementById("request-class").hidden = false;
    document.getElementById("request-class-btn").addEventListener("click", async () => {
      const code = document.getElementById("request-class-code").value.trim();
      const name = document.getElementById("request-class-name").value.trim();
      const visibility = document.getElementById("request-class-visibility").value;
      if (!code || !name) return alert("Nhập đủ mã lớp và tên lớp.");
      if (code.includes("/")) return alert("Mã lớp không được chứa dấu /.");
      try {
        await DB.requestClass(code, name, { username: me.username, name: me.name }, visibility);
        document.getElementById("request-class-code").value = "";
        document.getElementById("request-class-name").value = "";
        alert("Đã gửi yêu cầu. Lớp sẽ mở sau khi admin duyệt.");
        await renderClasses(me);
      } catch (error) {
        alert(error.message);
      }
    });
  };

  // ---- Admin: tạo lớp trực tiếp ----
  const setupCreateForm = () => {
    document.getElementById("create-class").hidden = false;
    document.getElementById("create-class-btn").addEventListener("click", async () => {
      const code = document.getElementById("new-class-code").value.trim();
      const name = document.getElementById("new-class-name").value.trim();
      const visibility = document.getElementById("new-class-visibility").value;
      if (!code || !name) return alert("Nhập đủ mã lớp và tên lớp.");
      if (code.includes("/")) return alert("Mã lớp không được chứa dấu /.");
      try {
        await DB.createClass(code, name, visibility);
        document.getElementById("new-class-code").value = "";
        document.getElementById("new-class-name").value = "";
        await renderClasses(student);
      } catch (error) {
        alert(error.message);
      }
    });
  };

  // ---- Admin: duyệt hoặc từ chối yêu cầu mở lớp ----
  const renderPending = async () => {
    const pendingBox = document.getElementById("pending-classes");
    const pendingList = document.getElementById("pending-list");
    const pending = (await DB.listClasses()).filter((cls) => cls.status === "pending");
    pendingBox.hidden = pending.length === 0;
    pendingList.innerHTML = pending
      .map(
        (cls) => `
          <div class="d-flex justify-content-between align-items-center border rounded-3 px-3 py-2 mb-2 bg-white">
            <div>
              <div class="fw-semibold">${escapeHtml(cls.name || cls.id)} <span class="badge bg-secondary ms-1">${escapeHtml(cls.id)}</span>${visibilityBadge(cls)}</div>
              <div class="small text-muted">Giáo viên: ${escapeHtml(cls.teacherName || cls.teacher || "—")}</div>
            </div>
            <div class="d-flex gap-2">
              <button class="btn btn-sm btn-vni fw-bold pending-approve" data-code="${escapeHtml(cls.id)}">Duyệt</button>
              <button class="btn btn-sm btn-outline-danger pending-reject" data-code="${escapeHtml(cls.id)}">Từ chối</button>
            </div>
          </div>`
      )
      .join("");
  };

  const setupPendingList = () => {
    document.getElementById("pending-list").addEventListener("click", async (event) => {
      const approve = event.target.closest(".pending-approve");
      const reject = event.target.closest(".pending-reject");
      if (!approve && !reject) return;
      const code = (approve || reject).dataset.code;
      try {
        if (approve) {
          await DB.approveClass(code);
        } else {
          if (!confirm(`Từ chối yêu cầu mở lớp ${code}?`)) return;
          await DB.rejectClass(code);
        }
        await renderPending();
        await renderClasses(student);
      } catch (error) {
        alert(error.message);
      }
    });
    renderPending().catch((error) => console.error(error));
  };

  // ---- Khởi động ----
  const init = async () => {
    setupSectionToggles();

    if (isAdminUser) {
      setupCreateForm();
      setupPendingList();
      setupSearch(student);
      await renderClasses(student);
      return;
    }

    const me = await refreshMe();
    setupSearch(me);
    if (canRequestClass(me)) setupRequestForm(me);
    setupClassActions(me);
    await renderClasses(me);
  };

  init().catch((error) => {
    console.error(error);
    yourBox.innerHTML = '<p class="text-center text-danger">Không tải được danh sách lớp.</p>';
  });
})();
