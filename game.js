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
  easy: {
    speed: 0.16,
    spawn: 2.1,
    increase: 0.0005,
    maxSpeed: 0.35
  },
  normal: {
    speed: 0.23,
    spawn: 1.7,
    increase: 0.001,
    maxSpeed: 0.48
  },
  hard: {
    speed: 0.32,
    spawn: 1.3,
    increase: 0.0015,
    maxSpeed: 0.60
  }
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

// تنظیم اندازه صفحه
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  W = window.innerWidth;
  H = window.innerHeight;

  canvas.width = W * dpr;
  canvas.height = H * dpr;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // همیشه صحنه رو دوباره رسم کن
  drawRoad();
  drawObjects();
  drawPlayer();
}

window.addEventListener("resize", resize);

// عرض جاده: باریک‌تر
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

// جاده خاکی با سه لاین مشخص
function drawRoad() {
  // پس‌زمینه (خاک اطراف جاده)
  ctx.fillStyle = "#b9a17c";
  ctx.fillRect(0, 0, W, H);

  // بدنه جاده
  ctx.fillStyle = "#826343";
  ctx.beginPath();
  ctx.moveTo(W / 2 - roadWidth(0), H * 0.28);
  ctx.lineTo(W / 2 + roadWidth(0), H * 0.28);
  ctx.lineTo(W / 2 + roadWidth(1), H);
  ctx.lineTo(W / 2 - roadWidth(1), H);
  ctx.closePath();
  ctx.fill();

  // خطوط جداکننده سه لاین
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = Math.max(2, W * 0.004);
  ctx.lineCap = "round";

  // خط اول: بین لاین 0 و 1
  const topLeft1 = laneX(0.5, 0);
  const bottomLeft1 = laneX(0.5, 1);

  ctx.beginPath();
  ctx.moveTo(topLeft1, H * 0.28);
  ctx.lineTo(bottomLeft1, H);
  ctx.stroke();

  // خط دوم: بین لاین 1 و 2
  const topRight1 = laneX(1.5, 0);
  const bottomRight1 = laneX(1.5, 1);

  ctx.beginPath();
  ctx.moveTo(topRight1, H * 0.28);
  ctx.lineTo(bottomRight1, H);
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

// محاسبه اندازه مانع بر اساس y
function getObjectSize(objY) {
  const scale = Math.min(0.28 + objY * 0.95, 1.35);
  return Math.min(W * 0.18, 105) * scale;
}

// تولید مانع و سکه
function spawnObject() {
  let objectLane = Math.floor(Math.random() * 3);

  // جلوگیری از تکرار پشت سر هم مانع در یک لاین
  if (Math.random() < 0.75 && objectLane === previousObstacleLane) {
    objectLane = (objectLane + 1 + Math.floor(Math.random() * 2)) % 3;
  }

  const type = Math.random() < 0.65 ? "obstacle" : "coin";

  // جلوگیری از قرار گرفتن سکه روی مانع در همان لاین
  if (type === "coin") {
    const tooClose = objects.some(
      obj => obj.lane === objectLane && obj.y < 0.15 && obj.type === "obstacle"
    );
    if (tooClose) {
      objectLane = (objectLane + 1) % 3;
    }
  }

  if (type === "obstacle") {
    previousObstacleLane = objectLane;
  }

  objects.push({
    lane: objectLane,
    y: 0,
    type,
    collected: false
  });
}

// رسم موانع و سکه‌ها
function drawObjects() {
  objects.forEach(obj => {
    const x = laneX(obj.lane, obj.y);
    const y = H * (0.28 + obj.y * 0.72);

    const size = getObjectSize(obj.y);

    // اگه مانع کاملاً از پایین صفحه خارج شده، رسم نکن
    if (y - size > H + 50) return;

    if (obj.type === "coin") {
      drawImageOrFallback(
        coinImage,
        x,
        y,
        size * 0.75,
        size * 0.75,
        "#ffcf35"
      );
    } else {
      drawImageOrFallback(
        obstacleImage,
        x,
        y,
        size,
        size,
        "#393939"
      );
    }
  });
}

// گرفتن سکه
function collectCoin() {
  score++;
  scoreText.textContent = score;

  coinSound.currentTime = 0;
  coinSound.play().catch(() => {});

  if (score > best) {
    best = score;
    bestText.textContent = best;
    localStorage.setItem("arakBest", best);
  }
}

// برخورد
function checkCollision(obj) {
  if (obj.collected) return;

  // بازه بزرگ‌تر برای جلوگیری از جا افتادن با delta بزرگ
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

  deathSound.currentTime = 0;
  deathSound.play().catch(() => {});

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

  // آپدیت سرعت قبل از حرکت موانع
  speed = Math.min(
    settings.speed + score * settings.increase,
    settings.maxSpeed
  );

  spawnTimer += delta;

  if (spawnTimer >= settings.spawn) {
    spawnObject();
    spawnTimer = 0;
  }

  // حرکت موانع
  objects.forEach(obj => {
    // بعد از رد شدن از شخصیت، سریع‌تر بره تا زودتر از صفحه خارج بشه
    const speedMultiplier = obj.y > 0.95 ? 2.5 : 1.0;
    obj.y += speed * delta * 0.72 * speedMultiplier;
    checkCollision(obj);
  });

  // فقط وقتی کاملاً از صفحه خارج شدن حذف کن
  objects = objects.filter(obj => {
    if (obj.collected) return false;

    const screenY = H * (0.28 + obj.y * 0.72);
    const size = getObjectSize(obj.y);

    // اگه بالای مانع از پایین صفحه رد شده، حذف کن
    return (screenY - size) < H + 100;
  });

  drawObjects();
  drawPlayer();

  if (running) {
    animationId = requestAnimationFrame(update);
  }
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
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    moveLeft();
  }

  if (e.key === "ArrowRight") {
    e.preventDefault();
    moveRight();
  }
});

// کنترل موبایل
document.getElementById("left-btn").addEventListener("pointerdown", e => {
  e.preventDefault();
  moveLeft();
});

document.getElementById("right-btn").addEventListener("pointerdown", e => {
  e.preventDefault();
  moveRight();
});

// شروع بازی
function startGame() {
  running = false;

  if (animationId !== null) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }

  menu.classList.add("hidden");
  gameOver.classList.add("hidden");
  loading.classList.remove("hidden");

  Promise.all([
    character.decode().catch(() => {}),
    obstacleImage.decode().catch(() => {}),
    coinImage.decode().catch(() => {})
  ]).then(() => {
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

      music.currentTime = 0;
      music.play().catch(() => {});

      running = true;
      lastTime = performance.now();

      animationId = requestAnimationFrame(update);
    }, 700);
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

  // پاک کردن موانع و رسم صحنه خالی
  objects = [];
  drawRoad();
  drawPlayer();
}

// دکمه‌ها
document.getElementById("start-btn")
  .addEventListener("click", startGame);

document.getElementById("restart-btn")
  .addEventListener("click", startGame);

document.getElementById("home-btn")
  .addEventListener("click", goHome);

// نمایش اولیه
resize();
drawRoad();
drawPlayer();