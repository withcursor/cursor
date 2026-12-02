export type ImageTool={name:string;versionCommand:string[];packageOrBinary:string;license:string};
export const REQUIRED_IMAGE_TOOLS:ImageTool[]=[
 {name:'go',versionCommand:['go','version'],packageOrBinary:'golang-go',license:'BSD-3-Clause'},
 {name:'rustc',versionCommand:['rustc','--version'],packageOrBinary:'rustc',license:'MIT/Apache-2.0'},
 {name:'cargo',versionCommand:['cargo','--version'],packageOrBinary:'cargo',license:'MIT/Apache-2.0'},
 {name:'java',versionCommand:['java','-version'],packageOrBinary:'openjdk-17-jdk-headless',license:'GPL-2.0+classpath external binary'},
 {name:'ruby',versionCommand:['ruby','--version'],packageOrBinary:'ruby-full',license:'BSD-2-Clause'},
 {name:'docker',versionCommand:['docker','--version'],packageOrBinary:'docker.io',license:'Apache-2.0'},
 {name:'docker compose',versionCommand:['docker','compose','version'],packageOrBinary:'docker-compose-linux- pinned verified binary',license:'Apache-2.0'},
 {name:'kubectl',versionCommand:['kubectl','version','--client'],packageOrBinary:'pinned verified kubectl binary',license:'Apache-2.0'},
 {name:'psql',versionCommand:['psql','--version'],packageOrBinary:'postgresql-client',license:'PostgreSQL'},
 {name:'mysql',versionCommand:['mysql','--version'],packageOrBinary:'default-mysql-client',license:'GPL external binary'},
 {name:'redis-cli',versionCommand:['redis-cli','--version'],packageOrBinary:'redis-tools',license:'BSD-3-Clause'},
 {name:'gh',versionCommand:['gh','--version'],packageOrBinary:'pinned verified GitHub CLI binary',license:'MIT'}
];
export function missingImageTools(dockerfile:string,tools=REQUIRED_IMAGE_TOOLS):string[]{return tools.filter(t=>!dockerfile.includes(t.packageOrBinary.split(' ')[0])&&!dockerfile.includes(t.name)).map(t=>t.name)}
export type NestedContainersPlan={enabled:boolean;daemon:'none'|'sidecar-sysbox';socket:string;socketDir:string;caveats:string[]};
export function nestedContainersPlan(env:Record<string,string|undefined>):NestedContainersPlan{const enabled=env.FLOTILLA_NESTED_CONTAINERS==='1';return{enabled,daemon:enabled?'sidecar-sysbox':'none',socket:'/run/flotilla/docker.sock',socketDir:'/run/flotilla-docker',caveats:['default machines keep --cap-drop ALL; nested containers are off unless FLOTILLA_NESTED_CONTAINERS=1','sidecar-sysbox needs sysbox-runc, cgroup v2, and a supported kernel on the Docker host','Kind/k3s need extra cgroup support inside nested Docker and are not guaranteed','never mount the host /var/run/docker.sock into a thread machine']}}
