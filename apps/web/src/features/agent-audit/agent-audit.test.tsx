import {describe,expect,it} from 'vitest';import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';
import {decisionClass} from './index.js';

describe('agent audit UI',()=>{it('uses orange attention styling only for ask decisions',()=>{expect(decisionClass('ask')).toBe('needs-attention');expect(decisionClass('allow')).toBe('');expect(renderToStaticMarkup(<table/>)).toContain('<table')})});
