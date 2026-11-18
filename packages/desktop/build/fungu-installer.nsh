# Fungu (K-89) — NSIS hooks for the installer.
#
# The legacy Fungu app (built from `app/`) is still installed in
# %LOCALAPPDATA%\Programs\fungu and the user keeps it to look at the old UI.
# Windows paths are case-insensitive, so an install of "Fungu" would default to
# that exact folder and mix both apps. Only the untouched default of a fresh
# install is redirected: an explicit /D switch or a previous install location
# recorded by this installer (its own app id) still wins.

!macro customInit
  ${If} $INSTDIR == "$LOCALAPPDATA\Programs\${APP_FILENAME}"
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Fungu Desktop"
  ${EndIf}
!macroend
