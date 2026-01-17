// =============================================================================
// SCREEN CAPTURE SERVICE - nucleus-bot
// Provides on-demand screenshot capture for desktop or specific windows
// =============================================================================

import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export type ScreenCaptureTarget = 'desktop' | 'active_window' | string;

export interface ScreenCaptureOptions {
  target?: ScreenCaptureTarget;
  saveToFile?: boolean;
  blurSensitive?: boolean;
}

export interface ScreenCaptureResult {
  success: boolean;
  target: ScreenCaptureTarget;
  base64?: string;
  path?: string;
  width?: number;
  height?: number;
  message?: string;
  error?: string;
}

class ScreenCaptureService {
  async capture(options: ScreenCaptureOptions = {}): Promise<ScreenCaptureResult> {
    const target: ScreenCaptureTarget = options.target || 'desktop';
    const saveToFile = options.saveToFile ?? false;
    const blurSensitive = options.blurSensitive ?? false;

    if (process.platform === 'win32') {
      return await this.captureWindows(target, saveToFile, blurSensitive);
    }

    return {
      success: false,
      target,
      error: 'Screen capture not yet implemented for this platform',
    };
  }

  // ---------------------------------------------------------------------------
  // Windows Implementation (PowerShell + .NET)
  // ---------------------------------------------------------------------------

