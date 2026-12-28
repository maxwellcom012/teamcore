@echo off
rem Reads this computer's real hardware and writes a report next to this file.
rem Nothing is installed, changed or sent anywhere.
setlocal
set "HERE=%~dp0"
set "OUT=%HERE%TeamCore-Hardware-Report.json"
echo Checking this computer (up to one minute)...
"%HERE%TeamCore-Hardware-Check.exe" "%LOCALAPPDATA%\pro.techstation.teamcore.studio" "%HERE%ffmpeg.exe" > "%OUT%"
if errorlevel 1 (
  echo The check could not finish. Please send a photo of this window.
  pause
  exit /b 1
)
echo Report saved: %OUT%
start "" notepad "%OUT%"
pause
