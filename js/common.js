// Tiện ích dùng chung: escape HTML, định dạng thời gian và thanh điều hướng theo vai trò.
// Trang nào có <aside id="site-nav" data-active="..."> thì menu bên trái được dựng ở đó.

const escapeHtml = (text) =>
  String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const formatDateTime = (ms) => {
  if (!ms) return "";
  return new Date(ms).toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

// Ngày dạng "YYYY-MM-DD" (từ ô chọn ngày) -> "dd/mm/yyyy". Chuỗi rỗng thì trả về "".
const formatDate = (isoDate) => {
  const match = String(isoDate ?? "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
};

// Dòng hiển thị thời gian lớp, ví dụ "Mở lớp 01/09/2026 · Đóng lớp 30/06/2027".
// Ô nhập theo bộ trường hồ sơ (PROFILE_FIELDS). Mỗi ô có id dạng `${prefix}-${key}`.
const profileInputsHtml = (fields, values, prefix) =>
  fields
    .map((field) => {
      const id = `${prefix}-${field.key}`;
      const value = values?.[field.key] ?? "";
      const control =
        field.type === "textarea"
          ? `<textarea class="form-control" id="${id}" rows="3" maxlength="${field.maxLength || 500}" placeholder="${escapeHtml(field.placeholder || "")}">${escapeHtml(value)}</textarea>`
          : `<input type="${field.type}" class="form-control" id="${id}" ${field.maxLength ? `maxlength="${field.maxLength}"` : ""} ${field.type === "number" ? 'min="1950" max="2100"' : ""} value="${escapeHtml(value)}" placeholder="${escapeHtml(field.placeholder || "")}" />`;
      return `
        <div class="col-sm-6">
          <label class="form-label small text-muted mb-1" for="${id}">${escapeHtml(field.label)}</label>
          ${control}
        </div>`;
    })
    .join("");

// Đọc và kiểm tra giá trị từ các ô nhập. Trả về null nếu có lỗi (và đã báo cho người dùng).
const readProfileInputs = (root, fields, prefix) => {
  const result = {};
  for (const field of fields) {
    const raw = root.querySelector(`#${prefix}-${field.key}`)?.value.trim() ?? "";
    if (field.type === "number") {
      const year = raw ? Number(raw) : null;
      if (year !== null && (!Number.isInteger(year) || year < 1950 || year > 2100)) {
        alert("Năm sinh không hợp lệ (từ 1950 đến 2100).");
        return null;
      }
      result[field.key] = year;
    } else {
      result[field.key] = raw;
    }
  }
  return result;
};

// Số ngày từ hôm nay đến ngày YYYY-MM-DD (âm nếu đã qua). Trả về null nếu không có ngày.
const daysUntil = (isoDate) => {
  if (!isoDate) return null;
  const [year, month, day] = isoDate.split("-").map(Number);
  const target = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target - today) / 86400000);
};

// Màu chữ cho ngày hạn: đỏ nếu đã quá, cam nếu còn 1 ngày hoặc hôm nay.
const dueClass = (isoDate) => {
  const days = daysUntil(isoDate);
  if (days === null) return "text-muted";
  if (days < 0) return "text-danger fw-semibold";
  if (days <= 1) return "text-warning fw-semibold";
  return "text-muted";
};

const classDatesText = (cls) => {
  const open = formatDate(cls?.openDate);
  const close = formatDate(cls?.closeDate);
  if (!open && !close) return "Chưa có thời gian mở – đóng lớp";
  return `Mở lớp ${open || "—"} · Đóng lớp ${close || "—"}`;
};

// Chỉ cho phép link http(s) để tránh link javascript: từ dữ liệu nhập vào.
const safeHttpUrl = (url) => (/^https?:\/\//i.test(String(url ?? "").trim()) ? String(url).trim() : "");

// Đổi link Google Drive (file chia sẻ) thành link ảnh trực tiếp. Link ảnh khác giữ nguyên nếu là http(s).
const toDirectImageUrl = (url) => {
  const text = String(url ?? "").trim();
  if (!text) return "";
  const drive = text.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) || text.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (drive && /drive\.google\.com/.test(text)) {
    return `https://drive.google.com/uc?export=view&id=${drive[1]}`;
  }
  return safeHttpUrl(text);
};

