"""OIDC Discovery, JWKS, and Token Exchange CORS helper endpoints for OIDC Studio."""

import asyncio
import base64
import html
import json
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from pydantic import BaseModel, Field

from server.config import settings
from server.logger import logger

router = APIRouter(prefix="/api/oidc", tags=["oidc"])
virtual_idp_router = APIRouter(prefix="/virtual-idp", include_in_schema=False)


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


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _append_query(url: str, extra: dict[str, str]) -> str:
    parsed = urllib.parse.urlsplit(url)
    existing = urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
    merged = existing + [(k, v) for k, v in extra.items() if v is not None and v != ""]
    return urllib.parse.urlunsplit(
        (parsed.scheme, parsed.netloc, parsed.path, urllib.parse.urlencode(merged), parsed.fragment)
    )


def _render_virtual_login_html(params: dict[str, str], error_msg: str = "") -> str:
    e = html.escape
    client_id = e(params.get("client_id", ""))
    redirect_uri = e(params.get("redirect_uri", ""))
    scope = e(params.get("scope", "openid profile email offline_access"))
    code_challenge = e(params.get("code_challenge", ""))
    code_challenge_method = e(params.get("code_challenge_method", "S256"))
    state_val = e(params.get("state", ""))
    nonce_val = e(params.get("nonce", ""))
    username_val = e(params.get("username", "saleh@ssk-labs.dev"))
    err_html = (
        f'<div class="err-box">{e(error_msg)}</div>' if error_msg else ""
    )

    return f"""<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Virtual IdP Sign-In — SSK Labs</title>
  <link rel="icon" type="image/svg+xml" href="/assets/favicon.svg" />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700;800&display=swap" />
  <link rel="stylesheet" href="/shared/styles/tokens.css" />
  <link rel="stylesheet" href="/shared/styles/blueprint.css?v=7" />
  <style>
    .vidp-wrap {{ min-height: 100vh; display: grid; place-items: center; padding: 20px; }}
    .vidp-card {{ width: 100%; max-width: 460px; background: var(--card); border: var(--bw) solid var(--border); border-radius: var(--r); box-shadow: var(--sh); padding: 22px; }}
    .vidp-card h1 {{ margin: 10px 0 4px; font-size: 20px; font-weight: 800; }}
    .vidp-sub {{ margin: 0 0 16px; font-size: 13px; color: var(--muted); }}
    .vidp-meta {{ background: var(--sub); border: 1px solid var(--line); border-radius: var(--r-sm); padding: 10px 12px; margin-bottom: 16px; font-family: var(--font-mono); font-size: 11.5px; line-height: 1.55; word-break: break-all; color: var(--ink); }}
    .vidp-field {{ display: flex; flex-direction: column; gap: 5px; margin-bottom: 12px; }}
    .vidp-field label {{ font-size: 12px; font-weight: 800; text-transform: uppercase; color: var(--muted); }}
    .vidp-field input {{ width: 100%; padding: 9px 11px; border: var(--bw) solid var(--border); border-radius: var(--r-sm); background: var(--bg); color: var(--ink); font-family: var(--font-mono); font-size: 13px; }}
    .vidp-chips {{ display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }}
    .vidp-actions {{ display: flex; gap: 10px; margin-top: 16px; }}
    .vidp-actions button {{ flex: 1; }}
    .err-box {{ border: var(--bw) solid #dc2626; background: rgba(220,38,38,0.09); color: #dc2626; border-radius: var(--r-sm); padding: 10px 12px; margin-bottom: 14px; font-size: 12.5px; font-weight: 700; }}
  </style>
</head>
<body>
  <main class="vidp-wrap">
    <section class="vidp-card">
      <span class="ssk-tag">VIRTUAL IDP // PUBLIC PKCE LOGIN</span>
      <h1>Sign in to authorize</h1>
      <p class="vidp-sub">Demo login screen for the built-in RS256 Virtual IdP. Enter any username &amp; password or pick a test account.</p>
      {err_html}
      <div class="vidp-meta">
        <div><strong>client_id:</strong> {client_id}</div>
        <div><strong>scope:</strong> {scope}</div>
        <div><strong>pkce:</strong> {code_challenge_method} ({code_challenge[:22]}...)</div>
        <div><strong>redirect_uri:</strong> {redirect_uri}</div>
      </div>

      <div class="vidp-chips">
        <button type="button" class="chip on" data-user="saleh@ssk-labs.dev">Saleh (Admin)</button>
        <button type="button" class="chip" data-user="sara.dev@ssk-labs.dev">Sara (Dev)</button>
        <button type="button" class="chip" data-user="omar.audit@ssk-labs.dev">Omar (Auditor)</button>
      </div>

      <form method="post" action="/virtual-idp/authorize">
        <input type="hidden" name="client_id" value="{client_id}" />
        <input type="hidden" name="redirect_uri" value="{redirect_uri}" />
        <input type="hidden" name="scope" value="{scope}" />
        <input type="hidden" name="code_challenge" value="{code_challenge}" />
        <input type="hidden" name="code_challenge_method" value="{code_challenge_method}" />
        <input type="hidden" name="state" value="{state_val}" />
        <input type="hidden" name="nonce" value="{nonce_val}" />

        <div class="vidp-field">
          <label for="vidpUser">Username or Email</label>
          <input id="vidpUser" name="username" type="text" required value="{username_val}" autocomplete="username" />
        </div>
        <div class="vidp-field">
          <label for="vidpPass">Password (any demo password)</label>
          <input id="vidpPass" name="password" type="password" required value="demo-pkce-pass" autocomplete="current-password" />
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
    document.querySelectorAll('[data-user]').forEach(function (btn) {{
      btn.addEventListener('click', function () {{
        document.getElementById('vidpUser').value = btn.getAttribute('data-user');
        document.querySelectorAll('[data-user]').forEach(function (b) {{ b.classList.remove('on'); }});
        btn.classList.add('on');
      }});
    }});
  </script>
</body>
</html>"""


