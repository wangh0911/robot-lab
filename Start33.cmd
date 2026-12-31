@echo off
cd /d "%~dp0"
python -X utf8 Start33.py %*
if errorlevel 1 pause
