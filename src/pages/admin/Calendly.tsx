import { useSearchParams } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { OneOnOneBookingsPanel } from '@/components/admin/OneOnOneBookingsPanel';
import OneOnOneClientsManager from '@/components/admin/OneOnOneClientsManager';

export default function Calendly() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'clients' ? 'clients' : 'bookings';
  return <div className="space-y-6">
    <div><h2 className="text-2xl font-bold">Calendly · 1:1 Sessions</h2><p className="mt-1 text-sm">Find booked meetings and manage your private-session clients.</p></div>
    <Tabs value={tab} onValueChange={value => setParams(previous => { const next = new URLSearchParams(previous); next.set('tab', value); return next; })}>
      <TabsList><TabsTrigger value="bookings">Bookings</TabsTrigger><TabsTrigger value="clients">1:1 Clients</TabsTrigger></TabsList>
      <TabsContent value="bookings" className="mt-5"><OneOnOneBookingsPanel /></TabsContent>
      <TabsContent value="clients" className="mt-5"><OneOnOneClientsManager showBookings={false} /></TabsContent>
    </Tabs>
  </div>;
}
