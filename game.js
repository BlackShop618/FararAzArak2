// ===== کنترل موبایل (سازگار با iOS و اندروید) =====
const leftBtn = document.getElementById("left-btn");
const rightBtn = document.getElementById("right-btn");

// آیا pointer events پشتیبانی می‌شه؟
const hasPointer = "PointerEvent" in window;

function bindButton(btn, handler) {
  if (hasPointer) {
    // مرورگرهای مدرن: فقط pointerdown
    btn.addEventListener("pointerdown", e => {
      e.preventDefault();
      e.stopPropagation();
      handler();
    });
  } else {
    // iOS خیلی قدیمی: فقط touchstart
    btn.addEventListener("touchstart", e => {
      e.preventDefault();
      e.stopPropagation();
      handler();
    }, { passive: false });

    // دسکتاپ قدیمی
    btn.addEventListener("mousedown", e => {
      e.preventDefault();
      handler();
    });
  }
}

bindButton(leftBtn, moveLeft);
bindButton(rightBtn, moveRight);