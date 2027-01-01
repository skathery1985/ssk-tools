"""OIDC Discovery, JWKS, CORS Proxy & Full Stateless Playground IdP (/virtual-idp/*)."""

import asyncio
import base64
import hashlib
import hmac
import html
import json
import re
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
from pydantic import BaseModel, Field

from server.config import settings
from server.logger import logger

router = APIRouter(prefix="/api/oidc", tags=["oidc"])
virtual_idp_router = APIRouter(prefix="/virtual-idp", include_in_schema=False)

_PG_KID = "ssk-pg-hs256-k1"
_CONSUMED_JTIS: set[str] = set()
_REVOKED_JTIS: set[str] = set()
_APPROVED_DEVICES: dict[str, dict[str, Any]] = {}


class DiscoveryRequest(BaseModel):
    issuer: str = Field(..., min_length=4)


class TokenProxyRequest(BaseModel):
    token_endpoint: str = Field(..., min_length=8)
    params: dict[str, str]


class UserInfoProxyRequest(BaseModel):
    userinfo_endpoint: str = Field(..., min_length=8)
    access_token: str = Field(..., min_length=4)


def _validate_http_url(raw_url: str) -> str:
    parsed = urllib.parse.urlparse(raw_url.strip())
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("URL must begin with http:// or https:// and include a valid host.")
    return raw_url.strip()


def _http_get_json(url: str, headers: dict[str, str] | None = None) -> dict[str, Any]:
    req_headers = {"Accept": "application/json", "User-Agent": "SSK-Labs-OIDC-Studio/1.0"}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, headers=req_headers, method="GET")
    with urllib.request.urlopen(req, timeout=settings.OIDC_HTTP_TIMEOUT) as resp:
        body = resp.read().decode("utf-8", errors="replace")
        return json.loads(body)


def _http_post_form(url: str, form_params: dict[str, str]) -> tuple[int, dict[str, Any]]:
    encoded = urllib.parse.urlencode(form_params).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=encoded,
        headers={
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept": "application/json",
            "User-Agent": "SSK-Labs-OIDC-Studio/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=settings.OIDC_HTTP_TIMEOUT) as resp:
            body = resp.read().decode("utf-8", errors="replace")
            return resp.status, json.loads(body)
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="replace")
        try:
            parsed_err = json.loads(err_body)
        except json.JSONDecodeError:
            parsed_err = {"error": f"HTTP {exc.code}", "error_description": err_body[:400]}
        return exc.code, parsed_err


@router.post("/discover")
async def discover_oidc_issuer(payload: DiscoveryRequest) -> dict[str, Any]:
    """Fetch /.well-known/openid-configuration and optional JWKS summary server-side."""
    try:
        base = _validate_http_url(payload.issuer).rstrip("/")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    well_known_suffix = "/.well-known/openid-configuration"
    discovery_url = base if base.endswith(well_known_suffix) else f"{base}{well_known_suffix}"

    try:
        doc = await asyncio.to_thread(_http_get_json, discovery_url)
    except Exception as exc:
        logger.warning(
            "OIDC discovery fetch failed",
            extra={"context": {"discovery_url": discovery_url, "error": str(exc)}},
        )
        raise HTTPException(
            status_code=502,
            detail=f"Failed to fetch OIDC discovery metadata from {discovery_url}: {exc}",
        ) from exc

    jwks_doc: dict[str, Any] | None = None
    jwks_uri = doc.get("jwks_uri")
    if isinstance(jwks_uri, str) and jwks_uri.startswith(("http://", "https://")):
        try:
            jwks_doc = await asyncio.to_thread(_http_get_json, jwks_uri)
        except Exception as exc:
            logger.warning(
                "OIDC JWKS fetch warning",
                extra={"context": {"jwks_uri": jwks_uri, "error": str(exc)}},
            )

    logger.info(
        "OIDC discovery fetched",
        extra={"context": {"issuer": doc.get("issuer", base), "discovery_url": discovery_url}},
    )
    return {
        "discovery_url": discovery_url,
        "configuration": doc,
        "jwks": jwks_doc,
    }


@router.post("/token")
async def proxy_token_exchange(payload: TokenProxyRequest) -> dict[str, Any]:
    """CORS-safe proxy for external OIDC /token code exchange or refresh rotation."""
    try:
        endpoint = _validate_http_url(payload.token_endpoint)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        status_code, data = await asyncio.to_thread(_http_post_form, endpoint, payload.params)
    except Exception as exc:
        logger.warning(
            "OIDC token exchange proxy failed",
            extra={"context": {"endpoint": endpoint, "error": str(exc)}},
        )
        raise HTTPException(status_code=502, detail=f"Token request failed: {exc}") from exc

    logger.info(
        "OIDC token proxy completed",
        extra={
            "context": {
                "endpoint": endpoint,
                "grant_type": payload.params.get("grant_type", ""),
                "status_code": status_code,
            }
        },
    )
    if status_code >= 400:
        detail_msg = data.get("error_description") or data.get("error") or f"HTTP {status_code}"
        raise HTTPException(status_code=status_code, detail=detail_msg)
    return data


@router.post("/userinfo")
async def proxy_userinfo(payload: UserInfoProxyRequest) -> dict[str, Any]:
    """CORS-safe proxy for external OIDC /userinfo inspection."""
    try:
        endpoint = _validate_http_url(payload.userinfo_endpoint)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        data = await asyncio.to_thread(
            _http_get_json,
            endpoint,
            {"Authorization": f"Bearer {payload.access_token.strip()}"},
        )
    except Exception as exc:
        logger.warning(
            "OIDC userinfo proxy failed",
            extra={"context": {"endpoint": endpoint, "error": str(exc)}},
        )
        raise HTTPException(status_code=502, detail=f"UserInfo request failed: {exc}") from exc

    return data


