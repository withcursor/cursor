import React from'react';
export type DevicePlacement={state?:string;deviceName?:string|null;deviceId?:string|null};
export function machineLabel(p:DevicePlacement){return p.state==='waiting-reconnect'?`waiting for ${p.deviceName??'device'} reconnect`:p.deviceName??'cloud'}
export function ThreadMachine({placement}:{placement:DevicePlacement}){return<span className='thread-machine'>{machineLabel(placement)}</span>}
