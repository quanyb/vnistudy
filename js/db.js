// Lớp truy cập dữ liệu (Firestore). Toàn bộ trang đều đi qua DB, không gọi Firestore trực tiếp.
//
// Cấu trúc dữ liệu:
//   exams/{examId}          -> đề thi + đáp án
//   students/{username}     -> học sinh: họ tên, mã lớp, SBD, mật khẩu
//   attempts/{sbd}_{examId} -> bài làm: mốc giờ bắt đầu, nháp đáp án, điểm khi đã nộp

if (FIREBASE_CONFIG.projectId.startsWith("YOUR_")) {
  alert("Chưa cấu hình Firebase: mở js/config.js và dán cấu hình của bạn vào.");
}

firebase.initializeApp(FIREBASE_CONFIG);
const firestore = firebase.firestore();

// Danh sách mã lớp của học sinh. Hồ sơ cũ chỉ có classCode (một lớp), hồ sơ mới có classCodes (nhiều lớp).
function studentClassCodes(student) {
  if (Array.isArray(student?.classCodes)) return student.classCodes.filter(Boolean);
  return student?.classCode ? [student.classCode] : [];
}

// Các trường hồ sơ. Học sinh và giáo viên có bộ trường khác nhau.
const PROFILE_FIELDS = {
  student: [
    { key: "birthYear", label: "Năm sinh", type: "number", placeholder: "Ví dụ: 2008" },
    { key: "school", label: "Trường", type: "text", placeholder: "Tên trường đang học", maxLength: 120 },
  ],
  teacher: [
    { key: "subject", label: "Môn giảng dạy", type: "text", placeholder: "Ví dụ: Toán, Ngữ văn", maxLength: 80 },
    { key: "workplace", label: "Trường công tác", type: "text", placeholder: "Tên trường hoặc trung tâm", maxLength: 120 },
    { key: "bio", label: "Giới thiệu", type: "textarea", placeholder: "Vài dòng giới thiệu về bạn", maxLength: 500 },
  ],
};

const profileFieldsFor = (person) => PROFILE_FIELDS[person?.isTeacher ? "teacher" : "student"];

// Lớp public: học sinh khác có thể tự tham gia. Lớp cũ không ghi visibility được coi là private.
function isPublicClass(cls) {
  return cls?.visibility === "public";
}

// Danh sách lớp đang gắn đề. Đề cũ chỉ có classCode (một lớp), đề mới có classCodes (nhiều lớp).
function examClassCodes(exam) {
  if (Array.isArray(exam?.classCodes)) return exam.classCodes.filter(Boolean);
  return exam?.classCode ? [exam.classCode] : [];
}

// Hạn nộp bài: closeAt là mili giây (null = không giới hạn); lateAllowed mặc định là true.
function examCloseAt(exam) {
  return typeof exam?.closeAt === "number" ? exam.closeAt : null;
}

function examLateAllowed(exam) {
  return exam?.lateAllowed !== false;
}

