// Đăng nhập. Phiên lưu trong sessionStorage (đóng tab là hết phiên).
// Admin đăng nhập ở cùng trang với học sinh; role trong phiên quyết định quyền truy cập.

const STUDENT_SESSION_KEY = "vni_student";
const ROLE_ADMIN = "admin";
const ROLE_STUDENT = "student";

function saveStudentSession(student) {
  sessionStorage.setItem(
    STUDENT_SESSION_KEY,
    JSON.stringify({
      username: student.username,
      name: student.name,
      sbd: student.sbd,
      classCode: student.classCode || "",
      classCodes: studentClassCodes(student),
      isTeacher: student.isTeacher === true,
      role: student.role === ROLE_ADMIN ? ROLE_ADMIN : ROLE_STUDENT,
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

// Trả về thông tin người dùng đang đăng nhập, hoặc chuyển về trang đăng nhập và trả về null.
function requireStudent() {
  const student = getStudentSession();
  if (!student) {
    location.replace("index.html#login");
    return null;
  }
  return student;
}

function logoutStudent() {
  sessionStorage.removeItem(STUDENT_SESSION_KEY);
  location.href = "index.html";
}

// Chỉ tài khoản admin được vào. Người khác bị đưa về trang chủ.
function requireAdmin() {
  const user = requireStudent();
  if (!user) return false;
  if (user.role !== ROLE_ADMIN) {
    alert("Khu vực này chỉ dành cho admin.");
    location.replace("feed.html");
    return false;
  }
  return true;
}
