@echo off
setlocal
cd /d "%~dp0"
echo ============================================
echo      Yandex Music Enhancer - Uninstaller
echo ============================================
echo.
echo Closing running instances of Yandex Music...
taskkill /F /IM "YandexMusic.exe" /IM "yandex-music.exe" >nul 2>nul
ping 127.0.0.1 -n 2 >nul

set "NODE_BIN="
where node >nul 2>nul
if %errorlevel% equ 0 set "NODE_BIN=node"
if not defined NODE_BIN if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_BIN=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_BIN if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_BIN=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE_BIN if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_BIN=%LOCALAPPDATA%\Programs\nodejs\node.exe"

if not defined NODE_BIN goto :no_node

"%NODE_BIN%" "scripts\patcher.js" restore %*
if %errorlevel% neq 0 goto :fail

echo.
echo [SUCCESS] Restored original unpatched Yandex Music successfully!
echo.
pause
exit /b 0

:no_node
echo [ERROR] Node.js is not installed or not in PATH!
echo Please install Node.js (LTS) from https://nodejs.org and try again.
echo.
pause
exit /b 1

:fail
echo.
echo [ERROR] Restore failed! Check the output above.
echo.
pause
exit /b 1
