@echo off
rem Fungu: klik 2x untuk build + publish rilis Fungu ke GitHub Releases.
rem Lihat docs/fungu/pembaruan-otomatis.md (Rilis sekali klik).
title Rilis Fungu
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\fungu-rilis-sekali-klik.ps1"
echo.
pause
