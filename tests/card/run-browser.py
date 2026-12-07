"""Run the standalone Chromium suites with an in-memory synthetic fixture transport."""
import base64
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]


def main():
    bundle = (ROOT / "dist/bom-alerts-card.js").read_text()
    fixtures = {
        p.name: [base64.b64encode(p.read_bytes()).decode(), mime]
        for directory, pattern, mime in (
            ("tests/fixtures", "*.json", "application/json"),
            ("dev/warning-harness/media/bom_alerts_dev", "*.png", "image/png"),
        )
        for p in (ROOT / directory).glob(pattern)
    }
    transport = """
      const files = %s;
      window.fetch = async (url, options) => {
        if (options?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        const f = files[String(url).split('/').at(-1)];
        return f ? new Response(Uint8Array.from(atob(f[0]), c => c.charCodeAt(0)),
          {headers: {'Content-Type': f[1]}}) : new Response('Not found', {status: 404});
      };
      const bundleUrl = URL.createObjectURL(new Blob([%s], {type: 'text/javascript'}));
    """ % (json.dumps(fixtures), json.dumps(bundle))
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        try:
            for suite in ("browser-smoke", "graphics-smoke"):
                page = browser.new_page(viewport={"width": 800, "height": 900})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.route("**/*", lambda route: route.abort())
                html = (ROOT / f"tests/card/{suite}.html").read_text()
                head, script = html.split('<script type="module">', 1)
                script = script.split("</script>", 1)[0].replace(
                    'import { BomAlertsCard } from "../../dist/bom-alerts-card.js";',
                    "const { BomAlertsCard } = await import(bundleUrl);",
                )
                page.set_content(head + "</body></html>")
                page.add_script_tag(content=transport)
                page.add_script_tag(content="(async () => {" + script + "})()")
                page.wait_for_function("document.querySelector('#result')?.dataset.status", timeout=60000)
                result = page.locator("#result")
                print(f"{suite}: {result.inner_text()}", flush=True)
                if result.get_attribute("data-status") != "passed" or errors:
                    raise RuntimeError(f"{suite} failed: {errors}")
                page.close()
        finally:
            browser.close()


if __name__ == "__main__":
    main()
