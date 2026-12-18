"""Check startup when the primary MapLibre download or both downloads fail."""
import shutil
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--enable-unsafe-swiftshader'])
    for fail_both in (False, True):
        page = browser.new_page()
        attempts = []

        def intercept(route):
            attempts.append(route.request.url)
            if fail_both or len(attempts) == 1:
                route.abort()
            else:
                route.continue_()

        page.route('**/dist/maplibre-gl.js', intercept)
        page.goto(sys.argv[1], wait_until='domcontentloaded', timeout=60000)
        if fail_both:
            page.wait_for_selector('#buildBtn:disabled')
            assert 'Reload' in page.inner_text('#buildBtn')
        else:
            page.wait_for_selector('.maplibregl-canvas')
        assert len(attempts) == 2 and attempts[0] != attempts[1], attempts
        page.close()
    print('Map download recovery and error prompt passed')
