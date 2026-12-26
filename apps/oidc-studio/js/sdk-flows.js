/* ==========================================================================
   SSK Labs — IAM Studio: Multi-Flow Code Generator for SDK Blueprints
   Generates idiomatic code for Confidential Code, Client Credentials (M2M),
   Device Authorization (RFC 8628), Implicit (Legacy), and Hybrid (OIDC)
   across Dart, Swift, Kotlin, TypeScript/JS, Python, Java, C#, and Go.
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
      storage: 'Secure Device Keychain / Encrypted File',
      mobileSpaWarn: null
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

  function buildCode(lang, flowId, v) {
    const iss = v.issuer;
    const cid = v.clientId;
    const redir = v.redirectUri;
    const scope = v.scope;

    if (flowId === 'client-credentials') {
      const map = {
        ts: `// Client Credentials (M2M) — Server-Side Only\nconst body = new URLSearchParams({\n  grant_type: 'client_credentials',\n  scope: 'api:read api:write',\n});\nconst basic = Buffer.from(\`${cid}:\${process.env.OIDC_CLIENT_SECRET}\`).toString('base64');\n\nconst res = await fetch('${iss}/token', {\n  method: 'POST',\n  headers: {\n    Authorization: \`Basic \${basic}\`,\n    'Content-Type': 'application/x-www-form-urlencoded',\n  },\n  body,\n});\nconst { access_token, expires_in } = await res.json();`,
        python: `# Client Credentials (M2M) — Server-Side Only\nimport os, httpx\n\nresp = httpx.post(\n    "${iss}/token",\n    auth=("${cid}", os.environ["OIDC_CLIENT_SECRET"]),\n    data={"grant_type": "client_credentials", "scope": "api:read api:write"},\n    timeout=10,\n)\nresp.raise_for_status()\ntoken = resp.json()["access_token"]`,
        java: `// Client Credentials (M2M) — Java HttpClient\nString basic = Base64.getEncoder().encodeToString(\n    ("${cid}:" + System.getenv("OIDC_CLIENT_SECRET")).getBytes(StandardCharsets.UTF_8));\nHttpRequest req = HttpRequest.newBuilder(URI.create("${iss}/token"))\n    .header("Authorization", "Basic " + basic)\n    .header("Content-Type", "application/x-www-form-urlencoded")\n    .POST(HttpRequest.BodyPublishers.ofString("grant_type=client_credentials&scope=api:read"))\n    .build();\nHttpResponse<String> res = HttpClient.newHttpClient().send(req, HttpResponse.BodyHandlers.ofString());`,
        csharp: `// Client Credentials (M2M) — .NET 8 HttpClient\nusing var client = new HttpClient();\nvar creds = Convert.ToBase64String(Encoding.UTF8.GetBytes($"${cid}:{Environment.GetEnvironmentVariable("OIDC_CLIENT_SECRET")}"));\nclient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Basic", creds);\n\nvar res = await client.PostAsync("${iss}/token", new FormUrlEncodedContent(new Dictionary<string, string> {\n    ["grant_type"] = "client_credentials",\n    ["scope"] = "api:read api:write"\n}));\nvar json = await res.Content.ReadAsStringAsync();`,
        go: `// Client Credentials (M2M) — Go x/oauth2/clientcredentials\ncfg := clientcredentials.Config{\n\tClientID:     "${cid}",\n\tClientSecret: os.Getenv("OIDC_CLIENT_SECRET"),\n\tTokenURL:     "${iss}/token",\n\tScopes:       []string{"api:read", "api:write"},\n}\ntoken, err := cfg.Token(ctx)\n// token.AccessToken is cached and auto-renewed by cfg.Client(ctx)`,
        dart: `// M2M Client Credentials MUST run on your backend (not in Flutter client).\n// Call your backend endpoint, which authenticates with client_secret:\nfinal res = await http.post(\n  Uri.parse('${iss}/token'),\n  headers: {'Content-Type': 'application/x-www-form-urlencoded'},\n  body: {\n    'grant_type': 'client_credentials',\n    'client_id': '${cid}',\n    'client_secret': const String.fromEnvironment('OIDC_CLIENT_SECRET'),\n    'scope': 'api:read',\n  },\n);`,
        swift: `// M2M Client Credentials MUST run on a backend service (never ship secrets in iOS).\nvar req = URLRequest(url: URL(string: "${iss}/token")!)\nreq.httpMethod = "POST"\nreq.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")\nreq.httpBody = "grant_type=client_credentials&client_id=${cid}&client_secret=\\(secret)&scope=api:read".data(using: .utf8)\nlet (data, _) = try await URLSession.shared.data(for: req)`,
        kotlin: `// M2M Client Credentials MUST run on a backend service (never ship secrets in Android).\nval body = FormBody.Builder()\n    .add("grant_type", "client_credentials")\n    .add("client_id", "${cid}")\n    .add("client_secret", System.getenv("OIDC_CLIENT_SECRET"))\n    .add("scope", "api:read")\n    .build()\nval req = Request.Builder().url("${iss}/token").post(body).build()\nval res = OkHttpClient().newCall(req).execute()`
      };
      return map[lang] || map.ts;
    }

    if (flowId === 'code-confidential') {
      const map = {
        ts: `// 1. Redirect user to /authorize\nconst authUrl = '${iss}/authorize?' + new URLSearchParams({\n  response_type: 'code',\n  client_id: '${cid}',\n  redirect_uri: '${redir}',\n  scope: '${scope}',\n  state,\n  nonce,\n});\n\n// 2. Backend callback: exchange code with client_secret (Basic Auth)\nconst basic = Buffer.from(\`${cid}:\${process.env.OIDC_CLIENT_SECRET}\`).toString('base64');\nconst res = await fetch('${iss}/token', {\n  method: 'POST',\n  headers: {\n    Authorization: \`Basic \${basic}\`,\n    'Content-Type': 'application/x-www-form-urlencoded',\n  },\n  body: new URLSearchParams({\n    grant_type: 'authorization_code',\n    redirect_uri: '${redir}',\n    code,\n  }),\n});\nconst { access_token, id_token, refresh_token } = await res.json();`,
        python: `# Confidential Code Flow (Server-Side — FastAPI / Authlib)\nimport os, httpx\n\n# Exchange single-use authorization code using client_secret_basic\nresp = httpx.post(\n    "${iss}/token",\n    auth=("${cid}", os.environ["OIDC_CLIENT_SECRET"]),\n    data={\n        "grant_type": "authorization_code",\n        "redirect_uri": "${redir}",\n        "code": code,\n    },\n)\nresp.raise_for_status()\ntokens = resp.json()  # access_token, id_token, refresh_token`,
        java: `// Confidential Code Flow — Spring / Java Backend\nString basic = Base64.getEncoder().encodeToString(\n    ("${cid}:" + System.getenv("OIDC_CLIENT_SECRET")).getBytes(StandardCharsets.UTF_8));\nString form = "grant_type=authorization_code&redirect_uri=" + URLEncoder.encode("${redir}", UTF_8) + "&code=" + code;\nHttpRequest req = HttpRequest.newBuilder(URI.create("${iss}/token"))\n    .header("Authorization", "Basic " + basic)\n    .header("Content-Type", "application/x-www-form-urlencoded")\n    .POST(HttpRequest.BodyPublishers.ofString(form))\n    .build();`,
        csharp: `// Confidential Code Flow — ASP.NET Core OIDC\nbuilder.Services.AddAuthentication().AddOpenIdConnect(options => {\n    options.Authority = "${iss}";\n    options.ClientId = "${cid}";\n    options.ClientSecret = builder.Configuration["Oidc:ClientSecret"];\n    options.ResponseType = "code";\n    options.UsePkce = true; // Defense-in-depth\n    options.SaveTokens = true;\n});`,
        go: `// Confidential Code Flow — Go x/oauth2 + coreos/go-oidc\noauth2Cfg := oauth2.Config{\n\tClientID:     "${cid}",\n\tClientSecret: os.Getenv("OIDC_CLIENT_SECRET"),\n\tRedirectURL:  "${redir}",\n\tEndpoint:     provider.Endpoint(),\n\tScopes:       []string{oidc.ScopeOpenID, "profile", "email", "offline_access"},\n}\ntoken, err := oauth2Cfg.Exchange(ctx, code)`,
        dart: `// Confidential Code Flow requires a BFF backend (never embed client_secret in Flutter).\n// 1. Complete /authorize on device to get 'code', then send 'code' to YOUR backend:\nfinal res = await http.post(\n  Uri.parse('https://your-bff.example.com/auth/exchange'),\n  headers: {'Content-Type': 'application/json'},\n  body: jsonEncode({'code': authCode, 'redirect_uri': '${redir}'}),\n);`,
        swift: `// Confidential Code Flow requires a BFF backend (never embed client_secret in iOS).\n// Send the authorization code from ASWebAuthenticationSession to your backend:\nvar req = URLRequest(url: URL(string: "https://your-bff.example.com/auth/exchange")!)\nreq.httpMethod = "POST"\nreq.httpBody = try JSONEncoder().encode(["code": authCode, "redirect_uri": "${redir}"])`,
        kotlin: `// Confidential Code Flow requires a BFF backend (never embed client_secret in Android).\n// Send the authorization code from Chrome Custom Tabs to your backend:\nval json = JSONObject().put("code", authCode).put("redirect_uri", "${redir}")\nval req = Request.Builder().url("https://your-bff.example.com/auth/exchange")\n    .post(json.toString().toRequestBody("application/json".toMediaType())).build()`
      };
      return map[lang] || map.ts;
    }

    if (flowId === 'device-code') {
      const map = {
        ts: `// Device Authorization Flow (RFC 8628)\n// 1. Request device_code & user_code\nconst devRes = await fetch('${iss}/device_authorization', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },\n  body: new URLSearchParams({ client_id: '${cid}', scope: '${scope}' }),\n});\nconst { device_code, user_code, verification_uri, interval } = await devRes.json();\nconsole.log(\`Visit \${verification_uri} and enter code: \${user_code}\`);\n\n// 2. Poll POST /token every 'interval' seconds until approved\nconst tokRes = await fetch('${iss}/token', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },\n  body: new URLSearchParams({\n    grant_type: 'urn:ietf:params:oauth:grant-type:device_code',\n    client_id: '${cid}',\n    device_code,\n  }),\n});\nconst tokens = await tokRes.json();`,
        python: `# Device Authorization Flow (RFC 8628)\nimport time, httpx\n\ndev = httpx.post("${iss}/device_authorization", data={"client_id": "${cid}", "scope": "${scope}"}).json()\nprint(f"Go to {dev['verification_uri']} and enter code: {dev['user_code']}")\n\nwhile True:\n    time.sleep(dev.get("interval", 5))\n    r = httpx.post("${iss}/token", data={\n        "grant_type": "urn:ietf:params:oauth:grant-type:device_code",\n        "client_id": "${cid}",\n        "device_code": dev["device_code"],\n    })\n    if r.status_code == 200:\n        tokens = r.json()\n        break\n    if r.json().get("error") not in ("authorization_pending", "slow_down"):\n        raise RuntimeError(r.text)`,
        go: `// Device Authorization Flow (RFC 8628)\ndevResp, err := oauth2Cfg.DeviceAuth(ctx)\nfmt.Printf("Visit %s and enter code: %s\\n", devResp.VerificationURI, devResp.UserCode)\ntoken, err := oauth2Cfg.DeviceAccessToken(ctx, devResp)`,
        csharp: `// Device Authorization Flow (RFC 8628)\nvar dev = await client.PostAsync("${iss}/device_authorization", new FormUrlEncodedContent(new Dictionary<string, string> {\n    ["client_id"] = "${cid}",\n    ["scope"] = "${scope}"\n}));\n// Display user_code + verification_uri, then poll /token with grant_type=urn:ietf:params:oauth:grant-type:device_code`,
        java: `// Device Authorization Flow (RFC 8628)\n// 1. POST ${iss}/device_authorization (client_id=${cid}&scope=${scope})\n// 2. Display user_code & verification_uri to user\n// 3. Poll POST ${iss}/token with:\n//    grant_type=urn:ietf:params:oauth:grant-type:device_code&client_id=${cid}&device_code=<device_code>`,
        dart: `// Device Authorization Flow (RFC 8628) — Smart TV / CLI / Kiosk\nfinal dev = jsonDecode((await http.post(\n  Uri.parse('${iss}/device_authorization'),\n  body: {'client_id': '${cid}', 'scope': '${scope}'},\n)).body);\n// Show dev['user_code'] and dev['verification_uri'], then poll /token with device_code`,
        swift: `// Device Authorization Flow (RFC 8628) — Apple TV / CLI\n// 1. POST ${iss}/device_authorization (client_id=${cid}&scope=${scope})\n// 2. Display user_code & verification_uri on screen\n// 3. Poll POST ${iss}/token with grant_type=urn:ietf:params:oauth:grant-type:device_code`,
        kotlin: `// Device Authorization Flow (RFC 8628) — Android TV / IoT\n// 1. POST ${iss}/device_authorization (client_id=${cid}&scope=${scope})\n// 2. Display user_code & verification_uri on TV screen\n// 3. Poll POST ${iss}/token with grant_type=urn:ietf:params:oauth:grant-type:device_code`
      };
      return map[lang] || map.ts;
    }

    if (flowId === 'implicit') {
      return `// LEGACY / DEPRECATED in OAuth 2.1 — Prefer Code Flow with PKCE Public!\n// 1. Redirect browser directly to /authorize with response_type=id_token token\nconst authUrl = '${iss}/authorize?' + new URLSearchParams({\n  response_type: 'id_token token',\n  client_id: '${cid}',\n  redirect_uri: '${redir}',\n  scope: 'openid profile email',\n  state,\n  nonce,\n});\n\n// 2. On callback page, parse tokens directly from window.location.hash (#fragment)\nconst hash = new URLSearchParams(window.location.hash.slice(1));\nconst accessToken = hash.get('access_token');\nconst idToken = hash.get('id_token'); // Must validate signature + nonce!`;
    }

    // Hybrid Flow (OIDC: response_type=code id_token)
    const map = {
      ts: `// Hybrid Flow (OIDC: response_type=code id_token)\n// 1. Authorize request returns immediate front-channel id_token + code\nconst authUrl = '${iss}/authorize?' + new URLSearchParams({\n  response_type: 'code id_token',\n  client_id: '${cid}',\n  redirect_uri: '${redir}',\n  scope: '${scope}',\n  state,\n  nonce,\n});\n\n// 2. Verify front-channel id_token signature, nonce, AND c_hash === base64url(leftHalf(sha256(code)))\n// 3. Exchange 'code' on backend at POST ${iss}/token with client_secret for access_token & refresh_token`,
      csharp: `// Hybrid Flow (OIDC) — ASP.NET Core\nbuilder.Services.AddAuthentication().AddOpenIdConnect(options => {\n    options.Authority = "${iss}";\n    options.ClientId = "${cid}";\n    options.ClientSecret = builder.Configuration["Oidc:ClientSecret"];\n    options.ResponseType = "code id_token";\n    options.SaveTokens = true;\n});`,
      python: `# Hybrid Flow (OIDC: response_type=code id_token)\n# 1. Redirect user to ${iss}/authorize?response_type=code+id_token&client_id=${cid}&...\n# 2. Validate front-channel id_token (signature, iss, aud, nonce, c_hash against code)\n# 3. Back-channel exchange code + client_secret at POST ${iss}/token`,
      java: `// Hybrid Flow (OIDC: response_type=code id_token)\n// 1. Request response_type=code id_token at ${iss}/authorize\n// 2. Validate front-channel id_token signature + nonce + c_hash\n// 3. Exchange authorization code + client_secret at POST ${iss}/token`
    };
    return map[lang] || map.ts;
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
      code: buildCode(langKey(sdk), flowId, vars)
    };
  }

  global.OIDCSdkFlows = { getFlowView };
})(window);
