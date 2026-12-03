Option Explicit

Dim fso, shell, scriptDir, rootDir, nodeExe, cmd, openBrowser, i, arg
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

openBrowser = False
For Each arg In WScript.Arguments
  If LCase(arg) = "--open" Then
    openBrowser = True
  End If
Next

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
rootDir = fso.GetParentFolderName(scriptDir)
shell.CurrentDirectory = rootDir

Function IsServerReady(port)
  On Error Resume Next
  Dim http
  Set http = CreateObject("WinHttp.WinHttpRequest.5.1")
  http.SetTimeouts 400, 400, 400, 400
  http.Open "GET", "http://127.0.0.1:" & port & "/api/health", False
  http.Send
  If Err.Number = 0 And http.Status = 200 Then
    IsServerReady = True
  Else
    IsServerReady = False
  End If
  Err.Clear
  On Error GoTo 0
End Function

Dim targetPort
targetPort = shell.ExpandEnvironmentStrings("%PORT%")
If targetPort = "" Or targetPort = "%PORT%" Then
  targetPort = "4160"
End If

If Not IsServerReady(targetPort) Then
  nodeExe = "node"
  If fso.FileExists("C:\Program Files\nodejs\node.exe") Then
    nodeExe = """C:\Program Files\nodejs\node.exe"""
  End If
  cmd = nodeExe & " ""server\index.js"""
  ' WindowStyle = 0 (completely hidden, zero console flash)
  shell.Run cmd, 0, False

  If openBrowser Then
    For i = 1 To 25
      WScript.Sleep 200
      If IsServerReady(targetPort) Then Exit For
    Next
  End If
End If

If openBrowser Then
  shell.Run "http://localhost:" & targetPort, 1, False
End If
