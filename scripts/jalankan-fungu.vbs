' Peluncur Fungu versi npm (source, mode dev) tanpa jendela terminal.
' Dipakai shortcut Desktop "Fungu (npm).lnk".
' Log dev ada di %TEMP%\fungu-npm-dev.log kalau aplikasi gagal start.
Option Explicit

Dim sh, fso, appDir, logFile, cmd, cek, keluaran

appDir = "D:\Dev\Claude\Projects\Fungu\app"
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

If Not fso.FileExists(appDir & "\package.json") Then
  MsgBox "Folder Fungu tidak ditemukan:" & vbCrLf & appDir, 16, "Fungu"
  WScript.Quit 1
End If

' Fungu memakai satu kunci instance per folder data (%APPDATA%\fungu). Kalau versi
' terpasang sedang jalan, aplikasi dev akan langsung keluar tanpa jendela, jadi
' lebih baik berhenti di sini dengan pesan.
Set cek = sh.Exec("cmd /c tasklist /FI ""IMAGENAME eq Fungu.exe"" /NH")
keluaran = cek.StdOut.ReadAll()
If InStr(1, keluaran, "Fungu.exe", vbTextCompare) > 0 Then
  MsgBox "Fungu versi terpasang sedang jalan." & vbCrLf & vbCrLf & _
    "Tutup dulu jendelanya (termasuk ikon di tray), lalu buka lagi versi npm ini.", _
    48, "Fungu"
  WScript.Quit 0
End If

logFile = sh.ExpandEnvironmentStrings("%TEMP%") & "\fungu-npm-dev.log"

' Jendela konsol disembunyikan (0) dan wscript langsung keluar (False).
cmd = "cmd /c cd /d """ & appDir & """ && npm run dev >> """ & logFile & """ 2>&1"
sh.Run cmd, 0, False
