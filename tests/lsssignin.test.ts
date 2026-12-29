import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import { accountStatus, signIn } from '../src/main/accounts';

const cookies = Object.assign(new EventEmitter(), { get: vi.fn(async () => [{name:'session', value:'example'}]) });
const focus = vi.fn();
const close = vi.fn();
vi.mock('../src/main/windows', () => ({ getControlWindow: () => undefined }));
vi.mock('electron', () => ({
  session: { fromPartition: () => ({ cookies }) },
  BrowserWindow: class extends EventEmitter {
    webContents = { setWindowOpenHandler: vi.fn() };
    isDestroyed = () => false;
    isMinimized = () => false;
    focus = focus;
    close = close;
    loadURL = async () => {};
    constructor() {
      super();
      close.mockImplementation(() => this.emit('closed'));
    }
  },
}));
const account = { login:'https://example.test', cookieUrl:'https://example.test', token: () => 'example',
  user: { url:'https://example.test/me', name: () => 'GM' } };
afterEach(() => vi.unstubAllGlobals());

it('distinguishes a local session, a verified account, an offline check and an expired session', async () => {
  const request = vi.fn().mockResolvedValueOnce(Response.json({})).mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(new Response(null, {status:401}));
  vi.stubGlobal('fetch', request);
  expect(await accountStatus('lss', account, true)).toMatchObject({ signedIn:true, verified:false });
  expect(request).not.toHaveBeenCalled();
  expect(await accountStatus('lss', account)).toMatchObject({ signedIn:true, verified:true, name:'GM' });
  expect(await accountStatus('lss', account)).toMatchObject({ signedIn:true, verified:false });
  expect(await accountStatus('lss', account)).toEqual({signedIn:false});
});

it('focuses an existing sign-in window and releases it after closing', async () => {
  const first = signIn('lss',account,'LSS');
  expect(signIn('lss',account,'LSS')).toBe(first);
  expect(focus).toHaveBeenCalledOnce();
  expect(cookies.listenerCount('changed')).toBe(1);
  close();
  await first;
  expect(cookies.listenerCount('changed')).toBe(0);
  const next = signIn('lss',account,'LSS');
  expect(next).not.toBe(first);
  close();
  await next;
});

it('ignores unrelated cookie changes until a new login replaces the previous session', async () => {
  let token = 'old';
  close.mockClear();
  const done = signIn('lss', { ...account, token: () => token }, 'LSS');
  await new Promise(resolve => setImmediate(resolve));
  cookies.emit('changed');
  await new Promise(resolve => setImmediate(resolve));
  expect(close).not.toHaveBeenCalled();
  token = 'new';
  cookies.emit('changed');
  await done;
  expect(close).toHaveBeenCalledOnce();
});
