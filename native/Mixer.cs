using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;

// COM slots follow audiopolicy.h and audioclient.h. Only called methods need parameter metadata.
[ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F")]
interface ISessions {
    void GetAudioSessionControl();
    void GetSimpleAudioVolume();
    void GetSessionEnumerator(out IEnumeration sessions);
}
[ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8")]
interface IEnumeration {
    void GetCount(out int count);
    void GetSession(int index,[MarshalAs(UnmanagedType.IUnknown)]out object session);
}
[ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D")]
interface ISession {
    void GetState(out int state);
    void GetName();void SetName();void GetIcon();void SetIcon();
    void GetGroup();void SetGroup();void Register();void Unregister();
    void GetSessionIdentifier();void GetSessionInstanceIdentifier();
    void GetProcessId(out int pid);
}
[ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8")]
interface ISimpleVolume {
    void SetMasterVolume(float value,IntPtr context);
    void GetMasterVolume(out float value);
    void SetMute([MarshalAs(UnmanagedType.Bool)]bool muted,IntPtr context);
    void GetMute([MarshalAs(UnmanagedType.Bool)]out bool muted);
}

partial class Levels {
    static readonly Dictionary<string,int> ids=new Dictionary<string,int>(StringComparer.OrdinalIgnoreCase);
    static void Mix(string[] cmd){
        int id,value;
        if(cmd.Length!=3||!int.TryParse(cmd[1],out id)||!int.TryParse(cmd[2],out value)||value< -3||value>100)throw new ArgumentException();
        var list=new List<object>();
        var devices=(IDevices)new Devices();
        IDevice device=null;
        object endpoint=null,manager=null;
        IEnumeration sessions=null;
        try{
            devices.GetDefaultAudioEndpoint(0,1,out device);
            Guid iid=typeof(IVolume).GUID;
            device.Activate(ref iid,23,IntPtr.Zero,out endpoint);
            var master=(IVolume)endpoint;
            bool mute;
            float level;
            if(id==0){
                if(value>=0)master.SetMasterVolumeLevelScalar(value/100f,IntPtr.Zero);
                if(value==-2||value==-3)master.SetMute(value==-2,IntPtr.Zero);
            }
            master.GetMute(out mute);
            master.GetMasterVolumeLevelScalar(out level);
            list.Add(new {id=0,name="Saída principal",mute,level=Math.Round(level*100)});
            iid=typeof(ISessions).GUID;
            device.Activate(ref iid,23,IntPtr.Zero,out manager);
            ((ISessions)manager).GetSessionEnumerator(out sessions);
            int count;
            sessions.GetCount(out count);
            var seen=new HashSet<int>();
            for(int i=0;i<count;i++){
                object session=null;
                try{
                    sessions.GetSession(i,out session);
                    var control=(ISession)session;
                    int pid,state;
                    control.GetState(out state);
                    if(state==2)continue;
                    control.GetProcessId(out pid);
                    string name="Sons do Windows";
                    if(pid!=0)using(var process=Process.GetProcessById(pid))name=process.ProcessName;
                    int key;
                    if(!ids.TryGetValue(name,out key))ids[name]=key=ids.Count+1;
                    var volume=(ISimpleVolume)session;
                    if(id==key){
                        if(value>=0)volume.SetMasterVolume(value/100f,IntPtr.Zero);
                        if(value==-2||value==-3)volume.SetMute(value==-2,IntPtr.Zero);
                    }
                    if(!seen.Add(key))continue;
                    volume.GetMute(out mute);
                    volume.GetMasterVolume(out level);
                    list.Add(new {id=key,name,mute,level=Math.Round(level*100)});
                }catch(Exception){}finally{if(session!=null)Marshal.ReleaseComObject(session);}
            }
            Console.WriteLine(new JavaScriptSerializer().Serialize(list));
        }finally{
            if(sessions!=null)Marshal.ReleaseComObject(sessions);
            if(manager!=null)Marshal.ReleaseComObject(manager);
            if(endpoint!=null)Marshal.ReleaseComObject(endpoint);
            if(device!=null)Marshal.ReleaseComObject(device);
            Marshal.ReleaseComObject(devices);
        }
    }
}
