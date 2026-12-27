// Nội dung trang chủ công khai: đếm ngược kỳ thi (admin cấu hình) và thông báo của admin (lấy từ bảng tin).
(() => {
  const countdownBox = document.getElementById("countdown-list");
  const announcementBox = document.getElementById("admin-announcements");
  const MAX_ANNOUNCEMENTS = 5;
  const THEMES = ["red", "blue", "orange", "purple", "green", "navy"];

  // ---------- Đếm ngược ----------
  let countdowns = [];

  const countdownCard = (item) => `
    <div class="countdown-card theme-${THEMES.includes(item.theme) ? item.theme : "red"}" data-date="${escapeHtml(item.date)}">
      <div class="countdown-name">${escapeHtml(item.title)}</div>
      <div class="countdown-boxes">
        <div class="cd-box"><b data-unit="days">--</b><span>Ngày</span></div>
        <div class="cd-box"><b data-unit="hours">--</b><span>Giờ</span></div>
        <div class="cd-box"><b data-unit="minutes">--</b><span>Phút</span></div>
        <div class="cd-box"><b data-unit="seconds">--</b><span>Giây</span></div>
      </div>
    </div>`;

  const pad = (value) => String(value).padStart(2, "0");

  const updateCountdowns = () => {
    const now = Date.now();
    countdownBox.querySelectorAll("[data-date]").forEach((card) => {
      const target = new Date(`${card.dataset.date}T00:00:00`).getTime();
      const remaining = Math.max(0, target - now);
      const days = Math.floor(remaining / 86400000);
      const hours = Math.floor((remaining % 86400000) / 3600000);
      const minutes = Math.floor((remaining % 3600000) / 60000);
      const seconds = Math.floor((remaining % 60000) / 1000);
      const values = { days: String(days), hours: pad(hours), minutes: pad(minutes), seconds: pad(seconds) };
      Object.entries(values).forEach(([unit, value]) => {
        card.querySelector(`[data-unit="${unit}"]`).textContent = value;
      });
      card.classList.toggle("is-past", target <= now);
    });
  };

  // Chỉ hiện kỳ thi từ hôm nay trở đi, gần nhất đứng trước.
  const todayKey = () => {
    const now = new Date();
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  };

  DB.getHomeSettings()
    .then((settings) => {
      countdowns = (settings?.countdowns || [])
        .filter((item) => item.date && item.date >= todayKey())
        .sort((a, b) => a.date.localeCompare(b.date));
      if (!countdowns.length) {
        countdownBox.innerHTML = '<p class="text-muted mb-0">Chưa có kỳ thi sắp tới.</p>';
        return;
      }
      countdownBox.innerHTML = countdowns.map(countdownCard).join("");
      updateCountdowns();
      setInterval(updateCountdowns, 1000);
    })
    .catch((error) => console.error("Không tải được đếm ngược:", error));

  // ---------- Thông báo của admin ----------
  const announcementCard = (post) => {
    const link = safeHttpUrl(post.link);
    return `
      <div class="announce-card">
        <div class="small text-muted mb-1">${formatDateTime(post.createdAt)}</div>
        <div style="white-space: pre-wrap">${escapeHtml(post.content)}</div>
        ${link ? `<a class="d-inline-block mt-2 small" href="${escapeHtml(link)}" target="_blank" rel="noopener">📎 Mở tài liệu</a>` : ""}
      </div>`;
  };

  DB.watchPosts("kind", "feed", (posts) => {
    const fromAdmin = posts.filter((post) => post.authorUsername === ADMIN_USERNAME).slice(0, MAX_ANNOUNCEMENTS);
    announcementBox.innerHTML = fromAdmin.length
      ? fromAdmin.map(announcementCard).join("")
      : '<p class="text-muted mb-0">Chưa có thông báo nào.</p>';
  });
})();
