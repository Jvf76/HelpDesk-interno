using System.ServiceProcess;
using UaiSuporte.Agent;
namespace UaiSuporte.Service;
static class Program {
 static void Main(){ServiceBase.Run(new CorporateService());}
}
sealed class CorporateService:ServiceBase {
 readonly CancellationTokenSource cancellation=new();
 ServiceRuntime? runtime;
 public CorporateService(){ServiceName="UaiSuporte";CanStop=true;CanShutdown=true;CanHandleSessionChangeEvent=true;AutoLog=false;}
 protected override void OnStart(string[] args){DeviceStore.SecureDirectory(DeviceStore.Root);_=Task.Run(()=>StartAfterUpdate(cancellation.Token));}
 readonly object lifecycle=new();
 async Task StartAfterUpdate(CancellationToken stop){
  try{await AutomaticUpdates.ApplyAtStartup(stop);}
  catch(OperationCanceledException) when(stop.IsCancellationRequested){return;}
  catch(Exception){ServiceRuntime.Log("UPDATE_STARTUP_FAILED");}
  lock(lifecycle){
   if(stop.IsCancellationRequested)return;
   runtime=new();runtime.Start(stop);
  }
  try{AutomaticUpdates.CleanInstalledPackages();}catch(Exception){ServiceRuntime.Log("UPDATE_CLEANUP_DEFERRED");}
  try{await AutomaticUpdates.StageLoop(stop);}catch(OperationCanceledException) when(stop.IsCancellationRequested){}
 }
 protected override void OnSessionChange(SessionChangeDescription change){runtime?.SessionChanged();}
 protected override void OnStop(){lock(lifecycle){cancellation.Cancel();runtime?.Dispose();}}
 protected override void OnShutdown()=>OnStop();
}
