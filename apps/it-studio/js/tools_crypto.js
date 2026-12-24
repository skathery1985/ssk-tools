/* ==========================================================================
   IT Studio — Cryptography & Token Utilities
   Tools: 2. Hash Text | 3. UUIDs Generator | 4. Encryption | 5. HMAC | 12. JWT Parser
   ========================================================================== */

(function () {
  'use strict';

  const { L, tr, svg, escapeHtml, escapeAttr, copyText } = ITStudio;

  function formatWordArray(wordArray, encoding) {
    const hex = wordArray.toString(CryptoJS.enc.Hex);
    switch (encoding) {
      case 'hex':
        return hex.toLowerCase();
      case 'hexUpper':
        return hex.toUpperCase();
      case 'base64':
        return wordArray.toString(CryptoJS.enc.Base64);
      case 'base64url':
        return wordArray.toString(CryptoJS.enc.Base64)
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '');
      case 'bin':
        return Array.from(hex).map(c => parseInt(c, 16).toString(2).padStart(4, '0')).join('');
      default:
        return hex;
    }
  }

  function bytesToWordArray(u8) {
    const words = [];
    for (let i = 0; i < u8.length; i++) {
      words[i >>> 2] |= u8[i] << (24 - (i % 4) * 8);
    }
    return CryptoJS.lib.WordArray.create(words, u8.length);
  }

  function hexToBytes(hexStr) {
    const clean = hexStr.replace(/[^0-9a-fA-F]/g, '');
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < out.length; i++) {
      out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }

  function bytesToUuidString(b) {
    const h = Array.from(b.slice(0, 16)).map(x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
  }

  /* ========================================================================
     Tool 2: Hash Text
     ======================================================================== */
  const hashState = { text: 'SSK Labs', encoding: null };

  ITStudio.registerTool('hash-text', async container => {
    await ITStudio.loadLib('cryptoJs');
    const cOpts = SSKPlatform.requireValue(window.IT_CFG, 'cryptoOptions');
    if (!hashState.encoding) hashState.encoding = cOpts.defaultDigestEncoding;

    const encOptsHtml = cOpts.digestEncodings.map(e =>
      `<option value="${e.value}" ${e.value === hashState.encoding ? 'selected' : ''}>${escapeHtml(SSKPlatform.localize(e.label))}</option>`
    ).join('');

    container.innerHTML = `
      <section class="ssk-card" style="margin-bottom:16px">
        <div class="it-two-col">
          <div class="it-field">
            <label for="htInput">${L('النص', 'Text to hash')}</label>
            <textarea id="htInput" rows="3" dir="auto">${escapeHtml(hashState.text)}</textarea>
          </div>
          <div class="it-field">
            <label for="htEnc">${L('الترميز', 'Encoding')}</label>
            <select id="htEnc">${encOptsHtml}</select>
          </div>
        </div>
      </section>
      <section class="ssk-card">
        <div class="it-kv-list" id="htResults"></div>
      </section>
    `;

    const compute = () => {
      const listEl = document.getElementById('htResults');
      const rows = cOpts.hashAlgorithms.map(alg => {
        const fn = CryptoJS[alg];
        const wa = fn(hashState.text);
        const digest = formatWordArray(wa, hashState.encoding);
        return `
          <div class="it-kv-row">
            <span class="it-kv-lbl">${alg}</span>
            <div class="it-kv-val">${escapeHtml(digest)}</div>
            <button type="button" class="ssk-btn ssk-btn-sm" data-copy-val="${escapeAttr(digest)}">
              ${svg('copy')}
              <span>${tr('copy')}</span>
            </button>
          </div>
        `;
      }).join('');
      listEl.innerHTML = rows;
      listEl.querySelectorAll('[data-copy-val]').forEach(btn => {
        btn.addEventListener('click', () => copyText(btn.dataset.copyVal));
      });
    };

    document.getElementById('htInput').addEventListener('input', e => {
      hashState.text = e.target.value;
      compute();
    });
    document.getElementById('htEnc').addEventListener('change', e => {
      hashState.encoding = e.target.value;
      compute();
    });

    compute();
  });

  /* ========================================================================
     Tool 3: UUIDs Generator (NIL, v1, v3, v4, v5, v7)
     ======================================================================== */
  let v1Seq = Math.floor(Math.random() * 0x3fff);
  const v1Node = (() => {
    const n = new Uint8Array(6);
    crypto.getRandomValues(n);
    n[0] |= 0x01; // multicast bit per RFC 4122
    return n;
  })();

  function generateSingleUuid(version, nsUuid, nameStr) {
    if (version === 'NIL') {
      return '00000000-0000-0000-0000-000000000000';
    }
    if (version === 'v4') {
      if (crypto.randomUUID) return crypto.randomUUID();
      const b = new Uint8Array(16);
      crypto.getRandomValues(b);
      b[6] = (b[6] & 0x0f) | 0x40;
      b[8] = (b[8] & 0x3f) | 0x80;
      return bytesToUuidString(b);
    }
    if (version === 'v7') {
      const b = new Uint8Array(16);
      crypto.getRandomValues(b);
      let ts = BigInt(Date.now());
      for (let i = 5; i >= 0; i--) {
        b[i] = Number(ts & 0xffn);
        ts >>= 8n;
      }
      b[6] = (b[6] & 0x0f) | 0x70;
      b[8] = (b[8] & 0x3f) | 0x80;
      return bytesToUuidString(b);
    }
    if (version === 'v1') {
      v1Seq = (v1Seq + 1) & 0x3fff;
      const gregOffset = 122192928000000000n;
      const ticks = gregOffset + BigInt(Date.now()) * 10000n + BigInt(v1Seq % 10000);
      const timeLow = Number(ticks & 0xffffffffn);
      const timeMid = Number((ticks >> 32n) & 0xffffn);
      const timeHi = Number((ticks >> 48n) & 0x0fffn) | 0x1000;
      const clockSeq = 0x8000 | v1Seq;

      const b = new Uint8Array(16);
      new DataView(b.buffer).setUint32(0, timeLow, false);
      new DataView(b.buffer).setUint16(4, timeMid, false);
      new DataView(b.buffer).setUint16(6, timeHi, false);
      new DataView(b.buffer).setUint16(8, clockSeq, false);
      b.set(v1Node, 10);
      return bytesToUuidString(b);
    }
    if (version === 'v3' || version === 'v5') {
      const nsBytes = hexToBytes(nsUuid);
      if (nsBytes.length !== 16) {
        throw new Error(L('معرّف Namespace يجب أن يكون UUID صالحاً من 16 بايت', 'Namespace must be a valid 16-byte UUID'));
      }
      const nameBytes = new TextEncoder().encode(nameStr || '');
      const combined = new Uint8Array(16 + nameBytes.length);
      combined.set(nsBytes, 0);
      combined.set(nameBytes, 16);
      const wa = bytesToWordArray(combined);
      const digestHex = (version === 'v3' ? CryptoJS.MD5(wa) : CryptoJS.SHA1(wa)).toString(CryptoJS.enc.Hex);
      const out = hexToBytes(digestHex.slice(0, 32));
      out[6] = (out[6] & 0x0f) | (version === 'v3' ? 0x30 : 0x50);
      out[8] = (out[8] & 0x3f) | 0x80;
      return bytesToUuidString(out);
    }
    throw new Error(`Unsupported UUID version: ${version}`);
  }

  const uuidState = {
    version: null,
    count: null,
    nsPreset: 'URL',
    nsCustom: '',
    name: 'https://ssklabs.dev',
    uppercase: false,
    hyphens: true,
    braces: false,
    output: ''
  };

  ITStudio.registerTool('uuid-generator', async container => {
    await ITStudio.loadLib('cryptoJs');
    const cOpts = SSKPlatform.requireValue(window.IT_CFG, 'cryptoOptions');
    if (!uuidState.version) uuidState.version = cOpts.defaultUuidVersion;
    if (!uuidState.count) uuidState.count = cOpts.defaultUuidCount;
    if (!uuidState.nsCustom) uuidState.nsCustom = cOpts.uuidNamespaces[1].uuid;

    const renderView = () => {
      const isNameBased = uuidState.version === 'v3' || uuidState.version === 'v5';
      const isSingleFixed = isNameBased || uuidState.version === 'NIL';

      const verPills = cOpts.uuidVersions.map(v =>
        `<button type="button" class="chip ${uuidState.version === v ? 'on' : ''}" data-uuid-ver="${v}">${v}</button>`
      ).join('');

      const nsPills = cOpts.uuidNamespaces.map(ns =>
        `<button type="button" class="chip ${uuidState.nsPreset === ns.name ? 'on' : ''}" data-ns-name="${ns.name}" data-ns-val="${ns.uuid}">${ns.name}</button>`
      ).join('');

      container.innerHTML = `
        <section class="ssk-card" style="margin-bottom:16px">
          <div class="it-field">
            <label>${L('إصدار UUID (UUID Version)', 'UUID Version')}</label>
            <div style="display:flex;gap:6px;flex-wrap:wrap">${verPills}</div>
          </div>

          ${isNameBased ? `
            <div class="it-two-col" style="margin-top:12px">
              <div class="it-field">
                <label>${L('نطاق الأسماء (Namespace)', 'Namespace')}</label>
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">${nsPills}</div>
                <input type="text" id="uuidNsIn" class="it-mono" value="${escapeAttr(uuidState.nsCustom)}" />
              </div>
              <div class="it-field">
                <label for="uuidNameIn">${L('الاسم (Name)', 'Name')}</label>
                <input type="text" id="uuidNameIn" dir="auto" value="${escapeAttr(uuidState.name)}" />
              </div>
            </div>
          ` : ''}

          <div class="it-two-col" style="margin-top:12px;align-items:end">
            <div class="it-field" style="margin-bottom:0">
              <label for="uuidQty">${L('الكمية (Quantity)', 'Quantity')}</label>
              <input type="number" id="uuidQty" min="1" max="${cOpts.maxUuidCount}" value="${isSingleFixed ? 1 : uuidState.count}" ${isSingleFixed ? 'disabled' : ''} />
            </div>
            <div style="display:flex;gap:14px;flex-wrap:wrap;padding-bottom:6px">
              <label class="check"><input type="checkbox" id="uuidUpper" ${uuidState.uppercase ? 'checked' : ''} /><span>${L('أحرف كبيرة (UPPERCASE)', 'UPPERCASE')}</span></label>
              <label class="check"><input type="checkbox" id="uuidHyph" ${uuidState.hyphens ? 'checked' : ''} /><span>${L('شرطات (-)', 'Hyphens (-)')}</span></label>
              <label class="check"><input type="checkbox" id="uuidBrace" ${uuidState.braces ? 'checked' : ''} /><span>${L('أقواس { }', 'Braces { }')}</span></label>
            </div>
          </div>
        </section>

        <section class="ssk-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap">
            <strong>${L('المعرّفات المولّدة', 'Generated UUIDs')}</strong>
            <div style="display:flex;gap:8px">
              <button type="button" id="uuidRegenBtn" class="ssk-btn ssk-btn-sm">${svg('refresh')}<span>${tr('refresh')}</span></button>
              <button type="button" id="uuidCopyBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${tr('copy')}</span></button>
            </div>
          </div>
          <div id="uuidErr" class="it-err-box hidden"></div>
          <textarea id="uuidOut" class="it-mono" rows="8" readonly></textarea>
        </section>
      `;

      const generateBatch = () => {
        const errEl = document.getElementById('uuidErr');
        const outEl = document.getElementById('uuidOut');
        errEl.classList.add('hidden');
        try {
          const qty = isSingleFixed ? 1 : Math.max(1, Math.min(cOpts.maxUuidCount, parseInt(uuidState.count, 10) || 1));
          const list = [];
          for (let i = 0; i < qty; i++) {
            let u = generateSingleUuid(uuidState.version, uuidState.nsCustom, uuidState.name);
            if (!uuidState.hyphens) u = u.replace(/-/g, '');
            if (uuidState.uppercase) u = u.toUpperCase();
            if (uuidState.braces) u = `{${u}}`;
            list.push(u);
          }
          uuidState.output = list.join('\n');
          outEl.value = uuidState.output;
        } catch (err) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
          outEl.value = '';
        }
      };

      container.querySelectorAll('[data-uuid-ver]').forEach(btn => {
        btn.addEventListener('click', () => {
          uuidState.version = btn.dataset.uuidVer;
          renderView();
        });
      });

      container.querySelectorAll('[data-ns-name]').forEach(btn => {
        btn.addEventListener('click', () => {
          uuidState.nsPreset = btn.dataset.nsName;
          uuidState.nsCustom = btn.dataset.nsVal;
          renderView();
        });
      });

      const nsIn = document.getElementById('uuidNsIn');
      if (nsIn) {
        nsIn.addEventListener('input', () => {
          uuidState.nsCustom = nsIn.value.trim();
          uuidState.nsPreset = '';
          generateBatch();
        });
      }

      const nameIn = document.getElementById('uuidNameIn');
      if (nameIn) {
        nameIn.addEventListener('input', () => {
          uuidState.name = nameIn.value;
          generateBatch();
        });
      }

      document.getElementById('uuidQty').addEventListener('input', e => {
        uuidState.count = parseInt(e.target.value, 10) || 1;
        generateBatch();
      });

      document.getElementById('uuidUpper').addEventListener('change', e => { uuidState.uppercase = e.target.checked; generateBatch(); });
      document.getElementById('uuidHyph').addEventListener('change', e => { uuidState.hyphens = e.target.checked; generateBatch(); });
      document.getElementById('uuidBrace').addEventListener('change', e => { uuidState.braces = e.target.checked; generateBatch(); });

      document.getElementById('uuidRegenBtn').addEventListener('click', generateBatch);
      document.getElementById('uuidCopyBtn').addEventListener('click', () => copyText(uuidState.output));

      generateBatch();
    };

    renderView();
  });

  /* ========================================================================
     Tool 4: Encrypt / Decrypt Text (AES, TripleDES, Rabbit, RC4)
     ======================================================================== */
  const cipherState = {
    encText: 'SSK Labs Confidential Payload',
    encKey: 'ssk-secret-key',
    encAlg: null,
    decText: '',
    decKey: 'ssk-secret-key',
    decAlg: null
  };

  ITStudio.registerTool('encryption', async container => {
    await ITStudio.loadLib('cryptoJs');
    const cOpts = SSKPlatform.requireValue(window.IT_CFG, 'cryptoOptions');
    if (!cipherState.encAlg) cipherState.encAlg = cOpts.defaultCipher;
    if (!cipherState.decAlg) cipherState.decAlg = cOpts.defaultCipher;

    const algOptions = sel => cOpts.ciphers.map(c => `<option value="${c}" ${c === sel ? 'selected' : ''}>${c}</option>`).join('');

    container.innerHTML = `
      <div class="it-two-col">
        <!-- Encrypt Card -->
        <section class="ssk-card">
          <h3 style="margin:0 0 12px;font-size:17px;font-weight:800">${L('تشفير نص (Encrypt)', 'Encrypt')}</h3>
          <div class="it-field">
            <label for="cipEncIn">${L('النص الأصلي (Your text)', 'Your text')}</label>
            <textarea id="cipEncIn" rows="3" dir="auto">${escapeHtml(cipherState.encText)}</textarea>
          </div>
          <div class="it-two-col">
            <div class="it-field">
              <label for="cipEncKey">${L('المفتاح السري (Secret key)', 'Your secret key')}</label>
              <input id="cipEncKey" type="text" class="it-mono" value="${escapeAttr(cipherState.encKey)}" />
            </div>
            <div class="it-field">
              <label for="cipEncAlg">${L('خوارزمية التشفير (Algorithm)', 'Encryption algorithm')}</label>
              <select id="cipEncAlg">${algOptions(cipherState.encAlg)}</select>
            </div>
          </div>
          <div class="it-field" style="margin-bottom:8px">
            <label for="cipEncOut">${L('النص المشفر الناتج', 'Your text encrypted')}</label>
            <textarea id="cipEncOut" class="it-mono" rows="3" readonly></textarea>
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end">
            <button type="button" id="cipSendToDecBtn" class="ssk-btn ssk-btn-sm">${L('إرسال لقسم فك التشفير ←', 'Send to Decrypt →')}</button>
            <button type="button" id="cipCopyEncBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${tr('copy')}</span></button>
          </div>
        </section>

        <!-- Decrypt Card -->
        <section class="ssk-card">
          <h3 style="margin:0 0 12px;font-size:17px;font-weight:800">${L('فك تشفير نص (Decrypt)', 'Decrypt')}</h3>
          <div class="it-field">
            <label for="cipDecIn">${L('النص المشفر (Encrypted text)', 'Your encrypted text')}</label>
            <textarea id="cipDecIn" class="it-mono" rows="3">${escapeHtml(cipherState.decText)}</textarea>
          </div>
          <div class="it-two-col">
            <div class="it-field">
              <label for="cipDecKey">${L('المفتاح السري (Secret key)', 'Your secret key')}</label>
              <input id="cipDecKey" type="text" class="it-mono" value="${escapeAttr(cipherState.decKey)}" />
            </div>
            <div class="it-field">
              <label for="cipDecAlg">${L('خوارزمية التشفير (Algorithm)', 'Encryption algorithm')}</label>
              <select id="cipDecAlg">${algOptions(cipherState.decAlg)}</select>
            </div>
          </div>
          <div class="it-field" style="margin-bottom:8px">
            <label for="cipDecOut">${L('النص المفكوك الناتج', 'Your decrypted text')}</label>
            <textarea id="cipDecOut" rows="3" dir="auto" readonly></textarea>
            <div id="cipDecErr" class="it-err-box hidden"></div>
          </div>
          <div style="display:flex;justify-content:flex-end">
            <button type="button" id="cipCopyDecBtn" class="ssk-btn ssk-btn-pri ssk-btn-sm">${svg('copy')}<span>${tr('copy')}</span></button>
          </div>
        </section>
      </div>
    `;

    const runEncrypt = () => {
      const out = CryptoJS[cipherState.encAlg].encrypt(cipherState.encText, cipherState.encKey).toString();
      document.getElementById('cipEncOut').value = out;
      if (!cipherState.decText) {
        cipherState.decText = out;
        document.getElementById('cipDecIn').value = out;
      }
    };

    const runDecrypt = () => {
      const errEl = document.getElementById('cipDecErr');
      const outEl = document.getElementById('cipDecOut');
      errEl.classList.add('hidden');
      if (!cipherState.decText.trim()) {
        outEl.value = '';
        return;
      }
      try {
        const bytes = CryptoJS[cipherState.decAlg].decrypt(cipherState.decText.trim(), cipherState.decKey);
        const utf8 = bytes.toString(CryptoJS.enc.Utf8);
        if (!utf8 && bytes.sigBytes !== 0) {
          throw new Error(L('تعذر فك التشفير — تحقق من المفتاح السري أو الخوارزمية', 'Unable to decrypt — check your secret key or cipher algorithm'));
        }
        outEl.value = utf8;
      } catch (err) {
        outEl.value = '';
        errEl.textContent = err.message || L('فشل فك التشفير', 'Decryption failed');
        errEl.classList.remove('hidden');
      }
    };

    document.getElementById('cipEncIn').addEventListener('input', e => { cipherState.encText = e.target.value; runEncrypt(); });
    document.getElementById('cipEncKey').addEventListener('input', e => { cipherState.encKey = e.target.value; runEncrypt(); });
    document.getElementById('cipEncAlg').addEventListener('change', e => { cipherState.encAlg = e.target.value; runEncrypt(); });

    document.getElementById('cipDecIn').addEventListener('input', e => { cipherState.decText = e.target.value; runDecrypt(); });
    document.getElementById('cipDecKey').addEventListener('input', e => { cipherState.decKey = e.target.value; runDecrypt(); });
    document.getElementById('cipDecAlg').addEventListener('change', e => { cipherState.decAlg = e.target.value; runDecrypt(); });

    document.getElementById('cipSendToDecBtn').addEventListener('click', () => {
      cipherState.decText = document.getElementById('cipEncOut').value;
      cipherState.decKey = cipherState.encKey;
      cipherState.decAlg = cipherState.encAlg;
      document.getElementById('cipDecIn').value = cipherState.decText;
      document.getElementById('cipDecKey').value = cipherState.decKey;
      document.getElementById('cipDecAlg').value = cipherState.decAlg;
      runDecrypt();
    });

    document.getElementById('cipCopyEncBtn').addEventListener('click', () => copyText(document.getElementById('cipEncOut').value));
    document.getElementById('cipCopyDecBtn').addEventListener('click', () => copyText(document.getElementById('cipDecOut').value));

    runEncrypt();
    runDecrypt();
  });

  /* ========================================================================
     Tool 5: HMAC Generator
     ======================================================================== */
  const hmacState = {
    text: 'SSK Labs Webhook Payload',
    secret: 'my-webhook-secret',
    alg: null,
    encoding: null
  };

  ITStudio.registerTool('hmac-generator', async container => {
    await ITStudio.loadLib('cryptoJs');
    const cOpts = SSKPlatform.requireValue(window.IT_CFG, 'cryptoOptions');
    if (!hmacState.alg) hmacState.alg = cOpts.defaultHmacAlgorithm;
    if (!hmacState.encoding) hmacState.encoding = cOpts.defaultDigestEncoding;

    const algOpts = cOpts.hashAlgorithms.map(a => `<option value="${a}" ${a === hmacState.alg ? 'selected' : ''}>${a}</option>`).join('');
    const encOpts = cOpts.digestEncodings.map(e => `<option value="${e.value}" ${e.value === hmacState.encoding ? 'selected' : ''}>${escapeHtml(SSKPlatform.localize(e.label))}</option>`).join('');

    container.innerHTML = `
      <section class="ssk-card">
        <div class="it-field">
          <label for="hmText">${L('النص المراد حساب HMAC له (Plain text)', 'Plain text to compute the hash')}</label>
          <textarea id="hmText" rows="3" dir="auto">${escapeHtml(hmacState.text)}</textarea>
        </div>
        <div class="it-three-col">
          <div class="it-field">
            <label for="hmKey">${L('المفتاح السري (Secret key)', 'Secret key')}</label>
            <input id="hmKey" type="text" class="it-mono" value="${escapeAttr(hmacState.secret)}" />
          </div>
          <div class="it-field">
            <label for="hmAlg">${L('دالة التجزئة (Hashing function)', 'Hashing function')}</label>
            <select id="hmAlg">${algOpts}</select>
          </div>
          <div class="it-field">
            <label for="hmEnc">${L('ترميز المخرج (Output encoding)', 'Output encoding')}</label>
            <select id="hmEnc">${encOpts}</select>
          </div>
        </div>
        <div class="it-field" style="margin-top:6px">
          <label for="hmOut">${L('توقيع HMAC الناتج', 'HMAC of your text')}</label>
          <div style="display:flex;gap:8px">
            <input id="hmOut" type="text" class="it-mono" readonly />
            <button type="button" id="hmCopyBtn" class="ssk-btn ssk-btn-pri">${svg('copy')}<span>${tr('copy')}</span></button>
          </div>
        </div>
      </section>
    `;

    const compute = () => {
      const fn = CryptoJS['Hmac' + hmacState.alg];
      const wa = fn(hmacState.text, hmacState.secret);
      document.getElementById('hmOut').value = formatWordArray(wa, hmacState.encoding);
    };

    document.getElementById('hmText').addEventListener('input', e => { hmacState.text = e.target.value; compute(); });
    document.getElementById('hmKey').addEventListener('input', e => { hmacState.secret = e.target.value; compute(); });
    document.getElementById('hmAlg').addEventListener('change', e => { hmacState.alg = e.target.value; compute(); });
    document.getElementById('hmEnc').addEventListener('change', e => { hmacState.encoding = e.target.value; compute(); });
    document.getElementById('hmCopyBtn').addEventListener('click', () => copyText(document.getElementById('hmOut').value));

    compute();
  });

  /* ========================================================================
     Tool 12: JWT Parser & HMAC Signature Verifier
     ======================================================================== */
  const jwtState = {
    token: null,
    verifySecret: ''
  };

  function decodeBase64UrlUtf8(seg) {
    const b64 = seg.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }

  function base64UrlToBytes(seg) {
    const b64 = seg.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  ITStudio.registerTool('jwt-parser', async container => {
    const cOpts = SSKPlatform.requireValue(window.IT_CFG, 'cryptoOptions');
    if (jwtState.token === null) jwtState.token = cOpts.sampleJwt;

    container.innerHTML = `
      <section class="ssk-card" style="margin-bottom:16px">
        <div class="it-field">
          <label for="jwtIn">${L('رمز JWT المراد تحليله (JWT to decode)', 'JWT to decode')}</label>
          <textarea id="jwtIn" class="it-mono" rows="3">${escapeHtml(jwtState.token)}</textarea>
        </div>
        <div id="jwtVisual" class="it-jwt-visual"></div>
        <div id="jwtStatusRow" style="margin-top:10px;display:flex;gap:10px;flex-wrap:wrap;align-items:center"></div>
        <div id="jwtErr" class="it-err-box hidden"></div>
      </section>

      <div id="jwtTablesWrap" class="space-y-4">
        <div class="it-two-col" style="margin-bottom:16px">
          <section class="ssk-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
              <strong>${L('الترويسة (Header)', 'Header')}</strong>
              <button type="button" id="jwtCopyHeadBtn" class="ssk-btn ssk-btn-sm">${svg('copy')}<span>JSON</span></button>
            </div>
            <div id="jwtHeaderRows" class="it-kv-list"></div>
          </section>

          <section class="ssk-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
              <strong>${L('الحمولة والمطالبات (Payload Claims)', 'Payload Claims')}</strong>
              <button type="button" id="jwtCopyPayBtn" class="ssk-btn ssk-btn-sm">${svg('copy')}<span>JSON</span></button>
            </div>
            <div id="jwtPayloadRows" class="it-kv-list"></div>
          </section>
        </div>

        <section class="ssk-card">
          <h4 style="margin:0 0 8px;font-size:15px;font-weight:800">${L('التحقق الاختياري من توقيع HMAC (HS256 / HS384 / HS512)', 'Optional HMAC Signature Verification (HS256 / HS384 / HS512)')}</h4>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            <input id="jwtSecretIn" type="text" class="it-mono" style="max-width:420px" placeholder="${escapeAttr(L('أدخل المفتاح السري للتحقق من صحة التوقيع…', 'Enter HMAC secret key to verify signature…'))}" value="${escapeAttr(jwtState.verifySecret)}" />
            <span id="jwtSigBadge"></span>
          </div>
        </section>
      </div>
    `;

    let parsedHeaderJson = '';
    let parsedPayloadJson = '';

    const parseAndRender = async () => {
      const raw = jwtState.token.trim();
      const errEl = document.getElementById('jwtErr');
      const visEl = document.getElementById('jwtVisual');
      const statusRow = document.getElementById('jwtStatusRow');
      const wrapEl = document.getElementById('jwtTablesWrap');
      const sigBadge = document.getElementById('jwtSigBadge');

      errEl.classList.add('hidden');
      statusRow.innerHTML = '';
      sigBadge.innerHTML = '';

      if (!raw) {
        visEl.innerHTML = '';
        wrapEl.classList.add('hidden');
        return;
      }

      const parts = raw.split('.');
      if (parts.length < 2 || parts.length > 3) {
        wrapEl.classList.add('hidden');
        visEl.textContent = raw;
        errEl.textContent = L('صيغة JWT غير صالحة — يجب أن يتكون الرمز من جزأين أو ثلاثة أجزاء مفصولة بنقطة (.)', 'Invalid JWT structure — expected header.payload.signature');
        errEl.classList.remove('hidden');
        return;
      }

      visEl.innerHTML = `<span class="it-jwt-h">${escapeHtml(parts[0])}</span>.<span class="it-jwt-p">${escapeHtml(parts[1])}</span>${parts[2] !== undefined ? `.<span class="it-jwt-s">${escapeHtml(parts[2])}</span>` : ''}`;

      try {
        const headerObj = JSON.parse(decodeBase64UrlUtf8(parts[0]));
        const payloadObj = JSON.parse(decodeBase64UrlUtf8(parts[1]));
        parsedHeaderJson = JSON.stringify(headerObj, null, 2);
        parsedPayloadJson = JSON.stringify(payloadObj, null, 2);
        wrapEl.classList.remove('hidden');

        // Expiration badge
        const nowSec = Math.floor(Date.now() / 1000);
        if (typeof payloadObj.exp === 'number') {
          if (payloadObj.exp > nowSec) {
            const diffMin = Math.round((payloadObj.exp - nowSec) / 60);
            statusRow.innerHTML = `<span class="it-ok-badge">✓ ${L(`صالح (ينتهي خلال ${diffMin} دقيقة)`, `VALID (Expires in ${diffMin} min)`)}</span>`;
          } else {
            statusRow.innerHTML = `<span class="it-exp-badge">✕ ${L('منتهي الصلاحية (EXPIRED)', 'TOKEN EXPIRED')}</span>`;
          }
        }

        const timeClaims = new Set(['exp', 'iat', 'nbf', 'auth_time', 'updated_at']);
        const renderObjectRows = (obj, includeClaimDesc) => Object.entries(obj).map(([k, v]) => {
          const valStr = typeof v === 'object' ? JSON.stringify(v) : String(v);
          let friendly = '';
          if (includeClaimDesc && timeClaims.has(k) && typeof v === 'number') {
            friendly = ` (${new Date(v * 1000).toISOString().replace('T', ' ').slice(0, 19)} UTC)`;
          }
          const claimDesc = includeClaimDesc && cOpts.jwtClaims[k]
            ? `<small style="display:block;color:var(--muted);font-size:10.5px">${escapeHtml(SSKPlatform.localize(cOpts.jwtClaims[k]))}</small>`
            : '';

          return `
            <div class="it-kv-row">
              <div class="it-kv-lbl">${escapeHtml(k)}${claimDesc}</div>
              <div class="it-kv-val">${escapeHtml(valStr + friendly)}</div>
              <button type="button" class="ssk-btn ssk-btn-sm" data-copy-claim="${escapeAttr(valStr)}">${svg('copy')}</button>
            </div>
          `;
        }).join('');

        document.getElementById('jwtHeaderRows').innerHTML = renderObjectRows(headerObj, false);
        document.getElementById('jwtPayloadRows').innerHTML = renderObjectRows(payloadObj, true);

        container.querySelectorAll('[data-copy-claim]').forEach(b => {
          b.addEventListener('click', () => copyText(b.dataset.copyClaim));
        });

        // Optional HMAC WebCrypto verification
        const algMap = { HS256: 'SHA-256', HS384: 'SHA-384', HS512: 'SHA-512' };
        if (jwtState.verifySecret && parts[2] && algMap[headerObj.alg]) {
          const enc = new TextEncoder();
          const key = await crypto.subtle.importKey(
            'raw',
            enc.encode(jwtState.verifySecret),
            { name: 'HMAC', hash: algMap[headerObj.alg] },
            false,
            ['verify']
          );
          const ok = await crypto.subtle.verify(
            'HMAC',
            key,
            base64UrlToBytes(parts[2]),
            enc.encode(`${parts[0]}.${parts[1]}`)
          );
          sigBadge.innerHTML = ok
            ? `<span class="it-ok-badge">✓ ${L('التوقيع مطابق وصحيح', 'Signature Verified')}</span>`
            : `<span class="it-exp-badge">✕ ${L('التوقيع غير مطابق للمفتاح', 'Invalid Signature')}</span>`;
        }
      } catch (err) {
        wrapEl.classList.add('hidden');
        errEl.textContent = L('فشل فك ترميز JSON من أجزاء الرمز: ', 'Failed to decode JWT JSON payload: ') + err.message;
        errEl.classList.remove('hidden');
      }
    };

    document.getElementById('jwtIn').addEventListener('input', e => {
      jwtState.token = e.target.value;
      parseAndRender();
    });
    document.getElementById('jwtSecretIn').addEventListener('input', e => {
      jwtState.verifySecret = e.target.value;
      parseAndRender();
    });
    document.getElementById('jwtCopyHeadBtn').addEventListener('click', () => copyText(parsedHeaderJson));
    document.getElementById('jwtCopyPayBtn').addEventListener('click', () => copyText(parsedPayloadJson));

    parseAndRender();
  });

  /* ========================================================================
     Tool 15: Password Generator (Web Crypto CSPRNG — Unbiased Rejection Sampling)
     ======================================================================== */
  function cryptoRandomInt(maxExclusive) {
    if (maxExclusive <= 1) return 0;
    const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
    const buf = new Uint32Array(1);
    let val = 0;
    do {
      crypto.getRandomValues(buf);
      val = buf[0];
    } while (val >= limit);
    return val % maxExclusive;
  }

  function buildSecurePassword(length, pools) {
    const combined = pools.join('');
    const chars = [];
    if (length >= pools.length) {
      pools.forEach(pool => {
        chars.push(pool[cryptoRandomInt(pool.length)]);
      });
    }
    while (chars.length < length) {
      chars.push(combined[cryptoRandomInt(combined.length)]);
    }
    for (let i = chars.length - 1; i > 0; i--) {
      const j = cryptoRandomInt(i + 1);
      const tmp = chars[i];
      chars[i] = chars[j];
      chars[j] = tmp;
    }
    return chars.join('');
  }

  const pwState = {
    length: null,
    count: null,
    uppercase: true,
    lowercase: true,
    numbers: true,
    symbols: true,
    excludeAmbiguous: false,
    output: ''
  };

  ITStudio.registerTool('password-generator', async container => {
    const pOpts = SSKPlatform.requireValue(window.IT_CFG, 'passwordOptions');
    if (pwState.length === null) pwState.length = pOpts.defaultLength;
    if (pwState.count === null) pwState.count = pOpts.defaultCount;

    const quickPills = pOpts.quickLengths.map(n =>
      `<button type="button" class="chip ${pwState.length === n ? 'on' : ''}" data-pw-len="${n}">${n}</button>`
    ).join('');

    container.innerHTML = `
      <section class="ssk-card" style="margin-bottom:16px">
        <div class="it-pw-box">
          <div id="pwSingleOut" class="it-pw-display it-mono" dir="ltr"></div>
          <textarea id="pwMultiOut" class="it-mono hidden" rows="6" readonly></textarea>
          <div class="it-pw-actions">
            <button type="button" id="pwRegenBtn" class="ssk-btn">${svg('refresh')}<span>${tr('refresh')}</span></button>
            <button type="button" id="pwCopyBtn" class="ssk-btn ssk-btn-pri">${svg('copy')}<span>${tr('copy')}</span></button>
          </div>
        </div>

        <div class="it-pw-meter-row">
          <div class="it-pw-meter"><div id="pwBar" class="it-pw-bar"></div></div>
          <div class="it-pw-stats">
            <span id="pwStrengthLbl" class="ssk-code-pill"></span>
            <span id="pwEntropyLbl" class="ssk-code-pill" dir="ltr"></span>
          </div>
        </div>
        <div id="pwErr" class="it-err-box hidden" style="margin-top:10px"></div>
      </section>

      <section class="ssk-card">
        <div class="it-two-col" style="align-items:end;margin-bottom:14px">
          <div class="it-field" style="margin-bottom:0">
            <label for="pwLenRange">
              <span>${L('طول كلمة المرور', 'Password Length')}: <strong id="pwLenVal" dir="ltr">${pwState.length}</strong></span>
            </label>
            <input id="pwLenRange" type="range" min="${pOpts.minLength}" max="${pOpts.maxLength}" value="${pwState.length}" />
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px" id="pwQuickLens">${quickPills}</div>
          </div>

          <div class="it-field" style="margin-bottom:0">
            <label for="pwQtyIn">${L('العدد (1 – 50)', 'Quantity (1 – 50)')}</label>
            <input id="pwQtyIn" type="number" min="1" max="${pOpts.maxCount}" value="${pwState.count}" dir="ltr" class="it-mono" />
          </div>
        </div>

        <div style="display:flex;gap:14px;flex-wrap:wrap;padding-top:12px;border-top:1px solid var(--line)">
          <label class="check"><input type="checkbox" id="pwUpper" ${pwState.uppercase ? 'checked' : ''} /><span>${L('أحرف كبيرة (A-Z)', 'Uppercase (A-Z)')}</span></label>
          <label class="check"><input type="checkbox" id="pwLower" ${pwState.lowercase ? 'checked' : ''} /><span>${L('أحرف صغيرة (a-z)', 'Lowercase (a-z)')}</span></label>
          <label class="check"><input type="checkbox" id="pwNums" ${pwState.numbers ? 'checked' : ''} /><span>${L('أرقام (0-9)', 'Numbers (0-9)')}</span></label>
          <label class="check"><input type="checkbox" id="pwSyms" ${pwState.symbols ? 'checked' : ''} /><span>${L('رموز (!@#$)', 'Symbols (!@#$)')}</span></label>
          <label class="check"><input type="checkbox" id="pwNoAmb" ${pwState.excludeAmbiguous ? 'checked' : ''} /><span>${L('استبعاد الأحرف المتشابهة (0 O 1 l I)', 'Exclude ambiguous (0 O 1 l I)')}</span></label>
        </div>
      </section>
    `;

    const generate = () => {
      const errEl = document.getElementById('pwErr');
      const singleEl = document.getElementById('pwSingleOut');
      const multiEl = document.getElementById('pwMultiOut');
      const barEl = document.getElementById('pwBar');
      const strengthEl = document.getElementById('pwStrengthLbl');
      const entropyEl = document.getElementById('pwEntropyLbl');

      const ambSet = new Set(pOpts.ambiguousChars.split(''));
      const filterAmb = str => pwState.excludeAmbiguous
        ? str.split('').filter(c => !ambSet.has(c)).join('')
        : str;

      const pools = [];
      if (pwState.uppercase) pools.push(filterAmb(pOpts.charsets.uppercase));
      if (pwState.lowercase) pools.push(filterAmb(pOpts.charsets.lowercase));
      if (pwState.numbers) pools.push(filterAmb(pOpts.charsets.numbers));
      if (pwState.symbols) pools.push(filterAmb(pOpts.charsets.symbols));

      const activePools = pools.filter(p => p.length > 0);
      if (!activePools.length) {
        errEl.textContent = L('اختر مجموعة أحرف واحدة على الأقل لتوليد كلمة المرور.', 'Select at least one character set to generate a password.');
        errEl.classList.remove('hidden');
        pwState.output = '';
        singleEl.textContent = '';
        multiEl.value = '';
        barEl.style.width = '0%';
        strengthEl.textContent = '—';
        entropyEl.textContent = '0 bits';
        return;
      }

      errEl.classList.add('hidden');
      const len = Math.max(pOpts.minLength, Math.min(pOpts.maxLength, parseInt(pwState.length, 10) || pOpts.defaultLength));
      const qty = Math.max(1, Math.min(pOpts.maxCount, parseInt(pwState.count, 10) || 1));
      const list = [];
      for (let i = 0; i < qty; i++) {
        list.push(buildSecurePassword(len, activePools));
      }
      pwState.output = list.join('\n');

      if (qty === 1) {
        singleEl.classList.remove('hidden');
        multiEl.classList.add('hidden');
        singleEl.textContent = list[0];
      } else {
        singleEl.classList.add('hidden');
        multiEl.classList.remove('hidden');
        multiEl.value = pwState.output;
      }

      const poolSize = new Set(activePools.join('').split('')).size;
      const entropy = Math.round(len * Math.log2(Math.max(2, poolSize)));
      entropyEl.textContent = `${entropy} bits`;

      let pct = Math.min(100, Math.round((entropy / 128) * 100));
      let color = '#dc2626';
      let label = L('ضعيفة', 'Weak');
      if (entropy >= 96) {
        color = '#16a34a';
        label = L('قوية جداً', 'Very Strong');
      } else if (entropy >= 64) {
        color = '#22c55e';
        label = L('قوية', 'Strong');
      } else if (entropy >= 42) {
        color = '#ea580c';
        label = L('متوسطة', 'Fair');
      }
      barEl.style.width = `${Math.max(12, pct)}%`;
      barEl.style.background = color;
      strengthEl.textContent = label;

      container.querySelectorAll('[data-pw-len]').forEach(btn => {
        btn.classList.toggle('on', parseInt(btn.dataset.pwLen, 10) === len);
      });
    };

    const lenRange = document.getElementById('pwLenRange');
    const lenVal = document.getElementById('pwLenVal');
    lenRange.addEventListener('input', () => {
      pwState.length = parseInt(lenRange.value, 10);
      lenVal.textContent = String(pwState.length);
      generate();
    });

    container.querySelectorAll('[data-pw-len]').forEach(btn => {
      btn.addEventListener('click', () => {
        pwState.length = parseInt(btn.dataset.pwLen, 10);
        lenRange.value = String(pwState.length);
        lenVal.textContent = String(pwState.length);
        generate();
      });
    });

    document.getElementById('pwQtyIn').addEventListener('input', e => {
      pwState.count = parseInt(e.target.value, 10) || 1;
      generate();
    });

    document.getElementById('pwUpper').addEventListener('change', e => { pwState.uppercase = e.target.checked; generate(); });
    document.getElementById('pwLower').addEventListener('change', e => { pwState.lowercase = e.target.checked; generate(); });
    document.getElementById('pwNums').addEventListener('change', e => { pwState.numbers = e.target.checked; generate(); });
    document.getElementById('pwSyms').addEventListener('change', e => { pwState.symbols = e.target.checked; generate(); });
    document.getElementById('pwNoAmb').addEventListener('change', e => { pwState.excludeAmbiguous = e.target.checked; generate(); });

    document.getElementById('pwRegenBtn').addEventListener('click', generate);
    document.getElementById('pwCopyBtn').addEventListener('click', () => copyText(pwState.output));

    generate();
  });
})();
