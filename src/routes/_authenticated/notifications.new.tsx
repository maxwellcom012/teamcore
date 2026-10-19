import { createFileRoute } from '@tanstack/react-router';
import { PageHeader } from '@/components/common/page-header';
import { AlertComposer } from '@/components/notifications/alert-composer';
import { communicationsHead } from '@/lib/communications.shared';
import { guardRoute } from '@/lib/module-guard';
export const Route=createFileRoute('/_authenticated/notifications/new')({head:()=>communicationsHead('New alert','Send targeted club messages and urgent alerts.'),beforeLoad:({context})=>guardRoute({queryClient:context.queryClient,permission:'notifications.manage'}),component:()=> <div className="space-y-6"><PageHeader eyebrow="Communications" title="New alert"/><AlertComposer/></div>});