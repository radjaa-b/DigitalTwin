@echo off
setlocal

set "WORK_DIR=%~dp0"
for %%I in ("%WORK_DIR%..") do set "PROJECT_DIR=%%~fI"
set "NODE_EXE=node"

where node >nul 2>nul
if errorlevel 1 (
  if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
)

cd /d "%PROJECT_DIR%" || exit /b 1
"%NODE_EXE%" "%WORK_DIR%launch-vite-dev.cjs" > "%WORK_DIR%launcher.log" 2>&1
