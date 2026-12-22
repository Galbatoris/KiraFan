!macro customInstall
  ; Check 64-bit registry for existing PawnIO WHQL driver installation
  SetRegView 64
  ReadRegStr $0 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\PawnIO" "DisplayVersion"
  ${If} $0 == ""
    ReadRegStr $0 HKLM "SYSTEM\CurrentControlSet\Services\PawnIO" "ImagePath"
  ${EndIf}
  SetRegView lastused

  ${If} $0 == ""
    ${If} ${FileExists} "$INSTDIR\resources\pawnio\PawnIO_setup.exe"
      DetailPrint "Instalando driver de hardware assinado PawnIO (WHQL)..."
      nsExec::ExecToLog '"$INSTDIR\resources\pawnio\PawnIO_setup.exe" -install -silent'
    ${EndIf}
  ${Else}
    DetailPrint "Driver PawnIO ja instalado ($0) - pulando instalacao."
  ${EndIf}
!macroend
