// Tab Bài kiểm tra của lớp. Giáo viên tạo và sửa đề chỉ dành cho học sinh trong lớp.
// Đề được lưu vào collection exams với classCode và danh sách SBD của lớp tại thời điểm tạo.
// Học sinh làm đề ở trang Kiểm tra như bình thường.
const toDrivePreviewUrl = (link) => {
  const text = String(link ?? "").trim();
  if (!text) return "";
  const match = text.match(/\/d\/([a-zA-Z0-9_-]+)/) || text.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (!match) throw new Error("Link Google Drive không hợp lệ. Hãy dán link dạng https://drive.google.com/file/d/...");
  return `https://drive.google.com/file/d/${match[1]}/preview`;
};

// Ô hạn nộp và tùy chọn nộp muộn, dùng chung cho form tạo và form sửa.
const closeFieldsHtml = (prefix, exam) => `
  <div class="row g-2 mb-2">
    <div class="col-sm-6">
      <label class="small fw-bold">Hạn nộp (để trống = không giới hạn)</label>
      <input type="datetime-local" class="form-control" id="${prefix}-close" value="${closeAtToInput(examCloseAt(exam))}" />
    </div>
    <div class="col-sm-6 d-flex align-items-end">
      <div class="form-check mb-2">
        <input class="form-check-input" type="checkbox" id="${prefix}-late" ${examLateAllowed(exam) ? "checked" : ""} />
        <label class="form-check-label small" for="${prefix}-late">Cho phép nộp muộn (đánh dấu "Nộp muộn")</label>
      </div>
    </div>
  </div>`;

// Một dòng chọn học sinh (checkbox kèm tên và SBD), mặc định được chọn.
const memberPickHtml = (member, className) => `
  <label style="display:flex;gap:8px;align-items:center;font-size:14px;padding:4px 6px;border-radius:8px;cursor:pointer">
    <input type="checkbox" class="${className}" value="${escapeHtml(member.sbd)}" checked />
    <span>${escapeHtml(member.name || member.username || "")} <span class="text-muted">(SBD ${escapeHtml(member.sbd)})</span></span>
  </label>`;

const clampDuration = (value) => Math.min(300, Math.max(1, Math.round(Number(value)) || 90));

