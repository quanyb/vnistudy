// Admin cấu hình đếm ngược kỳ thi trên trang chủ (lưu ở settings/home).
// Mỗi dòng: chọn loại kỳ thi, chọn ngày thi, chọn kiểu màu.
(() => {
  const session = getStudentSession();
  if (session?.role !== ROLE_ADMIN) return;

  const EXAM_TYPES = ["TSA", "ĐGNL", "THPT"];
  const THEMES = [
    { id: "red", label: "Hồng đỏ" },
    { id: "blue", label: "Xanh dương" },
    { id: "orange", label: "Cam vàng" },
    { id: "purple", label: "Tím neon" },
    { id: "green", label: "Xanh lá" },
    { id: "navy", label: "Xanh đêm" },
  ];

  const rowsBox = document.getElementById("home-countdown-rows");
  let rows = [];

  const rowHtml = (row, index) => `
    <div class="countdown-editor-row" data-index="${index}">
      <select class="form-select cd-type" style="max-width: 150px">
        ${EXAM_TYPES.map((type) => `<option value="${type}" ${type === row.title ? "selected" : ""}>${type}</option>`).join("")}
      </select>
      <input type="date" class="form-control cd-date" style="max-width: 180px" value="${row.date || ""}" />
      <div class="theme-picker">
        ${THEMES.map(
          (theme) => `
            <button type="button" class="theme-swatch theme-${theme.id} ${theme.id === row.theme ? "selected" : ""}"
              data-theme="${theme.id}" title="${theme.label}"></button>`
        ).join("")}
      </div>
      <button type="button" class="btn btn-sm btn-outline-danger cd-remove">Xóa</button>
    </div>`;

  // Vẽ lại danh sách từ mảng rows. Lưu giá trị đang nhập trước khi vẽ lại.
  const render = () => {
    rowsBox.innerHTML = rows.length
      ? rows.map(rowHtml).join("")
      : '<p class="text-muted small mb-2">Chưa có kỳ thi nào. Bấm "+ Thêm kỳ thi".</p>';
  };

  const readRowsFromDom = () =>
    [...rowsBox.querySelectorAll(".countdown-editor-row")].map((element) => ({
      title: element.querySelector(".cd-type").value,
      date: element.querySelector(".cd-date").value,
      theme: element.querySelector(".theme-swatch.selected")?.dataset.theme || "red",
    }));

  rowsBox.addEventListener("click", (event) => {
    const swatch = event.target.closest(".theme-swatch");
    if (swatch) {
      const element = swatch.closest(".countdown-editor-row");
      element.querySelectorAll(".theme-swatch").forEach((item) => item.classList.remove("selected"));
      swatch.classList.add("selected");
      return;
    }
    const remove = event.target.closest(".cd-remove");
    if (remove) {
      rows = readRowsFromDom();
      rows.splice(Number(remove.closest(".countdown-editor-row").dataset.index), 1);
      render();
    }
  });

  document.getElementById("home-countdown-add").addEventListener("click", () => {
    rows = readRowsFromDom();
    rows.push({ title: EXAM_TYPES[0], date: "", theme: THEMES[rows.length % THEMES.length].id });
    render();
  });

  document.getElementById("home-countdowns-save").addEventListener("click", async () => {
    const current = readRowsFromDom();
    const missingDate = current.findIndex((row) => !row.date);
    if (missingDate !== -1) return alert(`Kỳ thi dòng ${missingDate + 1} chưa chọn ngày thi.`);
    try {
      await DB.saveHomeSettings({ countdowns: current });
      rows = current;
      alert("Đã lưu đếm ngược kỳ thi.");
    } catch (error) {
      alert("Không lưu được. Thử lại sau.");
    }
  });

  DB.getHomeSettings()
    .then((settings) => {
      rows = settings?.countdowns || [];
      render();
    })
    .catch((error) => {
      console.error(error);
      render();
    });
})();
