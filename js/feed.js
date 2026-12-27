// Trang chủ khi đã đăng nhập: menu bên trái (dựng ở common.js), đếm ngược, thông báo admin
// và bảng tin để mọi tài khoản đăng bài, thả cảm xúc, bình luận.
(() => {
  const student = requireStudent();
  if (!student) return;

  createPostBoard({
    container: document.getElementById("board"),
    query: { field: "kind", value: "feed" },
    kind: "feed",
    postFields: { kind: "feed", classCode: null },
    canPost: true,
    currentUser: student,
    emptyText: "Chưa có bài đăng nào.",
  });
})();
