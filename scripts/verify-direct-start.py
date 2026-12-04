import json
import time
import urllib.parse
import urllib.request
import websocket

PORT = 9233
TARGET = "http://127.0.0.1:3000/"

def send(ws, method, params=None, counter=[0]):
    counter[0] += 1
    ws.send(json.dumps({"id": counter[0], "method": method, "params": params or {}}))
    while True:
        result = json.loads(ws.recv())
        if result.get("id") == counter[0]:
            return result

page = None
for _ in range(30):
    try:
        pages = json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json", timeout=2))
        page = next(item for item in pages if item.get("type") == "page")
        break
    except Exception:
        time.sleep(0.2)
if page is None:
    raise RuntimeError("No Chromium CDP page available")

ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=5)
send(ws, "Page.enable")
send(ws, "Runtime.enable")
send(ws, "Page.navigate", {"url": TARGET})
time.sleep(1.8)
expression = """
(async () => {
  const start = [...document.querySelectorAll('button')].find(b => b.textContent.trim().startsWith('Start'));
  const before = location.pathname;
  if (!start) return {found:false, before, after:location.pathname, heading:document.querySelector('h1')?.textContent || '', login:false};
  start.click();
  await new Promise(resolve => setTimeout(resolve, 900));
  const body = document.body.textContent || '';
  return {found:true, before, after:location.pathname, heading:document.querySelector('h1')?.textContent || '', login:body.includes('Sign in') || body.includes('Log in')};
})()
"""
result = send(ws, "Runtime.evaluate", {"expression": expression, "awaitPromise": True, "returnByValue": True})
value = result.get("result", {}).get("result", {}).get("value", {})
print(json.dumps(value))
if not value.get("found") or value.get("after") != "/dashboard" or value.get("login"):
    raise SystemExit(1)
ws.close()
