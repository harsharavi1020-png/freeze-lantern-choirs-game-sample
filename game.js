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
  const LANTERN_PALETTE = [
    { name: "amber", core: "#fff3cf", mid: "#ffbe5c", edge: "#e67f35", glow: "255, 190, 92", rib: "rgba(180,90,20,0.28)", stroke: "#ffe6b0", note: "#4a2408" },
    { name: "rose", core: "#fff0f5", mid: "#ff8fab", edge: "#d9577e", glow: "255, 143, 171", rib: "rgba(160,40,80,0.25)", stroke: "#ffd1df", note: "#4a1026" },
    { name: "lavender", core: "#f6f0ff", mid: "#c3a6ff", edge: "#8662d9", glow: "195, 166, 255", rib: "rgba(95,60,170,0.25)", stroke: "#e4d6ff", note: "#26144d" },
    { name: "mint", core: "#edfff9", mid: "#7ef2d4", edge: "#3ab89b", glow: "126, 242, 212", rib: "rgba(30,130,105,0.25)", stroke: "#ccfff0", note: "#0b3d31" },
    { name: "sky", core: "#edf9ff", mid: "#7fd8ff", edge: "#3b9cd1", glow: "127, 216, 255", rib: "rgba(30,100,150,0.25)", stroke: "#ccefff", note: "#0d2f45" },
    { name: "peach", core: "#fff3eb", mid: "#ffa06a", edge: "#de6735", glow: "255, 160, 106", rib: "rgba(165,65,25,0.26)", stroke: "#ffd8c2", note: "#4a1d08" },
  ];
  const ROUND_DURATION = 60;
  const SPAWN_INTERVAL = 1.05;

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
    keys: new Set(),
    player: {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      speed: 290,
      accel: 12,
      facing: 1,
      radius: 18,
    },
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

  function spawnLantern(initialX) {
    const noteIndex = Math.floor(Math.random() * CHOIR_NOTES.length);
    const palette = LANTERN_PALETTE[noteIndex % LANTERN_PALETTE.length];
    const radius = 22 + Math.random() * 10;
    const fromLeft = Math.random() < 0.5;
    state.lanterns.push({
      x: typeof initialX === "number" ? initialX : fromLeft ? -radius : state.width + radius,
      y: 110 + Math.random() * Math.max(120, state.height * 0.58 - 110),
      vx: (fromLeft ? 1 : -1) * (48 + Math.random() * 52),
      bobOffset: Math.random() * Math.PI * 2,
      pulseOffset: Math.random() * Math.PI * 2,
      radius,
      noteIndex,
      palette,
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
    state.player.x = state.width * 0.5;
    state.player.y = state.height * 0.82;
    state.player.vx = 0;
    state.player.vy = 0;
    updateHUD();
    setMode("playing");
    for (let i = 0; i < 5; i += 1) {
      spawnLantern(state.width * (0.14 + i * 0.18));
    }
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

    // Smooth player movement with velocity easing
    const p = state.player;
    let inputX = 0;
    let inputY = 0;
    if (state.keys.has("ArrowLeft") || state.keys.has("KeyA")) inputX -= 1;
    if (state.keys.has("ArrowRight") || state.keys.has("KeyD")) inputX += 1;
    if (state.keys.has("ArrowUp") || state.keys.has("KeyW")) inputY -= 1;
    if (state.keys.has("ArrowDown") || state.keys.has("KeyS")) inputY += 1;

    if (inputX !== 0 && inputY !== 0) {
      const inv = 1 / Math.SQRT2;
      inputX *= inv;
      inputY *= inv;
    }

    const targetVx = inputX * p.speed;
    const targetVy = inputY * p.speed;
    const blend = Math.min(1, p.accel * dt);
    p.vx += (targetVx - p.vx) * blend;
    p.vy += (targetVy - p.vy) * blend;

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (Math.abs(p.vx) > 8) {
      p.facing = p.vx > 0 ? 1 : -1;
    }

    // Clamp player within the magical room bounds
    const padX = 36;
    const minY = state.height * 0.24;
    const maxY = state.height - 34;
    p.x = Math.max(padX, Math.min(state.width - padX, p.x));
    p.y = Math.max(minY, Math.min(maxY, p.y));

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

    // Deep dark magical room backdrop
    const roomBg = ctx.createRadialGradient(w * 0.5, h * 0.35, 30, w * 0.5, h * 0.45, Math.max(w, h) * 0.72);
    roomBg.addColorStop(0, "rgba(28, 34, 62, 0.92)");
    roomBg.addColorStop(0.55, "rgba(12, 16, 32, 0.96)");
    roomBg.addColorStop(1, "rgba(5, 7, 16, 1)");
    ctx.fillStyle = roomBg;
    ctx.fillRect(0, 0, w, h);

    // Tall arched sanctuary window in the back wall
    const archW = Math.min(w * 0.38, 420);
    const archH = Math.min(h * 0.52, 360);
    const archX = w * 0.5;
    const archBottom = horizonY - 12;
    const archTop = archBottom - archH;
    const archR = archW * 0.5;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(archX - archR, archBottom);
    ctx.lineTo(archX - archR, archTop + archR);
    ctx.arc(archX, archTop + archR, archR, Math.PI, 0, false);
    ctx.lineTo(archX + archR, archBottom);
    ctx.closePath();

    const winGrad = ctx.createLinearGradient(0, archTop, 0, archBottom);
    winGrad.addColorStop(0, "rgba(24, 46, 86, 0.85)");
    winGrad.addColorStop(0.65, "rgba(18, 32, 62, 0.78)");
    winGrad.addColorStop(1, "rgba(42, 48, 76, 0.55)");
    ctx.fillStyle = winGrad;
    ctx.fill();

    // Soft window frame & muntins
    ctx.strokeStyle = "rgba(155, 200, 235, 0.16)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(archX, archTop);
    ctx.lineTo(archX, archBottom);
    ctx.moveTo(archX - archR, archTop + archR + 40);
    ctx.lineTo(archX + archR, archTop + archR + 40);
    ctx.stroke();
    ctx.restore();

    // Soft room pillars flanking the window
    ctx.fillStyle = "rgba(9, 12, 24, 0.78)";
    const pillarW = Math.max(26, w * 0.032);
    ctx.fillRect(archX - archR - pillarW - 32, 0, pillarW, horizonY);
    ctx.fillRect(archX + archR + 32, 0, pillarW, horizonY);

    // Subtle choir staff lines across the room air
    ctx.strokeStyle = "rgba(155, 231, 255, 0.05)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i += 1) {
      const sy = h * 0.28 + i * 26;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
      ctx.stroke();
    }

    // Hanging garland of warm glowing lanterns along the ceiling
    const stringYLeft = h * 0.1;
    const stringYMid = h * 0.19;
    ctx.strokeStyle = "rgba(255, 210, 140, 0.18)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, stringYLeft);
    ctx.quadraticCurveTo(w * 0.5, stringYMid, w, stringYLeft);
    ctx.stroke();

    const hangCount = 9;
    for (let i = 1; i < hangCount; i += 1) {
      const t = i / hangCount;
      const hx = w * t;
      // Quadratic curve y at parameter t
      const inv = 1 - t;
      const hy = inv * inv * stringYLeft + 2 * inv * t * stringYMid + t * t * stringYLeft;
      const pulse = 0.85 + Math.sin(nowSec * 1.6 + i * 1.3) * 0.15;
      const cordLen = 18 + (i % 2) * 14;
      const ly = hy + cordLen;

      // Hanging cord
      ctx.strokeStyle = "rgba(255, 220, 170, 0.22)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx, ly);
      ctx.stroke();

      // Ambient lantern glow
      const hGlow = ctx.createRadialGradient(hx, ly + 8, 2, hx, ly + 8, 42 * pulse);
      hGlow.addColorStop(0, "rgba(255, 198, 108, 0.36)");
      hGlow.addColorStop(1, "rgba(255, 140, 66, 0)");
      ctx.fillStyle = hGlow;
      ctx.beginPath();
      ctx.arc(hx, ly + 8, 42 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Small glowing lantern bulb
      ctx.fillStyle = "#ffd082";
      ctx.beginPath();
      ctx.ellipse(hx, ly + 8, 6, 8, 0, 0, Math.PI * 2);
      ctx.fill();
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

    // Polished dark wooden room floor
    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    floorGrad.addColorStop(0, "rgba(24, 22, 34, 0.96)");
    floorGrad.addColorStop(1, "rgba(8, 8, 16, 1)");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // Subtle warm perspective floorboard lines
    ctx.strokeStyle = "rgba(255, 200, 130, 0.05)";
    ctx.lineWidth = 1;
    for (let i = -4; i <= 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + i * 70, horizonY);
      ctx.lineTo(w * 0.5 + i * 190, h);
      ctx.stroke();
    }

    // Floor molding line
    ctx.strokeStyle = "rgba(255, 205, 135, 0.14)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w, horizonY);
    ctx.stroke();

    // Floating warm dust motes / gentle sparkles
    ctx.fillStyle = "rgba(255, 232, 185, 0.48)";
    for (const s of state.snowflakes) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lanterns
    for (const l of state.lanterns) {
      ctx.save();
      const alpha = l.frozen ? Math.max(0, l.freezeFade) : 1;
      const pal = l.palette || LANTERN_PALETTE[0];
      const pulse = l.frozen ? 1 : 0.92 + Math.sin(nowSec * 2.8 + l.pulseOffset) * 0.14;
      ctx.globalAlpha = alpha;

      // Soft reflection on the floor
      if (l.y < horizonY) {
        const refY = horizonY + (horizonY - l.y) * 0.28;
        if (refY < h) {
          const refGrad = ctx.createRadialGradient(l.x, refY, 2, l.x, refY, l.radius * 1.5 * pulse);
          refGrad.addColorStop(0, l.frozen ? "rgba(155, 231, 255, 0.2)" : `rgba(${pal.glow}, 0.2)`);
          refGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = refGrad;
          ctx.beginPath();
          ctx.ellipse(l.x, refY, l.radius * 1.5 * pulse, l.radius * 0.36, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Outer pulsing glow
      const glowRadius = l.radius * 2.5 * pulse;
      const glow = ctx.createRadialGradient(l.x, l.y, l.radius * 0.15, l.x, l.y, glowRadius);
      if (l.frozen) {
        glow.addColorStop(0, "rgba(155, 231, 255, 0.78)");
        glow.addColorStop(0.5, "rgba(120, 215, 255, 0.28)");
        glow.addColorStop(1, "rgba(155, 231, 255, 0)");
      } else {
        glow.addColorStop(0, `rgba(${pal.glow}, 0.75)`);
        glow.addColorStop(0.5, `rgba(${pal.glow}, 0.24)`);
        glow.addColorStop(1, `rgba(${pal.glow}, 0)`);
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(l.x, l.y, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Crystalline frost ring when frozen
      if (l.frozen) {
        ctx.strokeStyle = "rgba(210, 245, 255, 0.78)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(l.x, l.y, l.radius * (1.2 + (1 - l.freezeFade) * 0.7), 0, Math.PI * 2);
        ctx.stroke();
      }

      // Tassel
      const sway = l.frozen ? 0 : Math.sin(nowSec * 3 + l.bobOffset) * 3;
      ctx.strokeStyle = l.frozen ? "#9be7ff" : pal.mid;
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
        bodyGrad.addColorStop(0, pal.core);
        bodyGrad.addColorStop(0.6, pal.mid);
        bodyGrad.addColorStop(1, pal.edge);
      }
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = l.frozen ? "#e8fbff" : pal.stroke;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(l.x, l.y, l.radius * 0.78, l.radius, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle paper ribs
      ctx.strokeStyle = l.frozen ? "rgba(255,255,255,0.35)" : pal.rib;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(l.x, l.y, l.radius * 0.36, l.radius * 0.98, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Top & bottom cap
      ctx.fillStyle = "#16243f";
      ctx.fillRect(l.x - l.radius * 0.35, l.y - l.radius - 3, l.radius * 0.7, 5);
      ctx.fillRect(l.x - l.radius * 0.28, l.y + l.radius - 2, l.radius * 0.56, 4);

      // Musical note glyph inside lantern
      ctx.fillStyle = l.frozen ? "#0c2b45" : pal.note;
      ctx.font = `bold ${Math.round(l.radius * 0.65)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("♪", l.x, l.y + 1);

      ctx.restore();
    }

    // Player character (Lantern-Keeper)
    drawPlayer(nowSec);
  }

  function drawPlayer(nowSec) {
    const p = state.player;
    const speedMag = Math.hypot(p.vx, p.vy);
    const bob = Math.sin(nowSec * (speedMag > 20 ? 10 : 3)) * (speedMag > 20 ? 3.5 : 2);
    const tilt = (p.vx / p.speed) * 0.14;

    ctx.save();
    ctx.translate(p.x, p.y + bob);

    // Soft ground shadow / warm aura
    const aura = ctx.createRadialGradient(0, 22, 4, 0, 22, 42);
    aura.addColorStop(0, "rgba(155, 231, 255, 0.28)");
    aura.addColorStop(1, "rgba(155, 231, 255, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.ellipse(0, 22, 34, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(tilt);

    // Flowing cloak body
    ctx.fillStyle = "#243b61";
    ctx.strokeStyle = "rgba(155, 231, 255, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.quadraticCurveTo(16, 2, 18, 22);
    ctx.quadraticCurveTo(0, 27, -18, 22);
    ctx.quadraticCurveTo(-16, 2, 0, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Scarf accent
    ctx.strokeStyle = "#ffbe5c";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-9, -6);
    ctx.quadraticCurveTo(0, -2, 9, -6);
    ctx.stroke();

    // Head
    ctx.fillStyle = "#f2f7ff";
    ctx.beginPath();
    ctx.arc(0, -18, 10, 0, Math.PI * 2);
    ctx.fill();

    // Pointed hood / hat
    ctx.fillStyle = "#1b2e4d";
    ctx.beginPath();
    ctx.moveTo(-12, -20);
    ctx.quadraticCurveTo(-2, -40, 8 * p.facing, -36);
    ctx.quadraticCurveTo(10, -28, 12, -20);
    ctx.closePath();
    ctx.fill();

    // Gentle glowing eyes looking in facing direction
    ctx.fillStyle = "#10213d";
    ctx.beginPath();
    ctx.arc(p.facing * 2.5 - 2.5, -18, 1.6, 0, Math.PI * 2);
    ctx.arc(p.facing * 2.5 + 3.5, -18, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // Small glowing lantern staff held in front
    const staffX = p.facing * 18;
    ctx.strokeStyle = "#c9a87a";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(staffX - p.facing * 3, 20);
    ctx.lineTo(staffX, -14);
    ctx.stroke();

    const orbGlow = ctx.createRadialGradient(staffX, -16, 1, staffX, -16, 16);
    orbGlow.addColorStop(0, "rgba(255, 224, 150, 0.95)");
    orbGlow.addColorStop(1, "rgba(255, 190, 92, 0)");
    ctx.fillStyle = orbGlow;
    ctx.beginPath();
    ctx.arc(staffX, -16, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fff4d2";
    ctx.beginPath();
    ctx.arc(staffX, -16, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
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
    state.keys.add(event.code);
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
      event.preventDefault();
    }
    if (event.code === "Space") {
      if (state.mode === "playing") {
        freezeCenterBand();
      } else if (state.mode === "title") {
        startGame();
      }
    } else if (event.code === "KeyP" || event.code === "Escape") {
      togglePause();
    }
  });

  window.addEventListener("keyup", (event) => {
    state.keys.delete(event.code);
  });

  // --- Init ---
  resizeCanvas();
  initSnowflakes();
  state.player.x = state.width * 0.5;
  state.player.y = state.height * 0.82;
  state.lastFrame = performance.now();
  requestAnimationFrame(loop);
})();
