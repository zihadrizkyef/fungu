' Peluncur Fungu versi npm (source, mode dev) tanpa jendela terminal.
' Dipakai shortcut Desktop "Fungu (npm).lnk".
' Log dev ada di %TEMP%\fungu-npm-dev.log kalau aplikasi gagal start.
Option Explicit

Dim sh, fso, appDir, logFile, cmd, wmi, daftar, p, jumlah, jawab

appDir = "D:\Dev\Claude\Projects\Fungu\app"
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
Set wmi = GetObject("winmgmts:\\.\root\cimv2")

If Not fso.FileExists(appDir & "\package.json") Then
  MsgBox "Folder Fungu tidak ditemukan:" & vbCrLf & appDir, 16, "Fungu"
  WScript.Quit 1
End If

' Fungu memakai satu kunci instance per folder data (%APPDATA%\fungu). Kalau versi
' terpasang masih hidup, aplikasi dev akan langsung keluar tanpa jendela. Prosesnya
' kadang tertinggal tanpa jendela sama sekali, jadi tawarkan menutupnya.
jumlah = 0
For Each p In wmi.ExecQuery("SELECT ProcessId FROM Win32_Process WHERE Name='Fungu.exe'")
  jumlah = jumlah + 1
Next

If jumlah > 0 Then
  jawab = MsgBox("Fungu versi terpasang masih hidup (" & jumlah & " proses, bisa tanpa jendela)." & _
    vbCrLf & vbCrLf & "Tutup dulu, lalu buka versi npm?", vbYesNo + vbQuestion, "Fungu")
  If jawab <> vbYes Then WScript.Quit 0

  For Each p In wmi.ExecQuery("SELECT ProcessId FROM Win32_Process WHERE Name='Fungu.exe'")
    p.Terminate
  Next
  ' Beri waktu kunci instance dan berkas database dilepas.
  WScript.Sleep 2000
End If

logFile = sh.ExpandEnvironmentStrings("%TEMP%") & "\fungu-npm-dev.log"

' Jendela konsol disembunyikan (0) dan wscript langsung keluar (False).
cmd = "cmd /c cd /d """ & appDir & """ && npm run dev >> """ & logFile & """ 2>&1"
sh.Run cmd, 0, False