@virtual_idp_router.get("/authorize", response_class=HTMLResponse)
async def virtual_idp_authorize_page(request: Request) -> HTMLResponse:
    """Serve the interactive demo username/password login screen for the Virtual IdP."""
    q = dict(request.query_params)
    error_msg = ""
    if not q.get("client_id") or not q.get("redirect_uri"):
        error_msg = "Missing required OAuth 2.1 parameters: client_id and redirect_uri."
    elif q.get("code_challenge_method") != "S256" or not q.get("code_challenge"):
        error_msg = "Public PKCE requires code_challenge_method=S256 and a non-empty code_challenge."
    logger.info(
        "Virtual IdP /authorize login screen rendered",
        extra={"context": {"client_id": q.get("client_id", ""), "has_error": bool(error_msg)}},
    )
    return HTMLResponse(content=_render_virtual_login_html(q, error_msg), status_code=200)


@virtual_idp_router.post("/authorize", response_model=None)
async def virtual_idp_authorize_submit(request: Request) -> RedirectResponse | HTMLResponse:
    """Process demo login credentials, mint a single-use PKCE-bound code, and redirect to redirect_uri."""
    raw_body = (await request.body()).decode("utf-8", errors="replace")
    parsed = urllib.parse.parse_qs(raw_body, keep_blank_values=True)
    form = {k: (v[0] if v else "") for k, v in parsed.items()}

    redirect_uri = form.get("redirect_uri", "").strip()
    state_val = form.get("state", "")
    action = form.get("action", "approve")

    try:
        _validate_http_url(redirect_uri)
    except ValueError as exc:
        return HTMLResponse(content=_render_virtual_login_html(form, str(exc)), status_code=400)

    if action == "deny":
        target = _append_query(
            redirect_uri,
            {
                "error": "access_denied",
                "error_description": "The resource owner denied the authorization request.",
                "state": state_val,
            },
        )
        return RedirectResponse(url=target, status_code=302)

    username = form.get("username", "").strip()
    password = form.get("password", "")
    if not username or not password:
        return HTMLResponse(
            content=_render_virtual_login_html(form, "Please enter a demo username and password."),
            status_code=400,
        )

    if form.get("code_challenge_method") != "S256" or not form.get("code_challenge"):
        target = _append_query(
            redirect_uri,
            {
                "error": "invalid_request",
                "error_description": "OAuth 2.1 requires code_challenge_method=S256.",
                "state": state_val,
            },
        )
        return RedirectResponse(url=target, status_code=302)

    code_payload = {
        "jti": secrets.token_urlsafe(12),
        "client_id": form.get("client_id", ""),
        "redirect_uri": redirect_uri,
        "scope": form.get("scope", "openid profile email offline_access"),
        "code_challenge": form.get("code_challenge", ""),
        "nonce": form.get("nonce", ""),
        "username": username,
        "exp": int((time.time() + 300) * 1000),
    }
    encoded_code = "ssk_vcode_" + _b64url_encode(json.dumps(code_payload, separators=(",", ":")).encode("utf-8"))

    logger.info(
        "Virtual IdP issued authorization code via login screen",
        extra={"context": {"username": username, "client_id": form.get("client_id", "")}},
    )
    target = _append_query(redirect_uri, {"code": encoded_code, "state": state_val})
    return RedirectResponse(url=target, status_code=302)


@virtual_idp_router.get("/.well-known/openid-configuration")
async def virtual_idp_discovery(request: Request) -> dict[str, Any]:
    """Expose RFC 8414 discovery metadata for the built-in Public PKCE Virtual IdP."""
    base = f"{str(request.base_url).rstrip('/')}/virtual-idp"
    return {
        "issuer": base,
        "authorization_endpoint": f"{base}/authorize",
        "token_endpoint": f"{base}/token",
        "userinfo_endpoint": f"{base}/userinfo",
        "jwks_uri": f"{base}/.well-known/jwks.json",
        "response_types_supported": ["code"],
        "grant_types_supported": ["authorization_code", "refresh_token"],
        "code_challenge_methods_supported": ["S256"],
        "token_endpoint_auth_methods_supported": ["none"],
        "id_token_signing_alg_values_supported": ["RS256"],
        "scopes_supported": ["openid", "profile", "email", "offline_access"],
    }
