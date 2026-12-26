/* ==========================================================================
   SSK Labs — IAM Studio: Multi-Flow Step-by-Step Code Generator for SDKs
   Provides protocol-accurate step tabs for all 6 OAuth 2.0 / OIDC flows,
   including Front-Channel (RP-Initiated) & Back-Channel Logout (OIDC 1.0).
   ========================================================================== */

(function (global) {
  'use strict';

  const FLOW_SPECS = {
    'code-confidential': {
      clientType: 'Confidential Client (Server)',
      pkce: 'Optional S256 (Recommended)',
      authMethod: 'client_secret_basic / post',
      storage: 'Server Session / HttpOnly Cookie',
      mobileSpaWarn: {
        ar: 'تنبيه أمني: لا تضع client_secret داخل تطبيقات الموبايل أو المتصفح — نفّذ هذا التدفق عبر خادم خلفي (BFF) أو استخدم Code Flow with PKCE Public.',
        en: 'Security Note: Never embed client_secret in Mobile or Browser SPA apps — run this flow on a backend/BFF or use Code Flow with PKCE Public.'
      }
    },
    'client-credentials': {
      clientType: 'Confidential Service (M2M)',
      pkce: 'Not Applicable (No User)',
      authMethod: 'client_secret_basic / post',
      storage: 'Server Memory / Cache (Short TTL)',
      mobileSpaWarn: {
        ar: 'تنبيه أمني: تدفق Client Credentials (M2M) مخصص لاتصال الخوادم فقط ولا يُستخدم أبداً من المتصفح أو تطبيقات الموبايل.',
        en: 'Security Note: Client Credentials (M2M) is strictly for server-to-server backends — never call it from a browser or mobile app.'
      }
    },
    'device-code': {
      clientType: 'Public Device / CLI / TV',
      pkce: 'Not Required (RFC 8628)',
      authMethod: 'none (Public Device)',
      storage: 'Secure Device Keychain / Encrypted File'
    },
    'implicit': {
      clientType: 'Legacy Browser Client',
      pkce: 'None (Deprecated in OAuth 2.1)',
      authMethod: 'None (#fragment)',
      storage: 'In-Memory Only (No Refresh Token)',
      alwaysWarn: {
        ar: 'تحذير: Implicit Flow مهمل في OAuth 2.1 بسبب كشف التوكنات في الرابط — استخدم Code Flow with PKCE Public لأي تطبيق جديد.',
        en: 'Deprecated in OAuth 2.1: Implicit Flow exposes tokens in URL #fragments — use Code Flow with PKCE Public for all new apps.'
      }
    },
    'hybrid': {
      clientType: 'Confidential / OIDC Hybrid',
      pkce: 'c_hash Binding + client_secret',
      authMethod: 'client_secret_basic',
      storage: 'Server Session / HttpOnly Cookie',
      mobileSpaWarn: {
        ar: 'تنبيه أمني: التدفق الهجين يتطلب client_secret في الخادم الخلفي؛ للتطبيقات العامة استخدم Code Flow with PKCE Public.',
        en: 'Security Note: Hybrid Flow requires a backend client_secret; for public Mobile/SPA apps use Code Flow with PKCE Public.'
      }
    }
  };

  function langKey(sdk) {
    const l = (sdk.language || '').toLowerCase();
    if (l === 'python') return 'python';
    if (l === 'java') return 'java';
    if (l === 'c#') return 'csharp';
    if (l === 'go') return 'go';
    if (l === 'dart') return 'dart';
    if (l === 'swift') return 'swift';
    if (l === 'kotlin') return 'kotlin';
    return 'ts';
  }

  function getLogoutSnippet(sdk, v) {
    const lang = langKey(sdk);
    const iss = v.issuer;
    const cid = v.clientId;
    const redir = v.redirectUri;
    const isServer = sdk.category === 'backend';

    const backChannelNote = isServer
      ? `\n// --- BACK-CHANNEL LOGOUT (IdP -> Your Server POST /oidc/backchannel-logout) ---\n`
      : `\n// Note: Back-Channel Logout is server-to-server (requires a BFF/backend endpoint).\n// Mobile & SPA clients use Front-Channel RP-Initiated Logout + /revoke.\n`;

    const map = {
      ts: `// --- FRONT-CHANNEL LOGOUT (RP-Initiated Logout + Token Revocation) ---\nawait fetch('${iss}/revoke', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },\n  body: new URLSearchParams({ client_id: '${cid}', token: refreshToken, token_type_hint: 'refresh_token' }),\n});\nconst logoutUrl = '${iss}/logout?' + new URLSearchParams({\n  id_token_hint: idToken,\n  post_logout_redirect_uri: '${redir}',\n});\n// Clear local session/memory, then redirect browser to logoutUrl${backChannelNote}${isServer ? `app.post('/oidc/backchannel-logout', async (req, res) => {\n  const { payload } = await jwtVerify(req.body.logout_token, jwks, { issuer: '${iss}', audience: '${cid}' });\n  if (!payload.events?.['http://schemas.openid.net/event/backchannel-logout'] || payload.nonce) {\n    return res.status(400).end();\n  }\n  await sessionStore.destroyBySidOrSub(payload.sid, payload.sub);\n  res.status(200).end();\n});` : ''}`,
      python: `# --- FRONT-CHANNEL LOGOUT (RP-Initiated + Revoke) ---\nhttpx.post("${iss}/revoke", data={"client_id": "${cid}", "token": refresh_token})\nlogout_url = f"${iss}/logout?id_token_hint={id_token}&post_logout_redirect_uri=${redir}"\n# Clear user session cookie and redirect to logout_url\n\n# --- BACK-CHANNEL LOGOUT (IdP -> FastAPI POST /oidc/backchannel-logout) ---\n@app.post("/oidc/backchannel-logout")\nasync def backchannel_logout(logout_token: str = Form(...)):\n    claims = verify_jwt_with_jwks(logout_token, issuer="${iss}", audience="${cid}")\n    assert "http://schemas.openid.net/event/backchannel-logout" in claims.get("events", {})\n    assert "nonce" not in claims\n    await revoke_user_session(sid=claims.get("sid"), sub=claims.get("sub"))\n    return Response(status_code=200)`,
      java: `// --- FRONT-CHANNEL LOGOUT (RP-Initiated Logout) ---\nString logoutUrl = "${iss}/logout?id_token_hint=" + idToken + "&post_logout_redirect_uri=" + URLEncoder.encode("${redir}", UTF_8);\n// Invalidate HttpSession and redirect browser to logoutUrl\n\n// --- BACK-CHANNEL LOGOUT (Spring Security 6.2+ OIDC Back-Channel) ---\n// http.oidcLogout(logout -> logout.backChannel(Customizer.withDefaults()));\n// Receives POST /logout/connect/back-channel/{registrationId} with logout_token JWT,\n// verifies signature + events claim + no nonce, and invalidates matching session(s).`,
      csharp: `// --- FRONT-CHANNEL LOGOUT (RP-Initiated Logout) ---\nawait HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);\nawait HttpContext.SignOutAsync(OpenIdConnectDefaults.AuthenticationScheme); // redirects to end_session_endpoint\n\n// --- BACK-CHANNEL LOGOUT (POST /oidc/backchannel-logout) ---\n// Validate logout_token JWT via JWKS (iss, aud, no nonce, events["http://schemas.openid.net/event/backchannel-logout"]),\n// then mark (sid / sub) revoked in IDistributedCache and reject future cookie requests.`,
      go: `// --- FRONT-CHANNEL LOGOUT (RP-Initiated Logout) ---\nlogoutURL := fmt.Sprintf("${iss}/logout?id_token_hint=%s&post_logout_redirect_uri=%s", idToken, url.QueryEscape("${redir}"))\n// Clear session cookie and http.Redirect(w, r, logoutURL, http.StatusFound)\n\n// --- BACK-CHANNEL LOGOUT (POST /oidc/backchannel-logout) ---\n// Parse form value "logout_token", verify JWT via oidc.IDTokenVerifier (no nonce,\n// events["http://schemas.openid.net/event/backchannel-logout"] present), delete session by sid/sub, return 200.`,
      dart: `// --- FRONT-CHANNEL LOGOUT (flutter_appauth EndSessionRequest) ---\nawait appAuth.endSession(EndSessionRequest(\n  idTokenHint: idToken,\n  postLogoutRedirectUrl: '${redir}',\n  discoveryUrl: '${iss}/.well-known/openid-configuration',\n));\nawait secureStorage.deleteAll();\n// Note: Back-Channel Logout is server-only (use Front-Channel EndSession + /revoke on mobile).`,
      swift: `// --- FRONT-CHANNEL LOGOUT (AppAuth-iOS OIDEndSessionRequest) ---\nlet req = OIDEndSessionRequest(configuration: config, idTokenHint: idToken,\n    postLogoutRedirectURL: URL(string: "${redir}")!, additionalParameters: nil)\nOIDAuthorizationService.present(req, externalUserAgent: agent) { _, _ in\n    KeychainHelper.clearTokens()\n}\n// Note: Back-Channel Logout is server-only; mobile apps use Front-Channel EndSession + /revoke.`,
      kotlin: `// --- FRONT-CHANNEL LOGOUT (AppAuth-Android EndSessionRequest) ---\nval endReq = EndSessionRequest.Builder(serviceConfig)\n    .setIdTokenHint(idToken)\n    .setPostLogoutRedirectUri(Uri.parse("${redir}"))\n    .build()\nstartActivityForResult(authService.getEndSessionRequestIntent(endReq), RC_END_SESSION)\n// Clear EncryptedSharedPreferences & revoke refresh_token.`
    };
    return map[lang] || map.ts;
  }

  function userInfoSnippet(lang, iss) {
    const map = {
      python: `resp = httpx.get("${iss}/userinfo", headers={"Authorization": f"Bearer {access_token}"})\nuser = resp.json()`,
      java: `HttpRequest req = HttpRequest.newBuilder(URI.create("${iss}/userinfo"))\n    .header("Authorization", "Bearer " + accessToken).GET().build();\nString userJson = HttpClient.newHttpClient().send(req, HttpResponse.BodyHandlers.ofString()).body();`,
      csharp: `client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);\nvar userJson = await client.GetStringAsync("${iss}/userinfo");`,
      go: `userInfo, err := provider.UserInfo(ctx, oauth2.StaticTokenSource(token))`,
      dart: `final res = await http.get(Uri.parse('${iss}/userinfo'), headers: {'Authorization': 'Bearer $accessToken'});`,
      swift: `var req = URLRequest(url: URL(string: "${iss}/userinfo")!)\nreq.setValue("Bearer \\(accessToken)", forHTTPHeaderField: "Authorization")`,
      kotlin: `val req = Request.Builder().url("${iss}/userinfo").header("Authorization", "Bearer $accessToken").build()`,
      ts: `const res = await fetch('${iss}/userinfo', {\n  headers: { Authorization: \`Bearer \${accessToken}\` },\n});\nconst userProfile = await res.json();`
    };
    return map[lang] || map.ts;
  }

  function refreshSnippet(lang, iss, cid, withSecret) {
    const secLine = withSecret ? `\n  // Authenticated via HTTP Basic (client_id:client_secret)` : `\n  // Public client (no client_secret)`;
    const map = {
      python: `resp = httpx.post(\n    "${iss}/token",${withSecret ? `\n    auth=("${cid}", os.environ["OIDC_CLIENT_SECRET"]),` : ''}\n    data={"grant_type": "refresh_token", ${withSecret ? '' : `"client_id": "${cid}", `}"refresh_token": refresh_token},\n)\nnew_tokens = resp.json()`,
      go: `tokenSource := oauth2Cfg.TokenSource(ctx, oldToken)\nfreshToken, err := tokenSource.Token() // auto-refreshes when expired`,
      csharp: `var res = await client.PostAsync("${iss}/token", new FormUrlEncodedContent(new Dictionary<string, string> {\n    ["grant_type"] = "refresh_token",\n    ["client_id"] = "${cid}",${withSecret ? '\n    ["client_secret"] = clientSecret,' : ''}\n    ["refresh_token"] = refreshToken\n}));`,
      ts: `const res = await fetch('${iss}/token', {${secLine}\n  method: 'POST',\n  headers: { 'Content-Type': 'application/x-www-form-urlencoded'${withSecret ? ', Authorization: `Basic ${basic}`' : ''} },\n  body: new URLSearchParams({\n    grant_type: 'refresh_token',\n    client_id: '${cid}',\n    refresh_token: currentRefreshToken,\n  }),\n});\nconst rotatedTokens = await res.json();`
    };
    return map[lang] || map.ts;
  }

  function buildFlowTabs(sdk, flowId, v) {
    const lang = langKey(sdk);
    const iss = v.issuer;
    const cid = v.clientId;
    const redir = v.redirectUri;
    const scope = v.scope;

    if (flowId === 'code-confidential') {
      const setupMap = {
        python: `# 1. Server-Side Confidential Client Config\nOIDC_ISSUER = "${iss}"\nOIDC_CLIENT_ID = "${cid}"\nOIDC_CLIENT_SECRET = os.environ["OIDC_CLIENT_SECRET"]  # Never commit or expose to browser\nOIDC_REDIRECT_URI = "${redir}"`,
        csharp: `// 1. ASP.NET Core Confidential OIDC Setup\nbuilder.Services.AddAuthentication().AddOpenIdConnect(options => {\n    options.Authority = "${iss}";\n    options.ClientId = "${cid}";\n    options.ClientSecret = builder.Configuration["Oidc:ClientSecret"];\n    options.ResponseType = "code";\n    options.SaveTokens = true;\n});`,
        go: `// 1. Go Confidential OIDC Config\nprovider, _ := oidc.NewProvider(ctx, "${iss}")\noauth2Cfg := oauth2.Config{\n\tClientID:     "${cid}",\n\tClientSecret: os.Getenv("OIDC_CLIENT_SECRET"),\n\tRedirectURL:  "${redir}",\n\tEndpoint:     provider.Endpoint(),\n\tScopes:       []string{oidc.ScopeOpenID, "profile", "email", "offline_access"},\n}`,
        ts: `// 1. Server-Side Confidential Client Config\nconst oidcConfig = {\n  issuer: '${iss}',\n  clientId: '${cid}',\n  clientSecret: process.env.OIDC_CLIENT_SECRET!, // Server env only\n  redirectUri: '${redir}',\n  scope: '${scope}',\n};`
      };
      const exchMap = {
        python: `# 2. Redirect to /authorize, then exchange code with client_secret (Basic Auth)\nresp = httpx.post(\n    "${iss}/token",\n    auth=("${cid}", os.environ["OIDC_CLIENT_SECRET"]),\n    data={"grant_type": "authorization_code", "redirect_uri": "${redir}", "code": code},\n)\ntokens = resp.json()`,
        go: `// 2. Build /authorize URL & exchange code on callback\nauthURL := oauth2Cfg.AuthCodeURL(state, oidc.Nonce(nonce))\n// On callback:\ntoken, err := oauth2Cfg.Exchange(ctx, code)`,
        ts: `// 2. Redirect to /authorize & exchange code on backend with Basic Auth\nconst basic = Buffer.from(\`${cid}:\${process.env.OIDC_CLIENT_SECRET}\`).toString('base64');\nconst res = await fetch('${iss}/token', {\n  method: 'POST',\n  headers: { Authorization: \`Basic \${basic}\`, 'Content-Type': 'application/x-www-form-urlencoded' },\n  body: new URLSearchParams({ grant_type: 'authorization_code', redirect_uri: '${redir}', code }),\n});\nconst { access_token, id_token, refresh_token } = await res.json();`
      };
      return [
        { id: 'setup', label: { ar: '1. إعداد العميل السري', en: '1. Server Config (client_secret)' }, code: setupMap[lang] || setupMap.ts },
        { id: 'exchange', label: { ar: '2. التفويض واستبدال الرمز', en: '2. Authorize & Code Exchange' }, code: exchMap[lang] || exchMap.ts },
        { id: 'userinfo', label: { ar: '3. نقطة /userinfo', en: '3. UserInfo (/userinfo)' }, code: userInfoSnippet(lang, iss) },
        { id: 'refresh', label: { ar: '4. تدوير Refresh Token', en: '4. Refresh Token' }, code: refreshSnippet(lang, iss, cid, true) },
        { id: 'logout', label: { ar: '5. تسجيل الخروج (Front & Back)', en: '5. Logout (Front & Back-Channel)' }, code: getLogoutSnippet(sdk, v) }
      ];
    }

    if (flowId === 'client-credentials') {
      const cfgMap = {
        python: `# 1. M2M Service Credentials (Server Environment Variables)\nTOKEN_URL = "${iss}/token"\nCLIENT_ID = "${cid}"\nCLIENT_SECRET = os.environ["OIDC_CLIENT_SECRET"]\nSCOPE = "api:read api:write"`,
        go: `// 1. Go M2M Client Credentials Config\ncfg := clientcredentials.Config{\n\tClientID:     "${cid}",\n\tClientSecret: os.Getenv("OIDC_CLIENT_SECRET"),\n\tTokenURL:     "${iss}/token",\n\tScopes:       []string{"api:read", "api:write"},\n}`,
        ts: `// 1. M2M Service Credentials (Backend Only — No End User)\nconst m2m = {\n  tokenEndpoint: '${iss}/token',\n  clientId: '${cid}',\n  clientSecret: process.env.OIDC_CLIENT_SECRET!,\n  scope: 'api:read api:write',\n};`
      };
      const tokMap = {
        python: `# 2. Request M2M Access Token (POST /token)\nresp = httpx.post(\n    "${iss}/token",\n    auth=("${cid}", os.environ["OIDC_CLIENT_SECRET"]),\n    data={"grant_type": "client_credentials", "scope": "api:read api:write"},\n)\naccess_token = resp.json()["access_token"]`,
        go: `// 2. Mint & Auto-Cache M2M Access Token\ntoken, err := cfg.Token(ctx)\n// Or use httpClient := cfg.Client(ctx) for automatic token refresh`,
        ts: `// 2. Request M2M Access Token (POST /token)\nconst basic = Buffer.from(\`${cid}:\${process.env.OIDC_CLIENT_SECRET}\`).toString('base64');\nconst res = await fetch('${iss}/token', {\n  method: 'POST',\n  headers: { Authorization: \`Basic \${basic}\`, 'Content-Type': 'application/x-www-form-urlencoded' },\n  body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'api:read api:write' }),\n});\nconst { access_token, expires_in } = await res.json();`
      };
      const apiMap = {
        python: `# 3. Call Protected Downstream API & Optional Revoke (No User Logout in M2M)\napi_res = httpx.get("${iss}/api/resource", headers={"Authorization": f"Bearer {access_token}"})\n# Optional revocation on shutdown:\nhttpx.post("${iss}/revoke", auth=("${cid}", os.environ["OIDC_CLIENT_SECRET"]), data={"token": access_token})`,
        ts: `// 3. Call Protected API & Optional Revoke (No User Logout in M2M)\nconst apiRes = await fetch('${iss}/api/resource', {\n  headers: { Authorization: \`Bearer \${access_token}\` },\n});\n// Optional token revocation:\nawait fetch('${iss}/revoke', {\n  method: 'POST',\n  headers: { Authorization: \`Basic \${basic}\`, 'Content-Type': 'application/x-www-form-urlencoded' },\n  body: new URLSearchParams({ token: access_token }),\n});`
      };
      return [
        { id: 'setup', label: { ar: '1. إعداد M2M', en: '1. M2M Client Config' }, code: cfgMap[lang] || cfgMap.ts },
        { id: 'token', label: { ar: '2. طلب Access Token', en: '2. Request Access Token (POST /token)' }, code: tokMap[lang] || tokMap.ts },
        { id: 'api', label: { ar: '3. استدعاء API وإلغاء التوكن', en: '3. Call API & Revoke Token' }, code: apiMap[lang] || apiMap.ts }
      ];
    }

    if (flowId === 'device-code') {
      const reqMap = {
        python: `# 1. Request device_code & short user_code (POST /device_authorization)\ndev = httpx.post("${iss}/device_authorization", data={"client_id": "${cid}", "scope": "${scope}"}).json()\n# Returns: device_code, user_code, verification_uri, interval`,
        go: `// 1. Request Device & User Code (RFC 8628)\ndevResp, err := oauth2Cfg.DeviceAuth(ctx)`,
        ts: `// 1. Request device_code & user_code (POST /device_authorization)\nconst res = await fetch('${iss}/device_authorization', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },\n  body: new URLSearchParams({ client_id: '${cid}', scope: '${scope}' }),\n});\nconst { device_code, user_code, verification_uri, interval } = await res.json();`
      };
      const dispCode = `// 2. Display Verification URI & User Code on TV / CLI / IoT Screen\n// Prompt the user to open verification_uri on their phone/laptop:\n//   URL : \${verification_uri}\n//   Code: \${user_code}\n// (Optional: render a QR code for verification_uri_complete)`;
      const pollMap = {
        python: `# 3. Poll POST /token every 'interval' seconds until approved\nwhile True:\n    time.sleep(dev.get("interval", 5))\n    r = httpx.post("${iss}/token", data={\n        "grant_type": "urn:ietf:params:oauth:grant-type:device_code",\n        "client_id": "${cid}",\n        "device_code": dev["device_code"],\n    })\n    if r.status_code == 200:\n        tokens = r.json()\n        break\n    if r.json().get("error") not in ("authorization_pending", "slow_down"):\n        raise RuntimeError(r.text)`,
        go: `// 3. Poll /token until the user approves on their phone\ntoken, err := oauth2Cfg.DeviceAccessToken(ctx, devResp)`,
        ts: `// 3. Poll POST /token every 'interval' seconds\nconst tokRes = await fetch('${iss}/token', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },\n  body: new URLSearchParams({\n    grant_type: 'urn:ietf:params:oauth:grant-type:device_code',\n    client_id: '${cid}',\n    device_code,\n  }),\n});\n// Keep polling on 'authorization_pending'; increase delay on 'slow_down'`
      };
      return [
        { id: 'req', label: { ar: '1. طلب رمز الجهاز', en: '1. Request Device Code' }, code: reqMap[lang] || reqMap.ts },
        { id: 'display', label: { ar: '2. عرض رمز التفعيل', en: '2. Display User Code' }, code: dispCode },
        { id: 'poll', label: { ar: '3. الاستعلام عن التوكن', en: '3. Poll POST /token' }, code: pollMap[lang] || pollMap.ts },
        { id: 'userinfo', label: { ar: '4. UserInfo و Refresh', en: '4. UserInfo & Refresh' }, code: `${userInfoSnippet(lang, iss)}\n\n${refreshSnippet(lang, iss, cid, false)}` },
        { id: 'logout', label: { ar: '5. إلغاء الجلسة والخروج', en: '5. Revoke & Logout' }, code: getLogoutSnippet(sdk, v) }
      ];
    }

    if (flowId === 'implicit') {
      return [
        {
          id: 'auth',
          label: { ar: '1. التفويض (#fragment)', en: '1. Authorize (#fragment)' },
          code: `// LEGACY / DEPRECATED in OAuth 2.1 — Prefer Code Flow with PKCE Public!\nconst authUrl = '${iss}/authorize?' + new URLSearchParams({\n  response_type: 'id_token token',\n  client_id: '${cid}',\n  redirect_uri: '${redir}',\n  scope: 'openid profile email',\n  state,\n  nonce,\n});\nwindow.location.assign(authUrl);`
        },
        {
          id: 'parse',
          label: { ar: '2. قراءة وفحص ID Token', en: '2. Parse & Validate #fragment' },
          code: `// Parse tokens directly from callback URL #fragment (no /token endpoint, no refresh_token)\nconst hash = new URLSearchParams(window.location.hash.slice(1));\nconst accessToken = hash.get('access_token');\nconst idToken = hash.get('id_token');\n// Verify state === savedState, verify id_token signature via JWKS, and verify nonce === savedNonce!`
        },
        {
          id: 'logout',
          label: { ar: '3. UserInfo والخروج الأمامي', en: '3. UserInfo & Front-Channel Logout' },
          code: `${userInfoSnippet(lang, iss)}\n\n${getLogoutSnippet(sdk, v)}`
        }
      ];
    }

    // Hybrid Flow (OIDC: code id_token)
    return [
      {
        id: 'auth',
        label: { ar: '1. التفويض الهجين (code id_token)', en: '1. Hybrid Authorize (code id_token)' },
        code: `// 1. Hybrid Authorize returns an immediate front-channel id_token + single-use code\nconst authUrl = '${iss}/authorize?' + new URLSearchParams({\n  response_type: 'code id_token',\n  client_id: '${cid}',\n  redirect_uri: '${redir}',\n  scope: '${scope}',\n  state,\n  nonce,\n});`
      },
      {
        id: 'chash',
        label: { ar: '2. فحص ID Token و c_hash', en: '2. Verify Front-Channel ID Token (c_hash)' },
        code: `// 2. Validate front-channel id_token BEFORE exchanging code\n// - Verify RS256/ES256 signature via JWKS\n// - Verify iss, aud, exp, and nonce === savedNonce\n// - Verify c_hash === Base64URL(leftMost128Bits(SHA256(code)))`
      },
      {
        id: 'exchange',
        label: { ar: '3. استبدال الرمز الخلفي', en: '3. Back-Channel Token Exchange' },
        code: `// 3. Exchange 'code' from backend with client_secret (Basic Auth)\nconst basic = Buffer.from(\`${cid}:\${process.env.OIDC_CLIENT_SECRET}\`).toString('base64');\nconst res = await fetch('${iss}/token', {\n  method: 'POST',\n  headers: { Authorization: \`Basic \${basic}\`, 'Content-Type': 'application/x-www-form-urlencoded' },\n  body: new URLSearchParams({ grant_type: 'authorization_code', redirect_uri: '${redir}', code }),\n});\nconst { access_token, id_token, refresh_token } = await res.json();`
      },
      {
        id: 'userinfo',
        label: { ar: '4. UserInfo و Refresh', en: '4. UserInfo & Refresh' },
        code: `${userInfoSnippet(lang, iss)}\n\n${refreshSnippet(lang, iss, cid, true)}`
      },
      {
        id: 'logout',
        label: { ar: '5. تسجيل الخروج (Front & Back)', en: '5. Logout (Front & Back-Channel)' },
        code: getLogoutSnippet(sdk, v)
      }
    ];
  }

  function getFlowView(sdk, flowId, vars) {
    const meta = FLOW_SPECS[flowId];
    if (!meta) return null;
    const isMobileOrSpa = sdk.category === 'mobile' || sdk.category === 'spa';
    const warning = meta.alwaysWarn || (isMobileOrSpa ? meta.mobileSpaWarn : null);
    return {
      specs: {
        clientType: meta.clientType,
        pkce: meta.pkce,
        authMethod: meta.authMethod,
        storage: meta.storage
      },
      warning,
      tabs: buildFlowTabs(sdk, flowId, vars)
    };
  }

  global.OIDCSdkFlows = { getFlowView, getLogoutSnippet };
})(window);
