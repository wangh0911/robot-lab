@echo off
cd /d "%~dp0"
python -X utf8 Start36.py %*
if errorlevel 1 pause
