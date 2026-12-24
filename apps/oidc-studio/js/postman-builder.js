/* ==========================================================================
   SSK Labs — OIDC Studio: Postman Collection v2.1 Generator
   Generates richly documented, ready-to-import Postman Collections for all
   6 OAuth 2.0 / OIDC Grant Flows with collection variables & test scripts.
   ========================================================================== */

(function (global) {
  'use strict';

  const SCHEMA_V21 = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';

  function reqItem(name, method, rawUrl, opts) {
    const o = opts || {};
    const item = {
      name,
      request: {
        method,
        header: o.headers || [],
        url: { raw: rawUrl },
        description: o.description || ''
      },
      response: []
    };
    if (o.auth) item.request.auth = o.auth;
    if (o.urlencoded) {
      item.request.body = {
        mode: 'urlencoded',
        urlencoded: o.urlencoded.map(([key, value, description]) => ({
          key,
          value,
          type: 'text',
          description: description || ''
        }))
      };
    }
    if (o.testScript && o.testScript.length) {
      item.event = [
        {
          listen: 'test',
          script: {
            type: 'text/javascript',
            exec: o.testScript
          }
        }
      ];
    }
    return item;
  }

  const SAVE_TOKENS_SCRIPT = [
    'if (pm.response.code === 200) {',
    '  const json = pm.response.json();',
    '  if (json.access_token) pm.collectionVariables.set("access_token", json.access_token);',
    '  if (json.id_token) pm.collectionVariables.set("id_token", json.id_token);',
    '  if (json.refresh_token) pm.collectionVariables.set("refresh_token", json.refresh_token);',
    '}'
  ];

  const DISCOVERY_SCRIPT = [
    'if (pm.response.code === 200) {',
    '  const doc = pm.response.json();',
    '  if (doc.authorization_endpoint) pm.collectionVariables.set("authorization_endpoint", doc.authorization_endpoint);',
    '  if (doc.token_endpoint) pm.collectionVariables.set("token_endpoint", doc.token_endpoint);',
    '  if (doc.userinfo_endpoint) pm.collectionVariables.set("userinfo_endpoint", doc.userinfo_endpoint);',
    '  if (doc.jwks_uri) pm.collectionVariables.set("jwks_uri", doc.jwks_uri);',
    '  if (doc.revocation_endpoint) pm.collectionVariables.set("revocation_endpoint", doc.revocation_endpoint);',
    '  if (doc.introspection_endpoint) pm.collectionVariables.set("introspection_endpoint", doc.introspection_endpoint);',
    '  if (doc.device_authorization_endpoint) pm.collectionVariables.set("device_authorization_endpoint", doc.device_authorization_endpoint);',
    '  if (doc.end_session_endpoint) pm.collectionVariables.set("end_session_endpoint", doc.end_session_endpoint);',
    '}'
  ];

  function commonDiscoveryItems() {
    return [
      reqItem(
        '01. OIDC Discovery (GET /.well-known/openid-configuration)',
        'GET',
        '{{issuer}}/.well-known/openid-configuration',
        {
          headers: [{ key: 'Accept', value: 'application/json' }],
          description: 'Fetches RFC 8414 / OIDC Discovery metadata and automatically populates all endpoint collection variables (`authorization_endpoint`, `token_endpoint`, `userinfo_endpoint`, `jwks_uri`, `revocation_endpoint`, etc.).',
          testScript: DISCOVERY_SCRIPT
        }
      ),
      reqItem(
        '02. Public Signing Keys (GET JWKS)',
        'GET',
        '{{jwks_uri}}',
        {
          headers: [{ key: 'Accept', value: 'application/json' }],
          description: 'Retrieves the Identity Provider public signing keys (JSON Web Key Set) used to verify JWT signatures locally by matching `header.kid`. Cache these keys in production; do not fetch per request.'
        }
      )
    ];
  }

  function userInfoItem(prefix) {
    return reqItem(
      `${prefix}. Query UserInfo (GET /userinfo)`,
      'GET',
      '{{userinfo_endpoint}}',
      {
        headers: [
          { key: 'Authorization', value: 'Bearer {{access_token}}' },
          { key: 'Accept', value: 'application/json' }
        ],
        description: 'Calls the OIDC `/userinfo` endpoint with the active `Bearer {{access_token}}` to retrieve standard profile claims (`sub`, `name`, `email`, etc.).'
      }
    );
  }

  function revokeItem(prefix, useBasicAuth) {
    return reqItem(
      `${prefix}. Revoke Token (POST /revoke — RFC 7009)`,
      'POST',
      '{{revocation_endpoint}}',
      {
        auth: useBasicAuth ? {
          type: 'basic',
          basic: [
            { key: 'username', value: '{{client_id}}', type: 'string' },
            { key: 'password', value: '{{client_secret}}', type: 'string' }
          ]
        } : undefined,
        headers: [{ key: 'Content-Type', value: 'application/x-www-form-urlencoded' }],
        urlencoded: [
          ['token', '{{refresh_token}}', 'Token to revoke (refresh_token or access_token)'],
          ['token_type_hint', 'refresh_token', 'Optional hint: refresh_token or access_token'],
          ...(useBasicAuth ? [] : [['client_id', '{{client_id}}', 'Public client identifier (no client_secret)']])
        ],
        description: 'Revokes an active `refresh_token` or `access_token` per RFC 7009 (call during sign-out or suspected compromise).'
      }
    );
  }

  function introspectItem(prefix) {
    return reqItem(
      `${prefix}. Introspect Token (POST /introspect — RFC 7662)`,
      'POST',
      '{{introspection_endpoint}}',
      {
        auth: {
          type: 'basic',
          basic: [
            { key: 'username', value: '{{client_id}}', type: 'string' },
            { key: 'password', value: '{{client_secret}}', type: 'string' }
          ]
        },
        headers: [{ key: 'Content-Type', value: 'application/x-www-form-urlencoded' }],
        urlencoded: [
          ['token', '{{access_token}}', 'Opaque or JWT token to introspect'],
          ['token_type_hint', 'access_token', 'Optional hint']
        ],
        description: 'Queries the authorization server (RFC 7662) to check whether an opaque or revocable token is currently `active: true`.'
      }
    );
  }

  function logoutItem(prefix) {
    return reqItem(
      `${prefix}. RP-Initiated Logout (GET /logout)`,
      'GET',
      '{{end_session_endpoint}}?id_token_hint={{id_token}}&post_logout_redirect_uri={{redirect_uri}}',
      {
        description: 'Open this URL in a browser to terminate the user session at the Identity Provider (OIDC RP-Initiated Logout 1.0).'
      }
    );
  }

  function buildCollection(flowId, ctx) {
    const issuer = (ctx.issuer || 'https://your-idp.example.com').replace(/\/+$/, '');
    const clientId = ctx.clientId || 'ssk-public-pkce-client';
    const redirectUri = ctx.redirectUri || 'http://localhost:8000/apps/oidc-studio/callback.html';
    const scope = ctx.scope || 'openid profile email offline_access';

    const baseVars = [
      { key: 'issuer', value: issuer },
      { key: 'authorization_endpoint', value: ctx.authorizationEndpoint || `${issuer}/authorize` },
      { key: 'token_endpoint', value: ctx.tokenEndpoint || `${issuer}/token` },
      { key: 'userinfo_endpoint', value: ctx.userinfoEndpoint || `${issuer}/userinfo` },
      { key: 'jwks_uri', value: ctx.jwksUri || `${issuer}/.well-known/jwks.json` },
      { key: 'revocation_endpoint', value: `${issuer}/revoke` },
      { key: 'introspection_endpoint', value: `${issuer}/introspect` },
      { key: 'device_authorization_endpoint', value: `${issuer}/device_authorization` },
      { key: 'end_session_endpoint', value: `${issuer}/logout` },
      { key: 'client_id', value: clientId },
      { key: 'redirect_uri', value: redirectUri },
      { key: 'scope', value: scope },
      { key: 'state', value: ctx.oauthState || 'random-csrf-state-value' },
      { key: 'nonce', value: ctx.nonce || 'random-replay-nonce-value' },
      { key: 'access_token', value: '' },
      { key: 'id_token', value: '' },
      { key: 'refresh_token', value: '' }
    ];

    if (flowId === 'pkce-public') {
      const vars = [
        ...baseVars,
        { key: 'code_verifier', value: ctx.verifier || 'replace-with-43-to-128-char-random-verifier' },
        { key: 'code_challenge', value: ctx.challenge || 'replace-with-base64url-sha256-challenge' },
        { key: 'authorization_code', value: ctx.authCode || '' }
      ];
      return {
        filename: 'ssk-code-flow-pkce-public.postman_collection.json',
        collection: {
          info: {
            name: 'SSK IAM — Code Flow with PKCE Public (OAuth 2.1)',
            description: 'Complete OAuth 2.1 / OIDC **Public Client Authorization Code + PKCE S256** collection (`token_endpoint_auth_method: none`, zero `client_secret`).\n\n### Quick Start\n1. Run **01. OIDC Discovery** to auto-populate endpoint variables.\n2. Open **03. Authorization Request** URL in a browser, sign in, and paste the returned `code` into `authorization_code`.\n3. Run **04. Token Exchange** (auto-saves `access_token`, `id_token`, `refresh_token`).\n4. Run **05. UserInfo**, **06. Refresh Token Rotation**, and **07. Revoke Token**.',
            schema: SCHEMA_V21
          },
          variable: vars,
          item: [
            ...commonDiscoveryItems(),
            reqItem(
              '03. Authorization Request (GET /authorize — Open in Browser)',
              'GET',
              '{{authorization_endpoint}}?response_type=code&client_id={{client_id}}&redirect_uri={{redirect_uri}}&scope={{scope}}&code_challenge={{code_challenge}}&code_challenge_method=S256&state={{state}}&nonce={{nonce}}',
              {
                description: 'Browser-facing authorization request. Open this URL in a browser (not Postman Send), sign in, verify the returned `state`, and copy the single-use `code` parameter into the `authorization_code` collection variable.'
              }
            ),
            reqItem(
              '04. Token Exchange (POST /token — Public PKCE, No Secret)',
              'POST',
              '{{token_endpoint}}',
              {
                headers: [{ key: 'Content-Type', value: 'application/x-www-form-urlencoded' }],
                urlencoded: [
                  ['grant_type', 'authorization_code', 'OAuth 2.1 authorization code grant'],
                  ['client_id', '{{client_id}}', 'Public client identifier'],
                  ['redirect_uri', '{{redirect_uri}}', 'Must exactly match the /authorize redirect_uri'],
                  ['code', '{{authorization_code}}', 'Single-use code returned to redirect_uri'],
                  ['code_verifier', '{{code_verifier}}', 'Original 43–128 char PKCE verifier (SHA-256 must match code_challenge)']
                ],
                description: 'Exchanges the single-use `authorization_code` + `code_verifier` for `access_token`, `id_token`, and `refresh_token` with **no `client_secret`**. Test script automatically saves the returned tokens.',
                testScript: SAVE_TOKENS_SCRIPT
              }
            ),
            userInfoItem('05'),
            reqItem(
              '06. Refresh Token Rotation (POST /token — No Secret)',
              'POST',
              '{{token_endpoint}}',
              {
                headers: [{ key: 'Content-Type', value: 'application/x-www-form-urlencoded' }],
                urlencoded: [
                  ['grant_type', 'refresh_token', 'Refresh token grant'],
                  ['client_id', '{{client_id}}', 'Public client identifier'],
                  ['refresh_token', '{{refresh_token}}', 'Current active refresh_token']
                ],
                description: 'Rotates the `refresh_token` and mints a fresh `access_token` (and new `refresh_token` when rotation is enabled). Replaying the previous `refresh_token` should be rejected by the IdP.',
                testScript: SAVE_TOKENS_SCRIPT
              }
            ),
            revokeItem('07', false),
            logoutItem('08')
          ]
        }
      };
    }

    if (flowId === 'code-confidential') {
      const vars = [
        ...baseVars,
        { key: 'client_secret', value: 'replace-with-your-client-secret' },
        { key: 'authorization_code', value: '' }
      ];
      return {
        filename: 'ssk-code-flow-confidential.postman_collection.json',
        collection: {
          info: {
            name: 'SSK IAM — Code Flow (Confidential Client)',
            description: 'Server-side **Confidential Authorization Code Flow** authenticating at `/token` with `client_secret` (HTTP Basic Auth).\n\n> Never use `client_secret` inside SPAs or mobile apps.',
            schema: SCHEMA_V21
          },
          variable: vars,
          item: [
            ...commonDiscoveryItems(),
            reqItem(
              '03. Authorization Request (GET /authorize — Open in Browser)',
              'GET',
              '{{authorization_endpoint}}?response_type=code&client_id={{client_id}}&redirect_uri={{redirect_uri}}&scope={{scope}}&state={{state}}&nonce={{nonce}}',
              {
                description: 'Open in a browser to authenticate the user and capture the single-use `code` into `authorization_code`.'
              }
            ),
            reqItem(
              '04. Token Exchange (POST /token — client_secret_basic)',
              'POST',
              '{{token_endpoint}}',
              {
                auth: {
                  type: 'basic',
                  basic: [
                    { key: 'username', value: '{{client_id}}', type: 'string' },
                    { key: 'password', value: '{{client_secret}}', type: 'string' }
                  ]
                },
                headers: [{ key: 'Content-Type', value: 'application/x-www-form-urlencoded' }],
                urlencoded: [
                  ['grant_type', 'authorization_code', 'Authorization code grant'],
                  ['redirect_uri', '{{redirect_uri}}', 'Must match /authorize redirect_uri'],
                  ['code', '{{authorization_code}}', 'Single-use authorization code']
                ],
                description: 'Backend-to-IdP token exchange authenticated via HTTP Basic (`client_id:client_secret`). Auto-saves returned tokens.',
                testScript: SAVE_TOKENS_SCRIPT
              }
            ),
            userInfoItem('05'),
            reqItem(
              '06. Refresh Token (POST /token — client_secret_basic)',
              'POST',
              '{{token_endpoint}}',
              {
                auth: {
                  type: 'basic',
                  basic: [
                    { key: 'username', value: '{{client_id}}', type: 'string' },
                    { key: 'password', value: '{{client_secret}}', type: 'string' }
                  ]
                },
                headers: [{ key: 'Content-Type', value: 'application/x-www-form-urlencoded' }],
                urlencoded: [
                  ['grant_type', 'refresh_token', 'Refresh grant'],
                  ['refresh_token', '{{refresh_token}}', 'Active refresh token']
                ],
                description: 'Mints fresh tokens from the backend using `refresh_token` + Basic Auth.',
                testScript: SAVE_TOKENS_SCRIPT
              }
            ),
            introspectItem('07'),
            revokeItem('08', true),
            logoutItem('09')
          ]
        }
      };
    }

    if (flowId === 'client-credentials') {
      const vars = [
        ...baseVars.map(v => (v.key === 'scope' ? { key: 'scope', value: 'api:read api:write' } : v)),
        { key: 'client_secret', value: 'replace-with-your-m2m-secret' },
        { key: 'api_resource_url', value: `${issuer}/api/resource` }
      ];
      return {
        filename: 'ssk-client-credentials-m2m.postman_collection.json',
        collection: {
          info: {
            name: 'SSK IAM — Client Credentials (M2M)',
            description: 'Machine-to-Machine (`grant_type=client_credentials`) collection for backend services, daemons, and cron jobs. No end-user login and no `id_token` / `refresh_token`.',
            schema: SCHEMA_V21
          },
          variable: vars,
          item: [
            ...commonDiscoveryItems(),
            reqItem(
              '03. Request M2M Access Token (POST /token)',
              'POST',
              '{{token_endpoint}}',
              {
                auth: {
                  type: 'basic',
                  basic: [
                    { key: 'username', value: '{{client_id}}', type: 'string' },
                    { key: 'password', value: '{{client_secret}}', type: 'string' }
                  ]
                },
                headers: [{ key: 'Content-Type', value: 'application/x-www-form-urlencoded' }],
                urlencoded: [
                  ['grant_type', 'client_credentials', 'M2M grant type'],
                  ['scope', '{{scope}}', 'Requested API scopes']
                ],
                description: 'Authenticates the service using `client_id` + `client_secret` and returns a short-lived M2M `access_token` (`sub === client_id`).',
                testScript: SAVE_TOKENS_SCRIPT
              }
            ),
            reqItem(
              '04. Call Protected API (GET Resource)',
              'GET',
              '{{api_resource_url}}',
              {
                headers: [
                  { key: 'Authorization', value: 'Bearer {{access_token}}' },
                  { key: 'Accept', value: 'application/json' }
                ],
                description: 'Calls your protected downstream API using the M2M `Bearer {{access_token}}`.'
              }
            ),
            introspectItem('05'),
            revokeItem('06', true)
          ]
        }
      };
    }

    if (flowId === 'device-code') {
      const vars = [
        ...baseVars,
        { key: 'device_code', value: '' },
        { key: 'user_code', value: '' }
      ];
      return {
        filename: 'ssk-device-authorization-rfc8628.postman_collection.json',
        collection: {
          info: {
            name: 'SSK IAM — Device Authorization Flow (RFC 8628)',
            description: 'OAuth 2.0 **Device Authorization Grant** for Smart TVs, CLIs, and input-constrained IoT devices.\n\n1. Run **03. Request Device Code** (`device_code` & `user_code` are auto-saved).\n2. Visit `verification_uri` on a phone/browser and approve `user_code`.\n3. Poll **04. Poll Token Endpoint** until HTTP 200.',
            schema: SCHEMA_V21
          },
          variable: vars,
          item: [
            ...commonDiscoveryItems(),
            reqItem(
              '03. Request Device & User Code (POST /device_authorization)',
              'POST',
              '{{device_authorization_endpoint}}',
              {
                headers: [{ key: 'Content-Type', value: 'application/x-www-form-urlencoded' }],
                urlencoded: [
                  ['client_id', '{{client_id}}', 'Device client identifier'],
                  ['scope', '{{scope}}', 'Requested scopes']
                ],
                description: 'Initiates RFC 8628 and returns `device_code`, `user_code`, `verification_uri`, and polling `interval`.',
                testScript: [
                  'if (pm.response.code === 200) {',
                  '  const j = pm.response.json();',
                  '  if (j.device_code) pm.collectionVariables.set("device_code", j.device_code);',
                  '  if (j.user_code) pm.collectionVariables.set("user_code", j.user_code);',
                  '}'
                ]
              }
            ),
            reqItem(
              '04. Poll Token Endpoint (POST /token — device_code)',
              'POST',
              '{{token_endpoint}}',
              {
                headers: [{ key: 'Content-Type', value: 'application/x-www-form-urlencoded' }],
                urlencoded: [
                  ['grant_type', 'urn:ietf:params:oauth:grant-type:device_code', 'RFC 8628 device grant'],
                  ['client_id', '{{client_id}}', 'Device client identifier'],
                  ['device_code', '{{device_code}}', 'Device code from Step 03']
                ],
                description: 'Polls `/token` every `interval` seconds. Returns `authorization_pending` until the user approves `user_code`, then returns `access_token`, `id_token`, and `refresh_token`.',
                testScript: SAVE_TOKENS_SCRIPT
              }
            ),
            userInfoItem('05'),
            reqItem(
              '06. Refresh Token (POST /token)',
              'POST',
              '{{token_endpoint}}',
              {
                headers: [{ key: 'Content-Type', value: 'application/x-www-form-urlencoded' }],
                urlencoded: [
                  ['grant_type', 'refresh_token', 'Refresh grant'],
                  ['client_id', '{{client_id}}', 'Device client identifier'],
                  ['refresh_token', '{{refresh_token}}', 'Active refresh token']
                ],
                description: 'Refreshes the device session without prompting the user again.',
                testScript: SAVE_TOKENS_SCRIPT
              }
            ),
            revokeItem('07', false)
          ]
        }
      };
    }

    if (flowId === 'implicit') {
      return {
        filename: 'ssk-implicit-flow-legacy.postman_collection.json',
        collection: {
          info: {
            name: 'SSK IAM — Implicit Flow (Legacy / Deprecated)',
            description: '**Legacy / Deprecated in OAuth 2.1.** Included for reference and migration testing only. Prefer **Code Flow with PKCE Public** for all new apps.',
            schema: SCHEMA_V21
          },
          variable: baseVars,
          item: [
            ...commonDiscoveryItems(),
            reqItem(
              '03. Legacy Authorize Request (GET /authorize — #fragment)',
              'GET',
              '{{authorization_endpoint}}?response_type=id_token%20token&client_id={{client_id}}&redirect_uri={{redirect_uri}}&scope=openid%20profile%20email&state={{state}}&nonce={{nonce}}',
              {
                description: 'Open in a browser. Tokens (`id_token` & `access_token`) are returned directly in the callback URL `#fragment` with no `/token` exchange and no `refresh_token`. Copy `access_token` into the collection variable to test `/userinfo`.'
              }
            ),
            userInfoItem('04')
          ]
        }
      };
    }

    // Default: hybrid
    const vars = [
      ...baseVars,
      { key: 'client_secret', value: 'replace-with-your-client-secret' },
      { key: 'authorization_code', value: '' }
    ];
    return {
      filename: 'ssk-hybrid-flow-oidc.postman_collection.json',
      collection: {
        info: {
          name: 'SSK IAM — Hybrid Flow (OIDC: code id_token)',
          description: 'OIDC **Hybrid Flow** (`response_type=code id_token`): returns an immediate front-channel `id_token` (verify `c_hash` against `code`) AND a `code` for back-channel `/token` exchange.',
          schema: SCHEMA_V21
        },
        variable: vars,
        item: [
          ...commonDiscoveryItems(),
          reqItem(
            '03. Hybrid Authorize Request (GET /authorize — code id_token)',
            'GET',
            '{{authorization_endpoint}}?response_type=code%20id_token&client_id={{client_id}}&redirect_uri={{redirect_uri}}&scope={{scope}}&state={{state}}&nonce={{nonce}}',
            {
              description: 'Open in a browser. Returns both an immediate `id_token` (validate `nonce` & `c_hash`) and a single-use `code` for Step 04.'
            }
          ),
          reqItem(
            '04. Back-Channel Token Exchange (POST /token)',
            'POST',
            '{{token_endpoint}}',
            {
              auth: {
                type: 'basic',
                basic: [
                  { key: 'username', value: '{{client_id}}', type: 'string' },
                  { key: 'password', value: '{{client_secret}}', type: 'string' }
                ]
              },
              headers: [{ key: 'Content-Type', value: 'application/x-www-form-urlencoded' }],
              urlencoded: [
                ['grant_type', 'authorization_code', 'Authorization code grant'],
                ['redirect_uri', '{{redirect_uri}}', 'Must match /authorize redirect_uri'],
                ['code', '{{authorization_code}}', 'Code received alongside front-channel id_token']
              ],
              description: 'Exchanges the `code` from the backend with `client_secret` to obtain `access_token`, `refresh_token`, and final `id_token`.',
              testScript: SAVE_TOKENS_SCRIPT
            }
          ),
          userInfoItem('05'),
          reqItem(
            '06. Refresh Token (POST /token)',
            'POST',
            '{{token_endpoint}}',
            {
              auth: {
                type: 'basic',
                basic: [
                  { key: 'username', value: '{{client_id}}', type: 'string' },
                  { key: 'password', value: '{{client_secret}}', type: 'string' }
                ]
              },
              headers: [{ key: 'Content-Type', value: 'application/x-www-form-urlencoded' }],
              urlencoded: [
                ['grant_type', 'refresh_token', 'Refresh grant'],
                ['refresh_token', '{{refresh_token}}', 'Active refresh token']
              ],
              description: 'Refreshes the session from the backend.',
              testScript: SAVE_TOKENS_SCRIPT
            }
          ),
          revokeItem('07', true)
        ]
      }
    };
  }

  function download(flowId, ctx) {
    const { filename, collection } = buildCollection(flowId, ctx || {});
    const blob = new Blob([JSON.stringify(collection, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 20000);
  }

  global.OIDCPostman = { buildCollection, download };
})(window);
