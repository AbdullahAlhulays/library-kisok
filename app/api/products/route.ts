import {findProducts} from "@/lib/products";
import {fail,HttpError} from "@/lib/http";

export async function GET(request:Request) {
  try {
    const params = new URL(request.url).searchParams;
    const query = params.get("q") ?? "";
    const offset = Number(params.get("offset") ?? 0);
    if (query.length>200 || !Number.isInteger(offset) || offset<0 || offset>100000 || [...params.keys()].some(k=>!["q","offset"].includes(k)))
      throw new HttpError(400,"Invalid search.");
    return Response.json({products:await findProducts({query,offset})},{headers:{"Cache-Control":"no-store"}});
  } catch(error) {return fail(error);}
}
