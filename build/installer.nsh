; Windows installer additions (ADR 0028). CV Builder (Electron 45) runs on Windows 10 and later, 64-bit:
; on an older Windows the installer stops here with a message in the system's language — Spanish or
; Portuguese when it is one of those, English otherwise — instead of installing an app that cannot start.

!include "WinVer.nsh"

!macro customInit
  ${IfNot} ${AtLeastWin10}
    System::Call 'kernel32::GetUserDefaultUILanguage() i .r0'
    IntOp $1 $0 & 0x3FF ; primary language: 0x0A Spanish, 0x16 Portuguese
    ${If} $1 = 0x0A
      MessageBox MB_OK|MB_ICONSTOP "CV Builder necesita Windows 10 o posterior (64 bits). Este equipo tiene una versión anterior de Windows, en la que la app no puede funcionar.$\r$\n$\r$\nPara actualizar Windows: https://www.microsoft.com/software-download/windows11" /SD IDOK
    ${ElseIf} $1 = 0x16
      MessageBox MB_OK|MB_ICONSTOP "O CV Builder precisa do Windows 10 ou posterior (64 bits). Este computador tem uma versão anterior do Windows, na qual o aplicativo não funciona.$\r$\n$\r$\nPara atualizar o Windows: https://www.microsoft.com/software-download/windows11" /SD IDOK
    ${Else}
      MessageBox MB_OK|MB_ICONSTOP "CV Builder needs Windows 10 or later (64-bit). This computer has an older version of Windows, on which the app cannot run.$\r$\n$\r$\nTo update Windows: https://www.microsoft.com/software-download/windows11" /SD IDOK
    ${EndIf}
    ; A silent install (/S) does not wait for a click, and a deployment script sees the refusal:
    ; 1150 = ERROR_OLD_WIN_VERSION.
    SetErrorLevel 1150
    Quit
  ${EndIf}
!macroend
