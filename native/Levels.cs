using System;
using Microsoft.Win32;
using System.Runtime.InteropServices;

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
class Devices {}

[ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")]
interface IDevices {
    void EnumAudioEndpoints(int flow, int state, out IntPtr devices);
    void GetDefaultAudioEndpoint(int flow, int role, out IDevice device);
}
[ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("D666063F-1587-4E43-81F1-B948E807363F")]
interface IDevice {
    void Activate(ref Guid id, uint context, IntPtr args, [MarshalAs(UnmanagedType.IUnknown)] out object endpoint);
    void OpenPropertyStore(int mode,out IntPtr store);
    void GetId([MarshalAs(UnmanagedType.LPWStr)]out string id);
}
[ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("5CDF2C82-841E-4546-9722-0CF74078229A")]
interface IVolume {
    void RegisterControlChangeNotify(IntPtr notify);
    void UnregisterControlChangeNotify(IntPtr notify);
    void GetChannelCount(out uint count);
    void SetMasterVolumeLevel(float db, IntPtr context);
    void SetMasterVolumeLevelScalar(float value, IntPtr context);
    void GetMasterVolumeLevel(out float db);
    void GetMasterVolumeLevelScalar(out float value);
    void SetChannelVolumeLevel(uint channel,float db,IntPtr context);
    void SetChannelVolumeLevelScalar(uint channel,float value,IntPtr context);
    void GetChannelVolumeLevel(uint channel,out float db);
    void GetChannelVolumeLevelScalar(uint channel,out float value);
    void SetMute([MarshalAs(UnmanagedType.Bool)] bool muted,IntPtr context);
    void GetMute([MarshalAs(UnmanagedType.Bool)] out bool muted);
}

partial class Levels {
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
    struct Monitor {
        public IntPtr handle;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst=128)] public string description;
    }
    [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(long pt,uint flags);
    [DllImport("dxva2.dll")] static extern bool GetNumberOfPhysicalMonitorsFromHMONITOR(IntPtr h,out uint count);
    [DllImport("dxva2.dll")] static extern bool GetPhysicalMonitorsFromHMONITOR(IntPtr h,uint n,[Out] Monitor[] list);
    [DllImport("dxva2.dll")] static extern bool DestroyPhysicalMonitors(uint n,[In] Monitor[] list);
    [DllImport("dxva2.dll")] static extern bool GetMonitorBrightness(IntPtr h,out uint min,out uint value,out uint max);
    [DllImport("dxva2.dll")] static extern bool SetMonitorBrightness(IntPtr h,uint value);
    [DllImport("dxva2.dll")] static extern bool GetVCPFeatureAndVCPFeatureReply(IntPtr h,byte code,out uint type,out uint value,out uint max);
    [DllImport("dxva2.dll")] static extern bool SetVCPFeature(IntPtr h,byte code,uint value);
    static void Display(int amount) {
        uint n,min,now,max;
        IntPtr primary=MonitorFromPoint(0,1);
        if(!GetNumberOfPhysicalMonitorsFromHMONITOR(primary,out n)||n!=1)throw new Exception();
        Monitor[] list=new Monitor[n];
        if(!GetPhysicalMonitorsFromHMONITOR(primary,n,list))throw new Exception();
        try {
            IntPtr handle=list[0].handle;
            bool highLevel=GetMonitorBrightness(handle,out min,out now,out max);
            if(!highLevel){
                uint type; min=0;
                if(!GetVCPFeatureAndVCPFeatureReply(handle,0x10,out type,out now,out max))throw new Exception();
            }
            if(max<=min||now<min||now>max)throw new Exception();
            if(amount>=0){
                uint goal=min+(uint)Math.Round(amount*(max-min)/100.0);
                if(now!=goal&&!(highLevel?SetMonitorBrightness(handle,goal):SetVCPFeature(handle,0x10,goal)))throw new Exception();
                now=goal;
            }
            Console.WriteLine("brightness "+Math.Round((now-min)*100.0/(max-min)));
        } finally { DestroyPhysicalMonitors(n,list); }
    }
    static void Output(){
        var devices=(IDevices)new Devices(); IDevice device=null;
        try{
          devices.GetDefaultAudioEndpoint(0,1,out device);
          string id;device.GetId(out id);
          string key=@"HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows\CurrentVersion\MMDevices\Audio\Render\"+id.Substring(id.LastIndexOf('{'))+@"\Properties";
          string name=Convert.ToString(Registry.GetValue(key,"{a45c254e-df1c-4efd-8020-67d146a850e0},14",
              Registry.GetValue(key,"{a45c254e-df1c-4efd-8020-67d146a850e0},2","Saída padrão")));
          int form=Convert.ToInt32(Registry.GetValue(key,"{1da5d803-d492-4edd-8c23-e0c0ffee7f0e},0",0));
          string kind=form==5?"headset":form==3?"phones":"speaker";
          Console.WriteLine(new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(new {name,kind}));
        }finally{
          if(device!=null)Marshal.ReleaseComObject(device);Marshal.ReleaseComObject(devices);
        }
    }
    static string Audio(int amount,bool toggle,bool mic) {
        var devices=(IDevices)new Devices();
        IDevice device=null;
        object endpoint=null;
        try {
            devices.GetDefaultAudioEndpoint(mic?1:0,1,out device);
            var id=typeof(IVolume).GUID;
            device.Activate(ref id,23,IntPtr.Zero,out endpoint);
            var audio=(IVolume)endpoint;
            bool muted;
            audio.GetMute(out muted);
            if(toggle)audio.SetMute(!muted,IntPtr.Zero);
            if(amount>=0)audio.SetMasterVolumeLevelScalar(amount/100f,IntPtr.Zero);
            float value;
            audio.GetMasterVolumeLevelScalar(out value);
            audio.GetMute(out muted);
            return mic?(muted?"true":"false"):"volume "+Math.Round(value*100)+" "+(muted?"1":"0");
        } finally {
            if(endpoint!=null)Marshal.ReleaseComObject(endpoint);
            if(device!=null)Marshal.ReleaseComObject(device);
            Marshal.ReleaseComObject(devices);
        }
    }
    [DllImport("user32.dll", CharSet=CharSet.Unicode)]
    static extern IntPtr SendMessageTimeout(IntPtr h,uint msg,IntPtr wp,string param,uint flags,uint ms,out IntPtr result);
    [DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint flags);
    static bool awake;
    static string Setting(string key,bool toggle,bool inverted, int fallback) {
        using (var prefs=Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize",toggle)){
            if(prefs==null)return "null";
            if(toggle){
                int value=(int)prefs.GetValue(key,fallback);
                prefs.SetValue(key,1-value,RegistryValueKind.DWord);
                IntPtr ignored;
                SendMessageTimeout(new IntPtr(0xffff),0x1A,IntPtr.Zero,"ImmersiveColorSet",2,80,out ignored);
            }
            return (((int)prefs.GetValue(key,fallback)==1)^inverted)?"true":"false";
        }
    }
    static void Switches(string action){
        if(action=="awake") {
          if(SetThreadExecutionState(awake?0x80000000u:0x80000003u)!=0)awake=!awake;
        }
        string mic="null";
        try {mic=Audio(-1,action=="mic",true);} catch {}
        string[] values={
          "\"dark\":"+Setting("AppsUseLightTheme",action=="dark",true,1),
          "\"shellDark\":"+Setting("SystemUsesLightTheme",action=="shellDark",true,0),
          "\"transparency\":"+Setting("EnableTransparency",action=="transparency",false,1),
          "\"awake\":"+(awake?"true":"false"),"\"mic\":"+mic};
        Console.WriteLine("{"+String.Join(",",values)+"}");
    }
    [MTAThread] static void Main() {
        Console.OutputEncoding=new System.Text.UTF8Encoding(false);
        string command;
        while((command=Console.ReadLine())!=null){
            if(command.StartsWith("mix ")){
                try { Mix(command.Split(' ')); }catch{ Console.WriteLine("[]"); }
                continue;
            }
            var bits=command.Split(' ');
            int target=-1;
            if(bits.Length>1&&(!Int32.TryParse(bits[1],out target)||target<0||target>100))continue;
            try {
                if(bits[0]=="output")Output();
                else if(bits[0]=="brightness")Display(target);
                else if(bits[0]=="volume"||bits[0]=="mute")Console.WriteLine(Audio(target,bits[0]=="mute",false));
                else Switches(bits[0]);
            } catch {Console.WriteLine(bits[0]+" unavailable");}
        }
    }
}
