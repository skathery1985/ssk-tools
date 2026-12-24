"""Network diagnostics helper router for IT Studio (Public IP detection)."""

import asyncio
import ipaddress
import json
import urllib.parse
import urllib.request
from typing import Any

from fastapi import APIRouter, Request

from server.logger import logger

router = APIRouter(prefix="/api/network", tags=["network"])

_EXTERNAL_IP_URL = "https://api64.ipify.org?format=json"


def _is_public_ip(raw_ip: str) -> bool:
    try:
        addr = ipaddress.ip_address(raw_ip.strip())
        return not (
            addr.is_private
            or addr.is_loopback
            or addr.is_link_local
            or addr.is_reserved
            or addr.is_multicast
        )
    except ValueError:
        return False


def _ip_version_label(raw_ip: str) -> str:
    try:
        return f"IPv{ipaddress.ip_address(raw_ip.strip()).version}"
    except ValueError:
        return ""


def _fetch_external_public_ip() -> str:
    req = urllib.request.Request(
        _EXTERNAL_IP_URL,
        headers={"Accept": "application/json", "User-Agent": "SSK-Labs-Network/1.0"},
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=5) as resp:
        data = json.loads(resp.read().decode("utf-8", errors="replace"))
        return str(data.get("ip", "")).strip()


@router.get("/ip")
async def get_public_ip(request: Request) -> dict[str, Any]:
    """Return the caller's public IP address (and edge geo headers when available)."""
    forwarded = request.headers.get("x-forwarded-for", "")
    candidate = (
        forwarded.split(",")[0].strip()
        if forwarded
        else (
            request.headers.get("x-real-ip", "").strip()
            or request.headers.get("cf-connecting-ip", "").strip()
            or (request.client.host if request.client else "")
        )
    )

    source = "header"
    ip_value = candidate

    if not _is_public_ip(ip_value):
        try:
            resolved = await asyncio.to_thread(_fetch_external_public_ip)
            if resolved:
                ip_value = resolved
                source = "external"
        except Exception as exc:
            logger.warning(
                "External public IP lookup failed",
                extra={"context": {"candidate": candidate, "error": str(exc)}},
            )
            source = "local"

    country = request.headers.get("x-vercel-ip-country", "").strip()
    city_raw = request.headers.get("x-vercel-ip-city", "").strip()
    city = urllib.parse.unquote(city_raw) if city_raw else ""

    return {
        "ip": ip_value,
        "version": _ip_version_label(ip_value),
        "country": country,
        "city": city,
        "source": source,
    }
