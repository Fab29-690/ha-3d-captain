"""Keep a local copy of three.js so 3D Captain works without internet."""
from __future__ import annotations

import logging
import os
import posixpath
import re

import aiohttp

from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .const import THREE_CDN, THREE_FILES, THREE_VERSION

_LOGGER = logging.getLogger(__name__)
IMPORT_RE = re.compile(r"""(\bfrom\s*|\bimport\s*\(?\s*)(['"])([^'"]+)\2""")


def rewrite_imports(rel: str, text: str, done: dict, queue: list) -> str:
    """Point bare 'three' imports at the local build and queue relative imports for download."""
    depth = rel.count("/")

    def fix(match):
        spec = match.group(3)
        if spec == "three":
            target = "../" * depth + "build/three.module.js"
            return f"{match.group(1)}{match.group(2)}{target}{match.group(2)}"
        if spec.startswith("."):
            dep = posixpath.normpath(posixpath.join(posixpath.dirname(rel), spec))
            if dep not in done and dep not in queue:
                queue.append(dep)
        return match.group(0)

    return IMPORT_RE.sub(fix, text)


def _write(path: str, text: str) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text)


def _write_shims(vendor_dir: str) -> None:
    """Fallback: point every module at the CDN (+esm builds share one three instance)."""
    _write(os.path.join(vendor_dir, "build/three.module.js"), f"export * from '{THREE_CDN}/+esm';\n")
    for rel in THREE_FILES[1:]:
        _write(os.path.join(vendor_dir, rel), f"export * from '{THREE_CDN}/{rel}/+esm';\n")


async def async_ensure_three(hass: HomeAssistant, frontend_dir: str) -> str:
    """Download three.js once into frontend/vendor/<version>/. Returns 'local' or 'cdn'."""
    vendor_dir = os.path.join(frontend_dir, "vendor")
    marker = os.path.join(vendor_dir, ".version")

    def _ok() -> bool:
        try:
            with open(marker, encoding="utf-8") as fh:
                return fh.read().strip() == THREE_VERSION
        except OSError:
            return False

    if await hass.async_add_executor_job(_ok):
        return "local"
    session = async_get_clientsession(hass)
    done: dict[str, str] = {}
    queue = list(THREE_FILES)
    try:
        while queue:
            rel = queue.pop(0)
            if rel in done:
                continue
            async with session.get(f"{THREE_CDN}/{rel}", timeout=aiohttp.ClientTimeout(total=30)) as resp:
                resp.raise_for_status()
                text = await resp.text()
            done[rel] = rewrite_imports(rel, text, done, queue)
        for rel, text in done.items():
            await hass.async_add_executor_job(_write, os.path.join(vendor_dir, rel), text)
        await hass.async_add_executor_job(_write, marker, THREE_VERSION)
        _LOGGER.info("3D Captain: three.js %s stored locally (%d files)", THREE_VERSION, len(done))
        return "local"
    except Exception as err:  # noqa: BLE001 - any network problem means: use the CDN
        _LOGGER.warning("3D Captain: could not download three.js (%s), the frontend will load it from the CDN", err)
        await hass.async_add_executor_job(_write_shims, vendor_dir)
        return "cdn"


async def async_prepare_three(hass: HomeAssistant, frontend_dir: str) -> str:
    """Never hold up Home Assistant's start: until three.js is stored locally the frontend loads it
    from the CDN (small shims), the download runs in the background. Returns 'local' or 'cdn'."""
    vendor_dir = os.path.join(frontend_dir, "vendor")
    marker = os.path.join(vendor_dir, ".version")

    def _state() -> tuple[bool, bool]:
        try:
            with open(marker, encoding="utf-8") as fh:
                done = fh.read().strip() == THREE_VERSION
        except OSError:
            done = False
        return done, os.path.exists(os.path.join(vendor_dir, "build/three.module.js"))

    done, present = await hass.async_add_executor_job(_state)
    if done:
        return "local"
    if not present:
        await hass.async_add_executor_job(_write_shims, vendor_dir)
    create = getattr(hass, "async_create_background_task", None)
    if create is not None:
        create(async_ensure_three(hass, frontend_dir), "fab3d_three_download")
    else:
        hass.async_create_task(async_ensure_three(hass, frontend_dir))
    return "cdn"
