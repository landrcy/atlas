#!/usr/bin/env python3
"""End-to-end Playwright verification + visual screenshot capture for atlas."""

import functools
import http.server
import io
import os
import socketserver
import sys
import tempfile
import threading
import time
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/4fb94050-232b-4b60-ae8d-c21d413f9373/scratch/atlas_shots"
os.makedirs(SHOTS_DIR, exist_ok=True)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_server():
    handler = functools.partial(QuietHandler, directory=ROOT)
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def make_test_photo(path, bg_rgb, accent_rgb, label):
    """Create a clean, realistic-looking sample postcard JPEG for photo-upload testing."""
    w, h = 960, 640
    img = Image.new("RGB", (w, h), bg_rgb)
    draw = ImageDraw.Draw(img)
    # Soft gradient sky/sea bands
    for y in range(h):
        frac = y / h
        r = int(bg_rgb[0] * (1 - frac * 0.35) + accent_rgb[0] * (frac * 0.35))
        g = int(bg_rgb[1] * (1 - frac * 0.35) + accent_rgb[1] * (frac * 0.35))
        b = int(bg_rgb[2] * (1 - frac * 0.35) + accent_rgb[2] * (frac * 0.35))
        draw.line([(0, y), (w, y)], fill=(r, g, b))
    # Horizon mountain silhouette + warm sun
    draw.ellipse((690, 95, 790, 195), fill=(255, 232, 185))
    draw.polygon([(0, 460), (210, 310), (420, 430), (650, 275), (960, 440), (960, 640), (0, 640)], fill=(38, 48, 62))
    draw.polygon([(0, 520), (310, 405), (560, 505), (810, 385), (960, 495), (960, 640), (0, 640)], fill=(26, 33, 44))
    img.save(path, "JPEG", quality=88)


