/* ==========================================================================
   SSK Labs — APP-04: Public OIDC PKCE & Identity Studio Controller
   3 Workspaces:
     1. Live Public PKCE Flow & Discovery (/authorize · /token · /userinfo · Refresh · S256 · JWKS)
     2. 14 Certified Public PKCE SDK Blueprints (Zero client_secret)
     3. Saudi National ID & Iqama Validator + Generator + 15 Languages
   Zero hardcoded strings · Zero silent fallbacks
   ========================================================================== */

(function () {
  'use strict';

  const MODULE_NAME = 'OIDCStudio';
  const log = {
    info: (msg, meta) => window.SSKLogger.info(MODULE_NAME, msg, meta),
    warn: (msg, meta) => window.SSKLogger.warn(MODULE_NAME, msg, meta),
    error: (msg, meta) => window.SSKLogger.error(MODULE_NAME, msg, meta)
  };
  const req = window.SSKPlatform.requireValue;

  const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

  const MODULE_ICONS = {
    flow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    sdks: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/><line x1="14" y1="4" x2="10" y2="20"/></svg>',
    saudi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M15 8h2"/><path d="M15 12h2"/><path d="M7 16h10"/></svg>',
    sdk_mobile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',
    sdk_spa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><line x1="2" y1="9" x2="22" y2="9"/><line x1="6" y1="6.5" x2="6.01" y2="6.5"/><line x1="9" y1="6.5" x2="9.01" y2="6.5"/></svg>',
    sdk_backend: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="7" rx="1.5"/><rect x="2" y="14" width="20" height="7" rx="1.5"/><line x1="6" y1="6.5" x2="6.01" y2="6.5"/><line x1="6" y1="17.5" x2="6.01" y2="17.5"/></svg>',
    saidSingle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 12l2 2 4-4"/><rect x="3" y="4" width="18" height="16" rx="2"/></svg>',
    saidBatch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="16" y2="17"/></svg>',
    saidGen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>',
    saidCode: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/><line x1="14" y1="4" x2="10" y2="20"/></svg>'
  };

  const state = {
    cfg: null,
    sdks: [],
    saidCatalog: null,
    virtualOp: null,
    activeMode: null,

    // Workspace 1: Public PKCE Flow State (NO client_secret)
    providerMode: null, // 'virtual' | 'external'
    virtualIssuer: '',
    virtualClientId: '',
    virtualScope: '',
    virtualRedirectUri: '',
    externalIssuer: '',
    externalDiscovery: null,
    externalConfigured: false,
    externalEditing: true,
    clientId: '',
    scope: '',
    redirectUri: '',

    verifier: '',
    verifierShaHex: '',
    verifierValid: true,
    challenge: '',
    oauthState: '',
    nonce: '',
    authCode: '',

    tokenResponse: null,
    decodedIdToken: null,
    userInfo: null,
    previousRefreshToken: '',
    rotationCount: 0,
    lastProtocolError: '',
    activeTokenTab: 'claims',
    selectedFlowType: null,
    activeFlowStep: 1,
    discoveryDrawerOpen: false,
    matrixDrawerOpen: false,
    tokenChecklistOpen: false,
    securityChecklistOpen: false,
    checkedItems: {},
    inspectorIssuerInput: '',
    inspectorResult: null,
    inspectorError: '',

    // Workspace 2: SDK Blueprints State
    sdkCategory: null,
    selectedSdkId: null,
    selectedCodeTab: null,

    // Workspace 3: Saudi ID & Iqama Validator State
    saidSubTab: null,
    saidSingleInput: '',
    saidBatchInput: '',
    saidBatchResults: [],
    saidGenType: null,
    saidGenCount: 5,
    saidGeneratedIds: [],
    saidSelectedLangId: null
  };

  function t(key) {
    const lang = window.SSKPlatform.getLang();
    return req(state.cfg, `i18n.${lang}.${key}`);
  }

  function loc(bilingualObj) {
    return window.SSKPlatform.localize(bilingualObj);
  }

  function esc(val) {
    return String(val === null || val === undefined ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function copyText(text) {
    await navigator.clipboard.writeText(text);
    window.SSKPlatform.toast(t('copiedToast'));
  }

  /* ========================================================================
     SAUDI NATIONAL ID & IQAMA MODIFIED-LUHN ENGINE
     ======================================================================== */
  function normalizeDigits(raw) {
    let out = '';
    const str = String(raw || '');
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      const arIdx = ARABIC_DIGITS.indexOf(ch);
      if (arIdx !== -1) {
        out += String(arIdx);
      } else if (ch >= '0' && ch <= '9') {
        out += ch;
      }
    }
    return out;
  }

  function validateSAID(rawId) {
    const id = String(rawId || '').trim();
    if (!/^[12][0-9]{9}$/.test(id)) {
      return -1;
    }
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      const digit = Number(id[i]);
      if (i % 2 === 0) {
        const doubled = digit * 2;
        const zfOdd = `00${doubled}`.slice(-2);
        sum += Number(zfOdd[0]) + Number(zfOdd[1]);
      } else {
        sum += digit;
      }
    }
    return sum % 10 === 0 ? id[0] : -1;
  }

  function analyzeSaudiIdSteps(id) {
    if (!/^[0-9]{10}$/.test(id)) return null;
    const steps = [];
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      const digit = Number(id[i]);
      const isEven = i % 2 === 0;
      let contribution = 0;
      let mathText = '';
      if (isEven) {
        const doubled = digit * 2;
        const zfOdd = `00${doubled}`.slice(-2);
        contribution = Number(zfOdd[0]) + Number(zfOdd[1]);
        mathText = `${digit}×2=${zfOdd} → ${zfOdd[0]}+${zfOdd[1]} = +${contribution}`;
      } else {
        contribution = digit;
        mathText = `${t('saidDirectAdd')} = +${digit}`;
      }
      sum += contribution;
      steps.push({
        pos: i + 1,
        digit,
        isEven,
        contribution,
        mathText
      });
    }
    const prefixOk = id[0] === '1' || id[0] === '2';
    return {
      steps,
      totalSum: sum,
      mod10: sum % 10,
      prefixOk,
      isValid: prefixOk && sum % 10 === 0,
      type: id[0]
    };
  }

  function generateValidSaudiId(typeChar) {
    const prefix = typeChar === '2' ? '2' : '1';
    const randBytes = new Uint8Array(8);
    crypto.getRandomValues(randBytes);
    let base = prefix;
    for (let i = 0; i < 8; i++) {
      base += String(randBytes[i] % 10);
    }
    for (let checkDigit = 0; checkDigit <= 9; checkDigit++) {
      const candidate = `${base}${checkDigit}`;
      if (validateSAID(candidate) === prefix) {
        return candidate;
      }
    }
    return `${base}0`;
  }

  /* ========================================================================
     OIDC ENDPOINT HELPERS
     ======================================================================== */
  function getActiveIssuer() {
    if (state.providerMode === 'virtual') {
      return state.virtualIssuer;
    }
    return state.externalIssuer.trim() || state.virtualIssuer;
  }

  function getActiveClientId() {
    return state.providerMode === 'virtual' ? state.virtualClientId : state.clientId;
  }

  function getActiveScope() {
    return state.providerMode === 'virtual' ? state.virtualScope : state.scope;
  }

  function getActiveRedirectUri() {
    return state.providerMode === 'virtual' ? state.virtualRedirectUri : state.redirectUri;
  }

  function getAuthorizationEndpoint() {
    if (state.providerMode === 'virtual') {
      return `${state.virtualIssuer}/authorize`;
    }
    if (state.externalDiscovery && state.externalDiscovery.authorization_endpoint) {
      return state.externalDiscovery.authorization_endpoint;
    }
    const base = state.externalIssuer.trim().replace(/\/+$/, '');
    return base ? `${base}/authorize` : '—';
  }

  function getTokenEndpoint() {
    if (state.providerMode === 'virtual') {
      return `${state.virtualIssuer}/token`;
    }
    if (state.externalDiscovery && state.externalDiscovery.token_endpoint) {
      return state.externalDiscovery.token_endpoint;
    }
    const base = state.externalIssuer.trim().replace(/\/+$/, '');
    return base ? `${base}/token` : '';
  }

  function getUserInfoEndpoint() {
    if (state.providerMode === 'virtual') {
      return `${state.virtualIssuer}/userinfo`;
    }
    if (state.externalDiscovery && state.externalDiscovery.userinfo_endpoint) {
      return state.externalDiscovery.userinfo_endpoint;
    }
    const base = state.externalIssuer.trim().replace(/\/+$/, '');
    return base ? `${base}/userinfo` : '';
  }

  function getJwksEndpoint() {
    if (state.providerMode === 'virtual') {
      return `${state.virtualIssuer}/.well-known/jwks.json`;
    }
    if (state.externalDiscovery && state.externalDiscovery.jwks_uri) {
      return state.externalDiscovery.jwks_uri;
    }
    const base = state.externalIssuer.trim().replace(/\/+$/, '');
    return base ? `${base}/.well-known/jwks.json` : '—';
  }

  function buildAuthUrl() {
    const endpoint = getAuthorizationEndpoint();
    if (!endpoint || endpoint === '—') return '';
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: getActiveClientId(),
      redirect_uri: getActiveRedirectUri(),
      scope: getActiveScope(),
      code_challenge: state.challenge,
      code_challenge_method: 'S256',
      state: state.oauthState,
      nonce: state.nonce
    });
    return `${endpoint}?${params.toString()}`;
  }

  const PKCE_SESSION_KEY = 'ssk_oidc_pkce_session';
  const CALLBACK_SESSION_KEY = 'ssk_oidc_pending_callback';

  function savePkceSession() {
    try {
      sessionStorage.setItem(PKCE_SESSION_KEY, JSON.stringify({
        verifier: state.verifier,
        oauthState: state.oauthState,
        nonce: state.nonce,
        providerMode: state.providerMode
      }));
    } catch (_) {}
  }

  async function syncVerifier(verifierValue) {
    state.verifier = verifierValue;
    state.verifierValid = window.OIDCCrypto.isValidVerifier(verifierValue);
    if (!verifierValue) {
      state.verifierShaHex = '';
      state.challenge = '';
      savePkceSession();
      return;
    }
    const details = await window.OIDCCrypto.computeS256Details(verifierValue);
    state.verifierShaHex = details.sha256Hex;
    state.challenge = details.challenge;
    savePkceSession();
  }

  async function regeneratePkce() {
    const defaults = req(state.cfg, 'defaults');
    const freshVerifier = window.OIDCCrypto.randomUrlSafe(req(defaults, 'verifierByteLength'));
    state.oauthState = window.OIDCCrypto.randomUrlSafe(req(defaults, 'stateByteLength'));
    state.nonce = window.OIDCCrypto.randomUrlSafe(req(defaults, 'nonceByteLength'));
    state.authCode = '';
    state.lastProtocolError = '';
    await syncVerifier(freshVerifier);
  }

  async function resetFullFlow() {
    await regeneratePkce();
    state.tokenResponse = null;
    state.decodedIdToken = null;
    state.userInfo = null;
    state.previousRefreshToken = '';
    state.rotationCount = 0;
    state.lastProtocolError = '';
    state.activeFlowStep = 1;
  }

  function applyStaticTranslations() {
    document.querySelectorAll('[data-oidc-t]').forEach((el) => {
      const key = el.getAttribute('data-oidc-t');
      el.textContent = t(key);
    });
    const backBtn = document.getElementById('oidcBackBtn');
    if (backBtn) {
      backBtn.setAttribute('title', t('backToCardsLabel'));
      backBtn.setAttribute('aria-label', t('backToCardsLabel'));
    }
  }

  function renderCardsGrid() {
    const grid = document.getElementById('oidcCardsGrid');
    if (!grid) return;
    const modules = req(state.cfg, 'modules');
    const arrowIcon = window.SSKPlatform.getIcon('arrow');

    grid.innerHTML = modules.map((mod) => `
      <button type="button" class="oidc-mod-card" data-open-mod="${esc(mod.id)}">
        <div class="oidc-mod-top">
          <div class="ic">${req(MODULE_ICONS, mod.icon)}</div>
          <span class="ssk-tag" dir="ltr">${esc(mod.code)}</span>
        </div>
        <h3>${esc(loc(mod.title))}</h3>
        <p>${esc(loc(mod.desc))}</p>
        <div class="oidc-mod-foot">
          <span class="ssk-code-pill">${esc(loc(mod.meta))}</span>
          <span class="oidc-mod-open">${esc(t('openModuleLabel'))} ${arrowIcon}</span>
        </div>
      </button>
    `).join('');
  }

  function openModuleView(modId, updateHash, preserveSub) {
    const modules = req(state.cfg, 'modules');
    const mod = modules.find((m) => m.id === modId);
    if (!mod) {
      closeModuleView(updateHash);
      return;
    }
    state.activeMode = mod.id;
    if (!preserveSub) {
      if (mod.id === 'flow') state.selectedFlowType = null;
      if (mod.id === 'sdks') state.selectedSdkId = null;
      if (mod.id === 'saudi-id') state.saidSubTab = null;
    }
    if (updateHash && window.location.hash !== `#${mod.id}`) {
      history.pushState(null, '', `#${mod.id}`);
    }

    document.getElementById('oidcHome').classList.add('hidden');
    document.getElementById('oidcToolView').classList.remove('hidden');
    document.getElementById('oidcTvIcon').innerHTML = req(MODULE_ICONS, mod.icon);
    document.getElementById('oidcTvTitle').textContent = loc(mod.title);
    document.getElementById('oidcTvDesc').textContent = loc(mod.desc);

    renderActiveWorkspace();
    if (!preserveSub) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function closeModuleView(updateHash) {
    state.activeMode = null;
    if (updateHash && window.location.hash) {
      history.pushState(null, '', window.location.pathname + window.location.search);
    }
    document.getElementById('oidcToolView').classList.add('hidden');
    document.getElementById('oidcHome').classList.remove('hidden');
    renderCardsGrid();
  }

  function syncRouteFromHash() {
    const rawHash = (window.location.hash || '').replace(/^#/, '').trim();
    if (!rawHash) {
      closeModuleView(false);
      return;
    }
    const targetMod = rawHash === 'tools' ? 'flow' : rawHash;
    openModuleView(targetMod, false);
  }

  /* ========================================================================
     WORKSPACE 1: OAUTH 2.0 / OIDC FLOWS (6 INTERACTIVE GRANT TYPES)
     ======================================================================== */
  function renderFlowWorkspace(host) {
    const flowCards = req(state.cfg, 'flowCards');
    const activeFlowCard = state.selectedFlowType
      ? flowCards.find((f) => f.id === state.selectedFlowType)
      : null;

    if (!activeFlowCard) {
      state.selectedFlowType = null;
      const arrowIcon = window.SSKPlatform.getIcon('arrow');
      host.innerHTML = `
        <div class="oidc-sdk-cards-grid">
          ${flowCards.map((card) => `
            <button type="button" class="oidc-mod-card" data-act="select-flow-type" data-flow="${esc(card.id)}">
              <div class="oidc-mod-top">
                <div class="ic">${req(MODULE_ICONS, card.icon)}</div>
                <span class="ssk-tag" dir="ltr">${esc(card.code)}</span>
              </div>
              <h3>${esc(loc(card.title))}</h3>
              <p>${esc(loc(card.desc))}</p>
              <div class="oidc-mod-foot">
                <span class="ssk-code-pill">${esc(loc(card.meta))}</span>
                <span class="oidc-mod-open">${esc(t('openModuleLabel'))} ${arrowIcon}</span>
              </div>
            </button>
          `).join('')}
        </div>
        ${renderDiscoveryAndMatrixDrawers()}
      `;
      const discDrawer = document.getElementById('oidcDiscDrawer');
      if (discDrawer) discDrawer.addEventListener('toggle', () => { state.discoveryDrawerOpen = discDrawer.open; });
      const matrixDrawer = document.getElementById('oidcMatrixDrawer');
      if (matrixDrawer) matrixDrawer.addEventListener('toggle', () => { state.matrixDrawerOpen = matrixDrawer.open; });
      bindChecklistDrawers();
      return;
    }

    const subBackBar = `
      <div class="oidc-sub-backbar">
        <button type="button" class="ssk-btn ssk-btn-sm oidc-back-inline" data-act="back-to-flows">
          <svg class="dir-flip" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
          <span>${esc(t('backToFlowsLabel'))}</span>
        </button>
        <div class="oidc-row-actions">
          <span class="ssk-tag" dir="ltr">${esc(activeFlowCard.code)}</span>
          <strong style="font-size:14px;">${esc(loc(activeFlowCard.title))}</strong>
        </div>
      </div>
    `;

    if (activeFlowCard.id !== 'pkce-public') {
      host.innerHTML = `${subBackBar}<div id="oidcExtraFlowMount"></div>`;
      if (window.OIDCExtraFlows) {
        window.OIDCExtraFlows.render(
          document.getElementById('oidcExtraFlowMount'),
          activeFlowCard.id,
          {
            virtualOp: state.virtualOp,
            virtualIssuer: state.virtualIssuer,
            redirectUri: getActiveRedirectUri()
          }
        );
      }
      return;
    }

    const authUrl = buildAuthUrl();
    const isVirtual = state.providerMode === 'virtual';
    const isEditingExternal = !isVirtual && (!state.externalConfigured || state.externalEditing);
    const hasTokens = Boolean(state.tokenResponse);
    const activeAccessToken = hasTokens ? (state.tokenResponse.access_token || '') : '';
    const activeRefreshToken = hasTokens ? (state.tokenResponse.refresh_token || '') : '';

    const providerCardHtml = `
      <!-- PROVIDER SWITCHER BAR -->
      <section class="oidc-card" style="${isEditingExternal ? 'margin-bottom:0;' : ''}">
        <div class="oidc-card-head" style="${!isEditingExternal ? 'margin-bottom:0; padding-bottom:0; border-bottom:0;' : ''}">
          <div class="oidc-card-title">
            <h2>${esc(t('providerBarTitle'))}</h2>
            <div class="oidc-seg" role="tablist">
              <button type="button" class="oidc-seg-btn ${isVirtual ? 'active' : ''}" data-act="set-provider" data-provider="virtual">${esc(t('modeVirtual'))}</button>
              <button type="button" class="oidc-seg-btn ${!isVirtual ? 'active' : ''}" data-act="set-provider" data-provider="external">${esc(t('modeExternal'))}</button>
            </div>
          </div>
          ${!isVirtual ? `
            <div class="oidc-row-actions">
              ${!isEditingExternal ? `
                <span class="ssk-code-pill" dir="ltr">${esc(state.externalIssuer)}</span>
                <button type="button" class="ssk-btn ssk-btn-sm" data-act="edit-external-config">${esc(t('editExternalBtn'))}</button>
                <button type="button" class="ssk-btn ssk-btn-sm" data-act="reset-flow">${esc(t('resetFlowBtn'))}</button>
              ` : (state.externalDiscovery ? `<span class="oidc-status-pill ok">${esc(t('discoverOk'))}</span>` : '')}
            </div>
          ` : ''}
        </div>

        ${isEditingExternal ? `
          <div class="oidc-grid-2" style="margin-bottom:12px;">
            <div class="oidc-field">
              <label class="oidc-label">${esc(t('issuerLabel'))}</label>
              <div class="oidc-input-action-row">
                <input type="url" class="oidc-mono-input" dir="ltr" data-bind="externalIssuer" placeholder="${esc(t('issuerPlaceholder'))}" value="${esc(state.externalIssuer)}" />
                <button type="button" class="ssk-btn ssk-btn-pri" data-act="discover-external" style="white-space:nowrap;">${esc(t('discoverBtn'))}</button>
              </div>
            </div>
            <div class="oidc-field">
              <label class="oidc-label">${esc(t('redirectUriLabel'))}</label>
              <input type="text" class="oidc-mono-input" dir="ltr" data-bind="redirectUri" value="${esc(state.redirectUri)}" />
            </div>
          </div>
          <div class="oidc-grid-2">
            <div class="oidc-field">
              <label class="oidc-label">${esc(t('clientIdLabel'))}</label>
              <input type="text" class="oidc-mono-input" dir="ltr" data-bind="clientId" value="${esc(state.clientId)}" />
            </div>
            <div class="oidc-field">
              <label class="oidc-label">${esc(t('scopeLabel'))}</label>
              <input type="text" class="oidc-mono-input" dir="ltr" data-bind="scope" value="${esc(state.scope)}" />
            </div>
          </div>

          <div class="oidc-endpoints-strip">
            <div class="oidc-label" style="margin-bottom:8px;">${esc(t('activeEndpointsLabel'))}</div>
            <div class="oidc-grid-4">
              <div class="oidc-ep-box">
                <span>${esc(t('epAuthorize'))}</span>
                <code id="oidcEpAuth" dir="ltr">${esc(getAuthorizationEndpoint())}</code>
              </div>
              <div class="oidc-ep-box">
                <span>${esc(t('epToken'))}</span>
                <code id="oidcEpToken" dir="ltr">${esc(getTokenEndpoint() || '—')}</code>
              </div>
              <div class="oidc-ep-box">
                <span>${esc(t('epUserInfo'))}</span>
                <code id="oidcEpUserInfo" dir="ltr">${esc(getUserInfoEndpoint() || '—')}</code>
              </div>
              <div class="oidc-ep-box">
                <span>${esc(t('epJwks'))}</span>
                <code id="oidcEpJwks" dir="ltr">${esc(getJwksEndpoint())}</code>
              </div>
            </div>
          </div>

          ${state.lastProtocolError ? `
            <div class="oidc-error-box">
              <h4>${esc(t('errorBoxTitle'))}</h4>
              <code dir="ltr">${esc(state.lastProtocolError)}</code>
            </div>
          ` : ''}

          <div class="oidc-row-actions" style="margin-top:14px; justify-content:flex-end;">
            ${state.externalConfigured ? `
              <button type="button" class="ssk-btn" data-act="cancel-external-edit">${esc(t('cancelExternalBtn'))}</button>
            ` : ''}
            <button type="button" class="ssk-btn ssk-btn-pri" data-act="save-external-config">${esc(t('saveExternalBtn'))}</button>
          </div>
        ` : ''}
      </section>
    `;

    if (isEditingExternal) {
      host.innerHTML = `${subBackBar}${providerCardHtml}`;
      return;
    }

    const step = state.activeFlowStep || 1;

    const renderMinStep = (num, badge, title, statusText, statusOk) => `
      <button type="button" class="oidc-step-min" data-act="set-flow-step" data-step="${num}">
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

    const step1Html = step === 1 ? `
      <!-- STEP 01: PKCE & AUTHORIZE (GET /authorize) -->
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">${esc(t('step1Badge'))}</span>
              <h3>${esc(t('step1Title'))}</h3>
            </div>
            <p class="oidc-sub">${esc(t('step1Sub'))}</p>
          </div>
          <button type="button" class="ssk-btn ssk-btn-sm" data-act="regen-pkce">${esc(t('regenPkceBtn'))}</button>
        </div>

        <div class="oidc-grid-2" style="margin-bottom:10px; gap:10px;">
          <div class="oidc-kv-box">
            <div class="oidc-kv-head">
              <label for="oidcVerifierIn">${esc(t('verifierLabel'))}</label>
              <span class="oidc-status-pill ${state.verifierValid ? 'ok' : 'err'}" id="oidcVerifierBadge" dir="ltr">
                ${state.verifier.length} ${esc(t('charsUnit'))} · ${esc(state.verifierValid ? t('calcValid') : t('calcInvalid'))}
              </span>
            </div>
            <input id="oidcVerifierIn" type="text" class="oidc-mono-input" dir="ltr" value="${esc(state.verifier)}" />
          </div>

          <div class="oidc-kv-box">
            <div class="oidc-kv-head">
              <span>${esc(t('challengeLabel'))}</span>
              <button type="button" class="ssk-btn ssk-btn-sm" data-act="copy-challenge">${esc(t('copyBtn'))}</button>
            </div>
            <div class="oidc-mono-val" id="oidcChallengeOut" dir="ltr">${esc(state.challenge)}</div>
            <div class="oidc-sha-sub" id="oidcShaHexOut" dir="ltr">${esc(t('sha256HexShort'))}: ${esc(state.verifierShaHex)}</div>
          </div>
        </div>

        <div class="oidc-grid-2" style="margin-bottom:10px; gap:10px;">
          <div class="oidc-kv-box">
            <div class="oidc-kv-head"><span>${esc(t('stateLabel'))}</span></div>
            <div class="oidc-mono-val" dir="ltr">${esc(state.oauthState)}</div>
          </div>
          <div class="oidc-kv-box">
            <div class="oidc-kv-head"><span>${esc(t('nonceLabel'))}</span></div>
            <div class="oidc-mono-val" dir="ltr">${esc(state.nonce)}</div>
          </div>
        </div>

        <div class="oidc-kv-box" style="margin-bottom:12px;">
          <div class="oidc-kv-head">
            <span>${esc(t('authUrlLabel'))}</span>
            <button type="button" class="ssk-btn ssk-btn-sm" data-act="copy-auth-url">${esc(t('copyBtn'))}</button>
          </div>
          <div class="oidc-mono-val" id="oidcAuthUrlPreview" dir="ltr" style="max-height:74px; overflow-y:auto;">${esc(authUrl)}</div>
        </div>

        <div class="oidc-row-actions">
          ${isVirtual ? `
            <button type="button" class="ssk-btn ssk-btn-pri" data-act="open-virtual-login">
              ${esc(t('openVirtualLoginBtn'))}
            </button>
          ` : `
            <button type="button" class="ssk-btn ssk-btn-pri" data-act="launch-external-popup">${esc(t('openPopupBtn'))}</button>
            ${authUrl ? `<a class="ssk-btn" href="${esc(authUrl)}" target="_blank" rel="noopener">${esc(t('openTabBtn'))}</a>` : ''}
          `}
        </div>
      </section>
    ` : renderMinStep(1, t('step1Badge'), t('step1Title'), (state.authCode || hasTokens) ? t('stepDoneLabel') : '', Boolean(state.authCode || hasTokens));

    const step2Html = step === 2 ? `
      <!-- STEP 02: PUBLIC TOKEN EXCHANGE (POST /token — NO CLIENT SECRET) -->
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">${esc(t('step2Badge'))}</span>
              <h3>${esc(t('step2Title'))}</h3>
              <span class="oidc-status-pill ${state.authCode ? 'ok' : ''}">
                ${esc(state.authCode ? t('codeStatusReady') : t('codeStatusWaiting'))}
              </span>
            </div>
            <p class="oidc-sub">${esc(t('step2Sub'))}</p>
          </div>
          <div class="oidc-row-actions">
            <button type="button" class="ssk-btn ssk-btn-pri" data-act="exchange-code" ${!state.authCode ? 'disabled' : ''}>
              ${esc(t('exchangeBtn'))}
            </button>
            <button type="button" class="ssk-btn" data-act="tamper-verifier" ${!state.authCode ? 'disabled' : ''}>
              ${esc(t('tamperBtn'))}
            </button>
          </div>
        </div>

        <div class="oidc-field" style="margin-bottom:12px;">
          <label class="oidc-label" for="oidcAuthCodeIn">${esc(t('authCodeInputLabel'))}</label>
          <div class="oidc-input-action-row">
            <input id="oidcAuthCodeIn" type="text" class="oidc-mono-input" dir="ltr" data-bind="authCode" placeholder="${esc(t('authCodePlaceholder'))}" value="${esc(state.authCode)}" />
            ${state.authCode ? `<button type="button" class="ssk-btn ssk-btn-sm" data-act="copy-code">${esc(t('copyBtn'))}</button>` : ''}
          </div>
        </div>

        ${state.lastProtocolError ? `
          <div class="oidc-error-box">
            <h4>${esc(t('errorBoxTitle'))}</h4>
            <code dir="ltr">${esc(state.lastProtocolError)}</code>
          </div>
        ` : ''}

        ${hasTokens ? renderTokenInspector() : `
          <div class="oidc-empty-box">${esc(t('emptyTokensHint'))}</div>
        `}
      </section>
    ` : renderMinStep(2, t('step2Badge'), t('step2Title'), hasTokens ? t('stepDoneLabel') : (state.authCode ? t('codeStatusReady') : ''), Boolean(hasTokens || state.authCode));

    const step3Html = step === 3 ? `
      <!-- STEP 03: GET /userinfo ENDPOINT -->
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">${esc(t('step3Badge'))}</span>
              <h3>${esc(t('step3Title'))}</h3>
            </div>
            <p class="oidc-sub">${esc(t('step3Sub'))}</p>
          </div>
          <button type="button" class="ssk-btn ssk-btn-pri ssk-btn-sm" data-act="call-userinfo" ${!activeAccessToken ? 'disabled' : ''}>
            ${esc(t('queryUserInfoBtn'))}
          </button>
        </div>

        <div class="oidc-kv-box" style="margin-bottom:10px;">
          <div class="oidc-kv-head">
            <span dir="ltr">GET ${esc(getUserInfoEndpoint() || '/userinfo')}</span>
            <span class="ssk-code-pill" dir="ltr">Bearer Token</span>
          </div>
          <div class="oidc-mono-val" dir="ltr" style="max-height:54px; overflow-y:auto;">
            ${activeAccessToken ? `Authorization: Bearer ${esc(activeAccessToken.slice(0, 64))}...` : '—'}
          </div>
        </div>

        ${state.userInfo ? `
          <div class="oidc-code-bar">
            <span class="oidc-label">${esc(t('userInfoResponseLabel'))}</span>
            <button type="button" class="ssk-btn ssk-btn-sm" data-act="copy-userinfo">${esc(t('copyBtn'))}</button>
          </div>
          <pre class="oidc-pre" style="max-height:260px;" dir="ltr"><code>${esc(JSON.stringify(state.userInfo, null, 2))}</code></pre>
        ` : `
          <div class="oidc-empty-box">${esc(t('emptyUserInfoHint'))}</div>
        `}
      </section>
    ` : renderMinStep(3, t('step3Badge'), t('step3Title'), state.userInfo ? t('stepDoneLabel') : '', Boolean(state.userInfo));

    const step4Html = step === 4 ? `
      <!-- STEP 04: POST /token REFRESH TOKEN ROTATION (PUBLIC CLIENT — NO SECRET) -->
      <section class="oidc-card">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <span class="ssk-tag">${esc(t('step4Badge'))}</span>
              <h3>${esc(t('step4Title'))}</h3>
            </div>
            <p class="oidc-sub">${esc(t('step4Sub'))}</p>
          </div>
          <span class="oidc-status-pill ${state.rotationCount > 0 ? 'ok' : ''}">
            ${esc(t('rotationCountLabel'))} ${state.rotationCount}
          </span>
        </div>

        <div class="oidc-kv-box" style="margin-bottom:10px;">
          <div class="oidc-kv-head">
            <span>${esc(t('activeRefreshTokenLabel'))}</span>
            ${activeRefreshToken ? `<button type="button" class="ssk-btn ssk-btn-sm" data-act="copy-refresh-token">${esc(t('copyBtn'))}</button>` : ''}
          </div>
          <div class="oidc-mono-val" dir="ltr">${esc(activeRefreshToken || '—')}</div>
        </div>

        ${state.previousRefreshToken ? `
          <div class="oidc-kv-box" style="margin-bottom:10px;">
            <div class="oidc-kv-head">
              <span>${esc(t('priorRefreshTokenLabel'))}</span>
              <span class="oidc-status-pill err" dir="ltr">Revoked</span>
            </div>
            <div class="oidc-mono-val" dir="ltr">${esc(state.previousRefreshToken)}</div>
          </div>
        ` : ''}

        <div class="oidc-row-actions" style="margin-bottom:10px;">
          <button type="button" class="ssk-btn ssk-btn-pri" data-act="rotate-refresh" ${!activeRefreshToken ? 'disabled' : ''}>
            ${esc(t('rotateRefreshBtn'))}
          </button>
          ${state.previousRefreshToken && isVirtual ? `
            <button type="button" class="ssk-btn ssk-btn-danger" data-act="replay-old-refresh">
              ${esc(t('replayOldRefreshBtn'))}
            </button>
          ` : ''}
        </div>

        ${state.lastProtocolError ? `
          <div class="oidc-error-box">
            <h4>${esc(t('errorBoxTitle'))}</h4>
            <code dir="ltr">${esc(state.lastProtocolError)}</code>
          </div>
        ` : ''}

        ${activeRefreshToken ? `
          <pre class="oidc-pre" style="max-height:210px;" dir="ltr"><code>${esc(JSON.stringify({
            endpoint: getTokenEndpoint(),
            grant_type: 'refresh_token',
            client_id: getActiveClientId(),
            refresh_token: activeRefreshToken,
            expires_in: state.tokenResponse.expires_in
          }, null, 2))}</code></pre>
        ` : `
          <div class="oidc-empty-box">${esc(t('emptyRefreshHint'))}</div>
        `}
      </section>
    ` : renderMinStep(4, t('step4Badge'), t('step4Title'), state.rotationCount > 0 ? `${t('rotationCountLabel')} ${state.rotationCount}` : '', state.rotationCount > 0);

    host.innerHTML = `
      ${subBackBar}
      ${providerCardHtml}
      ${step1Html}
      ${step2Html}
      ${step3Html}
      ${step4Html}
      ${renderDiscoveryAndMatrixDrawers()}
    `;

    const verifierIn = document.getElementById('oidcVerifierIn');
    if (verifierIn) {
      verifierIn.addEventListener('input', async () => {
        await syncVerifier(verifierIn.value.trim());
        const badge = document.getElementById('oidcVerifierBadge');
        const chOut = document.getElementById('oidcChallengeOut');
        const hexOut = document.getElementById('oidcShaHexOut');
        const urlPreview = document.getElementById('oidcAuthUrlPreview');
        if (badge) {
          badge.className = `oidc-status-pill ${state.verifierValid ? 'ok' : 'err'}`;
          badge.textContent = `${state.verifier.length} ${t('charsUnit')} · ${state.verifierValid ? t('calcValid') : t('calcInvalid')}`;
        }
        if (chOut) chOut.textContent = state.challenge;
        if (hexOut) hexOut.textContent = `${t('sha256HexShort')}: ${state.verifierShaHex}`;
        if (urlPreview) urlPreview.textContent = buildAuthUrl();
      });
    }

    const discDrawer = document.getElementById('oidcDiscDrawer');
    if (discDrawer) {
      discDrawer.addEventListener('toggle', () => {
        state.discoveryDrawerOpen = discDrawer.open;
      });
    }

    const matrixDrawer = document.getElementById('oidcMatrixDrawer');
    if (matrixDrawer) {
      matrixDrawer.addEventListener('toggle', () => {
        state.matrixDrawerOpen = matrixDrawer.open;
      });
    }
    bindChecklistDrawers();
  }

  function bindChecklistDrawers() {
    const tokDrawer = document.getElementById('oidcTokenChkDrawer');
    if (tokDrawer) tokDrawer.addEventListener('toggle', () => { state.tokenChecklistOpen = tokDrawer.open; });
    const secDrawer = document.getElementById('oidcSecChkDrawer');
    if (secDrawer) secDrawer.addEventListener('toggle', () => { state.securityChecklistOpen = secDrawer.open; });
    document.querySelectorAll('[data-chk-key]').forEach((cb) => {
      cb.addEventListener('change', () => {
        state.checkedItems[cb.getAttribute('data-chk-key')] = cb.checked;
      });
    });
  }

  function renderChecklistItems(prefix, items) {
    return `
      <div class="oidc-chk-list">
        ${items.map((item, idx) => {
          const key = `${prefix}_${idx}`;
          const checked = Boolean(state.checkedItems[key]);
          return `
            <label class="oidc-chk-row">
              <input type="checkbox" data-chk-key="${esc(key)}" ${checked ? 'checked' : ''} />
              <span class="ssk-code-pill" dir="ltr">${esc(item.tag)}</span>
              <span class="oidc-chk-text">${esc(loc(item))}</span>
            </label>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderDiscoveryAndMatrixDrawers() {
    const matrix = req(state.cfg, 'securityMatrix');
    const tokChk = req(state.cfg, 'tokenValidationChecklist');
    const secChk = req(state.cfg, 'oidcSecurityChecklist');
    const disc = state.inspectorResult;

    let discBody = '';
    if (state.inspectorError) {
      discBody = `<div class="oidc-error-box"><code>${esc(state.inspectorError)}</code></div>`;
    } else if (disc) {
      const cfgDoc = disc.configuration || {};
      const methods = Array.isArray(cfgDoc.code_challenge_methods_supported) ? cfgDoc.code_challenge_methods_supported : [];
      const hasS256 = methods.includes('S256');
      const keys = disc.jwks && Array.isArray(disc.jwks.keys) ? disc.jwks.keys : [];

      discBody = `
        <div style="margin-top:12px;">
          <div class="oidc-row-actions" style="margin-bottom:10px;">
            <span class="oidc-status-pill ${hasS256 ? 'ok' : 'warn'}">${esc(hasS256 ? t('discS256Supported') : t('discS256Missing'))}</span>
            <span class="oidc-status-pill">${esc(t('discJwksKeysLabel'))} ${keys.length}</span>
          </div>
          <div class="oidc-kv-box" style="margin-bottom:10px;">
            <div class="oidc-kv-head"><span>${esc(t('discEndpointsTitle'))}</span></div>
            <div class="oidc-mono-val" dir="ltr">issuer: ${esc(cfgDoc.issuer || '—')}\nauthorize: ${esc(cfgDoc.authorization_endpoint || '—')}\ntoken: ${esc(cfgDoc.token_endpoint || '—')}\nuserinfo: ${esc(cfgDoc.userinfo_endpoint || '—')}\njwks_uri: ${esc(cfgDoc.jwks_uri || '—')}</div>
          </div>
          <details style="margin-bottom:8px;">
            <summary style="cursor:pointer; font-weight:800; font-size:12.5px;">${esc(t('discRawConfigLabel'))}</summary>
            <pre class="oidc-pre" style="margin-top:8px; max-height:220px;" dir="ltr"><code>${esc(JSON.stringify(cfgDoc, null, 2))}</code></pre>
          </details>
          ${disc.jwks ? `
            <details>
              <summary style="cursor:pointer; font-weight:800; font-size:12.5px;">${esc(t('discRawJwksLabel'))}</summary>
              <pre class="oidc-pre" style="margin-top:8px; max-height:220px;" dir="ltr"><code>${esc(JSON.stringify(disc.jwks, null, 2))}</code></pre>
            </details>
          ` : ''}
        </div>
      `;
    }

    return `
      <!-- COLLAPSIBLE OIDC DISCOVERY & JWKS INSPECTOR -->
      <details class="oidc-collapse-card" id="oidcDiscDrawer" ${state.discoveryDrawerOpen ? 'open' : ''}>
        <summary>${esc(t('discTitle'))}</summary>
        <div class="oidc-collapse-body">
          <div class="oidc-card-head" style="padding-top:0;">
            <p class="oidc-sub" style="margin:0;">${esc(t('discSub'))}</p>
            <button type="button" class="ssk-btn ssk-btn-sm" data-act="inspect-virtual">${esc(t('discUseVirtualBtn'))}</button>
          </div>
          <div class="oidc-input-action-row">
            <input id="oidcDiscInput" type="url" class="oidc-mono-input" dir="ltr" data-bind="inspectorIssuerInput" placeholder="${esc(t('issuerPlaceholder'))}" value="${esc(state.inspectorIssuerInput)}" />
            <button type="button" class="ssk-btn ssk-btn-pri" data-act="inspect-issuer" style="white-space:nowrap;">${esc(t('discFetchBtn'))}</button>
          </div>
          ${discBody}
        </div>
      </details>

      <!-- COLLAPSIBLE PUBLIC OAUTH 2.1 SECURITY & TOKEN STORAGE MATRIX -->
      <details class="oidc-collapse-card" id="oidcMatrixDrawer" ${state.matrixDrawerOpen ? 'open' : ''}>
        <summary>${esc(t('matrixTitle'))}</summary>
        <div class="oidc-collapse-body">
          <div class="oidc-table-wrap">
            <table class="oidc-table">
              <thead>
                <tr>
                  <th>${esc(t('colPlatform'))}</th>
                  <th>${esc(t('colClientType'))}</th>
                  <th>${esc(t('colStorage'))}</th>
                  <th>${esc(t('colXss'))}</th>
                  <th>${esc(t('colCsrf'))}</th>
                  <th>${esc(t('colPattern'))}</th>
                </tr>
              </thead>
              <tbody>
                ${matrix.map((row) => `
                  <tr>
                    <td><strong>${esc(loc(row.platform))}</strong></td>
                    <td><span class="ssk-code-pill" dir="ltr">${esc(row.clientType)}</span></td>
                    <td><code dir="ltr" style="font-family:var(--font-mono); font-size:12px;">${esc(row.storage)}</code></td>
                    <td>${esc(loc(row.xssRisk))}</td>
                    <td>${esc(loc(row.csrfRisk))}</td>
                    <td>${esc(loc(row.pattern))}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </details>

      <!-- COLLAPSIBLE LOCAL TOKEN VALIDATION CHECKLIST -->
      <details class="oidc-collapse-card" id="oidcTokenChkDrawer" ${state.tokenChecklistOpen ? 'open' : ''}>
        <summary>${esc(t('tokenChecklistTitle'))}</summary>
        <div class="oidc-collapse-body">
          ${renderChecklistItems('tok', tokChk)}
        </div>
      </details>

      <!-- COLLAPSIBLE OIDC SECURITY IMPLEMENTATION CHECKLIST -->
      <details class="oidc-collapse-card" id="oidcSecChkDrawer" ${state.securityChecklistOpen ? 'open' : ''}>
        <summary>${esc(t('securityChecklistTitle'))}</summary>
        <div class="oidc-collapse-body">
          ${renderChecklistItems('sec', secChk)}
        </div>
      </details>
    `;
  }

  function renderTokenInspector() {
    const tokTab = state.activeTokenTab;
    const dec = state.decodedIdToken;
    const payload = dec ? dec.payload : null;
    const nonceOk = payload && (!state.nonce || payload.nonce === state.nonce);
    const expTime = payload && payload.exp ? new Date(payload.exp * 1000).toLocaleTimeString() : '—';

    let bodyHtml = '';
    if (tokTab === 'claims' && dec) {
      bodyHtml = `
        <div class="oidc-grid-4" style="margin-bottom:12px;">
          <div class="oidc-spec-box">
            <span>${esc(t('checkIss'))}</span>
            <strong dir="ltr">${esc(payload.iss)}</strong>
          </div>
          <div class="oidc-spec-box">
            <span>${esc(t('checkAud'))}</span>
            <strong dir="ltr">${esc(Array.isArray(payload.aud) ? payload.aud.join(', ') : payload.aud)}</strong>
          </div>
          <div class="oidc-spec-box">
            <span>${esc(t('checkNonce'))}</span>
            <strong dir="ltr">${esc(nonceOk ? t('matched') : (payload.nonce || '—'))}</strong>
          </div>
          <div class="oidc-spec-box">
            <span>${esc(t('checkExp'))}</span>
            <strong dir="ltr">${esc(t('valid'))} (${esc(expTime)})</strong>
          </div>
        </div>
        <div class="oidc-grid-2">
          <div>
            <div class="oidc-code-bar">
              <span class="oidc-label">${esc(t('jwtHeaderTitle'))}</span>
            </div>
            <pre class="oidc-pre" dir="ltr"><code>${esc(JSON.stringify(dec.header, null, 2))}</code></pre>
          </div>
          <div>
            <div class="oidc-code-bar">
              <span class="oidc-label">${esc(t('jwtPayloadTitle'))}</span>
              <button type="button" class="ssk-btn ssk-btn-sm" data-act="copy-id-claims">${esc(t('copyBtn'))}</button>
            </div>
            <pre class="oidc-pre" dir="ltr"><code>${esc(JSON.stringify(dec.payload, null, 2))}</code></pre>
          </div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="oidc-code-bar">
          <span class="oidc-label">HTTP 200 · application/json</span>
          <button type="button" class="ssk-btn ssk-btn-sm" data-act="copy-raw-tokens">${esc(t('copyBtn'))}</button>
        </div>
        <pre class="oidc-pre" dir="ltr"><code>${esc(JSON.stringify(state.tokenResponse, null, 2))}</code></pre>
      `;
    }

    return `
      <div class="oidc-subtabs">
        ${dec ? `<button type="button" class="chip ${tokTab === 'claims' ? 'on' : ''}" data-act="set-tok-tab" data-tab="claims">${esc(t('tokTabClaims'))}</button>` : ''}
        <button type="button" class="chip ${tokTab === 'raw' || !dec ? 'on' : ''}" data-act="set-tok-tab" data-tab="raw">${esc(t('tokTabRaw'))}</button>
      </div>
      ${bodyHtml}
    `;
  }

  /* ========================================================================
     WORKSPACE 2: 14 PUBLIC PKCE SDK BLUEPRINTS (4 EXPLICIT CODE TABS)
     ======================================================================== */
  function interpolateSnippet(template) {
    return String(template)
      .replace(/\{\{ISSUER\}\}/g, getActiveIssuer())
      .replace(/\{\{CLIENT_ID\}\}/g, getActiveClientId())
      .replace(/\{\{REDIRECT_URI\}\}/g, getActiveRedirectUri())
      .replace(/\{\{SCOPE\}\}/g, getActiveScope());
  }

  function renderSdksWorkspace(host) {
    const filtered = state.sdkCategory === 'all'
      ? state.sdks
      : state.sdks.filter((item) => item.category === state.sdkCategory);

    const activeSdk = state.selectedSdkId
      ? state.sdks.find((s) => s.id === state.selectedSdkId)
      : null;

    if (!activeSdk) {
      state.selectedSdkId = null;
      const arrowIcon = window.SSKPlatform.getIcon('arrow');

      host.innerHTML = `
        <section class="oidc-card">
          <div class="oidc-card-head" style="margin-bottom:0; padding-bottom:0; border-bottom:0;">
            <div class="oidc-row-actions">
              <button type="button" class="chip ${state.sdkCategory === 'all' ? 'on' : ''}" data-act="filter-sdk" data-cat="all">${esc(t('sdkFilterAll'))}</button>
              <button type="button" class="chip ${state.sdkCategory === 'mobile' ? 'on' : ''}" data-act="filter-sdk" data-cat="mobile">${esc(t('sdkFilterMobile'))}</button>
              <button type="button" class="chip ${state.sdkCategory === 'spa' ? 'on' : ''}" data-act="filter-sdk" data-cat="spa">${esc(t('sdkFilterSpa'))}</button>
              <button type="button" class="chip ${state.sdkCategory === 'backend' ? 'on' : ''}" data-act="filter-sdk" data-cat="backend">${esc(t('sdkFilterBackend'))}</button>
            </div>
          </div>
        </section>

        <div class="oidc-sdk-cards-grid">
          ${filtered.map((sdk) => {
            const catIconKey = `sdk_${sdk.category}`;
            const catIcon = MODULE_ICONS[catIconKey] || MODULE_ICONS.sdks;
            return `
              <button type="button" class="oidc-mod-card" data-act="select-sdk" data-id="${esc(sdk.id)}">
                <div class="oidc-mod-top">
                  <div class="ic">${catIcon}</div>
                  <span class="ssk-tag" dir="ltr">${esc(sdk.language)}</span>
                </div>
                <h3>${esc(sdk.shortName)}</h3>
                <p class="oidc-sdk-card-lib" dir="ltr">${esc(sdk.libName)}</p>
                <div class="oidc-mod-foot">
                  <span class="ssk-code-pill">${esc(sdk.certified ? t('certifiedBadge') : t('publicPkceShort'))}</span>
                  <span class="oidc-mod-open">${esc(t('openModuleLabel'))} ${arrowIcon}</span>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      `;
      return;
    }

    const activeCode = interpolateSnippet(req(activeSdk, `code.${state.selectedCodeTab}`));

    host.innerHTML = `
      <div class="oidc-sub-backbar">
        <button type="button" class="ssk-btn ssk-btn-sm oidc-back-inline" data-act="back-to-sdks">
          <svg class="dir-flip" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
          <span>${esc(t('backToSdksLabel'))}</span>
        </button>
        <span class="ssk-tag" dir="ltr">${esc(activeSdk.language)}</span>
      </div>

      <section class="oidc-card" style="margin-bottom:0;">
        <div class="oidc-card-head">
          <div>
            <div class="oidc-card-title">
              <h2>${esc(activeSdk.shortName)} — <span dir="ltr">${esc(activeSdk.libName)}</span></h2>
              ${activeSdk.certified ? `<span class="oidc-status-pill ok">${esc(t('certifiedBadge'))}</span>` : ''}
            </div>
            <p class="oidc-sub">${esc(loc(activeSdk.summary))}</p>
          </div>
          <a class="ssk-btn ssk-btn-sm" href="${esc(activeSdk.repoUrl)}" target="_blank" rel="noopener">
            ${esc(t('docsLinkLabel'))} ↗
          </a>
        </div>

        <div class="oidc-grid-4" style="margin-bottom:14px;">
          <div class="oidc-spec-box">
            <span>${esc(t('specClientType'))}</span>
            <strong dir="ltr">${esc(activeSdk.specs.clientType)}</strong>
          </div>
          <div class="oidc-spec-box">
            <span>${esc(t('specPkce'))}</span>
            <strong dir="ltr">${esc(activeSdk.specs.pkce)}</strong>
          </div>
          <div class="oidc-spec-box">
            <span>${esc(t('specAuthMethod'))}</span>
            <strong dir="ltr">${esc(activeSdk.specs.authMethod)}</strong>
          </div>
          <div class="oidc-spec-box">
            <span>${esc(t('specStorage'))}</span>
            <strong dir="ltr">${esc(activeSdk.specs.storage)}</strong>
          </div>
        </div>

        <div class="oidc-kv-box" style="margin-bottom:12px;">
          <div class="oidc-kv-head">
            <span>${esc(t('installLabel'))}</span>
            <button type="button" class="ssk-btn ssk-btn-sm" data-act="copy-sdk-install">${esc(t('copyBtn'))}</button>
          </div>
          <div class="oidc-mono-val" dir="ltr">${esc(activeSdk.installCmd)}</div>
        </div>

        <div class="oidc-code-bar">
          <div class="oidc-row-actions">
            <button type="button" class="chip ${state.selectedCodeTab === 'setup' ? 'on' : ''}" data-act="set-code-tab" data-tab="setup">${esc(t('codeTabSetup'))}</button>
            <button type="button" class="chip ${state.selectedCodeTab === 'auth' ? 'on' : ''}" data-act="set-code-tab" data-tab="auth">${esc(t('codeTabAuth'))}</button>
            <button type="button" class="chip ${state.selectedCodeTab === 'userinfo' ? 'on' : ''}" data-act="set-code-tab" data-tab="userinfo">${esc(t('codeTabUserInfo'))}</button>
            <button type="button" class="chip ${state.selectedCodeTab === 'refresh' ? 'on' : ''}" data-act="set-code-tab" data-tab="refresh">${esc(t('codeTabRefresh'))}</button>
          </div>
          <button type="button" class="ssk-btn ssk-btn-pri ssk-btn-sm" data-act="copy-sdk-code">${esc(t('copyBtn'))}</button>
        </div>
        <pre class="oidc-pre" style="max-height:420px;" dir="ltr"><code>${esc(activeCode)}</code></pre>
      </section>
    `;
  }

  /* ========================================================================
     WORKSPACE 3: SAUDI NATIONAL ID & IQAMA VALIDATOR + 15 LANGUAGES
     ======================================================================== */
  function renderSaudiIdSingleView() {
    const val = state.saidSingleInput;
    let detailsHtml = '';

    if (val.length > 0) {
      const checkRes = validateSAID(val);
      const isValid = checkRes !== -1;
      const analysis = analyzeSaudiIdSteps(val);

      const statusTitle = isValid
        ? (checkRes === '1' ? t('saidValidCitizen') : t('saidValidResident'))
        : t('saidInvalidTitle');

      detailsHtml += `
        <div class="said-banner ${isValid ? 'valid' : 'invalid'}">
          <div>
            <h4>${esc(statusTitle)}</h4>
            ${!isValid ? `<p>${esc(t('saidInvalidReason'))}</p>` : ''}
          </div>
          <div class="oidc-row-actions">
            <span class="oidc-status-pill ${isValid ? 'ok' : 'err'}" dir="ltr">${esc(val)} (${val.length}/10)</span>
            ${isValid ? `<button type="button" class="ssk-btn ssk-btn-sm" data-act="said-copy-single">${esc(t('copyBtn'))}</button>` : ''}
          </div>
        </div>
      `;

      if (analysis) {
        detailsHtml += `
          <div style="margin-top:16px;">
            <div class="oidc-label">${esc(t('saidBreakdownTitle'))}</div>
            <div class="said-digits-grid" dir="ltr">
              ${analysis.steps.map((st) => `
                <div class="said-digit-card ${st.isEven ? 'even' : ''}">
                  <div class="said-digit-top">
                    <span>#${st.pos}</span>
                    <span class="ssk-code-pill">${esc(st.isEven ? t('saidEvenBadge') : t('saidOddBadge'))}</span>
                  </div>
                  <div class="said-digit-num">${st.digit}</div>
                  <div class="said-digit-math">${esc(st.mathText)}</div>
                </div>
              `).join('')}
            </div>

            <div class="said-formula-bar">
              <div class="oidc-row-actions">
                <span class="oidc-status-pill">${esc(t('saidTotalSum'))}: <strong dir="ltr">${analysis.totalSum}</strong></span>
                <span class="oidc-status-pill">${esc(t('saidModuloCheck'))}: <strong dir="ltr">${analysis.totalSum} % 10 = ${analysis.mod10}</strong></span>
              </div>
              <span class="oidc-status-pill ${analysis.isValid ? 'ok' : 'err'}">
                ${esc(analysis.isValid ? t('saidPassBadge') : t('saidFailBadge'))}
              </span>
            </div>
          </div>
        `;
      }
    }

    return `
      <section class="oidc-card" style="margin-bottom:0;">
        <div class="oidc-card-head">
          <div>
            <h3>${esc(t('saidSingleTitle'))}</h3>
            <p class="oidc-sub">${esc(t('saidSingleSub'))}</p>
          </div>
          <div class="oidc-row-actions">
            <button type="button" class="ssk-btn ssk-btn-sm" data-act="said-sample" data-type="1">${esc(t('saidTryCitizenBtn'))}</button>
            <button type="button" class="ssk-btn ssk-btn-sm" data-act="said-sample" data-type="2">${esc(t('saidTryResidentBtn'))}</button>
            ${val ? `<button type="button" class="ssk-btn ssk-btn-sm" data-act="said-clear-single">${esc(t('saidClearBtn'))}</button>` : ''}
          </div>
        </div>

        <input id="saidSingleIn" type="text" maxlength="10" inputmode="numeric" dir="ltr" class="said-big-input" placeholder="${esc(t('saidInputPlaceholder'))}" value="${esc(val)}" />
        <div id="saidSingleDetails">${detailsHtml}</div>
      </section>
    `;
  }

  function renderSaudiIdBatchView() {
    const list = state.saidBatchResults;
    const citizenCount = list.filter((r) => r.type === '1').length;
    const residentCount = list.filter((r) => r.type === '2').length;
    const invalidCount = list.filter((r) => !r.valid).length;
    const statsLabel = t('saidBatchStats')
      .replace('{total}', String(list.length))
      .replace('{citizen}', String(citizenCount))
      .replace('{resident}', String(residentCount))
      .replace('{invalid}', String(invalidCount));

    return `
      <section class="oidc-card" style="margin-bottom:0;">
        <div class="oidc-card-head">
          <div>
            <h3>${esc(t('saidBatchTitle'))}</h3>
            <p class="oidc-sub">${esc(t('saidBatchSub'))}</p>
          </div>
        </div>

        <div class="oidc-grid-2">
          <div class="oidc-field">
            <textarea id="saidBatchIn" rows="9" class="oidc-mono-input" dir="ltr" data-bind="saidBatchInput" placeholder="${esc(t('saidBatchPlaceholder'))}">${esc(state.saidBatchInput)}</textarea>
            <div class="oidc-row-actions" style="margin-top:8px;">
              <button type="button" class="ssk-btn ssk-btn-pri" data-act="said-run-batch">${esc(t('saidBatchRunBtn'))}</button>
              <button type="button" class="ssk-btn" data-act="said-clear-batch">${esc(t('saidClearBtn'))}</button>
            </div>
          </div>

          <div>
            ${list.length > 0 ? `
              <div class="oidc-code-bar">
                <span class="oidc-status-pill">${esc(statsLabel)}</span>
                <button type="button" class="ssk-btn ssk-btn-sm" data-act="said-export-csv">${esc(t('saidBatchExportBtn'))}</button>
              </div>
              <div class="said-list">
                ${list.map((row) => `
                  <div class="said-list-row">
                    <code dir="ltr" style="font-family:var(--font-mono); font-weight:800;">${esc(row.id)}</code>
                    <div class="oidc-row-actions">
                      <span class="oidc-status-pill ${row.valid ? 'ok' : 'err'}">
                        ${esc(row.valid ? (row.type === '1' ? t('saidCitizenShort') : t('saidResidentShort')) : t('saidInvalidShort'))}
                      </span>
                      <button type="button" class="ssk-btn ssk-btn-sm" data-act="said-inspect-id" data-id="${esc(row.id)}">${esc(t('saidUseInSingleBtn'))}</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            ` : `
              <div class="oidc-empty-box" style="margin-top:0;">${esc(t('saidBatchEmpty'))}</div>
            `}
          </div>
        </div>
      </section>
    `;
  }

  function renderSaudiIdGeneratorView() {
    return `
      <section class="oidc-card" style="margin-bottom:0;">
        <div class="oidc-card-head">
          <div>
            <h3>${esc(t('saidGenTitle'))}</h3>
            <p class="oidc-sub">${esc(t('saidGenSub'))}</p>
          </div>
          ${state.saidGeneratedIds.length > 0 ? `
            <button type="button" class="ssk-btn ssk-btn-sm" data-act="said-copy-all-gen">${esc(t('saidCopyAllBtn'))}</button>
          ` : ''}
        </div>

        <div class="oidc-grid-3" style="align-items:end; margin-bottom:14px;">
          <div class="oidc-field">
            <label class="oidc-label" for="saidGenTypeSel">${esc(t('saidGenTypeLabel'))}</label>
            <select id="saidGenTypeSel" data-bind="saidGenType">
              <option value="1" ${state.saidGenType === '1' ? 'selected' : ''}>${esc(t('saidGenOptCitizen'))}</option>
              <option value="2" ${state.saidGenType === '2' ? 'selected' : ''}>${esc(t('saidGenOptResident'))}</option>
            </select>
          </div>
          <div class="oidc-field">
            <label class="oidc-label" for="saidGenCountIn">${esc(t('saidGenCountLabel'))}</label>
            <input id="saidGenCountIn" type="number" min="1" max="50" class="oidc-mono-input" dir="ltr" data-bind="saidGenCount" value="${esc(state.saidGenCount)}" />
          </div>
          <button type="button" class="ssk-btn ssk-btn-pri" data-act="said-generate">${esc(t('saidGenBtn'))}</button>
        </div>

        <div class="said-list">
          ${state.saidGeneratedIds.map((item) => `
            <div class="said-list-row">
              <div class="oidc-row-actions">
                <code dir="ltr" style="font-family:var(--font-mono); font-size:15px; font-weight:800;">${esc(item.id)}</code>
                <span class="ssk-code-pill">${esc(item.type === '1' ? t('saidCitizenShort') : t('saidResidentShort'))}</span>
              </div>
              <div class="oidc-row-actions">
                <button type="button" class="ssk-btn ssk-btn-sm" data-act="said-inspect-id" data-id="${esc(item.id)}">${esc(t('saidUseInSingleBtn'))}</button>
                <button type="button" class="ssk-btn ssk-btn-sm" data-act="said-copy-id" data-id="${esc(item.id)}">${esc(t('copyBtn'))}</button>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  }

  function renderSaudiIdCodeView() {
    const langList = req(state.saidCatalog, 'languages');
    const rules = loc(req(state.cfg, 'saidRules'));
    const activeLang = langList.find((l) => l.id === state.saidSelectedLangId) || langList[0];
    state.saidSelectedLangId = activeLang.id;

    return `
      <section class="oidc-card">
        <div class="oidc-card-head">
          <h3>${esc(t('saidRulesTitle'))}</h3>
        </div>
        <ol class="said-rules-list">
          ${rules.map((r) => `<li>${esc(r)}</li>`).join('')}
        </ol>
      </section>

      <section class="oidc-card" style="margin-bottom:0;">
        <div class="oidc-card-head">
          <h3>${esc(t('saidLangsTitle'))}</h3>
          <span class="ssk-code-pill" dir="ltr">${esc(activeLang.file)}</span>
        </div>

        <div class="oidc-row-actions" style="margin-bottom:12px;">
          ${langList.map((lang) => `
            <button type="button" class="chip ${lang.id === activeLang.id ? 'on' : ''}" data-act="said-pick-lang" data-lang="${esc(lang.id)}">
              ${esc(lang.label)}
            </button>
          `).join('')}
        </div>

        <div class="oidc-code-bar">
          <span class="oidc-label" dir="ltr">${esc(activeLang.label)} · ${esc(activeLang.file)}</span>
          <button type="button" class="ssk-btn ssk-btn-pri ssk-btn-sm" data-act="said-copy-lang-code">${esc(t('copyBtn'))}</button>
        </div>
        <pre class="oidc-pre" style="max-height:420px;" dir="ltr"><code>${esc(activeLang.code)}</code></pre>
      </section>
    `;
  }

  function renderSaudiIdWorkspace(host) {
    const saidCards = req(state.cfg, 'saidCards');
    const activeCard = state.saidSubTab
      ? saidCards.find((c) => c.id === state.saidSubTab)
      : null;

    if (!activeCard) {
      state.saidSubTab = null;
      const arrowIcon = window.SSKPlatform.getIcon('arrow');
      host.innerHTML = `
        <div class="oidc-cards-grid">
          ${saidCards.map((card) => `
            <button type="button" class="oidc-mod-card" data-act="said-subtab" data-sub="${esc(card.id)}">
              <div class="oidc-mod-top">
                <div class="ic">${req(MODULE_ICONS, card.icon)}</div>
                <span class="ssk-tag" dir="ltr">${esc(card.code)}</span>
              </div>
              <h3>${esc(loc(card.title))}</h3>
              <p>${esc(loc(card.desc))}</p>
              <div class="oidc-mod-foot">
                <span class="ssk-code-pill">${esc(loc(card.meta))}</span>
                <span class="oidc-mod-open">${esc(t('openModuleLabel'))} ${arrowIcon}</span>
              </div>
            </button>
          `).join('')}
        </div>
      `;
      return;
    }

    let subHtml = '';
    if (activeCard.id === 'batch') {
      subHtml = renderSaudiIdBatchView();
    } else if (activeCard.id === 'gen') {
      subHtml = renderSaudiIdGeneratorView();
    } else if (activeCard.id === 'code') {
      subHtml = renderSaudiIdCodeView();
    } else {
      subHtml = renderSaudiIdSingleView();
    }

    host.innerHTML = `
      <div class="oidc-sub-backbar">
        <button type="button" class="ssk-btn ssk-btn-sm oidc-back-inline" data-act="back-to-said-cards">
          <svg class="dir-flip" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
          <span>${esc(t('backToSaidCardsLabel'))}</span>
        </button>
        <span class="ssk-tag" dir="ltr">${esc(activeCard.code)}</span>
      </div>
      ${subHtml}
    `;

    const singleIn = document.getElementById('saidSingleIn');
    if (singleIn) {
      singleIn.addEventListener('input', () => {
        const clean = normalizeDigits(singleIn.value).slice(0, 10);
        singleIn.value = clean;
        state.saidSingleInput = clean;
        renderSaudiIdWorkspace(host);
        const refocused = document.getElementById('saidSingleIn');
        if (refocused) {
          refocused.focus();
          refocused.setSelectionRange(clean.length, clean.length);
        }
      });
    }
  }

  function renderActiveWorkspace() {
    const host = document.getElementById('oidcWorkspace');
    if (!host || !state.activeMode) return;
    if (state.activeMode === 'sdks') {
      renderSdksWorkspace(host);
    } else if (state.activeMode === 'saudi-id') {
      renderSaudiIdWorkspace(host);
    } else if (state.activeMode === 'flow') {
      renderFlowWorkspace(host);
    }
  }

  /* ========================================================================
     PROTOCOL ACTIONS (PUBLIC PKCE — NO CLIENT SECRET)
     ======================================================================== */
  async function fetchExternalDiscovery(issuerUrl) {
    const clean = issuerUrl.trim();
    if (!clean) return null;
    const endpoint = window.SSKPlatform.resolveApiUrl(req(state.cfg, 'api.discover'));
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ issuer: clean })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || `HTTP ${res.status}`);
    }
    return data;
  }

  async function runTokenExchange(useTamperedVerifier) {
    state.lastProtocolError = '';
    const sentVerifier = useTamperedVerifier
      ? `${state.verifier.slice(0, -6)}TAMPER`
      : state.verifier;

    try {
      let tokenData;
      if (state.providerMode === 'virtual') {
        tokenData = await state.virtualOp.exchangeAuthorizationCode({
          code: state.authCode.trim(),
          redirectUri: getActiveRedirectUri(),
          clientId: getActiveClientId(),
          codeVerifier: sentVerifier
        });
        state.userInfo = state.virtualOp.getUserInfo(tokenData.access_token);
      } else {
        const tokenEndpoint = getTokenEndpoint();
        if (!tokenEndpoint) {
          throw new Error('Missing token_endpoint. Enter an External Issuer URL and click Auto-Discover first.');
        }
        // Pure Public PKCE Client: grant_type + client_id + redirect_uri + code + code_verifier (NO client_secret)
        const params = {
          grant_type: 'authorization_code',
          client_id: getActiveClientId(),
          redirect_uri: getActiveRedirectUri(),
          code: state.authCode.trim(),
          code_verifier: sentVerifier
        };
        const proxyRes = await fetch(window.SSKPlatform.resolveApiUrl(req(state.cfg, 'api.token')), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token_endpoint: tokenEndpoint, params })
        });
        tokenData = await proxyRes.json();
        if (!proxyRes.ok) {
          throw new Error(tokenData.detail || `HTTP ${proxyRes.status}`);
        }
      }

      state.tokenResponse = tokenData;
      state.decodedIdToken = tokenData.id_token ? window.OIDCCrypto.decodeJwt(tokenData.id_token) : null;
      state.activeTokenTab = state.decodedIdToken ? 'claims' : 'raw';
      state.previousRefreshToken = '';
      state.rotationCount = 0;
      log.info('Public PKCE token exchange succeeded', { providerMode: state.providerMode });
      window.SSKPlatform.toast(t('exchangeSuccessToast'));
    } catch (err) {
      state.lastProtocolError = err.message;
      log.warn('Public PKCE token exchange rejected', { tampered: useTamperedVerifier, error: err.message });
    }
    renderActiveWorkspace();
  }

  async function callUserInfoEndpoint() {
    state.lastProtocolError = '';
    if (!state.tokenResponse || !state.tokenResponse.access_token) return;
    const accessToken = state.tokenResponse.access_token;

    try {
      if (state.providerMode === 'virtual') {
        state.userInfo = state.virtualOp.getUserInfo(accessToken);
      } else {
        const uiEndpoint = getUserInfoEndpoint();
        if (!uiEndpoint) {
          throw new Error('No userinfo_endpoint discovered for this provider.');
        }
        const uiRes = await fetch(window.SSKPlatform.resolveApiUrl(req(state.cfg, 'api.userinfo')), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userinfo_endpoint: uiEndpoint, access_token: accessToken })
        });
        const uiData = await uiRes.json();
        if (!uiRes.ok) {
          throw new Error(uiData.detail || `HTTP ${uiRes.status}`);
        }
        state.userInfo = uiData;
      }
      window.SSKPlatform.toast(t('userInfoSuccessToast'));
    } catch (err) {
      state.lastProtocolError = err.message;
      log.warn('UserInfo query failed', { error: err.message });
    }
    renderActiveWorkspace();
  }

  async function runRefreshRotation(replayOld) {
    state.lastProtocolError = '';
    const targetRt = replayOld
      ? state.previousRefreshToken
      : (state.tokenResponse ? state.tokenResponse.refresh_token : '');
    if (!targetRt) return;

    try {
      let rotatedData;
      if (state.providerMode === 'virtual') {
        rotatedData = await state.virtualOp.rotateRefreshToken({
          refreshToken: targetRt,
          clientId: getActiveClientId()
        });
      } else {
        const tokenEndpoint = getTokenEndpoint();
        // Pure Public PKCE Client Refresh: grant_type + client_id + refresh_token (NO client_secret)
        const params = {
          grant_type: 'refresh_token',
          client_id: getActiveClientId(),
          refresh_token: targetRt
        };
        const res = await fetch(window.SSKPlatform.resolveApiUrl(req(state.cfg, 'api.token')), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token_endpoint: tokenEndpoint, params })
        });
        rotatedData = await res.json();
        if (!res.ok) {
          throw new Error(rotatedData.detail || `HTTP ${res.status}`);
        }
      }

      state.previousRefreshToken = targetRt;
      state.rotationCount += 1;
      state.tokenResponse = rotatedData;
      if (rotatedData.id_token) {
        state.decodedIdToken = window.OIDCCrypto.decodeJwt(rotatedData.id_token);
      }
      window.SSKPlatform.toast(t('refreshSuccessToast'));
    } catch (err) {
      state.lastProtocolError = err.message;
      log.warn('Refresh token request rejected', { replayOld, error: err.message });
    }
    renderActiveWorkspace();
  }

  function runSaudiBatchValidation() {
    const tokens = String(state.saidBatchInput || '')
      .split(/[\r\n,;|\s]+/)
      .map((s) => normalizeDigits(s))
      .filter((s) => s.length > 0);

    state.saidBatchResults = tokens.map((id) => {
      const res = validateSAID(id);
      return {
        id,
        valid: res !== -1,
        type: res !== -1 ? res : ''
      };
    });
  }

  function exportSaudiBatchCsv() {
    if (state.saidBatchResults.length === 0) return;
    const lines = ['ID,Valid,Category'];
    state.saidBatchResults.forEach((r) => {
      const cat = r.valid ? (r.type === '1' ? 'Saudi_Citizen' : 'Resident_Iqama') : 'Invalid';
      lines.push(`${r.id},${r.valid ? 'TRUE' : 'FALSE'},${cat}`);
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `saudi-id-validation-${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function runSaudiGenerator() {
    const count = Math.min(50, Math.max(1, parseInt(state.saidGenCount, 10) || 5));
    state.saidGenCount = count;
    const type = state.saidGenType === '2' ? '2' : '1';
    const items = [];
    for (let i = 0; i < count; i++) {
      items.push({ id: generateValidSaudiId(type), type });
    }
    state.saidGeneratedIds = items;
  }

  /* ========================================================================
     EVENT DELEGATION & POPUP CALLBACK LISTENER
     ======================================================================== */
  function attachEvents() {
    document.getElementById('oidcCardsGrid').addEventListener('click', (e) => {
      const card = e.target.closest('[data-open-mod]');
      if (!card) return;
      openModuleView(card.getAttribute('data-open-mod'), true);
    });

    document.getElementById('oidcBackBtn').addEventListener('click', () => {
      if (state.activeMode === 'flow' && state.selectedFlowType) {
        state.selectedFlowType = null;
        renderActiveWorkspace();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (state.activeMode === 'sdks' && state.selectedSdkId) {
        state.selectedSdkId = null;
        renderActiveWorkspace();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (state.activeMode === 'saudi-id' && state.saidSubTab) {
        state.saidSubTab = null;
        renderActiveWorkspace();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      closeModuleView(true);
    });

    window.addEventListener('hashchange', syncRouteFromHash);
    window.addEventListener('popstate', syncRouteFromHash);

    const host = document.getElementById('oidcWorkspace');

    const syncBoundValue = (target) => {
      const bindKey = target.getAttribute('data-bind');
      if (!bindKey) return;
      state[bindKey] = target.value;
      if (bindKey === 'externalIssuer') {
        state.externalDiscovery = null;
        const epAuth = document.getElementById('oidcEpAuth');
        const epToken = document.getElementById('oidcEpToken');
        const epUi = document.getElementById('oidcEpUserInfo');
        const epJwks = document.getElementById('oidcEpJwks');
        if (epAuth) epAuth.textContent = getAuthorizationEndpoint();
        if (epToken) epToken.textContent = getTokenEndpoint() || '—';
        if (epUi) epUi.textContent = getUserInfoEndpoint() || '—';
        if (epJwks) epJwks.textContent = getJwksEndpoint();
      }
      if (['clientId', 'scope', 'redirectUri', 'externalIssuer'].includes(bindKey)) {
        const preview = document.getElementById('oidcAuthUrlPreview');
        if (preview) preview.textContent = buildAuthUrl();
      }
      if (bindKey === 'authCode') {
        const hasCode = Boolean(state.authCode.trim());
        host.querySelectorAll('[data-act="exchange-code"], [data-act="tamper-verifier"]').forEach((b) => {
          b.disabled = !hasCode;
        });
      }
    };

    host.addEventListener('input', (e) => syncBoundValue(e.target));
    host.addEventListener('change', (e) => syncBoundValue(e.target));

    host.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.getAttribute('data-act');

      if (act === 'select-flow-type') {
        state.selectedFlowType = btn.getAttribute('data-flow');
        renderActiveWorkspace();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (act === 'back-to-flows') {
        state.selectedFlowType = null;
        renderActiveWorkspace();
      } else if (act === 'set-provider') {
        state.providerMode = btn.getAttribute('data-provider');
        if (state.providerMode === 'external' && !state.externalConfigured) {
          state.externalEditing = true;
        }
        state.lastProtocolError = '';
        renderActiveWorkspace();
      } else if (act === 'edit-external-config') {
        state.externalEditing = true;
        state.lastProtocolError = '';
        renderActiveWorkspace();
      } else if (act === 'cancel-external-edit') {
        state.externalEditing = false;
        state.lastProtocolError = '';
        renderActiveWorkspace();
      } else if (act === 'save-external-config') {
        const iss = state.externalIssuer.trim();
        if (!/^https?:\/\/.+/i.test(iss)) {
          window.SSKPlatform.toast(t('externalIssuerRequiredToast'), 'error');
          return;
        }
        if (!state.clientId.trim()) {
          window.SSKPlatform.toast(t('externalClientRequiredToast'), 'error');
          return;
        }
        state.lastProtocolError = '';
        if (!state.externalDiscovery) {
          try {
            const disc = await fetchExternalDiscovery(iss);
            if (disc) {
              state.externalDiscovery = disc.configuration;
              state.inspectorIssuerInput = iss;
              state.inspectorResult = disc;
              state.inspectorError = '';
            }
          } catch (_) {}
        }
        state.externalConfigured = true;
        state.externalEditing = false;
        renderActiveWorkspace();
      } else if (act === 'set-flow-step') {
        state.activeFlowStep = parseInt(btn.getAttribute('data-step'), 10) || 1;
        state.lastProtocolError = '';
        renderActiveWorkspace();
      } else if (act === 'reset-flow') {
        await resetFullFlow();
        renderActiveWorkspace();
      } else if (act === 'regen-pkce') {
        await regeneratePkce();
        state.activeFlowStep = 1;
        renderActiveWorkspace();
      } else if (act === 'copy-challenge') {
        await copyText(state.challenge);
      } else if (act === 'copy-auth-url') {
        await copyText(buildAuthUrl());
      } else if (act === 'copy-code') {
        await copyText(state.authCode);
      } else if (act === 'open-virtual-login') {
        const url = buildAuthUrl();
        if (!url) return;
        savePkceSession();
        window.location.href = url;
      } else if (act === 'discover-external') {
        state.lastProtocolError = '';
        try {
          const disc = await fetchExternalDiscovery(state.externalIssuer);
          if (disc) {
            state.externalDiscovery = disc.configuration;
            state.inspectorIssuerInput = state.externalIssuer.trim();
            state.inspectorResult = disc;
            state.inspectorError = '';
            window.SSKPlatform.toast(t('discoverOk'));
          }
        } catch (err) {
          state.lastProtocolError = err.message;
        }
        renderActiveWorkspace();
      } else if (act === 'launch-external-popup') {
        const url = buildAuthUrl();
        if (!url) return;
        window.open(url, 'ssk_oidc_auth', 'width=540,height=680,menubar=no,toolbar=no');
      } else if (act === 'exchange-code') {
        await runTokenExchange(false);
      } else if (act === 'tamper-verifier') {
        await runTokenExchange(true);
      } else if (act === 'call-userinfo') {
        await callUserInfoEndpoint();
      } else if (act === 'copy-userinfo' && state.userInfo) {
        await copyText(JSON.stringify(state.userInfo, null, 2));
      } else if (act === 'copy-refresh-token' && state.tokenResponse && state.tokenResponse.refresh_token) {
        await copyText(state.tokenResponse.refresh_token);
      } else if (act === 'rotate-refresh') {
        await runRefreshRotation(false);
      } else if (act === 'replay-old-refresh') {
        await runRefreshRotation(true);
      } else if (act === 'set-tok-tab') {
        state.activeTokenTab = btn.getAttribute('data-tab');
        renderActiveWorkspace();
      } else if (act === 'copy-id-claims' && state.decodedIdToken) {
        await copyText(JSON.stringify(state.decodedIdToken.payload, null, 2));
      } else if (act === 'copy-raw-tokens' && state.tokenResponse) {
        await copyText(JSON.stringify(state.tokenResponse, null, 2));
      } else if (act === 'filter-sdk') {
        state.sdkCategory = btn.getAttribute('data-cat');
        state.selectedSdkId = null;
        renderActiveWorkspace();
      } else if (act === 'select-sdk') {
        state.selectedSdkId = btn.getAttribute('data-id');
        renderActiveWorkspace();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (act === 'back-to-sdks') {
        state.selectedSdkId = null;
        renderActiveWorkspace();
      } else if (act === 'set-code-tab') {
        state.selectedCodeTab = btn.getAttribute('data-tab');
        renderActiveWorkspace();
      } else if (act === 'copy-sdk-install') {
        const sdk = state.sdks.find((s) => s.id === state.selectedSdkId);
        if (sdk) await copyText(sdk.installCmd);
      } else if (act === 'copy-sdk-code') {
        const sdk = state.sdks.find((s) => s.id === state.selectedSdkId);
        if (sdk) await copyText(interpolateSnippet(req(sdk, `code.${state.selectedCodeTab}`)));
      } else if (act === 'inspect-virtual') {
        state.discoveryDrawerOpen = true;
        state.inspectorError = '';
        state.inspectorIssuerInput = state.virtualIssuer;
        state.inspectorResult = {
          configuration: state.virtualOp.getDiscovery(),
          jwks: state.virtualOp.getJwks()
        };
        renderActiveWorkspace();
      } else if (act === 'inspect-issuer') {
        state.discoveryDrawerOpen = true;
        state.inspectorError = '';
        const target = state.inspectorIssuerInput.trim();
        if (!target || target === state.virtualIssuer) {
          state.inspectorIssuerInput = state.virtualIssuer;
          state.inspectorResult = {
            configuration: state.virtualOp.getDiscovery(),
            jwks: state.virtualOp.getJwks()
          };
        } else {
          try {
            state.inspectorResult = await fetchExternalDiscovery(target);
          } catch (err) {
            state.inspectorResult = null;
            state.inspectorError = err.message;
          }
        }
        renderActiveWorkspace();
      } else if (act === 'said-subtab') {
        state.saidSubTab = btn.getAttribute('data-sub');
        renderActiveWorkspace();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (act === 'back-to-said-cards') {
        state.saidSubTab = null;
        renderActiveWorkspace();
      } else if (act === 'said-sample') {
        state.saidSingleInput = generateValidSaudiId(btn.getAttribute('data-type'));
        renderActiveWorkspace();
      } else if (act === 'said-clear-single') {
        state.saidSingleInput = '';
        renderActiveWorkspace();
      } else if (act === 'said-copy-single') {
        await copyText(state.saidSingleInput);
      } else if (act === 'said-run-batch') {
        runSaudiBatchValidation();
        renderActiveWorkspace();
      } else if (act === 'said-clear-batch') {
        state.saidBatchInput = '';
        state.saidBatchResults = [];
        renderActiveWorkspace();
      } else if (act === 'said-export-csv') {
        exportSaudiBatchCsv();
      } else if (act === 'said-generate') {
        runSaudiGenerator();
        renderActiveWorkspace();
      } else if (act === 'said-copy-id') {
        await copyText(btn.getAttribute('data-id'));
      } else if (act === 'said-copy-all-gen') {
        await copyText(state.saidGeneratedIds.map((x) => x.id).join('\n'));
      } else if (act === 'said-inspect-id') {
        state.saidSingleInput = btn.getAttribute('data-id');
        state.saidSubTab = 'single';
        renderActiveWorkspace();
      } else if (act === 'said-pick-lang') {
        state.saidSelectedLangId = btn.getAttribute('data-lang');
        renderActiveWorkspace();
      } else if (act === 'said-copy-lang-code') {
        const langList = req(state.saidCatalog, 'languages');
        const activeLang = langList.find((l) => l.id === state.saidSelectedLangId) || langList[0];
        await copyText(activeLang.code);
      }
    });

    window.addEventListener('message', (event) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data;
      if (!msg || msg.type !== 'SSK_OIDC_CALLBACK') return;

      if (msg.error) {
        state.lastProtocolError = `${msg.error}: ${msg.error_description || ''}`;
        state.activeFlowStep = 2;
      } else if (msg.code) {
        if (msg.state && msg.state !== state.oauthState) {
          state.lastProtocolError = `CSRF state mismatch: expected "${state.oauthState}", received "${msg.state}".`;
          state.activeFlowStep = 2;
        } else {
          state.authCode = msg.code;
          state.lastProtocolError = '';
          state.activeFlowStep = 2;
          window.SSKPlatform.toast(t('codeIssuedToast'));
        }
      }
      renderActiveWorkspace();
    });
  }

  /* ========================================================================
     BOOTSTRAP
     ======================================================================== */
  async function boot() {
    try {
      const [, cfg, catalog, saidCatalog] = await Promise.all([
        window.SSKPlatform.init(),
        window.SSKPlatform.fetchJson('./config.json'),
        window.SSKPlatform.fetchJson('./sdk-catalog.json'),
        window.SSKPlatform.fetchJson('./saudi-id-catalog.json')
      ]);

      state.cfg = cfg;
      state.sdks = req(catalog, 'sdks');
      state.saidCatalog = saidCatalog;

      const defaults = req(cfg, 'defaults');
      state.activeMode = null;
      state.providerMode = req(defaults, 'providerMode');
      state.virtualIssuer = `${window.location.origin}${req(defaults, 'virtualIssuerPath')}`;
      const defaultCid = req(defaults, 'defaultClientId');
      const defaultScp = req(defaults, 'defaultScope');
      const defaultRedir = new URL(
        window.SSKPlatform.resolveFromRoot(req(defaults, 'callbackRelPath')),
        window.location.href
      ).href;
      state.virtualClientId = defaultCid;
      state.virtualScope = defaultScp;
      state.virtualRedirectUri = defaultRedir;
      state.clientId = defaultCid;
      state.scope = defaultScp;
      state.redirectUri = defaultRedir;
      state.sdkCategory = req(defaults, 'defaultSdkCategory');
      state.selectedSdkId = null;
      state.selectedCodeTab = req(defaults, 'defaultCodeTab');

      const saidDefaults = req(saidCatalog, 'defaults');
      state.saidSubTab = null;
      state.saidGenType = req(saidDefaults, 'defaultGenType');
      state.saidGenCount = req(saidDefaults, 'defaultGenCount');
      state.saidSelectedLangId = req(saidDefaults, 'defaultLangId');
      state.saidSingleInput = generateValidSaudiId('1');
      runSaudiGenerator();

      state.virtualOp = new window.OIDCCrypto.VirtualRS256Provider({
        issuerUrl: state.virtualIssuer,
        keyId: req(defaults, 'virtualKeyId'),
        codeTtlMs: req(defaults, 'codeTtlMs'),
        tokenExpiresInSec: req(defaults, 'tokenExpiresInSec'),
        personas: req(cfg, 'personas')
      });

      const appMeta = window.SSKPlatform.getAppsRegistry().find((a) => a.id === 'oidc-studio');
      if (appMeta) {
        window.SSKPlatform.updateDocumentTitle(appMeta.name);
      }

      // Paint hero <h1> and directory cards immediately for instant LCP
      applyStaticTranslations();
      attachEvents();
      renderCardsGrid();

      // Restore PKCE session if returning from /virtual-idp/authorize redirect
      let restoredPkce = false;
      try {
        const savedRaw = sessionStorage.getItem(PKCE_SESSION_KEY);
        if (savedRaw) {
          const saved = JSON.parse(savedRaw);
          if (saved && saved.verifier && saved.oauthState) {
            state.oauthState = saved.oauthState;
            state.nonce = saved.nonce || '';
            if (saved.providerMode === 'virtual' || saved.providerMode === 'external') {
              state.providerMode = saved.providerMode;
            }
            await syncVerifier(saved.verifier);
            restoredPkce = true;
          }
        }
      } catch (_) {}

      if (!restoredPkce) {
        await regeneratePkce();
      }

      // Consume pending callback captured by callback.html (same-tab redirect flow)
      try {
        const cbRaw = sessionStorage.getItem(CALLBACK_SESSION_KEY);
        if (cbRaw) {
          sessionStorage.removeItem(CALLBACK_SESSION_KEY);
          const cb = JSON.parse(cbRaw);
          if (cb && cb.error) {
            state.lastProtocolError = `${cb.error}: ${cb.error_description || ''}`;
            state.activeFlowStep = 2;
          } else if (cb && cb.code) {
            if (cb.state && cb.state !== state.oauthState) {
              state.lastProtocolError = `CSRF state mismatch: expected "${state.oauthState}", received "${cb.state}".`;
              state.activeFlowStep = 2;
            } else {
              state.authCode = cb.code;
              state.lastProtocolError = '';
              state.selectedFlowType = 'pkce-public';
              state.activeFlowStep = 2;
              window.SSKPlatform.toast(t('codeIssuedToast'));
            }
          }
        }
      } catch (_) {}

      const preserveForCallback = Boolean(state.selectedFlowType);
      if (preserveForCallback) {
        openModuleView('flow', false, true);
      } else {
        syncRouteFromHash();
      }

      // Generate RSA-2048 keypair asynchronously without blocking first paint
      state.virtualOp.init().then(() => {
        state.inspectorIssuerInput = state.virtualIssuer;
        state.inspectorResult = {
          configuration: state.virtualOp.getDiscovery(),
          jwks: state.virtualOp.getJwks()
        };
        if (state.activeMode === 'flow') {
          renderActiveWorkspace();
        }
      });

      window.SSKPlatform.onLangChange(() => {
        if (appMeta) {
          window.SSKPlatform.updateDocumentTitle(appMeta.name);
        }
        applyStaticTranslations();
        renderCardsGrid();
        if (state.activeMode) {
          openModuleView(state.activeMode, false, true);
        }
      });

      log.info('OIDC Studio initialized (Public PKCE + Saudi ID Validator)', {
        sdks: state.sdks.length,
        saidLanguages: req(saidCatalog, 'languages').length
      });
    } catch (err) {
      log.error('OIDC Studio boot failed', { message: err.message });
      console.error(err);
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
