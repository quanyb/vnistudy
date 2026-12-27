// Bảng bài đăng dùng chung cho Trang chủ và tab Thông báo / Bài tập của lớp:
// soạn bài (nếu được phép), danh sách realtime, cảm xúc và bình luận.
const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮"];

// options: container, query {field, value}, kind, postFields, canPost, currentUser, emptyText
const createPostBoard = ({ container, query, kind, postFields, canPost, currentUser, emptyText }) => {
  const isAdminUser = currentUser.role === ROLE_ADMIN;
  const openComments = new Set();

  const composer = canPost
    ? `
      <div class="section-card">
        <textarea class="form-control mb-2 post-text" rows="3" placeholder="Viết nội dung thông báo..."></textarea>
        <input type="text" class="form-control form-control-sm mb-2 post-link" placeholder="Link tài liệu Google Drive (không bắt buộc)" />
        <div class="text-end"><button class="btn btn-vni btn-sm fw-bold post-submit">Đăng</button></div>
      </div>`
    : "";
  const listBox = document.createElement("div");
  container.innerHTML = composer;
  container.appendChild(listBox);

  const renderPost = (post) => {
    const mine = post.reactions?.[currentUser.username];
    const reactionButtons = REACTION_EMOJIS.map((emoji) => {
      const count = Object.values(post.reactions || {}).filter((value) => value === emoji).length;
      const style = mine === emoji ? "btn-primary" : "btn-outline-secondary";
      return `<button class="btn btn-sm ${style} react-btn" data-emoji="${emoji}">${emoji} ${count || ""}</button>`;
    }).join("");
    const link = safeHttpUrl(post.link);
    const deleteButton = isAdminUser
      ? '<button class="btn btn-sm btn-outline-danger post-delete">Xóa bài</button>'
      : "";

    return `
      <div class="post-card" data-id="${post.id}">
        <div class="d-flex justify-content-between align-items-start">
          <div class="d-flex align-items-center">
            <span class="avatar-dot">${escapeHtml(String(post.authorName ?? "?").charAt(0).toUpperCase())}</span>
            <div>
              <div class="fw-bold">${escapeHtml(post.authorName)}</div>
              <div class="small text-muted">${formatDateTime(post.createdAt)}</div>
            </div>
          </div>
          ${deleteButton}
        </div>
        <div class="mt-2" style="white-space: pre-wrap">${escapeHtml(post.content)}</div>
        ${link ? `<a class="d-inline-block mt-2" href="${escapeHtml(link)}" target="_blank" rel="noopener">📎 Mở tài liệu</a>` : ""}
        <div class="d-flex gap-2 flex-wrap mt-3">${reactionButtons}</div>
        <button class="btn btn-link btn-sm p-0 mt-2 comment-toggle">Bình luận (${post.commentCount || 0})</button>
        <div class="comments mt-2" ${openComments.has(post.id) ? "" : "hidden"}></div>
      </div>`;
  };

  const render = (posts) => {
    const visible = posts.filter((post) => post.kind === kind);
    if (!visible.length) {
      listBox.innerHTML = `<p class="text-center text-muted">${escapeHtml(emptyText)}</p>`;
      return;
    }
    listBox.innerHTML = visible.map(renderPost).join("");
    // Giữ nguyên các khung bình luận đang mở sau khi danh sách được vẽ lại.
    openComments.forEach((postId) => {
      const card = listBox.querySelector(`[data-id="${postId}"]`);
      if (card) loadComments(card);
    });
  };

  const renderComments = (comments) =>
    comments.length
      ? comments
          .map(
            (comment) => `
              <div class="border-top py-2">
                <span class="fw-semibold">${escapeHtml(comment.authorName)}</span>
                <span class="small text-muted ms-2">${formatDateTime(comment.createdAt)}</span>
                <div style="white-space: pre-wrap">${escapeHtml(comment.content)}</div>
              </div>`
          )
          .join("")
      : '<div class="small text-muted py-2">Chưa có bình luận.</div>';

  const commentForm = `
    <div class="d-flex gap-2 mt-2">
      <input type="text" class="form-control form-control-sm comment-text" placeholder="Viết bình luận..." />
      <button class="btn btn-sm btn-vni fw-bold comment-send">Gửi</button>
    </div>`;

  const loadComments = async (card) => {
    const box = card.querySelector(".comments");
    box.innerHTML = `${renderComments(await DB.listComments(card.dataset.id))}${commentForm}`;
  };

  const handleSubmitPost = async () => {
    const textBox = container.querySelector(".post-text");
    const linkBox = container.querySelector(".post-link");
    const content = textBox.value.trim();
    const link = linkBox.value.trim();
    if (!content) return alert("Hãy nhập nội dung.");
    if (link && !safeHttpUrl(link)) return alert("Link tài liệu phải bắt đầu bằng http:// hoặc https://");

    try {
      await DB.addPost({
        ...postFields,
        content,
        link: safeHttpUrl(link),
        authorName: currentUser.name,
        authorUsername: currentUser.username,
      });
      textBox.value = "";
      linkBox.value = "";
    } catch (error) {
      console.error(error);
      alert("Không đăng được bài. Thử lại sau.");
    }
  };

  const handleClick = async (event) => {
    const card = event.target.closest("[data-id]");
    const postId = card?.dataset.id;

    if (event.target.closest(".post-submit")) return handleSubmitPost();

    if (event.target.closest(".react-btn")) {
      const emoji = event.target.closest(".react-btn").dataset.emoji;
      return DB.toggleReaction(postId, currentUser.username, emoji).catch((error) => alert(error.message));
    }

    if (event.target.closest(".comment-toggle")) {
      const box = card.querySelector(".comments");
      if (box.hidden) {
        box.hidden = false;
        openComments.add(postId);
        await loadComments(card);
      } else {
        box.hidden = true;
        openComments.delete(postId);
      }
      return;
    }

    if (event.target.closest(".comment-send")) {
      const input = card.querySelector(".comment-text");
      const content = input.value.trim();
      if (!content) return;
      await DB.addComment(postId, { content, authorName: currentUser.name, authorUsername: currentUser.username });
      input.value = "";
      return loadComments(card);
    }

    if (event.target.closest(".post-delete")) {
      if (!confirm("Xóa bài đăng này và toàn bộ bình luận?")) return;
      openComments.delete(postId);
      return DB.deletePost(postId).catch((error) => alert(error.message));
    }
  };

  container.addEventListener("click", handleClick);
  container.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.classList.contains("comment-text")) {
      event.preventDefault();
      event.target.closest("[data-id]").querySelector(".comment-send").click();
    }
  });

  listBox.innerHTML = '<p class="text-center text-muted">Đang tải...</p>';
  DB.watchPosts(query.field, query.value, render);
};