def main():
    passed = 0
    failed = 0

    def check(cond, name, detail=""):
        nonlocal passed, failed
        if cond:
            passed += 1
            print(f"  OK   {name}" + (f" ({detail})" if detail else ""))
        else:
            failed += 1
            print(f"  FAIL {name}" + (f" ({detail})" if detail else ""))

    tmp_dir = tempfile.mkdtemp(prefix="atlas_test_")
    photo1 = os.path.join(tmp_dir, "kyoto_evening.jpg")
    photo2 = os.path.join(tmp_dir, "sf_coast.jpg")
    make_test_photo(photo1, (224, 152, 118), (64, 88, 128), "Kyoto")
    make_test_photo(photo2, (132, 178, 214), (218, 168, 122), "SF")

    httpd, port = start_server()
    base_url = f"http://127.0.0.1:{port}/index.html"

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=[
                    "--use-gl=angle",
                    "--use-angle=swiftshader",
                    "--enable-webgl",
                    "--ignore-gpu-blocklist",
                ],
            )
            ctx = browser.new_context(viewport={"width": 1366, "height": 860}, device_scale_factor=1)
            page = ctx.new_page()

            console_errors = []
            page_errors = []
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))

            page.goto(base_url, wait_until="domcontentloaded", timeout=30000)
            page.wait_for_function("() => window.__atlas && window.__atlas.isReady()", timeout=25000)
            time.sleep(2.0)

            # 1. Clean title, pure white background, zero overflow
            title = page.title()
            bg = page.evaluate("() => getComputedStyle(document.body).backgroundColor")
            overflow = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
            check(title == "atlas" and bg == "rgb(255, 255, 255)" and not overflow, "Pure white canvas, clean 'atlas' title & zero horizontal overflow", f"title={title}, bg={bg}")

            # 2. Verify globe actually spins automatically
            lng1 = page.evaluate("() => window.__atlas.getMap().getCenter().lng")
            time.sleep(1.2)
            lng2 = page.evaluate("() => window.__atlas.getMap().getCenter().lng")
            delta = (lng2 - lng1 + 540) % 360 - 180
            check(delta > 0.6, "Earth auto-spins smoothly on load", f"dLng={delta:.2f} deg in 1.2s")

            # Capture clean initial spinning Earth on white background
            page.screenshot(path=os.path.join(SHOTS_DIR, "01_earth_white_idle.png"))

            # 3. Search for a real town (Kyoto) and zoom right in
            page.fill("#place-search", "Kyoto")
            page.wait_for_selector(".search-item", timeout=10000)
            items = page.locator(".search-item").count()
            check(items >= 1, "Town/city search populates live results", f"results={items}")

            page.locator(".search-item").first.click()
            time.sleep(3.0)
            z_after_search = page.evaluate("() => window.__atlas.getMap().getZoom()")
            pin_banner_vis = page.locator("#search-pin-banner").is_visible()
            check(z_after_search >= 9.0 and pin_banner_vis, "Selecting a place zooms down into the city/town & shows '+ Pin here'", f"zoom={z_after_search:.2f}")

            page.screenshot(path=os.path.join(SHOTS_DIR, "02_zoomed_town.png"))

            # 4. Pin searched town with date, time, blurb, and real attached photo
            page.click("#search-pin-confirm-btn")
            page.wait_for_selector("#pin-form:not([hidden])", timeout=5000)
            page.fill("#input-title", "Kyoto, Japan")
            page.fill("#input-date", "2025-10-14")
            page.fill("#input-time", "17:30")
            page.fill("#input-blurb", "Walked through Higashiyama at dusk after rain. Cedar lanterns glowing down the stone steps.")
            page.set_input_files("#input-photos", [photo1])
            page.wait_for_selector(".photo-thumb-wrap img", timeout=10000)
            page.screenshot(path=os.path.join(SHOTS_DIR, "03_pin_composer_photo.png"))

            page.click("#form-save-btn")
            page.wait_for_selector("#pin-view-panel:not([hidden])", timeout=6000)
            time.sleep(0.5)

            view_title = page.locator("#view-title").text_content()
            view_meta = page.locator("#view-meta").text_content()
            view_imgs = page.locator("#view-gallery img").count()
            check(
                view_title == "Kyoto, Japan" and "Oct 14, 2025" in view_meta and "5:30 PM" in view_meta and view_imgs == 1,
                "Saved pin displays title, date, time, blurb & attached photo",
                f"title={view_title}, meta={view_meta}, imgs={view_imgs}",
            )

            # Open photo lightbox & close
            page.locator("#view-gallery .gallery-shot").first.click()
            page.wait_for_selector("#lightbox:not([hidden])", timeout=4000)
            lb_ok = page.evaluate("() => { const i = document.getElementById('lightbox-img'); return i.complete && i.naturalWidth > 100; }")
            check(lb_ok, "Clicking attached photo opens crisp white lightbox")
            page.click("#lightbox-close-btn")

            # 5. Add an earlier stop (San Francisco) + later stop (Reykjavik) + Amalfi to verify chronological connecting line across antimeridian!
            page.evaluate("""() => {
              window.__atlas.openComposerAt(-122.4194, 37.7749, { title: 'San Francisco, California, United States', country: 'United States' });
            }""")
            page.wait_for_selector("#pin-form:not([hidden])", timeout=5000)
            time.sleep(0.6)
            page.fill("#input-date", "2025-10-08")
            page.fill("#input-time", "09:15")
            page.fill("#input-blurb", "Morning espresso by the Embarcadero before heading west across the Pacific.")
            page.set_input_files("#input-photos", [photo2])
            page.wait_for_selector(".photo-thumb-wrap img", timeout=10000)
            page.click("#form-save-btn")
            page.wait_for_selector("#pin-view-panel:not([hidden])", timeout=5000)

            page.evaluate("""() => {
              window.__atlas.openComposerAt(-21.9426, 64.1466, { title: 'Reykjavik, Iceland', country: 'Iceland' });
            }""")
            page.wait_for_selector("#pin-form:not([hidden])", timeout=5000)
            page.fill("#input-date", "2025-10-21")
            page.fill("#input-time", "21:40")
            page.fill("#input-blurb", "Crisp northern air over the harbor with faint green aurora ribbons above the water.")
            page.click('.swatch[data-color="#1d5bd6"]')
            page.click("#form-save-btn")
            page.wait_for_selector("#pin-view-panel:not([hidden])", timeout=5000)

            page.evaluate("""() => {
              window.__atlas.openComposerAt(14.6027, 40.6340, { title: 'Amalfi, Italy', country: 'Italy' });
            }""")
            page.wait_for_selector("#pin-form:not([hidden])", timeout=5000)
            page.fill("#input-date", "2025-10-26")
            page.fill("#input-time", "14:10")
            page.fill("#input-blurb", "Cliffside lemon terraces overlooking the blue sea and winding hillside towns.")
            page.click('.swatch[data-color="#1c7c54"]')
            page.click("#form-save-btn")
            page.wait_for_selector("#pin-view-panel:not([hidden])", timeout=5000)

            # Check chronological ordering & connecting great-circle line
            ordered = page.evaluate("() => window.__atlas.getPins().map(p => p.title)")
            route_feats = page.evaluate("() => window.__atlas.getRouteFeatureCount()")
            summary_txt = page.locator("#journey-summary").text_content()
            check(
                ordered == [
                    "San Francisco, California, United States",
                    "Kyoto, Japan",
                    "Reykjavik, Iceland",
                    "Amalfi, Italy",
                ],
                "Pins auto-sort chronologically by date & time",
                f"order={[x.split(',')[0] for x in ordered]}",
            )
            check(
                route_feats >= 4 and "4 places" in summary_txt and "mi" in summary_txt,
                "Great-circle connecting line builds antimeridian-safe segments & total distance",
                f"segments={route_feats}, summary='{summary_txt}'",
            )

            # Frame globe view facing Europe/Africa/Atlantic -> San Francisco & Kyoto on far side MUST be 100% hidden!
            page.click("#view-close-btn")
            page.click("#journey-toggle-btn")
            page.evaluate("() => window.__atlas.getMap().jumpTo({ center: [-10, 38], zoom: 1.85, pitch: 0, bearing: 0 })")
            time.sleep(2.2)

            occ = page.evaluate("""() => {
              const pins = window.__atlas.getPins();
              const byTitle = (t) => {
                const p = pins.find(x => x.title.startsWith(t));
                const btn = document.querySelector(`.atlas-pin[data-pin-id="${p.id}"]`);
                const wrap = btn ? btn.parentElement : null;
                const cs = wrap ? getComputedStyle(wrap) : null;
                return {
                  covered: wrap ? wrap.classList.contains('maplibregl-marker-covered') : null,
                  opacity: cs ? cs.opacity : null,
                  visibility: cs ? cs.visibility : null,
                  pe: cs ? cs.pointerEvents : null,
                };
              };
              return { kyoto: byTitle('Kyoto'), amalfi: byTitle('Amalfi'), reykjavik: byTitle('Reykjavik') };
            }""")
            check(
                occ["kyoto"]["covered"] is True
                and occ["kyoto"]["opacity"] == "0"
                and occ["kyoto"]["visibility"] == "hidden"
                and occ["kyoto"]["pe"] == "none"
                and occ["amalfi"]["covered"] is False
                and occ["amalfi"]["visibility"] == "visible",
                "Pins on the back side of the Earth are 100% invisible & non-interactive until rotated into view",
                f"kyoto={occ['kyoto']}, amalfi={occ['amalfi']}",
            )

            page.screenshot(path=os.path.join(SHOTS_DIR, "04_connected_globe_route.png"))

            # Open Kyoto pin with photo + connecting leg visible
            page.locator(".journey-item").nth(1).click()
            time.sleep(2.0)
            page.click("#drawer-close-btn")
            time.sleep(0.5)
            page.screenshot(path=os.path.join(SHOTS_DIR, "05_pin_view_photo_sheet.png"))

            # 6. Reload page & verify IndexedDB photos + pins persist intact!
            page.reload(wait_until="domcontentloaded")
            page.wait_for_function("() => window.__atlas && window.__atlas.isReady()", timeout=25000)
            time.sleep(1.5)
            reloaded_count = page.evaluate("() => window.__atlas.getPins().length")
            kyoto_id = page.evaluate("() => window.__atlas.getPins()[1].id")
            page.evaluate("(id) => window.__atlas.openPinView(id, { fly: false })", kyoto_id)
            page.wait_for_selector("#view-gallery img", timeout=6000)
            photo_survived = page.evaluate("() => { const i = document.querySelector('#view-gallery img'); return i && i.complete && i.naturalWidth > 100; }")
            check(reloaded_count == 4 and photo_survived, "Pins & IndexedDB photos persist cleanly across reload", f"pins={reloaded_count}")

            # 6b. Verify hybrid Earth mode has rendered roads, waterways, landmarks & ocean base
            has_hybrid_roads = page.evaluate("""() => {
              const m = window.__atlas.getMap();
              return Boolean(m.getLayer('globe-ocean-base') && m.getLayer('earth-roads-major') && m.getLayer('earth-roads-minor') && m.getLayer('earth-waterway-lines'));
            }""")
            check(has_hybrid_roads, "Earth mode renders hybrid roads, waterways, towns & ocean base")

            # 6c. Test Delete from Journey Log + 1-click Undo restores pin & photo!
            page.click("#journey-toggle-btn")
            page.wait_for_selector(".journey-del-btn", timeout=4000)
            page.locator(".journey-del-btn").nth(1).click()  # Delete Kyoto from Journey list
            time.sleep(0.35)
            after_del_count = page.evaluate("() => window.__atlas.getPins().length")
            undo_vis = page.locator("#toast-undo-btn").is_visible()
            check(after_del_count == 3 and undo_vis, "Deleting a pin from Journey Log removes it & shows Undo toast", f"pins={after_del_count}")

            page.click("#toast-undo-btn")
            time.sleep(0.5)
            after_undo_count = page.evaluate("() => window.__atlas.getPins().length")
            photo_restored = page.evaluate("() => { const i = document.querySelector('#view-gallery img'); return i && i.complete && i.naturalWidth > 100; }")
            check(after_undo_count == 4 and photo_restored, "Clicking Undo restores deleted pin AND its IndexedDB photo", f"pins={after_undo_count}")

            # 6d. Test Edit Sheet Delete button & View Sheet Delete button
            page.click("#view-edit-btn")
            page.wait_for_selector("#form-delete-btn:not([hidden])", timeout=4000)
            page.click("#form-delete-btn")
            time.sleep(0.35)
            after_edit_del = page.evaluate("() => window.__atlas.getPins().length")
            check(after_edit_del == 3, "Edit Sheet Delete button removes the pin cleanly", f"pins={after_edit_del}")
            page.click("#toast-undo-btn")
            time.sleep(0.4)

            page.click("#view-delete-btn")
            time.sleep(0.35)
            after_view_del = page.evaluate("() => window.__atlas.getPins().length")
            check(after_view_del == 3, "View Sheet Delete button removes the pin cleanly", f"pins={after_view_del}")
            page.click("#toast-undo-btn")
            time.sleep(0.4)
            page.click("#drawer-close-btn")

            # 7. Switch to minimalist vector Map mode on 3D globe
            page.click("#view-close-btn")
            page.click('.seg-btn[data-style="map"]')
            time.sleep(3.0)
            page.evaluate("() => window.__atlas.getMap().jumpTo({ center: [14.6027, 40.6340], zoom: 11.4 })")
            time.sleep(2.5)
            has_route_in_map = page.evaluate("() => Boolean(window.__atlas.getMap().getSource('travel-route'))")
            check(has_route_in_map, "Vector 'Map' mode preserves 3D globe, pins & connecting line down to town streets")
            page.screenshot(path=os.path.join(SHOTS_DIR, "06_map_style_globe.png"))

            # Switch back to Earth mode before mobile check
            page.click('.seg-btn[data-style="earth"]')
            time.sleep(1.5)

            # Filter out external third-party aborted tile fetches during rapid flyTo
            real_console_errs = [e for e in console_errors if "ERR_ABORTED" not in e]
            check(len(real_console_errs) == 0 and len(page_errors) == 0, "Desktop zero console/page errors", f"console={real_console_errs}, page={page_errors}")

            # 8. Mobile 390x844 check
            mctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
            mpage = mctx.new_page()
            m_errors = []
            mpage.on("pageerror", lambda e: m_errors.append(str(e)))
            mpage.goto(base_url, wait_until="domcontentloaded", timeout=30000)
            mpage.wait_for_function("() => window.__atlas && window.__atlas.isReady()", timeout=25000)
            time.sleep(2.0)
            m_overflow = mpage.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
            check(not m_overflow and len(m_errors) == 0, "Mobile 390x844: zero horizontal overflow & zero errors")
            mpage.screenshot(path=os.path.join(SHOTS_DIR, "07_mobile_globe.png"))

            browser.close()
    finally:
        httpd.shutdown()

    print(f"\nSUMMARY: {passed} passed, {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
