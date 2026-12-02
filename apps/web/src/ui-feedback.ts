export type ToastKind='info'|'error'|'needs';

function root():HTMLElement{
 let el=document.querySelector<HTMLElement>('.toast-root');
 if(!el){el=document.createElement('div');el.className='toast-root';document.body.appendChild(el)}
 return el;
}

export function toast(message:string,kind:ToastKind='info'){
 const item=document.createElement('div');
 item.className=`toast toast-${kind}`;
 item.setAttribute('role',kind==='error'?'alert':'status');
 item.textContent=message;
 root().appendChild(item);
 requestAnimationFrame(()=>item.classList.add('shown'));
 window.setTimeout(()=>{item.classList.remove('shown');window.setTimeout(()=>item.remove(),180)},4200);
}

function dialogShell(kind:'confirm'|'prompt',title:string,body:string,resolve:(value:string|boolean|null)=>void){
 const overlay=document.createElement('div');overlay.className='dialog-overlay';
 const dialog=document.createElement('div');dialog.className='dialog';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
 const h=document.createElement('h2');h.textContent=title;
 const p=document.createElement('p');p.textContent=body;
 const input=document.createElement('input');input.className='dialog-input';
 const actions=document.createElement('div');actions.className='dialog-actions';
 const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel';
 const ok=document.createElement('button');ok.type='button';ok.className='primary';ok.textContent=kind==='confirm'?'Confirm':'Save';
 const close=(value:string|boolean|null)=>{overlay.remove();document.removeEventListener('keydown',onKey);resolve(value)};
 const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')close(null);if(event.key==='Enter'&&kind==='prompt')close(input.value)};
 cancel.onclick=()=>close(kind==='confirm'?false:null);
 ok.onclick=()=>close(kind==='confirm'?true:input.value);
 actions.append(cancel,ok);dialog.append(h,p);
 if(kind==='prompt')dialog.appendChild(input);
 dialog.appendChild(actions);overlay.appendChild(dialog);document.body.appendChild(overlay);
 document.addEventListener('keydown',onKey);
 (kind==='prompt'?input:cancel).focus();
}

export function confirmDialog(title:string,body=''){return new Promise<boolean>(resolve=>dialogShell('confirm',title,body,value=>resolve(value===true)))}
export function promptDialog(title:string,body=''){return new Promise<string|null>(resolve=>dialogShell('prompt',title,body,value=>typeof value==='string'?value:null))}
