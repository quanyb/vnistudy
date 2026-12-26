// Trang đăng nhập học sinh.
(() => {
  const form = document.getElementById("login-form");
  const errorBox = document.getElementById("login-error");
  const button = document.getElementById("login-button");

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
      const student = await DB.getStudent(username);
      if (!student || student.password !== password) {
        showError("Sai tên tài khoản hoặc mật khẩu.");
        return;
      }
      saveStudentSession(student);
      location.href = "home.html";
    } catch (error) {
      console.error(error);
      showError("Không kết nối được tới dữ liệu. Kiểm tra lại cấu hình Firebase.");
    } finally {
      button.disabled = false;
    }
  });
})();
