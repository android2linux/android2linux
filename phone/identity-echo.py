"""identity-echo.py [PORT] - what a website sees of the shell's browser, for phone/smoke.sh.

Serves one page on 127.0.0.1:PORT (default 9999) and prints, one line each: the headers of every
request (user agent, client hints, Sec-Fetch), and what the page itself reports (navigator.webdriver,
the brands, the screen and its pixel ratio, touch points). Reads nothing else."""
import http.server, json, sys, urllib.parse

PAGE = b"""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><title>identity</title>
<body style="font:20px sans-serif">identity check<script>
const d = navigator.userAgentData;
const r = {webdriver: navigator.webdriver, brands: d && d.brands.map(b => b.brand + " " + b.version), ua: navigator.userAgent,
  platform: d && d.platform, mobile: d && d.mobile, screen: screen.width + "x" + screen.height, width: innerWidth, dpr: devicePixelRatio, touch: navigator.maxTouchPoints};
fetch("/report?" + encodeURIComponent(JSON.stringify(r)));
</script>"""

class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith("/report?"):
            print("PAGE " + urllib.parse.unquote(self.path[len("/report?"):]), flush=True)
        else:
            kept = {k.lower(): v for k, v in self.headers.items() if k.lower().startswith(("user-agent", "sec-ch", "sec-fetch"))}
            print("HEADERS " + self.path + " " + json.dumps(kept), flush=True)
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        if not self.path.startswith("/report"):
            self.wfile.write(PAGE)

    def log_message(self, *args):
        pass

http.server.HTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 9999), Handler).serve_forever()
