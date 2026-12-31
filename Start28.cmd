@echo off
cd /d "%~dp0"
python -X utf8 Start28.py %*
if errorlevel 1 pause
