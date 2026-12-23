"""Config flow for 3D Captain: nothing to configure, one instance."""
from __future__ import annotations

from homeassistant import config_entries

from .const import DOMAIN


class Fab3DConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Set up 3D Captain with one click."""

    VERSION = 1

    async def async_step_user(self, user_input=None):
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        if user_input is not None:
            return self.async_create_entry(title="3D Captain", data={})
        return self.async_show_form(step_id="user")
