/* ==========================================================================
   SSK Labs — IAM Studio: OAuth 2.0 & OIDC Flows Playground (External IdP)
   Run all 6 OAuth 2.0 / OIDC flows live against any real external provider
   (Auth0, Keycloak, Okta, Entra ID, Cognito, Google, etc.).
   ========================================================================== */

(function (global) {
  'use strict';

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
    wellKnownUrl: '',
    issuer: '',
    discovery: null,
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
    editing: true,
    clientId: '',
    clientSecret: '',
    redirectUri: '',
    scope: 'openid profile email offline_access',
    m2mScope: 'api:read',

    selectedFlow: null, // null (6-card picker) | 'pkce-public' | 'code-confidential' | 'client-credentials' | 'device-code' | 'implicit' | 'hybrid'
    step: 1,
    verifier: '',
    challenge: '',
    oauthState: '',
    nonce: '',
    authCode: '',
    frontIdToken: '',
    deviceResp: null,
    tokens: null,
    userInfo: null,
    error: ''
  };

  async function initPkce() {
    pg.verifier = window.OIDCCrypto.randomUrlSafe(48);
    const det = await window.OIDCCrypto.computeS256Details(pg.verifier);
    pg.challenge = det.challenge;
    pg.oauthState = window.OIDCCrypto.randomUrlSafe(18);
    pg.nonce = window.OIDCCrypto.randomUrlSafe(18);
    pg.authCode = '';
    pg.frontIdToken = '';
    pg.deviceResp = null;
    pg.tokens = null;
    pg.userInfo = null;
    pg.error = '';
    pg.step = 1;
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
    if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
    return data;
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

  function renderJwtBlock(jwtStr, rawObj) {
    const dec = jwtStr ? window.OIDCCrypto.decodeJwt(jwtStr) : null;
    if (!dec) return `<pre class="oidc-pre" dir="ltr"><code>${esc(JSON.stringify(rawObj, null, 2))}</code></pre>`;
    return `
      <div class="oidc-grid-2" style="margin-top:12px;">
        <div>
          <div class="oidc-code-bar"><span class="oidc-label">JWT Header</span></div>
          <pre class="oidc-pre" style="max-height:220px;" dir="ltr"><code>${esc(JSON.stringify(dec.header, null, 2))}</code></pre>
        </div>
        <div>
          <div class="oidc-code-bar"><span class="oidc-label">Decoded Claims</span></div>
          <pre class="oidc-pre" style="max-height:220px;" dir="ltr"><code>${esc(JSON.stringify(dec.payload, null, 2))}</code></pre>
        </div>
      </div>
      <details style="margin-top:10px;">
        <summary style="cursor:pointer;font-weight:800;font-size:12.5px;">${L('الاستجابة الخام (JSON)', 'Raw JSON Response')}</summary>
        <pre class="oidc-pre" style="margin-top:8px;max-height:220px;" dir="ltr"><code>${esc(JSON.stringify(rawObj, null, 2))}</code></pre>
      </details>
    `;
  }

  function buildExternalAuthUrl(flowId) {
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

  function renderSetupCard() {
    const isEditing = !pg.configured || pg.editing;
    if (!isEditing) {
      return `
        <section class="oidc-card">
          <div class="oidc-card-head" style="margin-bottom:0;padding-bottom:0;border-bottom:0;">
            <div class="oidc-card-title">
              <span class="ssk-tag">EXTERNAL IDP</span>
              <span class="ssk-code-pill" dir="ltr">${esc(pg.issuer || pg.wellKnownUrl)}</span>
              <span class="ssk-code-pill" dir="ltr">${esc(pg.clientId)}</span>
            </div>
            <div class="oidc-row-actions">
              <button type="button" class="ssk-btn ssk-btn-sm" data-pg-act="edit-setup">${L('تعديل', 'Edit')}</button>
            </div>
          </div>
        </section>
      `;
    }

    const hasDiscovery = Boolean(pg.discovery);

    return `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div class="oidc-card-title">
            <span class="ssk-tag">EXTERNAL IDP</span>
            <h2>${L('إعداد مزود OIDC عبر Well-Known', 'External OIDC Provider Setup (Well-Known)')}</h2>
          </div>
          ${hasDiscovery ? `<span class="oidc-status-pill ok">${L('تم جلب نقاط النهاية', 'Endpoints Loaded')}</span>` : ''}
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
                <label class="oidc-label">Client Secret (${L('اختياري — للعميل السري / M2M', 'Optional — Confidential / M2M')})</label>
                <input type="password" class="oidc-mono-input" dir="ltr" data-pg-bind="clientSecret" value="${esc(pg.clientSecret)}" />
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
                <label class="oidc-label">Revocation / End Session Endpoint</label>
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
    const authUrl = buildExternalAuthUrl(fid);
    const hasAt = Boolean(pg.tokens && pg.tokens.access_token);
    const hasRt = Boolean(pg.tokens && pg.tokens.refresh_token);

    const backBar = `
      <div class="oidc-sub-backbar">
        <button type="button" class="ssk-btn ssk-btn-sm oidc-back-inline" data-pg-act="back-flows">
          <svg class="dir-flip" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
          <span>${L('كل التدفقات', 'All Flows')}</span>
        </button>
        <div class="oidc-row-actions">
          <span class="ssk-tag" dir="ltr">${esc(flowCard.code)}</span>
          <strong style="font-size:14px;">${esc(window.SSKPlatform.localize(flowCard.title))}</strong>
          <button type="button" class="ssk-btn ssk-btn-sm" data-pg-act="download-postman">↓ Postman (.json)</button>
        </div>
      </div>
    `;

    if (fid === 'client-credentials') {
      const step1 = s === 1 ? `
        <section class="oidc-card">
          <div class="oidc-card-head">
            <div>
              <div class="oidc-card-title"><span class="ssk-tag">01</span><h3>POST /token (grant_type=client_credentials)</h3></div>
            </div>
            <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="run-m2m">${L('إرسال الطلب', 'Send Request')}</button>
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
            <button type="button" class="ssk-btn ssk-btn-sm" data-pg-act="reset-flow">${L('إعادة ضبط', 'Reset')}</button>
          </div>
          ${pg.tokens ? renderJwtBlock(pg.tokens.access_token, pg.tokens) : `<div class="oidc-empty-box">—</div>`}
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
            <div class="oidc-card-title"><span class="ssk-tag">02</span><h3>${L('الموافقة والاستعلام عن التوكن', 'Approve & Poll POST /token')}</h3></div>
            <div class="oidc-row-actions">
              ${pg.deviceResp && pg.deviceResp.verification_uri ? `<a class="ssk-btn" href="${esc(pg.deviceResp.verification_uri_complete || pg.deviceResp.verification_uri)}" target="_blank" rel="noopener">${L('فتح صفحة التفعيل', 'Open Verification URL')} ↗</a>` : ''}
              <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="run-device-poll" ${!pg.deviceResp ? 'disabled' : ''}>${L('استعلام /token', 'Poll /token')}</button>
            </div>
          </div>
          ${pg.deviceResp ? `<pre class="oidc-pre" dir="ltr"><code>${esc(JSON.stringify(pg.deviceResp, null, 2))}</code></pre>` : ''}
          ${pg.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(pg.error)}</code></div>` : ''}
          ${pg.tokens ? renderJwtBlock(pg.tokens.id_token || pg.tokens.access_token, pg.tokens) : ''}
        </section>
      ` : renderMinStep(2, '02', L('الموافقة والاستعلام عن التوكن', 'Approve & Poll /token'), hasAt ? done : '', hasAt);

      return `${backBar}${step1}${step2}`;
    }

    // Browser-redirect flows: pkce-public, code-confidential, implicit, hybrid
    const needsExchange = fid !== 'implicit';
    const step1 = s === 1 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div class="oidc-card-title"><span class="ssk-tag">01</span><h3>GET /authorize</h3></div>
          <button type="button" class="ssk-btn ssk-btn-sm" data-pg-act="reset-flow">${L('توليد جديد', 'Regenerate')}</button>
        </div>
        <div class="oidc-kv-box" style="margin-bottom:12px;">
          <div class="oidc-kv-head"><span>GET /authorize</span></div>
          <div class="oidc-mono-val" dir="ltr" style="max-height:80px;overflow-y:auto;">${esc(authUrl)}</div>
        </div>
        <div class="oidc-row-actions">
          <button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="open-popup">${L('فتح نافذة تسجيل الدخول', 'Open Login Popup')}</button>
          ${authUrl ? `<a class="ssk-btn" href="${esc(authUrl)}" target="_blank" rel="noopener">${L('فتح في تبويب جديد', 'Open in New Tab')} ↗</a>` : ''}
        </div>
      </section>
    ` : renderMinStep(1, '01', 'GET /authorize', (pg.authCode || hasAt) ? done : '', Boolean(pg.authCode || hasAt));

    const step2 = s === 2 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div class="oidc-card-title"><span class="ssk-tag">02</span><h3>${needsExchange ? 'POST /token' : L('التوكنات المستلمة (#fragment)', 'Fragment Tokens')}</h3></div>
          ${needsExchange ? `<button type="button" class="ssk-btn ssk-btn-pri" data-pg-act="run-exchange" ${!pg.authCode ? 'disabled' : ''}>${L('استبدال بالتوكنات', 'Exchange Code')}</button>` : ''}
        </div>
        ${needsExchange ? `
          <div class="oidc-field" style="margin-bottom:10px;">
            <label class="oidc-label">Authorization Code</label>
            <input type="text" class="oidc-mono-input" dir="ltr" data-pg-bind="authCode" value="${esc(pg.authCode)}" />
          </div>
        ` : ''}
        ${pg.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(pg.error)}</code></div>` : ''}
        ${pg.tokens ? renderJwtBlock(pg.tokens.id_token || pg.tokens.access_token, pg.tokens) : `<div class="oidc-empty-box">${L('بانتظار استبدال الرمز.', 'Awaiting token exchange.')}</div>`}
      </section>
    ` : renderMinStep(2, '02', needsExchange ? 'POST /token' : L('التوكنات المستلمة', 'Fragment Tokens'), hasAt ? done : (pg.authCode ? L('الرمز جاهز', 'Code Ready') : ''), Boolean(hasAt || pg.authCode));

    const step3 = s === 3 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div class="oidc-card-title"><span class="ssk-tag">03</span><h3>GET /userinfo</h3></div>
          <button type="button" class="ssk-btn ssk-btn-pri ssk-btn-sm" data-pg-act="run-userinfo" ${!hasAt ? 'disabled' : ''}>${L('استدعاء /userinfo', 'Call /userinfo')}</button>
        </div>
        ${pg.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(pg.error)}</code></div>` : ''}
        ${pg.userInfo ? `<pre class="oidc-pre" dir="ltr"><code>${esc(JSON.stringify(pg.userInfo, null, 2))}</code></pre>` : `<div class="oidc-empty-box">—</div>`}
      </section>
    ` : renderMinStep(3, '03', 'GET /userinfo', pg.userInfo ? done : '', Boolean(pg.userInfo));

    const step4 = needsExchange ? (s === 4 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div class="oidc-card-title"><span class="ssk-tag">04</span><h3>Refresh Token (POST /token)</h3></div>
          <button type="button" class="ssk-btn ssk-btn-pri ssk-btn-sm" data-pg-act="run-refresh" ${!hasRt ? 'disabled' : ''}>${L('تجديد التوكن', 'Refresh Token')}</button>
        </div>
        ${pg.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(pg.error)}</code></div>` : ''}
        ${hasRt ? `<div class="oidc-kv-box"><div class="oidc-kv-head"><span>refresh_token</span></div><div class="oidc-mono-val" dir="ltr">${esc(pg.tokens.refresh_token)}</div></div>` : `<div class="oidc-empty-box">—</div>`}
      </section>
    ` : renderMinStep(4, '04', 'Refresh Token', hasRt ? 'Ready' : '', hasRt)) : '';

    return `${backBar}${step1}${step2}${step3}${step4}`;
  }

  function paint() {
    if (!pg.host || !pg.cfg) return;
    const isEditing = !pg.configured || pg.editing;
    if (isEditing) {
      pg.host.innerHTML = renderSetupCard();
      bindEvents();
      return;
    }

    const flowCards = window.SSKPlatform.requireValue(pg.cfg, 'flowCards');
    const activeCard = pg.selectedFlow ? flowCards.find(f => f.id === pg.selectedFlow) : null;

    if (!activeCard) {
      const arrow = window.SSKPlatform.getIcon('arrow');
      pg.host.innerHTML = `
        ${renderSetupCard()}
        <div class="oidc-sdk-cards-grid">
          ${flowCards.map(card => `
            <button type="button" class="oidc-mod-card" data-pg-act="pick-flow" data-flow="${esc(card.id)}">
              <div class="oidc-mod-top">
                <span class="ssk-tag" dir="ltr">${esc(card.code)}</span>
                <span class="ssk-code-pill" dir="ltr">${esc(window.SSKPlatform.localize(card.meta))}</span>
              </div>
              <h3>${esc(window.SSKPlatform.localize(card.title))}</h3>
              <p>${esc(window.SSKPlatform.localize(card.desc))}</p>
              <div class="oidc-mod-foot">
                <span></span>
                <span class="oidc-mod-open">${L('فتح', 'Open')} ${arrow}</span>
              </div>
            </button>
          `).join('')}
        </div>
      `;
    } else {
      pg.host.innerHTML = `${renderSetupCard()}${renderSelectedFlow(activeCard)}`;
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
          if (act === 'discover') {
            const target = pg.wellKnownUrl.trim();
            if (!/^https?:\/\/.+/i.test(target)) {
              window.SSKPlatform.toast(L('أدخل رابط Well-Known صحيح أولاً', 'Enter a valid Well-Known URL first'), 'error');
              return;
            }
            const d = await apiPost('discover', { issuer: target });
            applyDiscoveryToEndpoints(d.configuration);
            window.SSKPlatform.toast(L('تم جلب وتعبئة جميع نقاط النهاية', 'All endpoints fetched & filled'));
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
                const d = await apiPost('discover', { issuer: wk });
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
            const url = buildExternalAuthUrl(pg.selectedFlow);
            if (url) window.open(url, 'ssk_oidc_pg_auth', 'width=540,height=680,menubar=no,toolbar=no');
          } else if (act === 'run-exchange') {
            const params = {
              grant_type: 'authorization_code',
              client_id: pg.clientId.trim(),
              redirect_uri: pg.redirectUri.trim(),
              code: pg.authCode.trim()
            };
            if (pg.selectedFlow === 'pkce-public') params.code_verifier = pg.verifier;
            else if (pg.clientSecret.trim()) params.client_secret = pg.clientSecret.trim();
            pg.tokens = await apiPost('token', { token_endpoint: ep('token_endpoint', '/token'), params });
          } else if (act === 'run-m2m') {
            const params = {
              grant_type: 'client_credentials',
              client_id: pg.clientId.trim(),
              client_secret: pg.clientSecret.trim(),
              scope: pg.m2mScope.trim()
            };
            pg.tokens = await apiPost('token', { token_endpoint: ep('token_endpoint', '/token'), params });
            pg.step = 2;
          } else if (act === 'run-device-start') {
            const params = { client_id: pg.clientId.trim(), scope: pg.scope.trim() };
            pg.deviceResp = await apiPost('token', { token_endpoint: ep('device_authorization_endpoint', '/device_authorization'), params });
            pg.step = 2;
          } else if (act === 'run-device-poll') {
            const params = {
              grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
              client_id: pg.clientId.trim(),
              device_code: pg.deviceResp.device_code
            };
            pg.tokens = await apiPost('token', { token_endpoint: ep('token_endpoint', '/token'), params });
          } else if (act === 'run-userinfo') {
            pg.userInfo = await apiPost('userinfo', {
              userinfo_endpoint: ep('userinfo_endpoint', '/userinfo'),
              access_token: pg.tokens.access_token
            });
          } else if (act === 'run-refresh') {
            const params = {
              grant_type: 'refresh_token',
              client_id: pg.clientId.trim(),
              refresh_token: pg.tokens.refresh_token
            };
            if (pg.selectedFlow !== 'pkce-public' && pg.clientSecret.trim()) {
              params.client_secret = pg.clientSecret.trim();
            }
            pg.tokens = await apiPost('token', { token_endpoint: ep('token_endpoint', '/token'), params });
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
            window.SSKPlatform.toast(L('تم تحميل Postman Collection', 'Postman Collection downloaded'));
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
      if (!pg.verifier) await initPkce();
      paint();
    },
    hasSubView() {
      return Boolean(pg.selectedFlow);
    },
    closeSubView() {
      pg.selectedFlow = null;
      paint();
    },
    handleCallback(msg) {
      if (!pg.selectedFlow) return false;
      if (msg.error) {
        pg.error = `${msg.error}: ${msg.error_description || ''}`;
        pg.step = 2;
      } else if (msg.access_token || msg.id_token) {
        pg.tokens = {
          token_type: 'Bearer',
          access_token: msg.access_token || '',
          id_token: msg.id_token || ''
        };
        if (msg.code) pg.authCode = msg.code;
        pg.step = 2;
      } else if (msg.code) {
        pg.authCode = msg.code;
        pg.step = 2;
      }
      paint();
      return true;
    }
  };
})(window);
