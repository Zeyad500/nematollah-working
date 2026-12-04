import json
import time
import urllib.request
import websocket

TARGET = "http://127.0.0.1:3000/dashboard?previewStart=1"

def send(ws, method, params=None, ident=[0]):
    ident[0] += 1
    ws.send(json.dumps({"id": ident[0], "method": method, "params": params or {}}))
    while True:
        result = json.loads(ws.recv())
        if result.get("id") == ident[0]:
            return result

ws = None
try:
    urllib.request.urlopen("http://127.0.0.1:9222/json/new?" + urllib.parse.quote(TARGET), timeout=5)
except Exception:
    pass

for _ in range(30):
    try:
        pages = json.load(urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=2))
        page = next(item for item in pages if item.get("type") == "page")
        ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=5)
        break
    except Exception:
        time.sleep(0.2)

if ws is None:
    raise RuntimeError("No Chromium CDP page available")

send(ws, "Page.enable")
send(ws, "Runtime.enable")
time.sleep(1.5)

expression = """
(async () => {
  window.scrollTo(0, document.body.scrollHeight);
  const before = window.scrollY;
  const target = [...document.querySelectorAll('nav button')].find(button => button.textContent.includes('Inventory Management'));
  if (!target) return {before, found:false, path:location.pathname, after:window.scrollY};
  target.click();
  await new Promise(resolve => setTimeout(resolve, 700));
  return {before, found:true, path:location.pathname, after:window.scrollY, heading:document.querySelector('h1')?.textContent || ''};
})()
"""
result = send(ws, "Runtime.evaluate", {"expression": expression, "awaitPromise": True, "returnByValue": True})
print(json.dumps(result.get("result", {}).get("result", {}).get("value", {})))
ws.close()
