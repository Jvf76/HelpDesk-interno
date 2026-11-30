using System.Runtime.InteropServices;
using System.Text;
namespace UaiSuporte.Agent;
// Called only by the process in the user's session, never by the session-0 service.
static class InteractiveDesktop {
 [DllImport("user32.dll",SetLastError=true)]static extern IntPtr OpenInputDesktop(uint flags,bool inherit,uint access);
 [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)]static extern bool GetUserObjectInformation(IntPtr handle,int index,StringBuilder text,uint length,out uint needed);
 [DllImport("user32.dll")]static extern bool CloseDesktop(IntPtr desktop);
 public static bool Available() => Status() == "DEFAULT";
 internal static string Status() {
  var desktop=OpenInputDesktop(0,false,1);
  if(desktop==IntPtr.Zero)
   return Marshal.GetLastWin32Error()==5 ? "INPUT_DESKTOP_ACCESS_DENIED" : "INPUT_DESKTOP_OPEN_FAILED";
  try {
   var name=new StringBuilder(256);
   if(!GetUserObjectInformation(desktop,2,name,512,out _))return "INPUT_DESKTOP_QUERY_FAILED";
   return name.ToString().Equals("Default",StringComparison.OrdinalIgnoreCase) ? "DEFAULT" : "INPUT_DESKTOP_CHANGED";
  } finally { CloseDesktop(desktop); }
 }
}
