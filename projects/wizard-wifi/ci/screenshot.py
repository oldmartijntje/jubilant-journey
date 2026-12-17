"""Three SVG screenshots of the real app, for the workflow's artifact (CI only).

    python ci/screenshot.py OUT_DIR
"""

import asyncio
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))

import cauldron as story  # noqa: E402
from app import WizardWifi  # noqa: E402


async def main(out: pathlib.Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    keys = story.walk_keys()
    moments = {"1-simmering.svg": 3, "2-boiled-over.svg": 5, "3-downloaded.svg": len(keys)}
    for name, upto in moments.items():
        app = WizardWifi(tick_seconds=None)
        async with app.run_test(size=(100, 40)) as pilot:
            for key in keys[:upto]:
                await pilot.press(key)
            await pilot.pause()
            path = app.save_screenshot(filename=name, path=str(out))
            print(path)
    if "Gurgle" not in (out / "3-downloaded.svg").read_text(encoding="utf-8"):
        raise SystemExit("the last screenshot does not show Old Gurgle")


if __name__ == "__main__":
    asyncio.run(main(pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "screenshots")))
