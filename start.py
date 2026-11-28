"""
Khoi dong "app" trong 1 buoc: tu chay Cau noi He thong (bridge) trong nen va
tu mo giao dien web. Chay duoc ca khi la script (.py) lan khi da dong goi
thanh file thuc thi (.exe/.app/binary) qua PyInstaller.

Cach dung tu nguon:  python start.py
Cach dung ban dong goi: bam dup file thuc thi tai trang GitHub Releases.
"""
import sys
import threading
import time
import webbrowser
from pathlib import Path


def resource_path(rel: str) -> Path:
    """Tra ve duong dan dung ca khi chay tu nguon lan khi da dong goi (PyInstaller)."""
    base = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
    return base / rel


def ensure_deps():
    for pkg, mod in [("websockets", "websockets"), ("pyautogui", "pyautogui"), ("pillow", "PIL")]:
        try:
            __import__(mod)
        except ImportError:
            import subprocess
            print(f"[start] Dang cai dat {pkg} ...")
            subprocess.check_call([sys.executable, "-m", "pip", "install", "--quiet", pkg])


def run_bridge_in_thread():
    import asyncio
    sys.path.insert(0, str(resource_path("bridge")))
    import bridge  # bridge/bridge.py

    def worker():
        asyncio.run(bridge.main())

    t = threading.Thread(target=worker, daemon=True)
    t.start()


def main():
    print("=== AI Wrapper — dang khoi dong ===")
    if not getattr(sys, "frozen", False):
        ensure_deps()  # chi tu cai khi chay tu ma nguon; ban dong goi da co san moi thu

    print("[start] Dang khoi chay Cau noi He thong ...")
    run_bridge_in_thread()
    time.sleep(1.2)

    index_path = resource_path("src/index.html").resolve()
    print(f"[start] Dang mo giao dien: {index_path}")
    webbrowser.open(index_path.as_uri())

    print("\n=== AI Wrapper dang chay. Dong cua so nay (Ctrl+C) de dung. ===")
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
