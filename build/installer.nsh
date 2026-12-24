; Windows installer additions, in the system's language: Spanish or Portuguese when it is one of those, English
; otherwise.
;  - CV Builder (Electron 45) runs on Windows 10 and later, 64-bit: on an older Windows the installer stops here
;    instead of installing an app that cannot start (ADR 0028).
;  - When CV Builder is already installed, it says which version will be replaced and that the CVs stay (ADR 0038).
;  - The app always gets a folder of its own: updating and uninstalling delete that folder whole (SA-20261223-28).
;  - No copy of the installer stays on the computer (backlog item 38).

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

  ; Nobody to ask in a silent install: a folder (/D=) with other files in it is refused, and a deployment script sees
  ; why: 145 = ERROR_DIR_NOT_EMPTY.
  ${If} ${Silent}
    Call isOwnFolder
    ${If} $0 = 0
      SetErrorLevel 145
      Quit
    ${EndIf}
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

; electron-builder's installer copies itself (142 MB) to the user's profile, so that an app that updates itself downloads
; only what changed. This one does not, and there is no option to turn it off.
!macro deleteInstallerCopy
  ${If} $installMode == "all"
    SetShellVarContext current ; it goes to the user's profile in an installation for everyone too
  ${EndIf}
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  ${StdUtils.GetParentPath} $R5 "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  RMDir "$R5" ; only when it is empty
  ${If} $installMode == "all"
    SetShellVarContext all
  ${EndIf}
!macroend

; The last step of the installation: the copy is already there.
!macro customInstall
  !insertmacro deleteInstallerCopy
!macroend

; For a copy that the installer could not delete, or that 0.1.2 or earlier left.
!macro customUnInstall
  !insertmacro deleteInstallerCopy
!macroend

; Before the installation, once the folder is chosen. Only the installer has it, so the functions that
; look at the folder are here too (one the uninstaller never calls would be a warning, and warnings stop the build).
!macro customPageAfterChangeDir
  ; $0 = 1 when $INSTDIR is CV Builder's already, or can be: it does not exist or is empty, and is neither a whole
  ; drive nor where the app keeps the CVs. Changes $1 to $4.
  Function isOwnFolder
    StrCpy $3 $INSTDIR
    System::Call 'kernel32::GetFullPathName(t r3, i ${NSIS_MAX_STRLEN}, t .r4, p 0)' ; "D:\.", "D:\x\.." are "D:\"
    StrLen $1 $4
    ${If} $1 <= 3 ; "D:\"
      StrCpy $0 0
      Return
    ${EndIf}
    StrCpy $0 1
    ${If} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    ${OrIf} ${FileExists} "$INSTDIR\${UNINSTALL_FILENAME}"
      Return
    ${EndIf}
    Call isDataFolder
    ${If} $0 = 1
      StrCpy $0 0
      Return
    ${EndIf}
    StrCpy $0 1
    FindFirst $1 $2 "$INSTDIR\*.*"
    ${DoWhile} $2 != ""
      ${If} $2 != "."
      ${AndIf} $2 != ".."
        StrCpy $0 0
        ${ExitDo}
      ${EndIf}
      FindNext $1 $2
    ${Loop}
    FindClose $1
  FunctionEnd

  ; $0 = 1 when $INSTDIR is the data folder or is inside it. %APPDATA% and not $APPDATA, which is another folder in an
  ; installation for everyone.
  Function isDataFolder
    ReadEnvStr $1 APPDATA
    StrCpy $1 "$1\${APP_FILENAME}\"
    StrLen $2 $1
    StrCpy $3 $INSTDIR
    System::Call 'kernel32::GetFullPathName(t r3, i ${NSIS_MAX_STRLEN}, t .r4, p 0)' ; "/", ".." and the like
    StrCpy $4 "$4\" $2
    StrCpy $0 0
    ${If} $4 == $1
      StrCpy $0 1
    ${EndIf}
  FunctionEnd

  ; Runs between the click on "Install" and the installation, in place of electron-builder's own function, which it
  ; calls first. Not a page of its own: the folder page's button would say "Next" and then install.
  !undef MUI_PAGE_CUSTOMFUNCTION_PRE
  !define MUI_PAGE_CUSTOMFUNCTION_PRE useOwnFolder

  ; When the chosen folder has something in it, the app goes into its own folder inside, and says so.
  Function useOwnFolder
    Call instFilesPre
    StrCpy $5 $INSTDIR
    Call isOwnFolder
    ${If} $0 = 0
      ${Do}
        StrCpy $INSTDIR "$INSTDIR\${APP_FILENAME}"
        Call isDataFolder
        ${If} $0 = 1 ; a folder of its own is safe there: the app writes nothing in one with its name
        ${AndIfNot} ${FileExists} "$INSTDIR\*.*"
          ${ExitDo}
        ${EndIf}
        Call isOwnFolder
      ${LoopUntil} $0 = 1
      System::Call 'kernel32::GetUserDefaultUILanguage() i .r0'
      IntOp $1 $0 & 0x3FF ; primary language: 0x0A Spanish, 0x16 Portuguese
      ${If} $1 = 0x0A
        StrCpy $3 "La carpeta $5 no se puede usar tal cual.$\r$\n$\r$\nCV Builder necesita una carpeta propia, porque al actualizarlo o desinstalarlo se borra completa. Se instalará en:$\r$\n$INSTDIR"
      ${ElseIf} $1 = 0x16
        StrCpy $3 "A pasta $5 não pode ser usada como está.$\r$\n$\r$\nO CV Builder precisa de uma pasta própria, porque ela é apagada por inteiro ao atualizar ou desinstalar. Ele será instalado em:$\r$\n$INSTDIR"
      ${Else}
        StrCpy $3 "The folder $5 cannot be used as it is.$\r$\n$\r$\nCV Builder needs a folder of its own, because updating or uninstalling it deletes that folder whole. It will be installed in:$\r$\n$INSTDIR"
      ${EndIf}
      MessageBox MB_OK|MB_ICONINFORMATION "$3" /SD IDOK
    ${EndIf}
  FunctionEnd
!macroend
