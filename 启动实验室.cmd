@echo off
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" server.py --port 0 --open
) else (
  python server.py --port 0 --open
)
if errorlevel 1 pause