// members: học sinh của lớp (đã loại giáo viên).
const setupClassExams = ({ code, student, isManager, container, members }) => {
  const memberSbds = new Set(members.map((member) => member.sbd));
  let exams = [];

  const composer = isManager
    ? `
      <div class="section-card">
        <h2 class="h6 fw-bold">Tạo bài kiểm tra cho lớp</h2>
        <div class="row g-2 mb-2">
          <div class="col-sm-8">
            <input type="text" class="form-control" id="cx-title" placeholder="Tên bài kiểm tra" />
          </div>
          <div class="col-sm-4">
            <input type="number" min="1" max="300" class="form-control" id="cx-duration" value="90" title="Thời gian làm bài (phút)" />
          </div>
          <div class="col-sm-6">
            <input type="text" class="form-control" id="cx-password" placeholder="Mật khẩu đề (không bắt buộc)" />
          </div>
          <div class="col-sm-6">
            <input type="text" class="form-control" id="cx-pdf" placeholder="Link Google Drive của đề PDF (không bắt buộc)" />
          </div>
        </div>
        <div class="small text-muted mb-1">Đáp án đúng:</div>
        <div class="row g-2 mb-3">
          <div class="col-md-4"><div class="key-grid" id="cx-p1"></div></div>
          <div class="col-md-4"><div class="key-grid two-col" id="cx-p2"></div></div>
          <div class="col-md-4"><div class="key-grid" id="cx-p3"></div></div>
        </div>
        ${closeFieldsHtml("cx", {})}
        <div class="d-flex justify-content-between align-items-center mt-2 mb-1">
          <div class="small fw-bold">Học sinh được làm bài này <span class="text-muted fw-normal">(bỏ chọn để cấm, họ sẽ không thấy bài)</span></div>
          <button type="button" class="btn btn-sm btn-link p-0" id="cx-c-toggle">Bỏ chọn tất cả</button>
        </div>
        <div id="cx-c-members" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:4px;max-height:220px;overflow:auto;border:1px solid var(--vni-border);border-radius:10px;padding:8px">
          ${members.length ? members.map((member) => memberPickHtml(member, "cx-c-member")).join("") : '<p class="text-muted small mb-0">Lớp chưa có học sinh.</p>'}
        </div>
        <div class="text-end">
          <button class="btn btn-vni fw-bold" id="cx-save">Tạo bài kiểm tra</button>
        </div>
      </div>`
    : "";

  const isAdminUser = student.role === ROLE_ADMIN;

  // Chỉ admin: gắn đề đã tạo sẵn ngoài lớp vào lớp này.
  const attachSection = isManager && isAdminUser
    ? `
      <div class="section-card">
        <h2 class="h6 fw-bold">Thêm đề có sẵn vào lớp</h2>
        <p class="small text-muted mb-2">Chọn đề đã tạo ngoài lớp để hiện trong tab này. Học sinh trong lớp sẽ được thêm vào danh sách làm đề (nếu đề đang giới hạn SBD).</p>
        <div id="cx-attach-list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:4px;max-height:260px;overflow:auto;border:1px solid var(--vni-border);border-radius:10px;padding:8px"></div>
        <div class="text-end mt-2">
          <button class="btn btn-vni fw-bold" id="cx-attach-save" disabled>Thêm vào lớp</button>
        </div>
      </div>`
    : "";

  const managerHeader = isManager
    ? '<h2 class="h6 fw-bold mt-3 mb-2">Quản lý đề thi của lớp</h2><p class="small text-muted mb-2">Bấm "Sửa đề" để đổi link PDF, thời gian, mật khẩu hoặc danh sách học sinh được làm đề.</p>'
    : "";
  container.innerHTML = `${composer}${attachSection}${managerHeader}<div id="cx-list"></div>`;
  const listBox = container.querySelector("#cx-list");

  const renderExam = (exam) => `
    <div class="exam-card">
      <div>
        <div class="fw-bold">${escapeHtml(exam.title)}</div>
        <div class="small text-muted">Mã đề ${escapeHtml(exam.id)} · ${exam.durationMinutes ?? 90} phút · ${(exam.allowedSbds || []).length} học sinh${exam.closeAt ? ` · Hạn nộp: ${closeAtText(exam.closeAt)}${examLateAllowed(exam) ? "" : " (không nộp muộn)"}` : ""}</div>
      </div>
      <div class="d-flex gap-2">
        <a class="btn btn-sm btn-outline-primary rounded-pill" href="home.html">Vào Kiểm tra</a>
        ${isManager ? `<button class="btn btn-sm btn-outline-secondary rounded-pill cx-edit" data-id="${escapeHtml(exam.id)}">Sửa đề</button>` : ""}
        ${isAdminUser && isManager ? `<button class="btn btn-sm btn-outline-secondary rounded-pill cx-detach" data-id="${escapeHtml(exam.id)}">Gỡ khỏi lớp</button>` : ""}
        ${isManager ? `<button class="btn btn-sm btn-outline-danger cx-delete" data-id="${escapeHtml(exam.id)}">Xóa</button>` : ""}
      </div>
    </div>`;

  const loadExams = async () => {
    const all = await DB.listClassExams(code);
    exams = isManager ? all : all.filter((exam) => !exam.allowedSbds?.length || exam.allowedSbds.includes(student.sbd));
    listBox.innerHTML = exams.length
      ? exams.map(renderExam).join("")
      : '<p class="text-center text-muted">Lớp chưa có bài kiểm tra nào.</p>';
  };

  // Đề chưa thuộc lớp này, để admin chọn gắn vào.
  const loadAttachable = async () => {
    const attachBox = container.querySelector("#cx-attach-list");
    const saveButton = container.querySelector("#cx-attach-save");
    const all = await DB.listExams();
    const candidates = all
      .filter((exam) => !examClassCodes(exam).includes(code))
      .sort((a, b) => Number(b.id) - Number(a.id));
    attachBox.innerHTML = candidates.length
      ? candidates
          .map(
            (exam) => `
              <label style="display:flex;gap:8px;align-items:center;font-size:14px;padding:4px 6px;border-radius:8px;cursor:pointer">
                <input type="checkbox" class="cx-attach-pick" value="${escapeHtml(exam.id)}" />
                <span>${escapeHtml(exam.title)} <span class="text-muted">(mã đề ${escapeHtml(exam.id)})</span></span>
              </label>`
          )
          .join("")
      : '<p class="text-muted small mb-0">Không có đề nào để thêm.</p>';
    saveButton.disabled = true;
  };

  // Hộp thoại sửa đề: tên, thời gian, mật khẩu, link PDF và danh sách học sinh được làm đề.
  const memberRows = (allowed) => members.map((member) => {
    const checked = allowed.includes(member.sbd) ? "checked" : "";
    return `
      <label style="display:flex;gap:8px;align-items:center;font-size:14px;padding:4px 6px;border-radius:8px;cursor:pointer">
        <input type="checkbox" class="cx-member" value="${escapeHtml(member.sbd)}" ${checked} />
        <span>${escapeHtml(member.name || member.username || "")} <span class="text-muted">(SBD ${escapeHtml(member.sbd)})</span></span>
      </label>`;
  }).join("");

  const openEdit = (exam) => {
    const allowed = exam.allowedSbds || [];
    const outsiders = allowed.filter((sbd) => !memberSbds.has(sbd));
    const pdfValue = exam.pdfUrl ? exam.pdfUrl.replace(/\/preview$/, "") : "";

    const modal = document.createElement("div");
    modal.id = "cx-edit-modal";
    modal.style.cssText = "position:fixed;inset:0;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;z-index:1050;padding:16px";
    modal.innerHTML = `
      <div style="background:var(--vni-surface);border-radius:16px;padding:20px;max-width:640px;width:100%;max-height:90vh;overflow:auto">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h2 class="h5 fw-bold mb-0">Sửa bài kiểm tra</h2>
          <button type="button" class="btn-close" data-close aria-label="Đóng"></button>
        </div>
        <div class="row g-2 mb-2">
          <div class="col-sm-8">
            <input type="text" class="form-control" id="cx-e-title" value="${escapeHtml(exam.title)}" placeholder="Tên bài kiểm tra" />
          </div>
          <div class="col-sm-4">
            <input type="number" min="1" max="300" class="form-control" id="cx-e-duration" value="${exam.durationMinutes ?? 90}" title="Thời gian làm bài (phút)" />
          </div>
          <div class="col-sm-6">
            <input type="text" class="form-control" id="cx-e-password" value="${escapeHtml(exam.examPassword || "")}" placeholder="Mật khẩu đề (không bắt buộc)" />
          </div>
          <div class="col-sm-6">
            <input type="text" class="form-control" id="cx-e-pdf" value="${escapeHtml(pdfValue)}" placeholder="Link Google Drive của đề PDF (không bắt buộc)" />
          </div>
        </div>
        ${closeFieldsHtml("cx-e", exam)}
        <div class="d-flex justify-content-between align-items-center mt-3 mb-1">
          <div class="small fw-bold">Học sinh được làm đề</div>
          <button type="button" class="btn btn-sm btn-link p-0" id="cx-e-toggle">Chọn tất cả</button>
        </div>
        <div id="cx-e-members" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:4px;max-height:260px;overflow:auto;border:1px solid var(--vni-border);border-radius:10px;padding:8px">
          ${members.length ? memberRows(allowed) : '<p class="text-muted small mb-0">Lớp chưa có học sinh.</p>'}
        </div>
        ${outsiders.length ? `<div class="small text-muted mt-2">Giữ nguyên ${outsiders.length} SBD ngoài danh sách lớp.</div>` : ""}
        <div class="text-end mt-3 d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-outline-secondary" data-close>Hủy</button>
          <button type="button" class="btn btn-vni fw-bold" id="cx-e-save">Lưu</button>
        </div>
      </div>`;

    const close = () => modal.remove();
    const toggleButton = modal.querySelector("#cx-e-toggle");
    const memberBoxes = () => [...modal.querySelectorAll(".cx-member")];

    modal.addEventListener("click", (event) => {
      if (event.target === modal || event.target.closest("[data-close]")) close();
    });

    toggleButton.addEventListener("click", () => {
      const boxes = memberBoxes();
      const allChecked = boxes.every((box) => box.checked);
      boxes.forEach((box) => { box.checked = !allChecked; });
      toggleButton.textContent = allChecked ? "Chọn tất cả" : "Bỏ chọn tất cả";
    });

    modal.querySelector("#cx-e-save").addEventListener("click", async () => {
      const title = modal.querySelector("#cx-e-title").value.trim();
      if (!title) return alert("Nhập tên bài kiểm tra.");

      try {
        const selected = memberBoxes().filter((box) => box.checked).map((box) => box.value);
        if (![...outsiders, ...selected].length) return alert("Chọn ít nhất 1 học sinh được làm bài.");
        await DB.updateExamSettings(exam.id, {
          title,
          pdfUrl: toDrivePreviewUrl(modal.querySelector("#cx-e-pdf").value) || null,
          examPassword: modal.querySelector("#cx-e-password").value.trim(),
          durationMinutes: clampDuration(modal.querySelector("#cx-e-duration").value),
          closeAt: closeAtFromInput(modal.querySelector("#cx-e-close").value),
          lateAllowed: modal.querySelector("#cx-e-late").checked,
          allowedSbds: [...outsiders, ...selected],
        });
        close();
        await loadExams();
      } catch (error) {
        console.error(error);
        alert(`Không lưu được bài kiểm tra: ${error.message}`);
      }
    });

    document.body.appendChild(modal);
  };

  if (isManager) {
    buildAnswerKeyGrid("cx");

    const composerBoxes = () => [...container.querySelectorAll(".cx-c-member")];
    container.querySelector("#cx-c-toggle").addEventListener("click", (event) => {
      const boxes = composerBoxes();
      const allChecked = boxes.every((box) => box.checked);
      boxes.forEach((box) => { box.checked = !allChecked; });
      event.currentTarget.textContent = allChecked ? "Chọn tất cả" : "Bỏ chọn tất cả";
    });

    container.querySelector("#cx-save").addEventListener("click", async () => {
      const title = container.querySelector("#cx-title").value.trim();
      if (!title) return alert("Nhập tên bài kiểm tra.");
      if (!members.length) return alert("Lớp chưa có học sinh nào để giao đề.");
      const picked = [...container.querySelectorAll(".cx-c-member:checked")].map((box) => box.value);
      // Đề không có ai được làm sẽ bị hiểu là mở cho tất cả, nên chặn trước.
      if (!picked.length) return alert("Chọn ít nhất 1 học sinh được làm bài.");

      try {
        const exam = {
          title,
          pdfUrl: toDrivePreviewUrl(container.querySelector("#cx-pdf").value) || null,
          examPassword: container.querySelector("#cx-password").value.trim(),
          allowedSbds: picked,
          durationMinutes: clampDuration(container.querySelector("#cx-duration").value),
          closeAt: closeAtFromInput(container.querySelector("#cx-close").value),
          lateAllowed: container.querySelector("#cx-late").checked,
          answerKey: readAnswerKeyGrid("cx"),
          classCode: code,
          createdBy: student.name,
        };
        const examId = await DB.nextExamId();
        await DB.saveExam(examId, exam);
        container.querySelector("#cx-title").value = "";
        container.querySelector("#cx-pdf").value = "";
        container.querySelector("#cx-password").value = "";
        await loadExams();
        alert(`Đã tạo bài kiểm tra (mã đề ${examId}) cho ${picked.length} học sinh.`);
      } catch (error) {
        console.error(error);
        alert(`Không tạo được bài kiểm tra: ${error.message}`);
      }
    });

    listBox.addEventListener("click", async (event) => {
      const editButton = event.target.closest(".cx-edit");
      if (editButton) {
        const exam = exams.find((item) => item.id === editButton.dataset.id);
        if (exam) openEdit(exam);
        return;
      }

      const deleteButton = event.target.closest(".cx-delete");
      if (!deleteButton) return;
      if (!confirm("Xóa bài kiểm tra này? Bài làm của học sinh vẫn được giữ.")) return;
      await DB.deleteExam(deleteButton.dataset.id).catch((error) => alert(error.message));
      await loadExams();
    });
  }

  if (isManager && isAdminUser) {
    const attachBox = container.querySelector("#cx-attach-list");
    const attachSave = container.querySelector("#cx-attach-save");

    attachBox.addEventListener("change", () => {
      attachSave.disabled = !attachBox.querySelector(".cx-attach-pick:checked");
    });

    attachSave.addEventListener("click", async () => {
      const ids = [...attachBox.querySelectorAll(".cx-attach-pick:checked")].map((box) => box.value);
      if (!ids.length) return;
      if (!confirm(`Thêm ${ids.length} đề vào lớp ${code}?`)) return;
      attachSave.disabled = true;
      try {
        await DB.addExamsToClass(ids, code, members.map((member) => member.sbd));
        await loadExams();
        await loadAttachable();
      } catch (error) {
        console.error(error);
        alert(`Không thêm được đề: ${error.message}`);
        attachSave.disabled = false;
      }
    });

    listBox.addEventListener("click", async (event) => {
      const button = event.target.closest(".cx-detach");
      if (!button) return;
      if (!confirm("Gỡ đề này khỏi lớp? Đề vẫn được giữ ở trang Kiểm tra.")) return;
      try {
        await DB.removeExamFromClass(button.dataset.id, code);
        await loadExams();
        await loadAttachable();
      } catch (error) {
        alert(`Không gỡ được đề: ${error.message}`);
      }
    });

    loadAttachable().catch((error) => console.error(error));
  }

  loadExams().catch((error) => {
    console.error(error);
    listBox.innerHTML = '<p class="text-center text-danger">Không tải được bài kiểm tra.</p>';
  });
};