// Ô datetime-local (giờ địa phương) <-> mili giây.
function closeAtFromInput(value) {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

function closeAtToInput(ms) {
  if (typeof ms !== "number") return "";
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Hiển thị hạn nộp: dd/mm/yyyy HH:mm
function closeAtText(ms) {
  if (typeof ms !== "number") return "";
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function attemptKey(sbd, examId) {
  return `${sbd}_${examId}`;
}

function snapshotToList(snapshot) {
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

const DB = {
  // ---- Đề thi ----
  async listExams() {
    const snapshot = await firestore.collection("exams").get();
    return snapshotToList(snapshot).sort((a, b) => Number(a.id) - Number(b.id));
  },

  async getExam(examId) {
    const doc = await firestore.collection("exams").doc(String(examId)).get();
    return doc.exists ? { id: doc.id, ...doc.data() } : null;
  },

  saveExam(examId, exam) {
    return firestore.collection("exams").doc(String(examId)).set(exam);
  },

  updateExamSettings(examId, settings) {
    return firestore.collection("exams").doc(String(examId)).update(settings);
  },

  deleteExam(examId) {
    return firestore.collection("exams").doc(String(examId)).delete();
  },

  async nextExamId() {
    const exams = await this.listExams();
    const maxId = Math.max(0, ...exams.map((exam) => Number(exam.id)));
    return String(maxId + 1);
  },

  // Cập nhật đáp án đề và chấm lại toàn bộ bài đã nộp của đề đó.
  async updateExamKey(examId, answerKey) {
    const id = String(examId);
    await firestore.collection("exams").doc(id).update({ answerKey });

    const snapshot = await firestore
      .collection("attempts")
      .where("submitted", "==", true)
      .where("examId", "==", id)
      .get();

    const batch = firestore.batch();
    snapshot.docs.forEach((doc) => {
      const score = calculateScore(answerKey, doc.data().answers);
      batch.update(doc.ref, { score });
    });
    await batch.commit();
  },

  async importExams(examsById) {
    const batch = firestore.batch();
    Object.entries(examsById).forEach(([id, exam]) => {
      batch.set(firestore.collection("exams").doc(String(id)), exam);
    });
    await batch.commit();
    return Object.keys(examsById).length;
  },

  // ---- Học sinh ----
  async listStudents() {
    const snapshot = await firestore.collection("students").get();
    return snapshotToList(snapshot).sort((a, b) => a.name.localeCompare(b.name, "vi"));
  },

  async getStudent(username) {
    const doc = await firestore.collection("students").doc(username).get();
    return doc.exists ? { id: doc.id, ...doc.data() } : null;
  },

  // Đổi mật khẩu: kiểm tra mật khẩu hiện tại trong transaction rồi mới ghi mật khẩu mới.
  async changeStudentPassword(username, currentPassword, newPassword) {
    const ref = firestore.collection("students").doc(username);
    await firestore.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (!existing.exists) throw new Error("Không tìm thấy tài khoản.");
      if (existing.data().password !== currentPassword) throw new Error("Mật khẩu hiện tại không đúng.");
      transaction.update(ref, { password: newPassword, passwordChangedAt: Date.now() });
    });
  },

  // Admin cấp hoặc gỡ quyền giáo viên (được gửi yêu cầu mở lớp).
  setTeacherFlag(username, isTeacher) {
    return firestore.collection("students").doc(username).update({ isTeacher });
  },

  // Học sinh tự cập nhật năm sinh và trường trong hồ sơ.
  updateStudentProfile(username, profile) {
    return firestore.collection("students").doc(username).update(profile);
  },

  async findStudentBySbd(sbd) {
    const snapshot = await firestore.collection("students").where("sbd", "==", sbd).limit(1).get();
    return snapshot.empty ? null : snapshot.docs[0].data();
  },

  // Ném lỗi nếu username đã tồn tại.
  async addStudent(student) {
    const ref = firestore.collection("students").doc(student.username);
    await firestore.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (existing.exists) throw new Error("Username này đã tồn tại.");
      transaction.set(ref, student);
    });
  },

  // Xóa học sinh kèm toàn bộ bài làm của SBD đó, để không còn trong bảng xếp hạng hay danh sách nộp bài.
  async deleteStudent(username) {
    const student = await DB.getStudent(username).catch(() => null);
    const batch = firestore.batch();
    batch.delete(firestore.collection("students").doc(username));
    if (student?.sbd) {
      const attempts = await firestore.collection("attempts").where("sbd", "==", student.sbd).get();
      attempts.docs.forEach((doc) => batch.delete(doc.ref));
    }
    await batch.commit();
  },

  // ---- Bài làm ----
  async getAttempt(key) {
    const doc = await firestore.collection("attempts").doc(key).get();
    return doc.exists ? doc.data() : null;
  },

  // Tạo bài nếu chưa có, nếu đã có thì trả về bài cũ (để tải lại trang không reset đồng hồ).
  ensureAttempt(key, initialData) {
    const ref = firestore.collection("attempts").doc(key);
    return firestore.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (existing.exists) return existing.data();
      transaction.set(ref, initialData);
      return initialData;
    });
  },

  // Lắng nghe thay đổi của bài làm (đồng bộ nháp khi mở cùng bài ở nhiều thiết bị).
  // Lịch sử thao tác của bài làm: bắt đầu, chọn đáp án, nộp. Mỗi sự kiện là một tài liệu con.
  addAttemptEvent(key, event) {
    return firestore
      .collection("attempts")
      .doc(key)
      .collection("events")
      .add({ ...event, at: Date.now() });
  },

  // Theo dõi thời gian thực. Trả về hàm dừng lắng nghe.
  watchAttemptEvents(key, callback) {
    return firestore
      .collection("attempts")
      .doc(key)
      .collection("events")
      .orderBy("at")
      .onSnapshot(
        (snapshot) => callback(snapshotToList(snapshot)),
        (error) => console.error("Không đọc được lịch sử làm bài:", error)
      );
  },

  watchAttempt(key, callback) {
    return firestore
      .collection("attempts")
      .doc(key)
      .onSnapshot((snapshot) => {
        callback(snapshot.exists ? snapshot.data() : null, snapshot.metadata.hasPendingWrites);
      });
  },

  saveDraft(key, draft) {
    return firestore.collection("attempts").doc(key).update({ draft });
  },

  // Ném lỗi nếu bài đã được nộp trước đó.
  submitAttempt(key, answers, score, draft) {
    const ref = firestore.collection("attempts").doc(key);
    return firestore.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (!existing.exists) throw new Error("Không tìm thấy bài thi.");
      if (existing.data().submitted) throw new Error("Bạn đã nộp bài đề này rồi!");
      // Lưu kèm nháp để trang xem lại hiện đúng những gì học sinh đã tô, kể cả ô vừa sửa sát lúc nộp.
      transaction.update(ref, { submitted: true, answers, score, draft, submittedAt: Date.now() });
      return score;
    });
  },

  async listSubmitted() {
    const snapshot = await firestore.collection("attempts").where("submitted", "==", true).get();
    return snapshotToList(snapshot).sort((a, b) => b.score - a.score);
  },

  deleteAttempt(key) {
    return firestore.collection("attempts").doc(key).delete();
  },
};
