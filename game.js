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

  const $ = id => document.getElementById(id);

  const menu = $("menu");
  const loading = $("loading");
  const gameOver = $("game-over");
  const hud = $("hud");
  const controls = $("controls");
  const shilaQuestion = $("shila-question");
  const shilaBlack = $("shila-black");

  const scoreText = $("score");
  const bestText = $("best");
  const finalScore = $("final-score");

  const character = new Image();
  character.src = "assets/character.png";

  const obstacleImage = new Image();
  obstacleImage.src = "assets/obstacle.png";

  const coinImage = new Image();
  coinImage.src = "assets/coin.png";

  const music = $("music");
  const coinSound = $("coin-sound");
  const deathSound = $("death-sound");

  let W = 0;
  let H = 0;

  let running = false;
  let lane = 1;
  let score = 0;
  let best = 0;

  try {
    best = Number(localStorage.getItem("arakBest") || 0);
  } catch (e) {
    best = 0;
  }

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

  if (bestText) bestText.textContent = best;

  // ===== آنلاک صدا (نسخه قوی برای iOS) =====
  let audioUnlocked = false;
  let audioUnlockAttempts = 0;

  function unlockAudio() {
    if (audioUnlocked) return;
    audioUnlockAttempts++;

    // روی iOS، هر صدا باید جدا آنلاک بشه
    let allPlayed = 0;
    const audios = [music, coinSound, deathSound].filter(a => a);

    if (audios.length === 0) {
      audioUnlocked = true;
      return;
    }

    audios.forEach(audio => {
      try {
        audio.load();
        audio.muted = true;
        const p = audio.play();

        if (p && p.then) {
          p.then(() => {
            audio.pause();
            audio.currentTime = 0;
            audio.muted = false;
            allPlayed++;
            if (allPlayed >= audios.length) {
              audioUnlocked = true;
              console.log("✅ صدا آنلاک شد");
            }
          }).catch(() => {
            audio.muted = false;
          });
        } else {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = false;
          allPlayed++;
          if (allPlayed >= audios.length) {
            audioUnlocked = true;
          }
        }
      } catch (e) {
        audio.muted = false;
      }
    });

    // اگه تا ۳ بار آنلاک نشد، بی‌خیال شو
    if (audioUnlockAttempts > 3) {
      audioUnlocked = true;
    }
  }

  // آنلاک روی هر تعامل (نه فقط یک بار!)
  ["touchstart", "touchend", "click", "keydown", "pointerdown"].forEach(evt => {
    document.addEventListener(evt, function onInteract() {
      unlockAudio();
      // وقتی آنلاک شد، listener رو حذف کن
      if (audioUnlocked) {
        ["touchstart", "touchend", "click", "keydown", "pointerdown"].forEach(e => {
          document.removeEventListener(e, onInteract);
        });
      }
    }, { passive: true });
  });

  function safePlay(audio) {
    if (!audio) return;
    try {
      audio.muted = false;
      audio.currentTime = 0;
      const p = audio.play();
      if (p && p.catch) {
        p.catch(() => {
          // اگه بلاک شد، دوباره آنلاک کن
          audioUnlocked = false;
          unlockAudio();
        });
      }
    } catch (e) {}
  }

  // ===== انتخاب سختی =====
  const difficultyButtons = document.querySelectorAll(".difficulty button[data-level]");
  if (difficultyButtons.length) {
    difficultyButtons.forEach(button => {
      button.addEventListener("click", () => {
        if (running) return;
        difficulty = button.dataset.level || "easy";
        difficultyButtons.forEach(b => b.classList.remove("selected"));
        button.classList.add("selected");
      });
    });
  }

  // ===== resize =====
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

  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", () => {
    setTimeout(resize, 150);
  });

  // ===== جاده =====
  function roadWidth(y) {
    return W * (0.13 + y * 0.34);
  }

  function laneX(index, y) {
    const width = roadWidth(y);
    const left = W / 2 - width;
    const laneWidth = width * 2 / 3;
    return left + laneWidth * (index + 0.5);
  }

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

  function drawImageOrFallback(img, x, y, w, h, color) {
    if (img && img.complete && img.naturalWidth > 0) {
      try {
        ctx.drawImage(img, x - w / 2, y - h, w, h);
        return;
      } catch (e) {}
    }
    ctx.fillStyle = color;
    ctx.fillRect(x - w / 2, y - h, w, h);
  }

  function drawPlayer() {
    const y = H * 0.88;
    const x = laneX(lane, 0.88);
    const width = Math.min(W * 0.20, 125);
    const height = Math.min(H * 0.22, 160);
    drawImageOrFallback(character, x, y, width, height, "#b52222");
  }

  function getObjectSize(objY) {
    const scale = Math.min(0.28 + objY * 0.95, 1.35);
    return Math.min(W * 0.18, 105) * scale;
  }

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

  function collectCoin() {
    score++;
    if (scoreText) scoreText.textContent = score;
    safePlay(coinSound);

    if (score > best) {
      best = score;
      if (bestText) bestText.textContent = best;
      try {
        localStorage.setItem("arakBest", best);
      } catch (e) {}
    }
  }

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

  function die() {
    if (!running) return;
    running = false;
    if (music) music.pause();
    safePlay(deathSound);

    if (finalScore) finalScore.textContent = score;
    if (hud) hud.classList.add("hidden");
    if (controls) controls.classList.add("hidden");
    if (gameOver) gameOver.classList.remove("hidden");

    if (animationId !== null) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }
  }

  function update(timestamp) {
    if (!running) return;

    const delta = Math.min((timestamp - lastTime) / 1000 || 0, 0.05);
    lastTime = timestamp;

    drawRoad();

    const settings = difficultySettings[difficulty] || difficultySettings.easy;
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

  // ===== حرکت =====
  function moveLeft() {
    if (!running) return;
    if (lane > 0) lane--;
  }

  function moveRight() {
    if (!running) return;
    if (lane < 2) lane++;
  }

  document.addEventListener("keydown", e => {
    if (e.key === "ArrowLeft") { e.preventDefault(); moveLeft(); }
    if (e.key === "ArrowRight") { e.preventDefault(); moveRight(); }
  });

  // ===== دکمه‌های لمسی با flag محافظ =====
  function bindButton(btn, handler) {
    if (!btn) return;

    let lastTouch = 0;
    let touchHandled = false;

    const onTouchStart = e => {
      e.preventDefault();
      e.stopPropagation();
      if (touchHandled) return;
      touchHandled = true;
      lastTouch = Date.now();
      handler();
      setTimeout(() => { touchHandled = false; }, 400);
    };

    const onPointerDown = e => {
      if (Date.now() - lastTouch < 500) return;
      if (e.pointerType === "touch") return;
      e.preventDefault();
      handler();
    };

    const onClick = e => {
      e.preventDefault();
      if (Date.now() - lastTouch < 500) return;
      handler();
    };

    if ("ontouchstart" in window) {
      btn.addEventListener("touchstart", onTouchStart, { passive: false });
    }
    btn.addEventListener("pointerdown", onPointerDown);
    btn.addEventListener("click", onClick);
  }

  bindButton($("left-btn"), moveLeft);
  bindButton($("right-btn"), moveRight);

  // ===== جلوگیری از زوم =====
  try {
    document.addEventListener("gesturestart", e => e.preventDefault());
  } catch (e) {}

  document.addEventListener("touchmove", e => {
    if (e.touches.length > 1) {
      e.preventDefault();
    }
  }, { passive: false });

  let lastTouchEnd = 0;
  document.addEventListener("touchend", e => {
    const now = Date.now();
    if (now - lastTouchEnd <= 300) {
      e.preventDefault();
    }
    lastTouchEnd = now;
  }, { passive: false });

  // ===== لود تصاویر با retry =====
  function loadImageWithRetry(img, src, retries) {
    return new Promise(resolve => {
      let attempts = 0;
      const maxAttempts = retries || 3;

      const tryLoad = () => {
        attempts++;

        const onLoad = () => {
          cleanup();
          resolve(true);
        };

        const onError = () => {
          cleanup();
          if (attempts < maxAttempts) {
            setTimeout(tryLoad, 500);
          } else {
            resolve(false);
          }
        };

        const cleanup = () => {
          img.removeEventListener("load", onLoad);
          img.removeEventListener("error", onError);
        };

        img.addEventListener("load", onLoad, { once: true });
        img.addEventListener("error", onError, { once: true });

        const separator = src.includes("?") ? "&" : "?";
        img.src = attempts === 1 ? src : src + separator + "retry=" + attempts;
      };

      tryLoad();
    });
  }

  // ===== دکمه شیلا =====
  function bindSimple(btn, handler) {
    if (!btn) return;
    let handled = false;
    const wrapped = e => {
      e.preventDefault();
      e.stopPropagation();
      if (handled) return;
      handled = true;
      handler();
      setTimeout(() => { handled = false; }, 400);
    };
    btn.addEventListener("click", wrapped, { passive: false });
    btn.addEventListener("touchstart", wrapped, { passive: false });
  }

  bindSimple($("shila-btn"), () => {
    if (running) return;
    if (menu) menu.classList.add("hidden");
    if (shilaQuestion) shilaQuestion.classList.remove("hidden");
  });

  bindSimple($("shila-yes"), () => {
    if (shilaQuestion) shilaQuestion.classList.add("hidden");
    if (shilaBlack) shilaBlack.classList.remove("hidden");
  });

  bindSimple($("shila-no"), () => {
    if (shilaQuestion) shilaQuestion.classList.add("hidden");
    if (menu) menu.classList.remove("hidden");
  });

  // ===== شروع بازی =====
  function startGame() {
    unlockAudio();
    running = false;

    if (animationId !== null) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }

    if (menu) menu.classList.add("hidden");
    if (gameOver) gameOver.classList.add("hidden");
    if (shilaQuestion) shilaQuestion.classList.add("hidden");
    if (shilaBlack) shilaBlack.classList.add("hidden");
    if (loading) loading.classList.remove("hidden");

    const loadPromises = [
      loadImageWithRetry(character, "assets/character.png", 3),
      loadImageWithRetry(obstacleImage, "assets/obstacle.png", 3),
      loadImageWithRetry(coinImage, "assets/coin.png", 3)
    ];

    Promise.all(loadPromises).then(() => {
      // موسیقی: داخل handler مستقیم کاربر
      if (music) {
        music.muted = false;
        music.currentTime = 0;
        const playPromise = music.play();
        if (playPromise && playPromise.catch) {
          playPromise.catch(() => {
            // iOS بلاک کرد: روی اولین تعامل بعدی دوباره تلاش کن
            const retry = () => {
              music.muted = false;
              music.play().catch(() => {});
              document.removeEventListener("touchstart", retry);
              document.removeEventListener("click", retry);
            };
            document.addEventListener("touchstart", retry, { once: true, passive: true });
            document.addEventListener("click", retry, { once: true });
          });
        }
      }

      setTimeout(() => {
        if (loading) loading.classList.add("hidden");
        if (hud) hud.classList.remove("hidden");
        if (controls) controls.classList.remove("hidden");

        lane = 1;
        score = 0;
        spawnTimer = 0;
        speed = (difficultySettings[difficulty] || difficultySettings.easy).speed;
        objects = [];
        previousObstacleLane = -1;

        if (scoreText) scoreText.textContent = "0";
        running = true;
        lastTime = performance.now();
        animationId = requestAnimationFrame(update);
      }, 300);
    });
  }

  function goHome() {
    running = false;
    if (music) music.pause();

    if (animationId !== null) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }

    if (gameOver) gameOver.classList.add("hidden");
    if (hud) hud.classList.add("hidden");
    if (controls) controls.classList.add("hidden");
    if (shilaQuestion) shilaQuestion.classList.add("hidden");
    if (shilaBlack) shilaBlack.classList.add("hidden");
    if (menu) menu.classList.remove("hidden");

    objects = [];
    drawRoad();
    drawPlayer();
  }

  bindSimple($("start-btn"), startGame);
  bindSimple($("restart-btn"), startGame);
  bindSimple($("home-btn"), goHome);

  // ===== شروع اولیه =====
  function init() {
    resize();
    drawRoad();
    drawPlayer();
    console.log("✅ بازی با موفقیت لود شد");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();