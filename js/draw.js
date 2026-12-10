(function (global) {
  "use strict";

  const MIN_PARTICIPANTS = 3;
  const MIN_PASSWORD_LENGTH = 4;

  function normalizeName(raw) {
    if (typeof raw !== "string") return "";
    return raw.trim().replace(/\s+/g, " ");
  }

  function parseParticipantsInput(rawText) {
    if (typeof rawText !== "string") return [];
    return rawText
      .split(/[\r\n,]+/)
      .map(normalizeName)
      .filter(function (name) {
        return name.length > 0;
      });
  }

  function randomInt(maxExclusive) {
    if (maxExclusive <= 1) return 0;
    if (global.crypto && typeof global.crypto.getRandomValues === "function") {
      // Rejection sampling avoids modulo bias
      const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
      const buf = new Uint32Array(1);
      while (true) {
        global.crypto.getRandomValues(buf);
        if (buf[0] < limit) {
          return buf[0] % maxExclusive;
        }
      }
    }
    return Math.floor(Math.random() * maxExclusive);
  }

  function generateDerangement(count) {
    if (!Number.isInteger(count) || count < 2) {
      throw new RangeError("Derangement requires at least 2 participants.");
    }

    const indices = new Array(count);
    for (let attempt = 0; attempt < 1000; attempt++) {
      for (let i = 0; i < count; i++) {
        indices[i] = i;
      }
      for (let i = count - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        const tmp = indices[i];
        indices[i] = indices[j];
        indices[j] = tmp;
      }
      let valid = true;
      for (let i = 0; i < count; i++) {
        if (indices[i] === i) {
          valid = false;
          break;
        }
      }
      if (valid) {
        return indices.slice();
      }
    }

    // Fallback cyclic shift if rejection sampling exceeded 1000 iterations
    const shift = 1 + randomInt(count - 1);
    for (let i = 0; i < count; i++) {
      indices[i] = (i + shift) % count;
    }
    return indices;
  }

  function validateSetup(participants, password) {
    if (!Array.isArray(participants) || participants.length < MIN_PARTICIPANTS) {
      return {
        ok: false,
        error: "Agrega al menos " + MIN_PARTICIPANTS + " participantes para hacer el sorteo."
      };
    }

    const seen = new Set();
    for (let i = 0; i < participants.length; i++) {
      const normalized = normalizeName(participants[i]);
      if (!normalized) {
        return { ok: false, error: "Hay un nombre vacio en la lista." };
      }
      const key = normalized.toLowerCase();
      if (seen.has(key)) {
        return {
          ok: false,
          error: "El nombre \"" + normalized + "\" esta repetido."
        };
      }
      seen.add(key);
    }

    if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
      return {
        ok: false,
        error: "La contrasena debe tener al menos " + MIN_PASSWORD_LENGTH + " caracteres."
      };
    }

    return { ok: true, error: "" };
  }

  global.SecretSantaDraw = {
    MIN_PARTICIPANTS: MIN_PARTICIPANTS,
    MIN_PASSWORD_LENGTH: MIN_PASSWORD_LENGTH,
    normalizeName: normalizeName,
    parseParticipantsInput: parseParticipantsInput,
    generateDerangement: generateDerangement,
    validateSetup: validateSetup
  };
})(window);