// Quyền quản lý lớp: admin, hoặc giáo viên được admin chỉ định cho lớp đó.
const canManageClass = (user, cls) =>
  user?.role === ROLE_ADMIN || (!!cls?.teacher && cls.teacher === user?.username);

// Giáo viên (do admin cấp) được gửi yêu cầu mở lớp.
const canRequestClass = (user) => user?.isTeacher === true;

const NAV_ITEMS = [
  { key: "feed", label: "Trang chủ", href: "feed.html", icon: "🏠" },
  { key: "classes", label: "Lớp học", href: "classes.html", icon: "🏫" },
  { key: "profile", label: "Hồ sơ", href: "profile.html", icon: "👤" },
  { key: "exams", label: "Bài kiểm tra", href: "home.html", icon: "📝" },
  { key: "admin", label: "Admin", href: "admin.html", icon: "⚙️", adminOnly: true },
];

// Dựng menu bên trái (cùng kiểu với trang chủ) vào phần tử #site-nav.
// Trì hoãn gọi hàm đến khi người dùng ngừng gõ một lúc (tránh lọc lại mỗi phím bấm).
const debounce = (fn, wait = 250) => {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
};

const renderNav = () => {
  const nav = document.getElementById("site-nav");
  if (!nav) return;

  const user = getStudentSession();
  const isAdminUser = user?.role === ROLE_ADMIN;
  const active = nav.dataset.active;

  const links = NAV_ITEMS.filter((item) => !item.adminOnly || isAdminUser)
    .map(
      (item) => `
        <a class="side-item ${item.key === active ? "side-item-active" : ""}" href="${item.href}">
          <span class="side-icon">${item.icon}</span>${item.label}
        </a>`
    )
    .join("");

  nav.classList.add("landing-side");
  nav.innerHTML = `
    <div class="landing-brand">VniStudy</div>
    <div class="side-greeting">Xin chào<b>${escapeHtml(user?.name ?? "")}</b></div>
    ${links}
    <div class="side-divider"></div>
    <a class="side-item" href="#" id="theme-toggle"><span class="side-icon">${isDarkTheme() ? "☀️" : "🌙"}</span>${isDarkTheme() ? "Chế độ sáng" : "Chế độ tối"}</a>
    <a class="side-item side-item-logout" href="#" id="logout-link"><span class="side-icon">🚪</span>Đăng xuất</a>`;

  document.getElementById("logout-link").addEventListener("click", (event) => {
    event.preventDefault();
    logoutStudent();
  });

  document.getElementById("theme-toggle").addEventListener("click", (event) => {
    event.preventDefault();
    setDarkTheme(!isDarkTheme());
    renderNav();
  });
};

// Chế độ tối: lưu trên trình duyệt, áp dụng cho cả Bootstrap (data-bs-theme) và CSS riêng (data-theme).
const isDarkTheme = () => localStorage.getItem("vni_theme") === "dark";

const setDarkTheme = (on) => {
  localStorage.setItem("vni_theme", on ? "dark" : "light");
  applyTheme();
};

const applyTheme = () => {
  const dark = isDarkTheme();
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.dataset.bsTheme = dark ? "dark" : "light";
};

applyTheme();
renderNav();

// Chuyển trang mượt: nội dung mờ đi rồi mới tải trang mới (chỉ với liên kết nội bộ).
document.addEventListener("click", (event) => {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest("a[href]");
  if (!link || (link.target && link.target !== "_self")) return;
  const href = link.getAttribute("href");
  if (!href || href.startsWith("#") || /^(https?:|mailto:|tel:)/i.test(href)) return;
  event.preventDefault();
  document.body.classList.add("page-leaving");
  setTimeout(() => {
    location.href = link.href;
  }, 160);
});

// Khi quay lại bằng nút Back, bỏ trạng thái mờ đi.
window.addEventListener("pageshow", () => {
  document.body.classList.remove("page-leaving");
});
