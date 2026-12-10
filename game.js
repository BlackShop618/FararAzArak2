const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const menu = document.getElementById("menu");
const loading = document.getElementById("loading");
const gameOver = document.getElementById("game-over");
const hud = document.getElementById("hud");
const controls = document.getElementById("controls");

const scoreText = document.getElementById("score");
const bestText = document.getElementById("best");
const finalScore = document.getElementById("final-score");

const character = new Image();
character.src = "assets/character.png";

const obstacleImage = new Image();
obstacleImage.src = "assets/obstacle.png";

const coinImage = new Image();
coinImage.src = "assets/coin.png";

const music = document.getElementById("music");
const coinSound = document.getElementById("coin-sound");
const deathSound = document.getElementById("death-sound");

// ===== تشخیص پلتفرم =====
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

// ===== آنلاک صدا (مخصوص iOS) =====
let audioUnlocked = false;

function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;

  [music, coinSound, deathSound].forEach(audio => {
    try {
      audio.load();
      const p = audio.play();
      if (p && p.then) {
        p.then(() => {
          audio.pause();
          audio.currentTime = 0;
        }).catch(() => {});
      } else {
        audio.pause();
        audio.currentTime = 0;
      }
    } catch (e) {}
  });
}

["touchstart", "touchend", "click", "keydown"].forEach(evt => {
  document.addEventListener(evt, unlockAudio, { once: true, passive: true });
});

// ===== پخش امن صدا =====
function safePlay(audio, loop) {
  try {
    audio.currentTime = 0;
    const p = audio.play();
    if (p && p.catch) {
      p.catch(() => {
        // اگه بلاک شد، روی اولین تعامل بعدی دوباره تلاش کن
        const retry = () => {
          audio.play().catch(() => {});
          document.removeEventListener("touchstart", retry);
          document.removeEventListener("click", retry);
        };
        document.addEventListener("touchstart", retry, { once: true });
        document.addEventListener("click", retry, { once: true });
      });
    }
  } catch (e) {}
}

// ===== متغیرها =====
let W = 0;
let H = 0;

let running = false;
let lane = 1;
let score = 0;
let best = Number(localStorage.getItem("arakBest") || 0);

let objects = [];
let lastTime = 0;
let spawnTimer = 0;
let speed = 0.16;
let animationId = null;
let difficulty = "easy";
let previousObstacleLane = -1;

const difficultySettings = {
  easy: { speed: 0.16, spawn: 2.1, increase: 0.0005, maxSpeed: 0.35 },
  normal: { speed: 0.23, spawn: 1.7, increase: 0.001, maxSpeed: 0.48 },
  hard: { speed: 0.32, spawn: 1.3, increase: 0.0015, maxSpeed: 0.60 }
};

bestText.textContent = best;

// انتخاب سختی
document.querySelectorAll(".difficulty button").forEach(button => {
  button.addEventListener("click", () => {
    if (running) return;
    difficulty = button.dataset.level;
    document.querySelectorAll(".difficulty button")
      .forEach(b => b.classList.remove("selected"));
    button.classList.add("selected");
  });
});

// ===== تنظیم اندازه صفحه =====
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  // visualViewport روی iOS دقیق‌تره
  const vw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
  const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;

  W = vw;
  H = vh;

  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = W + "px";
  canvas.style.height = H + "px";

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  drawRoad();
  drawObjects();
  drawPlayer();
}

window.addEventListener("resize", resize);
window.addEventListener("orientationchange", () => {
  setTimeout(resize, 150);
});

// visualViewport برای iOS (نوار آدرس Safari)
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", resize);
  window.visualViewport.addEventListener("scroll", resize);
}

// عرض جاده
function roadWidth(y) {
  return W * (0.13 + y * 0.34);
}

// موقعیت سه لاین
function laneX(index, y) {
  const width = roadWidth(y);
  const left = W / 2 - width;
  const laneWidth = width * 2 / 3;
  return left + laneWidth * (index + 0.5);
}

// جاده خاکی با سه لاین
function drawRoad() {
  ctx.fillStyle = "#b9a17c";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#826343";
  ctx.beginPath();
  ctx.moveTo(W / 2 - roadWidth(0), H * 0.28);
  ctx.lineTo(W / 2 + roadWidth(0), H * 0.28);
  ctx.lineTo(W / 2 + roadWidth(1), H);
  ctx.lineTo(W / 2 - roadWidth(1), H);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = Math.max(2, W * 0.004);
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(laneX(0.5, 0), H * 0.28);
  ctx.lineTo(laneX(0.5, 1), H);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(laneX(1.5, 0), H * 0.28);
  ctx.lineTo(laneX(1.5, 1), H);
  ctx.stroke();
}

