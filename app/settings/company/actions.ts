'use server';

import {revalidatePath} from 'next/cache';
import {requireWorkspaceRole, workspaceManagementRoles} from '@/lib/auth';
import {parseCompanyProfile} from '@/lib/company-profile';
import {fieldsSchema,parseReceivingMethods,type ReceivingMethod} from '@/lib/company-receiving-methods';
import {prisma} from '@/lib/prisma';

const conflict = 'La società in uso o i suoi dati sono cambiati. Ricarica la pagina prima di modificare.';

async function companyForEdit(form: FormData) {
  const {company,workspace} = await requireWorkspaceRole(workspaceManagementRoles, '/settings/company');
  if (Number(form.get('id')) !== company.id || form.get('version') !== company.updatedAt.toISOString()) return null;
  return {id:company.id, workspaceId:workspace.id, isActive:true, updatedAt:company.updatedAt};
}

export async function saveCompanyProfile(form: FormData) {
  const where = await companyForEdit(form);
  if (!where) return {error: conflict};
  const parsed = parseCompanyProfile(form);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {error: ['custom','too_small'].includes(issue.code) ? issue.message : 'Controlla i dati inseriti e la lunghezza dei campi.'};
  }
  const result = await prisma.company.updateMany({where,data:parsed.data});
  if (!result.count) return {error: conflict};
  revalidatePath('/settings/company');
  revalidatePath('/settings/company-settings');
  return {error: null};
}

export async function saveCompanyPayment(form: FormData) {
  const parsed = parseReceivingMethods(form);
  if (parsed.error !== undefined) return {error:parsed.error};
  if (parsed.methods.length !== 1) return {error:conflict};
  return changePayment(form,parsed.methods[0]);
}

export async function removeCompanyPayment(form: FormData) {
  return changePayment(form,null);
}

async function changePayment(form:FormData, item:Omit<ReceivingMethod,'method'> | null) {
  const where = await companyForEdit(form);
  if (!where) return {error:conflict};
  const raw = form.get('position');
  const position = raw === 'new' ? null : Number(raw);
  if (typeof raw !== 'string' || (position === null ? !item :
    !Number.isSafeInteger(position) || position < 0 || String(position) !== raw)) return {error:conflict};

  const companyId = where.id;
  const error = await prisma.$transaction(async tx => {
    const entries = await tx.companyReceivingMethod.findMany({where:{companyId},orderBy:{position:'desc'}});
    if (position !== null && !entries.some(entry => entry.position === position)) return conflict;
    if (item) {
      const method = await tx.paymentMethod.findFirst({
        where:{id:item.paymentMethodId,workspaceId:where.workspaceId,kind:{in:['INCOME','BOTH']}},
        select:{id:true}
      });
      if (!method) return 'Metodo di accredito non disponibile.';
      if (entries.some(entry => entry.position !== position && entry.paymentMethodId === item.paymentMethodId &&
        entry.name === item.name && entry.notes === item.notes &&
        JSON.stringify(fieldsSchema.parse(entry.fields)) === JSON.stringify(item.fields))) {
        return 'Questo metodo è già presente con gli stessi dati.';
      }
    }
    const result = await tx.company.updateMany({where,data:{updatedAt:new Date()}});
    if (!result.count) return conflict;
    if (position !== null) {
      const key = {companyId_position:{companyId,position}};
      if (item) await tx.companyReceivingMethod.update({where:key,data:item});
      else await tx.companyReceivingMethod.delete({where:key});
    } else if (item) {
      await tx.companyReceivingMethod.create({data:{...item,companyId,position:(entries[0]?.position ?? -1)+1}});
    }
    return null;
  });
  if (!error) revalidatePath('/settings/company');
  return {error};
}
