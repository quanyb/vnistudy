// Trang một lớp. Quyền:
//  - Admin và giáo viên phụ trách: đăng thông báo, bài tập, buổi học, bài kiểm tra; xem danh sách lớp; đổi ảnh lớp.
//  - Admin: chỉ định giáo viên phụ trách.
//  - Học sinh: xem, tick bài tập của mình, chat lớp.
(() => {
  const student = requireStudent();
  if (!student) return;

  const code = new URLSearchParams(location.search).get("code");
  if (!code) {
    location.replace("classes.html");
    return;
  }

  const isAdminUser = student.role === ROLE_ADMIN;

  const tabs = document.querySelectorAll("#class-tabs [data-tab]");
  const panels = document.querySelectorAll("[data-panel]");
  const showTab = (name) => {
    tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.tab === name));
    panels.forEach((panel) => (panel.hidden = panel.dataset.panel !== name));
  };
  tabs.forEach((tab) => tab.addEventListener("click", () => showTab(tab.dataset.tab)));

  // Phần tử không có data-panel được bật/tắt theo quyền ở đây; phần tử có data-panel do showTab quản lý.
  const setVisible = (selector, visible) => {
    document.querySelectorAll(selector).forEach((el) => (el.hidden = !visible));
  };

  const loadClassState = async () => {
    const [cls, members] = await Promise.all([DB.getClass(code).catch(() => null), DB.listClassMembers(code)]);
    return { cls, members };
  };

  const renderHeader = (cls, members) => {
    document.getElementById("class-title").textContent = cls?.name ? `${cls.name} (${code})` : `Lớp ${code}`;

    const avatar = document.getElementById("class-avatar");
    const avatarUrl = toDirectImageUrl(cls?.avatarUrl);
    avatar.hidden = !avatarUrl;
    avatar.src = avatarUrl;

    document.getElementById("class-teacher-line").textContent = cls?.teacherName
      ? `Giáo viên phụ trách: ${cls.teacherName}`
      : "Chưa có giáo viên phụ trách";
    document.getElementById("class-dates-line").textContent = classDatesText(cls);
  };

  // ---------- Thông báo ----------
  const setupAnnouncements = (isManager) => {
    createPostBoard({
      container: document.getElementById("announce-board"),
      query: { field: "classCode", value: code },
      kind: "announce",
      postFields: { kind: "announce", classCode: code },
      canPost: isManager,
      currentUser: student,
      emptyText: "Chưa có thông báo nào của lớp.",
    });
  };

  // ---------- Bài tập ----------
  const assignmentList = document.getElementById("assignment-list");
  let assignmentItems = [];

  const assignmentCard = (item, isManager) => {
    const done = !!item.done?.[student.username];
    const doneCount = Object.keys(item.done || {}).length;
    const link = safeHttpUrl(item.link);
    return `
      <div class="post-card" data-id="${item.id}">
        <div class="d-flex justify-content-between align-items-start gap-2">
          <div>
            <div class="fw-bold">${escapeHtml(item.title)}</div>
            <div class="small text-muted">${escapeHtml(item.authorName)} · ${formatDateTime(item.createdAt)}</div>
          </div>
          ${isManager ? '<div class="d-flex gap-2"><button class="btn btn-sm btn-outline-primary assignment-edit">Sửa</button><button class="btn btn-sm btn-outline-danger assignment-delete">Xóa</button></div>' : ""}
        </div>
        ${link ? `<a class="d-inline-block mt-2" href="${escapeHtml(link)}" target="_blank" rel="noopener">📎 Mở tài liệu</a>` : ""}
        <div class="form-check mt-3">
          <input class="form-check-input assignment-done" type="checkbox" id="done-${item.id}" ${done ? "checked" : ""} />
          <label class="form-check-label" for="done-${item.id}">Tôi đã làm bài này</label>
        </div>
        ${isManager ? `<div class="small text-muted mt-1">${doneCount} học sinh đã đánh dấu</div>` : ""}
      </div>`;
  };

  const setupAssignments = (isManager) => {
    DB.watchAssignments(code, (items) => {
      assignmentItems = items;
      assignmentList.innerHTML = items.length
        ? items.map((item) => assignmentCard(item, isManager)).join("")
        : '<p class="text-center text-muted">Chưa có bài tập nào.</p>';
    });

    assignmentList.addEventListener("change", async (event) => {
      if (!event.target.classList.contains("assignment-done")) return;
      const id = event.target.closest("[data-id]").dataset.id;
      try {
        await DB.setAssignmentDone(code, id, student.username, event.target.checked);
      } catch (error) {
        event.target.checked = !event.target.checked;
        alert(error.message);
      }
    });

    assignmentList.addEventListener("click", async (event) => {
      if (event.target.classList.contains("assignment-edit")) {
        const id = event.target.closest("[data-id]").dataset.id;
        const item = assignmentItems.find((entry) => entry.id === id);
        if (!item) return;
        const title = prompt("Tên bài tập:", item.title || "")?.trim();
        if (title === undefined) return;
        if (!title) return alert("Tên bài tập không được để trống.");
        const linkInput = prompt("Link Google Drive hoặc http/https (để trống nếu không có):", item.link || "");
        if (linkInput === null) return;
        const link = linkInput.trim();
        if (link && !safeHttpUrl(link)) return alert("Link phải bắt đầu bằng http:// hoặc https://");
        await DB.updateAssignment(code, id, { title, link: safeHttpUrl(link) }).catch((error) => alert(error.message));
        return;
      }

      if (!event.target.classList.contains("assignment-delete")) return;
      if (!confirm("Xóa bài tập này?")) return;
      const id = event.target.closest("[data-id]").dataset.id;
      await DB.deleteAssignment(code, id).catch((error) => alert(error.message));
    });

    if (!isManager) return;
    document.getElementById("assignment-submit").addEventListener("click", async () => {
      const titleBox = document.getElementById("assignment-title");
      const linkBox = document.getElementById("assignment-link");
      const title = titleBox.value.trim();
      const link = linkBox.value.trim();
      if (!title) return alert("Nhập tên bài tập.");
      if (link && !safeHttpUrl(link)) return alert("Link phải bắt đầu bằng http:// hoặc https://");
      try {
        await DB.addAssignment(code, {
          title,
          link: safeHttpUrl(link),
          authorName: student.name,
          authorUsername: student.username,
        });
        titleBox.value = "";
        linkBox.value = "";
      } catch (error) {
        alert("Không đăng được bài tập. Thử lại sau.");
      }
    });
  };

  // ---------- Chat lớp ----------
  const messagesBox = document.getElementById("chat-messages");
  const chatInput = document.getElementById("chat-input");

  const renderMessages = (messages) => {
    messagesBox.innerHTML = messages.length
      ? messages
          .map((message) => {
            const mine = message.authorUsername === student.username;
            return `
              <div class="mb-2 ${mine ? "text-end" : ""}">
                <div class="small text-muted">${escapeHtml(message.authorName)} · ${formatDateTime(message.createdAt)}</div>
                <span class="chat-bubble ${mine ? "mine" : ""}">${escapeHtml(message.content)}</span>
              </div>`;
          })
          .join("")
      : '<p class="text-center text-muted">Chưa có tin nhắn nào.</p>';
    messagesBox.scrollTop = messagesBox.scrollHeight;
  };

  const sendChat = async () => {
    const content = chatInput.value.trim();
    if (!content) return;
    chatInput.value = "";
    try {
      await DB.sendMessage(code, { content, authorName: student.name, authorUsername: student.username });
    } catch (error) {
      console.error(error);
      alert("Không gửi được tin nhắn. Thử lại sau.");
    }
  };

  const setupChat = () => {
    document.getElementById("chat-send").addEventListener("click", sendChat);
    chatInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") sendChat();
    });
    DB.watchMessages(code, renderMessages);
  };

  // ---------- Cài đặt: ảnh lớp (admin, giáo viên), giáo viên phụ trách (admin) ----------
  const setupSettings = (cls, members) => {
    const avatarInput = document.getElementById("settings-avatar");
    avatarInput.value = cls?.avatarUrl || "";
    document.getElementById("settings-avatar-save").addEventListener("click", async () => {
      const raw = avatarInput.value.trim();
      const url = toDirectImageUrl(raw);
      if (raw && !url) return alert("Link ảnh phải bắt đầu bằng http:// hoặc https://");
      try {
        await DB.updateClassSettings(code, { avatarUrl: url });
        renderHeader({ ...cls, avatarUrl: url }, members);
        alert("Đã lưu ảnh đại diện.");
      } catch (error) {
        alert("Không lưu được ảnh. Thử lại sau.");
      }
    });

    // Thời gian mở – đóng lớp: giáo viên và admin đều chỉnh được.
    const openInput = document.getElementById("settings-open-date");
    const closeInput = document.getElementById("settings-close-date");
    openInput.value = cls?.openDate || "";
    closeInput.value = cls?.closeDate || "";
    document.getElementById("settings-dates-save").addEventListener("click", async () => {
      const openDate = openInput.value;
      const closeDate = closeInput.value;
      if (openDate && closeDate && closeDate < openDate) return alert("Ngày đóng lớp phải sau hoặc bằng ngày mở lớp.");
      try {
        await DB.updateClassSettings(code, { openDate, closeDate });
        renderHeader({ ...cls, openDate, closeDate }, members);
        alert("Đã lưu thời gian lớp.");
      } catch (error) {
        alert("Không lưu được thời gian lớp. Thử lại sau.");
      }
    });

    if (!isAdminUser) return;
    const teacherSelect = document.getElementById("settings-teacher");
    members.forEach((member) => {
      const option = document.createElement("option");
      option.value = member.username;
      option.textContent = `${member.name} (${member.sbd})`;
      option.selected = member.username === cls?.teacher;
      teacherSelect.appendChild(option);
    });
    document.getElementById("settings-teacher-save").addEventListener("click", async () => {
      try {
        const picked = members.find((member) => member.username === teacherSelect.value);
        await DB.updateClassSettings(code, { teacher: teacherSelect.value, teacherName: picked?.name || "" });
        location.reload();
      } catch (error) {
        alert("Không lưu được giáo viên. Thử lại sau.");
      }
    });
  };

  // ---------- Danh sách lớp (admin, giáo viên) ----------
  const renderRoster = (students) => {
    const body = document.getElementById("roster-body");
    body.innerHTML = students.length
      ? students
          .map(
            (member, index) => `
              <tr>
                <td class="text-center">${index + 1}</td>
                <td class="fw-semibold">${escapeHtml(member.name)}</td>
                <td class="font-monospace">${escapeHtml(member.sbd)}</td>
                <td>${escapeHtml(member.username)}</td>
                <td>${escapeHtml(member.birthYear ?? "—")}</td>
                <td>${escapeHtml(member.school || "—")}</td>
                <td class="text-center"><button type="button" class="btn btn-sm btn-outline-danger roster-remove" data-username="${escapeHtml(member.username)}" data-name="${escapeHtml(member.name)}">Xóa khỏi lớp</button></td>
              </tr>`
          )
          .join("")
      : '<tr><td colspan="7" class="text-center text-muted py-3">Chưa có học sinh nào thuộc lớp này.</td></tr>';
  };

  // ---------- Khởi động ----------
  loadClassState()
    .then(({ cls, members }) => {
      const isManager = canManageClass(student, cls);
      // Học sinh trong lớp là các tài khoản khác giáo viên phụ trách.
      const students = members.filter((member) => member.username !== cls?.teacher);

      renderHeader(cls, members);
      setVisible("[data-admin-only]:not([data-panel])", isAdminUser);
      setVisible("[data-manager-only]:not([data-panel])", isManager);

      setupAnnouncements(isManager);
      setupAssignments(isManager);
      setupLessons({ code, student, isManager, container: document.getElementById("lesson-area") });
      setupClassExams({ code, student, isManager, container: document.getElementById("exam-area"), members: students });
      setupChat();
      // Bảng xếp hạng chỉ dành cho admin và giáo viên của lớp.
      if (isManager) {
        setupClassRanking({ code, container: document.getElementById("ranking-area"), isManager });
        renderRoster(students);
        document.getElementById("roster-body").addEventListener("click", async (event) => {
          const button = event.target.closest(".roster-remove");
          if (!button) return;
          const name = button.dataset.name;
          if (!confirm(`Xóa ${name} khỏi lớp này? Các lớp khác của học sinh vẫn được giữ.`)) return;
          button.disabled = true;
          try {
            await DB.removeStudentFromClass(button.dataset.username, code);
            location.reload();
          } catch (error) {
            console.error(error);
            alert(`Không xóa được học sinh: ${error.message}`);
            button.disabled = false;
          }
        });
        setupRosterAdd({
          code,
          container: document.getElementById("roster-add"),
          teacherUsername: cls?.teacher || "",
          // Tải lại trang để danh sách lớp, ranking và đề thi cùng cập nhật học sinh mới.
          onDone: () => location.reload(),
        });
        setupSettings(cls, members);
      }
    })
    .catch((error) => {
      console.error(error);
      document.getElementById("class-title").textContent = "Không tải được lớp";
    });
})();
