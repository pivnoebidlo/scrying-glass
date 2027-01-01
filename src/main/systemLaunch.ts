// The bundled bootstrap and the staged main process share one JS context.
const launch = Symbol.for('sg.systemLaunch');
interface Launch {
  root: string;
  key: string;
  recovered: boolean;
  ready?: () => void;
}
const state = globalThis as typeof globalThis & { [launch]?: Launch };
export const systemLaunch = () => state[launch];
export function rememberLaunch(value: Launch) {
  state[launch] = value;
}
