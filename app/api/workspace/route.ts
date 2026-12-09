import { z } from 'zod';
import { actualSchema,count,plotActual,stamp,stateSchema } from '../../../src/model';
import { Conflict,readState,saveState } from '../../../src/store';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function GET(){return Response.json(readState())}
const requestSchema=z.discriminatedUnion('action',[
  z.object({action:z.enum(['save','restore']),revision:count,state:stateSchema}),
  z.object({action:z.literal('actual'),revision:count,actual:actualSchema,readyAt:stamp.optional()})
]);
export async function PUT(request:Request){
  const origin=request.headers.get('origin');
  if(origin && origin!==new URL(request.url).origin && new URL(origin).host!==request.headers.get('host')) return Response.json({error:'Invalid origin'},{status:403});
  if(!request.headers.get('content-type')?.startsWith('application/json')) return Response.json({error:'Expected JSON'},{status:415});
  try{
    const edit=requestSchema.parse(await request.json());
    return Response.json(saveState(edit.revision,current=>{
      if(edit.action==='actual') return plotActual(current,edit.actual,edit.readyAt);
      if(edit.action==='restore') return edit.state;
      return {...edit.state,logs:current.logs};
    }));
  }catch(error){
    const message=error instanceof z.ZodError?error.issues[0]?.message:error instanceof Error?error.message:'Unable to save';
    return Response.json({error:message},{status:error instanceof Conflict?409:400});
  }
}
