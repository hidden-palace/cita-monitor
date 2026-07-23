@echo off
cd /d "%~dp0"
title Cita Monitor One-Time Test

if not exist "config\applicants.json" (
  echo The applicant configuration is missing.
  echo Ask the repository owner for the configured file.
  echo.
  pause
  exit /b 1
)

npm.cmd run check:once
echo.
pause
