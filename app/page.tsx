import { readState } from '../src/store';
import { Dashboard } from '../src/dashboard';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export default function Page(){return <Dashboard initial={readState()}/>}
