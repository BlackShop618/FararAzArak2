(function () {
  "use strict";

  const canvas = document.getElementById("game");
  if (!canvas) return;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const $ = id => document.getElementById(id);

  // ===== صفحات =====
  const nameScreen = $("name-screen");
  const nameInput = $("name-input");
  const nameSubmit = $("name-submit");
  const menu = $("menu");
  const loading = $("loading");
  const gameOver = $("game-over");
  const hud = $("hud");
  const controls = $("controls");
  const shilaBlack = $("shila-black");

  // ===== HUD =====
  const scoreText = $("score");
  const bestText = $("best");
  const distanceText = $("distance");
  const finalScore = $("final-score");
  const finalDistance = $("final-distance");

  // ===== تصاویر =====
  const character = new Image();
  character.src = "assets/character.png";
  const obstacleImage = new Image();
  obstacleImage.src = "assets/obstacle.png";
  const coinImage = new Image();
  coinImage.src = "assets/coin.png";

  // ===== صداها =====
  const music = $("music");
  const coinSound = $("coin-sound");
  const deathSound = $("death-sound");

  // ===== متغیرها =====
  let W = 0, H = 0;
  let running = false;
  let lane = 1;
  let score = 0;
  let best = 0;
  let distance = 0;
  let playerName = "";

  try { best = Number(localStorage.getItem("arakBest") || 0); } catch (e) { best = 0; }

  let objects = [];
  let lastTime = 0;
  let spawnTimer = 0;
  let speed = 0.16;
  let animationId = null;
  let difficulty = "easy";
  let previousObstacleLane = -1;
  let frameCount = 0;
  let fpsUpdateTime = 0;

  // ===== کاهش کیفیت روی موبایل =====
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints && navigator.maxTouchPoints > 1);

  // ===== نام‌های ممنوع =====
  const BANNED_NAMES = ["شیلا", "فاطمه", "زهرا", "علی"];

  // ===== سطح‌بندی =====
  const difficultySettings = {
    easy: { speed: 0.14, spawn: 2.4, increase: 0.0003, maxSpeed: 0.30, coinChance: 0.60 },
    normal: { speed: 0.22, spawn: 1.9, increase: 0.0008, maxSpeed: 0.45, coinChance: 0.52 },
    hard: { speed: 0.34, spawn: 1.4, increase: 0.0012, maxSpeed: 0.62, coinChance: 0.45 }
  };

  if (bestText) bestText.textContent = best;

  // ===== مدیریت صفحه نام برای موبایل =====
  function showNameScreen() {
    if (!nameScreen) return;
    nameScreen.classList.remove("hidden");
    document.body.classList.add("name-active");
    setTimeout(() => {
      if (nameInput) {
        nameInput.focus();
        nameInput.click();
      }
    }, 300);
  }

  function hideNameScreen() {
    if (!nameScreen) return;
    nameScreen.classList.add("hidden");
    document.body.classList.remove("name-active");
    if (nameInput) nameInput.blur();
  }

  // ===== کنترل جهت =====
  const FLIP_DIRECTION = false;

  function moveLeft() {
    if (!running) return;
    if (FLIP_DIRECTION) { if (lane < 2) lane++; }
    else { if (lane > 0) lane--; }
  }

  function moveRight() {
    if (!running) return;
    if (FLIP_DIRECTION) { if (lane > 0) lane--; }
    else { if (lane < 2) lane++; }
  }

  // ===== Web Audio API =====
  let audioCtx = null;
  let coinBuffer = null;
  let deathBuffer = null;

  function initWebAudio() {
    if (audioCtx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume();
      loadBuffer("assets/coin.m4a", "coin");
      loadBuffer("assets/coin.mp3", "coin");
      loadBuffer("assets/death.m4a", "death");
      loadBuffer("assets/death.mp3", "death");
    } catch (e) {}
  }

  function loadBuffer(url, type) {
    if (!audioCtx) return;
    if (type === "coin" && coinBuffer) return;
    if (type === "death" && deathBuffer) return;
    fetch(url)
      .then(res => { if (!res.ok) throw new Error("404"); return res.arrayBuffer(); })
      .then(data => audioCtx.decodeAudioData(data))
      .then(buffer => {
        if (type === "coin") coinBuffer = buffer;
        if (type === "death") deathBuffer = buffer;
      })
      .catch(() => {});
  }

  function playBuffer(buffer) {
    if (!audioCtx || !buffer) return;
    try {
      if (audioCtx.state === "suspended") audioCtx.resume();
      const source = audioCtx.createBufferSource();
      source.buffer = buffer;
      source.connect(audioCtx.destination);
      source.start(0);
    } catch (e) {}
  }

  function playCoinSound() {
    if (coinBuffer) playBuffer(coinBuffer);
    else safePlay(coinSound);
  }

  function playDeathSound() {
    if (deathBuffer) playBuffer(deathBuffer);
    else safePlay(deathSound);
  }

  function safePlay(audio) {
    if (!audio) return;
    try { audio.currentTime = 0; audio.play().catch(() => {}); } catch (e) {}
  }

  let audioUnlocked = false;
  function firstUnlock() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    initWebAudio();
  }
  document.addEventListener("touchstart", firstUnlock, { passive: true });
  document.addEventListener("click", firstUnlock, { passive: true });
  document.addEventListener("keydown", firstUnlock, { passive: true });

  // ===== انتخاب سختی =====
  document.querySelectorAll(".difficulty button[data-level]").forEach(button => {
    button.addEventListener("click", () => {
      if (running) return;
      difficulty = button.dataset.level || "easy";
      document.querySelectorAll(".difficulty button").forEach(b => b.classList.remove("selected"));
      button.classList.add("selected");
    });
  });

  // ===== resize =====
  function resize() {
    const rawDpr = window.devicePixelRatio || 1;
    const maxDpr = isMobile ? 1.5 : 2;
    const dpr = Math.min(rawDpr, maxDpr);

    W = window.innerWidth || document.documentElement.clientWidth || 800;
    H = window.innerHeight || document.documentElement.clientHeight || 600;

    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;

    drawRoad();
    drawObjects();
    drawPlayer();
  }

  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", () => setTimeout(resize, 150));

  // ===== جاده =====
  function roadWidth(y) { return W * (0.13 + y * 0.34); }

  function laneX(index, y) {
    const width = roadWidth(y);
    const left = W / 2 - width;
    const laneWidth = width * 2 / 3;
    return left + laneWidth * (index + 0.5);
  }

  // ===== کش جاده =====
  let roadCache = null;
  let roadCacheKey = "";

  function drawRoad() {
    const key = W + "x" + H;
    if (roadCache && roadCacheKey === key) {
      ctx.drawImage(roadCache, 0, 0, W, H);
      return;
    }

    const offCanvas = document.createElement("canvas");
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    offCanvas.width = Math.floor(W * dpr);
    offCanvas.height = Math.floor(H * dpr);
    const octx = offCanvas.getContext("2d");
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);

    octx.fillStyle = "#b9a17c";
    octx.fillRect(0, 0, W, H);

    octx.fillStyle = "#826343";
    octx.beginPath();
    octx.moveTo(W / 2 - roadWidth(0), H * 0.28);
    octx.lineTo(W / 2 + roadWidth(0), H * 0.28);
    octx.lineTo(W / 2 + roadWidth(1), H);
    octx.lineTo(W / 2 - roadWidth(1), H);
    octx.closePath();
    octx.fill();

    octx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    octx.lineWidth = Math.max(2, W * 0.004);
    octx.lineCap = "round";
    octx.beginPath();
    octx.moveTo(laneX(0.5, 0), H * 0.28);
    octx.lineTo(laneX(0.5, 1), H);
    octx.stroke();
    octx.beginPath();
    octx.moveTo(laneX(1.5, 0), H * 0.28);
    octx.lineTo(laneX(1.5, 1), H);
    octx.stroke();

    roadCache = offCanvas;
    roadCacheKey = key;

    ctx.drawImage(roadCache, 0, 0, W, H);
  }

  function drawImageOrFallback(img, x, y, w, h, color) {
    if (img && img.complete && img.naturalWidth > 0) {
      try { ctx.drawImage(img, x - w / 2, y - h, w, h); return; } catch (e) {}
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
    const settings = difficultySettings[difficulty] || difficultySettings.easy;
    let objectLane = Math.floor(Math.random() * 3);

    if (Math.random() < 0.75 && objectLane === previousObstacleLane) {
      objectLane = (objectLane + 1 + Math.floor(Math.random() * 2)) % 3;
    }

    const type = Math.random() < settings.coinChance ? "coin" : "obstacle";

    if (type === "coin") {
      const tooClose = objects.some(
        obj => obj.lane === objectLane && obj.y < 0.20 && obj.type === "obstacle"
      );
      if (tooClose) objectLane = (objectLane + 1) % 3;
    }

    if (type === "obstacle") {
      const tooClose = objects.some(
        obj => obj.lane === objectLane && obj.y < 0.20 && obj.type === "coin"
      );
      if (tooClose) objectLane = (objectLane + 1) % 3;
      previousObstacleLane = objectLane;
    }

    objects.push({ lane: objectLane, y: 0, type, collected: false });
  }

  function drawObjects() {
    for (let i = 0; i < objects.length; i++) {
      const obj = objects[i];
      const x = laneX(obj.lane, obj.y);
      const y = H * (0.28 + obj.y * 0.72);
      const size = getObjectSize(obj.y);
      if (y - size > H + 50) continue;
      if (obj.type === "coin") {
        drawImageOrFallback(coinImage, x, y, size * 0.75, size * 0.75, "#ffcf35");
      } else {
        drawImageOrFallback(obstacleImage, x, y, size, size, "#393939");
      }
    }
  }

  function collectCoin() {
    score++;
    if (scoreText) scoreText.textContent = score;
    playCoinSound();
    if (score > best) {
      best = score;
      if (bestText) bestText.textContent = best;
      try { localStorage.setItem("arakBest", best); } catch (e) {}
    }
  }

  function checkCollision(obj) {
    if (obj.collected) return;
    if (obj.y >= 0.78 && obj.y <= 0.96 && obj.lane === lane) {
      if (obj.type === "coin") { obj.collected = true; collectCoin(); }
      else die();
    }
  }

  function die() {
    if (!running) return;
    running = false;
    if (music) music.pause();
    playDeathSound();
    if (finalScore) finalScore.textContent = score;
    if (finalDistance) finalDistance.textContent = Math.floor(distance);
    if (hud) hud.classList.add("hidden");
    if (controls) controls.classList.add("hidden");
    if (gameOver) gameOver.classList.remove("hidden");
    if (animationId !== null) { cancelAnimationFrame(animationId); animationId = null; }
  }

  function updateDistance() {
    if (distanceText) distanceText.textContent = Math.floor(distance);
  }

  function update(timestamp) {
    if (!running) return;

    frameCount++;
    if (timestamp - fpsUpdateTime >= 1000) {
      frameCount = 0;
      fpsUpdateTime = timestamp;
    }

    const delta = Math.min((timestamp - lastTime) / 1000 || 0, 0.05);
    lastTime = timestamp;

    drawRoad();

    const settings = difficultySettings[difficulty] || difficultySettings.easy;
    speed = Math.min(settings.speed + score * settings.increase, settings.maxSpeed);

    distance += speed * delta * 12;

    spawnTimer += delta;
    if (spawnTimer >= settings.spawn) {
      spawnObject();
      spawnTimer = 0;
    }

    for (let i = 0; i < objects.length; i++) {
      const obj = objects[i];
      const speedMultiplier = obj.y > 0.95 ? 2.5 : 1.0;
      obj.y += speed * delta * 0.72 * speedMultiplier;
      checkCollision(obj);
    }

    let writeIdx = 0;
    for (let i = 0; i < objects.length; i++) {
      const obj = objects[i];
      if (obj.collected) continue;
      const screenY = H * (0.28 + obj.y * 0.72);
      const size = getObjectSize(obj.y);
      if ((screenY - size) < H + 100) {
        objects[writeIdx++] = obj;
      }
    }
    objects.length = writeIdx;

    drawObjects();
    drawPlayer();

    if (frameCount % 10 === 0) {
      updateDistance();
    }

    if (running) animationId = requestAnimationFrame(update);
  }

  document.addEventListener("keydown", e => {
    if (e.key === "ArrowLeft") { e.preventDefault(); moveLeft(); }
    if (e.key === "ArrowRight") { e.preventDefault(); moveRight(); }
  });

  function bindButton(btn, handler) {
    if (!btn) return;
    let lastTouch = 0;
    let touchHandled = false;
    btn.addEventListener("touchstart", e => {
      e.preventDefault(); e.stopPropagation();
      if (touchHandled) return;
      touchHandled = true;
      lastTouch = Date.now();
      handler();
      setTimeout(() => { touchHandled = false; }, 300);
    }, { passive: false });
    btn.addEventListener("pointerdown", e => {
      if (Date.now() - lastTouch < 400) return;
      if (e.pointerType === "touch") return;
      e.preventDefault();
      handler();
    });
    btn.addEventListener("click", e => {
      e.preventDefault();
      if (Date.now() - lastTouch < 400) return;
      handler();
    });
  }

  bindButton($("left-btn"), moveLeft);
  bindButton($("right-btn"), moveRight);

  try { document.addEventListener("gesturestart", e => e.preventDefault()); } catch (e) {}
  document.addEventListener("touchmove", e => {
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });

  let lastTouchEnd = 0;
  document.addEventListener("touchend", e => {
    const now = Date.now();
    if (now - lastTouchEnd <= 300) e.preventDefault();
    lastTouchEnd = now;
  }, { passive: false });

  function loadImageWithRetry(img, src, retries) {
    return new Promise(resolve => {
      let attempts = 0;
      const maxAttempts = retries || 3;
      const tryLoad = () => {
        attempts++;
        const onLoad = () => { cleanup(); resolve(true); };
        const onError = () => {
          cleanup();
          if (attempts < maxAttempts) setTimeout(tryLoad, 500);
          else resolve(false);
        };
        const cleanup = () => {
          img.removeEventListener("load", onLoad);
          img.removeEventListener("error", onError);
        };
        img.addEventListener("load", onLoad, { once: true });
        img.addEventListener("error", onError, { once: true });
        const sep = src.includes("?") ? "&" : "?";
        img.src = attempts === 1 ? src : src + sep + "retry=" + attempts;
      };
      tryLoad();
    });
  }

  function bindSimple(btn, handler) {
    if (!btn) return;
    let handled = false;
    const wrapped = e => {
      e.preventDefault(); e.stopPropagation();
      if (handled) return;
      handled = true;
      handler();
      setTimeout(() => { handled = false; }, 400);
    };
    btn.addEventListener("click", wrapped, { passive: false });
    btn.addEventListener("touchstart", wrapped, { passive: false });
  }

  // ===== بررسی نام =====
  function checkName(name) {
    const clean = name.trim();
    if (!clean) return false;
    return BANNED_NAMES.includes(clean);
  }

  // ===== ارسال نام =====
  function submitName() {
    if (!nameInput) return;
    const name = (nameInput.value || "").trim();
    if (!name) {
      nameInput.focus();
      return;
    }

    playerName = name;
    hideNameScreen();

    if (checkName(name)) {
      if (shilaBlack) shilaBlack.classList.remove("hidden");
      return;
    }

    if (menu) menu.classList.remove("hidden");
  }

  bindSimple(nameSubmit, submitName);

  if (nameInput) {
    nameInput.addEventListener("keydown", e => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitName();
      }
    });
  }

  // ===== شروع بازی =====
  function startGame() {
    initWebAudio();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();

    running = false;
    if (animationId !== null) { cancelAnimationFrame(animationId); animationId = null; }

    if (menu) menu.classList.add("hidden");
    if (gameOver) gameOver.classList.add("hidden");
    if (loading) loading.classList.remove("hidden");

    const loadPromises = [
      loadImageWithRetry(character, "assets/character.png", 3),
      loadImageWithRetry(obstacleImage, "assets/obstacle.png", 3),
      loadImageWithRetry(coinImage, "assets/coin.png", 3)
    ];

    Promise.all(loadPromises).then(() => {
      if (music) {
        music.currentTime = 0;
        const playPromise = music.play();
        if (playPromise && playPromise.catch) {
          playPromise.catch(() => {
            const retry = () => {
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
        distance = 0;
        spawnTimer = 0;
        speed = (difficultySettings[difficulty] || difficultySettings.easy).speed;
        objects = [];
        previousObstacleLane = -1;

        if (scoreText) scoreText.textContent = "0";
        if (distanceText) distanceText.textContent = "0";
        running = true;
        lastTime = performance.now();
        fpsUpdateTime = lastTime;
        frameCount = 0;
        animationId = requestAnimationFrame(update);
      }, 300);
    });
  }

  // ===== بازگشت به منو =====
  function goHome() {
    running = false;
    if (music) music.pause();
    if (animationId !== null) { cancelAnimationFrame(animationId); animationId = null; }
    if (gameOver) gameOver.classList.add("hidden");
    if (hud) hud.classList.add("hidden");
    if (controls) controls.classList.add("hidden");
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
    showNameScreen();
    resize();
    drawRoad();
    drawPlayer();
    console.log("✅ بازی لود شد - Mobile:", isMobile);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();