  private async captureWindows(
    target: ScreenCaptureTarget,
    saveToFile: boolean,
    blurSensitive: boolean
  ): Promise<ScreenCaptureResult> {
    const scriptPath = path.join(
      os.tmpdir(),
      `nucleus-screen-capture-${Date.now()}-${Math.random().toString(16).slice(2)}.ps1`
    );

    const scriptContent = this.buildWindowsScript();
    fs.writeFileSync(scriptPath, scriptContent, 'utf8');

    try {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        [
          '-NoLogo',
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-File',
          scriptPath,
          target,
          blurSensitive ? '1' : '0',
        ],
        {
          timeout: 20000,
          maxBuffer: 50 * 1024 * 1024,
          windowsHide: true,
        }
      );

      const cleaned = stdout.trim();
      const parsed = cleaned ? JSON.parse(cleaned) : null;

      if (!parsed || !parsed.base64) {
        return {
          success: false,
          target,
          error: 'Failed to parse screenshot output',
        };
      }

      if (!saveToFile && parsed.path && fs.existsSync(parsed.path)) {
        try {
          fs.unlinkSync(parsed.path);
          parsed.path = undefined;
        } catch {
          // Ignore cleanup failures
        }
      }

      return {
        success: true,
        target,
        base64: parsed.base64 as string,
        path: saveToFile ? (parsed.path as string | undefined) : undefined,
        width: parsed.width as number | undefined,
        height: parsed.height as number | undefined,
        message: saveToFile && parsed.path
          ? `Screenshot saved to ${parsed.path}`
          : 'Captured screenshot in-memory (base64).',
      };
    } catch (error) {
      const err = error as { message?: string; stderr?: string };
      const stderr = err.stderr || '';
      const targetNotFound = typeof stderr === 'string' && stderr.includes('TARGET_NOT_FOUND');
      return {
        success: false,
        target,
        error: targetNotFound
          ? `Target '${target}' was not found or is not visible.`
          : err.message || 'Failed to capture screen',
      };
    } finally {
      try {
        fs.unlinkSync(scriptPath);
      } catch {
        // Ignore cleanup failures
      }
    }
  }

  // PowerShell script content for Windows capture
  private buildWindowsScript(): string {
    return `
param(
  [string]$Target = "desktop",
  [string]$Blur = "0"
)

$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms

Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;

[StructLayout(LayoutKind.Sequential)]
public struct RECT {
  public int Left;
  public int Top;
  public int Right;
  public int Bottom;
}

public static class ScreenCaptureNative {
  [DllImport("user32.dll")]
  public static extern IntPtr GetForegroundWindow();

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

  [DllImport("user32.dll")]
  [return: MarshalAs(UnmanagedType.Bool)]
  public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

  [DllImport("user32.dll")]
  [return: MarshalAs(UnmanagedType.Bool)]
  public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

  [DllImport("user32.dll")]
  [return: MarshalAs(UnmanagedType.Bool)]
  public static extern bool IsWindowVisible(IntPtr hWnd);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int maxCount);

  public static IntPtr FindWindowByPartialTitle(string partial) {
    IntPtr found = IntPtr.Zero;
    EnumWindows(delegate (IntPtr hWnd, IntPtr lParam) {
      if (!IsWindowVisible(hWnd)) return true;
      var sb = new StringBuilder(1024);
      GetWindowText(hWnd, sb, sb.Capacity);
      var title = sb.ToString();
      if (!string.IsNullOrWhiteSpace(title) && title.IndexOf(partial, StringComparison.OrdinalIgnoreCase) >= 0) {
        found = hWnd;
        return false;
      }
      return true;
    }, IntPtr.Zero);
    return found;
  }
}
"@

function Get-TargetBounds([string]$target) {
  if ($target -eq "desktop") {
    $vs = [System.Windows.Forms.SystemInformation]::VirtualScreen
    return @{
      X = $vs.Left
      Y = $vs.Top
      Width = $vs.Width
      Height = $vs.Height
      Target = "desktop"
    }
  }

  if ($target -eq "active_window") {
    $hwnd = [ScreenCaptureNative]::GetForegroundWindow()
  } else {
    $hwnd = [ScreenCaptureNative]::FindWindowByPartialTitle($target)
  }

  if ($hwnd -eq [IntPtr]::Zero) { return $null }

  $rect = New-Object RECT
  $ok = [ScreenCaptureNative]::GetWindowRect($hwnd, [ref]$rect)
  if (-not $ok) { return $null }

  $width = $rect.Right - $rect.Left
  $height = $rect.Bottom - $rect.Top

  if ($width -le 0 -or $height -le 0) { return $null }

  return @{
    X = $rect.Left
    Y = $rect.Top
    Width = $width
    Height = $height
    Target = $target
  }
}

$bounds = Get-TargetBounds $Target
if ($null -eq $bounds) {
  Write-Error "TARGET_NOT_FOUND"
  exit 2
}

$outputPath = Join-Path -Path ([IO.Path]::GetTempPath()) -ChildPath ("nucleus-screen-" + [guid]::NewGuid().ToString() + ".png")

$bitmap = New-Object System.Drawing.Bitmap($bounds.Width, $bounds.Height)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.CopyFromScreen($bounds.X, $bounds.Y, 0, 0, $bitmap.Size)

if ($Blur -eq "1") {
  $scale = 0.2
  $small = New-Object System.Drawing.Bitmap([Math]::Max(1, [int]($bitmap.Width * $scale)), [Math]::Max(1, [int]($bitmap.Height * $scale)))
  $g2 = [System.Drawing.Graphics]::FromImage($small)
  $g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBilinear
  $g2.DrawImage($bitmap, 0, 0, $small.Width, $small.Height)
  $g2.Dispose()

  $g3 = [System.Drawing.Graphics]::FromImage($bitmap)
  $g3.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
  $g3.DrawImage($small, 0, 0, $bitmap.Width, $bitmap.Height)
  $g3.Dispose()
  $small.Dispose()
}

$bitmap.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
$graphics.Dispose()
$bitmap.Dispose()

$bytes = [IO.File]::ReadAllBytes($outputPath)
$base64 = [Convert]::ToBase64String($bytes)

$result = [PSCustomObject]@{
  path = $outputPath
  base64 = $base64
  width = $bounds.Width
  height = $bounds.Height
  target = $bounds.Target
}

$result | ConvertTo-Json -Compress
`;
  }
}

export const screenCaptureService = new ScreenCaptureService();
