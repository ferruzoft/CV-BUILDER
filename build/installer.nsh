; Windows installer additions, in the system's language: Spanish or Portuguese when it is one of those, English
; otherwise.
;  - CV Builder (Electron 45) runs on Windows 10 and later, 64-bit: on an older Windows the installer stops here
;    instead of installing an app that cannot start (ADR 0028).
;  - When CV Builder is already installed, it says which version will be replaced and that the CVs stay (ADR 0038).

!include "WinVer.nsh"
!include "WordFunc.nsh"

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

  ; Once: the elevated copy of an installation for all users has already been told. A silent install just goes on.
  ${IfNot} ${UAC_IsInnerInstance}
  ${AndIfNot} ${Silent}
    !insertmacro tellAboutInstalled
  ${EndIf}
!macroend

; VAR = the version installed for ROOT, or "" (also when its files are gone and only the registry entry is left).
!macro readInstalledVersion ROOT VAR
  StrCpy ${VAR} ""
  ReadRegStr $3 ${ROOT} "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${If} $3 != ""
  ${AndIf} ${FileExists} "$3\${APP_EXECUTABLE_FILENAME}"
    ReadRegStr ${VAR} ${ROOT} "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
  ${EndIf}
!macroend

; What stays is what the app keeps in %APPDATA%: neither installing nor uninstalling touches that folder.
!macro tellAboutInstalled
  !insertmacro readInstalledVersion HKCU $2 ; for this user
  !insertmacro readInstalledVersion HKLM $6 ; for everyone
  ${If} $6 != ""
    ; Both can be installed: the newer one is the one to talk about.
    ${VersionCompare} "$6" "$2" $4
    ${If} $2 == ""
    ${OrIf} $4 = 1
      StrCpy $2 $6
    ${EndIf}
  ${EndIf}
  ${If} $2 != ""
    System::Call 'kernel32::GetUserDefaultUILanguage() i .r0'
    IntOp $1 $0 & 0x3FF ; primary language: 0x0A Spanish, 0x16 Portuguese
    ${VersionCompare} "$2" "${VERSION}" $4 ; 0 the same, 1 the installed one is newer, 2 it is older
    ${If} $1 = 0x0A
      StrCpy $5 "Tus CV, temas, fuentes, íconos y copias de seguridad no se tocan: están en tu carpeta de usuario."
      StrCpy $7 "Está instalado para todos los usuarios: elige lo mismo en el paso siguiente para reemplazarlo."
      ${If} $4 = 0
        StrCpy $3 "CV Builder $2 ya está instalado en este equipo.$\r$\n$\r$\nSe volverá a instalar la misma versión, lo que repara sus archivos. $5"
      ${ElseIf} $4 = 1
        StrCpy $3 "Este equipo tiene una versión más nueva de CV Builder: la $2. Vas a instalar la ${VERSION}.$\r$\n$\r$\nTe recomendamos cancelar. Si continúas, la más nueva se quita. $5 Pero esta versión quizá no pueda abrir un CV guardado con la más nueva."
      ${Else}
        StrCpy $3 "CV Builder $2 ya está instalado en este equipo.$\r$\n$\r$\nSe reemplazará por la versión ${VERSION}. $5 Los encontrarás como los dejaste."
      ${EndIf}
    ${ElseIf} $1 = 0x16
      StrCpy $5 "Seus currículos, temas, fontes, ícones e cópias de segurança não são alterados: eles ficam na sua pasta de usuário."
      StrCpy $7 "Ele está instalado para todos os usuários: escolha o mesmo no próximo passo para substituí-lo."
      ${If} $4 = 0
        StrCpy $3 "O CV Builder $2 já está instalado neste computador.$\r$\n$\r$\nA mesma versão será instalada de novo, o que repara os arquivos dela. $5"
      ${ElseIf} $4 = 1
        StrCpy $3 "Este computador tem uma versão mais nova do CV Builder: a $2. Você vai instalar a ${VERSION}.$\r$\n$\r$\nRecomendamos cancelar. Se você continuar, a mais nova será removida. $5 Mas esta versão talvez não consiga abrir um currículo salvo com a mais nova."
      ${Else}
        StrCpy $3 "O CV Builder $2 já está instalado neste computador.$\r$\n$\r$\nEle será substituído pela versão ${VERSION}. $5 Você vai encontrá-los como os deixou."
      ${EndIf}
    ${Else}
      StrCpy $5 "Your CVs, themes, fonts, icons and backups are not touched: they are in your user folder."
      StrCpy $7 "It is installed for all users: choose the same in the next step to replace it."
      ${If} $4 = 0
        StrCpy $3 "CV Builder $2 is already installed on this computer.$\r$\n$\r$\nThe same version will be installed again, which repairs its files. $5"
      ${ElseIf} $4 = 1
        StrCpy $3 "This computer has a newer version of CV Builder: $2. You are about to install ${VERSION}.$\r$\n$\r$\nWe recommend that you cancel. If you continue, the newer one is removed. $5 But this version may not be able to open a CV saved with the newer one."
      ${Else}
        StrCpy $3 "CV Builder $2 is already installed on this computer.$\r$\n$\r$\nIt will be replaced by version ${VERSION}. $5 You will find them as you left them."
      ${EndIf}
    ${EndIf}
    ; Installed for everyone, it only goes when the new one is installed for everyone too.
    ${If} $6 != ""
      StrCpy $3 "$3$\r$\n$\r$\n$7"
    ${EndIf}
    ; OK goes on; Cancel, the default over a newer version, leaves everything as it was.
    ${If} $4 = 1
      MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "$3" /SD IDOK IDOK goOnInstalling
    ${Else}
      MessageBox MB_OKCANCEL|MB_ICONINFORMATION "$3" /SD IDOK IDOK goOnInstalling
    ${EndIf}
    SetErrorLevel 1 ; cancelled by the person
    Quit
    goOnInstalling:
  ${EndIf}
!macroend
