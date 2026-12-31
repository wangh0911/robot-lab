@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
if exist "..\..\.toolchain\host\Scripts\python.exe" (
  "..\..\.toolchain\host\Scripts\python.exe" -X utf8 flash.py
) else (
  python -X utf8 flash.py
)
pause
