; The portable CV Builder (ADR 0037): one .exe that unpacks the app to a temporary folder, runs it and cleans up.
; electron-builder's own portable does this without showing anything (its splash picture sits behind every other
; window), so this script replaces it: a small window with a moving bar, in the language of Windows — Spanish,
; Portuguese, English otherwise — that stays until the app has a window of its own.
; Built by `npm run dist:win` through electron-builder.portable.yml, from the app already unpacked in release/.

!include "common.nsh"
!include "LogicLib.nsh"
!include "WinMessages.nsh"

RequestExecutionLevel user
CRCCheck off
XPStyle on
Icon "${MUI_ICON}"
SetFont "Segoe UI" 9
ManifestDPIAware true
AutoCloseWindow true
ShowInstDetails nevershow
Caption "${PRODUCT_NAME}"
SubCaption 3 " "
SubCaption 4 " "
; zlib opens in half the time of the default lzma, at every start, for about 50 MB more.
SetCompressor zlib
SetCompress auto

; English first: Windows in any other language gets it.
LoadLanguageFile "${NSISDIR}\Contrib\Language files\English.nlf"
LoadLanguageFile "${NSISDIR}\Contrib\Language files\SpanishInternational.nlf"
LoadLanguageFile "${NSISDIR}\Contrib\Language files\PortugueseBR.nlf"
LangString opening 1033 "Opening CV Builder. This takes a few seconds…"
LangString opening 3082 "Abriendo CV Builder. Tarda unos segundos…"
LangString opening 1046 "Abrindo o CV Builder. Leva alguns segundos…"
LangString failed 1033 "CV Builder could not be unpacked. It needs about 500 MB free on the disk of the temporary folder:$\r$\n$TEMP"
LangString failed 3082 "No se pudo descomprimir CV Builder. Necesita unos 500 MB libres en el disco de la carpeta temporal:$\r$\n$TEMP"
LangString failed 1046 "Não foi possível descompactar o CV Builder. Ele precisa de cerca de 500 MB livres no disco da pasta temporária:$\r$\n$TEMP"
LangString blocked 1033 "CV Builder could not be opened. An antivirus may have blocked it: allow it there, or use the installer instead."
LangString blocked 3082 "No se pudo abrir CV Builder. Quizá lo bloqueó un antivirus: permítelo ahí o usa el instalador."
LangString blocked 1046 "Não foi possível abrir o CV Builder. Talvez um antivírus o tenha bloqueado: permita-o ali ou use o instalador."

; Bytes the unpacked app needs, with room to spare (the app checks the space for its own data).
!define NEEDED_BYTES 500000000

!define PBS_MARQUEE 0x08

Page instfiles "" showOpening

Function .onInit
  !insertmacro check64BitAndSetRegView
  InitPluginsDir
FunctionEnd

; The standard progress page reduced to a sentence and a bar.
Function showOpening
  FindWindow $0 "#32770" "" $HWNDPARENT
  GetDlgItem $1 $0 1006
  SendMessage $1 ${WM_SETTEXT} 0 "STR:$(opening)"
  GetDlgItem $1 $0 1027
  ShowWindow $1 ${SW_HIDE}
  GetDlgItem $1 $0 1016
  ShowWindow $1 ${SW_HIDE}
  ${For} $2 1 3
    GetDlgItem $1 $HWNDPARENT $2
    ShowWindow $1 ${SW_HIDE}
  ${Next}
  GetDlgItem $1 $HWNDPARENT 1028
  ShowWindow $1 ${SW_HIDE}
  GetDlgItem $1 $HWNDPARENT 1256
  ShowWindow $1 ${SW_HIDE}
  GetDlgItem $1 $HWNDPARENT 1035
  ShowWindow $1 ${SW_HIDE}

  ; Unpacking is mostly one big file: a bar that measures it would stand still, so this one just moves.
  GetDlgItem $1 $0 1004
  System::Call 'user32::GetWindowLong(p r1, i -16) i .r2'
  IntOp $2 $2 | ${PBS_MARQUEE}
  System::Call 'user32::SetWindowLong(p r1, i -16, i r2)'
  SendMessage $1 ${PBM_SETMARQUEE} 1 30

  ; Cut the window just below the bar, and centre it.
  System::Call '*(i, i, i, i) p .r9'
  System::Call 'user32::GetWindowRect(p r1, p r9)'
  System::Call '*$9(i, i .r3, i, i .r4)'
  System::Call 'user32::GetWindowRect(p $HWNDPARENT, p r9)'
  System::Call '*$9(i .r5, i .r6, i .r7, i)'
  System::Free $9
  IntOp $3 $4 - $3 ; height of the bar
  IntOp $4 $4 - $6 ; from the top of the window to the end of the bar
  IntOp $4 $4 + $3
  IntOp $4 $4 + $3
  IntOp $7 $7 - $5
  System::Call 'user32::GetSystemMetrics(i 1) i .r8'
  IntOp $6 $8 - $4
  IntOp $6 $6 / 2
  System::Call 'user32::MoveWindow(p $HWNDPARENT, i r5, i r6, i r7, i r4, i 1)'
