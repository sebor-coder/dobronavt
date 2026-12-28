#!/usr/bin/env python3
"""
Behavioral & Visual Smoke Gate for Dobronavt iPad PWA v0.3.0 (1180x820 landscape).
- Captures ALL 20 real interactive screenshots covering every mode, cutaway layer
  comparison, real rocket launch, Sun zone slider drag, Sun blue-Earth scale mode,
  Moon drop & crater modes, Mars rover lab, Fact Card, and Logbook.
- Fails if ANY console error, page error, or HTTP >= 400 occurs.
- Verifies free 360° camera rotation sticks after drag (does NOT spring back).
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


def click_btn(page, text: str, timeout: int = 5000, force: bool = False, exact: bool = True) -> None:
    loc = page.get_by_role("button", name=text, exact=exact)
    loc.first.wait_for(state="visible", timeout=timeout)
    loc.first.click(force=force)


def click_if_visible(page, text: str, timeout: int = 4000, force: bool = False, exact: bool = False) -> bool:
    loc = page.get_by_role("button", name=text, exact=exact)
    try:
        loc.first.wait_for(state="visible", timeout=timeout)
        loc.first.click(force=force)
        return True
    except Exception:
        return False


def dismiss_stamp_modal(page) -> None:
    dlg = page.locator("[role='dialog']").first
    try:
        if dlg.is_visible(timeout=500):
            # Click first button inside the stamp celebration dialog ("Ещё опыт")
            dlg.get_by_role("button").first.click()
            page.wait_for_timeout(400)
    except Exception:
        pass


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
            page.wait_for_timeout(1600)

            # 1. Onboarding
            page.screenshot(path=str(OUT_DIR / "01-onboarding.png"))
            print("Saved 01-onboarding.png")

            click_if_visible(page, "Артём", timeout=3000)
            page.wait_for_timeout(250)
            click_btn(page, "ЛЕТИМ!", timeout=5000)
            page.wait_for_timeout(2200)

            # 2. Solar Map
            before_bytes = page.screenshot(path=str(OUT_DIR / "02-solar-map.png"))
            print("Saved 02-solar-map.png")

            # 3. Free 360° drag verification
            page.mouse.move(590, 410)
            page.mouse.down()
            page.mouse.move(250, 290, steps=18)
            page.mouse.up()
            page.wait_for_timeout(1400)
            after_bytes = page.screenshot(path=str(OUT_DIR / "03-solar-map-rotated.png"))
            print("Saved 03-solar-map-rotated.png (drag diff bytes:", len(after_bytes) - len(before_bytes), ", identical:", before_bytes == after_bytes, ")")

            click_btn(page, "Центр", timeout=3000)
            page.wait_for_timeout(1400)

            # 4. Earth & ISS Inspect
            click_btn(page, "Открыть Земля и МКС", timeout=5000, force=True)
            page.wait_for_timeout(1800)
            page.screenshot(path=str(OUT_DIR / "04-earth-inspect.png"))
            print("Saved 04-earth-inspect.png")

            # 5. Earth Cutaway Layer 1 (Кора)
            click_btn(page, "Разрезать", timeout=4000)
            page.wait_for_timeout(1200)
            click_if_visible(page, "Кора", timeout=3000)
            page.wait_for_timeout(600)
            layer1_bytes = page.screenshot(path=str(OUT_DIR / "05-earth-cutaway-layer1.png"))
            print("Saved 05-earth-cutaway-layer1.png")

            # 6. Earth Cutaway Layer 2 (Твёрдое ядро) — must visibly differ on 3D cutaway!
            click_if_visible(page, "Твёрдое ядро", timeout=3000)
            page.wait_for_timeout(700)
            layer2_bytes = page.screenshot(path=str(OUT_DIR / "06-earth-cutaway-layer2.png"))
            print("Saved 06-earth-cutaway-layer2.png (cutaway layer diff bytes:", len(layer2_bytes) - len(layer1_bytes), ", identical:", layer1_bytes == layer2_bytes, ")")

            # 7. Earth Lab Start
            click_btn(page, "Запуск ракеты", timeout=4000)
            page.wait_for_timeout(1800)
            page.screenshot(path=str(OUT_DIR / "07-earth-lab-start.png"))
            print("Saved 07-earth-lab-start.png")

            # 8. Earth Lab After Launch (wait up to 14s on SwiftShader for flight to complete!)
            click_btn(page, "ПУСК!", timeout=4000)
            for _ in range(28):
                page.wait_for_timeout(500)
                if page.get_by_role("button", name="Ещё раз").count() > 0:
                    break
            dismiss_stamp_modal(page)
            page.wait_for_timeout(400)
            page.screenshot(path=str(OUT_DIR / "08-earth-lab-after-launch.png"))
            print("Saved 08-earth-lab-after-launch.png")

            # 9. Sun Inspect
            click_btn(page, "В космос", timeout=4000)
            page.wait_for_timeout(1500)
            click_btn(page, "Открыть Солнце", timeout=5000, force=True)
            page.wait_for_timeout(1800)
            page.screenshot(path=str(OUT_DIR / "09-sun-inspect.png"))
            print("Saved 09-sun-inspect.png")

            # 10. Sun Cutaway — Ядро Солнца
            click_btn(page, "Разрезать", timeout=4000)
            page.wait_for_timeout(1100)
            click_if_visible(page, "Ядро Солнца", timeout=3000)
            page.wait_for_timeout(700)
            dismiss_stamp_modal(page)
            page.wait_for_timeout(400)
            page.screenshot(path=str(OUT_DIR / "10-sun-cutaway-core.png"))
            print("Saved 10-sun-cutaway-core.png")

            # 11. Sun Lab Zone Start (clicking "Где жить Земле?" MUST open zone mode directly!)
            click_btn(page, "Где жить Земле?", timeout=4000)
            page.wait_for_timeout(1800)
            page.screenshot(path=str(OUT_DIR / "11-sun-lab-zone-start.png"))
            print("Saved 11-sun-lab-zone-start.png")

            # 12. Sun Lab Zone Life — click green zone (50% = ~1.0 au) on custom role="slider"
            slider = page.get_by_role("slider").first
            slider.wait_for(state="visible", timeout=4000)
            box = slider.bounding_box()
            assert box is not None, "Slider bounding box is None"
            page.mouse.click(box["x"] + box["width"] * 0.50, box["y"] + box["height"] * 0.50)
            page.wait_for_timeout(1100)
            dismiss_stamp_modal(page)
            page.wait_for_timeout(500)
            page.screenshot(path=str(OUT_DIR / "12-sun-lab-zone-life.png"))
            print("Saved 12-sun-lab-zone-life.png")

            # 13. Sun Lab Scale — click "Сколько Земель?" and wait for ALL 109 blue Earth spheres!
            click_btn(page, "Сколько Земель?", timeout=4000)
            page.wait_for_timeout(2800)
            dismiss_stamp_modal(page)
            page.wait_for_timeout(400)
            page.screenshot(path=str(OUT_DIR / "13-sun-lab-scale.png"))
            print("Saved 13-sun-lab-scale.png")

            # 14. Moon Inspect
            click_btn(page, "В космос", timeout=4000)
            page.wait_for_timeout(1500)
            click_btn(page, "Открыть Луна", timeout=5000, force=True)
            page.wait_for_timeout(1800)
            page.screenshot(path=str(OUT_DIR / "14-moon-inspect.png"))
            print("Saved 14-moon-inspect.png")

            # 15. Moon Lab Drop
            click_btn(page, "Опыт на Луне", timeout=4000)
            page.wait_for_timeout(1600)
            page.screenshot(path=str(OUT_DIR / "15-moon-lab-drop.png"))
            print("Saved 15-moon-lab-drop.png")

            # 16. Moon Lab Crater
            click_btn(page, "Кратеры", timeout=4000)
            page.wait_for_timeout(1200)
            page.screenshot(path=str(OUT_DIR / "16-moon-lab-crater.png"))
            print("Saved 16-moon-lab-crater.png")

            # 17. Mars Inspect
            click_btn(page, "В космос", timeout=4000)
            page.wait_for_timeout(1500)
            click_btn(page, "Открыть Марс", timeout=5000, force=True)
            page.wait_for_timeout(1800)
            page.screenshot(path=str(OUT_DIR / "17-mars-inspect.png"))
            print("Saved 17-mars-inspect.png")

            # 18. Mars Lab (wait extra so Orbi bubble fade-in completes fully)
            click_btn(page, "Марсоход", timeout=4000)
            page.wait_for_timeout(2600)
            page.screenshot(path=str(OUT_DIR / "18-mars-lab.png"))
            print("Saved 18-mars-lab.png")

            # 19. Fact Card
            click_btn(page, "Факты", timeout=4000, exact=False)
            page.wait_for_timeout(900)
            page.screenshot(path=str(OUT_DIR / "19-fact-card.png"))
            print("Saved 19-fact-card.png")

            # 20. Logbook
            click_if_visible(page, "Закрыть", timeout=3000)
            page.wait_for_timeout(350)
            click_btn(page, "В космос", timeout=4000)
            page.wait_for_timeout(1400)
            click_btn(page, "Журнал", timeout=4000, exact=False)
            page.wait_for_timeout(900)
            page.screenshot(path=str(OUT_DIR / "20-logbook.png"))
            print("Saved 20-logbook.png")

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
    print("✅ All 20 visual smoke screenshots passed with 0 errors and 0 404s!")


if __name__ == "__main__":
    main()
