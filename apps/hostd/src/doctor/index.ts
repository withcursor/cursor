export type DoctorCheck={id:'tailscale'|'tailnet-serve'|'public-bind'|'ssh'|'hostd';state:'pass'|'warn'|'fail'|'unknown';message:string};
export type DoctorReport={checks:DoctorCheck[];ok:boolean};
export type DoctorInput={tailscaleInstalled:boolean;tailscaleStatus?:string;serveConfig?:string;uiBind?:string;sshReachable?:boolean;hostdHealthy?:boolean};
export function doctorReport(input:DoctorInput):DoctorReport{
 const checks:DoctorCheck[]=[];
 checks.push({id:'tailscale',state:input.tailscaleInstalled?'pass':'warn',message:input.tailscaleInstalled?'Tailscale command detected':'Tailscale not installed; plain SSH remains available'});
 const ts=input.tailscaleStatus??'';checks.push({id:'tailnet-serve',state:!input.tailscaleInstalled?'unknown':/Serve/i.test(ts)||input.serveConfig?'pass':'warn',message:!input.tailscaleInstalled?'Tailscale status unknown':input.serveConfig?'tailnet serve configured':'tailnet serve not detected'});
 const bind=input.uiBind??'127.0.0.1';checks.push({id:'public-bind',state:bind==='0.0.0.0'||bind==='::'?'fail':'pass',message:bind==='0.0.0.0'||bind==='::'?`UI binds publicly on ${bind}; prefer tailnet serve`:`UI bind is ${bind}`});
 checks.push({id:'ssh',state:input.sshReachable===true?'pass':input.sshReachable===false?'warn':'unknown',message:input.sshReachable===true?'SSH reachable':input.sshReachable===false?'SSH not reachable':'SSH reachability not probed'});
 checks.push({id:'hostd',state:input.hostdHealthy===true?'pass':input.hostdHealthy===false?'fail':'unknown',message:input.hostdHealthy===true?'hostd healthy':input.hostdHealthy===false?'hostd unhealthy':'hostd health unknown'});
 return{checks,ok:!checks.some(x=>x.state==='fail')};
}
export function renderDoctor(report:DoctorReport):string{return report.checks.map(x=>`${x.state.toUpperCase().padEnd(7)} ${x.id}: ${x.message}`).join('\n')}
export type ShellResolution={argv:string[];transport:string};
export function computerShellCommand(input:{backend:string;computerId:string;command?:string[]}):ShellResolution{
 const shell=input.command??['sh'];
 if(input.backend==='lima')return{transport:'lima',argv:['limactl','shell',input.computerId,'--',...shell]};
 return{transport:'docker-exec',argv:['docker','exec','-it',input.computerId,...shell]};
}
