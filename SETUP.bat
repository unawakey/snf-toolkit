@echo off
title SNF Autofill - First Time Setup
echo.
echo  ===================================
echo   SNF Autofill - First Time Setup
echo  ===================================
echo.
echo  Installing dependencies...
echo  (This only runs once, may take a minute)
echo.

cd /d "%~dp0"
call npm install
echo.
echo  Installing Playwright browser...
call npx playwright install chromium
echo.
echo  ===================================
echo   Setup complete!
echo   You can now use START.bat to run.
echo  ===================================
echo.
pause