# ==========================================================================
# Stateless Playground OIDC Identity Provider (/virtual-idp/*)
# ==========================================================================


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(encoded: str) -> bytes:
    pad = "=" * ((4 - len(encoded) % 4) % 4)
    return base64.urlsafe_b64decode(encoded + pad)


def _pg_secret() -> bytes:
    return settings.OIDC_PLAYGROUND_SIGNING_SECRET.encode("utf-8")


def _pg_hmac_sig(data_bytes: bytes) -> str:
    return _b64url_encode(hmac.new(_pg_secret(), data_bytes, hashlib.sha256).digest())


def _pg_left_half_sha256(value: str) -> str:
    digest = hashlib.sha256(value.encode("utf-8")).digest()
    return _b64url_encode(digest[: len(digest) // 2])


def _pg_sign_jwt(payload: dict[str, Any]) -> str:
    header = {"alg": "HS256", "typ": "JWT", "kid": _PG_KID}
    h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    p_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{p_b64}".encode("ascii")
    sig_b64 = _pg_hmac_sig(signing_input)
    return f"{h_b64}.{p_b64}.{sig_b64}"


def _pg_verify_jwt(token: str) -> dict[str, Any]:
    parts = token.strip().split(".")
    if len(parts) != 3:
        raise ValueError("Malformed JWT structure.")
    signing_input = f"{parts[0]}.{parts[1]}".encode("ascii")
    expected_sig = _pg_hmac_sig(signing_input)
    if not hmac.compare_digest(parts[2], expected_sig):
        raise ValueError("Invalid JWT signature.")
    try:
        payload = json.loads(_b64url_decode(parts[1]).decode("utf-8"))
    except Exception as exc:
        raise ValueError("Invalid JWT payload encoding.") from exc
    now = int(time.time())
    if isinstance(payload.get("exp"), (int, float)) and now > int(payload["exp"]):
        raise ValueError("Token has expired.")
    jti = payload.get("jti")
    if jti and jti in _REVOKED_JTIS:
        raise ValueError("Token has been revoked.")
    return payload


def _pg_encode_code(payload: dict[str, Any]) -> str:
    clean = dict(payload)
    canonical = json.dumps(clean, sort_keys=True, separators=(",", ":")).encode("utf-8")
    clean["sig"] = _pg_hmac_sig(canonical)
    return "ssk_vcode_" + _b64url_encode(json.dumps(clean, separators=(",", ":")).encode("utf-8"))


def _pg_decode_code(code: str) -> dict[str, Any]:
    if not code.startswith("ssk_vcode_"):
        raise ValueError("Unknown authorization code format.")
    try:
        data = json.loads(_b64url_decode(code[len("ssk_vcode_") :]).decode("utf-8"))
    except Exception as exc:
        raise ValueError("Malformed authorization code.") from exc
    sig = data.pop("sig", None)
    if not isinstance(sig, str):
        raise ValueError("Authorization code is missing integrity signature.")
    canonical = json.dumps(data, sort_keys=True, separators=(",", ":")).encode("utf-8")
    if not hmac.compare_digest(sig, _pg_hmac_sig(canonical)):
        raise ValueError("Invalid authorization code signature.")
    if int(time.time() * 1000) > int(data.get("exp", 0)):
        raise ValueError("Authorization code has expired.")
    return data


def _pg_encode_blob(prefix: str, payload: dict[str, Any]) -> str:
    raw = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return f"{prefix}{_b64url_encode(raw)}.{_pg_hmac_sig(raw)}"


def _pg_decode_blob(prefix: str, token: str) -> dict[str, Any]:
    if not token.startswith(prefix) or "." not in token[len(prefix) :]:
        raise ValueError("Malformed token.")
    body_b64, sig = token[len(prefix) :].rsplit(".", 1)
    try:
        raw = _b64url_decode(body_b64)
    except Exception as exc:
        raise ValueError("Invalid token encoding.") from exc
    if not hmac.compare_digest(sig, _pg_hmac_sig(raw)):
        raise ValueError("Invalid token signature.")
    data = json.loads(raw.decode("utf-8"))
    if isinstance(data.get("exp"), (int, float)) and int(time.time()) > int(data["exp"]):
        raise ValueError("Token has expired.")
    return data


def _public_issuer_base(request: Request) -> str:
    fwd_proto = request.headers.get("x-forwarded-proto", "").split(",")[0].strip()
    fwd_host = request.headers.get("x-forwarded-host", "").split(",")[0].strip()
    if fwd_proto and fwd_host:
        return f"{fwd_proto}://{fwd_host}/virtual-idp"
    return f"{str(request.base_url).rstrip('/')}/virtual-idp"


def _pg_build_user_profile(username: str) -> dict[str, Any]:
    clean = username.strip() or "demo.user"
    lower = clean.lower()
    if lower in ("saleh@ssk-labs.dev", "saleh", "usr_saleh_admin"):
        return {
            "sub": "usr_saleh_admin",
            "preferred_username": "saleh",
            "name": "Saleh Saeed Al-Katheri",
            "given_name": "Saleh",
            "family_name": "Al-Katheri",
            "email": "saleh@ssk-labs.dev",
            "email_verified": True,
            "roles": ["admin", "playground_user"],
        }
    local_part = clean.split("@")[0] if "@" in clean else clean
    slug = re.sub(r"[^a-z0-9]+", "_", lower).strip("_") or "user"
    display = re.sub(r"[._-]+", " ", local_part).strip().title() or "Playground User"
    parts = display.split()
    return {
        "sub": f"usr_{slug}",
        "preferred_username": local_part,
        "name": display,
        "given_name": parts[0] if parts else display,
        "family_name": " ".join(parts[1:]) if len(parts) > 1 else "User",
        "email": clean if "@" in clean else f"{local_part}@ssk-playground.local",
        "email_verified": True,
        "roles": ["user", "playground_user"],
    }


def _pg_mint_tokens(
    issuer: str,
    client_id: str,
    scope: str,
    username: str,
    nonce: str = "",
    code_for_hash: str | None = None,
    rotation: int = 0,
) -> dict[str, Any]:
    now = int(time.time())
    ttl = settings.OIDC_PLAYGROUND_TOKEN_TTL_SECONDS
    exp = now + ttl
    profile = _pg_build_user_profile(username)

    access_payload: dict[str, Any] = {
        "iss": issuer,
        "sub": profile["sub"],
        "aud": f"{issuer}/userinfo",
        "client_id": client_id,
        "scope": scope,
        "token_use": "access",
        "preferred_username": profile["preferred_username"],
        "name": profile["name"],
        "given_name": profile["given_name"],
        "family_name": profile["family_name"],
        "email": profile["email"],
        "email_verified": profile["email_verified"],
        "roles": profile["roles"],
        "auth_time": now,
        "iat": now,
        "exp": exp,
        "jti": f"at_{secrets.token_urlsafe(12)}",
    }
    access_token = _pg_sign_jwt(access_payload)

    id_payload: dict[str, Any] = {
        "iss": issuer,
        "sub": profile["sub"],
        "aud": client_id,
        "iat": now,
        "exp": exp,
        "auth_time": now,
        "at_hash": _pg_left_half_sha256(access_token),
        "preferred_username": profile["preferred_username"],
        "name": profile["name"],
        "given_name": profile["given_name"],
        "family_name": profile["family_name"],
        "email": profile["email"],
        "email_verified": profile["email_verified"],
        "roles": profile["roles"],
    }
    if nonce:
        id_payload["nonce"] = nonce
    if code_for_hash:
        id_payload["c_hash"] = _pg_left_half_sha256(code_for_hash)
    id_token = _pg_sign_jwt(id_payload)

    rt_jti = f"rt_{secrets.token_urlsafe(12)}"
    refresh_token = _pg_encode_blob(
        "ssk_pg_rt_",
        {
            "jti": rt_jti,
            "client_id": client_id,
            "scope": scope,
            "username": username,
            "nonce": nonce,
            "rot": rotation,
            "iat": now,
            "exp": now + (ttl * 24),
        },
    )

    return {
        "token_type": "Bearer",
        "expires_in": ttl,
        "scope": scope,
        "access_token": access_token,
        "id_token": id_token,
        "refresh_token": refresh_token,
    }


def _oauth_err(status_code: int, error: str, description: str) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"error": error, "error_description": description},
        headers={"Cache-Control": "no-store", "Pragma": "no-cache"},
    )


