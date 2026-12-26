import {authorize,json} from "../../../lib/http.js";
import {makeVisibilityService} from "../../../lib/visibility/service.js";
export const runtime="nodejs";
export const maxDuration=25;
const run=makeVisibilityService();
export async function POST(req){
 const denied=await authorize(req,true);if(denied)return denied;
 const result=await run(req);return json(result.body,result.status);
}
