import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Send } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { LEAD_CAMPAIGNS } from '@/lib/leadCampaigns';
import { AUDIT_OFFER_VERSIONS, type AuditOfferVersionKey } from '@/lib/auditEmailStats';

/** Business campaigns whose sign-ups can be invited; the offer is not for Razie's non-business audiences. */
const NOT_INVITED = ['audit2027', 'powerfree', 'assertive'];
const CAMPAIGNS = LEAD_CAMPAIGNS.filter((c) => !NOT_INVITED.includes(c.key));

interface Preview {
  total: number;
  invalid: number;
  buyers: number;
  applied: number;
  unsubscribed: number;
  already_sent: number;
  recipients: number;
  rounds: { id: string; name: string | null; number: number | null; date: string | null; signups: number }[];
}

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('send-audit-offer', { body });
  if (error) throw error;
  if (data?.error) throw new Error(typeof data.error === 'string' ? data.error : 'Request failed');
  return data;
}

/** Lead Center: send the Audit 2027 offer email to one campaign's sign-ups, optionally one round. */
export function AuditOfferSender() {
  const queryClient = useQueryClient();
  const [campaignKey, setCampaignKey] = useState('');
  const [roundId, setRoundId] = useState('all');
  const [resend, setResend] = useState(false);
  const [version, setVersion] = useState<AuditOfferVersionKey>('v2');
  const [skipOthers, setSkipOthers] = useState(false);
  const [testEmail, setTestEmail] = useState('');

  const campaign = CAMPAIGNS.find((c) => c.key === campaignKey);
  const sources = campaign ? [campaign.regSource, ...campaign.extraSources] : [];
  const target = { sources, round_id: roundId === 'all' ? null : roundId, resend, version, skip_other_versions: skipOthers };
  const versionLabel = AUDIT_OFFER_VERSIONS.find((v) => v.key === version)?.label;

  const preview = useQuery({
    queryKey: ['audit-offer-preview', campaignKey, roundId, resend, version, skipOthers],
    enabled: !!campaign,
    staleTime: 0,
    queryFn: () => call({ ...target, dry_run: true }) as Promise<Preview>,
  });

  const send = useMutation({
    mutationFn: () => call(target),
    onSuccess: (r) => {
      toast[r.failed ? 'warning' : 'success'](`Sent to ${r.sent} people${r.failed ? `, ${r.failed} failed` : ''}`);
    },
    onError: (e: Error) => toast.error(e.message || 'Could not send'),
    // Recount even after a failed or timed-out request: part of the list may already have been sent.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['audit-offer-preview'] });
      queryClient.invalidateQueries({ queryKey: ['audit-offer-email-stats'] });
    },
  });

  const test = useMutation({
    mutationFn: () => call({ sources: sources.length ? sources : ['audit2027_application'], test_email: testEmail.trim(), version }),
    onSuccess: (r) => (r.sent ? toast.success(`Test sent to ${testEmail.trim()}`) : toast.error('Test could not be sent')),
    onError: (e: Error) => toast.error(e.message || 'Test could not be sent'),
  });

  const p = preview.data;
  const stats: [string, number | undefined][] = [
    ['Signed up', p?.total],
    ['Invalid or placeholder email (skipped)', p?.invalid],
    ['Customer Acquisition buyers (skipped)', p?.buyers],
    ['Already applied (skipped)', p?.applied],
    ['Unsubscribed (skipped)', p?.unsubscribed],
    [skipOthers ? 'Already got this or another version (skipped)' : 'Already got this version (skipped)', p?.already_sent],
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Send the Audit 2027 offer email</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="audit-offer-version">Email version</Label>
          <Select value={version} onValueChange={(v) => setVersion(v as AuditOfferVersionKey)}>
            <SelectTrigger id="audit-offer-version" className="sm:w-96"><SelectValue /></SelectTrigger>
            <SelectContent>
              {AUDIT_OFFER_VERSIONS.map((v) => <SelectItem key={v.key} value={v.key}>{v.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="audit-offer-campaign">Campaign</Label>
            <Select value={campaignKey} onValueChange={(v) => { setCampaignKey(v); setRoundId('all'); }}>
              <SelectTrigger id="audit-offer-campaign"><SelectValue placeholder="Choose a campaign" /></SelectTrigger>
              <SelectContent>
                {CAMPAIGNS.map((c) => <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="audit-offer-round">Round</Label>
            <Select value={roundId} onValueChange={setRoundId} disabled={!campaign}>
              <SelectTrigger id="audit-offer-round"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All rounds</SelectItem>
                {(p?.rounds || []).map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.name || `Round ${r.number ?? ''}`}{r.date ? ` · ${new Date(r.date).toLocaleDateString()}` : ''} · {r.signups} signed up
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Checkbox id="audit-offer-resend" checked={resend} onCheckedChange={(v) => setResend(v === true)} />
          <Label htmlFor="audit-offer-resend" className="font-normal">Also send to people who already got this version</Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="audit-offer-skip-others" checked={skipOthers} onCheckedChange={(v) => setSkipOthers(v === true)} />
          <Label htmlFor="audit-offer-skip-others" className="font-normal">Skip people who already got another version</Label>
        </div>

        {!campaign ? (
          <p className="text-sm text-muted-foreground">Choose a campaign to see who will receive the email.</p>
        ) : preview.isLoading ? (
          <p className="text-sm text-muted-foreground">Counting recipients…</p>
        ) : preview.isError ? (
          <p className="text-sm text-destructive">Could not count recipients. {(preview.error as Error)?.message}</p>
        ) : (
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {stats.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium tabular-nums">{value ?? 0}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-3 font-semibold sm:col-span-2 sm:border-t sm:pt-2">
              <dt>Will receive the email</dt>
              <dd className="tabular-nums" data-testid="audit-offer-recipients">{p?.recipients ?? 0}</dd>
            </div>
          </dl>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="audit-offer-test">Test email address</Label>
            <Input id="audit-offer-test" type="email" placeholder="you@example.com" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} className="w-64" />
          </div>
          <Button variant="outline" disabled={!/^\S+@\S+\.\S+$/.test(testEmail.trim()) || test.isPending} onClick={() => test.mutate()}>
            {test.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Send test
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button disabled={!p?.recipients || send.isPending || preview.isFetching}>
                {send.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />}
                Send to {p?.recipients ?? 0} people
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Send the offer to {p?.recipients ?? 0} people?</AlertDialogTitle>
                <AlertDialogDescription>
                  {versionLabel}. {campaign?.label}, {roundId === 'all' ? 'all rounds' : 'the selected round'}. Each person gets a link with their email already filled in. This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => send.mutate()}>Send now</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardContent>
    </Card>
  );
}
