# build-app.spec — dong goi start.py (+ bridge/ + src/) thanh 1 file thuc thi.
# Chay: pyinstaller build-app.spec
# Day la cau hinh cong khai, ban doc duoc toan bo, khong co buoc lam roi ma nao.

block_cipher = None

a = Analysis(
    ['start.py'],
    pathex=[],
    binaries=[],
    datas=[
        ('src', 'src'),
        ('bridge', 'bridge'),
    ],
    hiddenimports=['websockets', 'pyautogui', 'PIL'],
    hookspath=[],
    runtime_hooks=[],
    excludes=[],
    cipher=block_cipher,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name='AI-Wrapper',
    console=True,
    onefile=True,
)
