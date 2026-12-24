/* ==========================================================================
   SSK Labs — OIDC Studio: Additional OAuth 2.0 / OIDC Grant Flows
   Flows:
     - code-confidential : Authorization Code (Confidential + client_secret)
     - client-credentials: Client Credentials (M2M — Service to Service)
     - device-code       : Device Authorization Flow (RFC 8628)
     - implicit          : Implicit Flow (Legacy #fragment)
     - hybrid            : OIDC Hybrid Flow (code id_token)
   All use the same clean minimized-steps wizard UX (only active step open).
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

  function renderMinStep(num, badge, title, statusText, statusOk) {
    return `
      <button type="button" class="oidc-step-min" data-ef-act="step" data-step="${num}">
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

  function renderJwtClaimsBlock(jwtStr, rawObj) {
    const dec = jwtStr ? window.OIDCCrypto.decodeJwt(jwtStr) : null;
    if (!dec) {
      return `<pre class="oidc-pre" dir="ltr"><code>${esc(JSON.stringify(rawObj, null, 2))}</code></pre>`;
    }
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
        <summary style="cursor:pointer;font-weight:800;font-size:12.5px;">${L('استجابة التوكن الخام (JSON)', 'Raw Token Response (JSON)')}</summary>
        <pre class="oidc-pre" style="margin-top:8px;max-height:220px;" dir="ltr"><code>${esc(JSON.stringify(rawObj, null, 2))}</code></pre>
      </details>
    `;
  }

  const efState = {
    flowId: null,
    step: 1,
    clientId: 'ssk-confidential-client',
    clientSecret: 'ssk_sec_demo_9f8a7b6c5d4e3f2a',
    authMethod: 'client_secret_basic', // 'client_secret_basic' | 'client_secret_post'
    scope: 'openid profile email offline_access',
    m2mScope: 'api:read api:write',
    oauthState: '',
    nonce: '',
    code: '',
    frontIdToken: '',
    deviceResp: null,
    deviceDecision: '',
    tokens: null,
    userInfo: null,
    rotationCount: 0,
    prevRefresh: '',
    error: ''
  };

  function resetForFlow(flowId) {
    efState.flowId = flowId;
    efState.step = 1;
    efState.oauthState = window.OIDCCrypto.randomUrlSafe(16);
    efState.nonce = window.OIDCCrypto.randomUrlSafe(16);
    efState.code = '';
    efState.frontIdToken = '';
    efState.deviceResp = null;
    efState.deviceDecision = '';
    efState.tokens = null;
    efState.userInfo = null;
    efState.rotationCount = 0;
    efState.prevRefresh = '';
    efState.error = '';
    efState.clientId = flowId === 'client-credentials'
      ? 'ssk-m2m-service'
      : (flowId === 'device-code' ? 'ssk-smart-tv-device' : 'ssk-confidential-client');
  }

  function renderConfidentialFlow(ctx) {
    const s = efState.step;
    const issuer = ctx.virtualIssuer;
    const redir = ctx.redirectUri;
    const authUrl = `${issuer}/authorize?` + new URLSearchParams({
      response_type: 'code',
      client_id: efState.clientId,
      redirect_uri: redir,
      scope: efState.scope,
      state: efState.oauthState,
      nonce: efState.nonce
    }).toString();

    const done = L('مكتمل', 'Done');
    const step1 = s === 1 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">01</span>
              <h3>${L('طلب التفويض (GET /authorize)', 'Authorize Client (GET /authorize)')}</h3>
            </div>
            <p class="oidc-sub">${L('توجيه المستخدم لتسجيل الدخول وإصدار رمز تفويض يُستبدل لاحقاً باستخدام client_secret على الخادم.', 'Redirect user to sign in and return a single-use code for back-channel client_secret exchange.')}</p>
          </div>
          <button type="button" class="ssk-btn ssk-btn-sm" data-ef-act="reset">${L('إعادة ضبط', 'Reset')}</button>
        </div>

        <div class="oidc-grid-2" style="margin-bottom:10px;gap:10px;">
          <div class="oidc-field">
            <label class="oidc-label">Client ID</label>
            <input type="text" class="oidc-mono-input" dir="ltr" data-ef-bind="clientId" value="${esc(efState.clientId)}" />
          </div>
          <div class="oidc-field">
            <label class="oidc-label">Client Secret (${L('على الخادم فقط', 'Server-Side Only')})</label>
            <input type="text" class="oidc-mono-input" dir="ltr" data-ef-bind="clientSecret" value="${esc(efState.clientSecret)}" />
          </div>
        </div>

        <div class="oidc-kv-box" style="margin-bottom:12px;">
          <div class="oidc-kv-head"><span>GET /authorize</span></div>
          <div class="oidc-mono-val" dir="ltr">${esc(authUrl)}</div>
        </div>

        <button type="button" class="ssk-btn ssk-btn-pri" data-ef-act="conf-issue-code">
          ${L('تسجيل الدخول بحساب صالح وإصدار الرمز', 'Sign In as Saleh & Issue Code')}
        </button>
      </section>
    ` : renderMinStep(1, '01', L('طلب التفويض (GET /authorize)', 'Authorize Client (GET /authorize)'), efState.code ? done : '', Boolean(efState.code));

    const step2 = s === 2 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">02</span>
              <h3>${L('استبدال الرمز بالتوكنات (POST /token + client_secret)', 'Exchange Code (POST /token + client_secret)')}</h3>
            </div>
            <p class="oidc-sub">${L('إرسال الرمز مع client_secret من الخادم (Basic Header أو Form Body).', 'Send code + client_secret from backend via Basic Auth header or POST body.')}</p>
          </div>
          <div class="oidc-row-actions">
            <button type="button" class="ssk-btn ssk-btn-pri" data-ef-act="conf-exchange" ${!efState.code ? 'disabled' : ''}>${L('استبدال بالتوكنات', 'Exchange Code')}</button>
            <button type="button" class="ssk-btn" data-ef-act="conf-wrong-secret" ${!efState.code ? 'disabled' : ''}>${L('اختبار Secret خاطئ', 'Test Wrong Secret')}</button>
          </div>
        </div>

        <div class="oidc-row-actions" style="margin-bottom:10px;">
          <button type="button" class="chip ${efState.authMethod === 'client_secret_basic' ? 'on' : ''}" data-ef-act="set-auth-method" data-val="client_secret_basic">client_secret_basic (Header)</button>
          <button type="button" class="chip ${efState.authMethod === 'client_secret_post' ? 'on' : ''}" data-ef-act="set-auth-method" data-val="client_secret_post">client_secret_post (Body)</button>
        </div>

        <div class="oidc-kv-box" style="margin-bottom:10px;">
          <div class="oidc-kv-head"><span>Authorization Code</span></div>
          <div class="oidc-mono-val" dir="ltr">${esc(efState.code || '—')}</div>
        </div>

        ${efState.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(efState.error)}</code></div>` : ''}
        ${efState.tokens ? renderJwtClaimsBlock(efState.tokens.id_token, efState.tokens) : `<div class="oidc-empty-box">${L('اضغط «استبدال بالتوكنات» لإصدار التوكنات الموقّعة بـ RS256.', 'Click "Exchange Code" to mint RS256 tokens.')}</div>`}
      </section>
    ` : renderMinStep(2, '02', L('استبدال الرمز بالتوكنات (POST /token)', 'Exchange Code (POST /token)'), efState.tokens ? done : (efState.code ? L('الرمز جاهز', 'Code Ready') : ''), Boolean(efState.tokens || efState.code));

    const step3 = renderSharedUserInfoStep(s, 3, '03', ctx);
    const step4 = renderSharedRefreshStep(s, 4, '04', ctx);

    return `${step1}${step2}${step3}${step4}`;
  }

  function renderClientCredentialsFlow(ctx) {
    const s = efState.step;
    const done = L('مكتمل', 'Done');

    const step1 = s === 1 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">01</span>
              <h3>${L('طلب Access Token للخادم (POST /token)', 'Request M2M Access Token (POST /token)')}</h3>
            </div>
            <p class="oidc-sub">${L('اتصال خدمة بخدمة (Machine-to-Machine) بدون مستخدم وبدون ID Token.', 'Service-to-service flow: no user login, no id_token, no refresh_token.')}</p>
          </div>
          <div class="oidc-row-actions">
            <button type="button" class="ssk-btn ssk-btn-pri" data-ef-act="m2m-mint">${L('إصدار M2M Token', 'Mint M2M Token')}</button>
            <button type="button" class="ssk-btn" data-ef-act="m2m-wrong">${L('اختبار Secret خاطئ', 'Test Wrong Secret')}</button>
          </div>
        </div>

        <div class="oidc-grid-3" style="margin-bottom:12px;">
          <div class="oidc-field">
            <label class="oidc-label">Client ID</label>
            <input type="text" class="oidc-mono-input" dir="ltr" data-ef-bind="clientId" value="${esc(efState.clientId)}" />
          </div>
          <div class="oidc-field">
            <label class="oidc-label">Client Secret</label>
            <input type="text" class="oidc-mono-input" dir="ltr" data-ef-bind="clientSecret" value="${esc(efState.clientSecret)}" />
          </div>
          <div class="oidc-field">
            <label class="oidc-label">Scope</label>
            <input type="text" class="oidc-mono-input" dir="ltr" data-ef-bind="m2mScope" value="${esc(efState.m2mScope)}" />
          </div>
        </div>

        <pre class="oidc-pre" dir="ltr"><code>POST ${esc(ctx.virtualIssuer)}/token
Content-Type: application/x-www-form-urlencoded

grant_type=client_credentials&amp;client_id=${esc(efState.clientId)}&amp;client_secret=***&amp;scope=${esc(efState.m2mScope)}</code></pre>

        ${efState.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(efState.error)}</code></div>` : ''}
      </section>
    ` : renderMinStep(1, '01', L('طلب M2M Access Token (POST /token)', 'Request M2M Access Token (POST /token)'), efState.tokens ? done : '', Boolean(efState.tokens));

    const step2 = s === 2 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">02</span>
              <h3>${L('فحص Access Token (JWT)', 'Inspect M2M Access Token (JWT)')}</h3>
            </div>
            <p class="oidc-sub">${L('لاحظ أن sub يساوي client_id ولا يوجد id_token لأن التدفق بين خادمين.', 'Notice sub === client_id and no id_token is issued in M2M flows.')}</p>
          </div>
          <button type="button" class="ssk-btn ssk-btn-sm" data-ef-act="reset">${L('إعادة ضبط', 'Reset')}</button>
        </div>
        ${efState.tokens ? renderJwtClaimsBlock(efState.tokens.access_token, efState.tokens) : `<div class="oidc-empty-box">${L('أكمل الخطوة 01 لإصدار M2M Token.', 'Complete Step 01 to mint an M2M token.')}</div>`}
      </section>
    ` : renderMinStep(2, '02', L('فحص Access Token (JWT)', 'Inspect M2M Access Token (JWT)'), efState.tokens ? done : '', Boolean(efState.tokens));

    return `${step1}${step2}`;
  }

  function renderDeviceFlow(ctx) {
    const s = efState.step;
    const done = L('مكتمل', 'Done');
    const dev = efState.deviceResp;

    const step1 = s === 1 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">01</span>
              <h3>${L('طلب رمز الجهاز (POST /device_authorization)', 'Request Device Code (POST /device_authorization)')}</h3>
            </div>
            <p class="oidc-sub">${L('مثالي للتلفاز الذكي و CLI و IoT: يطلب الجهاز user_code لعرضه على الشاشة.', 'Built for Smart TVs, CLI & IoT: device requests a short user_code to show on screen.')}</p>
          </div>
          <button type="button" class="ssk-btn ssk-btn-pri" data-ef-act="dev-start">${L('طلب رمز الجهاز', 'Request Device Code')}</button>
        </div>
        ${dev ? `<pre class="oidc-pre" dir="ltr"><code>${esc(JSON.stringify(dev, null, 2))}</code></pre>` : `<div class="oidc-empty-box">${L('اضغط «طلب رمز الجهاز» لبدء تدفق RFC 8628.', 'Click "Request Device Code" to start RFC 8628.')}</div>`}
      </section>
    ` : renderMinStep(1, '01', L('طلب رمز الجهاز (POST /device_authorization)', 'Request Device Code'), dev ? dev.user_code : '', Boolean(dev));

    const step2 = s === 2 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">02</span>
              <h3>${L('تأكيد الرمز من شاشة أخرى (المستخدم)', 'User Verification on Second Screen')}</h3>
            </div>
            <p class="oidc-sub">${L('يفتح المستخدم الرابط على هاتفه ويدخل الرمز الظاهر ثم يوافق أو يرفض.', 'User opens the verification URL on their phone, enters the user_code, and approves.')}</p>
          </div>
          <span class="oidc-status-pill ${efState.deviceDecision === 'approve' ? 'ok' : (efState.deviceDecision === 'deny' ? 'err' : '')}">
            ${esc(efState.deviceDecision || L('بانتظار الموافقة', 'Pending'))}
          </span>
        </div>

        ${dev ? `
          <div class="oidc-kv-box" style="margin-bottom:12px;text-align:center;">
            <div class="oidc-label" style="justify-content:center;margin-bottom:4px;">USER CODE</div>
            <div style="font-family:var(--font-mono);font-size:28px;font-weight:800;letter-spacing:0.16em;color:var(--pri);" dir="ltr">${esc(dev.user_code)}</div>
            <div class="oidc-sha-sub" dir="ltr">${esc(dev.verification_uri_complete)}</div>
          </div>
          <div class="oidc-row-actions">
            <button type="button" class="ssk-btn ssk-btn-pri" data-ef-act="dev-approve">${L('موافقة بحساب صالح', 'Approve as Saleh')}</button>
            <button type="button" class="ssk-btn" data-ef-act="dev-deny">${L('رفض الطلب', 'Deny')}</button>
            <button type="button" class="ssk-btn" data-ef-act="step" data-step="3">${L('تخطي إلى الاستعلام (لاختبار pending)', 'Skip to Poll (test pending)')}</button>
          </div>
        ` : `<div class="oidc-empty-box">${L('أكمل الخطوة 01 أولاً.', 'Complete Step 01 first.')}</div>`}
      </section>
    ` : renderMinStep(2, '02', L('تأكيد الرمز من شاشة أخرى', 'User Verification'), efState.deviceDecision === 'approve' ? done : '', efState.deviceDecision === 'approve');

    const step3 = s === 3 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">03</span>
              <h3>${L('استعلام الجهاز عن التوكن (POST /token)', 'Poll Token Endpoint (POST /token)')}</h3>
            </div>
            <p class="oidc-sub">${L('يستعلم الجهاز بـ grant_type=urn:ietf:params:oauth:grant-type:device_code.', 'Device polls /token with device_code grant until approved.')}</p>
          </div>
          <button type="button" class="ssk-btn ssk-btn-pri" data-ef-act="dev-poll" ${!dev ? 'disabled' : ''}>${L('استعلام POST /token', 'Poll POST /token')}</button>
        </div>
        ${efState.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(efState.error)}</code></div>` : ''}
        ${efState.tokens ? renderJwtClaimsBlock(efState.tokens.id_token, efState.tokens) : `<div class="oidc-empty-box">${L('اضغط «استعلام POST /token» لجلب التوكنات بعد الموافقة.', 'Click "Poll POST /token" to retrieve tokens after approval.')}</div>`}
      </section>
    ` : renderMinStep(3, '03', L('استعلام الجهاز عن التوكن (POST /token)', 'Poll Token Endpoint'), efState.tokens ? done : '', Boolean(efState.tokens));

    const step4 = renderSharedUserInfoStep(s, 4, '04', ctx);
    return `${step1}${step2}${step3}${step4}`;
  }

  function renderImplicitFlow(ctx) {
    const s = efState.step;
    const done = L('مكتمل', 'Done');
    const authUrl = `${ctx.virtualIssuer}/authorize?` + new URLSearchParams({
      response_type: 'id_token token',
      client_id: efState.clientId,
      redirect_uri: ctx.redirectUri,
      scope: 'openid profile email',
      state: efState.oauthState,
      nonce: efState.nonce
    }).toString();

    const step1 = s === 1 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">01</span>
              <h3>${L('طلب التوكنات مباشرة في الرابط (Legacy)', 'Direct Fragment Tokens (Legacy)')}</h3>
              <span class="oidc-status-pill warn">Deprecated in OAuth 2.1</span>
            </div>
            <p class="oidc-sub">${L('يُرجع التوكنات مباشرة داخل #fragment بدون نقطة /token وبدون refresh_token (استخدم PKCE Public بدلاً منه).', 'Returns tokens directly in URL #fragment with no /token step and no refresh_token (use PKCE Public instead).')}</p>
          </div>
          <button type="button" class="ssk-btn ssk-btn-pri" data-ef-act="imp-issue">${L('تفويض وإرجاع #fragment', 'Authorize & Return #fragment')}</button>
        </div>
        <div class="oidc-kv-box">
          <div class="oidc-kv-head"><span>GET /authorize (response_type=id_token token)</span></div>
          <div class="oidc-mono-val" dir="ltr">${esc(authUrl)}</div>
        </div>
      </section>
    ` : renderMinStep(1, '01', L('طلب التوكنات في #fragment (Legacy)', 'Direct Fragment Tokens (Legacy)'), efState.tokens ? done : '', Boolean(efState.tokens));

    const step2 = s === 2 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">02</span>
              <h3>${L('فحص توكنات #fragment والمطالبات', 'Inspect Fragment Tokens & Claims')}</h3>
            </div>
          </div>
          <button type="button" class="ssk-btn ssk-btn-sm" data-ef-act="reset">${L('إعادة ضبط', 'Reset')}</button>
        </div>
        ${efState.tokens ? renderJwtClaimsBlock(efState.tokens.id_token, efState.tokens) : `<div class="oidc-empty-box">${L('أكمل الخطوة 01 أولاً.', 'Complete Step 01 first.')}</div>`}
      </section>
    ` : renderMinStep(2, '02', L('فحص توكنات #fragment', 'Inspect Fragment Tokens'), efState.tokens ? done : '', Boolean(efState.tokens));

    const step3 = renderSharedUserInfoStep(s, 3, '03', ctx);
    return `${step1}${step2}${step3}`;
  }

  function renderHybridFlow(ctx) {
    const s = efState.step;
    const done = L('مكتمل', 'Done');

    const step1 = s === 1 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">01</span>
              <h3>${L('التفويض الهجين (response_type=code id_token)', 'Hybrid Authorize (code id_token)')}</h3>
            </div>
            <p class="oidc-sub">${L('يعيد id_token فوري (يحتوي على c_hash) مع رمز تفويض code يُستبدل لاحقاً من الخادم.', 'Returns an immediate front-channel id_token (with c_hash) PLUS a code for back-channel /token exchange.')}</p>
          </div>
          <button type="button" class="ssk-btn ssk-btn-pri" data-ef-act="hyb-issue">${L('تفويض وإصدار code + id_token', 'Authorize & Issue code + id_token')}</button>
        </div>
        ${efState.frontIdToken ? renderJwtClaimsBlock(efState.frontIdToken, { code: efState.code, id_token: efState.frontIdToken }) : `<div class="oidc-empty-box">${L('اضغط الزر لإصدار code و id_token أمامي فوري.', 'Click above to receive front-channel id_token + code.')}</div>`}
      </section>
    ` : renderMinStep(1, '01', L('التفويض الهجين (code id_token)', 'Hybrid Authorize (code id_token)'), efState.code ? done : '', Boolean(efState.code));

    const step2 = s === 2 ? `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">02</span>
              <h3>${L('استبدال الرمز الخلفي (POST /token)', 'Back-Channel Exchange (POST /token)')}</h3>
            </div>
            <p class="oidc-sub">${L('استبدال code مع client_secret للحصول على access_token و refresh_token.', 'Exchange code + client_secret for access_token & refresh_token.')}</p>
          </div>
          <button type="button" class="ssk-btn ssk-btn-pri" data-ef-act="conf-exchange" ${!efState.code ? 'disabled' : ''}>${L('استبدال بالتوكنات', 'Exchange Code')}</button>
        </div>
        ${efState.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(efState.error)}</code></div>` : ''}
        ${efState.tokens ? renderJwtClaimsBlock(efState.tokens.id_token, efState.tokens) : `<div class="oidc-empty-box">${L('اضغط «استبدال بالتوكنات» لإكمال التدفق الهجين.', 'Click "Exchange Code" to complete the hybrid exchange.')}</div>`}
      </section>
    ` : renderMinStep(2, '02', L('استبدال الرمز الخلفي (POST /token)', 'Back-Channel Exchange (POST /token)'), efState.tokens ? done : '', Boolean(efState.tokens));

    const step3 = renderSharedUserInfoStep(s, 3, '03', ctx);
    return `${step1}${step2}${step3}`;
  }

  function renderSharedUserInfoStep(activeStep, num, badge, ctx) {
    const done = L('مكتمل', 'Done');
    const at = efState.tokens ? efState.tokens.access_token : '';
    if (activeStep !== num) {
      return renderMinStep(num, badge, L('بيانات المستخدم (GET /userinfo)', 'Query UserInfo (GET /userinfo)'), efState.userInfo ? done : '', Boolean(efState.userInfo));
    }
    return `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">${esc(badge)}</span>
              <h3>${L('بيانات المستخدم (GET /userinfo)', 'Query UserInfo (GET /userinfo)')}</h3>
            </div>
          </div>
          <button type="button" class="ssk-btn ssk-btn-pri ssk-btn-sm" data-ef-act="userinfo" ${!at ? 'disabled' : ''}>${L('استدعاء /userinfo', 'Call /userinfo')}</button>
        </div>
        ${efState.userInfo
          ? `<pre class="oidc-pre" dir="ltr"><code>${esc(JSON.stringify(efState.userInfo, null, 2))}</code></pre>`
          : `<div class="oidc-empty-box">${L('أكمل استبدال التوكن أولاً ثم استدعِ GET /userinfo.', 'Complete token issuance first, then call GET /userinfo.')}</div>`}
      </section>
    `;
  }

  function renderSharedRefreshStep(activeStep, num, badge) {
    const rt = efState.tokens ? efState.tokens.refresh_token : '';
    if (activeStep !== num) {
      return renderMinStep(num, badge, L('تدوير Refresh Token', 'Rotate Refresh Token'), efState.rotationCount > 0 ? `×${efState.rotationCount}` : '', efState.rotationCount > 0);
    }
    return `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">${esc(badge)}</span>
              <h3>${L('تدوير Refresh Token (POST /token)', 'Rotate Refresh Token (POST /token)')}</h3>
            </div>
          </div>
          <button type="button" class="ssk-btn ssk-btn-pri ssk-btn-sm" data-ef-act="refresh" ${!rt ? 'disabled' : ''}>${L('تدوير الآن', 'Rotate Now')}</button>
        </div>
        ${efState.error ? `<div class="oidc-error-box"><code dir="ltr">${esc(efState.error)}</code></div>` : ''}
        ${rt
          ? `<div class="oidc-kv-box"><div class="oidc-kv-head"><span>Active Refresh Token (×${efState.rotationCount})</span></div><div class="oidc-mono-val" dir="ltr">${esc(rt)}</div></div>`
          : `<div class="oidc-empty-box">${L('أكمل استبدال التوكن أولاً لتجربة تدوير Refresh Token.', 'Complete token exchange first to test refresh rotation.')}</div>`}
      </section>
    `;
  }

  function render(host, flowId, ctx) {
    if (efState.flowId !== flowId) {
      resetForFlow(flowId);
    }

    let body = '';
    if (flowId === 'code-confidential') body = renderConfidentialFlow(ctx);
    else if (flowId === 'client-credentials') body = renderClientCredentialsFlow(ctx);
    else if (flowId === 'device-code') body = renderDeviceFlow(ctx);
    else if (flowId === 'implicit') body = renderImplicitFlow(ctx);
    else if (flowId === 'hybrid') body = renderHybridFlow(ctx);

    host.innerHTML = body;

    host.querySelectorAll('[data-ef-bind]').forEach(el => {
      el.addEventListener('input', () => {
        efState[el.getAttribute('data-ef-bind')] = el.value;
      });
    });

    host.querySelectorAll('[data-ef-act]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const act = btn.getAttribute('data-ef-act');
        efState.error = '';
        try {
          if (act === 'step') {
            efState.step = parseInt(btn.getAttribute('data-step'), 10) || 1;
          } else if (act === 'reset') {
            resetForFlow(flowId);
          } else if (act === 'set-auth-method') {
            efState.authMethod = btn.getAttribute('data-val');
          } else if (act === 'conf-issue-code') {
            efState.code = ctx.virtualOp.issueConfidentialCode({
              clientId: efState.clientId,
              redirectUri: ctx.redirectUri,
              scope: efState.scope,
              nonce: efState.nonce,
              expectedSecret: efState.clientSecret
            });
            efState.step = 2;
          } else if (act === 'conf-exchange' || act === 'conf-wrong-secret') {
            const sentSecret = act === 'conf-wrong-secret' ? 'wrong_secret_xyz' : efState.clientSecret;
            efState.tokens = await ctx.virtualOp.exchangeConfidentialCode({
              code: efState.code,
              clientId: efState.clientId,
              clientSecret: sentSecret,
              redirectUri: ctx.redirectUri
            });
            efState.userInfo = ctx.virtualOp.getUserInfo(efState.tokens.access_token);
          } else if (act === 'm2m-mint' || act === 'm2m-wrong') {
            const sentSecret = act === 'm2m-wrong' ? 'wrong_secret_xyz' : efState.clientSecret;
            efState.tokens = await ctx.virtualOp.issueClientCredentialsToken({
              clientId: efState.clientId,
              clientSecret: sentSecret,
              expectedSecret: efState.clientSecret,
              scope: efState.m2mScope
            });
            efState.step = 2;
          } else if (act === 'dev-start') {
            efState.deviceResp = ctx.virtualOp.startDeviceAuthorization({
              clientId: efState.clientId,
              scope: efState.scope
            });
            efState.deviceDecision = '';
            efState.step = 2;
          } else if (act === 'dev-approve' || act === 'dev-deny') {
            const dec = act === 'dev-approve' ? 'approve' : 'deny';
            ctx.virtualOp.setDeviceDecision(efState.deviceResp.device_code, dec);
            efState.deviceDecision = dec;
            efState.step = 3;
          } else if (act === 'dev-poll') {
            efState.tokens = await ctx.virtualOp.pollDeviceToken({
              deviceCode: efState.deviceResp.device_code,
              clientId: efState.clientId
            });
            efState.userInfo = ctx.virtualOp.getUserInfo(efState.tokens.access_token);
          } else if (act === 'imp-issue') {
            efState.tokens = await ctx.virtualOp.issueImplicitTokens({
              clientId: efState.clientId,
              scope: 'openid profile email',
              nonce: efState.nonce
            });
            efState.userInfo = ctx.virtualOp.getUserInfo(efState.tokens.access_token);
            efState.step = 2;
          } else if (act === 'hyb-issue') {
            const res = await ctx.virtualOp.issueHybridFrontChannel({
              clientId: efState.clientId,
              redirectUri: ctx.redirectUri,
              scope: efState.scope,
              nonce: efState.nonce,
              expectedSecret: efState.clientSecret
            });
            efState.code = res.code;
            efState.frontIdToken = res.id_token;
            efState.step = 2;
          } else if (act === 'userinfo' && efState.tokens) {
            efState.userInfo = ctx.virtualOp.getUserInfo(efState.tokens.access_token);
          } else if (act === 'refresh' && efState.tokens && efState.tokens.refresh_token) {
            const prev = efState.tokens.refresh_token;
            efState.tokens = await ctx.virtualOp.rotateRefreshToken({
              refreshToken: prev,
              clientId: efState.clientId
            });
            efState.prevRefresh = prev;
            efState.rotationCount += 1;
          }
        } catch (err) {
          efState.error = err.message;
        }
        render(host, flowId, ctx);
      });
    });
  }

  global.OIDCExtraFlows = { render, resetForFlow };
})(window);
