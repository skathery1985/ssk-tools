"""OIDC Discovery, JWKS, and Token Exchange CORS helper endpoints for OIDC Studio."""

import asyncio
import json
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import RedirectResponse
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


@virtual_idp_router.get("/authorize")
async def virtual_idp_authorize_redirect(request: Request) -> RedirectResponse:
    """Redirect browser visits to the simulated /virtual-idp/authorize URL back to OIDC Studio."""
    logger.info(
        "Virtual IdP /authorize visited directly; redirecting to OIDC Studio",
        extra={"context": {"query": str(request.url.query)[:200]}},
    )
    return RedirectResponse(url="/apps/oidc-studio/index.html#flow", status_code=302)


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
