@echo off
cd /d "%~dp0"
python -X utf8 StartDesk.py --cpu %*
if errorlevel 1 pause
