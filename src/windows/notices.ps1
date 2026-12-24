$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.UI.Notifications.UserNotification,Windows.UI.Notifications,ContentType=WindowsRuntime]
$null=[Windows.UI.Notifications.NotificationKinds,Windows.UI.Notifications,ContentType=WindowsRuntime]
$null=[Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus,Windows.UI.Notifications,ContentType=WindowsRuntime]
$listener=[Windows.UI.Notifications.Management.UserNotificationListener,Windows.UI.Notifications,ContentType=WindowsRuntime]::Current
$asTask=[System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object {$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation' + [char]96 + '1'}|Select-Object -First 1
function Wait-Notice($op,$type){
 $task=$asTask.MakeGenericMethod($type).Invoke($null,@($op))
 if(!$task.Wait(20000)){throw 'timeout'}
 $task.Result
}
$access=$listener.GetAccessStatus()
if($access -eq 'Unspecified'){
 $access=Wait-Notice ($listener.RequestAccessAsync()) ([Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus])
}
if($access -ne 'Allowed'){exit 3}
$suppress=$args[1] -eq 'quiet'
$root='Software\Microsoft\Windows\CurrentVersion\Notifications\Settings'
$previous=@{}
function Set-QuietBanners {
 # Only edit existing user app registrations. Leave system and security notifications alone.
 $base=[Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($root)
 if(!$base){return}
 try{
  foreach($name in $base.GetSubKeyNames()){
   if($name -match '^(Windows|Microsoft\.Windows|Microsoft\.Security|Microsoft\.System|Microsoft\.SecHealth|System|Security|com\.squirrel\.glasswave)' -or $previous.ContainsKey($name)){continue}
   $key=$null
   try{
    $key=$base.OpenSubKey($name,$true)
    if(!$key -or $key.GetValue('Enabled',1) -eq 0 -or $key.GetValue('ShowInActionCenter',1) -eq 0){continue}
    $value=$key.GetValue('ShowBanner',$null)
    if($null -ne $value -and ($value -ne 1 -or $key.GetValueKind('ShowBanner') -ne 'DWord')){continue}
    $previous[$name]=$value
    $key.SetValue('ShowBanner',0,[Microsoft.Win32.RegistryValueKind]::DWord)
   }catch{}finally{if($key){$key.Close()}}
  }
 }finally{$base.Close()}
}
function Restore-Banners {
 foreach($name in $previous.Keys){
  $key=$null
  try{
    $key=[Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($root+'\'+$name,$true)
    if(!$key -or $key.GetValue('ShowBanner',-1) -ne 0){continue}
    if($null -eq $previous[$name]){$key.DeleteValue('ShowBanner',$false)}
    else{$key.SetValue('ShowBanner',[int]$previous[$name],[Microsoft.Win32.RegistryValueKind]::DWord)}
  }catch{}finally{if($key){$key.Close()}}
 }
}
$start=[DateTimeOffset]::Now
$seen=@{}
$inputTask=([IO.StreamReader]::new([Console]::OpenStandardInput())).ReadLineAsync()
$nextCheck=$start
$ready=$false
try{
while(!$inputTask.IsCompleted){
 if($listener.GetAccessStatus() -ne 'Allowed'){exit 3}
 $items=Wait-Notice ($listener.GetNotificationsAsync([Windows.UI.Notifications.NotificationKinds]::Toast)) ([System.Collections.Generic.IReadOnlyList[Windows.UI.Notifications.UserNotification]])
 if($suppress -and [DateTimeOffset]::Now -ge $nextCheck){Set-QuietBanners;$nextCheck=[DateTimeOffset]::Now.AddSeconds(45)}
 if(!$ready){
   [Console]::WriteLine('{"status":"ready"}')
   $ready=$true
 }
 $next=@{}
 foreach($item in $items){
  $key=[string]$item.Id+'-'+[string]$item.CreationTime.Ticks
  $next[$key]=$true
  if($seen[$key] -or $item.CreationTime -lt $start){continue}
  try{
    $name=$item.AppInfo.DisplayInfo.DisplayName
    if(!$name -or $name -eq 'Glasswave'){continue}
    $body='Nova notificação'
    if($args[0] -ne 'private'){
      $binding=$item.Notification.Visual.GetBinding('ToastGeneric')
      if($binding){$body=($binding.GetTextElements()|ForEach-Object {$_.Text}) -join ' · '}
    }
    [Console]::WriteLine((@{title=$name;body=$body}|ConvertTo-Json -Compress))
  }catch{}
 }
 $seen=$next
 if($args[0] -eq 'test'){[Console]::WriteLine('ready');break}
 $null=$inputTask.Wait(950)
}

}finally{Restore-Banners}
