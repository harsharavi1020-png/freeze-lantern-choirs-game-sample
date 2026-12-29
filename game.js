(() => {
  "use strict";

  // --- DOM References ---
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const hud = document.getElementById("hud");
  const hudScore = document.getElementById("hud-score");
  const hudFrozen = document.getElementById("hud-frozen");
  const hudTime = document.getElementById("hud-time");
  const hudCombo = document.getElementById("hud-combo");
  const controlsHint = document.getElementById("controls-hint");
  const soundWaves = document.getElementById("icon-sound-waves");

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

    const w = state.width;
    const h = state.height;
    const horizonY = h * 0.78;
    const nowSec = performance.now() / 1000;

    // Soft aurora glow across the upper sky
    const aurora = ctx.createRadialGradient(w * 0.5, h * 0.16, 20, w * 0.5, h * 0.22, w * 0.55);
    aurora.addColorStop(0, "rgba(110, 210, 255, 0.12)");
    aurora.addColorStop(0.5, "rgba(88, 160, 255, 0.05)");
    aurora.addColorStop(1, "rgba(7, 16, 34, 0)");
    ctx.fillStyle = aurora;
    ctx.fillRect(0, 0, w, h * 0.65);

    // Subtle choir staff lines across the night sky
    ctx.strokeStyle = "rgba(155, 231, 255, 0.06)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i += 1) {
      const sy = h * 0.26 + i * 26;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
      ctx.stroke();
    }

    // Subtle center harmony gate during active play
    if (state.mode === "playing" || state.mode === "paused") {
      const bandWidth = w * 0.32;
      const bandX = (w - bandWidth) / 2;
      const bandGrad = ctx.createLinearGradient(bandX, 0, bandX + bandWidth, 0);
      bandGrad.addColorStop(0, "rgba(155, 231, 255, 0)");
      bandGrad.addColorStop(0.5, "rgba(155, 231, 255, 0.08)");
      bandGrad.addColorStop(1, "rgba(155, 231, 255, 0)");
      ctx.fillStyle = bandGrad;
      ctx.fillRect(bandX, 0, bandWidth, horizonY);

      ctx.strokeStyle = "rgba(155, 231, 255, 0.2)";
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(bandX, 0);
      ctx.lineTo(bandX, horizonY);
      ctx.moveTo(bandX + bandWidth, 0);
      ctx.lineTo(bandX + bandWidth, horizonY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Distant winter hills silhouette
    ctx.fillStyle = "rgba(12, 24, 46, 0.9)";
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.quadraticCurveTo(w * 0.18, horizonY - 58, w * 0.38, horizonY - 14);
    ctx.quadraticCurveTo(w * 0.58, horizonY - 72, w * 0.78, horizonY - 22);
    ctx.quadraticCurveTo(w * 0.92, horizonY - 48, w, horizonY - 10);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Frozen lake surface
    const lakeGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    lakeGrad.addColorStop(0, "rgba(22, 42, 74, 0.95)");
    lakeGrad.addColorStop(1, "rgba(8, 17, 34, 1)");
    ctx.fillStyle = lakeGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    ctx.strokeStyle = "rgba(155, 231, 255, 0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w, horizonY);
    ctx.stroke();

    // Snowflakes
    ctx.fillStyle = "rgba(230, 245, 255, 0.62)";
    for (const s of state.snowflakes) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lanterns
    for (const l of state.lanterns) {
      ctx.save();
      const alpha = l.frozen ? Math.max(0, l.freezeFade) : 1;
      ctx.globalAlpha = alpha;

      // Soft reflection on the frozen lake
      if (l.y < horizonY) {
        const refY = horizonY + (horizonY - l.y) * 0.28;
        if (refY < h) {
          const refGrad = ctx.createRadialGradient(l.x, refY, 2, l.x, refY, l.radius * 1.4);
          refGrad.addColorStop(0, l.frozen ? "rgba(155, 231, 255, 0.16)" : "rgba(255, 190, 92, 0.16)");
          refGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = refGrad;
          ctx.beginPath();
          ctx.ellipse(l.x, refY, l.radius * 1.4, l.radius * 0.35, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Outer glow
      const glow = ctx.createRadialGradient(l.x, l.y, l.radius * 0.15, l.x, l.y, l.radius * 2.2);
      if (l.frozen) {
        glow.addColorStop(0, "rgba(155, 231, 255, 0.72)");
        glow.addColorStop(1, "rgba(155, 231, 255, 0)");
      } else {
        glow.addColorStop(0, "rgba(255, 190, 92, 0.68)");
        glow.addColorStop(1, "rgba(255, 140, 66, 0)");
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.radius * 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Crystalline frost ring when frozen
      if (l.frozen) {
        ctx.strokeStyle = "rgba(210, 245, 255, 0.75)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(l.x, l.y, l.radius * (1.2 + (1 - l.freezeFade) * 0.7), 0, Math.PI * 2);
        ctx.stroke();
      }

      // Tassel
      const sway = l.frozen ? 0 : Math.sin(nowSec * 3 + l.bobOffset) * 3;
      ctx.strokeStyle = l.frozen ? "#9be7ff" : "#ff9d4a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(l.x, l.y + l.radius + 1);
      ctx.lineTo(l.x + sway, l.y + l.radius + 12);
      ctx.stroke();

      // Lantern body
      const bodyGrad = ctx.createRadialGradient(l.x, l.y - l.radius * 0.15, 2, l.x, l.y, l.radius);
      if (l.frozen) {
        bodyGrad.addColorStop(0, "#f2fcff");
        bodyGrad.addColorStop(0.65, "#9be7ff");
        bodyGrad.addColorStop(1, "#4eaad9");
      } else {
        bodyGrad.addColorStop(0, "#fff2cf");
        bodyGrad.addColorStop(0.6, "#ffbe5c");
        bodyGrad.addColorStop(1, "#e67f35");
      }
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = l.frozen ? "#e8fbff" : "#ffe6b0";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(l.x, l.y, l.radius * 0.78, l.radius, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle paper ribs
      ctx.strokeStyle = l.frozen ? "rgba(255,255,255,0.35)" : "rgba(180,90,20,0.25)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(l.x, l.y, l.radius * 0.36, l.radius * 0.98, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Top & bottom cap
      ctx.fillStyle = "#16243f";
      ctx.fillRect(l.x - l.radius * 0.35, l.y - l.radius - 3, l.radius * 0.7, 5);
      ctx.fillRect(l.x - l.radius * 0.28, l.y + l.radius - 2, l.radius * 0.56, 4);

      // Musical note glyph inside lantern
      ctx.fillStyle = l.frozen ? "#0c2b45" : "#4a2408";
      ctx.font = `bold ${Math.round(l.radius * 0.65)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("♪", l.x, l.y + 1);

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
    btnMute.classList.toggle("is-muted", state.muted);
    if (soundWaves) {
      soundWaves.style.display = state.muted ? "none" : "";
    }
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
