"""Constants for 3D Captain."""
DOMAIN = "fab3d"
STORAGE_KEY = "fab3d"
STORAGE_VERSION = 1
URL_BASE = "/fab3d_static"
PANEL_URL = "fab3d"
SIGNAL_UPDATED = "fab3d_updated"
SIGNAL_COMMAND = "fab3d_command"
SIGNAL_HOUSE = "fab3d_house_mode"
THREE_VERSION = "0.170.0"
THREE_CDN = f"https://cdn.jsdelivr.net/npm/three@{THREE_VERSION}"
# three.js files the frontend needs; relative imports are followed automatically
THREE_FILES = [
    "build/three.module.js",
    "examples/jsm/controls/OrbitControls.js",
    "examples/jsm/postprocessing/EffectComposer.js",
    "examples/jsm/postprocessing/RenderPass.js",
    "examples/jsm/postprocessing/UnrealBloomPass.js",
    "examples/jsm/postprocessing/OutputPass.js",
]
STYLE_KEYS = [
    "realistic", "neon", "blueprint", "day", "night", "synthwave", "homely", "homely_evening",
    "winter_evening", "architect", "pastel", "warm",
]
