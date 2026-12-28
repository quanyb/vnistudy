// Dữ liệu cộng đồng: bảng tin, bình luận, lớp học, chat lớp. Mở rộng đối tượng DB ở db.js.
//
// Cấu trúc dữ liệu:
//   posts/{postId}                       -> bài đăng: kind (feed | announce | assignment), classCode, content, link,
//                                           authorName, authorUsername, reactions {username: emoji}, commentCount
//   posts/{postId}/comments/{id}         -> bình luận
//   classes/{classCode}                  -> lớp học do admin tạo (id là mã lớp)
//   classes/{classCode}/messages/{id}    -> tin nhắn chat lớp

Object.assign(DB, {
  // ---- Bài đăng ----
  // Lắng nghe realtime. Sắp xếp mới nhất trước ở phía client để không cần chỉ mục phức hợp.
  watchPosts(field, value, callback) {
    return firestore
      .collection("posts")
      .where(field, "==", value)
      .onSnapshot(
        (snapshot) => {
          const posts = snapshotToList(snapshot).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
          callback(posts);
        },
        (error) => console.error("Không tải được bài đăng:", error)
      );
  },

  addPost(post) {
    return firestore.collection("posts").add({ ...post, reactions: {}, commentCount: 0, createdAt: Date.now() });
  },

  // Xóa bài kèm toàn bộ bình luận của bài đó.
  async deletePost(postId) {
    const postRef = firestore.collection("posts").doc(postId);
    const comments = await postRef.collection("comments").get();
    const batch = firestore.batch();
    comments.docs.forEach((doc) => batch.delete(doc.ref));
    batch.delete(postRef);
    await batch.commit();
  },

  // Mỗi người chỉ giữ một cảm xúc trên một bài. Bấm lại cùng cảm xúc thì bỏ.
  toggleReaction(postId, username, emoji) {
    const ref = firestore.collection("posts").doc(postId);
    return firestore.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (!existing.exists) throw new Error("Bài đăng không còn tồn tại.");
      const reactions = { ...(existing.data().reactions || {}) };
      if (reactions[username] === emoji) {
        delete reactions[username];
      } else {
        reactions[username] = emoji;
      }
      transaction.update(ref, { reactions });
    });
  },

  async listComments(postId) {
    const snapshot = await firestore.collection("posts").doc(postId).collection("comments").orderBy("createdAt").get();
    return snapshotToList(snapshot);
  },

  addComment(postId, comment) {
    const postRef = firestore.collection("posts").doc(postId);
    const commentRef = postRef.collection("comments").doc();
    const batch = firestore.batch();
    batch.set(commentRef, { ...comment, createdAt: Date.now() });
    batch.update(postRef, { commentCount: firebase.firestore.FieldValue.increment(1) });
    return batch.commit();
  },

  // ---- Lớp học ----
  async listClasses() {
    const snapshot = await firestore.collection("classes").get();
    return snapshotToList(snapshot).sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id, "vi"));
  },

  async getClass(classCode) {
    const doc = await firestore.collection("classes").doc(classCode).get();
    return doc.exists ? { id: doc.id, ...doc.data() } : null;
  },

  // Ném lỗi nếu mã lớp đã có.
  async createClass(classCode, name, visibility = "private") {
    const ref = firestore.collection("classes").doc(classCode);
    await firestore.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (existing.exists) throw new Error("Mã lớp này đã tồn tại.");
      transaction.set(ref, { name, status: "open", visibility, createdAt: Date.now() });
    });
  },

  // Học sinh tự tham gia lớp public đang mở. Lớp private hoặc chưa duyệt thì từ chối.
  async joinPublicClass(classCode, username) {
    const classRef = firestore.collection("classes").doc(classCode);
    const studentRef = firestore.collection("students").doc(username);
    await firestore.runTransaction(async (transaction) => {
      const [classDoc, studentDoc] = await Promise.all([transaction.get(classRef), transaction.get(studentRef)]);
      if (!classDoc.exists) throw new Error("Lớp này không tồn tại.");
      const cls = classDoc.data();
      if (!isPublicClass(cls)) throw new Error("Lớp này không mở tham gia tự do.");
      if (cls.status === "pending") throw new Error("Lớp này chưa được admin duyệt.");
      if (!studentDoc.exists) throw new Error("Không tìm thấy tài khoản học sinh.");
      const codes = [...new Set([...studentClassCodes(studentDoc.data()), classCode])];
      transaction.update(studentRef, { classCodes: codes, classCode: codes[0] });
    });
  },

  // Giáo viên gửi yêu cầu mở lớp. Lớp ở trạng thái pending cho tới khi admin duyệt.
  async requestClass(classCode, name, teacher, visibility = "private") {
    const ref = firestore.collection("classes").doc(classCode);
    await firestore.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (existing.exists) throw new Error("Mã lớp này đã tồn tại.");
      transaction.set(ref, {
        name,
        status: "pending",
        visibility,
        teacher: teacher.username,
        teacherName: teacher.name,
        createdAt: Date.now(),
      });
    });
  },

  // Admin duyệt yêu cầu mở lớp.
  approveClass(classCode) {
    return firestore.collection("classes").doc(classCode).update({ status: "open", approvedAt: Date.now() });
  },

  // Admin từ chối: xóa yêu cầu, chỉ áp dụng cho lớp đang chờ duyệt.
  async rejectClass(classCode) {
    const ref = firestore.collection("classes").doc(classCode);
    await firestore.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (!existing.exists || existing.data().status !== "pending") throw new Error("Yêu cầu này không còn chờ duyệt.");
      transaction.delete(ref);
    });
  },

  // Học sinh có mã lớp này trong danh sách lớp (một học sinh có thể học nhiều lớp).
  async listClassMembers(classCode) {
    const snapshot = await firestore.collection("students").get();
    return snapshotToList(snapshot)
      .filter((student) => studentClassCodes(student).includes(classCode))
      .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  },

  // Xóa học sinh khỏi lớp, các lớp khác vẫn giữ nguyên.
  removeStudentFromClass(username, classCode) {
    const ref = firestore.collection("students").doc(username);
    return firestore.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (!existing.exists) throw new Error("Không tìm thấy học sinh.");
      const codes = studentClassCodes(existing.data()).filter((code) => code !== classCode);
      transaction.update(ref, { classCodes: codes, classCode: codes[0] || "" });
    });
  },

  // Thêm học sinh vào lớp, giữ nguyên các lớp khác đang học.
  // Đọc rồi ghi trong transaction để không ghi đè lớp đã thêm trước đó.
  async addStudentsToClass(usernames, classCode) {
    await Promise.all(
      usernames.map((username) => {
        const ref = firestore.collection("students").doc(username);
        return firestore.runTransaction(async (transaction) => {
          const existing = await transaction.get(ref);
          if (!existing.exists) throw new Error(`Không tìm thấy học sinh ${username}.`);
          const codes = [...new Set([...studentClassCodes(existing.data()), classCode])];
          transaction.update(ref, { classCodes: codes, classCode: codes[0] });
        });
      })
    );
  },

  // ---- Chat lớp ----
  watchMessages(classCode, callback) {
    return firestore
      .collection("classes")
      .doc(classCode)
      .collection("messages")
      .orderBy("createdAt")
      .limitToLast(200)
      .onSnapshot(
        (snapshot) => callback(snapshotToList(snapshot)),
        (error) => console.error("Không tải được chat:", error)
      );
  },

  sendMessage(classCode, message) {
    return firestore
      .collection("classes")
      .doc(classCode)
      .collection("messages")
      .add({ ...message, createdAt: Date.now() });
  },

  // ---- Cài đặt trang chủ (đếm ngược kỳ thi), lưu ở settings/home ----
  async getHomeSettings() {
    const doc = await firestore.collection("settings").doc("home").get();
    return doc.exists ? doc.data() : null;
  },

  saveHomeSettings(settings) {
    return firestore.collection("settings").doc("home").set(settings, { merge: true });
  },

  // ---- Bảng xếp hạng theo lớp: các bài đã nộp của học sinh trong lớp ----
  // Lấy theo đề của lớp (không theo lớp ghi trong bài làm), vì học sinh có thể học nhiều lớp.
  async listSubmittedByClass(classCode) {
    const [exams, snapshot] = await Promise.all([
      DB.listClassExams(classCode),
      firestore.collection("attempts").where("submitted", "==", true).get(),
    ]);
    const examIds = new Set(exams.map((exam) => String(exam.id)));
    return snapshotToList(snapshot)
      .filter((attempt) => examIds.has(String(attempt.examId)))
      .sort((a, b) => b.score - a.score);
  },

  // ---- Buổi học ----
  // classes/{classCode}/lessons/{id}: number, title, items [{type, text, link, label}], authorName, createdAt
  watchLessons(classCode, callback) {
    return firestore
      .collection("classes")
      .doc(classCode)
      .collection("lessons")
      .onSnapshot(
        (snapshot) => callback(snapshotToList(snapshot).sort((a, b) => (a.number ?? 0) - (b.number ?? 0))),
        (error) => console.error("Không tải được buổi học:", error)
      );
  },

  addLesson(classCode, lesson) {
    return firestore
      .collection("classes")
      .doc(classCode)
      .collection("lessons")
      .add({ ...lesson, createdAt: Date.now() });
  },

  deleteLesson(classCode, lessonId) {
    return firestore.collection("classes").doc(classCode).collection("lessons").doc(lessonId).delete();
  },

  // Sửa buổi học: ghi đè số buổi, tên và nội dung, giữ nguyên thời điểm tạo.
  updateLesson(classCode, lessonId, lesson) {
    return firestore
      .collection("classes")
      .doc(classCode)
      .collection("lessons")
      .doc(lessonId)
      .update({ ...lesson, updatedAt: Date.now() });
  },

  // ---- Bài kiểm tra của lớp (đề có trường classCode) ----
  // Đề thuộc lớp: đề do giáo viên tạo cho lớp, hoặc đề admin đã gắn vào lớp.
  async listClassExams(classCode) {
    const snapshot = await firestore.collection("exams").get();
    return snapshotToList(snapshot)
      .filter((exam) => examClassCodes(exam).includes(classCode))
      .sort((a, b) => Number(a.id) - Number(b.id));
  },

  // Gắn đề có sẵn vào lớp. Nếu đề đang giới hạn SBD thì thêm học sinh của lớp vào danh sách đó.
  // Đề không giới hạn SBD (danh sách rỗng) giữ nguyên là mở cho tất cả.
  async addExamsToClass(examIds, classCode, memberSbds) {
    await Promise.all(
      examIds.map((examId) => {
        const ref = firestore.collection("exams").doc(String(examId));
        return firestore.runTransaction(async (transaction) => {
          const existing = await transaction.get(ref);
          if (!existing.exists) throw new Error(`Không tìm thấy đề ${examId}.`);
          const data = existing.data();
          const codes = [...new Set([...examClassCodes(data), classCode])];
          const changes = { classCodes: codes, classCode: codes[0] };
          if (data.allowedSbds?.length) {
            changes.allowedSbds = [...new Set([...data.allowedSbds, ...memberSbds])];
          }
          transaction.update(ref, changes);
        });
      })
    );
  },

  // Gỡ đề khỏi lớp. Đề vẫn tồn tại và vẫn gắn với các lớp khác (nếu có).
  removeExamFromClass(examId, classCode) {
    const ref = firestore.collection("exams").doc(String(examId));
    return firestore.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (!existing.exists) throw new Error("Không tìm thấy đề.");
      const codes = examClassCodes(existing.data()).filter((code) => code !== classCode);
      transaction.update(ref, { classCodes: codes, classCode: codes[0] || "" });
    });
  },

  // ---- Cài đặt lớp: avatar, giáo viên ----
  // Tạo hồ sơ lớp nếu chưa có (merge), nên lớp chỉ có học sinh cũng cài đặt được.
  updateClassSettings(classCode, settings) {
    return firestore.collection("classes").doc(classCode).set(settings, { merge: true });
  },

  // ---- Bài tập ----
  // classes/{classCode}/assignments/{id}: title, link, authorName, createdAt, done {username: true}
  watchAssignments(classCode, callback) {
    return firestore
      .collection("classes")
      .doc(classCode)
      .collection("assignments")
      .onSnapshot(
        (snapshot) => {
          const items = snapshotToList(snapshot).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
          callback(items);
        },
        (error) => console.error("Không tải được bài tập:", error)
      );
  },

  addAssignment(classCode, assignment) {
    return firestore
      .collection("classes")
      .doc(classCode)
      .collection("assignments")
      .add({ ...assignment, done: {}, createdAt: Date.now() });
  },

  deleteAssignment(classCode, assignmentId) {
    return firestore.collection("classes").doc(classCode).collection("assignments").doc(assignmentId).delete();
  },

  // Sửa tên và link bài tập; không đụng tới danh sách học sinh đã tick.
  updateAssignment(classCode, assignmentId, changes) {
    return firestore
      .collection("classes")
      .doc(classCode)
      .collection("assignments")
      .doc(assignmentId)
      .update({ ...changes, updatedAt: Date.now() });
  },

  // Mỗi học sinh tự tick bài của mình; đọc và ghi trong một transaction để không ghi đè người khác.
  setAssignmentDone(classCode, assignmentId, username, isDone) {
    const ref = firestore.collection("classes").doc(classCode).collection("assignments").doc(assignmentId);
    return firestore.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (!existing.exists) throw new Error("Bài tập không còn tồn tại.");
      const done = { ...(existing.data().done || {}) };
      if (isDone) {
        done[username] = true;
      } else {
        delete done[username];
      }
      transaction.update(ref, { done });
    });
  },
});
