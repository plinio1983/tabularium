import {prisma} from './prisma';
import {fieldsSchema,validSelection,type ReceivingMethod} from './company-receiving-methods';

export async function loadReceivingMethods(companyId:number,workspaceId:number){
  const entries = await prisma.companyReceivingMethod.findMany({
    where:{companyId,company:{workspaceId},paymentMethod:{workspaceId,kind:{in:['INCOME','BOTH']}}},
    orderBy:{position:'asc'},
    select:{position:true,paymentMethodId:true,paymentMethod:{select:{name:true}},name:true,fields:true,notes:true}
  });
  return entries.map(({paymentMethod,fields,...entry}) => ({
    ...entry,method:paymentMethod.name,fields:fieldsSchema.parse(fields)
  }));
}

export async function checkReceivingMethods(companyId:number, workspaceId:number, selected:ReceivingMethod[], previous:ReceivingMethod[] = []) {
  if (!selected.length) return true;
  return validSelection(selected,[...previous,...await loadReceivingMethods(companyId,workspaceId)]);
}
