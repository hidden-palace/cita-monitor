@echo off
cd /d "%~dp0"
title Cita Monitor

if not exist "config\applicants.json" (
  echo The applicant configuration is missing.
  echo Ask the repository owner for the configured file.
  echo.
  pause
  exit /b 1
)

start "" powershell.exe -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process 'http://127.0.0.1:3327'"
npm.cmd start

echo.
echo The monitor has stopped.
pause
