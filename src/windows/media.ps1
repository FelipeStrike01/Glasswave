$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties,Windows.Media.Control,ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.IInputStream,Windows.Storage.Streams,ContentType=WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Await-Result($operation, $type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
  if(!$task.Wait(2000)){throw "Media timed out"}
  $task.Result
}
function Send-State($value) {
  [Console]::WriteLine(($value | ConvertTo-Json -Compress -Depth 4))
}
$manager = Await-Result ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$preferred='auto'
$lastKey = ''
$attempt = 0
$fastUntil = [DateTime]::MinValue
$art = ''
$reader = [System.IO.StreamReader]::new([Console]::OpenStandardInput())
$inputTask = $reader.ReadLineAsync()
$failures=0
while ($true) {
  try {
    $all=@($manager.GetSessions())
    $active=$manager.GetCurrentSession()
    $sources=@()
    $choices=@{}
    $counts=@{}
    $cmd=''
    if ($inputTask.IsCompleted) {
      $cmd=$inputTask.Result
      if ($null -eq $cmd -or $cmd -eq 'quit') { break }
      $inputTask=$reader.ReadLineAsync()
      if($cmd.StartsWith('source:')){$preferred=$cmd.Substring(7);$cmd='';$lastKey=''}
    }
    $best=-1
    $chosen=$null
    foreach($s in $all) {
      $appId=$s.SourceAppUserModelId
      $counts[$appId]=1+[int]$counts[$appId]
      $uid=$appId+'#'+$counts[$appId]
      $name=($appId -split '!' | Select-Object -First 1) -replace '(?i)\.exe$','' -replace '_[a-z0-9]{10,}$',''
      if($appId -match 'spotify'){$name='Spotify'}
      if($appId -match 'ZuneMusic'){$name='Media Player'}
      if($counts[$appId] -gt 1){$name+=' '+$counts[$appId]}
      try { $playing=[int]$s.GetPlaybackInfo().PlaybackStatus -eq 4 } catch { continue }
      $sources+=@{id=$uid;name=$name;playing=$playing}
      $choices[$uid]=$s
      $rank=([int]$playing)*4 + ([int]($active -eq $s))*2 + [int]($appId -match 'spotify')
      if($rank -gt $best){$chosen=$uid;$best=$rank}
    }
    if($preferred -ne 'auto'){$chosen=$preferred}
    $session=if($chosen){$choices[$chosen]}else{$null}
    $issue=''
    if($cmd -and $cmd -ne 'quit' -and $lastSource -and $lastSource -ne $chosen){
      $cmd=''
      $issue='A fonte de mídia mudou'
    }
    $lastSource=$chosen
    if ($null -ne $session) {
      if ($cmd) {
        if ($cmd -in 'prev','next') { $fastUntil = [DateTime]::UtcNow.AddMilliseconds(1400) }
        $operation = switch ($cmd) {
          'toggle' { $session.TryTogglePlayPauseAsync() }
          'pause' { $session.TryPauseAsync() }
          'next' { $session.TrySkipNextAsync() }
          'prev' { $session.TrySkipPreviousAsync() }
          { $_ -match '^seek:(\d{1,4})$' } {
            $part = [Math]::Min(1000, [int]$Matches[1]) / 1000.0
            $line = $session.GetTimelineProperties()
            if ($session.GetPlaybackInfo().Controls.IsPlaybackPositionEnabled) {
              $session.TryChangePlaybackPositionAsync([long]($line.StartTime.Ticks + $part * ($line.EndTime - $line.StartTime).Ticks))
            }
          }
        }
        if ($null -ne $operation) {
          $ok=Await-Result $operation ([bool])
          if(!$ok -and $cmd -eq 'toggle'){
            $op=if([int]$session.GetPlaybackInfo().PlaybackStatus -eq 4){$session.TryPauseAsync()}else{$session.TryPlayAsync()}
            $ok=Await-Result $op ([bool])
          }
          if(!$ok){$issue='Este aplicativo recusou o comando'}
        }
      }
      $props = Await-Result ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      $key = $chosen + '|' + $props.Title + '|' + $props.Artist + '|' + $props.AlbumTitle
      $changed = $key -ne $lastKey
      if ($changed) {
        $previous = $art
        $art = ''
        if ($null -ne $props.Thumbnail) {
          try {
            $stream = Await-Result ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
            $method = [System.IO.WindowsRuntimeStreamExtensions].GetMethods() | Where-Object {
              $_.Name -eq 'AsStreamForRead' -and $_.GetParameters().Count -eq 1
            } | Select-Object -First 1
            $net = $method.Invoke($null, @($stream))
            $memory = [System.IO.MemoryStream]::new()
            $net.CopyTo($memory)
            if ($memory.Length -lt 2000000) {
              $bytes = $memory.ToArray()
              $mime = if ($bytes.Length -gt 4 -and $bytes[0] -eq 137) { 'image/png' } else { 'image/jpeg' }
              $art = 'data:' + $mime + ';base64,' + [Convert]::ToBase64String($bytes)
            }
            $memory.Dispose(); $net.Dispose()
          } catch { [Console]::Error.WriteLine($_.Exception.Message) }
        }
        # A new title may arrive before its thumbnail. Keep the existing
        # frame during two short retries, including consecutive tracks on one album.
        if (($art -eq '' -or $art -eq $previous) -and $attempt -lt 2) {
          $art = $previous
          $attempt++
          $null = $inputTask.Wait(105)
          continue
        }
        $attempt = 0
        $lastKey = $key
      }
      $timeline = $session.GetTimelineProperties()
      $duration = ($timeline.EndTime - $timeline.StartTime).TotalSeconds
      $position = ($timeline.Position - $timeline.StartTime).TotalSeconds
      $playing = [int]$session.GetPlaybackInfo().PlaybackStatus -eq 4
      if ($playing) { $position += [Math]::Max(0, ([DateTimeOffset]::Now - $timeline.LastUpdatedTime).TotalSeconds) }
      $state = @{ connected = $true; title = $props.Title; artist = $props.Artist; playing = $playing; duration = $duration; position = $position }
      $ctl=$session.GetPlaybackInfo().Controls
      $state.sources=$sources
      $state.source=$chosen
      $state.app=($sources|Where-Object {$_.id -eq $chosen}).name
      $state.issue=$issue
      $state.prev=$ctl.IsPreviousEnabled
      $state.next=$ctl.IsNextEnabled
      $state.canSeek = [bool]$session.GetPlaybackInfo().Controls.IsPlaybackPositionEnabled
      if ($changed) { $state.art = $art }
      Send-State $state
      $failures=0
    } else {
      $lastKey = ''; $art = ''
      Send-State @{ connected = $false;sources=$sources }
    }
  } catch {
    $failures++
    if($failures -ge 4){break}
    [Console]::Error.WriteLine($_.Exception.Message)
    $lastKey=''
  }
  # Wake immediately when a command arrives; the timeout only drives status updates.
  $interval = if ([DateTime]::UtcNow -lt $fastUntil) { 85 } elseif ($session -and $playing) { 480 } else { 950 }
  $null = $inputTask.Wait($interval)
}
