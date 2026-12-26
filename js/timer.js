// Đồng hồ đếm ngược. Mốc kết thúc (deadline) lấy từ Firestore, nên tải lại trang không làm đếm lại từ đầu.

function remainingMs(deadline, now) {
  return Math.max(0, deadline - now);
}

function formatClock(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

// Trả về hàm stop(). onExpire được gọi đúng một lần khi hết giờ.
function startCountdown(deadline, { onTick, onExpire }) {
  let stopped = false;
  let intervalId = null;

  const stop = () => {
    stopped = true;
    clearInterval(intervalId);
  };

  const tick = () => {
    if (stopped) return;
    const left = remainingMs(deadline, Date.now());
    onTick(left);
    if (left <= 0) {
      stop();
      onExpire();
    }
  };

  intervalId = setInterval(tick, 1000);
  tick();
  return stop;
}

if (typeof module !== "undefined") {
  module.exports = { remainingMs, formatClock };
}
