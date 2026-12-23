@echo off
title Rig Builder
cd /d "%~dp0"

if not exist "package.json" (
  echo.
  echo  The folder is still zipped up.
  echo  Close this window, right-click the ZIP file, pick Extract All,
  echo  then open the new folder and double-click this file again.
  echo.
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  You need a free program called Node first.
  echo  I'm opening its download page now. Install it,
  echo  then double-click this file again.
  echo.
  start "" "https://nodejs.org/en/download"
  pause
  exit /b 1
)

node "scripts\start.mjs"
if errorlevel 1 pause