def _append_query(url: str, extra: dict[str, str]) -> str:
    parsed = urllib.parse.urlsplit(url)
    existing = urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
    merged = existing + [(k, v) for k, v in extra.items() if v is not None and v != ""]
    return urllib.parse.urlunsplit(
        (parsed.scheme, parsed.netloc, parsed.path, urllib.parse.urlencode(merged), parsed.fragment)
    )


def _append_fragment(url: str, extra: dict[str, str]) -> str:
    parsed = urllib.parse.urlsplit(url)
    frag = urllib.parse.urlencode({k: v for k, v in extra.items() if v is not None and v != ""})
    return urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, parsed.path, parsed.query, frag))


def _render_virtual_login_html(params: dict[str, str], error_msg: str = "") -> str:
    e = html.escape
    client_id = e(params.get("client_id", ""))
    redirect_uri = e(params.get("redirect_uri", ""))
    response_type = e(params.get("response_type", "code"))
    scope = e(params.get("scope", "openid profile email offline_access"))
    code_challenge = e(params.get("code_challenge", ""))
    code_challenge_method = e(params.get("code_challenge_method", ""))
    state_val = e(params.get("state", ""))
    nonce_val = e(params.get("nonce", ""))
    username_val = e(params.get("username", ""))
    err_html = f'<div class="err-box">{e(error_msg)}</div>' if error_msg else ""
    pkce_row = (
        f"<div><strong>pkce:</strong> {code_challenge_method} ({code_challenge[:22]}...)</div>"
        if code_challenge
        else ""
    )

    return f"""<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Playground IdP Sign-In — SSK Labs</title>
  <link rel="icon" type="image/svg+xml" href="/assets/favicon.svg" />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700;800&display=swap" />
  <link rel="stylesheet" href="/shared/styles/tokens.css" />
  <link rel="stylesheet" href="/shared/styles/blueprint.css?v=21" />
  <style>
    body {{ padding-top: 0 !important; }}
    .vidp-wrap {{ min-height: 100vh; display: grid; place-items: center; padding: 18px; }}
    .vidp-card {{ width: 100%; max-width: 440px; background: var(--card); border: var(--bw) solid var(--border); border-radius: var(--r); box-shadow: var(--sh); padding: 22px; }}
    .vidp-card h1 {{ margin: 10px 0 4px; font-size: 20px; font-weight: 800; }}
    .vidp-sub {{ margin: 0 0 14px; font-size: 13px; color: var(--muted); }}
    .vidp-meta {{ background: var(--sub); border: 1px solid var(--line); border-radius: var(--r-sm); padding: 9px 11px; margin-bottom: 14px; font-family: var(--font-mono); font-size: 11.5px; line-height: 1.55; word-break: break-all; color: var(--ink); }}
    .vidp-field {{ display: flex; flex-direction: column; gap: 5px; margin-bottom: 12px; }}
    .vidp-field label {{ font-size: 12px; font-weight: 800; text-transform: uppercase; color: var(--muted); }}
    .vidp-field input {{ width: 100%; padding: 9px 11px; border: var(--bw) solid var(--border); border-radius: var(--r-sm); background: var(--bg); color: var(--ink); font-family: var(--font-mono); font-size: 13.5px; }}
    .vidp-quick {{ display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 14px; font-size: 12px; color: var(--muted); flex-wrap: wrap; }}
    .vidp-actions {{ display: flex; gap: 10px; }}
    .vidp-actions button {{ flex: 1; }}
    .err-box {{ border: var(--bw) solid #dc2626; background: rgba(220,38,38,0.09); color: #dc2626; border-radius: var(--r-sm); padding: 10px 12px; margin-bottom: 14px; font-size: 12.5px; font-weight: 700; }}
  </style>
</head>
<body>
  <main class="vidp-wrap">
    <section class="vidp-card">
      <span class="ssk-tag">SSK PLAYGROUND IDP // LOGIN</span>
      <h1>Sign in to authorize</h1>
      <p class="vidp-sub">Enter any username &amp; password — your identity will appear in the issued JWTs and /userinfo.</p>
      {err_html}
      <div class="vidp-meta">
        <div><strong>client_id:</strong> {client_id}</div>
        <div><strong>response_type:</strong> {response_type}</div>
        <div><strong>scope:</strong> {scope}</div>
        {pkce_row}
        <div><strong>redirect_uri:</strong> {redirect_uri}</div>
      </div>

      <form method="post" action="/virtual-idp/authorize">
        <input type="hidden" name="client_id" value="{client_id}" />
        <input type="hidden" name="redirect_uri" value="{redirect_uri}" />
        <input type="hidden" name="response_type" value="{response_type}" />
        <input type="hidden" name="scope" value="{scope}" />
        <input type="hidden" name="code_challenge" value="{code_challenge}" />
        <input type="hidden" name="code_challenge_method" value="{code_challenge_method}" />
        <input type="hidden" name="state" value="{state_val}" />
        <input type="hidden" name="nonce" value="{nonce_val}" />

        <div class="vidp-field">
          <label for="vidpUser">Username or Email</label>
          <input id="vidpUser" name="username" type="text" required placeholder="e.g. alex@company.com or saleh" value="{username_val}" autocomplete="username" autofocus />
        </div>
        <div class="vidp-field">
          <label for="vidpPass">Password</label>
          <input id="vidpPass" name="password" type="password" required placeholder="Enter any password" autocomplete="current-password" />
        </div>

        <div class="vidp-quick">
          <span>Any credentials accepted</span>
          <button type="button" id="vidpFillDemo" class="ssk-btn ssk-btn-sm">Quick Fill Demo</button>
        </div>

        <div class="vidp-actions">
          <button type="submit" name="action" value="approve" class="ssk-btn ssk-btn-pri">Sign In &amp; Authorize</button>
          <button type="submit" name="action" value="deny" class="ssk-btn" formnovalidate>Deny</button>
        </div>
      </form>
    </section>
  </main>
  <script>
    try {{
      var th = localStorage.getItem('ssk_labs_theme');
      if (th === 'dark' || th === 'light') document.documentElement.setAttribute('data-theme', th);
    }} catch (_) {{}}
    var fillBtn = document.getElementById('vidpFillDemo');
    if (fillBtn) {{
      fillBtn.addEventListener('click', function () {{
        document.getElementById('vidpUser').value = 'saleh@ssk-labs.dev';
        document.getElementById('vidpPass').value = 'playground-pass';
      }});
    }}
  </script>
</body>
</html>"""


