using System;
using System.IO;
using System.Text;
using System.Drawing;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using Accessibility;

// Read the shell's own AppsFolder, including Store apps, without parsing commands.
class Panels {
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]
    static extern IntPtr FindWindowEx(IntPtr parent,IntPtr after,string cls,string title);
    [DllImport("oleacc.dll")]
    static extern int AccessibleObjectFromWindow(IntPtr hwnd,uint obj,ref Guid id,[MarshalAs(UnmanagedType.Interface)] out IAccessible o);
    [DllImport("shell32.dll",CharSet=CharSet.Unicode)]
    static extern int SHCreateItemFromParsingName(string file,IntPtr ctx,ref Guid id,[MarshalAs(UnmanagedType.Interface)] out IImageFactory factory);
    [DllImport("gdi32.dll")]static extern bool DeleteObject(IntPtr obj);
    [ComImport,Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IImageFactory {
        [PreserveSig] int GetImage(Size size,uint flags,out IntPtr bitmap);
    }
    static string Icon(string path){
        var id=typeof(IImageFactory).GUID;
        IImageFactory image;
        if(SHCreateItemFromParsingName(Path.IsPathRooted(path)?path:@"shell:AppsFolder\"+path,IntPtr.Zero,ref id,out image)!=0)return null;
        var h=IntPtr.Zero;
        try{
            if(image.GetImage(new Size(64,64),4,out h)!=0||h==IntPtr.Zero)return null;
            using(var b=Image.FromHbitmap(h))
            using(var data=new MemoryStream()){
                // Keep the alpha channel in Shell's 32-bit icon bitmaps.
                var rect=new Rectangle(0,0,b.Width,b.Height);
                var bits=b.LockBits(rect,System.Drawing.Imaging.ImageLockMode.ReadOnly,b.PixelFormat);
                try{
                    if(Image.GetPixelFormatSize(b.PixelFormat)==32){
                        using(var rgba=new Bitmap(b.Width,b.Height,bits.Stride,System.Drawing.Imaging.PixelFormat.Format32bppPArgb,bits.Scan0))
                            rgba.Save(data,System.Drawing.Imaging.ImageFormat.Png);
                    }
                }finally{b.UnlockBits(bits);}
                if(data.Length==0)b.Save(data,System.Drawing.Imaging.ImageFormat.Png);
                return "data:image/png;base64,"+Convert.ToBase64String(data.ToArray());
            }
        }finally{if(h!=IntPtr.Zero)DeleteObject(h);Marshal.ReleaseComObject(image);}
    }
    static JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=16777216};
    static void Apps(bool launch){
        var target=launch?json.Deserialize<string>(Console.ReadLine()):null;
        dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application"));
        dynamic folder=shell.NameSpace("shell:AppsFolder");
        var items=new List<object>();
        var paths=new List<string>();
        foreach(dynamic item in folder.Items()){
            try{
                string name=item.Name;
                string key=item.Path;
                if(String.IsNullOrWhiteSpace(key)||String.IsNullOrWhiteSpace(name))continue;
                if(launch){
                    if(key!=target)continue;
                    item.InvokeVerb();
                    return;
                }
                string appId=null;
                try{appId=item.ExtendedProperty("System.AppUserModel.ID") as string;}catch{}
                items.Add(new {name,key,appId});
                paths.Add(key);
            }catch(COMException){}
        }
        if(launch)throw new InvalidOperationException();
        Console.WriteLine(json.Serialize(items));
        string line=Console.ReadLine();
        if(line==null)return;
        foreach(int index in json.Deserialize<int[]>(line)){
            try{
                string image=Icon(paths[index]);
                if(image!=null)Console.WriteLine(json.Serialize(new {index,image}));
            }catch(Exception){}
        }
    }
    static void Tray(){
        var panel=FindWindowEx(IntPtr.Zero,IntPtr.Zero,"NotifyIconOverflowWindow",null);
        if(panel==IntPtr.Zero)return;
        var bar=FindWindowEx(panel,IntPtr.Zero,"ToolbarWindow32",null);
        if(bar==IntPtr.Zero)return;
        Guid id=typeof(IAccessible).GUID;
        IAccessible buttons;
        if(AccessibleObjectFromWindow(bar,0xfffffffc,ref id,out buttons)!=0)return;
        var entries=new List<object>();
        var names=new Dictionary<int,string>();
        for(int n=1;n<=Math.Min(buttons.accChildCount,128);n++){
            try{
                string name=buttons.get_accName(n);
                if(String.IsNullOrWhiteSpace(name)||Convert.ToInt32(buttons.get_accRole(n))!=43)continue;
                names[n]=name;
                entries.Add(new {id=n,name=name.Split('\r','\n')[0]});
            }catch(COMException){}
        }
        Console.WriteLine(json.Serialize(entries));
        int index;
        if(Int32.TryParse(Console.ReadLine(),out index)&&names.ContainsKey(index)&&
           names[index]==buttons.get_accName(index))buttons.accDoDefaultAction(index);
    }
    // Only registered local executables, never command strings or arguments.
    static void Discover(){
        var apps=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        var steam=new List<string>();
        foreach(var view in new[]{Microsoft.Win32.RegistryView.Registry64,Microsoft.Win32.RegistryView.Registry32})
        foreach(var hive in new[]{Microsoft.Win32.RegistryHive.CurrentUser,Microsoft.Win32.RegistryHive.LocalMachine}){
            using(var root=Microsoft.Win32.RegistryKey.OpenBaseKey(hive,view)){
                using(var key=root.OpenSubKey(@"SOFTWARE\Valve\Steam")){
                    if(key!=null)foreach(var value in new[]{"SteamPath","InstallPath"}){
                        var path=key.GetValue(value) as string;
                        if(!String.IsNullOrEmpty(path))steam.Add(path);
                    }
                }
                using(var keys=root.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths")){
                    if(keys==null)continue;
                    foreach(var name in keys.GetSubKeyNames()){
                        try{
                            using(var key=keys.OpenSubKey(name)){
                                var path=(key.GetValue(null) as string ?? "").Trim('"');
                                if(!name.EndsWith(".exe",StringComparison.OrdinalIgnoreCase) ||
                                   path.Length<4 || path[1]!=':' || path[2]!='\\' ||
                                   !String.Equals(Path.GetFileName(path),name,StringComparison.OrdinalIgnoreCase) ||
                                   !File.Exists(path))continue;
                                var label=System.Diagnostics.FileVersionInfo.GetVersionInfo(path).FileDescription;
                                apps[path]=String.IsNullOrWhiteSpace(label)?Path.GetFileNameWithoutExtension(name):label;
                            }
                        }catch(Exception){}
                    }
                }
            }
        }
        Console.WriteLine(json.Serialize(new {apps,steam}));
    }
    [STAThread] static int Main(string[] args){
        Console.InputEncoding=Console.OutputEncoding=new UTF8Encoding(false);
        try{
            if(args[0]=="apps"||args[0]=="launch")Apps(args[0]=="launch");
            if(args[0]=="tray")Tray();
            if(args[0]=="discover")Discover();
            return 0;
        }catch(Exception){return 1;}
    }
}
