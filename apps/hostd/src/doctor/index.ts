export type HostNestedCapability={ok:true;runtime:'sysbox-runc';kernel:string;cgroupVersion:'v2'}|{ok:false;reason:'no-sysbox'|'no-shiftfs'|'cgroup-v1'|'kernel-too-old'|'docker-unreachable';detail?:string};
export type NestedProbeInput={dockerReachable:boolean;dockerRuntimes:string[];kernelRelease:string;cgroupVersion:'v1'|'v2'|'unknown';shiftfs?:boolean;minimumKernel?:[major:number,minor:number]};
export type DoctorCheck={id:'tailscale'|'tailnet-serve'|'public-bind'|'ssh'|'hostd'|'nested-containers';state:'pass'|'warn'|'fail'|'unknown';message:string};
export type DoctorReport={checks:DoctorCheck[];ok:boolean};
export type DoctorInput={tailscaleInstalled:boolean;tailscaleStatus?:string;serveConfig?:string;uiBind?:string;sshReachable?:boolean;hostdHealthy?:boolean;nested?:HostNestedCapability};

function kernelTuple(release:string):[number,number]{const m=release.match(/^(\d+)\.(\d+)/);return m?[Number(m[1]),Number(m[2])]:[0,0]}
export function probeNestedCapability(input:NestedProbeInput):HostNestedCapability{
 if(!input.dockerReachable)return{ok:false,reason:'docker-unreachable',detail:'Docker is not reachable on this host'};
 if(!input.dockerRuntimes.includes('sysbox-runc'))return{ok:false,reason:'no-sysbox',detail:'sysbox-runc is not registered with Docker'};
 if(input.cgroupVersion!=='v2')return{ok:false,reason:'cgroup-v1',detail:`cgroup version is ${input.cgroupVersion}`};
 const minimum=input.minimumKernel??[5,4];const got=kernelTuple(input.kernelRelease);
 if(got[0]<minimum[0]||(got[0]===minimum[0]&&got[1]<minimum[1]))return{ok:false,reason:'kernel-too-old',detail:`kernel ${input.kernelRelease} is older than ${minimum.join('.')}`};
 if(got[0]===5&&got[1]<12&&input.shiftfs!==true)return{ok:false,reason:'no-shiftfs',detail:`kernel ${input.kernelRelease} requires shiftfs support`};
 return{ok:true,runtime:'sysbox-runc',kernel:input.kernelRelease,cgroupVersion:'v2'};
}
function nestedFix(cap:HostNestedCapability):string{
 if(cap.ok)return`nested containers available through ${cap.runtime}`;
 if(cap.reason==='no-sysbox')return'nested containers unavailable: install sysbox and register sysbox-runc with Docker, then restart Docker';
 if(cap.reason==='no-shiftfs')return'nested containers unavailable: kernel 5.4-5.11 needs shiftfs support; use kernel 5.12+ or enable shiftfs on the Docker host';
 if(cap.reason==='cgroup-v1')return'nested containers unavailable: boot the Docker host with cgroup v2';
 if(cap.reason==='kernel-too-old')return`nested containers unavailable: upgrade the Docker host kernel (${cap.detail??'kernel too old'})`;
 return'nested containers unavailable: start Docker and ensure the host Docker API is reachable';
}

export function doctorReport(input:DoctorInput):DoctorReport{
 const checks:DoctorCheck[]=[];
 checks.push({id:'tailscale',state:input.tailscaleInstalled?'pass':'warn',message:input.tailscaleInstalled?'Tailscale command detected':'Tailscale not installed; plain SSH remains available'});
 const ts=input.tailscaleStatus??'';checks.push({id:'tailnet-serve',state:!input.tailscaleInstalled?'unknown':/Serve/i.test(ts)||input.serveConfig?'pass':'warn',message:!input.tailscaleInstalled?'Tailscale status unknown':input.serveConfig?'tailnet serve configured':'tailnet serve not detected'});
 const bind=input.uiBind??'127.0.0.1';checks.push({id:'public-bind',state:bind==='0.0.0.0'||bind==='::'?'fail':'pass',message:bind==='0.0.0.0'||bind==='::'?`UI binds publicly on ${bind}; prefer tailnet serve`:`UI bind is ${bind}`});
 checks.push({id:'ssh',state:input.sshReachable===true?'pass':input.sshReachable===false?'warn':'unknown',message:input.sshReachable===true?'SSH reachable':input.sshReachable===false?'SSH not reachable':'SSH reachability not probed'});
 checks.push({id:'hostd',state:input.hostdHealthy===true?'pass':input.hostdHealthy===false?'fail':'unknown',message:input.hostdHealthy===true?'hostd healthy':input.hostdHealthy===false?'hostd unhealthy':'hostd health unknown'});
 if(input.nested)checks.push({id:'nested-containers',state:input.nested.ok?'pass':'warn',message:nestedFix(input.nested)});
 return{checks,ok:!checks.some(x=>x.state==='fail')};
}
export function renderDoctor(report:DoctorReport):string{return report.checks.map(x=>`${x.state.toUpperCase().padEnd(7)} ${x.id}: ${x.message}`).join('\n')}
export type ShellResolution={argv:string[];transport:string};
export function computerShellCommand(input:{backend:string;computerId:string;command?:string[]}):ShellResolution{
 const shell=input.command??['sh'];
 if(input.backend==='lima')return{transport:'lima',argv:['limactl','shell',input.computerId,'--',...shell]};
 return{transport:'docker-exec',argv:['docker','exec','-it',input.computerId,...shell]};
}
