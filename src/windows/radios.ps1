$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$type = [Windows.Devices.Radios.Radio,Windows.Devices.Radios,ContentType=WindowsRuntime]
$null = [Windows.Devices.Radios.RadioAccessStatus,Windows.Devices.Radios,ContentType=WindowsRuntime]
$null = [Windows.Devices.Radios.RadioState,Windows.Devices.Radios,ContentType=WindowsRuntime]
$method=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'} | Select-Object -First 1
function Wait-Radio($op,$t){
 $task=$method.MakeGenericMethod($t).Invoke($null,@($op))
 if(!$task.Wait(3500)){throw 'Radio timeout'}
 $task.Result
}
while ($null -ne ($action=[Console]::ReadLine())) {
 $result=@{network=$null;bluetooth=$null}
 try {
  $radios=Wait-Radio ($type::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]])
  foreach($radio in $radios) {
   $id=switch ($radio.Kind.ToString()) { 'WiFi' {'network'} 'Bluetooth' {'bluetooth'} default {''} }
   if(!$id -or $radio.State.ToString() -notin 'On','Off'){continue}
   if($action -eq $id) {
     $access=Wait-Radio ($type::RequestAccessAsync()) ([Windows.Devices.Radios.RadioAccessStatus])
     if($access.ToString() -ne 'Allowed'){throw 'Access denied'}
     $goal=if($radio.State.ToString() -eq 'On'){[Windows.Devices.Radios.RadioState]::Off}else{[Windows.Devices.Radios.RadioState]::On}
     $status=Wait-Radio ($radio.SetStateAsync($goal)) ([Windows.Devices.Radios.RadioAccessStatus])
     if($status.ToString() -ne 'Allowed'){throw 'Access denied'}
     $action='read'
   }
   $result[$id]=$radio.State.ToString() -eq 'On'
  }
 } catch { if($action -ne 'read'){$result.error='Acesso ao dispositivo indisponivel'} }
 [Console]::WriteLine(($result|ConvertTo-Json -Compress))
}
