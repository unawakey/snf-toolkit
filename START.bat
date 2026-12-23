@echo off
title SNF Autofill
echo.
echo  Starting SNF Autofill...
echo  This window must stay open while you use the app.
echo.

cd /d "%~dp0"
node server.js

pause
