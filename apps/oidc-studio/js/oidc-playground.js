/* ==========================================================================
   SSK Labs — IAM Studio: OAuth 2.0 & OIDC Flows Playground
   Works out of the box with SSK Playground Well-Known IdP (/virtual-idp)
   AND any external OIDC Well-Known provider (Auth0, Keycloak, Okta, Entra ID).
   ========================================================================== */

(function (global) {
  'use strict';

  const PG_SESSION_KEY = 'ssk_oidc_pg_session';
  const RETURN_TARGET_KEY = 'ssk_oidc_return_target';
  const L = (ar, en) => (window.SSKPlatform.getLang() === 'ar' ? ar : en);

  function esc(val) {
    return String(val === null || val === undefined ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const pg = {
    cfg: null,
    host: null,
    mode: 'builtin', // 'builtin' | 'external'
    wellKnownUrl: '',
    issuer: '',
    discovery: null,
    loadingDiscovery: false,
    endpoints: {
      authorization_endpoint: '',
      token_endpoint: '',
      userinfo_endpoint: '',
      jwks_uri: '',
      device_authorization_endpoint: '',
      revocation_endpoint: '',
      end_session_endpoint: ''
    },
    configured: false,
    editing: false,
    clientId: '',
    clientSecret: '',
    redirectUri: '',
    scope: '',
    m2mScope: '',

    selectedFlow: null,
    step: 1,
    tokenTab: 'id', // 'id' | 'access' | 'raw'
    verifier: '',
    challenge: '',
    oauthState: '',
    nonce: '',
    authCode: '',
    deviceResp: null,
    deviceApprovalToken: '',
    tokens: null,
    manualAccessToken: '',
    manualRefreshToken: '',
    refreshCount: 0,
    userInfo: null,
    pendingCallback: null,
    error: ''
  };

  function getBuiltinWellKnownUrl() {
    const issuerPath = window.SSKPlatform.requireValue(pg.cfg, 'defaults.virtualIssuerPath');
    return `${window.location.origin}${issuerPath}/.well-known/openid-configuration`;
  }

  function isSameOriginUrl(url) {
    try {
      return new URL(url, window.location.origin).origin === window.location.origin;
    } catch (_) {
      return false;
    }
  }

  async function initPkce() {
    pg.verifier = window.OIDCCrypto.randomUrlSafe(48);
    const det = await window.OIDCCrypto.computeS256Details(pg.verifier);
    pg.challenge = det.challenge;
    pg.oauthState = window.OIDCCrypto.randomUrlSafe(18);
    pg.nonce = window.OIDCCrypto.randomUrlSafe(18);
    pg.authCode = '';
    pg.deviceResp = null;
    pg.deviceApprovalToken = '';
    pg.tokens = null;
    pg.manualAccessToken = '';
    pg.manualRefreshToken = '';
    pg.refreshCount = 0;
    pg.userInfo = null;
    pg.error = '';
    pg.step = 1;
    pg.tokenTab = 'id';
  }

  function saveSessionState() {
    try {
      sessionStorage.setItem(RETURN_TARGET_KEY, 'playground');
      sessionStorage.setItem(PG_SESSION_KEY, JSON.stringify({
        mode: pg.mode,
        wellKnownUrl: pg.wellKnownUrl,
        issuer: pg.issuer,
        endpoints: pg.endpoints,
        configured: pg.configured,
        clientId: pg.clientId,
        clientSecret: pg.clientSecret,
        redirectUri: pg.redirectUri,
        scope: pg.scope,
        m2mScope: pg.m2mScope,
        selectedFlow: pg.selectedFlow,
        verifier: pg.verifier,
        challenge: pg.challenge,
        oauthState: pg.oauthState,
        nonce: pg.nonce
      }));
    } catch (_) {}
  }

  function restoreSessionState() {
    try {
      const raw = sessionStorage.getItem(PG_SESSION_KEY);
      if (!raw) return false;
      const s = JSON.parse(raw);
      if (!s || !s.selectedFlow) return false;
      pg.mode = s.mode || 'builtin';
      pg.wellKnownUrl = s.wellKnownUrl || '';
      pg.issuer = s.issuer || '';
      if (s.endpoints) pg.endpoints = { ...pg.endpoints, ...s.endpoints };
      pg.configured = Boolean(s.configured);
      pg.editing = false;
      if (s.clientId) pg.clientId = s.clientId;
      if (s.clientSecret !== undefined) pg.clientSecret = s.clientSecret;
      if (s.redirectUri) pg.redirectUri = s.redirectUri;
      if (s.scope) pg.scope = s.scope;
      if (s.m2mScope) pg.m2mScope = s.m2mScope;
      pg.selectedFlow = s.selectedFlow;
      if (s.verifier) pg.verifier = s.verifier;
      if (s.challenge) pg.challenge = s.challenge;
      if (s.oauthState) pg.oauthState = s.oauthState;
      if (s.nonce) pg.nonce = s.nonce;
      sessionStorage.removeItem(PG_SESSION_KEY);
      return true;
    } catch (_) {
      return false;
    }
  }

  function ep(name, fallbackSuffix) {
    if (pg.endpoints[name] && pg.endpoints[name].trim()) return pg.endpoints[name].trim();
    if (pg.discovery && pg.discovery[name]) return pg.discovery[name];
    const base = (pg.issuer || '').trim().replace(/\/+$/, '');
    return base ? `${base}${fallbackSuffix}` : '';
  }

  function applyDiscoveryToEndpoints(doc) {
    if (!doc) return;
    pg.discovery = doc;
    if (doc.issuer) pg.issuer = doc.issuer;
    Object.keys(pg.endpoints).forEach(k => {
      if (doc[k]) pg.endpoints[k] = doc[k];
    });
  }

  async function apiPost(pathKey, bodyObj) {
    const url = window.SSKPlatform.resolveApiUrl(window.SSKPlatform.requireValue(pg.cfg, `api.${pathKey}`));
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyObj)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || data.error_description || data.error || `HTTP ${res.status}`);
    return data;
  }

  async function fetchWellKnown(targetUrl) {
    const clean = targetUrl.trim();
    const wkUrl = clean.endsWith('/.well-known/openid-configuration')
      ? clean
      : `${clean.replace(/\/+$/, '')}/.well-known/openid-configuration`;

    if (isSameOriginUrl(wkUrl)) {
      const res = await fetch(wkUrl, { headers: { Accept: 'application/json' }, cache: 'no-store' });
      const doc = await res.json();
      if (!res.ok) throw new Error(doc.detail || doc.error_description || `HTTP ${res.status}`);
      return { discovery_url: wkUrl, configuration: doc };
    }
    return apiPost('discover', { issuer: clean });
  }

  async function postFormEndpoint(endpointUrl, params) {
    if (isSameOriginUrl(endpointUrl)) {
      const res = await fetch(endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams(params).toString(),
        cache: 'no-store'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error_description || data.error || data.detail || `HTTP ${res.status}`);
      return data;
    }
    return apiPost('token', { token_endpoint: endpointUrl, params });
  }

  async function fetchUserInfoEndpoint(endpointUrl, accessToken) {
    if (isSameOriginUrl(endpointUrl)) {
      const res = await fetch(endpointUrl, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken.trim()}`, Accept: 'application/json' },
        cache: 'no-store'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error_description || data.error || data.detail || `HTTP ${res.status}`);
      return data;
    }
    return apiPost('userinfo', { userinfo_endpoint: endpointUrl, access_token: accessToken.trim() });
  }

  async function loadBuiltinProvider(silent) {
    pg.mode = 'builtin';
    pg.error = '';
    pg.loadingDiscovery = true;
    const wk = getBuiltinWellKnownUrl();
    pg.wellKnownUrl = wk;
    pg.clientId = window.SSKPlatform.requireValue(pg.cfg, 'defaults.defaultPlaygroundClientId');
    pg.clientSecret = window.SSKPlatform.requireValue(pg.cfg, 'defaults.defaultPlaygroundClientSecret');
    pg.scope = window.SSKPlatform.requireValue(pg.cfg, 'defaults.defaultScope');
    pg.m2mScope = window.SSKPlatform.requireValue(pg.cfg, 'defaults.defaultPlaygroundM2mScope');
    try {
      const d = await fetchWellKnown(wk);
      applyDiscoveryToEndpoints(d.configuration);
      pg.configured = true;
      pg.editing = false;
      if (!silent) {
        window.SSKPlatform.toast(L('تم تحميل Playground Well-Known بنجاح', 'Playground Well-Known loaded'), 'success');
      }
    } catch (err) {
      pg.error = err.message;
    } finally {
      pg.loadingDiscovery = false;
    }
  }

  async function copyVal(text) {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    window.SSKPlatform.toast(L('تم النسخ', 'Copied!'), 'success');
  }

  function applyTokens(bundle) {
    pg.tokens = bundle;
    if (bundle && bundle.access_token) pg.manualAccessToken = bundle.access_token;
    if (bundle && bundle.refresh_token) pg.manualRefreshToken = bundle.refresh_token;
    pg.tokenTab = bundle && bundle.id_token ? 'id' : 'access';
  }

  function renderTokenInspector(bundle) {
    if (!bundle) return '';
    const activeTab = pg.tokenTab === 'id' && !bundle.id_token ? 'access' : pg.tokenTab;
    const jwtToDecode = activeTab === 'id' ? bundle.id_token : (activeTab === 'access' ? bundle.access_token : null);
    const dec = jwtToDecode ? window.OIDCCrypto.decodeJwt(jwtToDecode) : null;

    let body = '';
    if (activeTab === 'raw' || !dec) {
      body = `<pre class="oidc-pre" style="max-height:260px;" dir="ltr"><code>${esc(JSON.stringify(bundle, null, 2))}</code></pre>`;
    } else {
      body = `
        <div class="oidc-grid-2">
          <div>
            <div class="oidc-code-bar"><span class="oidc-label">JWT Header</span></div>
            <pre class="oidc-pre" style="max-height:210px;" dir="ltr"><code>${esc(JSON.stringify(dec.header, null, 2))}</code></pre>
          </div>
          <div>
            <div class="oidc-code-bar"><span class="oidc-label">Decoded Claims</span></div>
            <pre class="oidc-pre" style="max-height:210px;" dir="ltr"><code>${esc(JSON.stringify(dec.payload, null, 2))}</code></pre>
          </div>
        </div>
      `;
    }

    return `
      <div class="oidc-row-actions" style="margin:12px 0 8px;">
        ${bundle.id_token ? `<button type="button" class="chip ${activeTab === 'id' ? 'on' : ''}" data-pg-act="tok-tab" data-tab="id">ID Token</button>` : ''}
        ${bundle.access_token ? `<button type="button" class="chip ${activeTab === 'access' ? 'on' : ''}" data-pg-act="tok-tab" data-tab="access">Access Token</button>` : ''}
        <button type="button" class="chip ${activeTab === 'raw' ? 'on' : ''}" data-pg-act="tok-tab" data-tab="raw">Raw JSON</button>
        ${bundle.access_token ? `<button type="button" class="ssk-btn ssk-btn-sm" data-pg-act="copy-at">${L('نسخ Access Token', 'Copy Access Token')}</button>` : ''}
        ${bundle.refresh_token ? `<button type="button" class="ssk-btn ssk-btn-sm" data-pg-act="copy-rt">${L('نسخ Refresh Token', 'Copy Refresh Token')}</button>` : ''}
      </div>
      ${body}
    `;
  }

  function renderMinStep(num, badge, title, statusText, statusOk) {
    return `
      <button type="button" class="oidc-step-min" data-pg-act="step" data-step="${num}">
        <span class="oidc-step-min-left">
          <span class="ssk-tag">${esc(badge)}</span>
          <strong>${esc(title)}</strong>
        </span>
        <span class="oidc-step-min-right">
          ${statusText ? `<span class="oidc-status-pill ${statusOk ? 'ok' : ''}">${esc(statusText)}</span>` : ''}
          <span class="oidc-step-plus">+</span>
        </span>
      </button>
    `;
  }

  function buildAuthUrl(flowId) {
    const authEp = ep('authorization_endpoint', '/authorize');
    if (!authEp) return '';
    const p = {
      client_id: pg.clientId.trim(),
      redirect_uri: pg.redirectUri.trim(),
      scope: pg.scope.trim(),
      state: pg.oauthState,
      nonce: pg.nonce
    };
    if (flowId === 'pkce-public') {
      p.response_type = 'code';
      p.code_challenge = pg.challenge;
      p.code_challenge_method = 'S256';
    } else if (flowId === 'code-confidential') {
      p.response_type = 'code';
    } else if (flowId === 'implicit') {
      p.response_type = 'id_token token';
    } else if (flowId === 'hybrid') {
      p.response_type = 'code id_token';
    }
    return `${authEp}?${new URLSearchParams(p).toString()}`;
  }

  function renderProviderHeader() {
    const isBuiltin = pg.mode === 'builtin';
    const showEditor = !pg.configured || pg.editing;
    const hasDiscovery = Boolean(pg.discovery || pg.endpoints.authorization_endpoint || pg.endpoints.token_endpoint);

    const modeTabs = `
      <div class="oidc-seg" role="tablist">
        <button type="button" class="oidc-seg-btn ${isBuiltin ? 'active' : ''}" data-pg-act="mode-builtin">
          ${L('مزود Playground المدمج', 'SSK Playground Well-Known')}
        </button>
        <button type="button" class="oidc-seg-btn ${!isBuiltin ? 'active' : ''}" data-pg-act="mode-external">
          ${L('مزود خارجي (External Well-Known)', 'External Well-Known')}
        </button>
      </div>
    `;

    if (!showEditor) {
      return `
        <section class="oidc-card">
          <div class="oidc-card-head" style="margin-bottom:10px;padding-bottom:10px;">
            ${modeTabs}
            <div class="oidc-row-actions">
              <button type="button" class="ssk-btn ssk-btn-sm" data-pg-act="copy-wk">${L('نسخ Well-Known', 'Copy Well-Known')}</button>
              <button type="button" class="ssk-btn ssk-btn-sm" data-pg-act="edit-setup">${L('نقاط النهاية والإعدادات', 'Endpoints & Settings')}</button>
            </div>
          </div>
          <div class="oidc-row-actions" style="gap:6px;">
            <span class="ssk-tag">${isBuiltin ? 'SSK PLAYGROUND IDP' : 'EXTERNAL IDP'}</span>
            <span class="ssk-code-pill" dir="ltr" style="max-width:100%;overflow:hidden;text-overflow:ellipsis;">${esc(pg.wellKnownUrl || pg.issuer)}</span>
            <span class="ssk-code-pill" dir="ltr">client_id: ${esc(pg.clientId)}</span>
          </div>
        </section>
      `;
    }

    return `
      <section class="oidc-card">
        <div class="oidc-card-head">
          ${modeTabs}
          ${hasDiscovery ? `<span class="oidc-status-pill ok">${L('نقاط النهاية جاهزة', 'Endpoints Ready')}</span>` : ''}
        </div>

        <div class="oidc-field" style="margin-bottom:${hasDiscovery ? '14px' : '0'};">
          <label class="oidc-label">01. Well-Known Discovery URL (/.well-known/openid-configuration)</label>
          <div class="oidc-input-action-row">
            <input type="url" class="oidc-mono-input" dir="ltr" data-pg-bind="wellKnownUrl" placeholder="https://your-idp.com/.well-known/openid-configuration" value="${esc(pg.wellKnownUrl)}" />
            <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="discover" style="white-space:nowrap;">${L('جلب نقاط النهاية', 'Fetch Endpoints')}</button>
          </div>
        </div>

        ${pg.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(pg.error)}</code></div>` : ''}

        ${hasDiscovery ? `
          <div class="oidc-endpoints-strip">
            <div class="oidc-label" style="margin-bottom:10px;">02. ${L('بيانات العميل ونقاط النهاية (قابلة للتعديل)', 'Client Credentials & Discovered Endpoints (All Editable)')}</div>
            <div class="oidc-grid-2" style="margin-bottom:12px;">
              <div class="oidc-field">
                <label class="oidc-label">Client ID</label>
                <input type="text" class="oidc-mono-input" dir="ltr" data-pg-bind="clientId" value="${esc(pg.clientId)}" />
              </div>
              <div class="oidc-field">
                <label class="oidc-label">Client Secret (${L('للعميل السري / M2M', 'Confidential / M2M')})</label>
                <input type="text" class="oidc-mono-input" dir="ltr" data-pg-bind="clientSecret" value="${esc(pg.clientSecret)}" />
              </div>
              <div class="oidc-field">
                <label class="oidc-label">Redirect URI</label>
                <input type="text" class="oidc-mono-input" dir="ltr" data-pg-bind="redirectUri" value="${esc(pg.redirectUri)}" />
              </div>
              <div class="oidc-field">
                <label class="oidc-label">Scopes</label>
                <input type="text" class="oidc-mono-input" dir="ltr" data-pg-bind="scope" value="${esc(pg.scope)}" />
              </div>
            </div>

            <div class="oidc-grid-2" style="gap:10px;">
              <div class="oidc-field">
                <label class="oidc-label">Authorization Endpoint (GET /authorize)</label>
                <input type="url" class="oidc-mono-input" dir="ltr" data-pg-ep="authorization_endpoint" value="${esc(pg.endpoints.authorization_endpoint)}" />
              </div>
              <div class="oidc-field">
                <label class="oidc-label">Token Endpoint (POST /token)</label>
                <input type="url" class="oidc-mono-input" dir="ltr" data-pg-ep="token_endpoint" value="${esc(pg.endpoints.token_endpoint)}" />
              </div>
              <div class="oidc-field">
                <label class="oidc-label">UserInfo Endpoint (GET /userinfo)</label>
                <input type="url" class="oidc-mono-input" dir="ltr" data-pg-ep="userinfo_endpoint" value="${esc(pg.endpoints.userinfo_endpoint)}" />
              </div>
              <div class="oidc-field">
                <label class="oidc-label">JWKS URI (GET JWKS)</label>
                <input type="url" class="oidc-mono-input" dir="ltr" data-pg-ep="jwks_uri" value="${esc(pg.endpoints.jwks_uri)}" />
              </div>
              <div class="oidc-field">
                <label class="oidc-label">Device Authorization Endpoint</label>
                <input type="url" class="oidc-mono-input" dir="ltr" data-pg-ep="device_authorization_endpoint" value="${esc(pg.endpoints.device_authorization_endpoint)}" />
              </div>
              <div class="oidc-field">
                <label class="oidc-label">Revocation Endpoint</label>
                <input type="url" class="oidc-mono-input" dir="ltr" data-pg-ep="revocation_endpoint" value="${esc(pg.endpoints.revocation_endpoint)}" />
              </div>
            </div>
          </div>

          <div class="oidc-row-actions" style="margin-top:14px;justify-content:flex-end;">
            ${pg.configured ? `<button type="button" class="ssk-btn" data-pg-act="cancel-setup">${L('إلغاء', 'Cancel')}</button>` : ''}
            <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="save-setup">${L('حفظ ومتابعة', 'Save & Continue')}</button>
          </div>
        ` : ''}
      </section>
    `;
  }

  function renderSelectedFlow(flowCard) {
    const fid = flowCard.id;
    const s = pg.step;
    const done = L('مكتمل', 'Done');
    const authUrl = buildAuthUrl(fid);
    const hasAt = Boolean(pg.manualAccessToken || (pg.tokens && pg.tokens.access_token));
    const hasRt = Boolean(pg.manualRefreshToken || (pg.tokens && pg.tokens.refresh_token));

    const backBar = `
      <div class="oidc-sub-backbar">
        <button type="button" class="ssk-btn ssk-btn-sm oidc-back-inline" data-pg-act="back-flows">
          <svg class="dir-flip" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
          <span>${L('كل التدفقات', 'All Flows')}</span>
        </button>
        <div class="oidc-row-actions">
          <strong style="font-size:14px;">${esc(window.SSKPlatform.localize(flowCard.title))}</strong>
          <button type="button" class="ssk-btn ssk-btn-sm" data-pg-act="reset-flow">${L('إعادة ضبط', 'Reset')}</button>
          <button type="button" class="ssk-btn ssk-btn-sm" data-pg-act="download-postman">↓ Postman (.json)</button>
        </div>
      </div>
    `;

    if (fid === 'client-credentials') {
      const step1 = s === 1 ? `
        <section class="oidc-card">
          <div class="oidc-card-head">
            <div class="oidc-card-title"><span class="ssk-tag">01</span><h3>POST /token (client_credentials)</h3></div>
            <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="run-m2m">${L('طلب Access Token', 'Request Access Token')}</button>
          </div>
          <div class="oidc-field" style="margin-bottom:10px;">
            <label class="oidc-label">M2M Scope</label>
            <input type="text" class="oidc-mono-input" dir="ltr" data-pg-bind="m2mScope" value="${esc(pg.m2mScope)}" />
          </div>
          ${pg.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(pg.error)}</code></div>` : ''}
        </section>
      ` : renderMinStep(1, '01', 'POST /token (client_credentials)', hasAt ? done : '', hasAt);

      const step2 = s === 2 ? `
        <section class="oidc-card">
          <div class="oidc-card-head">
            <div class="oidc-card-title"><span class="ssk-tag">02</span><h3>${L('فحص Access Token', 'Inspect Access Token')}</h3></div>
            <button type="button" class="ssk-btn ssk-btn-pri ssk-btn-sm" data-pg-act="run-userinfo" ${!hasAt ? 'disabled' : ''}>${L('اختبار على /userinfo', 'Test on /userinfo')}</button>
          </div>
          ${pg.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(pg.error)}</code></div>` : ''}
          ${pg.tokens ? renderTokenInspector(pg.tokens) : `<div class="oidc-empty-box">—</div>`}
          ${pg.userInfo ? `<div style="margin-top:12px;"><div class="oidc-label" style="margin-bottom:6px;">/userinfo Response</div><pre class="oidc-pre" dir="ltr"><code>${esc(JSON.stringify(pg.userInfo, null, 2))}</code></pre></div>` : ''}
        </section>
      ` : renderMinStep(2, '02', L('فحص Access Token', 'Inspect Access Token'), hasAt ? done : '', hasAt);

      return `${backBar}${step1}${step2}`;
    }

    if (fid === 'device-code') {
      const devEp = ep('device_authorization_endpoint', '/device_authorization');
      const step1 = s === 1 ? `
        <section class="oidc-card">
          <div class="oidc-card-head">
            <div class="oidc-card-title"><span class="ssk-tag">01</span><h3>POST /device_authorization</h3></div>
            <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="run-device-start">${L('طلب رمز الجهاز', 'Request Device Code')}</button>
          </div>
          <div class="oidc-kv-box"><div class="oidc-kv-head"><span>Endpoint</span></div><div class="oidc-mono-val" dir="ltr">${esc(devEp || '—')}</div></div>
          ${pg.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(pg.error)}</code></div>` : ''}
        </section>
      ` : renderMinStep(1, '01', 'POST /device_authorization', pg.deviceResp ? pg.deviceResp.user_code : '', Boolean(pg.deviceResp));

      const step2 = s === 2 ? `
        <section class="oidc-card">
          <div class="oidc-card-head">
            <div class="oidc-card-title"><span class="ssk-tag">02</span><h3>${L('تفعيل الجهاز واستلام التوكنات', 'Approve Device & Poll /token')}</h3></div>
            <div class="oidc-row-actions">
              ${pg.deviceResp && pg.deviceResp.verification_uri ? `<button type="button" class="ssk-btn" data-pg-act="open-device-popup">${L('فتح صفحة التفعيل', 'Open Approve Page')} ↗</button>` : ''}
              <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="run-device-poll" ${!pg.deviceResp ? 'disabled' : ''}>${L('استعلام /token', 'Poll /token')}</button>
            </div>
          </div>
          ${pg.deviceResp ? `<div class="oidc-kv-box" style="margin-bottom:10px;"><div class="oidc-kv-head"><span>user_code</span></div><div class="oidc-mono-val" dir="ltr" style="font-size:18px;font-weight:800;text-align:center;">${esc(pg.deviceResp.user_code)}</div></div>` : ''}
          ${pg.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(pg.error)}</code></div>` : ''}
          ${pg.tokens ? `
            ${renderTokenInspector(pg.tokens)}
            <div class="oidc-row-actions" style="margin-top:12px;">
              <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="goto-userinfo">${L('استخدام Access Token على /userinfo ←', 'Use Access Token → /userinfo')}</button>
              ${hasRt ? `<button type="button" class="ssk-btn" data-pg-act="step" data-step="4">${L('تجديد عبر Refresh Token ←', 'Rotate with Refresh Token →')}</button>` : ''}
            </div>
          ` : ''}
        </section>
      ` : renderMinStep(2, '02', L('تفعيل الجهاز واستلام التوكنات', 'Approve & Poll /token'), hasAt ? done : '', hasAt);

      const step3 = s === 3 ? `
        <section class="oidc-card">
          <div class="oidc-card-head">
            <div class="oidc-card-title"><span class="ssk-tag">03</span><h3>GET /userinfo</h3></div>
            <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="run-userinfo" ${!hasAt ? 'disabled' : ''}>${L('استدعاء /userinfo', 'Call /userinfo')}</button>
          </div>
          <div class="oidc-field" style="margin-bottom:10px;">
            <label class="oidc-label">Bearer Access Token</label>
            <input type="text" class="oidc-mono-input" dir="ltr" data-pg-bind="manualAccessToken" value="${esc(pg.manualAccessToken)}" />
          </div>
          ${pg.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(pg.error)}</code></div>` : ''}
          ${pg.userInfo ? `<pre class="oidc-pre" dir="ltr"><code>${esc(JSON.stringify(pg.userInfo, null, 2))}</code></pre>` : `<div class="oidc-empty-box">${L('اضغط استدعاء /userinfo لعرض بيانات المستخدم.', 'Click Call /userinfo to inspect user claims.')}</div>`}
        </section>
      ` : renderMinStep(3, '03', 'GET /userinfo', pg.userInfo ? done : '', Boolean(pg.userInfo));

      const step4 = s === 4 ? `
        <section class="oidc-card">
          <div class="oidc-card-head">
            <div class="oidc-card-title"><span class="ssk-tag">04</span><h3>Refresh Token (POST /token)</h3></div>
            <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="run-refresh" ${!hasRt ? 'disabled' : ''}>${L('تجديد التوكنات', 'Refresh Tokens')}</button>
          </div>
          <div class="oidc-field" style="margin-bottom:10px;">
            <label class="oidc-label">refresh_token ${pg.refreshCount ? `(${L('تم التجديد', 'Rotated')} #${pg.refreshCount})` : ''}</label>
            <input type="text" class="oidc-mono-input" dir="ltr" data-pg-bind="manualRefreshToken" value="${esc(pg.manualRefreshToken)}" />
          </div>
          ${pg.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(pg.error)}</code></div>` : ''}
          ${pg.tokens && pg.refreshCount ? `
            ${renderTokenInspector(pg.tokens)}
            <div class="oidc-row-actions" style="margin-top:12px;">
              <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="goto-userinfo">${L('اختبار Access Token الجديد على /userinfo ←', 'Test Refreshed Access Token → /userinfo')}</button>
            </div>
          ` : ''}
        </section>
      ` : renderMinStep(4, '04', 'Refresh Token', pg.refreshCount ? `#${pg.refreshCount}` : (hasRt ? 'Ready' : ''), hasRt);

      return `${backBar}${step1}${step2}${step3}${step4}`;
    }

    // Browser-redirect flows: pkce-public, code-confidential, implicit, hybrid
    const needsExchange = fid !== 'implicit';
    const step1 = s === 1 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title"><span class="ssk-tag">01</span><h3>${L('تسجيل الدخول وإصدار الرمز (GET /authorize)', 'Sign In & Authorize (GET /authorize)')}</h3></div>
            <p class="oidc-sub">${pg.mode === 'builtin' ? L('افتح صفحة الدخول واكتب أي اسم مستخدم وكلمة مرور للعودة تلقائياً بالرمز.', 'Open the login page and enter any username & password to return automatically with a code.') : L('افتح صفحة الدخول في المزود الخارجي.', 'Sign in on your external OIDC provider.')}</p>
          </div>
        </div>
        <div class="oidc-row-actions" style="margin-bottom:12px;">
          <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="open-popup">${L('فتح صفحة تسجيل الدخول', 'Open Login Page')}</button>
          <button type="button" class="ssk-btn" data-pg-act="open-same-tab">${L('فتح في نفس الصفحة', 'Open in Same Tab')}</button>
        </div>
        <details>
          <summary style="cursor:pointer;font-size:12.5px;font-weight:700;color:var(--muted);">${L('عرض رابط GET /authorize الكامل', 'Inspect GET /authorize URL')}</summary>
          <div class="oidc-mono-val" dir="ltr" style="margin-top:8px;max-height:90px;overflow-y:auto;">${esc(authUrl)}</div>
        </details>
      </section>
    ` : renderMinStep(1, '01', L('تسجيل الدخول (GET /authorize)', 'Sign In (GET /authorize)'), (pg.authCode || hasAt) ? done : '', Boolean(pg.authCode || hasAt));

    const step2 = s === 2 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div class="oidc-card-title"><span class="ssk-tag">02</span><h3>${needsExchange ? L('استبدال الرمز بالتوكنات (POST /token)', 'Exchange Code for Tokens (POST /token)') : L('التوكنات المستلمة (#fragment)', 'Received Tokens (#fragment)')}</h3></div>
          ${needsExchange ? `<button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="run-exchange" ${!pg.authCode ? 'disabled' : ''}>${L('الحصول على التوكنات', 'Get Tokens')}</button>` : ''}
        </div>
        ${needsExchange ? `
          <div class="oidc-field" style="margin-bottom:10px;">
            <label class="oidc-label">Authorization Code</label>
            <input type="text" class="oidc-mono-input" dir="ltr" data-pg-bind="authCode" placeholder="${L('سيظهر هنا تلقائياً بعد تسجيل الدخول', 'Auto-filled after login')}" value="${esc(pg.authCode)}" />
          </div>
        ` : ''}
        ${pg.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(pg.error)}</code></div>` : ''}
        ${pg.tokens ? `
          ${renderTokenInspector(pg.tokens)}
          <div class="oidc-row-actions" style="margin-top:12px;">
            <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="goto-userinfo">${L('استخدام Access Token على /userinfo ←', 'Use Access Token → /userinfo')}</button>
            ${needsExchange && hasRt ? `<button type="button" class="ssk-btn" data-pg-act="step" data-step="4">${L('تجديد عبر Refresh Token ←', 'Use Refresh Token →')}</button>` : ''}
          </div>
        ` : `<div class="oidc-empty-box">${L('اضغط «الحصول على التوكنات» لاستبدال الرمز بـ Access / ID / Refresh Token.', 'Click "Get Tokens" to exchange the code for Access, ID & Refresh tokens.')}</div>`}
      </section>
    ` : renderMinStep(2, '02', needsExchange ? 'POST /token' : L('التوكنات المستلمة', 'Fragment Tokens'), hasAt ? done : (pg.authCode ? L('الرمز جاهز', 'Code Ready') : ''), Boolean(hasAt || pg.authCode));

    const step3 = s === 3 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div class="oidc-card-title"><span class="ssk-tag">03</span><h3>GET /userinfo</h3></div>
          <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="run-userinfo" ${!hasAt ? 'disabled' : ''}>${L('استدعاء /userinfo', 'Call /userinfo')}</button>
        </div>
        <div class="oidc-field" style="margin-bottom:10px;">
          <label class="oidc-label">Authorization: Bearer &lt;access_token&gt;</label>
          <input type="text" class="oidc-mono-input" dir="ltr" data-pg-bind="manualAccessToken" value="${esc(pg.manualAccessToken)}" />
        </div>
        ${pg.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(pg.error)}</code></div>` : ''}
        ${pg.userInfo ? `
          <pre class="oidc-pre" dir="ltr"><code>${esc(JSON.stringify(pg.userInfo, null, 2))}</code></pre>
          ${needsExchange && hasRt ? `<div class="oidc-row-actions" style="margin-top:12px;"><button type="button" class="ssk-btn" data-pg-act="step" data-step="4">${L('الانتقال إلى Refresh Token ←', 'Next: Refresh Token →')}</button></div>` : ''}
        ` : `<div class="oidc-empty-box">${L('اضغط «استدعاء /userinfo» لقراءة بيانات المستخدم باستخدام Access Token.', 'Click "Call /userinfo" to fetch the signed-in user profile using the Access Token.')}</div>`}
      </section>
    ` : renderMinStep(3, '03', 'GET /userinfo', pg.userInfo ? done : '', Boolean(pg.userInfo));

    const step4 = needsExchange ? (s === 4 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div class="oidc-card-title"><span class="ssk-tag">04</span><h3>Refresh Token (POST /token)</h3></div>
          <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="run-refresh" ${!hasRt ? 'disabled' : ''}>${L('تجديد التوكنات', 'Refresh Tokens')}</button>
        </div>
        <div class="oidc-field" style="margin-bottom:10px;">
          <label class="oidc-label">refresh_token ${pg.refreshCount ? `(${L('تجديد رقم', 'Rotation')} #${pg.refreshCount})` : ''}</label>
          <input type="text" class="oidc-mono-input" dir="ltr" data-pg-bind="manualRefreshToken" value="${esc(pg.manualRefreshToken)}" />
        </div>
        ${pg.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(pg.error)}</code></div>` : ''}
        ${pg.tokens && pg.refreshCount ? `
          ${renderTokenInspector(pg.tokens)}
          <div class="oidc-row-actions" style="margin-top:12px;">
            <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="goto-userinfo">${L('اختبار Access Token الجديد على /userinfo ←', 'Verify New Access Token on /userinfo →')}</button>
          </div>
        ` : `<div class="oidc-empty-box">${L('اضغط «تجديد التوكنات» للحصول على Access Token و Refresh Token جديدين.', 'Click "Refresh Tokens" to issue a fresh Access Token & rotated Refresh Token.')}</div>`}
      </section>
    ` : renderMinStep(4, '04', 'Refresh Token', pg.refreshCount ? `#${pg.refreshCount}` : (hasRt ? 'Ready' : ''), hasRt)) : '';

    return `${backBar}${step1}${step2}${step3}${step4}`;
  }

  function paint() {
    if (!pg.host || !pg.cfg) return;
    const isEditing = !pg.configured || pg.editing;
    if (isEditing) {
      pg.host.innerHTML = renderProviderHeader();
      bindEvents();
      return;
    }

    const flowCards = window.SSKPlatform.requireValue(pg.cfg, 'flowCards');
    const activeCard = pg.selectedFlow ? flowCards.find(f => f.id === pg.selectedFlow) : null;

    if (!activeCard) {
      const arrow = window.SSKPlatform.getIcon('arrow');
      pg.host.innerHTML = `
        ${renderProviderHeader()}
        <div class="oidc-sdk-cards-grid">
          ${flowCards.map(card => `
            <button type="button" class="oidc-mod-card" data-pg-act="pick-flow" data-flow="${esc(card.id)}">
              <div class="oidc-mod-top">
                <span class="ssk-code-pill" dir="ltr">${esc(window.SSKPlatform.localize(card.meta))}</span>
              </div>
              <h3>${esc(window.SSKPlatform.localize(card.title))}</h3>
              <p>${esc(window.SSKPlatform.localize(card.desc))}</p>
              <div class="oidc-mod-foot">
                <span></span>
                <span class="oidc-mod-open">${L('بدء الاختبار', 'Try Flow')} ${arrow}</span>
              </div>
            </button>
          `).join('')}
        </div>
      `;
    } else {
      pg.host.innerHTML = `${renderProviderHeader()}${renderSelectedFlow(activeCard)}`;
    }
    bindEvents();
  }

  function bindEvents() {
    pg.host.querySelectorAll('[data-pg-bind]').forEach(el => {
      el.addEventListener('input', () => {
        const k = el.getAttribute('data-pg-bind');
        pg[k] = el.value;
        if (k === 'wellKnownUrl') pg.discovery = null;
      });
    });

    pg.host.querySelectorAll('[data-pg-ep]').forEach(el => {
      el.addEventListener('input', () => {
        pg.endpoints[el.getAttribute('data-pg-ep')] = el.value;
      });
    });

    pg.host.querySelectorAll('[data-pg-act]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const act = btn.getAttribute('data-pg-act');
        pg.error = '';
        try {
          if (act === 'mode-builtin') {
            await loadBuiltinProvider(false);
          } else if (act === 'mode-external') {
            pg.mode = 'external';
            pg.wellKnownUrl = '';
            pg.issuer = '';
            pg.discovery = null;
            Object.keys(pg.endpoints).forEach(k => { pg.endpoints[k] = ''; });
            pg.clientId = '';
            pg.clientSecret = '';
            pg.configured = false;
            pg.editing = true;
            pg.selectedFlow = null;
          } else if (act === 'discover') {
            const target = pg.wellKnownUrl.trim();
            if (!/^https?:\/\/.+/i.test(target)) {
              window.SSKPlatform.toast(L('أدخل رابط Well-Known صحيح أولاً', 'Enter a valid Well-Known URL first'), 'error');
              return;
            }
            const d = await fetchWellKnown(target);
            pg.wellKnownUrl = d.discovery_url || target;
            applyDiscoveryToEndpoints(d.configuration);
            if (!pg.clientId && isSameOriginUrl(pg.wellKnownUrl)) {
              pg.clientId = window.SSKPlatform.requireValue(pg.cfg, 'defaults.defaultPlaygroundClientId');
              pg.clientSecret = window.SSKPlatform.requireValue(pg.cfg, 'defaults.defaultPlaygroundClientSecret');
            }
            window.SSKPlatform.toast(L('تم جلب وتعبئة جميع نقاط النهاية', 'All endpoints fetched & filled'), 'success');
          } else if (act === 'save-setup') {
            const hasManualEp = Boolean(pg.endpoints.authorization_endpoint.trim() || pg.endpoints.token_endpoint.trim());
            const wk = pg.wellKnownUrl.trim();
            if (!hasManualEp && !/^https?:\/\/.+/i.test(wk)) {
              window.SSKPlatform.toast(L('أدخل رابط Well-Known أو عبّئ نقاط النهاية أولاً', 'Enter a Well-Known URL or fill endpoints first'), 'error');
              return;
            }
            if (!pg.clientId.trim()) {
              window.SSKPlatform.toast(L('أدخل Client ID أولاً', 'Enter a Client ID first'), 'error');
              return;
            }
            if (!hasManualEp && !pg.discovery && /^https?:\/\/.+/i.test(wk)) {
              try {
                const d = await fetchWellKnown(wk);
                applyDiscoveryToEndpoints(d.configuration);
              } catch (_) {}
            }
            if (!pg.issuer && wk) {
              pg.issuer = wk.replace(/\/\.well-known\/openid-configuration\/?$/i, '');
            }
            pg.configured = true;
            pg.editing = false;
          } else if (act === 'edit-setup') {
            pg.editing = true;
          } else if (act === 'cancel-setup') {
            pg.editing = false;
          } else if (act === 'copy-wk') {
            await copyVal(pg.wellKnownUrl || `${pg.issuer}/.well-known/openid-configuration`);
            return;
          } else if (act === 'copy-at') {
            await copyVal(pg.manualAccessToken || (pg.tokens && pg.tokens.access_token) || '');
            return;
          } else if (act === 'copy-rt') {
            await copyVal(pg.manualRefreshToken || (pg.tokens && pg.tokens.refresh_token) || '');
            return;
          } else if (act === 'tok-tab') {
            pg.tokenTab = btn.getAttribute('data-tab') || 'id';
          } else if (act === 'pick-flow') {
            pg.selectedFlow = btn.getAttribute('data-flow');
            await initPkce();
          } else if (act === 'back-flows') {
            pg.selectedFlow = null;
          } else if (act === 'step') {
            pg.step = parseInt(btn.getAttribute('data-step'), 10) || 1;
          } else if (act === 'reset-flow') {
            await initPkce();
          } else if (act === 'open-popup') {
            const url = buildAuthUrl(pg.selectedFlow);
            if (url) {
              saveSessionState();
              const pop = window.open(url, 'ssk_oidc_pg_auth', 'width=520,height=680,menubar=no,toolbar=no');
              if (!pop) {
                window.location.href = url;
                return;
              }
            }
          } else if (act === 'open-same-tab') {
            const url = buildAuthUrl(pg.selectedFlow);
            if (url) {
              saveSessionState();
              window.location.href = url;
              return;
            }
          } else if (act === 'open-device-popup') {
            const u = pg.deviceResp && (pg.deviceResp.verification_uri_complete || pg.deviceResp.verification_uri);
            if (u) window.open(u, 'ssk_oidc_pg_device', 'width=500,height=560,menubar=no,toolbar=no');
            return;
          } else if (act === 'run-exchange') {
            const params = {
              grant_type: 'authorization_code',
              client_id: pg.clientId.trim(),
              redirect_uri: pg.redirectUri.trim(),
              code: pg.authCode.trim()
            };
            if (pg.selectedFlow === 'pkce-public') params.code_verifier = pg.verifier;
            else if (pg.clientSecret.trim()) params.client_secret = pg.clientSecret.trim();
            const res = await postFormEndpoint(ep('token_endpoint', '/token'), params);
            applyTokens(res);
            window.SSKPlatform.toast(L('تم إصدار التوكنات بنجاح', 'Tokens issued!'), 'success');
          } else if (act === 'run-m2m') {
            const params = {
              grant_type: 'client_credentials',
              client_id: pg.clientId.trim(),
              client_secret: pg.clientSecret.trim(),
              scope: pg.m2mScope.trim()
            };
            const res = await postFormEndpoint(ep('token_endpoint', '/token'), params);
            applyTokens(res);
            pg.step = 2;
            window.SSKPlatform.toast(L('تم إصدار M2M Access Token', 'M2M Access Token issued'), 'success');
          } else if (act === 'run-device-start') {
            const params = { client_id: pg.clientId.trim(), scope: pg.scope.trim() };
            pg.deviceResp = await postFormEndpoint(ep('device_authorization_endpoint', '/device_authorization'), params);
            pg.deviceApprovalToken = '';
            pg.step = 2;
          } else if (act === 'run-device-poll') {
            const params = {
              grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
              client_id: pg.clientId.trim(),
              device_code: pg.deviceResp.device_code
            };
            if (pg.deviceApprovalToken) params.approval_token = pg.deviceApprovalToken;
            const res = await postFormEndpoint(ep('token_endpoint', '/token'), params);
            applyTokens(res);
            window.SSKPlatform.toast(L('تم إصدار التوكنات بنجاح', 'Tokens issued!'), 'success');
          } else if (act === 'goto-userinfo') {
            pg.step = 3;
            const tok = pg.manualAccessToken.trim() || (pg.tokens && pg.tokens.access_token) || '';
            if (tok) {
              pg.userInfo = await fetchUserInfoEndpoint(ep('userinfo_endpoint', '/userinfo'), tok);
              window.SSKPlatform.toast(L('تم جلب بيانات /userinfo', '/userinfo fetched'), 'success');
            }
          } else if (act === 'run-userinfo') {
            const tok = pg.manualAccessToken.trim() || (pg.tokens && pg.tokens.access_token) || '';
            pg.userInfo = await fetchUserInfoEndpoint(ep('userinfo_endpoint', '/userinfo'), tok);
            window.SSKPlatform.toast(L('تم جلب بيانات /userinfo', '/userinfo fetched'), 'success');
          } else if (act === 'run-refresh') {
            const rt = pg.manualRefreshToken.trim() || (pg.tokens && pg.tokens.refresh_token) || '';
            const params = {
              grant_type: 'refresh_token',
              client_id: pg.clientId.trim(),
              refresh_token: rt
            };
            if (pg.selectedFlow !== 'pkce-public' && pg.clientSecret.trim()) {
              params.client_secret = pg.clientSecret.trim();
            }
            const res = await postFormEndpoint(ep('token_endpoint', '/token'), params);
            pg.refreshCount += 1;
            applyTokens(res);
            window.SSKPlatform.toast(L('تم تجديد Access & Refresh Token بنجاح', 'Tokens rotated successfully'), 'success');
          } else if (act === 'download-postman' && window.OIDCPostman) {
            window.OIDCPostman.download(pg.selectedFlow, {
              issuer: pg.issuer.trim(),
              authorizationEndpoint: ep('authorization_endpoint', '/authorize'),
              tokenEndpoint: ep('token_endpoint', '/token'),
              userinfoEndpoint: ep('userinfo_endpoint', '/userinfo'),
              jwksUri: ep('jwks_uri', '/.well-known/jwks.json'),
              clientId: pg.clientId.trim(),
              redirectUri: pg.redirectUri.trim(),
              scope: pg.scope.trim(),
              verifier: pg.verifier,
              challenge: pg.challenge,
              oauthState: pg.oauthState,
              nonce: pg.nonce,
              authCode: pg.authCode
            });
            window.SSKPlatform.toast(L('تم تحميل Postman Collection', 'Postman Collection downloaded'), 'success');
          }
        } catch (err) {
          pg.error = err.message;
        }
        paint();
      });
    });
  }

  global.OIDCPlayground = {
    async mount(host, cfg, defaultRedirectUri) {
      pg.host = host;
      pg.cfg = cfg;
      if (!pg.redirectUri) pg.redirectUri = defaultRedirectUri;
      if (!pg.scope) pg.scope = window.SSKPlatform.requireValue(cfg, 'defaults.defaultScope');
      if (!pg.m2mScope) pg.m2mScope = window.SSKPlatform.requireValue(cfg, 'defaults.defaultPlaygroundM2mScope');

      const restored = restoreSessionState();
      if (!restored && !pg.configured && pg.mode === 'builtin') {
        await loadBuiltinProvider(true);
      }
      if (!pg.verifier) await initPkce();
      if (pg.pendingCallback) {
        const queued = pg.pendingCallback;
        pg.pendingCallback = null;
        this.handleCallback(queued);
        return;
      }
      paint();
    },
    hasSubView() {
      return Boolean(pg.selectedFlow);
    },
    closeSubView() {
      pg.selectedFlow = null;
      paint();
    },
    handleDeviceApproved(msg) {
      if (msg && msg.approval_token) {
        pg.deviceApprovalToken = msg.approval_token;
        window.SSKPlatform.toast(L('تمت الموافقة على الجهاز — اضغط استعلام /token', 'Device approved — click Poll /token'), 'success');
        paint();
      }
    },
    handleCallback(msg) {
      if (!pg.selectedFlow) {
        restoreSessionState();
      }
      if (!pg.host || !pg.cfg) {
        pg.pendingCallback = msg;
        return true;
      }
      if (!pg.selectedFlow) return false;
      if (msg.error) {
        pg.error = `${msg.error}: ${msg.error_description || ''}`;
        pg.step = 2;
      } else if (msg.access_token || msg.id_token) {
        applyTokens({
          token_type: 'Bearer',
          access_token: msg.access_token || '',
          id_token: msg.id_token || ''
        });
        if (msg.code) pg.authCode = msg.code;
        pg.step = 2;
        window.SSKPlatform.toast(L('تم استلام التوكنات بنجاح', 'Tokens received!'), 'success');
      } else if (msg.code) {
        pg.authCode = msg.code;
        pg.step = 2;
        window.SSKPlatform.toast(L('تم استلام رمز التفويض (Code)', 'Authorization code received!'), 'success');
      }
      paint();
      return true;
    }
  };
})(window);
