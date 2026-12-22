const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

// No real media is played. Run the same routing and command loop with two
// synthetic sessions and deterministic inputs instead of the WinRT manager.
test(
  "A fonte em reprodução vence, a escolha manual isola os comandos",
  { skip: process.platform !== "win32" },
  () => {
    const file = fs.readFileSync(
      path.resolve(__dirname, "../src/windows/media.ps1"),
      "utf8",
    );
    const mock = `
function New-Session($id,$status){
 $o=[pscustomobject]@{SourceAppUserModelId=$id;status=$status;index=1}
 $o|Add-Member ScriptMethod GetPlaybackInfo { @{ PlaybackStatus=$this.status;Controls=@{IsPreviousEnabled=$true;IsNextEnabled=$true} } }
 $o|Add-Member ScriptMethod GetTimelineProperties { @{StartTime=[TimeSpan]::Zero;EndTime=[TimeSpan]::FromSeconds(151);Position=[TimeSpan]::Zero;LastUpdatedTime=[DateTimeOffset]::Now} }
 $o|Add-Member ScriptMethod TryGetMediaPropertiesAsync { @{Title='Track '+$this.index;Artist='Sample'} }
 $o|Add-Member ScriptMethod TrySkipNextAsync { $this.index++;return $true }
 $o|Add-Member ScriptMethod TrySkipPreviousAsync { $this.index--;return $true }
 $o|Add-Member ScriptMethod TryTogglePlayPauseAsync { $this.status=4;return $true }
 return $o
}
$one=New-Session 'Spotify.exe' 5
$two=New-Session 'Player.exe' 4
$manager=[pscustomobject]@{}
$manager|Add-Member ScriptMethod GetSessions { @($one,$two) }
$manager|Add-Member ScriptMethod GetCurrentSession { $two }
function Await-Result($operation,$type){return $operation}
$queue=[Collections.Queue]::new()
'','source:Spotify.exe#1','next','next','prev','toggle','source:auto','quit'|ForEach-Object {$queue.Enqueue($_)}
`;
    const script =
      file.slice(0, file.indexOf("$manager =")) +
      mock +
      file
        .slice(file.indexOf("$preferred="))
        .replace(/\$reader = [^\n]*/, "")
        .replaceAll(
          "$reader.ReadLineAsync()",
          "[System.Threading.Tasks.Task]::FromResult([string]$queue.Dequeue())",
        )
        .replace("$attempt -lt 2", "$attempt -lt 0");
    const result = spawnSync(
      "powershell.exe",
      [
        "-NoLogo",
        "-NonInteractive",
        "-NoProfile",
        "-EncodedCommand",
        Buffer.from(script, "utf16le").toString("base64"),
      ],
      { timeout: 10000, encoding: "utf8", windowsHide: true },
    );
    assert.equal(result.status, 0, result.stderr);
    const states = result.stdout
      .trim()
      .split(/\r?\n/)
      .map((s) => JSON.parse(s));
    assert.deepEqual(
      states.map((s) => s.app),
      [
        "Player",
        "Spotify",
        "Spotify",
        "Spotify",
        "Spotify",
        "Spotify",
        "Player",
      ],
    );
    assert.deepEqual(
      states.map((s) => s.title),
      [1, 1, 2, 3, 2, 2, 1].map((i) => "Track " + i),
    );
    assert.equal(states[5].playing, true);
  },
);
