@echo off
chcp 65001 >nul
title MyTrade - Allenamento
cd /d "%~dp0.."
node allenamento\allena.js %*
echo.
pause
