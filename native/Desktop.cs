using System;
using System.IO;
using System.Drawing;
using System.Diagnostics;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

class Desktop {
    delegate bool Callback(IntPtr h,IntPtr data);
    [DllImport("user32.dll")]static extern bool EnumWindows(Callback callback,IntPtr data);
    [DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")]static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")]static extern IntPtr GetWindow(IntPtr h,int flag);
    [DllImport("user32.dll")]static extern int GetWindowLong(IntPtr h,int flag);
    [DllImport("user32.dll")]static extern int GetWindowThreadProcessId(IntPtr h,out int pid);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr h,StringBuilder s,int size);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr h,StringBuilder s,int size);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern IntPtr FindWindow(string name,string text);
    [DllImport("user32.dll")]static extern bool ShowWindow(IntPtr h,int command);
    [DllImport("user32.dll")]static extern bool GetWindowRect(IntPtr h,out RectangleNative bounds);
    [DllImport("user32.dll")]static extern bool IsZoomed(IntPtr h);
    [DllImport("dwmapi.dll",EntryPoint="DwmGetWindowAttribute")]
    static extern int FrameBounds(IntPtr h,int attr,out RectangleNative rect,int size);
    [DllImport("user32.dll")]static extern bool SetProcessDPIAware();
    [DllImport("dwmapi.dll")]static extern int DwmGetWindowAttribute(IntPtr h,int attr,out int result,int size);
    [DllImport("user32.dll")]static extern IntPtr SendMessageTimeout(IntPtr h,uint msg,IntPtr wp,IntPtr lp,uint flags,uint ms,out IntPtr result);
    struct RectangleNative { public int x,y,right,bottom; }
    [DllImport("shell32.dll",CharSet=CharSet.Unicode)]
    static extern int SHDefExtractIcon(string file,int index,uint flags,out IntPtr large,IntPtr small,uint size);
    [DllImport("user32.dll")]static extern bool DestroyIcon(IntPtr icon);
    // Request a large representation before using the window's title-bar icon.
    static string LargeIcon(string file) {
        if(String.IsNullOrEmpty(file))return null;
        var name=Path.GetFileNameWithoutExtension(file).ToLowerInvariant();
        if(name=="applicationframehost")return null;
        var root=Path.GetDirectoryName(file);
        var resource=Path.Combine(root,"resources","icon-"+name+".ico");
        if(File.Exists(resource))file=resource;
        else if(name=="steamwebhelper"){
            var client=Path.GetFullPath(Path.Combine(root,@"..\..\..\steam.exe"));
            if(File.Exists(client))file=client;
        }else if(file.IndexOf(@"\WindowsApps\",StringComparison.OrdinalIgnoreCase)>=0)return null;
        IntPtr icon;
        if(SHDefExtractIcon(file,0,0,out icon,IntPtr.Zero,128)!=0||icon==IntPtr.Zero)return null;
        try{return Png(icon);}finally{DestroyIcon(icon);}
    }
    static string IconFor(IntPtr h) {
        IntPtr icon;
        SendMessageTimeout(h,0x7f,new IntPtr(1),IntPtr.Zero,2,32,out icon);
        if(icon==IntPtr.Zero)return null;
        return Png(icon);
    }
    static string Png(IntPtr icon){
        using (var i=Icon.FromHandle(icon))
        using (var b=i.ToBitmap())
        using (var data=new MemoryStream()){
            b.Save(data,System.Drawing.Imaging.ImageFormat.Png);
            return "data:image/png;base64,"+Convert.ToBase64String(data.ToArray());
        }
    }
    static HashSet<long> known=new HashSet<long>();
    static Dictionary<int,string> paths=new Dictionary<int,string>();
    static void Windows(int owner){
        var active=GetForegroundWindow();
        var apps=new List<object>();
        var ids=new HashSet<long>();
        var current=new Dictionary<int,string>();

        EnumWindows(delegate(IntPtr h,IntPtr unused){
            if(!IsWindowVisible(h))return true;
            int pid,cloak;
            GetWindowThreadProcessId(h,out pid);
            if(pid==owner || pid==0)return true;
            int style=GetWindowLong(h,-20);
            if((style&0x40000)==0 && ((style&0x8000080)!=0 || GetWindow(h,4)!=IntPtr.Zero))return true;
            if(DwmGetWindowAttribute(h,14,out cloak,4)==0 && cloak!=0)return true;
            var s=new StringBuilder(512);
            if(GetWindowText(h,s,512)==0)return true;
            string title=s.ToString();
            GetClassName(h,s,512);
            string cls=s.ToString();
            if(cls=="Progman"||cls=="WorkerW"||cls=="Shell_TrayWnd"||cls=="Windows.UI.Core.CoreWindow")return true;
            string file;
            if(!paths.TryGetValue(pid,out file)){
                try {using(var p=Process.GetProcessById(pid)){file=p.MainModule.FileName;}}
                catch {file="";}
            }
            current[pid]=file;
            string icon=null;
            if(!known.Contains(h.ToInt64())){
              try {icon=LargeIcon(file);}catch {}
              if(icon==null)try {icon=IconFor(h);}catch {}
            }
            ids.Add(h.ToInt64());
            bool min=IsIconic(h);
            int[] frame=null;
            RectangleNative r;
            // Extended frame bounds exclude the invisible resize border of a maximized window.
            if(!min && (FrameBounds(h,9,out r,16)==0 || GetWindowRect(h,out r)))
                frame=new int[]{r.x,r.y,r.right,r.bottom};
            apps.Add(new {id=h.ToInt64(),pid,file,title,icon,min,frame,max=!min&&IsZoomed(h),active=h==active});
            return true;
        },IntPtr.Zero);
        paths=current;known=ids;
        Console.WriteLine(new JavaScriptSerializer{MaxJsonLength=16777216}.Serialize(new {apps}));
    }
    // The parent renews a short lease only while the dock responds.
    // EOF, parent exit and a missed heartbeat all take the restore path.
    [DllImport("user32.dll")]static extern bool SystemParametersInfo(uint action,uint param,ref RectangleNative rect,uint flags);
    [DllImport("user32.dll")]static extern int GetSystemMetrics(int key);
    static bool Area(out RectangleNative r){
        r=new RectangleNative();
        return SystemParametersInfo(48,0,ref r,0);
    }
    // Change only the edge reserved for the primary taskbar, without persisting SPI settings.
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr z,int x,int y,int w,int height,uint flags);
    static void FitMaximized(RectangleNative from,RectangleNative to,RectangleNative full){
        // Preserve invisible DWM borders, focus, z-order and normal restore bounds.
        EnumWindows(delegate(IntPtr h, IntPtr unused){
            RectangleNative r,frame;
            int cloak;
            if(!IsWindowVisible(h)||!IsZoomed(h)||IsIconic(h)||!GetWindowRect(h,out r)
               ||FrameBounds(h,9,out frame,16)!=0 || DwmGetWindowAttribute(h,14,out cloak,4)==0&&cloak!=0)return true;
            if(Math.Abs(frame.x-from.x)>4||Math.Abs(frame.y-from.y)>4||
               Math.Abs(frame.right-from.right)>4||(Math.Abs(frame.bottom-from.bottom)>4 && Math.Abs(frame.bottom-full.bottom)>4))return true;
            int x=r.x+to.x-frame.x,y=r.y+to.y-frame.y;
            SetWindowPos(h,IntPtr.Zero,x,y,r.right+to.right-frame.right-x,r.bottom+to.bottom-frame.bottom-y,0x4014);
            return true;
        },IntPtr.Zero);
    }
    static void Guard(){
        RectangleNative saved,applied=new RectangleNative(),trayRect;
        bool captured=Area(out saved),changed=false;
        int width=GetSystemMetrics(0),height=GetSystemMetrics(1);
        var initial=FindWindow("Shell_TrayWnd",null);
        bool reserve=captured && initial!=IntPtr.Zero && GetWindowRect(initial,out trayRect);
        if(reserve){
            GetWindowRect(initial,out trayRect);
            applied=saved;
            if(trayRect.right-trayRect.x>trayRect.bottom-trayRect.y){
               if(Math.Abs(trayRect.y-saved.bottom)<=3) applied.bottom=height;
               else if(Math.Abs(trayRect.bottom-saved.y)<=3)applied.y=0;
            }else{
               if(Math.Abs(trayRect.x-saved.right)<=3)applied.right=width;
               else if(Math.Abs(trayRect.right-saved.x)<=3)applied.x=0;
            }
        }

        RectangleNative owned=saved;
        IntPtr hidden=IntPtr.Zero;
        bool restoreRequested=false;
        DateTime revealUntil=DateTime.MinValue;
        try {
            while(true){
                var pending=Task.Factory.StartNew(()=>Console.ReadLine());
                if(!pending.Wait(5500)||pending.Result==null)break;
                int pixels=0;
                string line=pending.Result;
                if(line=="restore"){restoreRequested=true;break;}
                if(line=="tray"){
                    var shell=FindWindow("Shell_TrayWnd",null);
                    if(shell==IntPtr.Zero)break;
                    ShowWindow(shell,4);
                    revealUntil=DateTime.UtcNow.AddSeconds(9);
                    continue;
                }
                if(DateTime.UtcNow<revealUntil)continue;
                if(line!="keep" && (!line.StartsWith("keep ") ||
                   !Int32.TryParse(line.Substring(5),out pixels) || pixels<0 || pixels>height/2))break;
                var target=applied;
                target.bottom=Math.Min(applied.bottom,height-pixels);
                IntPtr tray=FindWindow("Shell_TrayWnd",null);
                if(tray==IntPtr.Zero)break;
                if(IsWindowVisible(tray)){hidden=tray;ShowWindow(tray,0);}
                if(IsWindowVisible(tray))break;
                RectangleNative now;
                if(reserve && Area(out now) && !now.Equals(target)
                   && (now.Equals(saved) || now.Equals(owned) || now.Equals(applied))
                   && GetSystemMetrics(0)==width && GetSystemMetrics(1)==height){
                   if(SystemParametersInfo(47,0,ref target,0)){
                       changed=true;
                       owned=target;
                       FitMaximized(now,target,applied);
                   }
                }
                Console.WriteLine("ok");
            }
        }finally{
            RectangleNative current;
            if(changed && Area(out current) && current.Equals(owned)
               && GetSystemMetrics(0)==width && GetSystemMetrics(1)==height)
                {SystemParametersInfo(47,0,ref saved,2);FitMaximized(owned,saved,applied);}
            var tray=FindWindow("Shell_TrayWnd",null);
            if(tray!=IntPtr.Zero && (hidden==tray || restoreRequested) && !IsWindowVisible(tray))
                ShowWindow(tray,4);
        }
    }
    static void Main(string[] args){
        SetProcessDPIAware();
        Console.OutputEncoding=new UTF8Encoding(false);
        if(args[0]=="wallpaper"){
            foreach(string name in new[]{"wallpaper64","wallpaper32"}){
                foreach(var process in Process.GetProcessesByName(name)){
                    using(process){
                        try {
                            var folder=Path.GetDirectoryName(process.MainModule.FileName);
                            if(File.Exists(Path.Combine(folder,"config.json"))){
                                Console.WriteLine(folder);
                                return;
                            }
                        }catch(System.ComponentModel.Win32Exception){}
                         catch(InvalidOperationException){}
                    }
                }
            }
            return;
        }
        if(args[0]=="guard"){Guard();return;}
        int owner=Int32.Parse(args[0]);
        while(Console.ReadLine()!=null)Windows(owner);
    }
}