@virtual_idp_router.get("/authorize", response_class=HTMLResponse)
async def virtual_idp_authorize_page(request: Request) -> HTMLResponse:
    """Serve the interactive username/password login screen for the Playground IdP."""
    q = dict(request.query_params)
    error_msg = ""
    if not q.get("client_id") or not q.get("redirect_uri"):
        error_msg = "Missing required OAuth 2.0 parameters: client_id and redirect_uri."
    elif q.get("code_challenge") and q.get("code_challenge_method") not in ("S256", ""):
        error_msg = "Only code_challenge_method=S256 is supported for PKCE."
    logger.info(
        "Playground IdP /authorize login screen rendered",
        extra={
            "context": {
                "client_id": q.get("client_id", ""),
                "response_type": q.get("response_type", "code"),
                "has_error": bool(error_msg),
            }
        },
    )
    return HTMLResponse(content=_render_virtual_login_html(q, error_msg), status_code=200)


@virtual_idp_router.post("/authorize", response_model=None)
async def virtual_idp_authorize_submit(request: Request) -> RedirectResponse | HTMLResponse:
    """Process Playground login credentials, issue authorization code / tokens, and redirect."""
    raw_body = (await request.body()).decode("utf-8", errors="replace")
    parsed = urllib.parse.parse_qs(raw_body, keep_blank_values=True)
    form = {k: (v[0] if v else "") for k, v in parsed.items()}

    redirect_uri = form.get("redirect_uri", "").strip()
    state_val = form.get("state", "")
    action = form.get("action", "approve")
    response_type = " ".join(form.get("response_type", "code").split()).lower() or "code"

    try:
        _validate_http_url(redirect_uri)
    except ValueError as exc:
        return HTMLResponse(content=_render_virtual_login_html(form, str(exc)), status_code=400)

    if action == "deny":
        target = _append_query(
            redirect_uri,
            {
                "error": "access_denied",
                "error_description": "The user denied the authorization request.",
                "state": state_val,
            },
        )
        return RedirectResponse(url=target, status_code=302)

    username = form.get("username", "").strip()
    password = form.get("password", "")
    if not username or not password:
        return HTMLResponse(
            content=_render_virtual_login_html(form, "Please enter a username and password."),
            status_code=400,
        )

    client_id = form.get("client_id", "").strip()
    scope = form.get("scope", "openid profile email offline_access").strip() or "openid profile email"
    nonce = form.get("nonce", "").strip()
    code_challenge = form.get("code_challenge", "").strip()
    code_challenge_method = form.get("code_challenge_method", "").strip()
    issuer = _public_issuer_base(request)

    rt_tokens = set(response_type.split())

    if "code" not in rt_tokens:
        # Implicit flow (id_token token | token | id_token)
        bundle = _pg_mint_tokens(issuer, client_id, scope, username, nonce=nonce)
        frag: dict[str, str] = {"state": state_val}
        if "token" in rt_tokens:
            frag["access_token"] = bundle["access_token"]
            frag["token_type"] = "Bearer"
            frag["expires_in"] = str(bundle["expires_in"])
        if "id_token" in rt_tokens:
            frag["id_token"] = bundle["id_token"]
        return RedirectResponse(url=_append_fragment(redirect_uri, frag), status_code=302)

    code_payload = {
        "jti": secrets.token_urlsafe(12),
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "scope": scope,
        "code_challenge": code_challenge,
        "code_challenge_method": code_challenge_method if code_challenge else "",
        "nonce": nonce,
        "username": username,
        "exp": int((time.time() + settings.OIDC_PLAYGROUND_CODE_TTL_SECONDS) * 1000),
    }
    encoded_code = _pg_encode_code(code_payload)

    logger.info(
        "Playground IdP issued authorization code via login screen",
        extra={"context": {"username": username, "client_id": client_id, "response_type": response_type}},
    )

    if "id_token" in rt_tokens:
        # Hybrid flow (code id_token)
        bundle = _pg_mint_tokens(issuer, client_id, scope, username, nonce=nonce, code_for_hash=encoded_code)
        frag = {"code": encoded_code, "id_token": bundle["id_token"], "state": state_val}
        return RedirectResponse(url=_append_fragment(redirect_uri, frag), status_code=302)

    target = _append_query(redirect_uri, {"code": encoded_code, "state": state_val})
    return RedirectResponse(url=target, status_code=302)


