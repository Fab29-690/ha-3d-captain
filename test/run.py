"""Run the backend checks without Home Assistant: python test/run.py from the project root."""
import ast
import asyncio
import inspect
import sys
from pathlib import Path

sys.path.insert(0, ".")
scope = {"__name__": "checks"}
# access.py replaces the Home Assistant modules by its own stand-ins, so it comes last.
for name in ("test/backend.py", "test/connect3.py", "test/access.py"):
    code = compile(Path(name).read_text(encoding="utf-8"), name, "exec", ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)

    async def run():
        result = eval(code, scope)
        if inspect.isawaitable(result):
            await result
        if name.endswith(("backend.py", "access.py")):
            await scope["test"]()

    asyncio.run(run())
