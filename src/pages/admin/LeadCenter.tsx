import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInactiveLeadCampaigns } from '@/hooks/useLeadCampaignStatus';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LeadCampaignDirectory } from '@/components/admin/LeadCampaignDirectory';
import { WebinarStats } from '@/components/admin/WebinarStats';
import { CalendarClickStats } from '@/components/admin/CalendarClickStats';
import { IgAdsRoundStats } from '@/components/admin/IgAdsRoundStats';
import { WebinarAutomationLog } from '@/components/admin/WebinarAutomationLog';
import { SixTrapsSignups } from '@/components/admin/SixTrapsSignups';
import { SmartInstaSignups } from '@/components/admin/SmartInstaSignups';
import { AuditApplications } from '@/components/admin/AuditApplications';
import { GenericWebinarSignups } from '@/components/admin/GenericWebinarSignups';
import { WebinarEmailSender } from '@/components/admin/WebinarEmailSender';
import { AuditOfferSender } from '@/components/admin/AuditOfferSender';
import { AuditEmailStats } from '@/components/admin/AuditEmailStats';
import { WebinarEmailEngagement } from '@/components/admin/WebinarEmailEngagement';
import { WebinarRoundBreakdown } from '@/components/admin/WebinarRoundBreakdown';

import { StartAdsEmailAutomation } from '@/components/admin/StartAdsEmailAutomation';
import { StartAdsShowUpEmails } from '@/components/admin/StartAdsShowUpEmails';
import { LEAD_CAMPAIGNS } from '@/lib/leadCampaigns';

const igads = LEAD_CAMPAIGNS.find((c) => c.key === 'igads');
const igfree = LEAD_CAMPAIGNS.find((c) => c.key === 'igfreewebinar');
const igfreeAli = LEAD_CAMPAIGNS.find((c) => c.key === 'igfreewebinarali');
const aliagads = LEAD_CAMPAIGNS.find((c) => c.key === 'aliagads');
const customerVideo = LEAD_CAMPAIGNS.find((c) => c.key === 'customerwithigads');
const igthree = LEAD_CAMPAIGNS.find((c) => c.key === 'igthree');
const igadsin = LEAD_CAMPAIGNS.find((c) => c.key === 'igadsin');
const assertive = LEAD_CAMPAIGNS.find((c) => c.key === 'assertive');
const startads = LEAD_CAMPAIGNS.find((c) => c.key === 'startads');
const powerfree = LEAD_CAMPAIGNS.find((c) => c.key === 'powerfree');
// Both IG Ads landing pages share one program, so round views and round emails
// include everyone in the round no matter which page they signed up on.
const igAdsRoundSources = [igads, aliagads].flatMap((c) => (c ? [c.regSource, ...c.extraSources] : []));