def _extract_client_auth(request: Request, form: dict[str, str]) -> tuple[str, str]:
    client_id = form.get("client_id", "").strip()
    client_secret = form.get("client_secret", "").strip()
    auth_header = request.headers.get("authorization", "")
    if auth_header.lower().startswith("basic "):
        try:
            decoded = base64.b64decode(auth_header[6:].strip()).decode("utf-8")
            if ":" in decoded:
                b_cid, b_sec = decoded.split(":", 1)
                client_id = client_id or urllib.parse.unquote_plus(b_cid)
                client_secret = client_secret or urllib.parse.unquote_plus(b_sec)
        except Exception:
            pass
    return client_id, client_secret


@virtual_idp_router.post("/token")
async def virtual_idp_token(request: Request) -> JSONResponse:
    """RFC 6749 / OIDC Token Endpoint supporting authorization_code, refresh_token, client_credentials & device_code."""
    raw_body = (await request.body()).decode("utf-8", errors="replace")
    parsed = urllib.parse.parse_qs(raw_body, keep_blank_values=True)
    form = {k: (v[0] if v else "") for k, v in parsed.items()}

    grant_type = form.get("grant_type", "").strip()
    client_id, client_secret = _extract_client_auth(request, form)
    issuer = _public_issuer_base(request)

    if grant_type == "authorization_code":
        code = form.get("code", "").strip()
        redirect_uri = form.get("redirect_uri", "").strip()
        code_verifier = form.get("code_verifier", "").strip()

        if not code:
            return _oauth_err(400, "invalid_request", "Missing required parameter: code.")
        try:
            c_data = _pg_decode_code(code)
        except ValueError as exc:
            return _oauth_err(400, "invalid_grant", str(exc))

        jti = c_data.get("jti", "")
        if jti in _CONSUMED_JTIS:
            return _oauth_err(400, "invalid_grant", "Authorization code has already been used (single-use).")
        if client_id and c_data.get("client_id") and client_id != c_data["client_id"]:
            return _oauth_err(400, "invalid_grant", "client_id does not match authorization code.")
        if redirect_uri and c_data.get("redirect_uri") and redirect_uri != c_data["redirect_uri"]:
            return _oauth_err(400, "invalid_grant", "redirect_uri does not match authorization code.")

        expected_challenge = c_data.get("code_challenge", "")
        if expected_challenge:
            if not code_verifier:
                return _oauth_err(400, "invalid_request", "Missing PKCE code_verifier for PKCE-bound code.")
            computed = _b64url_encode(hashlib.sha256(code_verifier.encode("ascii")).digest())
            if not hmac.compare_digest(computed, expected_challenge):
                return _oauth_err(400, "invalid_grant", "PKCE S256 code_verifier verification failed.")
        elif not client_secret:
            return _oauth_err(401, "invalid_client", "Confidential flow without PKCE requires client_secret.")

        _CONSUMED_JTIS.add(jti)
        bundle = _pg_mint_tokens(
            issuer=issuer,
            client_id=client_id or c_data["client_id"],
            scope=c_data.get("scope", "openid profile email offline_access"),
            username=c_data.get("username", "demo.user"),
            nonce=c_data.get("nonce", ""),
            code_for_hash=code,
        )
        return JSONResponse(content=bundle, headers={"Cache-Control": "no-store", "Pragma": "no-cache"})

    if grant_type == "refresh_token":
        rt = form.get("refresh_token", "").strip()
        if not rt:
            return _oauth_err(400, "invalid_request", "Missing required parameter: refresh_token.")
        try:
            rt_data = _pg_decode_blob("ssk_pg_rt_", rt)
        except ValueError as exc:
            return _oauth_err(400, "invalid_grant", str(exc))

        rt_jti = rt_data.get("jti", "")
        if rt_jti in _CONSUMED_JTIS or rt_jti in _REVOKED_JTIS:
            return _oauth_err(400, "invalid_grant", "Refresh token was already rotated or revoked.")
        if client_id and rt_data.get("client_id") and client_id != rt_data["client_id"]:
            return _oauth_err(400, "invalid_grant", "client_id mismatch for refresh_token.")

        _CONSUMED_JTIS.add(rt_jti)
        next_rot = int(rt_data.get("rot", 0)) + 1
        bundle = _pg_mint_tokens(
            issuer=issuer,
            client_id=rt_data["client_id"],
            scope=form.get("scope", "").strip() or rt_data.get("scope", "openid profile email offline_access"),
            username=rt_data.get("username", "demo.user"),
            nonce=rt_data.get("nonce", ""),
            rotation=next_rot,
        )
        bundle["refresh_rotation_count"] = next_rot
        return JSONResponse(content=bundle, headers={"Cache-Control": "no-store", "Pragma": "no-cache"})

    if grant_type == "client_credentials":
        if not client_id or not client_secret:
            return _oauth_err(401, "invalid_client", "client_credentials requires client_id and client_secret.")
        now = int(time.time())
        ttl = settings.OIDC_PLAYGROUND_TOKEN_TTL_SECONDS
        scope = form.get("scope", "api:read").strip() or "api:read"
        m2m_token = _pg_sign_jwt(
            {
                "iss": issuer,
                "sub": client_id,
                "aud": f"{issuer}/api",
                "client_id": client_id,
                "scope": scope,
                "gty": "client-credentials",
                "token_use": "access",
                "iat": now,
                "exp": now + ttl,
                "jti": f"m2m_{secrets.token_urlsafe(12)}",
            }
        )
        return JSONResponse(
            content={"token_type": "Bearer", "expires_in": ttl, "scope": scope, "access_token": m2m_token},
            headers={"Cache-Control": "no-store", "Pragma": "no-cache"},
        )

    if grant_type == "urn:ietf:params:oauth:grant-type:device_code":
        dev_code = form.get("device_code", "").strip()
        if not dev_code:
            return _oauth_err(400, "invalid_request", "Missing required parameter: device_code.")
        try:
            d_data = _pg_decode_blob("ssk_pg_dev_", dev_code)
        except ValueError as exc:
            return _oauth_err(400, "invalid_grant", str(exc))

        jti = d_data.get("jti", "")
        approval = _APPROVED_DEVICES.get(jti)
        if not approval and form.get("approval_token"):
            try:
                app_blob = _pg_decode_blob("ssk_pg_dapp_", form["approval_token"].strip())
                if app_blob.get("jti") == jti:
                    approval = app_blob
            except ValueError:
                pass
        if not approval:
            return _oauth_err(400, "authorization_pending", "Waiting for the user to approve the device code.")
        if jti in _CONSUMED_JTIS:
            return _oauth_err(400, "invalid_grant", "Device code was already exchanged.")
        _CONSUMED_JTIS.add(jti)
        bundle = _pg_mint_tokens(
            issuer=issuer,
            client_id=client_id or d_data["client_id"],
            scope=d_data.get("scope", "openid profile email offline_access"),
            username=approval.get("username", "demo.user"),
        )
        return JSONResponse(content=bundle, headers={"Cache-Control": "no-store", "Pragma": "no-cache"})

    return _oauth_err(400, "unsupported_grant_type", f"Unsupported grant_type: {grant_type or '(empty)'}")


