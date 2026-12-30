// Mục thêm học sinh vào lớp (admin, giáo viên). Chỉ hiện học sinh chưa thuộc lớp này.
// Mỗi học sinh chỉ thuộc một lớp nên thêm vào lớp này sẽ chuyển họ khỏi lớp cũ.
const setupRosterAdd = async ({ code, container, teacherUsername, onDone }) => {
  container.innerHTML = `
    <div class="d-flex flex-wrap gap-2 align-items-center mb-2">
      <input type="search" class="form-control" id="roster-search" placeholder="Tìm theo tên, SBD hoặc tên tài khoản" style="max-width: 360px" />
      <button type="button" class="btn btn-sm btn-link p-0" id="roster-toggle">Chọn tất cả</button>
    </div>
    <div id="roster-candidates" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:4px;max-height:300px;overflow:auto;border:1px solid var(--vni-border);border-radius:10px;padding:8px">
      <p class="text-muted small mb-0">Đang tải danh sách học sinh...</p>
    </div>
    <div class="text-end mt-3">
      <button type="button" class="btn btn-vni fw-bold" id="roster-add-button" disabled>Thêm vào lớp</button>
    </div>`;

  const search = container.querySelector("#roster-search");
  const candidatesBox = container.querySelector("#roster-candidates");
  const addButton = container.querySelector("#roster-add-button");
  const toggleButton = container.querySelector("#roster-toggle");

  let candidates = [];

  const matches = (student, query) => {
    if (!query) return true;
    const text = `${student.name} ${student.sbd} ${student.username}`.toLowerCase();
    return text.includes(query);
  };

  const selectedBoxes = () => [...candidatesBox.querySelectorAll(".roster-pick:checked")];

  const updateButtons = () => {
    addButton.disabled = selectedBoxes().length === 0;
    const visibleBoxes = [...candidatesBox.querySelectorAll(".roster-pick")];
    toggleButton.textContent = visibleBoxes.length && visibleBoxes.every((box) => box.checked)
      ? "Bỏ chọn tất cả"
      : "Chọn tất cả";
  };

  const render = () => {
    const query = search.value.trim().toLowerCase();
    const visible = candidates.filter((student) => matches(student, query));
    candidatesBox.innerHTML = visible.length
      ? visible
          .map(
            (student) => `
              <label style="display:flex;gap:8px;align-items:center;font-size:14px;padding:4px 6px;border-radius:8px;cursor:pointer">
                <input type="checkbox" class="roster-pick" value="${escapeHtml(student.username)}" />
                <span>
                  ${escapeHtml(student.name)} <span class="text-muted">(SBD ${escapeHtml(student.sbd)})</span>
                  ${studentClassCodes(student).length ? `<br><span class="small text-muted">Đang học: ${escapeHtml(studentClassCodes(student).join(", "))}</span>` : '<br><span class="small text-muted">Chưa vào lớp nào</span>'}
                </span>
              </label>`
          )
          .join("")
      : '<p class="text-muted small mb-0">Không có học sinh phù hợp.</p>';
    updateButtons();
  };

  try {
    const all = await DB.listStudents();
    // Bỏ qua học sinh đã ở lớp này và tài khoản giáo viên phụ trách.
    candidates = all.filter((student) => !studentClassCodes(student).includes(code) && student.username !== teacherUsername);
    render();
  } catch (error) {
    console.error(error);
    candidatesBox.innerHTML = '<p class="text-danger small mb-0">Không tải được danh sách học sinh.</p>';
  }

  search.addEventListener("input", debounce(render));

  candidatesBox.addEventListener("change", updateButtons);

  toggleButton.addEventListener("click", () => {
    const boxes = [...candidatesBox.querySelectorAll(".roster-pick")];
    const allChecked = boxes.length > 0 && boxes.every((box) => box.checked);
    boxes.forEach((box) => { box.checked = !allChecked; });
    updateButtons();
  });

  addButton.addEventListener("click", async () => {
    const usernames = selectedBoxes().map((box) => box.value);
    if (!usernames.length) return;

    if (!confirm(`Thêm ${usernames.length} học sinh vào lớp ${code}? Lớp khác họ đang học vẫn được giữ.`)) return;

    addButton.disabled = true;
    try {
      await DB.addStudentsToClass(usernames, code);
      alert(`Đã thêm ${usernames.length} học sinh vào lớp.`);
      if (onDone) onDone();
    } catch (error) {
      console.error(error);
      alert(`Không thêm được học sinh: ${error.message}`);
      updateButtons();
    }
  });
};
