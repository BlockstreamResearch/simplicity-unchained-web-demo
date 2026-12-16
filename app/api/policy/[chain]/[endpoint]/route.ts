import { API_CONFIG } from "@/config/api.config";
import { proxy } from "@/services/proxy";

type Context = { params: Promise<{ chain: string; endpoint: string }> };

async function handle(request: Request, { params }: Context) {
  const { chain, endpoint } = await params;
  return proxy(request, chain, endpoint, API_CONFIG.SIMPLICITY_SERVICE_URL);
}

export { handle as GET, handle as POST };
