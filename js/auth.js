// Đăng nhập. Học sinh lưu trong sessionStorage (đóng tab là hết phiên).
// Admin chỉ cần nhớ đã nhập mật khẩu trong phiên này.

const STUDENT_SESSION_KEY = "vni_student";
const ADMIN_SESSION_KEY = "vni_admin";

function saveStudentSession(student) {
  sessionStorage.setItem(
    STUDENT_SESSION_KEY,
    JSON.stringify({
      username: student.username,
      name: student.name,
      sbd: student.sbd,
      classCode: student.classCode,
    })
  );
}

function getStudentSession() {
  try {
    return JSON.parse(sessionStorage.getItem(STUDENT_SESSION_KEY));
  } catch {
    return null;
  }
}

// Trả về thông tin học sinh, hoặc chuyển về trang đăng nhập và trả về null.
function requireStudent() {
  const student = getStudentSession();
  if (!student) {
    location.replace("index.html");
    return null;
  }
  return student;
}

function logoutStudent() {
  sessionStorage.removeItem(STUDENT_SESSION_KEY);
  location.href = "index.html";
}

// Mở khu vực admin: hỏi mật khẩu một lần trong phiên.
function requireAdmin() {
  if (sessionStorage.getItem(ADMIN_SESSION_KEY) === "1") return true;
  const entered = prompt("Nhập mật khẩu admin:");
  if (entered !== ADMIN_PASSWORD) {
    alert("Sai mật khẩu admin.");
    location.replace("index.html");
    return false;
  }
  sessionStorage.setItem(ADMIN_SESSION_KEY, "1");
  return true;
}
