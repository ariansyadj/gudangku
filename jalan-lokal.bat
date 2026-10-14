@echo off
cd /d "%~dp0"
echo Folder: %CD%
echo.
where python >nul 2>nul
if errorlevel 1 (
  echo [GAGAL] perintah 'python' tidak dikenal di sini.
  echo Coba install dari https://www.python.org/downloads/ ^(centang Add to PATH^)
  echo atau jalankan: py -3 -m http.server 8080
  pause
  exit /b 1
)
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4"') do echo HP satu WiFi: http://%%a:8081
echo.
echo Buka di browser: http://localhost:8081
echo Kalau browser bilang 'tidak dapat menjangkau', foto window hitam ini dan kirim.
echo Tutup window ini untuk berhenti.
echo.
python -m http.server 8081
echo.
echo [BERHENTI] server mati. Pesan error di atas kalau ada.
pause