@virtual_idp_router.api_route("/userinfo", methods=["GET", "POST"])
async def virtual_idp_userinfo(request: Request) -> JSONResponse:
    """OIDC Core UserInfo endpoint — validates Bearer access_token and returns the logged-in user's claims."""
    token = ""
    auth_header = request.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
    elif request.method == "POST":
        raw_body = (await request.body()).decode("utf-8", errors="replace")
        parsed = urllib.parse.parse_qs(raw_body, keep_blank_values=True)
        token = (parsed.get("access_token") or [""])[0].strip()

    if not token:
        return JSONResponse(
            status_code=401,
            content={"error": "invalid_token", "error_description": "Missing Bearer access_token."},
            headers={"WWW-Authenticate": 'Bearer error="invalid_token"', "Cache-Control": "no-store"},
        )

    try:
        claims = _pg_verify_jwt(token)
    except ValueError as exc:
        return JSONResponse(
            status_code=401,
            content={"error": "invalid_token", "error_description": str(exc)},
            headers={"WWW-Authenticate": 'Bearer error="invalid_token"', "Cache-Control": "no-store"},
        )

    if claims.get("token_use") != "access":
        return JSONResponse(
            status_code=401,
            content={"error": "invalid_token", "error_description": "Expected an access_token (not an id_token)."},
            headers={"WWW-Authenticate": 'Bearer error="invalid_token"', "Cache-Control": "no-store"},
        )

    if claims.get("gty") == "client-credentials":
        return JSONResponse(
            content={
                "sub": claims.get("sub"),
                "client_id": claims.get("client_id"),
                "scope": claims.get("scope"),
                "gty": "client-credentials",
            },
            headers={"Cache-Control": "no-store"},
        )

    return JSONResponse(
        content={
            "sub": claims.get("sub"),
            "preferred_username": claims.get("preferred_username"),
            "name": claims.get("name"),
            "given_name": claims.get("given_name"),
            "family_name": claims.get("family_name"),
            "email": claims.get("email"),
            "email_verified": claims.get("email_verified", True),
            "roles": claims.get("roles", []),
            "scope": claims.get("scope"),
            "auth_time": claims.get("auth_time"),
        },
        headers={"Cache-Control": "no-store"},
    )


