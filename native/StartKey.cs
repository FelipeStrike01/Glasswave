using System;
using System.Threading;
using System.Runtime.InteropServices;
using System.Windows.Forms;

// Handle only a tap of the Windows key or Win+S. Forward other chords.
class StartKey {
    delegate IntPtr Callback(int code, IntPtr msg, IntPtr data);
    [DllImport("user32.dll")] static extern IntPtr SetWindowsHookEx(int kind,Callback handler,IntPtr module,uint thread);
    [DllImport("user32.dll")] static extern bool UnhookWindowsHookEx(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr CallNextHookEx(IntPtr h,int code,IntPtr msg,IntPtr data);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("kernel32.dll")] static extern IntPtr GetModuleHandle(string name);
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")] static extern bool PostThreadMessage(uint thread,uint message,IntPtr w,IntPtr l);
    [DllImport("user32.dll")] static extern uint SendInput(uint count,Input[] inputs,int size);
    [StructLayout(LayoutKind.Explicit, Size=40)]
    struct Input {
        [FieldOffset(0)] public uint type;
        [FieldOffset(8)] public ushort vk;
        [FieldOffset(12)] public uint flags;
        [FieldOffset(24)] public UIntPtr tag;
    }
    static uint thread;
    static IntPtr hook;
    static Callback handler=Filter;
    static int candidate;
    static bool search;
    static int masked;
    static bool Down(int key){return GetAsyncKeyState(key)<0;}
    static void Open(string panel){
        try{Console.WriteLine(panel);}catch{Application.ExitThread();}
    }
    static IntPtr Filter(int code,IntPtr msg,IntPtr data){
        if(code>=0 && Marshal.ReadIntPtr(data,16).ToInt64()!=0x475753){
            int key=Marshal.ReadInt32(data);
            bool up=(Marshal.ReadInt32(data,8)&128)!=0;
            if(key==91||key==92){
                if(!up){
                    if(!Down(key))candidate=Down(17)||Down(16)||Down(18)||Down(183-key)?0:key;
                }else if(candidate==key||masked==key){
                    bool openStart=candidate==key;
                    masked=0;
                    candidate=0;
                    // Mask the shell's default action, then deliver the matching release.
                    var marker=new UIntPtr(0x475753);
                    Input[] tap={
                        new Input{type=1,vk=0xe8,tag=marker},
                        new Input{type=1,vk=0xe8,flags=2,tag=marker},
                        new Input{type=1,vk=(ushort)key,flags=3,tag=marker}
                    };
                    if(SendInput(3,tap,40)==3){if(openStart)Open("start");return (IntPtr)1;}
                }
            }else{
                if(key==83 && !up && (candidate!=0||search) && !Down(16)&&!Down(17)&&!Down(18)){
                    if(!search){masked=candidate;Open("search");}
                    search=true;
                    candidate=0;
                    return (IntPtr)1;
                }
                candidate=0;
                if(key==83 && up && search){search=false;return (IntPtr)1;}
            }
        }
        return CallNextHookEx(hook,code,msg,data);
    }
    [STAThread] static int Main(){
        thread=GetCurrentThreadId();
        hook=SetWindowsHookEx(13,handler,GetModuleHandle(null),0);
        if(hook==IntPtr.Zero)return 1;
        try{
            Application.Idle+=Ready;
            Application.Run();
        }finally{UnhookWindowsHookEx(hook);}
        return 0;
    }
    static void Ready(object sender,EventArgs args){
        Application.Idle-=Ready;
        new Thread(delegate(){
            try{while(Console.ReadLine()!=null){}}
            finally{PostThreadMessage(thread,0x12,IntPtr.Zero,IntPtr.Zero);}
        }){IsBackground=true}.Start();
        Console.WriteLine("ready");
    }
}
