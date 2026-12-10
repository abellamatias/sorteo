(function (global) {
  "use strict";

  const MUTE_KEY = "ss_muted";
  const CONFETTI_COLORS = [
    "#ff4d8d",
    "#7c5cff",
    "#22d3ee",
    "#fbbf24",
    "#34d399",
    "#f472b6"
  ];

  let audioCtx = null;
  let isMuted = false;

  try {
    isMuted = global.localStorage.getItem(MUTE_KEY) === "1";
  } catch (_err) {
    isMuted = false;
  }

  function prefersReducedMotion() {
    return Boolean(
      global.matchMedia &&
      global.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function getAudioContext() {
    if (isMuted) return null;
    const Ctx = global.AudioContext || global.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
      try {
        audioCtx = new Ctx();
      } catch (_err) {
        return null;
      }
    }
    if (audioCtx.state === "suspended" && typeof audioCtx.resume === "function") {
      audioCtx.resume().catch(function () {});
    }
    return audioCtx;
  }

  function playTone(freq, durationSec, type, volume, delaySec) {
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
      const startTime = ctx.currentTime + (delaySec || 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(volume || 0.08, startTime + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + durationSec + 0.02);
    } catch (_err) {
      // Ignore audio errors when browser autoplay policy blocks sound
    }
  }

  function playClick() {
    playTone(540, 0.06, "triangle", 0.05, 0);
  }

  function playTick() {
    playTone(720, 0.045, "sine", 0.035, 0);
  }

  function playReveal() {
    playTone(523.25, 0.18, "triangle", 0.07, 0);
    playTone(659.25, 0.18, "triangle", 0.07, 0.08);
    playTone(783.99, 0.22, "triangle", 0.08, 0.16);
    playTone(1046.5, 0.36, "sine", 0.09, 0.25);
  }

  function playError() {
    playTone(210, 0.14, "sawtooth", 0.05, 0);
    playTone(170, 0.18, "sawtooth", 0.05, 0.1);
  }

  function setMuted(nextMuted) {
    isMuted = Boolean(nextMuted);
    try {
      global.localStorage.setItem(MUTE_KEY, isMuted ? "1" : "0");
    } catch (_err) {
      // Ignore storage failures
    }
    return isMuted;
  }

  function getMuted() {
    return isMuted;
  }

  let activeAnimationId = null;

  function confetti() {
    if (prefersReducedMotion()) return;
    const canvas = document.getElementById("confetti-canvas");
    if (!canvas || !canvas.getContext) return;

    const ctx = canvas.getContext("2d");
    const dpr = global.devicePixelRatio || 1;
    const width = global.innerWidth;
    const height = global.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (activeAnimationId !== null) {
      global.cancelAnimationFrame(activeAnimationId);
      activeAnimationId = null;
    }

    const particles = [];
    const count = 90;
    const originX = width * 0.5;
    const originY = height * 0.42;

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 9;
      particles.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3.5,
        size: 5 + Math.random() * 6,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.25,
        alpha: 1
      });
    }

    function frame() {
      ctx.clearRect(0, 0, width, height);
      let alive = 0;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.28;
        p.vx *= 0.985;
        p.rotation += p.rotSpeed;
        p.alpha -= 0.011;

        if (p.alpha <= 0 || p.y > height + 30) continue;
        alive++;

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.55);
        ctx.restore();
      }

      if (alive > 0) {
        activeAnimationId = global.requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, width, height);
        activeAnimationId = null;
      }
    }

    activeAnimationId = global.requestAnimationFrame(frame);
  }

  global.SecretSantaFX = {
    confetti: confetti,
    sound: {
      playClick: playClick,
      playTick: playTick,
      playReveal: playReveal,
      playError: playError,
      setMuted: setMuted,
      getMuted: getMuted
    }
  };
})(window);
