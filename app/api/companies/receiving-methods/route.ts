import {getWorkspaceApiAccess,workspaceOperationalRoles} from '@/lib/auth';
import {loadReceivingMethods} from '@/lib/load-receiving-methods';

export async function GET() {
  const access = await getWorkspaceApiAccess(workspaceOperationalRoles);
  if (!access.ok) return Response.json({error:access.error},{status:access.status});
  const {company,workspace} = access.current;
  return Response.json(await loadReceivingMethods(company.id,workspace.id),{headers:{'Cache-Control':'private, no-store'}});
}
