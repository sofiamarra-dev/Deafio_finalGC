@echo off
rem Clique duplo para preparar (na primeira vez) e ligar o PythonQuest.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows.ps1" %*
echo.
pause
