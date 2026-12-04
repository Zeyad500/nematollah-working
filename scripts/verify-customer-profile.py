import json
import time
import urllib.parse
import urllib.request
import websocket

TARGET = "http://127.0.0.1:3000/customers?previewStart=1"

def send(ws, method, params=None, counter=[0]):
    counter[0] += 1
    ws.send(json.dumps({"id": counter[0], "method": method, "params": params or {}}))
    while True:
        result = json.loads(ws.recv())
        if result.get("id") == counter[0]:
            return result

try:
    urllib.request.urlopen("http://127.0.0.1:9229/json/new?" + urllib.parse.quote(TARGET), timeout=5)
except Exception:
    pass

page = None
for _ in range(30):
    try:
        pages = json.load(urllib.request.urlopen("http://127.0.0.1:9229/json", timeout=2))
        page = next(item for item in pages if item.get("type") == "page")
        break
    except Exception:
        time.sleep(0.2)
if page is None:
    raise RuntimeError("No Chromium CDP page available")

ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=5)
send(ws, "Page.enable")
send(ws, "Runtime.enable")
time.sleep(1.5)
expression = """
(async () => {
  const button = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'View profile');
  if (!button) return {found:false, path:location.pathname, heading:document.querySelector('h1')?.textContent || ''};
  button.click();
  await new Promise(resolve => setTimeout(resolve, 700));
  return {found:true, path:location.pathname, heading:document.querySelector('h1')?.textContent || '', profileVisible:document.body.textContent.includes('Complete purchase history')};
})()
"""
result = send(ws, "Runtime.evaluate", {"expression": expression, "awaitPromise": True, "returnByValue": True})
value = result.get("result", {}).get("result", {}).get("value", {})
print(json.dumps(value))
if not value.get("found") or not value.get("path", "").startswith("/customers/") or not value.get("profileVisible"):
    raise SystemExit(1)
ws.close()
