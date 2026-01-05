@echo off
cd /d "%~dp0"
echo Starting Backup...
call pnpm backup
echo Backup Complete!
timeout /t 5
