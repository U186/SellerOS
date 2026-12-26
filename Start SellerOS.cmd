@echo off
setlocal
cd /d "%~dp0"
set "PY=python"
if exist "%USERPROFILE%\anaconda3\python.exe" set "PY=%USERPROFILE%\anaconda3\python.exe"
if exist ".venv\Scripts\python.exe" set "PY=.venv\Scripts\python.exe"
"%PY%" -c "import flask, PIL, openpyxl, cryptography, requests" >nul 2>&1
if errorlevel 1 (
 echo Please follow the Python setup in README.md first.
 pause
 exit /b 1
)
echo Keep this window open while using SellerOS. Close it to stop.
"%PY%" -B server.py
if errorlevel 1 pause
