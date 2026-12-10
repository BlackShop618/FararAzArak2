(function () {
  "use strict";

  const canvas = document.getElementById("game");
  if (!canvas) {
    console.error("Canvas #game پیدا نشد!");
    return;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    console.error("Canvas 2D context پشتیبانی نمی‌شه!");
    return;
  }

  // ... بقیه کد بدون تغییر ...

  // ===== resize با fallback =====
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    W = window.innerWidth || document.documentElement.clientWidth || 800;
    H = window.innerHeight || document.documentElement.clientHeight || 600;

    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    drawRoad();
    drawObjects();
    drawPlayer();
  }

  // ... بقیه کد ...

  // ===== شروع اولیه =====
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      resize();
      drawRoad();
      drawPlayer();
    });
  } else {
    resize();
    drawRoad();
    drawPlayer();
  }

  console.log("✅ بازی با موفقیت لود شد");
})();