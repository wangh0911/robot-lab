@echo off
cd /d "%~dp0"
python -X utf8 Start34.py --cpu %*
if errorlevel 1 pause
