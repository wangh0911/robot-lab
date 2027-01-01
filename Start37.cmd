@echo off
cd /d "%~dp0"
python -X utf8 Start37.py
if errorlevel 1 pause
