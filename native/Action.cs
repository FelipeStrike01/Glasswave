using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Globalization;
using System.Threading;
using System.Text.RegularExpressions;
using System.Windows.Automation;
using System.Web.Script.Serialization;

// Single user-confirmed operation. The caller owns target selection and cancellation.
class ActionInput {
  [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
  [DllImport("user32.dll")]static extern IntPtr WindowFromPoint(Point p);
  [DllImport("user32.dll")]static extern IntPtr GetAncestor(IntPtr h,uint flag);
  [DllImport("user32.dll")]static extern bool GetCursorPos(out Point p);
  [DllImport("user32.dll")]static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll")]static extern short GetAsyncKeyState(int key);
  [DllImport("user32.dll")]static extern uint SendInput(uint n,Input[] input,int size);
  [StructLayout(LayoutKind.Sequential)]public struct Point {public int x,y;}
  [StructLayout(LayoutKind.Explicit,Size=40)]
  struct Input {
    [FieldOffset(0)] public uint kind;
    [FieldOffset(8)] public ushort vk;
    [FieldOffset(10)] public ushort scan;
    [FieldOffset(12)] public uint keyFlags;
    [FieldOffset(20)] public uint mouseFlags;
  }
  public class Job {public bool spotify{get;set;} public bool search{get;set;} public string op{get;set;} public string text{get;set;} public long hwnd{get;set;} public int pid{get;set;} public int x{get;set;} public int y{get;set;}}
  static void Guard(Job j) {
    int pid;var h=GetForegroundWindow();GetWindowThreadProcessId(h,out pid);
    if(pid!=j.pid||h.ToInt64()!=j.hwnd||h==IntPtr.Zero)throw new Exception("A janela de destino mudou.");
    foreach(int vk in new[]{16,17,18,91,92,1,2})if(GetAsyncKeyState(vk)<0)throw new Exception("Solte as teclas e os botões do mouse.");
  }
  static string Fold(string name){
    var text=(name??"").ToLowerInvariant().Normalize(NormalizationForm.FormD);
    var result=new StringBuilder();
    foreach(char c in text)if(Char.IsLetterOrDigit(c))result.Append(c);
    return result.ToString();
  }
  static bool SearchName(string name){
    return Regex.IsMatch(Fold(name), @"^(?:busca|buscar|pesquisa|pesquisar|procurar|search|searchbox|searchfield|searchinput|searchbar|searchspotify|searchtextbox|searchboxinput|oquevocequerescutar|barradepesquisa|campodepesquisa|caixadepesquisa|barradebusca|campodebusca|caixadebusca|oquevocequerouvir|whatdoyouwanttoplay|whatdoyouwanttolistento)(?:dospotify|nospotify|spotify)?$");
  }
  static bool IsSearch(AutomationElement e){
    return SearchName(e.Current.Name)||SearchName(e.Current.HelpText)||SearchName(e.Current.AutomationId)
      ||Regex.IsMatch(Fold(e.Current.Name),@"^(?:buscarpor|pesquisarpor|searchfor|buscarno|pesquisarno)");
  }
  static bool Writable(AutomationElement e){
    if(e==null || e.Current.IsPassword || !e.Current.IsEnabled || e.Current.IsOffscreen)return false;
    object value;
    if(e.TryGetCurrentPattern(ValuePattern.Pattern,out value))return !((ValuePattern)value).Current.IsReadOnly;
    if(e.Current.ControlType==ControlType.Edit)return true;
    return e.Current.ControlType==ControlType.Document && e.Current.HasKeyboardFocus &&
      e.TryGetCurrentPattern(TextPattern.Pattern,out value) &&
      Object.Equals(((TextPattern)value).DocumentRange.GetAttributeValue(TextPattern.IsReadOnlyAttribute),false);
  }
  static object Locate(Job j){
    var root=AutomationElement.FromHandle(new IntPtr(j.hwnd));
    bool search=SearchName(j.text);
    Condition target=search
      ?(Condition)new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Edit)
      :new PropertyCondition(AutomationElement.NameProperty,j.text,PropertyConditionFlags.IgnoreCase);
    var filter=new AndCondition(target,new PropertyCondition(AutomationElement.IsOffscreenProperty,false),new PropertyCondition(AutomationElement.IsEnabledProperty,true));
    for(int attempt=0;attempt<(j.spotify?20:3);attempt++){
      Guard(j);
      var hits=root.FindAll(TreeScope.Descendants,filter);
      AutomationElement best=null;
      foreach(AutomationElement hit in hits){
        if(hit.Current.IsPassword || (search && (!Writable(hit)||!IsSearch(hit))))continue;
        if(best!=null)throw new Exception("Há mais de um controle com esse nome. Posicione o ponteiro e peça “clique aqui”.");
        best=hit;
      }
      if(best!=null){
        System.Windows.Point p;
        if(!best.TryGetClickablePoint(out p)){
          var b=best.Current.BoundingRectangle;
          if(b.IsEmpty || b.Width<2 || b.Height<2)break;
          p=new System.Windows.Point(b.Left+b.Width/2,b.Top+b.Height/2);
          if(!Automation.Compare(AutomationElement.FromPoint(p),best))break;
        }
        return new{x=(int)p.X,y=(int)p.Y};
      }
      Thread.Sleep(j.spotify ? 130 : 70);
    }
    throw new Exception(search ? "Não achei uma busca editável visível. Abra a busca e tente novamente." : "Não encontrei um controle visível com esse nome.");
  }
  static AutomationElement Field(Job j){
    for(int n=0;n<12;n++){
      Guard(j);
      try{
        var field=AutomationElement.FocusedElement;
        if(field!=null && field.Current.IsPassword)throw new Exception("Não digito em campos de senha.");
        if(Writable(field) && field.Current.HasKeyboardFocus && (!j.search||IsSearch(field))){
          var current=field;
          for(int depth=0;depth<64 && current!=null;depth++){
            if(current.Current.NativeWindowHandle!=0){
              var h=new IntPtr(current.Current.NativeWindowHandle);
              if(GetAncestor(h,2).ToInt64()==j.hwnd && Automation.Compare(field,AutomationElement.FocusedElement))return field;
              break;
            }
            current=TreeWalker.RawViewWalker.GetParent(current);
          }
        }
      }catch(ElementNotAvailableException){}
      Thread.Sleep(45);
    }
    throw new Exception(j.search ? "A busca não recebeu o foco. Nada foi digitado." : "Nenhum campo editável em foco. Para buscar, diga “pesquise” e o termo.");
  }
  static object Run(Job j){
    Guard(j);
    if(j.op=="locate")return Locate(j);
    if(j.op=="click"){
      Point p;GetCursorPos(out p);
      if(Math.Abs(p.x-j.x)>2||Math.Abs(p.y-j.y)>2||GetAncestor(WindowFromPoint(p),2).ToInt64()!=j.hwnd)throw new Exception("O ponteiro ou a janela mudou.");
      if(j.search){
        // Check the field again after the animation, in case the layout shifted.
        var hit=AutomationElement.FromPoint(new System.Windows.Point(p.x,p.y));
        bool valid=false;
        for(int i=0;i<5 && hit!=null;i++){
          if(hit.Current.ControlType==ControlType.Edit && Writable(hit) && IsSearch(hit)){valid=true;break;}
          hit=TreeWalker.RawViewWalker.GetParent(hit);
        }
        if(!valid)throw new Exception("A busca mudou de lugar. Tente novamente.");
      }
      Guard(j);
      if(SendInput(2,new[]{new Input{mouseFlags=2},new Input{mouseFlags=4}},40)!=2)throw new Exception("Clique recusado pelo Windows.");
    }else if(j.op=="type"){
      var field=Field(j);
      if(String.IsNullOrWhiteSpace(j.text)||j.text.Length>800||Array.Exists(j.text.ToCharArray(),Char.IsControl))throw new Exception("Digite uma linha de até 800 caracteres.");
      if(j.search && j.spotify){
        // Ctrl+A selects the old query in the verified edit field only.
        Guard(j);
        var select=new[]{new Input{kind=1,vk=17},new Input{kind=1,vk=65},new Input{kind=1,vk=65,keyFlags=2},new Input{kind=1,vk=17,keyFlags=2}};
        if(SendInput(4,select,40)!=4)throw new Exception("O Windows não selecionou a busca.");
        Thread.Sleep(45);
        if(!Automation.Compare(field,Field(j)))throw new Exception("O campo de busca mudou.");
      }
      var data=new Input[j.text.Length*2];
      for(int i=0;i<j.text.Length;i++){
        data[i*2]=new Input{kind=1,scan=j.text[i],keyFlags=4};
        data[i*2+1]=new Input{kind=1,scan=j.text[i],keyFlags=6};
      }
      Guard(j);
      if(SendInput((uint)data.Length,data,40)!=data.Length)throw new Exception("O Windows não aceitou todo o texto.");
      if(j.search && j.spotify){
        for(int n=0;n<15;n++){
          Guard(j);
          object value;
          if(field.TryGetCurrentPattern(ValuePattern.Pattern,out value) && ((ValuePattern)value).Current.Value==j.text)
            return new{ok=true};
          Thread.Sleep(60);
        }
        throw new Exception("Confira a busca do Spotify. Não consegui verificar o texto inserido.");
      }
    }else throw new Exception("Ação inválida.");
    return new{ok=true};
  }
  [STAThread]static void Main(){
    Console.InputEncoding=Console.OutputEncoding=new UTF8Encoding(false);
    var json=new JavaScriptSerializer();
    try{SetThreadDpiAwarenessContext(new IntPtr(-4));Console.WriteLine(json.Serialize(Run(json.Deserialize<Job>(Console.ReadLine()))));}
    catch(Exception e){Console.WriteLine(json.Serialize(new{error=e.Message}));}
  }
}
