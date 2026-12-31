@echo off
cd /d "%~dp0"
python -X utf8 Start30.py --cpu %*
if errorlevel 1 pause
