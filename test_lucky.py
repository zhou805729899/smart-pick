#!/usr/bin/env python3
"""智能选号 App 截图测试"""
import subprocess, time, json, base64, urllib.request, os, sys
from websocket import create_connection

CHROME = "/opt/pw-browsers/chromium-1140/chrome-linux/chrome"
OUT = "/tmp/luckyshots"
os.makedirs(OUT, exist_ok=True)

proc = subprocess.Popen(
    [CHROME, "--headless=new", "--no-sandbox", "--disable-gpu",
     "--use-gl=swiftshader", "--disable-dev-shm-usage",
     "--remote-debugging-port=9444", "--remote-allow-origins=*",
     "--window-size=390,844", "about:blank"],
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(3)

data = json.load(urllib.request.urlopen("http://127.0.0.1:9444/json"))
ws = create_connection(data[0]["webSocketDebuggerUrl"], timeout=15, origin="http://127.0.0.1:9444")
_i = [0]

def send(m, p=None):
    _i[0] += 1
    i = _i[0]
    ws.send(json.dumps({"id": i, "method": m, "params": p or {}}))
    while True:
        msg = json.loads(ws.recv())
        if msg.get("id") == i:
            return msg

def shot(name):
    r = send("Page.captureScreenshot", {"format": "png"})
    open(os.path.join(OUT, name), "wb").write(base64.b64decode(r["result"]["data"]))
    print("shot", name)

def ev(e):
    r = send("Runtime.evaluate", {"expression": e, "returnByValue": True})
    return r.get("result", {}).get("result", {}).get("value")

send("Runtime.enable")
send("Page.enable")
send("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 844, "deviceScaleFactor": 2, "mobile": True})
send("Page.navigate", {"url": "http://127.0.0.1:8769/index.html"})
time.sleep(2)
ev("window.__errs=[];window.addEventListener('error',e=>window.__errs.push(e.message+':'+e.lineno))")
shot("01_pick.png")
print("year", ev("YEAR"), "z", ev("yearZodiac(2026)"))
print("errs", ev("window.__errs"))

# 智能 5 注
ev("document.getElementById('btnPick').click()")
time.sleep(0.8)
shot("02_result.png")
print("picks", ev("JSON.stringify((LAST||[]).map(r=>({n:r.nums,t:r.te})))"))

# 换模式
for m, fn in [('hot','追热'), ('cold','搏冷'), ('zodiac','生肖'), ('te','特码'), ('custom','自定义')]:
    ev(f"MODE='{m}'; renderPick();")
    time.sleep(0.2)
    ev("document.getElementById('btnPick').click()")
    time.sleep(0.5)
    print(m, ev(f"JSON.stringify((LAST||[]).slice(0,2).map(r=>({{n:r.nums,t:r.te}})))"))

shot("03_custom.png")

# 分析页
ev("tab('ana')")
time.sleep(0.6)
shot("04_ana.png")
print("teRank1", ev("JSON.stringify(teRank(analyze(D.history,YEAR),5))"))

# 历史
ev("tab('hist')")
time.sleep(0.4)
shot("05_hist.png")

# 属相
ev("tab('map')")
time.sleep(0.4)
shot("06_map.png")
print("2026马", ev("JSON.stringify(buildMap(2026).byZ['马'])"))
print("2027羊", ev("JSON.stringify(buildMap(2027).byZ['羊'])"))

# 换年份
ev("tab('pick'); YEAR=2027; renderPick(); document.getElementById('btnPick').click()")
time.sleep(0.5)
shot("07_2027.png")
print("2027 ben", ev("yearZodiac(2027)"), "picks", ev("JSON.stringify((LAST||[]).slice(0,1))"))

print("errs", ev("JSON.stringify(window.__errs||[])"))
ws.close()
proc.terminate()
print("LUCKY_TEST_DONE")
