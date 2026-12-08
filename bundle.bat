@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0bundle.ps1"
if /i not "%TERM_PROGRAM%"=="vscode" pause