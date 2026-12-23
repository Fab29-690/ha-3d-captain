"""Run the backend checks without Home Assistant: python test/run.py from the project root."""
import ast
import asyncio
import inspect
from pathlib import Path

scope = {"__name__": "checks"}
for name in ("test/backend.py", "test/connect3.py"):
    code = compile(Path(name).read_text(encoding="utf-8"), name, "exec", ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)

    async def run():
        result = eval(code, scope)
        if inspect.isawaitable(result):
            await result
        if name.endswith("backend.py"):
            await scope["test"]()

    asyncio.run(run())
