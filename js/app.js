(function (global) {
  "use strict";

  const Crypto = global.SecretSantaCrypto;
  const Draw = global.SecretSantaDraw;
  const FX = global.SecretSantaFX;

  const AVATAR_PALETTE = [
    "linear-gradient(135deg, #ff4d8d, #ff85b3)",
    "linear-gradient(135deg, #7c5cff, #a78bfa)",
    "linear-gradient(135deg, #22d3ee, #67e8f9)",
    "linear-gradient(135deg, #34d399, #6ee7b7)",
    "linear-gradient(135deg, #fbbf24, #fde68a)",
    "linear-gradient(135deg, #fb7185, #fda4af)",
    "linear-gradient(135deg, #38bdf8, #818cf8)",
    "linear-gradient(135deg, #f472b6, #c084fc)"
  ];

  // In-memory state only; decrypted assignments are never persisted to storage.
  const state = {
    draftParticipants: [],
    currentToken: "",
    sessionData: null,
    selectedIndex: null,
    isRevealing: false,
    rouletteTimer: null,
    toastTimer: null
  };

  const els = {};

  function cacheElements() {
    els.viewSetup = document.getElementById("view-setup");
    els.viewShare = document.getElementById("view-share");
    els.viewLock = document.getElementById("view-lock");
    els.viewGame = document.getElementById("view-game");

    els.btnSoundToggle = document.getElementById("btn-sound-toggle");
    els.soundIcon = document.getElementById("sound-icon");

    els.setupForm = document.getElementById("setup-form");
    els.inputTitle = document.getElementById("input-title");
    els.inputParticipant = document.getElementById("input-participant");
    els.btnAddParticipant = document.getElementById("btn-add-participant");
    els.participantCount = document.getElementById("participant-count");
    els.participantList = document.getElementById("participant-list");
    els.inputSetupPassword = document.getElementById("input-setup-password");
    els.btnToggleSetupPw = document.getElementById("btn-toggle-setup-pw");
    els.setupError = document.getElementById("setup-error");
    els.btnGenerateDraw = document.getElementById("btn-generate-draw");

    els.shareSummary = document.getElementById("share-summary");
    els.shareUrlOutput = document.getElementById("share-url-output");
    els.btnCopyLink = document.getElementById("btn-copy-link");
    els.btnCopyMessage = document.getElementById("btn-copy-message");
    els.btnOpenSession = document.getElementById("btn-open-session");
    els.btnNewDrawFromShare = document.getElementById("btn-new-draw-from-share");

    els.unlockForm = document.getElementById("unlock-form");
    els.unlockRow = document.getElementById("unlock-row");
    els.inputUnlockPassword = document.getElementById("input-unlock-password");
    els.btnToggleUnlockPw = document.getElementById("btn-toggle-unlock-pw");
    els.unlockError = document.getElementById("unlock-error");
    els.btnNewDrawFromLock = document.getElementById("btn-new-draw-from-lock");

    els.gameHeading = document.getElementById("game-heading");
    els.playerGrid = document.getElementById("player-grid");
    els.btnLockSession = document.getElementById("btn-lock-session");
    els.btnNewDrawFromGame = document.getElementById("btn-new-draw-from-game");

    els.revealOverlay = document.getElementById("reveal-overlay");
    els.overlayBackdrop = els.revealOverlay.querySelector(".overlay-backdrop");
    els.stageConfirm = document.getElementById("stage-confirm");
    els.confirmAvatar = document.getElementById("confirm-avatar");
    els.confirmBadge = document.getElementById("confirm-badge");
    els.confirmName = document.getElementById("confirm-name");
    els.confirmSubtitle = document.getElementById("confirm-subtitle");
    els.btnConfirmReveal = document.getElementById("btn-confirm-reveal");
    els.btnCancelReveal = document.getElementById("btn-cancel-reveal");

    els.stageCard = document.getElementById("stage-card");
    els.flipCard = document.getElementById("flip-card");
    els.rouletteName = document.getElementById("roulette-name");
    els.revealGiverName = document.getElementById("reveal-giver-name");
    els.revealTargetAvatar = document.getElementById("reveal-target-avatar");
    els.revealTargetName = document.getElementById("reveal-target-name");
    els.btnCloseReveal = document.getElementById("btn-close-reveal");

    els.toast = document.getElementById("toast");
  }

  function showView(viewName) {
    els.viewSetup.hidden = viewName !== "setup";
    els.viewShare.hidden = viewName !== "share";
    els.viewLock.hidden = viewName !== "lock";
    els.viewGame.hidden = viewName !== "game";
  }

  function showToast(message) {
    if (state.toastTimer) {
      global.clearTimeout(state.toastTimer);
    }
    els.toast.textContent = message;
    els.toast.hidden = false;
    state.toastTimer = global.setTimeout(function () {
      els.toast.hidden = true;
      state.toastTimer = null;
    }, 2400);
  }

  function setError(el, message) {
    if (!message) {
      el.hidden = true;
      el.textContent = "";
      return;
    }
    el.textContent = message;
    el.hidden = false;
  }

  function triggerShake(el) {
    el.classList.remove("shake");
    void el.offsetWidth;
    el.classList.add("shake");
  }

  function updateSoundButton() {
    const muted = FX.sound.getMuted();
    els.soundIcon.textContent = muted ? "\uD83D\uDD07" : "\uD83D\uDD0A";
    els.btnSoundToggle.setAttribute(
      "aria-label",
      muted ? "Activar sonidos" : "Silenciar sonidos"
    );
  }

  function togglePasswordVisibility(inputEl, btnEl) {
    const isPassword = inputEl.type === "password";
    inputEl.type = isPassword ? "text" : "password";
    btnEl.setAttribute(
      "aria-label",
      isPassword ? "Ocultar contrasena" : "Mostrar contrasena"
    );
  }

  function getInitials(name) {
    const parts = Draw.normalizeName(name).split(" ");
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function getAvatarBackground(name, index) {
    let hash = index || 0;
    for (let i = 0; i < name.length; i++) {
      hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
    }
    return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
  }

  function getBaseUrl() {
    return global.location.href.split("#")[0];
  }

  function extractTokenFromHash() {
    const hash = global.location.hash || "";
    if (!hash.startsWith("#s=")) return "";
    return hash.slice(3).trim();
  }

  function getViewedStorageKey(token) {
    return "ss_viewed_" + Crypto.fingerprintToken(token);
  }

  function getViewedSet() {
    if (!state.currentToken) return new Set();
    try {
      const raw = global.localStorage.getItem(getViewedStorageKey(state.currentToken));
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed) : new Set();
    } catch (_err) {
      return new Set();
    }
  }

  function markIndexViewed(index) {
    if (!state.currentToken) return;
    const viewed = getViewedSet();
    viewed.add(index);
    try {
      global.localStorage.setItem(
        getViewedStorageKey(state.currentToken),
        JSON.stringify(Array.from(viewed))
      );
    } catch (_err) {
      // Ignore storage quota or privacy-mode errors
    }
  }

  function renderParticipantChips() {
    els.participantCount.textContent = String(state.draftParticipants.length);
    els.participantList.textContent = "";

    state.draftParticipants.forEach(function (name, idx) {
      const li = document.createElement("li");
      li.className = "participant-chip";

      const span = document.createElement("span");
      span.textContent = name;

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "chip-remove";
      removeBtn.textContent = "\u00D7";
      removeBtn.setAttribute("aria-label", "Quitar a " + name);
      removeBtn.addEventListener("click", function () {
        FX.sound.playClick();
        state.draftParticipants.splice(idx, 1);
        setError(els.setupError, "");
        renderParticipantChips();
      });

      li.appendChild(span);
      li.appendChild(removeBtn);
      els.participantList.appendChild(li);
    });
  }

  function addParticipantsFromInput(rawText) {
    const candidates = Draw.parseParticipantsInput(rawText);
    if (candidates.length === 0) return;

    const existingKeys = new Set(
      state.draftParticipants.map(function (n) {
        return n.toLowerCase();
      })
    );

    let addedCount = 0;
    let duplicateName = "";

    for (let i = 0; i < candidates.length; i++) {
      const name = candidates[i];
      const key = name.toLowerCase();
      if (existingKeys.has(key)) {
        duplicateName = name;
        continue;
      }
      existingKeys.add(key);
      state.draftParticipants.push(name);
      addedCount++;
    }

    els.inputParticipant.value = "";
    renderParticipantChips();

    if (addedCount > 0) {
      FX.sound.playClick();
      setError(els.setupError, "");
    } else if (duplicateName) {
      FX.sound.playError();
      setError(els.setupError, "El nombre \"" + duplicateName + "\" ya esta en la lista.");
    }
  }

  async function handleSetupSubmit(event) {
    event.preventDefault();

    // Include any uncommitted text currently typed in the participant input
    if (Draw.normalizeName(els.inputParticipant.value)) {
      addParticipantsFromInput(els.inputParticipant.value);
    }

    const title = Draw.normalizeName(els.inputTitle.value) || "Amigo Invisible";
    const password = els.inputSetupPassword.value;
    const validation = Draw.validateSetup(state.draftParticipants, password);

    if (!validation.ok) {
      FX.sound.playError();
      setError(els.setupError, validation.error);
      return;
    }

    setError(els.setupError, "");
    els.btnGenerateDraw.disabled = true;

    try {
      const participants = state.draftParticipants.slice();
      const assignments = Draw.generateDerangement(participants.length);
      const payload = {
        t: title,
        p: participants,
        a: assignments
      };

      const token = await Crypto.encryptPayload(payload, password);
      const shareUrl = getBaseUrl() + "#s=" + token;

      state.currentToken = token;
      state.sessionData = payload;

      if (global.history && typeof global.history.replaceState === "function") {
        global.history.replaceState(null, "", "#s=" + token);
      }

      els.shareUrlOutput.value = shareUrl;
      els.shareSummary.textContent =
        "Sorteo \"" + title + "\" creado con " + participants.length +
        " participantes. Envia el enlace y la contrasena por separado.";

      FX.sound.playReveal();
      showView("share");
    } catch (_err) {
      FX.sound.playError();
      setError(els.setupError, "No se pudo generar el sorteo. Intentalo de nuevo.");
    } finally {
      els.btnGenerateDraw.disabled = false;
    }
  }

  async function copyToClipboard(text, successMsg) {
    try {
      if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
        await global.navigator.clipboard.writeText(text);
        FX.sound.playClick();
        showToast(successMsg);
        return;
      }
    } catch (_err) {
      // Fallback below for restricted origins such as file://
    }

    const helper = document.createElement("textarea");
    helper.value = text;
    helper.setAttribute("readonly", "");
    helper.style.position = "fixed";
    helper.style.opacity = "0";
    document.body.appendChild(helper);
    helper.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (_err) {
      copied = false;
    }
    document.body.removeChild(helper);

    if (copied) {
      FX.sound.playClick();
      showToast(successMsg);
    } else {
      showToast("Copia el enlace manualmente.");
    }
  }

  function isValidSessionPayload(data) {
    if (!data || !Array.isArray(data.p) || !Array.isArray(data.a)) return false;
    if (data.p.length < 2 || data.p.length !== data.a.length) return false;
    const seen = new Set();
    for (let i = 0; i < data.a.length; i++) {
      const target = data.a[i];
      if (!Number.isInteger(target) || target < 0 || target >= data.p.length || target === i) {
        return false;
      }
      if (seen.has(target)) return false;
      seen.add(target);
    }
    return true;
  }

  async function handleUnlockSubmit(event) {
    event.preventDefault();
    const password = els.inputUnlockPassword.value;
    if (!password) {
      FX.sound.playError();
      triggerShake(els.unlockRow);
      setError(els.unlockError, "Ingresa la contrasena de la sesion.");
      return;
    }

    setError(els.unlockError, "");

    try {
      const decrypted = await Crypto.decryptPayload(state.currentToken, password);
      if (!isValidSessionPayload(decrypted)) {
        throw new Error("INVALID_TOKEN");
      }
      state.sessionData = decrypted;
      els.inputUnlockPassword.value = "";
      FX.sound.playClick();
      renderGameBoard();
      showView("game");
    } catch (err) {
      FX.sound.playError();
      triggerShake(els.unlockRow);
      if (err && err.message === "INVALID_PASSWORD") {
        setError(els.unlockError, "Contrasena incorrecta. Intentalo de nuevo.");
      } else {
        setError(els.unlockError, "El enlace del sorteo no es valido o esta danado.");
      }
    }
  }

  function renderGameBoard() {
    if (!state.sessionData) return;
    const title = Draw.normalizeName(state.sessionData.t) || "Amigo Invisible";
    els.gameHeading.textContent = title;
    els.playerGrid.textContent = "";

    const viewedSet = getViewedSet();

    state.sessionData.p.forEach(function (name, idx) {
      const isViewed = viewedSet.has(idx);
      const cardBtn = document.createElement("button");
      cardBtn.type = "button";
      cardBtn.className = "player-card" + (isViewed ? " is-viewed" : "");
      cardBtn.setAttribute("role", "listitem");

      const avatar = document.createElement("div");
      avatar.className = "player-avatar";
      avatar.style.background = getAvatarBackground(name, idx);
      avatar.textContent = getInitials(name);

      const nameEl = document.createElement("div");
      nameEl.className = "player-name";
      nameEl.textContent = name;

      const statusEl = document.createElement("span");
      statusEl.className = "player-status";
      statusEl.textContent = isViewed ? "Ya visto en este dispositivo" : "Tocar para ver";

      cardBtn.appendChild(avatar);
      cardBtn.appendChild(nameEl);
      cardBtn.appendChild(statusEl);

      cardBtn.addEventListener("click", function () {
        FX.sound.playClick();
        openConfirmModal(idx);
      });

      els.playerGrid.appendChild(cardBtn);
    });
  }

  function openConfirmModal(index) {
    if (!state.sessionData) return;
    state.selectedIndex = index;
    state.isRevealing = false;

    const name = state.sessionData.p[index];
    const isViewed = getViewedSet().has(index);

    els.confirmAvatar.style.background = getAvatarBackground(name, index);
    els.confirmAvatar.textContent = getInitials(name);
    els.confirmName.textContent = name;

    if (isViewed) {
      els.confirmBadge.textContent = "Ya visto en este dispositivo";
      els.confirmBadge.className = "pill-tag pill-viewed";
      els.confirmSubtitle.textContent =
        "Ya consultaste este nombre en este dispositivo. Asegurate de estar a solas antes de volver a verlo.";
    } else {
      els.confirmBadge.textContent = "Confirmacion";
      els.confirmBadge.className = "pill-tag";
      els.confirmSubtitle.textContent =
        "Asegurate de que nadie mas este mirando tu pantalla antes de revelar tu amigo invisible.";
    }

    els.flipCard.classList.remove("is-flipped");
    els.stageConfirm.hidden = false;
    els.stageCard.hidden = true;
    els.revealOverlay.hidden = false;
    els.btnConfirmReveal.focus();
  }

  function closeRevealModal(markViewed) {
    if (state.rouletteTimer) {
      global.clearInterval(state.rouletteTimer);
      state.rouletteTimer = null;
    }
    if (markViewed && state.selectedIndex !== null) {
      markIndexViewed(state.selectedIndex);
    }
    state.selectedIndex = null;
    state.isRevealing = false;
    els.flipCard.classList.remove("is-flipped");
    els.revealOverlay.hidden = true;
    renderGameBoard();
  }

  function startRevealSequence() {
    if (!state.sessionData || state.selectedIndex === null || state.isRevealing) return;
    state.isRevealing = true;

    const giverIdx = state.selectedIndex;
    const giverName = state.sessionData.p[giverIdx];
    const targetIdx = state.sessionData.a[giverIdx];
    const targetName = state.sessionData.p[targetIdx];

    els.revealGiverName.textContent = giverName;
    els.revealTargetAvatar.style.background = getAvatarBackground(targetName, targetIdx);
    els.revealTargetAvatar.textContent = getInitials(targetName);
    els.revealTargetName.textContent = targetName;

    els.stageConfirm.hidden = true;
    els.stageCard.hidden = false;

    const participants = state.sessionData.p;
    const reducedMotion = Boolean(
      global.matchMedia &&
      global.matchMedia("(prefers-reduced-motion: reduce)").matches
    );

    if (reducedMotion) {
      els.flipCard.classList.add("is-flipped");
      FX.sound.playReveal();
      state.isRevealing = false;
      els.btnCloseReveal.focus();
      return;
    }

    let step = 0;
    const totalSteps = 10;
    els.rouletteName.textContent = participants[Math.floor(Math.random() * participants.length)];
    FX.sound.playTick();

    state.rouletteTimer = global.setInterval(function () {
      step++;
      if (step < totalSteps) {
        const randomPick = participants[Math.floor(Math.random() * participants.length)];
        els.rouletteName.textContent = randomPick;
        FX.sound.playTick();
        return;
      }

      global.clearInterval(state.rouletteTimer);
      state.rouletteTimer = null;
      els.flipCard.classList.add("is-flipped");
      FX.sound.playReveal();
      FX.confetti();
      state.isRevealing = false;
      global.setTimeout(function () {
        if (!els.revealOverlay.hidden) {
          els.btnCloseReveal.focus();
        }
      }, 320);
    }, 85);
  }

  function lockSession() {
    closeRevealModal(false);
    state.sessionData = null;
    els.inputUnlockPassword.value = "";
    setError(els.unlockError, "");
    showView("lock");
    els.inputUnlockPassword.focus();
  }

  function resetToNewSetup() {
    closeRevealModal(false);
    state.currentToken = "";
    state.sessionData = null;
    state.draftParticipants = [];
    els.setupForm.reset();
    renderParticipantChips();
    setError(els.setupError, "");
    setError(els.unlockError, "");

    if (global.history && typeof global.history.replaceState === "function") {
      global.history.replaceState(null, "", getBaseUrl());
    } else {
      global.location.hash = "";
    }
    showView("setup");
  }

  function syncFromHash() {
    const token = extractTokenFromHash();
    closeRevealModal(false);
    state.sessionData = null;

    if (!token) {
      state.currentToken = "";
      showView("setup");
      return;
    }

    state.currentToken = token;
    els.inputUnlockPassword.value = "";
    setError(els.unlockError, "");
    showView("lock");
  }

  function bindEvents() {
    els.btnSoundToggle.addEventListener("click", function () {
      const nextMuted = !FX.sound.getMuted();
      FX.sound.setMuted(nextMuted);
      updateSoundButton();
      if (!nextMuted) {
        FX.sound.playClick();
      }
    });

    els.btnAddParticipant.addEventListener("click", function () {
      addParticipantsFromInput(els.inputParticipant.value);
      els.inputParticipant.focus();
    });

    els.inputParticipant.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        addParticipantsFromInput(els.inputParticipant.value);
      }
    });

    els.inputParticipant.addEventListener("paste", function (event) {
      const text = event.clipboardData && event.clipboardData.getData("text");
      if (text && /[\r\n,]/.test(text)) {
        event.preventDefault();
        addParticipantsFromInput(text);
      }
    });

    els.btnToggleSetupPw.addEventListener("click", function () {
      togglePasswordVisibility(els.inputSetupPassword, els.btnToggleSetupPw);
    });

    els.btnToggleUnlockPw.addEventListener("click", function () {
      togglePasswordVisibility(els.inputUnlockPassword, els.btnToggleUnlockPw);
    });

    els.setupForm.addEventListener("submit", handleSetupSubmit);
    els.unlockForm.addEventListener("submit", handleUnlockSubmit);

    els.btnCopyLink.addEventListener("click", function () {
      copyToClipboard(els.shareUrlOutput.value, "Enlace copiado");
    });

    els.btnCopyMessage.addEventListener("click", function () {
      const title = (state.sessionData && state.sessionData.t) || "Amigo Invisible";
      const message =
        "Hola! Ya esta listo el sorteo de \"" + title + "\".\n" +
        "Entra aqui, escribe la contrasena del grupo y toca tu nombre para ver quien te toco:\n" +
        els.shareUrlOutput.value;
      copyToClipboard(message, "Mensaje copiado");
    });

    els.btnOpenSession.addEventListener("click", function () {
      if (!state.sessionData) {
        syncFromHash();
        return;
      }
      FX.sound.playClick();
      renderGameBoard();
      showView("game");
    });

    els.btnNewDrawFromShare.addEventListener("click", function () {
      FX.sound.playClick();
      resetToNewSetup();
    });

    els.btnNewDrawFromLock.addEventListener("click", function () {
      FX.sound.playClick();
      resetToNewSetup();
    });

    els.btnLockSession.addEventListener("click", function () {
      FX.sound.playClick();
      lockSession();
    });

    els.btnNewDrawFromGame.addEventListener("click", function () {
      FX.sound.playClick();
      resetToNewSetup();
    });

    els.btnConfirmReveal.addEventListener("click", function () {
      FX.sound.playClick();
      startRevealSequence();
    });

    els.btnCancelReveal.addEventListener("click", function () {
      FX.sound.playClick();
      closeRevealModal(false);
    });

    els.btnCloseReveal.addEventListener("click", function () {
      FX.sound.playClick();
      closeRevealModal(true);
    });

    els.overlayBackdrop.addEventListener("click", function () {
      if (state.isRevealing) return;
      const flipped = els.flipCard.classList.contains("is-flipped");
      closeRevealModal(flipped);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !els.revealOverlay.hidden && !state.isRevealing) {
        const flipped = els.flipCard.classList.contains("is-flipped");
        closeRevealModal(flipped);
      }
    });

    global.addEventListener("hashchange", syncFromHash);
  }

  function init() {
    cacheElements();
    updateSoundButton();
    renderParticipantChips();
    bindEvents();
    syncFromHash();
  }

  document.addEventListener("DOMContentLoaded", init);
})(window);
