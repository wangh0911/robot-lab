@echo off
cd /d "%~dp0"
python -X utf8 Start27.py %*
if errorlevel 1 pause