// رسم تصویر
function drawImageOrFallback(img, x, y, w, h, color) {
  if (img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, x - w / 2, y - h, w, h);
  } else {
    ctx.fillStyle = color;
    ctx.fillRect(x - w / 2, y - h, w, h);
  }
}

// شخصیت
function drawPlayer() {
  const y = H * 0.88;
  const x = laneX(lane, 0.88);
  const width = Math.min(W * 0.20, 125);
  const height = Math.min(H * 0.22, 160);
  drawImageOrFallback(character, x, y, width, height, "#b52222");
}

// اندازه مانع
function getObjectSize(objY) {
  const scale = Math.min(0.28 + objY * 0.95, 1.35);
  return Math.min(W * 0.18, 105) * scale;
}

// تولید مانع و سکه
function spawnObject() {
  let objectLane = Math.floor(Math.random() * 3);

  if (Math.random() < 0.75 && objectLane === previousObstacleLane) {
    objectLane = (objectLane + 1 + Math.floor(Math.random() * 2)) % 3;
  }

  const type = Math.random() < 0.65 ? "obstacle" : "coin";

  if (type === "coin") {
    const tooClose = objects.some(
      obj => obj.lane === objectLane && obj.y < 0.15 && obj.type === "obstacle"
    );
    if (tooClose) objectLane = (objectLane + 1) % 3;
  }

  if (type === "obstacle") previousObstacleLane = objectLane;

  objects.push({ lane: objectLane, y: 0, type, collected: false });
}

// رسم موانع
function drawObjects() {
  objects.forEach(obj => {
    const x = laneX(obj.lane, obj.y);
    const y = H * (0.28 + obj.y * 0.72);
    const size = getObjectSize(obj.y);

    if (y - size > H + 50) return;

    if (obj.type === "coin") {
      drawImageOrFallback(coinImage, x, y, size * 0.75, size * 0.75, "#ffcf35");
    } else {
      drawImageOrFallback(obstacleImage, x, y, size, size, "#393939");
    }
  });
}

// گرفتن سکه
function collectCoin() {
  score++;
  scoreText.textContent = score;
  safePlay(coinSound);

  if (score > best) {
    best = score;
    bestText.textContent = best;
    localStorage.setItem("arakBest", best);
  }
}

// برخورد
function checkCollision(obj) {
  if (obj.collected) return;
  if (obj.y >= 0.78 && obj.y <= 0.96) {
    if (obj.lane === lane) {
      if (obj.type === "coin") {
        obj.collected = true;
        collectCoin();
      } else {
        die();
      }
    }
  }
}

// پایان بازی
function die() {
  if (!running) return;
  running = false;
  music.pause();
  safePlay(deathSound);

  finalScore.textContent = score;
  hud.classList.add("hidden");
  controls.classList.add("hidden");
  gameOver.classList.remove("hidden");

  if (animationId !== null) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }
}

// حلقه اصلی
function update(timestamp) {
  if (!running) return;

  const delta = Math.min((timestamp - lastTime) / 1000 || 0, 0.05);
  lastTime = timestamp;

  drawRoad();

  const settings = difficultySettings[difficulty];
  speed = Math.min(settings.speed + score * settings.increase, settings.maxSpeed);

  spawnTimer += delta;
  if (spawnTimer >= settings.spawn) {
    spawnObject();
    spawnTimer = 0;
  }

  objects.forEach(obj => {
    const speedMultiplier = obj.y > 0.95 ? 2.5 : 1.0;
    obj.y += speed * delta * 0.72 * speedMultiplier;
    checkCollision(obj);
  });

  objects = objects.filter(obj => {
    if (obj.collected) return false;
    const screenY = H * (0.28 + obj.y * 0.72);
    const size = getObjectSize(obj.y);
    return (screenY - size) < H + 100;
  });

  drawObjects();
  drawPlayer();

  if (running) animationId = requestAnimationFrame(update);
}

// تغییر لاین
function moveLeft() {
  if (!running) return;
  lane = Math.max(0, lane - 1);
}

function moveRight() {
  if (!running) return;
  lane = Math.min(2, lane + 1);
}