FunctionEnd

; $R4: a window the app shows (its loading screen, the main one, or the message of a startup problem), or 0.
!macro findAppWindow CLASS
  ${If} $R4 = 0
    ${Do}
      FindWindow $R4 "${CLASS}" "${PRODUCT_NAME}" 0 $R4
      ${If} $R4 = 0
        ${ExitDo}
      ${EndIf}
      StrCpy $R5 0
      ${If} $R4 <> $HWNDPARENT
        System::Call 'user32::IsWindowVisible(p R4) i .R5'
      ${EndIf}
    ${LoopUntil} $R5 <> 0
  ${EndIf}
!macroend

; Windows holds the app's files for a moment after it ends: try again until they are gone (10 seconds at most), or
; every start would leave hundreds of MB behind.
Function removeApp
  SetOutPath $EXEDIR
  ${For} $R3 1 40
    RMDir /r $INSTDIR
    ${IfNot} ${FileExists} "$INSTDIR\*.*"
      ${ExitFor}
    ${EndIf}
    Sleep 250
  ${Next}
FunctionEnd

!macro stopWith MESSAGE CODE
  HideWindow
  MessageBox MB_OK|MB_ICONSTOP "$(${MESSAGE})" /SD IDOK
  Call removeApp
  SetErrorLevel ${CODE}
  Quit
!macroend

; NSIS itself asks to retry when a write fails halfway; giving up there ends here.
Function .onInstFailed
  !insertmacro stopWith failed 112
FunctionEnd

Section
  SetDetailsPrint none
  ; A folder of this run alone: opening the portable twice never touches the files of the one already open.
  StrCpy $INSTDIR "$PLUGINSDIR\app"
  System::Call 'kernel32::GetDiskFreeSpaceEx(t "$PLUGINSDIR", *l .r0, *l, *l) i .r1'
  ${If} $1 <> 0
    System::Int64Op $0 < ${NEEDED_BYTES}
    Pop $2
    ${If} $2 = 1
      !insertmacro stopWith failed 112 ; ERROR_DISK_FULL
    ${EndIf}
  ${EndIf}
  SetOutPath $INSTDIR
  ClearErrors
  SetOverwrite try
  File /r "${PROJECT_DIR}\release\${VERSION}\win-unpacked\*.*"
  ${If} ${Errors}
    !insertmacro stopWith failed 112
  ${EndIf}

  System::Call 'Kernel32::SetEnvironmentVariable(t, t)i ("PORTABLE_EXECUTABLE_DIR", "$EXEDIR").r0'
  System::Call 'Kernel32::SetEnvironmentVariable(t, t)i ("PORTABLE_EXECUTABLE_FILE", "$EXEPATH").r0'
  System::Call 'Kernel32::SetEnvironmentVariable(t, t)i ("PORTABLE_EXECUTABLE_APP_FILENAME", "${APP_FILENAME}").r0'
  ${StdUtils.GetAllParameters} $R0 0
  ${StdUtils.ExecShellWaitEx} $R1 $R2 "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "open" "$R0"

  ${If} $R1 != "ok"
    !insertmacro stopWith blocked 5 ; ERROR_ACCESS_DENIED
  ${EndIf}

  ; The process as a number for Windows: StdUtils gives it as "hProc:000005A4".
  StrCpy $R8 $R2 "" 6
  IntOp $R8 "0x$R8" + 0

  ; Stay until the app shows a window or ends, at most 15 seconds.
  ${For} $R3 1 150
    StrCpy $R4 0
    !insertmacro findAppWindow "Chrome_WidgetWin_1"
    !insertmacro findAppWindow "#32770"
    System::Call 'kernel32::WaitForSingleObject(p R8, i 0) i .R6'
    ${If} $R4 <> 0
    ${OrIf} $R6 = 0
      ${ExitFor}
    ${EndIf}
    Sleep 100
  ${Next}
  HideWindow

  ${StdUtils.WaitForProcEx} $R7 $R2
  Call removeApp
  SetErrorLevel $R7
SectionEnd
