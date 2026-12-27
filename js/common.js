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

const NAV_ITEMS = [
  { key: "feed", label: "Trang chủ", href: "feed.html", icon: "🏠" },
  { key: "classes", label: "Lớp học", href: "classes.html", icon: "🏫" },
  { key: "profile", label: "Hồ sơ", href: "profile.html", icon: "👤" },
  { key: "exams", label: "Bài kiểm tra", href: "home.html", icon: "📝" },
  { key: "admin", label: "Admin", href: "admin.html", icon: "⚙️", adminOnly: true },
];

// Dựng menu bên trái (cùng kiểu với trang chủ) vào phần tử #site-nav.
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
    <a class="side-item side-item-logout" href="#" id="logout-link"><span class="side-icon">🚪</span>Đăng xuất</a>`;

  document.getElementById("logout-link").addEventListener("click", (event) => {
    event.preventDefault();
    logoutStudent();
  });
};

renderNav();