export default function LeadCenter() {
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState(() => searchParams.get('tab') === 'audit2027' ? 'audit2027' : 'campaigns');
  const { inactive } = useInactiveLeadCampaigns();
  const show = (key: string) => !inactive.includes(key);
  const campaignTabKeys = ['sixtraps', 'smartinsta', 'igads', 'igfreewebinar', 'igfreewebinarali', 'aliagads', 'customerwithigads', 'igthree', 'igadsin', 'audit2027', 'assertive', 'startads', 'powerfree'];
  const visibleCampaignTabs = campaignTabKeys.filter(show).length;
  const colCount = 2 + visibleCampaignTabs;

  useEffect(() => {
    if (campaignTabKeys.includes(tab) && !show(tab)) setTab('campaigns');
  }, [inactive, tab]);


  if (!igads || !igfree || !aliagads || !customerVideo || !igthree || !igadsin || !assertive || !startads || !powerfree) return null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Lead Center</h2>
        <p className="text-muted-foreground">
          Every lead campaign in one place — landing pages, thank-you pages, Meta events, rounds,
          signups and email performance.
        </p>
      </div>



      <Tabs value={tab} onValueChange={setTab}>

        <TabsList
          className="grid w-full"
          style={{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }}
        >
          <TabsTrigger value="campaigns">Campaigns</TabsTrigger>
          <TabsTrigger value="stats">Stats</TabsTrigger>
          {show('sixtraps') && <TabsTrigger value="sixtraps">6 Traps</TabsTrigger>}
          {show('smartinsta') && <TabsTrigger value="smartinsta">Smart IG</TabsTrigger>}
          {show('igads') && <TabsTrigger value="igads">IG Ads</TabsTrigger>}
          {show('igfreewebinar') && <TabsTrigger value="igfreewebinar">IG Free Webinar</TabsTrigger>}
          {show('igfreewebinarali') && <TabsTrigger value="igfreewebinarali">IG Free Webinar Ali</TabsTrigger>}
          {show('aliagads') && <TabsTrigger value="aliagads">IG Ads (Ali)</TabsTrigger>}
          {show('customerwithigads') && (
            <TabsTrigger value="customerwithigads">IG Video</TabsTrigger>
          )}
          {show('igthree') && <TabsTrigger value="igthree">IG Three</TabsTrigger>}
          {show('igadsin') && <TabsTrigger value="igadsin">IG Ads In</TabsTrigger>}
          {show('audit2027') && <TabsTrigger value="audit2027">Audit 2027</TabsTrigger>}
          {show('assertive') && <TabsTrigger value="assertive">Assertive</TabsTrigger>}
          {show('startads') && <TabsTrigger value="startads">Start Ads</TabsTrigger>}
          {show('powerfree') && <TabsTrigger value="powerfree">PowerFree</TabsTrigger>}
        </TabsList>

        <TabsContent value="campaigns" className="space-y-6">
          <LeadCampaignDirectory />
        </TabsContent>

        <TabsContent value="stats" className="space-y-6">
          <WebinarAutomationLog />
          <IgAdsRoundStats />
          <CalendarClickStats />
          <WebinarStats />
        </TabsContent>

        <TabsContent value="sixtraps" className="space-y-6">
          <SixTrapsSignups />
          <WebinarEmailEngagement
            campaignKey="sixtraps"
            sources={['sixtraps_registration', 'presixtraps_interest', 'sixtraps_additional_email']}
          />
        </TabsContent>


        <TabsContent value="smartinsta" className="space-y-6">
          <SmartInstaSignups />
        </TabsContent>

        <TabsContent value="igads" className="space-y-6">
          <WebinarRoundBreakdown
            programSlug={igads.programSlug}
            campaignKey="igads"
            sources={igAdsRoundSources}
          />
          <WebinarEmailSender
            campaignKey="igads"
            programSlug={igads.programSlug}
            sources={igAdsRoundSources}
            signupPath={igads.landingPath}
          />
          <WebinarEmailEngagement
            campaignKey="igads"
            sources={[igads.regSource, ...igads.extraSources]}
          />
          <GenericWebinarSignups campaign={igads} />
        </TabsContent>

        <TabsContent value="igfreewebinar" className="space-y-6">
          <WebinarRoundBreakdown
            programSlug={igfree.programSlug}
            campaignKey="igfreewebinar"
            sources={[igfree.regSource, ...igfree.extraSources]}
          />
          <WebinarEmailSender
            campaignKey="igfreewebinar"
            programSlug={igfree.programSlug}
            sources={[igfree.regSource, ...igfree.extraSources]}
            signupPath={igfree.landingPath}
          />
          <WebinarEmailEngagement
            campaignKey="igfreewebinar"
            sources={[igfree.regSource, ...igfree.extraSources]}
          />
          <GenericWebinarSignups campaign={igfree} />
        </TabsContent>

        <TabsContent value="igfreewebinarali" className="space-y-6">
          <WebinarRoundBreakdown
            programSlug={igfreeAli.programSlug}
            routingKey="igfreewebinarali"
            campaignKey="igfreewebinarali"
            sources={[igfreeAli.regSource, ...igfreeAli.extraSources]}
          />
          <LeadCampaignDirectory onlyKey="igfreewebinarali" />
          <WebinarEmailSender
            campaignKey="igfreewebinar"
            programSlug={igfreeAli.programSlug}
            sources={[igfreeAli.regSource, ...igfreeAli.extraSources]}
            signupPath={igfreeAli.landingPath}
          />
          <WebinarEmailEngagement
            campaignKey="igfreewebinarali"
            sources={[igfreeAli.regSource, ...igfreeAli.extraSources]}
          />
          <GenericWebinarSignups campaign={igfreeAli} />
        </TabsContent>

        <TabsContent value="aliagads" className="space-y-6">
          <WebinarRoundBreakdown
            programSlug={aliagads.programSlug}
            routingKey="aliagads"
            campaignKey="aliagads"
            sources={igAdsRoundSources}
          />
          <WebinarEmailSender
            campaignKey="aliagads"
            programSlug={aliagads.programSlug}
            sources={igAdsRoundSources}
            signupPath={aliagads.landingPath}
          />
          <WebinarEmailEngagement
            campaignKey="aliagads"
            sources={[aliagads.regSource, ...aliagads.extraSources]}
          />
          <GenericWebinarSignups campaign={aliagads} />
        </TabsContent>

        <TabsContent value="customerwithigads" className="space-y-6">
          <GenericWebinarSignups campaign={customerVideo} />
        </TabsContent>



        <TabsContent value="igadsin" className="space-y-6">
          <GenericWebinarSignups campaign={igadsin} />
        </TabsContent>
        <TabsContent value="audit2027" className="space-y-6">
          <AuditOfferSender />
          <AuditEmailStats />
          <AuditApplications />
        </TabsContent>
        <TabsContent value="igthree" className="space-y-6">
          <GenericWebinarSignups campaign={igthree} />
        </TabsContent>

        <TabsContent value="assertive" className="space-y-6">
          <GenericWebinarSignups campaign={assertive} />
        </TabsContent>

        <TabsContent value="startads" className="space-y-6">
          <StartAdsEmailAutomation />
          <StartAdsShowUpEmails />
          <WebinarRoundBreakdown
            programSlug={startads.programSlug}
            campaignKey="startads"
            sources={[startads.regSource, ...startads.extraSources]}
          />
          <GenericWebinarSignups campaign={startads} />
        </TabsContent>

        <TabsContent value="powerfree" className="space-y-6">
          <StartAdsShowUpEmails programSlug="powerfree" label="PowerFree" basePath="/r/powerfree" source={powerfree.regSource} />
          <WebinarEmailSender
            campaignKey="powerfree"
            programSlug={powerfree.programSlug}
            sources={[powerfree.regSource, ...powerfree.extraSources]}
            signupPath={powerfree.landingPath}
            nextSessionOnly
          />
          <WebinarRoundBreakdown
            programSlug={powerfree.programSlug}
            campaignKey="powerfree"
            sources={[powerfree.regSource, ...powerfree.extraSources]}
          />
          <GenericWebinarSignups campaign={powerfree} />
        </TabsContent>

      </Tabs>
    </div>
  );
}
