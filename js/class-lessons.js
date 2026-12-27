// Tab Buổi học của lớp. Giáo viên tạo buổi, thêm từng nội dung theo kiểu (chỉ chữ, chữ + link, link tài liệu, ảnh).
// Học sinh xem mỗi buổi dưới dạng bảng: STT | Nội dung | Tài liệu.
const LESSON_TYPES = {
  text: "Chỉ nội dung",
  text_link: "Nội dung + link",
  link: "Link tài liệu",
  image: "Ảnh (link)",
};

// Mỗi kiểu dùng những ô nhập nào.
const LESSON_FIELDS = {
  text: { text: true, link: false, label: false },
  text_link: { text: true, link: true, label: false },
  link: { text: false, link: true, label: true },
  image: { text: true, link: true, label: false },
};

// Bảng chỉ có hai cột: STT | Nội dung. Link (nếu có) nằm ngay dưới phần nội dung.
const renderLessonRow = (item, index) => {
  const stt = `<td class="text-center text-muted">${index + 1}</td>`;
  const text = escapeHtml(item.text);

  if (item.type === "link") {
    const url = safeHttpUrl(item.link);
    return `<tr>${stt}<td>
      <div class="fw-semibold">${escapeHtml(item.label || "Tài liệu")}</div>
      ${url ? `<a class="btn btn-sm btn-outline-primary rounded-pill mt-2" href="${escapeHtml(url)}" target="_blank" rel="noopener">📎 Mở tài liệu</a>` : ""}
    </td></tr>`;
  }

  if (item.type === "image") {
    const src = toDirectImageUrl(item.link);
    return `<tr>${stt}<td>
      ${text ? `<div style="white-space: pre-wrap">${text}</div>` : ""}
      ${src ? `<img class="lesson-image mt-2" src="${escapeHtml(src)}" alt="" referrerpolicy="no-referrer" />` : ""}
      ${src ? `<div class="mt-2"><a class="btn btn-sm btn-outline-primary rounded-pill" href="${escapeHtml(src)}" target="_blank" rel="noopener">🖼 Mở ảnh</a></div>` : ""}
    </td></tr>`;
  }

  if (item.type === "text_link") {
    const url = safeHttpUrl(item.link);
    return `<tr>${stt}<td>
      <div style="white-space: pre-wrap">${text}</div>
      ${url ? `<a class="btn btn-sm btn-outline-primary rounded-pill mt-2" href="${escapeHtml(url)}" target="_blank" rel="noopener">🔗 Mở link</a>` : ""}
    </td></tr>`;
  }

  return `<tr>${stt}<td style="white-space: pre-wrap">${text}</td></tr>`;
};

