(function (global) {
  "use strict";

  const VERSION_AES_GCM = 1;
  const VERSION_FALLBACK = 2;
  const SALT_LENGTH = 16;
  const IV_LENGTH = 12;
  const PBKDF2_ITERATIONS = 100000;
  const FALLBACK_ITERATIONS = 2000;

  const textEncoder = new TextEncoder();
  const textDecoder = new TextDecoder();

  function getRandomBytes(length) {
    const out = new Uint8Array(length);
    if (global.crypto && typeof global.crypto.getRandomValues === "function") {
      global.crypto.getRandomValues(out);
      return out;
    }
    for (let i = 0; i < length; i++) {
      out[i] = Math.floor(Math.random() * 256);
    }
    return out;
  }

  function bytesToBase64Url(bytes) {
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function base64UrlToBytes(str) {
    if (typeof str !== "string" || str.length === 0 || !/^[A-Za-z0-9_-]+$/.test(str)) {
      throw new Error("INVALID_TOKEN");
    }
    const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
    let binary;
    try {
      binary = atob(padded);
    } catch (_err) {
      throw new Error("INVALID_TOKEN");
    }
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }

  function concatBytes() {
    let total = 0;
    for (let i = 0; i < arguments.length; i++) {
      total += arguments[i].length;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (let i = 0; i < arguments.length; i++) {
      out.set(arguments[i], offset);
      offset += arguments[i].length;
    }
    return out;
  }

  function constantTimeEqual(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
      diff |= a[i] ^ b[i];
    }
    return diff === 0;
  }

  function hasWebCrypto() {
    return Boolean(
      global.crypto &&
      global.crypto.subtle &&
      typeof global.crypto.subtle.importKey === "function" &&
      typeof global.crypto.subtle.deriveKey === "function" &&
      typeof global.crypto.subtle.encrypt === "function" &&
      typeof global.crypto.subtle.decrypt === "function"
    );
  }

  async function deriveAesKey(password, salt) {
    const baseKey = await global.crypto.subtle.importKey(
      "raw",
      textEncoder.encode(password),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    return global.crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: salt,
        iterations: PBKDF2_ITERATIONS,
        hash: "SHA-256"
      },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function encryptV1(plainBytes, password) {
    const salt = getRandomBytes(SALT_LENGTH);
    const iv = getRandomBytes(IV_LENGTH);
    const key = await deriveAesKey(password, salt);
    const cipherBuffer = await global.crypto.subtle.encrypt(
      { name: "AES-GCM", iv: iv },
      key,
      plainBytes
    );
    const version = new Uint8Array([VERSION_AES_GCM]);
    return concatBytes(version, salt, iv, new Uint8Array(cipherBuffer));
  }

  async function decryptV1(bytes, password) {
    // Minimum length: 1B version + 16B salt + 12B IV + 16B GCM auth tag
    if (bytes.length < 1 + SALT_LENGTH + IV_LENGTH + 16) {
      throw new Error("INVALID_TOKEN");
    }
    if (!hasWebCrypto()) {
      throw new Error("WEBCRYPTO_UNAVAILABLE");
    }
    const salt = bytes.slice(1, 1 + SALT_LENGTH);
    const iv = bytes.slice(1 + SALT_LENGTH, 1 + SALT_LENGTH + IV_LENGTH);
    const cipherBytes = bytes.slice(1 + SALT_LENGTH + IV_LENGTH);
    const key = await deriveAesKey(password, salt);
    try {
      const plainBuffer = await global.crypto.subtle.decrypt(
        { name: "AES-GCM", iv: iv },
        key,
        cipherBytes
      );
      return new Uint8Array(plainBuffer);
    } catch (_err) {
      throw new Error("INVALID_PASSWORD");
    }
  }

  // Pure-JS SHA-256 used only as fallback when Web Crypto SubtleCrypto is unavailable (e.g., insecure file:// origins)
  const SHA256_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function rotr(val, bits) {
    return (val >>> bits) | (val << (32 - bits));
  }

  function sha256(inputBytes) {
    const bitLen = inputBytes.length * 8;
    const paddedLen = Math.ceil((inputBytes.length + 9) / 64) * 64;
    const padded = new Uint8Array(paddedLen);
    padded.set(inputBytes);
    padded[inputBytes.length] = 0x80;
    const view = new DataView(padded.buffer);
    view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(paddedLen - 4, bitLen >>> 0, false);

    let h0 = 0x6a09e667;
    let h1 = 0xbb67ae85;
    let h2 = 0x3c6ef372;
    let h3 = 0xa54ff53a;
    let h4 = 0x510e527f;
    let h5 = 0x9b05688c;
    let h6 = 0x1f83d9ab;
    let h7 = 0x5be0cd19;

    const w = new Uint32Array(64);
    for (let offset = 0; offset < paddedLen; offset += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] = view.getUint32(offset + i * 4, false);
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      let a = h0;
      let b = h1;
      let c = h2;
      let d = h3;
      let e = h4;
      let f = h5;
      let g = h6;
      let h = h7;

      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;

        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }

      h0 = (h0 + a) >>> 0;
      h1 = (h1 + b) >>> 0;
      h2 = (h2 + c) >>> 0;
      h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0;
      h5 = (h5 + f) >>> 0;
      h6 = (h6 + g) >>> 0;
      h7 = (h7 + h) >>> 0;
    }

    const out = new Uint8Array(32);
    const outView = new DataView(out.buffer);
    outView.setUint32(0, h0, false);
    outView.setUint32(4, h1, false);
    outView.setUint32(8, h2, false);
    outView.setUint32(12, h3, false);
    outView.setUint32(16, h4, false);
    outView.setUint32(20, h5, false);
    outView.setUint32(24, h6, false);
    outView.setUint32(28, h7, false);
    return out;
  }

  function deriveFallbackKeys(password, salt) {
    const pwBytes = textEncoder.encode(password);
    let state = sha256(concatBytes(salt, pwBytes));
    for (let i = 0; i < FALLBACK_ITERATIONS; i++) {
      state = sha256(concatBytes(state, salt, pwBytes));
    }
    const encKey = sha256(concatBytes(state, textEncoder.encode("enc")));
    const macKey = sha256(concatBytes(state, textEncoder.encode("mac")));
    return { encKey: encKey, macKey: macKey };
  }

  function xorKeystream(dataBytes, encKey, salt) {
    const out = new Uint8Array(dataBytes.length);
    const counter = new Uint8Array(4);
    const counterView = new DataView(counter.buffer);
    let blockIndex = 0;

    for (let offset = 0; offset < dataBytes.length; offset += 32) {
      counterView.setUint32(0, blockIndex, false);
      const mask = sha256(concatBytes(encKey, salt, counter));
      const chunkLen = Math.min(32, dataBytes.length - offset);
      for (let j = 0; j < chunkLen; j++) {
        out[offset + j] = dataBytes[offset + j] ^ mask[j];
      }
      blockIndex++;
    }
    return out;
  }

  function encryptV2(plainBytes, password) {
    const salt = getRandomBytes(SALT_LENGTH);
    const keys = deriveFallbackKeys(password, salt);
    const cipherBytes = xorKeystream(plainBytes, keys.encKey, salt);
    const header = concatBytes(new Uint8Array([VERSION_FALLBACK]), salt);
    const tag = sha256(concatBytes(keys.macKey, header, cipherBytes));
    return concatBytes(header, cipherBytes, tag);
  }

  function decryptV2(bytes, password) {
    // Minimum length: 1B version + 16B salt + 32B MAC tag
    if (bytes.length < 1 + SALT_LENGTH + 32) {
      throw new Error("INVALID_TOKEN");
    }
    const salt = bytes.slice(1, 1 + SALT_LENGTH);
    const cipherBytes = bytes.slice(1 + SALT_LENGTH, bytes.length - 32);
    const providedTag = bytes.slice(bytes.length - 32);
    const keys = deriveFallbackKeys(password, salt);
    const header = bytes.slice(0, 1 + SALT_LENGTH);
    const expectedTag = sha256(concatBytes(keys.macKey, header, cipherBytes));

    if (!constantTimeEqual(providedTag, expectedTag)) {
      throw new Error("INVALID_PASSWORD");
    }
    return xorKeystream(cipherBytes, keys.encKey, salt);
  }

  async function encryptPayload(payloadObj, password) {
    const jsonBytes = textEncoder.encode(JSON.stringify(payloadObj));
    const packed = hasWebCrypto()
      ? await encryptV1(jsonBytes, password)
      : encryptV2(jsonBytes, password);
    return bytesToBase64Url(packed);
  }

  async function decryptPayload(token, password) {
    const bytes = base64UrlToBytes(token);
    if (bytes.length < 2) {
      throw new Error("INVALID_TOKEN");
    }
    const version = bytes[0];
    let plainBytes;
    if (version === VERSION_AES_GCM) {
      plainBytes = await decryptV1(bytes, password);
    } else if (version === VERSION_FALLBACK) {
      plainBytes = decryptV2(bytes, password);
    } else {
      throw new Error("INVALID_TOKEN");
    }

    try {
      return JSON.parse(textDecoder.decode(plainBytes));
    } catch (_err) {
      throw new Error("INVALID_TOKEN");
    }
  }

  function fingerprintToken(token) {
    let hash1 = 0x811c9dc5;
    let hash2 = 0x811c9dc5;
    for (let i = 0; i < token.length; i++) {
      const ch = token.charCodeAt(i);
      hash1 ^= ch;
      hash1 = Math.imul(hash1, 0x01000193) >>> 0;
      hash2 ^= ch ^ (i & 0xff);
      hash2 = Math.imul(hash2, 0x01000193) >>> 0;
    }
    return hash1.toString(16).padStart(8, "0") + hash2.toString(16).padStart(8, "0");
  }

  global.SecretSantaCrypto = {
    encryptPayload: encryptPayload,
    decryptPayload: decryptPayload,
    fingerprintToken: fingerprintToken
  };
})(window);
