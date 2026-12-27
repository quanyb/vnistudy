// Trang chủ công khai: menu bên trái, bấm "Đăng nhập" mới hiện form đăng nhập.
// Admin và học sinh đăng nhập chung ở form này.
(() => {
  // Đã đăng nhập thì "Trang chủ" luôn là trang chủ nội bộ (feed.html), không hiện trang công khai.
  if (getStudentSession()) {
    location.replace("feed.html");
    return;
  }

  const landingView = document.getElementById("landing-view");
  const loginView = document.getElementById("login-view");
  const sideLoginLabel = document.getElementById("side-login-label");
  const form = document.getElementById("login-form");
  const errorBox = document.getElementById("login-error");
  const button = document.getElementById("login-button");

  const isLoggedIn = () => !!getStudentSession();

  const showLogin = () => {
    landingView.hidden = true;
    loginView.hidden = false;
    document.getElementById("username").focus();
  };

  const showLanding = () => {
    loginView.hidden = true;
    landingView.hidden = false;
  };

  // Mục đã đăng nhập: có phiên thì vào thẳng, chưa có thì mở form đăng nhập.
  document.querySelectorAll("[data-protected]").forEach((link) => {
    link.addEventListener("click", (event) => {
      if (isLoggedIn()) return;
      event.preventDefault();
      showLogin();
    });
  });

  document.getElementById("side-login").addEventListener("click", () => {
    if (isLoggedIn()) {
      location.href = "feed.html";
      return;
    }
    showLogin();
  });
  document.getElementById("login-back").addEventListener("click", showLanding);

  if (isLoggedIn()) sideLoginLabel.textContent = "Vào hệ thống";
  // Trang được mở từ liên kết #login (ví dụ khi chưa đăng nhập mà vào trang nội bộ) thì hiện form ngay.
  if (location.hash === "#login") showLogin();

  const showError = (message) => {
    errorBox.textContent = message;
    errorBox.hidden = false;
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorBox.hidden = true;

    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value;

    button.disabled = true;
    try {
      if (username === ADMIN_USERNAME) {
        if (password !== ADMIN_PASSWORD) {
          showError("Sai tên tài khoản hoặc mật khẩu.");
          return;
        }
        saveStudentSession({ username, name: "Quản trị viên", sbd: "ADMIN", classCode: "", role: ROLE_ADMIN });
        location.href = "feed.html";
        return;
      }

      const student = await DB.getStudent(username);
      if (!student || student.password !== password) {
        showError("Sai tên tài khoản hoặc mật khẩu.");
        return;
      }
      saveStudentSession(student);
      location.href = "feed.html";
    } catch (error) {
      console.error(error);
      showError("Không kết nối được tới dữ liệu. Kiểm tra lại cấu hình Firebase.");
    } finally {
      button.disabled = false;
    }
  });
})();