const renderLessonCard = (lesson, isManager) => {
  const rows = (lesson.items || []).map(renderLessonRow).join("") ||
    '<tr><td colspan="2" class="text-center text-muted">Buổi này chưa có nội dung.</td></tr>';
  return `
    <div class="section-card lesson-card" data-id="${lesson.id}">
      <div class="d-flex justify-content-between align-items-center mb-2">
        <div>
          <span class="lesson-badge">Buổi ${lesson.number}</span>
          <span class="fw-bold fs-5 ms-2">${escapeHtml(lesson.title)}</span>
        </div>
        ${isManager ? '<div class="d-flex gap-2"><button class="btn btn-sm btn-outline-primary lesson-edit">Sửa buổi</button><button class="btn btn-sm btn-outline-danger lesson-delete">Xóa buổi</button></div>' : ""}
      </div>
      <div class="table-responsive">
        <table class="lesson-table">
          <thead><tr><th class="text-center" style="width: 70px">STT</th><th>Nội dung</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
};

// Gọi khi vào trang lớp. container là phần tử của tab Buổi học.
const setupLessons = ({ code, student, isManager, container }) => {
  let lessons = [];
  let pendingItems = [];
  // Id buổi đang sửa; null nghĩa là đang tạo buổi mới.
  let editingId = null;

  const composer = isManager
    ? `
      <div class="section-card" data-lesson-composer>
        <h2 class="h6 fw-bold">Tạo buổi học mới</h2>
        <div class="row g-2 mb-3">
          <div class="col-sm-3">
            <label class="form-label small text-muted mb-1">Buổi số</label>
            <input type="number" min="1" class="form-control" id="lesson-number" />
          </div>
          <div class="col-sm-9">
            <label class="form-label small text-muted mb-1">Tên nội dung buổi số</label>
            <input type="text" class="form-control" id="lesson-title" placeholder="Ví dụ: Dao động điều hòa" />
          </div>
        </div>

        <div class="border rounded-3 p-3 mb-3 bg-light">
          <div class="row g-2">
            <div class="col-sm-4">
              <label class="form-label small text-muted mb-1">Kiểu nội dung</label>
              <select class="form-select" id="item-type">
                ${Object.entries(LESSON_TYPES).map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}
              </select>
            </div>
            <div class="col-sm-8" data-field="label" hidden>
              <label class="form-label small text-muted mb-1">Tên tài liệu</label>
              <input type="text" class="form-control" id="item-label" placeholder="Ví dụ: Slide bài giảng" />
            </div>
            <div class="col-12" data-field="text" hidden>
              <label class="form-label small text-muted mb-1" id="item-text-label">Nội dung</label>
              <textarea class="form-control" id="item-text" rows="2"></textarea>
            </div>
            <div class="col-12" data-field="link" hidden>
              <label class="form-label small text-muted mb-1" id="item-link-label">Link (Google Drive hoặc http/https)</label>
              <input type="text" class="form-control" id="item-link" placeholder="https://..." />
            </div>
          </div>
          <div class="text-end mt-2">
            <button class="btn btn-sm btn-outline-secondary" id="item-add">+ Thêm nội dung</button>
          </div>
        </div>

        <div id="pending-items" class="mb-3"></div>
        <div class="text-end d-flex justify-content-end gap-2">
          <button class="btn btn-outline-secondary" id="lesson-cancel" hidden>Hủy sửa</button>
          <button class="btn btn-vni fw-bold" id="lesson-save">Lưu buổi học</button>
        </div>
      </div>`
    : "";

  container.innerHTML = `${composer}<div id="lesson-list"></div>`;
  const listBox = container.querySelector("#lesson-list");

  const renderLessons = () => {
    listBox.innerHTML = lessons.length
      ? lessons.map((lesson) => renderLessonCard(lesson, isManager)).join("")
      : '<p class="text-center text-muted">Chưa có buổi học nào.</p>';
  };

  const nextNumber = () => (lessons.length ? Math.max(...lessons.map((l) => l.number || 0)) + 1 : 1);

  // ---------- Soạn buổi (chỉ giáo viên / admin) ----------
  if (isManager) {
    const typeSelect = container.querySelector("#item-type");

    // Chỉ hiện ô nhập đúng với kiểu đang chọn.
    const applyFieldVisibility = () => {
      const fields = LESSON_FIELDS[typeSelect.value];
      container.querySelector('[data-field="text"]').hidden = !fields.text;
      container.querySelector('[data-field="link"]').hidden = !fields.link;
      container.querySelector('[data-field="label"]').hidden = !fields.label;
      container.querySelector("#item-text-label").textContent =
        typeSelect.value === "image" ? "Chú thích ảnh (không bắt buộc)" : "Nội dung";
      container.querySelector("#item-link-label").textContent =
        typeSelect.value === "image" ? "Link ảnh (http/https hoặc Google Drive)" : "Link (Google Drive hoặc http/https)";
    };

    const renderPending = () => {
      const box = container.querySelector("#pending-items");
      box.innerHTML = pendingItems.length
        ? `<div class="small text-muted mb-1">Nội dung sẽ lưu vào buổi (${pendingItems.length}):</div>` +
          pendingItems
            .map(
              (item, index) => `
                <div class="d-flex justify-content-between align-items-center border rounded-3 px-3 py-2 mb-2 bg-white">
                  <span><span class="badge bg-secondary me-2">${LESSON_TYPES[item.type]}</span>${escapeHtml(item.label || item.text || item.link)}</span>
                  <button class="btn btn-sm btn-link text-danger p-0 pending-remove" data-index="${index}">Bỏ</button>
                </div>`
            )
            .join("")
        : "";
    };

    typeSelect.addEventListener("change", applyFieldVisibility);
    applyFieldVisibility();

    container.querySelector("#item-add").addEventListener("click", () => {
      const type = typeSelect.value;
      const fields = LESSON_FIELDS[type];
      const text = container.querySelector("#item-text").value.trim();
      const link = container.querySelector("#item-link").value.trim();
      const label = container.querySelector("#item-label").value.trim();

      if (fields.text && !fields.link && !text) return alert("Nhập nội dung.");
      if (fields.link && !fields.text && !link) return alert("Nhập link tài liệu.");
      if (fields.label && !label) return alert("Nhập tên tài liệu.");
      if (fields.link && link && !toDirectImageUrl(link)) return alert("Link phải bắt đầu bằng http:// hoặc https://");

      pendingItems.push({
        type,
        text: fields.text ? text : "",
        label: fields.label ? label : "",
        link: fields.link ? (type === "image" ? toDirectImageUrl(link) : safeHttpUrl(link)) : "",
      });
      container.querySelector("#item-text").value = "";
      container.querySelector("#item-link").value = "";
      container.querySelector("#item-label").value = "";
      renderPending();
    });

    container.querySelector("#pending-items").addEventListener("click", (event) => {
      const button = event.target.closest(".pending-remove");
      if (!button) return;
      pendingItems.splice(Number(button.dataset.index), 1);
      renderPending();
    });

    const numberBox = () => container.querySelector("#lesson-number");
    const titleBox = () => container.querySelector("#lesson-title");
    const saveButton = () => container.querySelector("#lesson-save");
    const cancelButton = () => container.querySelector("#lesson-cancel");

    // Đưa form về trạng thái tạo buổi mới.
    const resetComposer = () => {
      editingId = null;
      pendingItems = [];
      titleBox().value = "";
      renderPending();
      numberBox().value = nextNumber();
      saveButton().textContent = "Lưu buổi học";
      cancelButton().hidden = true;
    };

    // Nạp buổi đang chọn vào form để sửa.
    const startEditing = (lesson) => {
      editingId = lesson.id;
      pendingItems = (lesson.items || []).map((item) => ({ ...item }));
      numberBox().value = lesson.number ?? "";
      titleBox().value = lesson.title || "";
      renderPending();
      saveButton().textContent = "Cập nhật buổi học";
      cancelButton().hidden = false;
      container.querySelector("[data-lesson-composer]").scrollIntoView({ behavior: "smooth", block: "start" });
    };

    cancelButton().addEventListener("click", resetComposer);

    saveButton().addEventListener("click", async () => {
      const number = Number(numberBox().value);
      const title = titleBox().value.trim();
      if (!Number.isInteger(number) || number < 1) return alert("Buổi số phải là số nguyên từ 1 trở lên.");
      if (!title) return alert("Nhập tên nội dung buổi học.");
      if (!pendingItems.length) return alert("Thêm ít nhất một nội dung cho buổi học.");
      const duplicate = lessons.some((lesson) => lesson.number === number && lesson.id !== editingId);
      if (duplicate) return alert(`Đã có buổi số ${number}.`);

      try {
        if (editingId) {
          await DB.updateLesson(code, editingId, { number, title, items: pendingItems });
          alert("Đã cập nhật buổi học.");
          resetComposer();
          return;
        }
        await DB.addLesson(code, { number, title, items: pendingItems, authorName: student.name });
        resetComposer();
      } catch (error) {
        alert("Không lưu được buổi học. Thử lại sau.");
      }
    });

    listBox.addEventListener("click", async (event) => {
      const editButton = event.target.closest(".lesson-edit");
      if (editButton) {
        const lesson = lessons.find((item) => item.id === editButton.closest("[data-id]").dataset.id);
        if (lesson) startEditing(lesson);
        return;
      }

      const button = event.target.closest(".lesson-delete");
      if (!button) return;
      if (!confirm("Xóa buổi học này và toàn bộ nội dung trong buổi?")) return;
      const id = button.closest("[data-id]").dataset.id;
      if (id === editingId) resetComposer();
      await DB.deleteLesson(code, id).catch((error) => alert(error.message));
    });
  }

  DB.watchLessons(code, (items) => {
    lessons = items;
    renderLessons();
    if (isManager) {
      const numberBox = container.querySelector("#lesson-number");
      if (numberBox && !numberBox.value) numberBox.value = nextNumber();
    }
  });
};
