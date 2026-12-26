// Bảng xếp hạng: lấy các bài đã nộp, sắp theo điểm giảm dần.
(() => {
  const body = document.getElementById("ranking-body");

  const escapeHtml = (text) =>
    String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const renderRows = (submissions) => {
    if (!submissions.length) {
      body.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">Chưa có thí sinh nào hoàn thành bài nộp.</td></tr>';
      return;
    }
    body.innerHTML = submissions
      .map(
        (item, index) => `
          <tr class="${index === 0 ? "top-1" : ""}">
            <td class="text-center fw-bold">${index + 1}</td>
            <td class="text-primary fw-bold">${escapeHtml(item.name)}</td>
            <td>${escapeHtml(item.classCode || "—")}</td>
            <td class="font-monospace">${escapeHtml(item.sbd)}</td>
            <td>${escapeHtml(item.examTitle)}</td>
            <td class="text-center"><span class="badge bg-danger">${Number(item.score).toFixed(2)}</span></td>
          </tr>`
      )
      .join("");
  };

  DB.listSubmitted()
    .then(renderRows)
    .catch((error) => {
      console.error(error);
      body.innerHTML = '<tr><td colspan="6" class="text-center text-danger py-4">Không tải được bảng xếp hạng.</td></tr>';
    });
})();