// کنترل کیبورد
document.addEventListener("keydown", e => {
  if (e.key === "ArrowLeft") { e.preventDefault(); moveLeft(); }
  if (e.key === "ArrowRight") { e.preventDefault(); moveRight(); }
});

// ===== کنترل موبایل (سازگار با iOS و اندروید) =====
const leftBtn = document.getElementById("left-btn");
const rightBtn = document.getElementById("right-btn");

function bindButton(btn, handler) {
  let lastTouch = 0;

  // touchstart برای iOS و اندروید
  btn.addEventListener("touchstart", e => {
    e.preventDefault();
    e.stopPropagation();
    lastTouch = Date.now();
    handler();
  }, { passive: false });

  // pointerdown برای دسکتاپ و مرورگرهای مدرن
  btn.addEventListener("pointerdown", e => {
    // اگه همین الان touchstart اجرا شده، دوباره اجرا نکن
    if (Date.now() - lastTouch < 500) return;
    e.preventDefault();
    handler();
  });
}

bindButton(leftBtn, moveLeft);
bindButton(rightBtn, moveRight);

// جلوگیری از زوم و اسکرول روی موبایل
document.addEventListener("gesturestart", e => e.preventDefault());
document.addEventListener("gesturechange", e => e.preventDefault());

let touchStartY = 0;
document.addEventListener("touchstart", e => {
  if (e.touches.length === 1) {
    touchStartY = e.touches[0].clientY;
  } else if (e.touches.length > 1) {
    e.preventDefault();
  }
}, { passive: false });

document.addEventListener("touchmove", e => {
  if (e.touches.length > 1) {
    e.preventDefault();
    return;
  }
  // جلوگیری از pull-to-refresh
  if (e.touches.length === 1 && running) {
    e.preventDefault();
  }
}, { passive: false });

// جلوگیری از دابل تپ زوم
let lastTouchEnd = 0;
document.addEventListener("touchend", e => {
  const now = Date.now();
  if (now - lastTouchEnd <= 300) {
    e.preventDefault();
  }
  lastTouchEnd = now;
}, { passive: false });

// ===== شروع بازی =====
function startGame() {
  unlockAudio();
  running = false;

  if (animationId !== null) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }

  menu.classList.add("hidden");
  gameOver.classList.add("hidden");
  loading.classList.remove("hidden");

  // انتظار برای لود تصاویر (بدون decode که روی iOS مشکل داره)
  const waitImages = () => {
    return new Promise(resolve => {
      let count = 0;
      const total = 3;
      let resolved = false;
      const check = () => {
        if (resolved) return;
        count++;
        if (count >= total) {
          resolved = true;
          resolve();
        }
      };

      [character, obstacleImage, coinImage].forEach(img => {
        if (img.complete && img.naturalWidth > 0) {
          check();
        } else {
          img.addEventListener("load", check, { once: true });
          img.addEventListener("error", check, { once: true });
          setTimeout(check, 2500);
        }
      });
    });
  };

  waitImages().then(() => {
    // پخش موسیقی داخل handler مستقیم کاربر
    music.currentTime = 0;
    const playPromise = music.play();
    if (playPromise && playPromise.catch) {
      playPromise.catch(() => {
        const retry = () => {
          music.play().catch(() => {});
          document.removeEventListener("touchstart", retry);
          document.removeEventListener("click", retry);
        };
        document.addEventListener("touchstart", retry, { once: true });
        document.addEventListener("click", retry, { once: true });
      });
    }

    setTimeout(() => {
      loading.classList.add("hidden");
      hud.classList.remove("hidden");
      controls.classList.remove("hidden");

      lane = 1;
      score = 0;
      spawnTimer = 0;
      speed = difficultySettings[difficulty].speed;
      objects = [];
      previousObstacleLane = -1;

      scoreText.textContent = "0";
      running = true;
      lastTime = performance.now();
      animationId = requestAnimationFrame(update);
    }, 300);
  });
}

// بازگشت به منو
function goHome() {
  running = false;
  music.pause();

  if (animationId !== null) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }

  gameOver.classList.add("hidden");
  hud.classList.add("hidden");
  controls.classList.add("hidden");
  menu.classList.remove("hidden");

  objects = [];
  drawRoad();
  drawPlayer();
}

// دکمه‌ها
document.getElementById("start-btn").addEventListener("click", startGame);
document.getElementById("restart-btn").addEventListener("click", startGame);
document.getElementById("home-btn").addEventListener("click", goHome);

// نمایش اولیه
resize();
drawRoad();
drawPlayer();