@virtual_idp_router.post("/device_authorization")
async def virtual_idp_device_authorization(request: Request) -> JSONResponse:
    """RFC 8628 Device Authorization Endpoint for Playground Device Flow."""
    raw_body = (await request.body()).decode("utf-8", errors="replace")
    parsed = urllib.parse.parse_qs(raw_body, keep_blank_values=True)
    form = {k: (v[0] if v else "") for k, v in parsed.items()}

    client_id = form.get("client_id", "").strip() or "ssk-playground-client"
    scope = form.get("scope", "openid profile email offline_access").strip()
    issuer = _public_issuer_base(request)
    jti = secrets.token_urlsafe(12)
    letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    user_code = "".join(secrets.choice(letters) for _ in range(4)) + "-" + "".join(secrets.choice(letters) for _ in range(4))
    ttl = settings.OIDC_PLAYGROUND_CODE_TTL_SECONDS
    dev_code = _pg_encode_blob(
        "ssk_pg_dev_",
        {"jti": jti, "user_code": user_code, "client_id": client_id, "scope": scope, "exp": int(time.time()) + ttl},
    )
    ver_uri = f"{issuer}/device"
    ver_complete = _append_query(ver_uri, {"user_code": user_code, "jti": jti})
    return JSONResponse(
        content={
            "device_code": dev_code,
            "user_code": user_code,
            "verification_uri": ver_uri,
            "verification_uri_complete": ver_complete,
            "expires_in": ttl,
            "interval": 2,
        },
        headers={"Cache-Control": "no-store"},
    )


@virtual_idp_router.get("/device", response_class=HTMLResponse)
async def virtual_idp_device_page(request: Request) -> HTMLResponse:
    """Interactive RFC 8628 Device Verification Screen."""
    q = dict(request.query_params)
    e = html.escape
    user_code = e(q.get("user_code", ""))
    jti = e(q.get("jti", ""))
    return HTMLResponse(
        content=f"""<!DOCTYPE html>
<html lang="en" dir="ltr"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Device Verification — SSK Labs Playground IdP</title>
<link rel="stylesheet" href="/shared/styles/tokens.css" /><link rel="stylesheet" href="/shared/styles/blueprint.css?v=21" />
<style>body{{padding-top:0!important}}.vidp-wrap{{min-height:100vh;display:grid;place-items:center;padding:18px}}.vidp-card{{width:100%;max-width:420px;background:var(--card);border:var(--bw) solid var(--border);border-radius:var(--r);box-shadow:var(--sh);padding:22px}}.vidp-field{{display:flex;flex-direction:column;gap:5px;margin-bottom:12px}}</style>
</head><body><main class="vidp-wrap"><section class="vidp-card">
<span class="ssk-tag">DEVICE VERIFICATION // RFC 8628</span>
<h1 style="margin:10px 0 6px;font-size:20px;">Approve Device</h1>
<form method="post" action="/virtual-idp/device">
  <input type="hidden" name="jti" value="{jti}" />
  <div class="vidp-field"><label>User Code</label><input name="user_code" type="text" required value="{user_code}" style="font-family:var(--font-mono);font-size:18px;font-weight:800;text-align:center;" /></div>
  <div class="vidp-field"><label>Username or Email</label><input name="username" type="text" required placeholder="e.g. alex@company.com" value="saleh@ssk-labs.dev" /></div>
  <button type="submit" class="ssk-btn ssk-btn-pri" style="width:100%;">Approve Device</button>
</form></section></main></body></html>"""
    )


