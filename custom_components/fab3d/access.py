"""Only administrators change what 3D Captain stores for everyone."""
from __future__ import annotations

from homeassistant.core import Context, HomeAssistant
from homeassistant.exceptions import Unauthorized


async def async_require_admin(hass: HomeAssistant, context: Context | None) -> None:
    """Refuse other users. Automations and scripts without a user keep working."""
    if context is None or not context.user_id:
        return
    user = await hass.auth.async_get_user(context.user_id)
    if user is None or not user.is_admin:
        raise Unauthorized(context=context)
