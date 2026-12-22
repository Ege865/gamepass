import type { Api } from '../../shared/types.ts';
import { http } from './http.ts';
import { demo } from './demo.ts';

declare global { const __DEMO__: boolean }
export const DEMO = __DEMO__;
export const api: Api = __DEMO__ ? demo() : http;
