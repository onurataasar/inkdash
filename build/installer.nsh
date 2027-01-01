; Lets Windows open books with Inkdash. EPUB files open with it when no other app
; has them yet. PDF and TXT files only get it in their "Open with" list.
!macro customInstall
  StrCpy $0 "Book"
  ${if} $LANGUAGE == 1055 ; Turkish
    StrCpy $0 "Kitap"
  ${endIf}
  WriteRegStr SHELL_CONTEXT "Software\Classes\Inkdash.Book" "" $0
  WriteRegStr SHELL_CONTEXT "Software\Classes\Inkdash.Book\DefaultIcon" "" "$appExe,0"
  WriteRegStr SHELL_CONTEXT "Software\Classes\Inkdash.Book\shell\open\command" "" '"$appExe" "%1"'
  WriteRegStr SHELL_CONTEXT "Software\Classes\.epub\OpenWithProgids" "Inkdash.Book" ""
  WriteRegStr SHELL_CONTEXT "Software\Classes\.pdf\OpenWithProgids" "Inkdash.Book" ""
  WriteRegStr SHELL_CONTEXT "Software\Classes\.txt\OpenWithProgids" "Inkdash.Book" ""
  ReadRegStr $0 SHELL_CONTEXT "Software\Classes\.epub" ""
  ${if} $0 == ""
    WriteRegStr SHELL_CONTEXT "Software\Classes\.epub" "" "Inkdash.Book"
  ${endIf}
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro customUnInstall
  DeleteRegKey SHELL_CONTEXT "Software\Classes\Inkdash.Book"
  DeleteRegValue SHELL_CONTEXT "Software\Classes\.epub\OpenWithProgids" "Inkdash.Book"
  DeleteRegValue SHELL_CONTEXT "Software\Classes\.pdf\OpenWithProgids" "Inkdash.Book"
  DeleteRegValue SHELL_CONTEXT "Software\Classes\.txt\OpenWithProgids" "Inkdash.Book"
  ReadRegStr $0 SHELL_CONTEXT "Software\Classes\.epub" ""
  ${if} $0 == "Inkdash.Book"
    DeleteRegValue SHELL_CONTEXT "Software\Classes\.epub" ""
  ${endIf}
!macroend
