param([string]$Do, [int]$X, [int]$Y, [int]$X2, [int]$Y2, [string]$Out)
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
Add-Type @"
using System; using System.Text; using System.Runtime.InteropServices;
public static class W {
 [StructLayout(LayoutKind.Sequential)] public struct P { public int X, Y; }
 [StructLayout(LayoutKind.Sequential)] public struct R { public int L, T, Ri, B; }
 public delegate bool E(IntPtr h, IntPtr l);
 [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string t);
 [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(P p);
 [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
 [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref P p);
 [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
 [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
 [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
 [DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, IntPtr e);
}
"@
[W]::SetProcessDPIAware() | Out-Null
$h = [W]::FindWindow([NullString]::Value, 'Love')
$o = New-Object W+P; [W]::ClientToScreen($h, [ref]$o) | Out-Null
$sx = $o.X + $X; $sy = $o.Y + $Y
switch ($Do) {
 'control' {
  (Get-CimInstance Win32_OperatingSystem).Caption + ' ' + [Environment]::OSVersion.Version
  "snap setting: $((Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced' -Name EnableSnapAssistFlyout -ErrorAction SilentlyContinue).EnableSnapAssistFlyout)"
  $n = Start-Process notepad -PassThru; Start-Sleep 4; $q = (Get-Process notepad | ? MainWindowHandle -ne 0 | select -First 1).MainWindowHandle
  [W]::SetForegroundWindow($q) | Out-Null; $r = New-Object W+R; [W]::GetWindowRect($q, [ref]$r) | Out-Null; $found = $false
  for ($x = $r.Ri - 10; $x -gt $r.Ri - 200 -and -not $found; $x -= 4) { $y = $r.T + 18; $c = [W]::SendMessage($q, 0x84, [IntPtr]::Zero, [IntPtr](($y -shl 16) -bor ($x -band 0xffff))); if ($c -eq 9) { $found = $true; 1..6 | % { [W]::SetCursorPos($x - 6 + $_, $y) | Out-Null; Start-Sleep -Milliseconds 30 } } }
  "notepad $($r.L),$($r.T),$($r.Ri),$($r.B) maximize found: $found"; Start-Sleep 3
 }
 'hit' {
  $p = New-Object W+P; $p.X = $sx; $p.Y = $sy
  $w = [W]::WindowFromPoint($p); $s = New-Object Text.StringBuilder 200; [W]::GetClassName($w, $s, 200) | Out-Null
  $l = [IntPtr](($sy -shl 16) -bor ($sx -band 0xffff))
  "$s child=$([W]::SendMessage($w, 0x84, [IntPtr]::Zero, $l)) window=$([W]::SendMessage($h, 0x84, [IntPtr]::Zero, $l))" }
 'state' { $r = New-Object W+R; [W]::GetWindowRect($h, [ref]$r) | Out-Null; "rect=$($r.L),$($r.T),$($r.Ri),$($r.B) client=$($o.X),$($o.Y) zoomed=$([W]::IsZoomed($h)) iconic=$([W]::IsIconic($h)) exists=$($h -ne 0)" }
 'restore' { [W]::ShowWindow($h, 9) | Out-Null; [W]::SetForegroundWindow($h) | Out-Null }
 'move' { [W]::SetCursorPos($sx - 3, $sy) | Out-Null; Start-Sleep -Milliseconds 100; [W]::SetCursorPos($sx, $sy) | Out-Null; Start-Sleep -Milliseconds 900 }
 'rest' { [W]::SetCursorPos($sx - 300, $sy + 200) | Out-Null; Start-Sleep -Milliseconds 300; 1..6 | % { [W]::SetCursorPos($sx - 6 + $_, $sy) | Out-Null; Start-Sleep -Milliseconds 30 }; Start-Sleep -Milliseconds 2500 }
 'click' { [W]::SetCursorPos($sx, $sy) | Out-Null; Start-Sleep -Milliseconds 200; [W]::mouse_event(2,0,0,0,[IntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(4,0,0,0,[IntPtr]::Zero); Start-Sleep -Milliseconds 900 }
 'double' { [W]::SetCursorPos($sx, $sy) | Out-Null; Start-Sleep -Milliseconds 200; 1..2 | % { [W]::mouse_event(2,0,0,0,[IntPtr]::Zero); [W]::mouse_event(4,0,0,0,[IntPtr]::Zero); Start-Sleep -Milliseconds 80 }; Start-Sleep -Milliseconds 900 }
 'right' { [W]::SetCursorPos($sx, $sy) | Out-Null; Start-Sleep -Milliseconds 200; [W]::mouse_event(8,0,0,0,[IntPtr]::Zero); [W]::mouse_event(16,0,0,0,[IntPtr]::Zero); Start-Sleep -Milliseconds 900 }
 'drag' { [W]::SetCursorPos($sx, $sy) | Out-Null; Start-Sleep -Milliseconds 200; [W]::mouse_event(2,0,0,0,[IntPtr]::Zero); 1..10 | % { [W]::SetCursorPos($sx + ($X2*$_/10), $sy + ($Y2*$_/10)) | Out-Null; Start-Sleep -Milliseconds 40 }; [W]::mouse_event(4,0,0,0,[IntPtr]::Zero); Start-Sleep -Milliseconds 700 }
}
if ($Out) { $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(0,0,0,0,$i.Size); $i.Save("$PWD\shots\$Out.png") }
