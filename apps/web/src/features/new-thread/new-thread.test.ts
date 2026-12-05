import {describe,expect,it} from 'vitest';
import {threadDeviceId} from './index.js';

describe('new thread machine selection',()=>{
 it('passes deviceId only for real paired devices',()=>{
  expect(threadDeviceId({kind:'cloud',id:'cloud',label:'Cursor cloud'})).toBeNull();
  expect(threadDeviceId({kind:'device',id:'dev_1',label:'Linux laptop'})).toBe('dev_1');
  expect(threadDeviceId(undefined)).toBeNull();
 });
});
