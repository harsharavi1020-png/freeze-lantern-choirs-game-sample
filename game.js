(() => {
  "use strict";

  // --- DOM References ---
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const hud = document.getElementById("hud");
  const hudScore = document.getElementById("hud-score");
  const hudFrozen = document.getElementById("hud-frozen");
  const hudTime = document.getElementById("hud-time");
  const controlsHint = document.getElementById("controls-hint");

  const overlayTitle = document.getElementById("overlay-title");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayGameOver = document.getElementById("overlay-gameover");

  const finalScore = document.getElementById("final-score");
  const finalFrozen = document.getElementById("final-frozen");

  const btnStart = document.getElementById("btn-start");
  const btnResume = document.getElementById("btn-resume");
  const btnPause = document.getElementById("btn-pause");
  const btnMute = document.getElementById("btn-mute");
  const btnRestart = document.getElementById("btn-restart");
  const btnRestartPause = document.getElementById("btn-restart-pause");

  // --- Constants & Choir Scale (Pentatonic Hz) ---
  const CHOIR_NOTES = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
  const ROUND_DURATION = 60;
  const SPAWN_INTERVAL = 1.1;

  // --- Game State ---
  const state = {
    mode: "title", // "title" | "playing" | "paused" | "gameover"
    width: 0,
    height: 0,
    score: 0,
    frozenCount: 0,
    timeLeft: ROUND_DURATION,
    spawnTimer: 0,
    muted: false,
    lastFrame: 0,
    lanterns: [],
    snowflakes: [],
    audioCtx: null,
  };

  // --- Canvas Sizing ---
  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = window.innerWidth;
    state.height = window.innerHeight;
    canvas.width = Math.floor(state.width * dpr);
    canvas.height = Math.floor(state.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // --- Audio Helper (Web Audio Chimes) ---
  function playChime(noteIndex) {
    if (state.muted) return;
    if (!state.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      state.audioCtx = new AudioCtx();
    }
    if (state.audioCtx.state === "suspended") {
      state.audioCtx.resume();
    }

    const now = state.audioCtx.currentTime;
    const freq = CHOIR_NOTES[noteIndex % CHOIR_NOTES.length];
    const osc = state.audioCtx.createOscillator();
    const gain = state.audioCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);

    osc.connect(gain);
    gain.connect(state.audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  // --- Entities ---
  function initSnowflakes() {
    state.snowflakes = Array.from({ length: 65 }, () => ({
      x: Math.random() * state.width,
      y: Math.random() * state.height,
      r: 1 + Math.random() * 2.2,
      vy: 18 + Math.random() * 28,
      drift: (Math.random() - 0.5) * 16,
    }));
  }

  function spawnLantern() {
    const noteIndex = Math.floor(Math.random() * CHOIR_NOTES.length);
    const radius = 22 + Math.random() * 10;
    const fromLeft = Math.random() < 0.5;
    state.lanterns.push({
      x: fromLeft ? -radius : state.width + radius,
      y: 90 + Math.random() * Math.max(120, state.height - 200),
      vx: (fromLeft ? 1 : -1) * (55 + Math.random() * 55),
      bobOffset: Math.random() * Math.PI * 2,
      radius,
      noteIndex,
      frozen: false,
      freezeFade: 1,
    });
  }

  // --- Game Flow ---
  function setMode(nextMode) {
    state.mode = nextMode;
    overlayTitle.classList.toggle("hidden", nextMode !== "title");
    overlayPause.classList.toggle("hidden", nextMode !== "paused");
    overlayGameOver.classList.toggle("hidden", nextMode !== "gameover");
    hud.classList.toggle("hidden", nextMode === "title");
    controlsHint.classList.toggle("hidden", nextMode !== "playing");
  }

  function startGame() {
    state.score = 0;
    state.frozenCount = 0;
    state.timeLeft = ROUND_DURATION;
    state.spawnTimer = 0.2;
    state.lanterns = [];
    updateHUD();
    setMode("playing");
    spawnLantern();
  }

  function togglePause() {
    if (state.mode === "playing") {
      setMode("paused");
    } else if (state.mode === "paused") {
      setMode("playing");
      state.lastFrame = performance.now();
    }
  }

  function endGame() {
    finalScore.textContent = String(state.score);
    finalFrozen.textContent = String(state.frozenCount);
    setMode("gameover");
  }

  function updateHUD() {
    hudScore.textContent = String(state.score);
    hudFrozen.textContent = String(state.frozenCount);
    hudTime.textContent = String(Math.ceil(state.timeLeft));
  }

  // --- Player Actions ---
  function freezeLantern(lantern) {
    if (lantern.frozen) return false;
    lantern.frozen = true;
    lantern.vx = 0;
    state.frozenCount += 1;

    // Bonus points for freezing closer to the center harmony band
    const distFromCenter = Math.abs(lantern.x - state.width / 2);
    const inBand = distFromCenter < state.width * 0.16;
    state.score += inBand ? 25 : 10;

    playChime(lantern.noteIndex);
    updateHUD();
    return true;
  }

  function handleCanvasClick(event) {
    if (state.mode !== "playing") return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    for (let i = state.lanterns.length - 1; i >= 0; i -= 1) {
      const l = state.lanterns[i];
      const dx = x - l.x;
      const dy = y - l.y;
      if (dx * dx + dy * dy <= (l.radius + 10) * (l.radius + 10)) {
        freezeLantern(l);
        break;
      }
    }
  }

  function freezeCenterBand() {
    if (state.mode !== "playing") return;
    const bandHalf = state.width * 0.16;
    const centerX = state.width / 2;
    for (const l of state.lanterns) {
      if (!l.frozen && Math.abs(l.x - centerX) <= bandHalf) {
        freezeLantern(l);
      }
    }
  }

  // --- Update & Render ---
  function update(dt) {
    // Snowflakes always gently fall
    for (const s of state.snowflakes) {
      s.y += s.vy * dt;
      s.x += s.drift * dt;
      if (s.y > state.height + 6) {
        s.y = -6;
        s.x = Math.random() * state.width;
      }
      if (s.x < -6) s.x = state.width + 6;
      if (s.x > state.width + 6) s.x = -6;
    }

    if (state.mode !== "playing") return;

    state.timeLeft = Math.max(0, state.timeLeft - dt);
    if (state.timeLeft <= 0) {
      updateHUD();
      endGame();
      return;
    }

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnLantern();
      state.spawnTimer = SPAWN_INTERVAL;
    }

    const nowSec = performance.now() / 1000;
    for (let i = state.lanterns.length - 1; i >= 0; i -= 1) {
      const l = state.lanterns[i];
      if (!l.frozen) {
        l.x += l.vx * dt;
        l.y += Math.sin(nowSec * 2 + l.bobOffset) * 18 * dt;
        if (l.x < -80 || l.x > state.width + 80) {
          state.lanterns.splice(i, 1);
        }
      } else {
        l.freezeFade -= dt * 0.25;
        if (l.freezeFade <= 0) {
          state.lanterns.splice(i, 1);
        }
      }
    }

    updateHUD();
  }

  function render() {
    ctx.clearRect(0, 0, state.width, state.height);

    // Subtle center harmony band during active play
    if (state.mode === "playing" || state.mode === "paused") {
      const bandWidth = state.width * 0.32;
      const bandX = (state.width - bandWidth) / 2;
      ctx.fillStyle = "rgba(155, 231, 255, 0.05)";
      ctx.fillRect(bandX, 0, bandWidth, state.height);
      ctx.strokeStyle = "rgba(155, 231, 255, 0.16)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bandX, 0);
      ctx.lineTo(bandX, state.height);
      ctx.moveTo(bandX + bandWidth, 0);
      ctx.lineTo(bandX + bandWidth, state.height);
      ctx.stroke();
    }

    // Snowflakes
    ctx.fillStyle = "rgba(230, 245, 255, 0.55)";
    for (const s of state.snowflakes) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lanterns
    for (const l of state.lanterns) {
      ctx.save();
      ctx.globalAlpha = l.frozen ? Math.max(0, l.freezeFade) : 1;

      // Outer glow
      const glow = ctx.createRadialGradient(l.x, l.y, l.radius * 0.2, l.x, l.y, l.radius * 2.1);
      if (l.frozen) {
        glow.addColorStop(0, "rgba(155, 231, 255, 0.7)");
        glow.addColorStop(1, "rgba(155, 231, 255, 0)");
      } else {
        glow.addColorStop(0, "rgba(255, 190, 92, 0.65)");
        glow.addColorStop(1, "rgba(255, 140, 66, 0)");
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.radius * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Lantern body
      ctx.fillStyle = l.frozen ? "#9be7ff" : "#ffbe5c";
      ctx.strokeStyle = l.frozen ? "#e8fbff" : "#ffe6b0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(l.x, l.y, l.radius * 0.78, l.radius, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Top & bottom cap
      ctx.fillStyle = "#1b2a47";
      ctx.fillRect(l.x - l.radius * 0.35, l.y - l.radius - 3, l.radius * 0.7, 5);
      ctx.fillRect(l.x - l.radius * 0.28, l.y + l.radius - 2, l.radius * 0.56, 4);

      ctx.restore();
    }
  }

  function loop(timestamp) {
    const dt = Math.min(0.05, (timestamp - state.lastFrame) / 1000 || 0);
    state.lastFrame = timestamp;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // --- Events ---
  window.addEventListener("resize", resizeCanvas);
  canvas.addEventListener("click", handleCanvasClick);
  btnStart.addEventListener("click", startGame);
  btnResume.addEventListener("click", togglePause);
  btnPause.addEventListener("click", togglePause);
  btnRestart.addEventListener("click", startGame);
  btnRestartPause.addEventListener("click", startGame);

  btnMute.addEventListener("click", () => {
    state.muted = !state.muted;
    btnMute.textContent = state.muted ? "🔇" : "🔊";
  });

  window.addEventListener("keydown", (event) => {
    if (event.code === "Space") {
      event.preventDefault();
      if (state.mode === "playing") {
        freezeCenterBand();
      } else if (state.mode === "title") {
        startGame();
      }
    } else if (event.code === "KeyP" || event.code === "Escape") {
      togglePause();
    }
  });

  // --- Init ---
  resizeCanvas();
  initSnowflakes();
  state.lastFrame = performance.now();
  requestAnimationFrame(loop);
})();
