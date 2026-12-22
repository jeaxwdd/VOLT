// The song Spotify is playing, read from the Windows media controls (no login, no Spotify account data).
// A small PowerShell process looks twice a second and only writes a line when something changed. It runs
// only while the player has the song lyrics switched on.
const { ipcMain, app } = require('electron');
const { spawn } = require('child_process');

const SCRIPT = `
$ErrorActionPreference='SilentlyContinue'
[Console]::OutputEncoding=New-Object Text.UTF8Encoding $false
$me=Get-Process -Id $PID; $me.PriorityClass='BelowNormal'
$game=Get-Process -Id ${process.pid}
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$M=[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]
$P=[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties,Windows.Media.Control,ContentType=WindowsRuntime]
$R=[Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime]
$as=([WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'})[0]
$rd=([IO.WindowsRuntimeStreamExtensions].GetMethods()|?{$_.Name -eq 'AsStreamForRead' -and $_.GetParameters().Count -eq 1})[0]
function Wait-Op($op,$type){$k=$as.MakeGenericMethod($type).Invoke($null,@($op)); if($k.Wait(2000)){$k.Result}}
$mgr=Wait-Op ($M::RequestAsync()) $M
$was='none'; $base=0; $tries=0
while(!$game.HasExited){
  $s=$null; foreach($x in $mgr.GetSessions()){ if($x.SourceAppUserModelId -match '${(process.env.VOLT_MUSIC_APP || 'spotify').replace(/[^\w.|]/g, '')}'){$s=$x} }
  $song=$null; if($s){$song=Wait-Op ($s.TryGetMediaPropertiesAsync()) $P}
  if(!$song -or !$song.Title){ if($was){ $was=''; [Console]::WriteLine('{"title":""}') } }
  else {
    $t=$s.GetTimelineProperties(); $on=[string]$s.GetPlaybackInfo().PlaybackStatus -eq 'Playing'; $now=[DateTimeOffset]::UtcNow
    $at=$t.Position.TotalMilliseconds
    if($on -and $t.LastUpdatedTime.Year -gt 2000){ $at+=($now-$t.LastUpdatedTime).TotalMilliseconds }
    $start=$now.ToUnixTimeMilliseconds()-$at
    $id=$song.Title+'|'+$song.Artist; $is="$id|$on|$([int]$t.EndTime.TotalSeconds)"
    if(($is -ne $was) -or ($on -and [Math]::Abs($start-$base) -gt 250)){
      if(!$was.StartsWith($id+'|')){ $tries=6 }
      $was=$is; $base=$start
      [Console]::WriteLine((@{title=$song.Title;artist=$song.Artist;album=$song.AlbumTitle;playing=$on;at=[int]$at;length=[int]$t.EndTime.TotalSeconds}|ConvertTo-Json -Compress))
    } elseif($tries -gt 0){
      $tries--
      if($song.Thumbnail){
        $in=Wait-Op ($song.Thumbnail.OpenReadAsync()) $R
        if($in){ $mem=New-Object IO.MemoryStream; $io=$rd.Invoke($null,@($in)); $io.CopyTo($mem); $io.Dispose()
          if($mem.Length -gt 0 -and $mem.Length -lt 3000000){ $tries=0; [Console]::WriteLine((@{cover=[Convert]::ToBase64String($mem.ToArray())}|ConvertTo-Json -Compress)) } }
      }
    }
  }
  Start-Sleep -Milliseconds 500
}`;

let child = null;
function stop() { child?.kill(); child = null; }
function start(page) {
  if (child || process.platform !== 'win32') return;
  const c = child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', SCRIPT], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  let rest = '';
  c.stdout.setEncoding('utf8').on('data', (d) => {
    const lines = (rest + d).split('\n');
    rest = lines.pop();
    for (const l of lines) try { if (child === c && !page.isDestroyed()) page.send('music', JSON.parse(l)); } catch { /* not ours */ }
  });
  c.on('error', () => {}); // no PowerShell on this PC: no lyrics
  c.on('close', () => { if (child === c) child = null; });
}
ipcMain.on('music', (e, on) => { if (on) start(e.sender); else stop(); });
app.on('quit', stop);
