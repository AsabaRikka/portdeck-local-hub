Option Explicit

Dim fso, shell, scriptDir, rootDir, nodeExe, cmd
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
rootDir = fso.GetParentFolderName(scriptDir)
shell.CurrentDirectory = rootDir

nodeExe = "node"
If fso.FileExists("C:\Program Files\nodejs\node.exe") Then
  nodeExe = """C:\Program Files\nodejs\node.exe"""
End If

cmd = nodeExe & " ""server\index.js"""
' WindowStyle = 0 (completely hidden), WaitOnReturn = False
shell.Run cmd, 0, False
