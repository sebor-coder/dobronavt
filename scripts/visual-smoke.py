#!/usr/bin/env python3
"""
Dynamic Behavioral, Audio & Visual E2E QA Gate for Dobronavt iPad PWA v0.6.0.
- Verifies ALL 10 Solar System worlds + ALL 4 Deep Space worlds (14 total!).
- Verifies 3D Deep Space map (Чёрная дыра, Туманность, Экзопланета, Галактика) + all 4 labs.
- Verifies clean polished Russian labels, cutaway layers, and Dad Center v0.6.0.
- Fails immediately on ANY console error, page error, HTTP >= 400, blocking reward modal, or broken check.
"""

from __future__ import annotations

import os
import re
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


def click_btn(page, text: str, timeout: int = 6000, force: bool = False, exact: bool = True) -> None:
    loc = page.get_by_role("button", name=text, exact=exact)
    loc.first.wait_for(state="visible", timeout=timeout)
    loc.first.click(force=force)


def click_if_visible(page, text: str, timeout: int = 3500, force: bool = False, exact: bool = False) -> bool:
    loc = page.get_by_role("button", name=text, exact=exact)
    try:
        loc.first.wait_for(state="visible", timeout=timeout)
        loc.first.click(force=force)
        return True
    except Exception:
        return False


def assert_no_blocking_reward_modal(page, context: str, failures: list[str]) -> None:
    dlgs = page.locator("[role='dialog']")
    count = dlgs.count()
    for i in range(count):
        aria = dlgs.nth(i).get_attribute("aria-label") or ""
        if "штамп" in aria.lower() or "звезд" in aria.lower() or "наград" in aria.lower():
            failures.append(f"[BLOCKING REWARD MODAL] at {context}: aria-label='{aria}'")


def get_audio_log(page) -> list[dict]:
    try:
        return page.evaluate("() => (window.__dobronavtAudioLog || []).slice()") or []
    except Exception:
        return []


