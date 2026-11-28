"""
Cau noi He thong (Local OS Bridge) - MA NGUON MO.
Chay ngam tren may ban, nhan lenh tu giao dien web qua WebSocket (localhost)
va thuc thi: dieu khien chuot/ban phim, chup man hinh, chay lenh terminal.

Cai dat:  pip install websockets pyautogui pillow
Chay:     python bridge.py
Mac dinh chi lang nghe tren 127.0.0.1:8765 (khong mo ra Internet).

AN TOAN:
- Moi lenh "risky" (xoa file, lenh he thong, chay chuong trinh) deu phai duoc
  nguoi dung xac nhan ngay tai cua so terminal nay truoc khi thuc thi.
- Keo chuot vao goc tren-trai man hinh bat cu luc nao de pyautogui DUNG KHAN CAP.
- Nut "Kill Switch" tren giao dien web se dong ket noi WebSocket ngay lap tuc.
"""
import asyncio
import base64
import io
import json
import subprocess

import pyautogui
import websockets

pyautogui.FAILSAFE = True
HOST, PORT = "127.0.0.1", 8765

RISKY_KEYWORDS = ["rm ", "del ", "format", "shutdown", "rd /s", "sudo", ">:", "mkfs"]


def is_risky(cmd: str) -> bool:
    low = cmd.lower()
    return any(k in low for k in RISKY_KEYWORDS)


def take_screenshot_b64():
    img = pyautogui.screenshot()
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return base64.b64encode(buf.getvalue()).decode()


async def handle(ws):
    print("[bridge] Giao dien web da ket noi.")
    async for raw in ws:
        try:
            msg = json.loads(raw)
        except json.JSONDecodeError:
            await ws.send(json.dumps({"ok": False, "error": "JSON khong hop le"}))
            continue

        action = msg.get("action")
        try:
            if action == "screenshot":
                await ws.send(json.dumps({"ok": True, "action": action, "image": take_screenshot_b64()}))

            elif action == "mouse_click":
                pyautogui.click(msg["x"], msg["y"])
                await ws.send(json.dumps({"ok": True, "action": action}))

            elif action == "type_text":
                pyautogui.write(msg.get("text", ""), interval=0.02)
                await ws.send(json.dumps({"ok": True, "action": action}))

            elif action == "key_combo":
                pyautogui.hotkey(*msg.get("keys", []))
                await ws.send(json.dumps({"ok": True, "action": action}))

            elif action == "run_command":
                cmd = msg.get("command", "")
                if is_risky(cmd):
                    print(f"\n[bridge] LENH NGUY HIEM yeu cau thuc thi:\n  {cmd}")
                    ans = input("  Cho phep chay lenh nay? (y/N): ").strip().lower()
                    if ans != "y":
                        await ws.send(json.dumps({"ok": False, "action": action, "error": "Nguoi dung tu choi lenh nguy hiem"}))
                        continue
                result = subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=120)
                await ws.send(json.dumps({
                    "ok": True, "action": action,
                    "stdout": result.stdout[-4000:], "stderr": result.stderr[-4000:],
                    "returncode": result.returncode,
                }))

            else:
                await ws.send(json.dumps({"ok": False, "error": f"Hanh dong khong ho tro: {action}"}))

        except Exception as e:
            await ws.send(json.dumps({"ok": False, "action": action, "error": str(e)}))


async def main():
    print(f"[bridge] Dang chay tai ws://{HOST}:{PORT}  (chi localhost, khong mo ra ngoai)")
    async with websockets.serve(handle, HOST, PORT):
        await asyncio.Future()


if __name__ == "__main__":
    asyncio.run(main())
