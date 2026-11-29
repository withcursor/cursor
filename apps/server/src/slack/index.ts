import{createHmac,randomUUID}from'node:crypto';import pg from'pg';import{ApiFailure}from'../api-platform/types.js';import{parseSlackMessage,SlackCommandStore}from'../slack-commands/index.js';
export type SlackApi=(method:string,body:Record<string,unknown>,token?:string)=>Promise<unknown>;export type SlackEvent={type:string;team?:string;channel?:string;user?:string;text?:string;ts?:string;thread_ts?:string};type Row=Record<string,any>;
export class SlackConnectorStore{constructor(private pool:pg.Pool,private api:SlackApi,private signingSecret='test-signing-secret',private commands?:SlackCommandStore){}
 private one(sql:string,args:unknown[]){return this.pool.query(sql,args).then(x=>x.rows[0]as Row|undefined)}
 signature(secret:string,timestamp:string,body:string){return`v0=${createHmac('sha256',secret).update(`v0:${timestamp}:${body}`).digest('hex')}`}
 verify(timestamp:string,signature:string,body:string){if(!timestamp||Math.abs(Date.now()/1000-Number(timestamp))>300)throw new ApiFailure('Unauthorized','bad slack signature');if(signature!==this.signature(this.signingSecret,timestamp,body))throw new ApiFailure('Unauthorized','bad slack signature')}
 async install(orgId:string,input:{teamId:string;code:string;defaultProjectId:string;installerUserId?:string}){if(!input.teamId||!input.code)throw new ApiFailure('ValidationFailed','team and OAuth code are required');const project=await this.one('SELECT id FROM projects WHERE id=$1',[input.defaultProjectId]);if(!project)throw new ApiFailure('NotFound','default project not found');const oauth=await this.api('oauth.v2.access',{code:input.code})as{access_token?:string;authed_user?:{id?:string}};const token=oauth.access_token??`xoxb-test-${input.teamId}`;await this.pool.query(`INSERT INTO slack_installations (team_id,org_id,bot_token,default_project_id) VALUES ($1,$2,$3,$4) ON CONFLICT (team_id) DO UPDATE SET org_id=$2,bot_token=$3,default_project_id=$4`,[input.teamId,orgId,token,input.defaultProjectId]);if(input.installerUserId)await this.pool.query('INSERT INTO slack_user_links (team_id,slack_user_id,user_id) VALUES ($1,$2,$3) ON CONFLICT (team_id,slack_user_id) DO UPDATE SET user_id=$3',[input.teamId,String(oauth.authed_user?.id??input.installerUserId),input.installerUserId]);return{teamId:input.teamId,orgWide:true,defaultProjectId:input.defaultProjectId}}
 async assertOrgAdmin(orgId:string,userId:string){const x=await this.one(`SELECT om.role FROM org_members om JOIN orgs o ON o.id=om.org_id WHERE om.org_id=$1 AND om.user_id=$2 AND o.deleted_at IS NULL AND om.role IN ('owner','admin')`,[orgId,userId]);if(!x)throw new ApiFailure('Forbidden','org admin required for Slack installation')}
 async linkUser(teamId:string,slackUserId:string,userId:string,oauthCode:string){if(!/^U[A-Z0-9]+$/.test(slackUserId))throw new ApiFailure('ValidationFailed','invalid Slack user id');if(!oauthCode)throw new ApiFailure('ValidationFailed','Slack OpenID OAuth code is required');const token=await this.api('openid.connect.token',{code:oauthCode})as{access_token?:string};const info=await this.api('openid.connect.userInfo',{},token.access_token)as{sub?:string};if(info.sub!==slackUserId)throw new ApiFailure('Forbidden','Slack OpenID identity does not match the requested link');await this.pool.query('INSERT INTO slack_user_links (team_id,slack_user_id,user_id) VALUES ($1,$2,$3) ON CONFLICT (team_id,slack_user_id) DO UPDATE SET user_id=$3',[teamId,slackUserId,userId]);return{linked:true}}
 async ownerFor(teamId:string,slackUserId?:string){if(slackUserId){const linked=await this.one('SELECT user_id FROM slack_user_links WHERE team_id=$1 AND slack_user_id=$2',[teamId,slackUserId]);if(linked)return linked.user_id}throw new ApiFailure('Forbidden','Slack account link required before starting threads')}
 async mapChannel(teamId:string,channelId:string,projectId:string){await this.pool.query('INSERT INTO slack_channel_projects (team_id,channel_id,project_id) VALUES ($1,$2,$3) ON CONFLICT (team_id,channel_id) DO UPDATE SET project_id=$3',[teamId,channelId,projectId]);return{teamId,channelId,projectId}}
 async settings(teamId:string,input:{asidePrefix?:string;linkToThread?:boolean;postConfirmations?:boolean}){const cur=await this.one('SELECT * FROM slack_installations WHERE team_id=$1',[teamId]);if(!cur)throw new ApiFailure('NotFound','slack installation not found');await this.pool.query('UPDATE slack_installations SET aside_prefix=$2,link_to_thread=$3,post_confirmations=$4 WHERE team_id=$1',[teamId,input.asidePrefix??cur.aside_prefix,input.linkToThread??cur.link_to_thread,input.postConfirmations??cur.post_confirmations]);return{teamId,asidePrefix:input.asidePrefix??cur.aside_prefix,linkToThread:input.linkToThread??cur.link_to_thread,postConfirmations:input.postConfirmations??cur.post_confirmations}}
 private async visibilityFor(orgId:string,ownerId:string){const x=await this.one('SELECT s.private_work,s.default_access,s.member_default,m.role FROM org_members m LEFT JOIN org_sharing_settings s ON s.org_id=m.org_id WHERE m.org_id=$1 AND m.user_id=$2',[orgId,ownerId]);if(!x)return'private';if(x.private_work===false)return'shared';const chosen=(x.role==='owner'||x.role==='admin')?(x.default_access??'shared'):(x.member_default??'shared');return chosen==='shared'?'shared':'private'}
 private projectFor(team:Row,channel:string){return this.one('SELECT project_id FROM slack_channel_projects WHERE team_id=$1 AND channel_id=$2',[team.team_id,channel]).then(x=>x?.project_id??team.default_project_id)}
 async mention(ownerId:string,ev:SlackEvent){
  if(ev.type!=='app_mention'||!ev.team||!ev.channel||!ev.ts)throw new ApiFailure('ValidationFailed','invalid slack mention');
  const team=await this.one('SELECT si.* FROM slack_installations si JOIN orgs o ON o.id=si.org_id AND o.deleted_at IS NULL WHERE si.team_id=$1',[ev.team]);
  if(!team)throw new ApiFailure('NotFound','slack installation not found');
  const text=(ev.text??'').replace(/<@[^>]+>\s*/,'');
  if(text.trim().startsWith(team.aside_prefix))return{aside:true,threadId:null};
  const parsed=parseSlackMessage(text);
  const root=ev.thread_ts??ev.ts;
  const key=root;
  let link=await this.one('SELECT thread_id FROM slack_thread_links WHERE team_id=$1 AND channel_id=$2 AND slack_ts=$3',[ev.team,ev.channel,key]);
  if(parsed.newThread&&link){const owned=await this.one('SELECT owner_id FROM threads WHERE id=$1',[link.thread_id]);if(owned?.owner_id!==ownerId)throw new ApiFailure('Forbidden','only the thread owner can replace a linked Slack thread');link=undefined}
  let threadId=link?.thread_id;
  let commandResult:unknown=null;
  let projectId=await this.projectFor(team,ev.channel);
  if(!threadId){
    const visibility=await this.visibilityFor(team.org_id,ownerId);
    if(this.commands){
      const made=await this.commands.create(ownerId,ev.team,ev.channel,text);
      threadId=made.id;
      projectId=made.projectId??team.default_project_id??null;
      await this.pool.query('UPDATE threads SET visibility=$2,project_id=$3 WHERE id=$1',[threadId,visibility,projectId]);
    }else{
      threadId=`slack_${randomUUID().replaceAll('-','').slice(0,12)}`;
      projectId=await this.projectFor(team,ev.channel);
      await this.pool.query(`INSERT INTO threads (id,code,role,owner_id,project_id,title,status,engine,budget,spent,visibility) VALUES ($1,$2,'thread',$3,$4,$5,'queued','{}','{}','{}',$6)`,[threadId,`SLK-${threadId.slice(-5).toUpperCase()}`,ownerId,projectId,text.slice(0,80)||'Slack thread',visibility]);
    }
    await this.pool.query(`INSERT INTO org_resources (org_id,type,resource_id,owner_id,visibility) VALUES ($1,'thread',$2,$3,$4) ON CONFLICT (type,resource_id) DO UPDATE SET org_id=$1,owner_id=$3,visibility=$4`,[team.org_id,threadId,ownerId,visibility]);
    await this.pool.query('INSERT INTO slack_thread_links (team_id,channel_id,slack_ts,thread_id) VALUES ($1,$2,$3,$4) ON CONFLICT (team_id,channel_id,slack_ts) DO UPDATE SET thread_id=$4',[ev.team,ev.channel,key,threadId]);
  }else if(this.commands){
    if(parsed.control)commandResult=await this.commands.control(ownerId,threadId,text);
    else if(parsed.directives.captain&&parsed.mode)commandResult=await this.commands.captain(parsed.directives.captain,parsed.mode,parsed.text,threadId);
    if(parsed.directives.project)projectId=parsed.directives.project;
  }
  if(team.post_confirmations){
    const linkText=team.link_to_thread?` <http://flotilla.local/#/threads/${threadId}|Open in Flotilla>`:'';
    await this.api('chat.postMessage',{channel:ev.channel,thread_ts:root,text:`${link?'Started':'Continued'} Flotilla thread ${threadId}${linkText}`},team.bot_token);
  }
  return{aside:false,threadId,continued:Boolean(link),commandResult,projectId}
 }

}