@virtual_idp_router.post("/device", response_class=HTMLResponse)
async def virtual_idp_device_approve(request: Request) -> HTMLResponse:
    """Approve an RFC 8628 device verification request."""
    raw_body = (await request.body()).decode("utf-8", errors="replace")
    parsed = urllib.parse.parse_qs(raw_body, keep_blank_values=True)
    form = {k: (v[0] if v else "") for k, v in parsed.items()}
    jti = form.get("jti", "").strip()
    username = form.get("username", "").strip() or "demo.user"
    approval_token = _pg_encode_blob(
        "ssk_pg_dapp_",
        {"jti": jti, "username": username, "exp": int(time.time()) + settings.OIDC_PLAYGROUND_CODE_TTL_SECONDS},
    )
    if jti:
        _APPROVED_DEVICES[jti] = {"username": username, "approved_at": int(time.time())}
    e = html.escape
    return HTMLResponse(
        content=f"""<!DOCTYPE html>
<html lang="en" dir="ltr"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Device Approved — SSK Labs</title>
<link rel="stylesheet" href="/shared/styles/tokens.css" /><link rel="stylesheet" href="/shared/styles/blueprint.css?v=21" />
<style>body{{padding-top:0!important}}.vidp-wrap{{min-height:100vh;display:grid;place-items:center;padding:18px}}.vidp-card{{width:100%;max-width:420px;background:var(--card);border:var(--bw) solid var(--border);border-radius:var(--r);box-shadow:var(--sh);padding:22px;text-align:center}}</style>
</head><body><main class="vidp-wrap"><section class="vidp-card">
<span class="ssk-tag">DEVICE APPROVED</span>
<h1 style="margin:10px 0 6px;font-size:20px;">Approved as {e(username)}</h1>
<p style="color:var(--muted);font-size:13.5px;">Return to the Playground and click <strong>Poll /token</strong> to receive your tokens.</p>
<button type="button" class="ssk-btn ssk-btn-pri" onclick="window.close()">Close Tab</button>
</section></main>
<script>
  try {{
    if (window.opener && !window.opener.closed) {{
      window.opener.postMessage({{ type: 'SSK_OIDC_DEVICE_APPROVED', jti: {json.dumps(jti)}, approval_token: {json.dumps(approval_token)} }}, window.location.origin);
    }}
  }} catch (_) {{}}
</script></body></html>"""
    )


@virtual_idp_router.post("/revoke")
async def virtual_idp_revoke(request: Request) -> JSONResponse:
    """RFC 7009 Token Revocation Endpoint."""
    raw_body = (await request.body()).decode("utf-8", errors="replace")
    parsed = urllib.parse.parse_qs(raw_body, keep_blank_values=True)
    token = (parsed.get("token") or [""])[0].strip()
    if token.startswith("ssk_pg_rt_"):
        try:
            d = _pg_decode_blob("ssk_pg_rt_", token)
            if d.get("jti"):
                _REVOKED_JTIS.add(d["jti"])
        except ValueError:
            pass
    elif token.count(".") == 2:
        try:
            d = _pg_verify_jwt(token)
            if d.get("jti"):
                _REVOKED_JTIS.add(d["jti"])
        except ValueError:
            pass
    return JSONResponse(content={"revoked": True}, status_code=200, headers={"Cache-Control": "no-store"})


@virtual_idp_router.get("/logout", response_model=None)
async def virtual_idp_logout(request: Request) -> RedirectResponse | HTMLResponse:
    """OIDC RP-Initiated End Session Endpoint."""
    post_logout = request.query_params.get("post_logout_redirect_uri", "").strip()
    state_val = request.query_params.get("state", "").strip()
    if post_logout:
        try:
            _validate_http_url(post_logout)
            return RedirectResponse(url=_append_query(post_logout, {"state": state_val}), status_code=302)
        except ValueError:
            pass
    return HTMLResponse(
        content="<!DOCTYPE html><html><head><meta charset='UTF-8'><title>Signed Out</title></head><body style='font-family:sans-serif;padding:40px;text-align:center'><h2>Signed out of SSK Playground IdP</h2></body></html>"
    )


@virtual_idp_router.get("/.well-known/jwks.json")
async def virtual_idp_jwks() -> JSONResponse:
    """Public JWKS descriptor for the Playground IdP."""
    return JSONResponse(
        content={"keys": [{"kty": "oct", "use": "sig", "alg": "HS256", "kid": _PG_KID}]},
        headers={"Cache-Control": "no-store"},
    )


@virtual_idp_router.get("/.well-known/openid-configuration")
async def virtual_idp_discovery(request: Request) -> JSONResponse:
    """Expose RFC 8414 / OIDC Discovery metadata for the SSK Playground IdP."""
    base = _public_issuer_base(request)
    return JSONResponse(
        content={
            "issuer": base,
            "authorization_endpoint": f"{base}/authorize",
            "token_endpoint": f"{base}/token",
            "userinfo_endpoint": f"{base}/userinfo",
            "jwks_uri": f"{base}/.well-known/jwks.json",
            "device_authorization_endpoint": f"{base}/device_authorization",
            "revocation_endpoint": f"{base}/revoke",
            "end_session_endpoint": f"{base}/logout",
            "response_types_supported": ["code", "id_token token", "code id_token"],
            "grant_types_supported": [
                "authorization_code",
                "refresh_token",
                "client_credentials",
                "urn:ietf:params:oauth:grant-type:device_code",
            ],
            "code_challenge_methods_supported": ["S256"],
            "token_endpoint_auth_methods_supported": ["none", "client_secret_post", "client_secret_basic"],
            "id_token_signing_alg_values_supported": ["HS256"],
            "scopes_supported": ["openid", "profile", "email", "offline_access"],
            "claims_supported": [
                "sub",
                "iss",
                "aud",
                "exp",
                "iat",
                "auth_time",
                "nonce",
                "at_hash",
                "c_hash",
                "preferred_username",
                "name",
                "given_name",
                "family_name",
                "email",
                "email_verified",
                "roles",
            ],
        },
        headers={"Cache-Control": "no-store"},
    )
