/* ==========================================================================
   SSK Labs — OIDC Studio: RFC 7636 PKCE Engine & In-Browser RS256 Virtual IdP
   100% Native WebCrypto API · Zero external dependencies · Zero hardcoded config
   ========================================================================== */

(function (global) {
  'use strict';

  const RFC7636_REGEX = /^[A-Za-z0-9\-._~]{43,128}$/;

  function bytesToBase64Url(bytes) {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let binary = '';
    for (let i = 0; i < arr.byteLength; i++) {
      binary += String.fromCharCode(arr[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64UrlToBytes(b64url) {
    let b64 = String(b64url).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) {
      b64 += '=';
    }
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }

  function stringToBase64Url(str) {
    return bytesToBase64Url(new TextEncoder().encode(str));
  }

  function bytesToHex(buffer) {
    const arr = new Uint8Array(buffer);
    let hex = '';
    for (let i = 0; i < arr.length; i++) {
      hex += arr[i].toString(16).padStart(2, '0');
    }
    return hex;
  }

  function randomUrlSafe(byteLength) {
    const bytes = new Uint8Array(byteLength);
    crypto.getRandomValues(bytes);
    return bytesToBase64Url(bytes);
  }

  async function computeS256Details(verifier) {
    const encoded = new TextEncoder().encode(verifier);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return {
      sha256Hex: bytesToHex(digest),
      challenge: bytesToBase64Url(digest)
    };
  }

  function isValidVerifier(verifier) {
    return typeof verifier === 'string' && RFC7636_REGEX.test(verifier);
  }

  function decodeJwt(token) {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    try {
      const decoder = new TextDecoder();
      const header = JSON.parse(decoder.decode(base64UrlToBytes(parts[0])));
      const payload = JSON.parse(decoder.decode(base64UrlToBytes(parts[1])));
      return { header, payload, signature: parts[2] };
    } catch (_) {
      return null;
    }
  }

  async function computeLeftHalfHash(value) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    const full = new Uint8Array(digest);
    return bytesToBase64Url(full.slice(0, full.length / 2));
  }

  class VirtualRS256Provider {
    constructor(options) {
      this.issuerUrl = options.issuerUrl;
      this.keyId = options.keyId;
      this.codeTtlMs = options.codeTtlMs;
      this.tokenExpiresInSec = options.tokenExpiresInSec;
      this.personas = options.personas;

      this.keyPair = null;
      this.publicJwk = null;
      this.ready = false;

      this.authCodes = new Map();
      this.consumedVirtualJtis = new Set();
      this.customUsers = new Map();
      this.deviceCodes = new Map();
      this.refreshTokens = new Map();
    }

    async init() {
      if (this.ready) return;
      this.keyPair = await crypto.subtle.generateKey(
        {
          name: 'RSASSA-PKCS1-v1_5',
          modulusLength: 2048,
          publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
          hash: 'SHA-256'
        },
        true,
        ['sign', 'verify']
      );
      const exported = await crypto.subtle.exportKey('jwk', this.keyPair.publicKey);
      this.publicJwk = {
        kty: exported.kty,
        use: 'sig',
        alg: 'RS256',
        kid: this.keyId,
        n: exported.n,
        e: exported.e
      };
      this.ready = true;
    }

    getDiscovery() {
      return {
        issuer: this.issuerUrl,
        authorization_endpoint: `${this.issuerUrl}/authorize`,
        token_endpoint: `${this.issuerUrl}/token`,
        userinfo_endpoint: `${this.issuerUrl}/userinfo`,
        jwks_uri: `${this.issuerUrl}/.well-known/jwks.json`,
        end_session_endpoint: `${this.issuerUrl}/logout`,
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256'],
        code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none'],
        scopes_supported: ['openid', 'profile', 'email', 'offline_access'],
        claims_supported: ['sub', 'iss', 'aud', 'exp', 'iat', 'nonce', 'at_hash', 'c_hash', 'name', 'given_name', 'family_name', 'email', 'email_verified', 'roles']
      };
    }

    getJwks() {
      return { keys: this.publicJwk ? [this.publicJwk] : [] };
    }

    findPersona(sub) {
      if (this.customUsers.has(sub)) {
        return this.customUsers.get(sub);
      }
      return this.personas.find((p) => p.sub === sub) || this.personas[0];
    }

    resolveLoginUser(username) {
      const clean = String(username || '').trim();
      const lower = clean.toLowerCase();
      const matched = this.personas.find(
        (p) => p.email.toLowerCase() === lower || p.sub.toLowerCase() === lower || p.name.toLowerCase() === lower
      );
      if (matched) return matched;

      const localPart = clean.includes('@') ? clean.split('@')[0] : clean;
      const displayName = localPart
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase()) || 'Demo User';
      const parts = displayName.split(/\s+/);
      const custom = {
        sub: `usr_${localPart.toLowerCase().replace(/[^a-z0-9]/g, '_') || 'demo'}`,
        name: displayName,
        given_name: parts[0] || displayName,
        family_name: parts.slice(1).join(' ') || 'User',
        email: clean.includes('@') ? clean : `${localPart}@ssk-labs.dev`,
        email_verified: true,
        roles: ['user', 'pkce_tester']
      };
      this.customUsers.set(custom.sub, custom);
      return custom;
    }

    _decodeVirtualCode(code) {
      if (typeof code !== 'string' || !code.startsWith('ssk_vcode_')) return null;
      try {
        const jsonStr = new TextDecoder().decode(base64UrlToBytes(code.slice('ssk_vcode_'.length)));
        const data = JSON.parse(jsonStr);
        if (!data || !data.jti || !data.code_challenge) return null;
        return data;
      } catch (_) {
        return null;
      }
    }

    async signJwt(payload) {
      await this.init();
      const header = { alg: 'RS256', typ: 'JWT', kid: this.keyId };
      const signingInput = `${stringToBase64Url(JSON.stringify(header))}.${stringToBase64Url(JSON.stringify(payload))}`;
      const sigBuffer = await crypto.subtle.sign(
        'RSASSA-PKCS1-v1_5',
        this.keyPair.privateKey,
        new TextEncoder().encode(signingInput)
      );
      return `${signingInput}.${bytesToBase64Url(sigBuffer)}`;
    }

    issueAuthorizationCode(params) {
      if (params.codeChallengeMethod !== 'S256' || !params.codeChallenge) {
        throw new Error('invalid_request: OAuth 2.1 requires code_challenge_method=S256 and a non-empty code_challenge.');
      }
      if (!params.clientId || !params.redirectUri) {
        throw new Error('invalid_request: client_id and redirect_uri are required.');
      }
      const code = `ssk_code_${randomUrlSafe(24)}`;
      const persona = this.findPersona(params.personaSub);
      this.authCodes.set(code, {
        clientId: params.clientId,
        redirectUri: params.redirectUri,
        scope: params.scope,
        codeChallenge: params.codeChallenge,
        nonce: params.nonce,
        persona,
        consumed: false,
        expiresAt: Date.now() + this.codeTtlMs
      });
      return code;
    }

    async exchangeAuthorizationCode(params) {
      await this.init();
      let record = this.authCodes.get(params.code);
      let virtualJti = null;

      if (!record) {
        const vData = this._decodeVirtualCode(params.code);
        if (vData) {
          if (this.consumedVirtualJtis.has(vData.jti)) {
            throw new Error('invalid_grant: Authorization code was already used once (single-use enforcement).');
          }
          virtualJti = vData.jti;
          record = {
            clientId: vData.client_id,
            redirectUri: vData.redirect_uri,
            scope: vData.scope,
            codeChallenge: vData.code_challenge,
            nonce: vData.nonce,
            persona: this.resolveLoginUser(vData.username),
            consumed: false,
            expiresAt: vData.exp
          };
        }
      }

      if (!record) {
        throw new Error('invalid_grant: Unknown or invalid authorization code.');
      }
      if (record.consumed) {
        throw new Error('invalid_grant: Authorization code was already used once (single-use enforcement).');
      }
      if (Date.now() > record.expiresAt) {
        this.authCodes.delete(params.code);
        throw new Error('invalid_grant: Authorization code has expired.');
      }
      if (record.clientId !== params.clientId) {
        throw new Error('invalid_grant: client_id does not match the authorization request.');
      }
      if (record.redirectUri !== params.redirectUri) {
        throw new Error('invalid_grant: redirect_uri mismatch.');
      }
      if (!params.codeVerifier) {
        throw new Error('invalid_request: Missing PKCE code_verifier parameter.');
      }

      const { challenge } = await computeS256Details(params.codeVerifier);
      if (challenge !== record.codeChallenge) {
        throw new Error(
          `invalid_grant: PKCE S256 verification failed! Computed "${challenge.slice(0, 18)}..." !== expected "${record.codeChallenge.slice(0, 18)}...".`
        );
      }

      record.consumed = true;
      if (virtualJti) {
        this.consumedVirtualJtis.add(virtualJti);
      }
      return this._mintTokenBundle({
        clientId: record.clientId,
        scope: record.scope,
        nonce: record.nonce,
        persona: record.persona,
        codeForHash: params.code
      });
    }

    async rotateRefreshToken(params) {
      await this.init();
      const rtRecord = this.refreshTokens.get(params.refreshToken);
      if (!rtRecord) {
        throw new Error('invalid_grant: Unknown refresh_token.');
      }
      if (rtRecord.rotated) {
        throw new Error('invalid_grant: Refresh Token Replay Detected! This token was already rotated and invalidated.');
      }
      if (rtRecord.clientId !== params.clientId) {
        throw new Error('invalid_grant: client_id mismatch for refresh_token.');
      }

      rtRecord.rotated = true;
      return this._mintTokenBundle({
        clientId: rtRecord.clientId,
        scope: rtRecord.scope,
        nonce: rtRecord.nonce,
        persona: rtRecord.persona,
        codeForHash: null
      });
    }

    async _mintTokenBundle({ clientId, scope, nonce, persona, codeForHash }) {
      const now = Math.floor(Date.now() / 1000);
      const exp = now + this.tokenExpiresInSec;

      const accessToken = await this.signJwt({
        iss: this.issuerUrl,
        sub: persona.sub,
        aud: `${this.issuerUrl}/userinfo`,
        client_id: clientId,
        iat: now,
        exp,
        jti: `at_${randomUrlSafe(12)}`,
        scope,
        roles: persona.roles
      });

      const atHash = await computeLeftHalfHash(accessToken);
      const idPayload = {
        iss: this.issuerUrl,
        sub: persona.sub,
        aud: clientId,
        iat: now,
        exp,
        auth_time: now,
        at_hash: atHash,
        name: persona.name,
        given_name: persona.given_name,
        family_name: persona.family_name,
        email: persona.email,
        email_verified: persona.email_verified,
        roles: persona.roles
      };

      if (nonce) {
        idPayload.nonce = nonce;
      }
      if (codeForHash) {
        idPayload.c_hash = await computeLeftHalfHash(codeForHash);
      }

      const idToken = await this.signJwt(idPayload);
      const refreshToken = `ssk_rt_${randomUrlSafe(30)}`;

      this.refreshTokens.set(refreshToken, {
        clientId,
        scope,
        nonce,
        persona,
        rotated: false,
        issuedAt: now
      });

      return {
        token_type: 'Bearer',
        expires_in: this.tokenExpiresInSec,
        scope,
        access_token: accessToken,
        id_token: idToken,
        refresh_token: refreshToken
      };
    }

    getUserInfo(accessToken) {
      const decoded = decodeJwt(accessToken);
      if (!decoded || !decoded.payload || !decoded.payload.sub) {
        throw new Error('invalid_token: Malformed Bearer access_token.');
      }
      const persona = this.findPersona(decoded.payload.sub);
      return {
        sub: persona.sub,
        name: persona.name,
        given_name: persona.given_name,
        family_name: persona.family_name,
        email: persona.email,
        email_verified: persona.email_verified,
        roles: persona.roles
      };
    }

    /* ----- Confidential Authorization Code Flow (with client_secret) ----- */
    issueConfidentialCode({ clientId, redirectUri, scope, nonce, expectedSecret }) {
      const code = `ssk_conf_${randomUrlSafe(24)}`;
      this.authCodes.set(code, {
        clientId,
        redirectUri,
        scope,
        nonce,
        expectedSecret,
        persona: this.personas[0],
        consumed: false,
        expiresAt: Date.now() + this.codeTtlMs
      });
      return code;
    }

    async exchangeConfidentialCode({ code, clientId, clientSecret, redirectUri }) {
      await this.init();
      const record = this.authCodes.get(code);
      if (!record) throw new Error('invalid_grant: Unknown or invalid authorization code.');
      if (record.consumed) throw new Error('invalid_grant: Authorization code was already used once.');
      if (Date.now() > record.expiresAt) throw new Error('invalid_grant: Authorization code expired.');
      if (record.clientId !== clientId) throw new Error('invalid_grant: client_id mismatch.');
      if (record.redirectUri !== redirectUri) throw new Error('invalid_grant: redirect_uri mismatch.');
      if (!clientSecret || clientSecret !== record.expectedSecret) {
        throw new Error('invalid_client: Client authentication failed (wrong client_secret).');
      }
      record.consumed = true;
      return this._mintTokenBundle({
        clientId: record.clientId,
        scope: record.scope,
        nonce: record.nonce,
        persona: record.persona,
        codeForHash: code
      });
    }

    /* ----- Client Credentials Flow (M2M — No User, No ID Token) ----- */
    async issueClientCredentialsToken({ clientId, clientSecret, expectedSecret, scope }) {
      await this.init();
      if (!clientId || !clientSecret || clientSecret !== expectedSecret) {
        throw new Error('invalid_client: Invalid client_id or client_secret.');
      }
      const now = Math.floor(Date.now() / 1000);
      const exp = now + this.tokenExpiresInSec;
      const accessToken = await this.signJwt({
        iss: this.issuerUrl,
        sub: clientId,
        aud: `${this.issuerUrl}/api`,
        azp: clientId,
        gty: 'client-credentials',
        iat: now,
        exp,
        jti: `m2m_${randomUrlSafe(12)}`,
        scope
      });
      return {
        token_type: 'Bearer',
        expires_in: this.tokenExpiresInSec,
        scope,
        access_token: accessToken
      };
    }

    /* ----- Device Authorization Flow (RFC 8628) ----- */
    startDeviceAuthorization({ clientId, scope }) {
      const deviceCode = `ssk_dev_${randomUrlSafe(24)}`;
      const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
      const digits = '23456789';
      const bytes = new Uint8Array(8);
      crypto.getRandomValues(bytes);
      let userCode = '';
      for (let i = 0; i < 4; i++) userCode += letters[bytes[i] % letters.length];
      userCode += '-';
      for (let i = 4; i < 8; i++) userCode += digits[bytes[i] % digits.length];

      this.deviceCodes.set(deviceCode, {
        clientId,
        scope,
        userCode,
        status: 'pending', // 'pending' | 'approved' | 'denied' | 'consumed'
        persona: this.personas[0],
        expiresAt: Date.now() + this.codeTtlMs
      });

      return {
        device_code: deviceCode,
        user_code: userCode,
        verification_uri: `${this.issuerUrl}/device`,
        verification_uri_complete: `${this.issuerUrl}/device?user_code=${userCode}`,
        expires_in: Math.floor(this.codeTtlMs / 1000),
        interval: 5
      };
    }

    setDeviceDecision(deviceCode, decision) {
      const rec = this.deviceCodes.get(deviceCode);
      if (!rec) throw new Error('invalid_grant: Unknown device_code.');
      rec.status = decision === 'approve' ? 'approved' : 'denied';
    }

    async pollDeviceToken({ deviceCode, clientId }) {
      await this.init();
      const rec = this.deviceCodes.get(deviceCode);
      if (!rec) throw new Error('invalid_grant: Unknown device_code.');
      if (rec.clientId !== clientId) throw new Error('invalid_grant: client_id mismatch.');
      if (Date.now() > rec.expiresAt) throw new Error('expired_token: Device code expired.');
      if (rec.status === 'pending') {
        throw new Error('authorization_pending: User has not approved the device yet (complete Step 02 first).');
      }
      if (rec.status === 'denied') {
        throw new Error('access_denied: User denied the device authorization request.');
      }
      if (rec.status === 'consumed') {
        throw new Error('invalid_grant: Device code was already exchanged.');
      }
      rec.status = 'consumed';
      return this._mintTokenBundle({
        clientId: rec.clientId,
        scope: rec.scope,
        nonce: null,
        persona: rec.persona,
        codeForHash: null
      });
    }

    /* ----- Implicit Flow (Legacy: response_type=id_token token) ----- */
    async issueImplicitTokens({ clientId, scope, nonce }) {
      await this.init();
      const bundle = await this._mintTokenBundle({
        clientId,
        scope,
        nonce,
        persona: this.personas[0],
        codeForHash: null
      });
      return {
        token_type: 'Bearer',
        expires_in: bundle.expires_in,
        scope: bundle.scope,
        access_token: bundle.access_token,
        id_token: bundle.id_token
      };
    }

    /* ----- Hybrid Flow (OIDC: response_type=code id_token) ----- */
    async issueHybridFrontChannel({ clientId, redirectUri, scope, nonce, expectedSecret }) {
      await this.init();
      const code = this.issueConfidentialCode({ clientId, redirectUri, scope, nonce, expectedSecret });
      const persona = this.personas[0];
      const now = Math.floor(Date.now() / 1000);
      const cHash = await computeLeftHalfHash(code);
      const idToken = await this.signJwt({
        iss: this.issuerUrl,
        sub: persona.sub,
        aud: clientId,
        iat: now,
        exp: now + this.tokenExpiresInSec,
        nonce,
        c_hash: cHash,
        name: persona.name,
        email: persona.email
      });
      return { code, id_token: idToken };
    }
  }

  global.OIDCCrypto = {
    randomUrlSafe,
    computeS256Details,
    isValidVerifier,
    decodeJwt,
    VirtualRS256Provider
  };
})(window);
