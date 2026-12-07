@echo off
setlocal
cd /d "%~dp0"
py -3 -c "from urllib.request import urlopen; import json; assert json.load(urlopen('http://127.0.0.1:8174/api/health',timeout=1))['app']=='sebet15'" >nul 2>nul
if errorlevel 1 start "Sebet 15" py -3 "%~dp0code\server.py"
for /L %%i in (1,1,10) do (
    py -3 -c "from urllib.request import urlopen; import json; assert json.load(urlopen('http://127.0.0.1:8174/api/health',timeout=1))['app']=='sebet15'" >nul 2>nul
    if not errorlevel 1 (
        start "" "http://127.0.0.1:8174/"
        exit /b 0
    )
)
echo Sebet 15 failed to start. Check the Python console.
pause
