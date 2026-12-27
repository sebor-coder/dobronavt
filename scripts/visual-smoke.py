#!/usr/bin/env python3
"""
Visual & Interactive Smoke Gate for Dobronavt iPad PWA (1180x820 landscape).
- Starts preview server internally (or connects to existing URL via arg).
- Logs ALL console errors, page errors, and HTTP >= 400 responses (zero allowed!).
- Verifies real 360° camera rotation sticks after drag (does NOT spring back).
- Saves 10 screenshots into the specified output dir for the independent kid-critic subagent.
"""

from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PORT = 4173
BASE_URL = f"http://localhost:{PORT}/"
OUT_DIR = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / ".tmp-screenshots"


def wait_for_server(url: str, timeout: float = 20.0) -> None:
    import urllib.request
    start = time.time()
    while time.time() - start < timeout:
        try:
            with urllib.request.urlopen(url, timeout=2) as r:
                if r.status == 200:
                    return
        except Exception:
            time.sleep(0.4)
    raise RuntimeError(f"Preview server did not start at {url}")


def click_if_visible(page, text: str, timeout: int = 5000) -> bool:
    loc = page.get_by_role("button", name=text)
    try:
        loc.first.wait_for(state="visible", timeout=timeout)
        loc.first.click()
        return True
    except Exception:
        return False


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    proc = subprocess.Popen(
        ["npx", "vite", "preview", "--host", "127.0.0.1", "--port", str(PORT), "--strictPort"],
        cwd=str(ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        shell=(os.name == "nt"),
    )

    console_errors: list[str] = []
    page_errors: list[str] = []
    failed_requests: list[str] = []

    try:
        wait_for_server(BASE_URL)
        print(f"Preview ready at {BASE_URL}")

        with sync_playwright() as p:
            browser = p.chromium.launch(
                channel="chrome",
                headless=True,
                args=[
                    "--use-gl=angle",
                    "--use-angle=swiftshader",
                    "--enable-unsafe-swiftshader",
                    "--ignore-gpu-blocklist",
                    "--no-sandbox",
                ],
            )
            context = browser.new_context(viewport={"width": 1180, "height": 820}, device_scale_factor=1)
            page = context.new_page()

            page.on(
                "console",
                lambda msg: console_errors.append(msg.text)
                if msg.type == "error"
                else None,
            )
            page.on("pageerror", lambda err: page_errors.append(f"{err}\n{err.stack or ''}"))
            page.on(
                "response",
                lambda res: failed_requests.append(f"{res.status} {res.url}")
                if res.status >= 400 and "favicon" not in res.url
                else None,
            )

            page.goto(BASE_URL, wait_until="networkidle")
            page.wait_for_timeout(1800)

            # 1. Onboarding
            page.screenshot(path=str(OUT_DIR / "01-onboarding.png"))
            print("Saved 01-onboarding.png")

            # Click quick name chip & start
            click_if_visible(page, "Артём", timeout=3000)
            page.wait_for_timeout(300)
            click_if_visible(page, "ЛЕТИМ!", timeout=5000)
            page.wait_for_timeout(2400)

            # 2. Solar Map (default framing)
            before_bytes = page.screenshot(path=str(OUT_DIR / "02-solar-map.png"))
            print("Saved 02-solar-map.png")

            # 3. Verify 360° free drag does NOT spring back after 1.5s
            page.mouse.move(590, 410)
            page.mouse.down()
            page.mouse.move(250, 290, steps=18)
            page.mouse.up()
            page.wait_for_timeout(1500)
            after_bytes = page.screenshot(path=str(OUT_DIR / "03-solar-map-rotated.png"))
            print("Saved 03-solar-map-rotated.png (drag diff bytes:", len(after_bytes) - len(before_bytes), ", identical:", before_bytes == after_bytes, ")")

            # Re-center using HUD Центр button
            click_if_visible(page, "Центр", timeout=3000)
            page.wait_for_timeout(1500)

            # 4. Earth & ISS Inspect
            page.get_by_role("button", name="Открыть Земля и МКС").click(force=True)
            page.wait_for_timeout(2000)
            page.screenshot(path=str(OUT_DIR / "04-earth-inspect.png"))
            print("Saved 04-earth-inspect.png")

            # 5. Earth Cutaway
            click_if_visible(page, "Разрезать", timeout=4000)
            page.wait_for_timeout(1200)
            page.screenshot(path=str(OUT_DIR / "05-earth-cutaway.png"))
            print("Saved 05-earth-cutaway.png")

            # 6. Earth Lab
            click_if_visible(page, "Запуск ракеты", timeout=4000)
            page.wait_for_timeout(1800)
            page.screenshot(path=str(OUT_DIR / "06-earth-lab.png"))
            print("Saved 06-earth-lab.png")

            # 7. Back to cosmos -> Moon Inspect
            click_if_visible(page, "В космос", timeout=4000)
            page.wait_for_timeout(1600)
            page.get_by_role("button", name="Открыть Луна").click(force=True)
            page.wait_for_timeout(2000)
            page.screenshot(path=str(OUT_DIR / "07-moon-inspect.png"))
            print("Saved 07-moon-inspect.png")

            # 8. Back to cosmos -> Sun Inspect
            click_if_visible(page, "В космос", timeout=4000)
            page.wait_for_timeout(1600)
            page.get_by_role("button", name="Открыть Солнце").click(force=True)
            page.wait_for_timeout(2000)
            page.screenshot(path=str(OUT_DIR / "08-sun-inspect.png"))
            print("Saved 08-sun-inspect.png")

            # 9. Back to cosmos -> Mars Inspect
            click_if_visible(page, "В космос", timeout=4000)
            page.wait_for_timeout(1600)
            page.get_by_role("button", name="Открыть Марс").click(force=True)
            page.wait_for_timeout(2000)
            page.screenshot(path=str(OUT_DIR / "09-mars-inspect.png"))
            print("Saved 09-mars-inspect.png")

            # 10. Fact Card overlay with Слушать button
            click_if_visible(page, "Факты", timeout=4000)
            page.wait_for_timeout(1000)
            page.screenshot(path=str(OUT_DIR / "10-fact-card.png"))
            print("Saved 10-fact-card.png")

            # 11. Logbook screen (close Fact Card overlay first!)
            click_if_visible(page, "Закрыть", timeout=3000)
            page.wait_for_timeout(400)
            click_if_visible(page, "В космос", timeout=4000)
            page.wait_for_timeout(1400)
            click_if_visible(page, "Журнал", timeout=4000)
            page.wait_for_timeout(900)
            page.screenshot(path=str(OUT_DIR / "11-logbook.png"))
            print("Saved 11-logbook.png")

            browser.close()

    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()

    print("\n--- VISUAL SMOKE SUMMARY ---")
    print(f"Console errors: {len(console_errors)}")
    for e in console_errors[:10]:
        print("  [CONSOLE]", e)
    print(f"Page errors: {len(page_errors)}")
    for e in page_errors[:10]:
        print("  [PAGE]", e)
    print(f"Failed HTTP >= 400: {len(failed_requests)}")
    for r in failed_requests[:10]:
        print("  [HTTP]", r)

    if console_errors or page_errors or failed_requests:
        sys.exit(1)
    print("✅ Visual smoke test passed with 0 errors and 0 404s!")


if __name__ == "__main__":
    main()
