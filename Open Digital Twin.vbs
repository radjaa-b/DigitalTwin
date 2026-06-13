Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

rootDir = fso.GetParentFolderName(WScript.ScriptFullName)
cmdPath = fso.BuildPath(rootDir, "work\start-vite.cmd")

shell.Run """" & cmdPath & """", 0, False