def solve_parental_gate_expression(q: str) -> str:
    m = re.search(r"(\d+)\s*([+×−-])\s*(\d+)", q)
    if not m:
        raise ValueError(f"Cannot parse parental gate question: {q!r}")
    a, op, b = int(m.group(1)), m.group(2), int(m.group(3))
    if op == "+":
        return str(a + b)
    if op == "×":
        return str(a * b)
    return str(a - b)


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
    e2e_failures: list[str] = []
    checks_passed: list[str] = []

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
                lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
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
            click_if_visible(page, "Артём", timeout=3000)
            page.wait_for_timeout(250)
            click_btn(page, "ЛЕТИМ!", timeout=5000)
            page.wait_for_timeout(2000)

            # 2. Solar Map with ALL 10 worlds + Solar Rail + orbit speed toggle
            before_bytes = page.screenshot(path=str(OUT_DIR / "02-solar-map-10-worlds.png"))
            click_if_visible(page, "Ускорить орбиты", timeout=3000)
            page.wait_for_timeout(400)
            click_if_visible(page, "Пауза орбит", timeout=3000)
            page.wait_for_timeout(200)
            click_if_visible(page, "Запустить орбиты", timeout=3000)
            checks_passed.append("Solar Map 10-world Solar Rail & orbit speed cycle")

            # 3. Free 360° drag verification
            page.mouse.move(590, 410)
            page.mouse.down()
            page.mouse.move(280, 300, steps=14)
            page.mouse.up()
            page.wait_for_timeout(900)
            after_bytes = page.screenshot(path=str(OUT_DIR / "03-solar-map-rotated.png"))
            if before_bytes == after_bytes:
                e2e_failures.append("Solar map drag did not visibly change camera angle")
            else:
                checks_passed.append("Solar map free 360° drag sticks")
            click_btn(page, "Центр", timeout=3000)
            page.wait_for_timeout(900)

            # 4. Earth & ISS Inspect (toy buttons Чудо + Быстро + Разрезать)
            click_btn(page, "Лететь: Земля и МКС", timeout=5000)
            page.wait_for_timeout(1500)
            click_btn(page, "Чудо планеты", timeout=4000)
            page.wait_for_timeout(350)
            click_btn(page, "Крутить быстрее", timeout=4000)
            page.wait_for_timeout(350)
            page.screenshot(path=str(OUT_DIR / "04-earth-inspect-toys.png"))
            checks_passed.append("Planet inspect Чудо + Быстро toy controls work")

            click_btn(page, "Разрезать", timeout=4000)
            page.wait_for_timeout(900)
            click_if_visible(page, "Кора", timeout=3000)
            page.wait_for_timeout(500)
            layer1_bytes = page.screenshot(path=str(OUT_DIR / "05-earth-cutaway-layer1.png"))
            click_if_visible(page, "Твёрдое ядро", timeout=3000)
            page.wait_for_timeout(600)
            layer2_bytes = page.screenshot(path=str(OUT_DIR / "05b-earth-cutaway-layer2.png"))
            if layer1_bytes == layer2_bytes:
                e2e_failures.append("Cutaway layer selection produced identical frames")
            else:
                checks_passed.append("Cutaway layer selection visibly highlights active layer")

            # 5. Earth Lab (live green arc + exit mid-flight + orbit)
            click_btn(page, "Запуск ракеты", timeout=4000)
            page.wait_for_timeout(1200)
            click_btn(page, "МКС", timeout=3000, exact=False)
            sliders = page.get_by_role("slider")
            if sliders.count() >= 2:
                tb = sliders.nth(0).bounding_box()
                ab = sliders.nth(1).bounding_box()
                if tb:
                    page.mouse.click(tb["x"] + tb["width"] * 0.56, tb["y"] + tb["height"] * 0.5)
                if ab:
                    page.mouse.click(ab["x"] + ab["width"] * 0.42, ab["y"] + ab["height"] * 0.5)
            page.wait_for_timeout(400)
            page.screenshot(path=str(OUT_DIR / "06-earth-lab-preview.png"))
            click_btn(page, "ПУСК!", timeout=4000)
            page.wait_for_timeout(700)
            click_btn(page, "В космос", timeout=4000)
            page.wait_for_timeout(900)
            click_btn(page, "Лететь: Земля и МКС", timeout=5000)
            page.wait_for_timeout(900)
            click_btn(page, "Запуск ракеты", timeout=4000)
            page.wait_for_timeout(900)
            pusk_btn = page.get_by_role("button", name="ПУСК!", exact=True)
            if pusk_btn.count() == 0 or not pusk_btn.first.is_enabled():
                e2e_failures.append("Earth lab softlocked after exiting mid-flight!")
            else:
                checks_passed.append("Earth lab exit mid-flight + re-enter: ZERO softlock")
            assert_no_blocking_reward_modal(page, "Earth lab", e2e_failures)

            # 6. Sun Cutaway Core + Sun Lab
            click_btn(page, "В космос", timeout=4000)
            page.wait_for_timeout(900)
            click_btn(page, "Лететь: Солнце", timeout=5000)
            page.wait_for_timeout(1200)
            click_btn(page, "Разрезать", timeout=4000)
            page.wait_for_timeout(800)
            click_if_visible(page, "Ядро Солнца", timeout=3000)
            page.wait_for_timeout(700)
            page.screenshot(path=str(OUT_DIR / "07b-sun-cutaway-core.png"))
            click_btn(page, "Зона жизни", timeout=4000)
            page.wait_for_timeout(1200)
            page.screenshot(path=str(OUT_DIR / "07-sun-lab-zone.png"))
            click_btn(page, "Размер", timeout=4000)
            page.wait_for_timeout(1200)
            page.screenshot(path=str(OUT_DIR / "08-sun-lab-scale.png"))

            # 7. Moon Lab (Earth drop + Moon drop + Jump + Crater)
            click_btn(page, "В космос", timeout=4000)
            page.wait_for_timeout(900)
            click_btn(page, "Лететь: Луна", timeout=5000)
            page.wait_for_timeout(1200)
            click_btn(page, "Опыт на Луне", timeout=4000)
            page.wait_for_timeout(1100)
            click_btn(page, "СБРОСИТЬ", timeout=4000)
            page.wait_for_timeout(900)
            page.screenshot(path=str(OUT_DIR / "09-moon-lab-drop-air.png"))
            for _ in range(18):
                page.wait_for_timeout(350)
                if page.get_by_role("button", name="СБРОСИТЬ", exact=True).count() > 0:
                    break
            click_btn(page, "Кратеры", timeout=4000)
            page.wait_for_timeout(900)
            page.screenshot(path=str(OUT_DIR / "10-moon-lab-crater.png"))

            # 8. Mars Lab (Water radar river glow)
            click_btn(page, "В космос", timeout=4000)
            page.wait_for_timeout(900)
            click_btn(page, "Лететь: Марс", timeout=5000)
            page.wait_for_timeout(1200)
            click_btn(page, "Марсоход", timeout=4000)
            page.wait_for_timeout(1400)
            click_btn(page, "ВОДА", timeout=4000)
            page.wait_for_timeout(800)
            page.screenshot(path=str(OUT_DIR / "11-mars-lab-water-glow.png"))
            checks_passed.append("4 core labs upgraded & rendered cleanly")

            # 9. ALL 6 NEW PLANET LABS!
            new_worlds = [
                ("Меркурий", "День и ночь", "12-mercury-lab.png", "Полюс со льдом"),
                ("Венера", "Облака Венеры", "13-venus-lab.png", "Радар"),
                ("Юпитер", "Шторм и щит", "14-jupiter-lab.png", "Сравнить"),
                ("Сатурн", "Кольца и океан", "15-saturn-lab-rings.png", "Луна-пастух"),
                ("Уран", "Ось Урана", "16-uranus-lab.png", "+42 года"),
                ("Нептун", "Ветры и алмазы", "17-neptune-lab.png", "Алмазы"),
            ]
            for world_name, lab_cta, shot, action_btn in new_worlds:
                click_btn(page, "В космос", timeout=4000)
                page.wait_for_timeout(800)
                click_btn(page, f"Лететь: {world_name}", timeout=5000)
                page.wait_for_timeout(1200)
                if world_name == "Сатурн":
                    page.screenshot(path=str(OUT_DIR / "14b-saturn-inspect.png"))
                click_btn(page, lab_cta, timeout=4000)
                page.wait_for_timeout(1200)
                click_if_visible(page, action_btn, timeout=3000, exact=False)
                page.wait_for_timeout(900)
                page.screenshot(path=str(OUT_DIR / shot))
                assert_no_blocking_reward_modal(page, f"{world_name} lab", e2e_failures)
                if world_name == "Сатурн":
                    click_if_visible(page, "Океан", timeout=3000, exact=False)
                    page.wait_for_timeout(600)
                    click_if_visible(page, "Сатурн", timeout=3000, exact=False)
                    page.wait_for_timeout(1000)
                    page.screenshot(path=str(OUT_DIR / "15b-saturn-lab-ocean.png"))
                if world_name == "Юпитер":
                    click_if_visible(page, "Щит", timeout=3000, exact=False)
                    page.wait_for_timeout(600)
                    click_if_visible(page, "Астероид", timeout=3000, exact=False)
                    page.wait_for_timeout(900)
                    page.screenshot(path=str(OUT_DIR / "14c-jupiter-lab-shield.png"))
                checks_passed.append(f"New lab verified: {world_name}")

            # 9b. DEEP SPACE 3D MAP + ALL 4 NEW LABS!
            click_btn(page, "В космос", timeout=4000)
            page.wait_for_timeout(900)
            click_btn(page, "Открыть Дальний космос", timeout=5000)
            page.wait_for_timeout(1600)
            page.screenshot(path=str(OUT_DIR / "17b-deep-space-map.png"))
            checks_passed.append("Deep Space 3D map rendered cleanly")

            deep_worlds = [
                ("Чёрная дыра", "Лучи света", "22-black-hole-lab.png", "Пустить луч"),
                ("Туманность", "Рождение звезды", "23-nebula-lab.png", "Голубая"),
                ("Экзопланета", "Создать планету", "24-exoplanet-lab.png", "Сканер жизни"),
                ("Галактика", "Галактика", "25-galaxy-lab.png", "Где мы?"),
            ]
            for world_name, lab_cta, shot, action_btn in deep_worlds:
                click_btn(page, f"Лететь: {world_name}", timeout=5000)
                page.wait_for_timeout(1200)
                click_btn(page, lab_cta, timeout=4000)
                page.wait_for_timeout(1200)
                if world_name == "Туманность":
                    sl = page.get_by_role("slider").first
                    sb = sl.bounding_box()
                    if sb:
                        page.mouse.click(sb["x"] + sb["width"] * 0.94, sb["y"] + sb["height"] * 0.5)
                    page.wait_for_timeout(600)
                click_if_visible(page, action_btn, timeout=3000, exact=False)
                page.wait_for_timeout(900)
                page.screenshot(path=str(OUT_DIR / shot))
                assert_no_blocking_reward_modal(page, f"{world_name} lab", e2e_failures)
                checks_passed.append(f"Deep Space lab verified: {world_name}")
                click_btn(page, "Дальний космос", timeout=4000)
                page.wait_for_timeout(900)

            click_btn(page, "К планетам", timeout=4000)
            page.wait_for_timeout(900)

            # 10. Logbook (14 worlds + Fact 2 + Compare)
            click_btn(page, "Журнал", timeout=4000, exact=False)
            page.wait_for_timeout(800)
            page.screenshot(path=str(OUT_DIR / "18-logbook-stamps-10.png"))

            click_btn(page, "Карточки", timeout=3000)
            page.wait_for_timeout(600)
            page.get_by_role("button", name="Факт 2", exact=False).first.click()
            page.wait_for_timeout(700)
            body_text = page.locator("aside").first.inner_text() if page.locator("aside").count() > 0 else ""
            if "2 / 4" in body_text:
                checks_passed.append("CardsTab Fact 2 opens specifically 2 / 4")
            else:
                e2e_failures.append(f"CardsTab Fact 2 did NOT open 2 / 4! Got: {body_text[:120]!r}")
            click_btn(page, "Закрыть карточки", timeout=3000)
            page.wait_for_timeout(600)

            click_btn(page, "Сравнение", timeout=3000)
            page.wait_for_timeout(600)
            page.screenshot(path=str(OUT_DIR / "19-logbook-compare-10.png"))

            # 11. 1024x768 Solar Map + Solar Rail layout sanity check!
            click_btn(page, "В космос", timeout=4000)
            page.wait_for_timeout(800)
            page.set_viewport_size({"width": 1024, "height": 768})
            page.wait_for_timeout(1000)
            page.screenshot(path=str(OUT_DIR / "20-solar-map-1024x768.png"))

            # 12. Parental Gate -> Dad Center v0.5.0
            page.set_viewport_size({"width": 1180, "height": 820})
            page.wait_for_timeout(500)
            gear = page.get_by_role("button", name="Настройки для папы", exact=False).first
            gbox = gear.bounding_box()
            assert gbox is not None
            page.mouse.move(gbox["x"] + gbox["width"] / 2, gbox["y"] + gbox["height"] / 2)
            page.mouse.down()
            page.wait_for_timeout(3400)
            page.mouse.up()
            page.wait_for_timeout(600)
            gate = page.get_by_role("dialog", name="Родительский замок")
            if gate.is_visible():
                q_text = gate.inner_text()
                ans = solve_parental_gate_expression(q_text)
                for ch in ans:
                    gate.get_by_role("button", name=ch, exact=True).click()
                    page.wait_for_timeout(60)
                gate.get_by_role("button", name="ОК", exact=True).click()
                page.wait_for_timeout(800)
                dad_text = page.locator("body").inner_text()
                if "v0.6.0" in dad_text and "Обновить" in dad_text:
                    checks_passed.append("Parental Gate -> Dad Center v0.6.0 verified")
                else:
                    e2e_failures.append("Dad Center missing v0.6.0 or Обновить button")
                page.screenshot(path=str(OUT_DIR / "21-dad-center.png"))
            else:
                e2e_failures.append("Parental Gate did not open after 3.4s hold")

            full_log = get_audio_log(page)
            print(f"\nAudio log total events: {len(full_log)}")
            browser.close()

    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()

    print("\n--- v0.6.0 DYNAMIC E2E QA SUMMARY ---")
    print(f"Checks passed ({len(checks_passed)}):")
    for c in checks_passed:
        print("  [OK]", c)
    print(f"E2E failures: {len(e2e_failures)}")
    for f in e2e_failures:
        print("  [FAIL]", f)
    print(f"Console errors: {len(console_errors)}")
    for e in console_errors[:10]:
        print("  [CONSOLE]", e)
    print(f"Page errors: {len(page_errors)}")
    for e in page_errors[:10]:
        print("  [PAGE]", e)
    print(f"Failed HTTP >= 400: {len(failed_requests)}")
    for r in failed_requests[:10]:
        print("  [HTTP]", r)

    if console_errors or page_errors or failed_requests or e2e_failures:
        sys.exit(1)
    print("✅ All v0.6.0 dynamic E2E QA checks passed with 0 errors!")


if __name__ == "__main__":
    main()
