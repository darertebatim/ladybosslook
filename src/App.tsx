import React, { Suspense, lazy, useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation, useParams } from "react-router-dom";
import MetaPixelTracker from "@/components/MetaPixelTracker";
import { HelmetProvider } from 'react-helmet-async';
import { AuthProvider } from "@/hooks/useAuth";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { isNativeApp } from "@/lib/platform";
import { registerNavigationCallback, refreshDeviceToken, initializePushNotificationHandlers, clearBadge } from "@/lib/pushNotifications";
import { initializeLocalNotificationHandlers } from "@/lib/localNotifications";
import { supabase } from "@/integrations/supabase/client";
import { Capacitor } from "@capacitor/core";
import { useDeepLinks, checkInitialDeepLink } from "@/hooks/useDeepLinks";
import { initializeRevenueCat } from "@/lib/revenueCat";
import { initializeSocialLogin } from "@/lib/nativeSocialAuth";
import AppLayout from "@/layouts/NativeAppLayout";
import { AppProvidersLayout } from "@/layouts/AppProvidersLayout";
import { AdminLayout } from "@/layouts/AdminLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { idbPersister, shouldDehydrateOfflineQuery, clearOfflineQueryCache } from "@/lib/offline/idbPersister";
import { initOfflineMutationQueue, onMutationFailure, retryFailedMutations } from "@/lib/offline/offlineMutationQueue";
import { registerAllOfflineExecutors } from "@/lib/offline/registerExecutors";
import { toast } from "sonner";

// Page loading fallback - minimal for fast render
const PageLoader = () => (
  <div className="flex items-center justify-center min-h-screen bg-background">
    <Skeleton className="h-8 w-8 rounded-full animate-pulse" />
  </div>
);

// Lazy load app pages (most-used pages in native app)
// Preload tab-bar pages immediately for native — ensures instant navigation
const appHomeImport = import("@/pages/app/AppHome");
const appStoreImport = import("@/pages/app/AppStore");
const appInspireImport = import("@/pages/app/AppInspire");
const appPlayerImport = import("@/pages/app/AppPlayer");
const appChannelsListImport = import("@/pages/app/AppChannelsList");
const appPresenceImport = import("@/pages/app/AppPresence");

const AppHome = lazy(() => appHomeImport);
const AppStore = lazy(() => appStoreImport);
const AppInspire = lazy(() => appInspireImport);
const AppPlayer = lazy(() => appPlayerImport);
const AppChannelsList = lazy(() => appChannelsListImport);
const AppPresence = lazy(() => appPresenceImport);
const AppPrograms = lazy(() => import("@/pages/app/AppPrograms"));
// AppStore eagerly imported above
const AppBrowsePrograms = lazy(() => import("@/pages/app/AppBrowsePrograms"));
const AppCourseDetail = lazy(() => import("@/pages/app/AppCourseDetail"));
const AppProfile = lazy(() => import("@/pages/app/AppProfile"));
// AppPlayer eagerly imported above
const AppWatch = lazy(() => import("@/pages/app/AppWatch"));
const AppVideoPlaylistDetail = lazy(() => import("@/pages/app/AppVideoPlaylistDetail"));
const AppVideoDetail = lazy(() => import("@/pages/app/AppVideoDetail"));
const AppPlaylistDetail = lazy(() => import("@/pages/app/AppPlaylistDetail"));
const AppAudioPlayer = lazy(() => import("@/pages/app/AppAudioPlayer"));
const AppChat = lazy(() => import("@/pages/app/AppChat"));
const AppCoachChat = lazy(() => import("@/pages/app/AppCoachChat"));
// AppChannelsList eagerly imported above
const AppChannelDetail = lazy(() => import("@/pages/app/AppChannelDetail"));
const AppFeedPost = lazy(() => import("@/pages/app/AppFeedPost"));
const AppJournal = lazy(() => import("@/pages/app/AppJournal"));
const AppJournalEntry = lazy(() => import("@/pages/app/AppJournalEntry"));
// Journal redirect components
const JournalRedirect = () => { const navigate = useNavigate(); React.useEffect(() => { navigate('/app/reflections', { replace: true }); }, []); return null; };
const JournalNewRedirect = () => { const navigate = useNavigate(); React.useEffect(() => { navigate('/app/reflections/free-form', { replace: true }); }, []); return null; };
const AppRootRedirect = () => {
  const [target, setTarget] = React.useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const cached =
      localStorage.getItem('rilo:lock-on-rilobiz') === '1' ||
      localStorage.getItem('rilo:admin-lock-on-rilobiz') === '1';
    // If we already know we're locked, redirect immediately.
    return cached ? '/app/rilobiz/app' : null;
  });

  React.useEffect(() => {
    if (target) return;
    let cancelled = false;
    (async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          if (!cancelled) setTarget('/app/path');
          return;
        }
        const { data } = await (supabase as any)
          .from('aperture_user_profile')
          .select('admin_locked, user_locked')
          .eq('user_id', user.id)
          .maybeSingle();
        const locked = !!data?.admin_locked || !!data?.user_locked;
        try {
          if (data?.admin_locked) localStorage.setItem('rilo:admin-lock-on-rilobiz', '1');
          else localStorage.removeItem('rilo:admin-lock-on-rilobiz');
          if (data?.user_locked) localStorage.setItem('rilo:lock-on-rilobiz', '1');
          else localStorage.removeItem('rilo:lock-on-rilobiz');
        } catch {}
        if (!cancelled) setTarget(locked ? '/app/rilobiz/app' : '/app/path');
      } catch {
        if (!cancelled) setTarget('/app/path');
      }
    })();
    return () => { cancelled = true; };
  }, [target]);

  if (!target) return <PageLoader />;
  return <Navigate to={target} replace />;
};
const JournalEntryRedirect = () => { const { entryId } = useParams(); const navigate = useNavigate(); React.useEffect(() => { navigate(`/app/reflections/notes/free/${entryId}`, { replace: true }); }, []); return null; };
const AppTaskCreate = lazy(() => import("@/pages/app/AppTaskCreate"));
// AppInspire eagerly imported above
const AppInspireDetail = lazy(() => import("@/pages/app/AppInspireDetail"));
const AppRoutineCategory = lazy(() => import("@/pages/app/AppRoutineCategory"));
const AppActions = lazy(() => import("@/pages/app/AppActions"));
const AppRoutinePlayerPage = lazy(() => import("@/pages/app/AppRoutinePlayer"));
const AppBreathe = lazy(() => import("@/pages/app/AppBreathe"));
const AppBreatheStats = lazy(() => import("@/pages/app/AppBreatheStats"));
const AppWater = lazy(() => import("@/pages/app/AppWater"));
const AppProtein = lazy(() => import("@/pages/app/AppProtein"));
const AppPeriod = lazy(() => import("@/pages/app/AppPeriod"));
const AppEmotion = lazy(() => import("@/pages/app/AppEmotion"));
const AppEmotionHistory = lazy(() => import("@/pages/app/AppEmotionHistory"));
const AppMood = lazy(() => import("@/pages/app/AppMood"));
const AppMoodHistory = lazy(() => import("@/pages/app/AppMoodHistory"));
// AppPresence eagerly imported above
const AppActionStats = lazy(() => import("@/pages/app/AppActionStats"));
const AppBalance = lazy(() => import("@/pages/app/AppBalance"));
const AppFasting = lazy(() => import("@/pages/app/AppFasting"));
const AppTimer = lazy(() => import("@/pages/app/AppTimer"));
const AppAdminSupport = lazy(() => import("@/pages/app/AppAdminSupport"));
const AppChannelPost = lazy(() => import("@/pages/app/AppChannelPost"));
const AppRate = lazy(() => import("@/pages/app/AppRate"));
const AppSettings = lazy(() => import("@/pages/app/AppSettings"));
const AppOnboarding = lazy(() => import("@/pages/app/AppOnboarding"));
const AppReflections = lazy(() => import("@/pages/app/AppReflections"));
const AppReflectionFlow = lazy(() => import("@/pages/app/AppReflectionFlow"));
const AppReflectionNotes = lazy(() => import("@/pages/app/AppReflectionNotes"));
const AppReflectionNoteDetail = lazy(() => import("@/pages/app/AppReflectionNoteDetail"));
const AppFreeFormReflection = lazy(() => import("@/pages/app/AppFreeFormReflection"));
const AppFreeFormNoteDetail = lazy(() => import("@/pages/app/AppFreeFormNoteDetail"));
const AppAICoach = lazy(() => import("@/pages/app/AppAICoach"));
const AppAIPlanner = lazy(() => import("@/pages/app/AppAIPlanner"));
const AppTasksBank = lazy(() => import("@/pages/app/AppTasksBank"));
const AppTasksBankCategory = lazy(() => import("@/pages/app/AppTasksBankCategory"));
const AppTaskDrafts = lazy(() => import("@/pages/app/AppTaskDrafts"));
const AppFriends = lazy(() => import("@/pages/app/AppFriends"));
const AppHub = lazy(() => import("@/pages/app/AppHub"));
const AppMyRiloPath = lazy(() => import("@/pages/app/AppMyRiloPath"));

const Users = lazy(() => import("@/pages/admin/Users"));
const Enrollment = lazy(() => import("@/pages/admin/Enrollment"));
const Audio = lazy(() => import("@/pages/admin/Audio"));
const VideoAdmin = lazy(() => import("@/pages/admin/VideoAdmin"));
const Communications = lazy(() => import("@/pages/admin/Communications"));
const ProgramsAdmin = lazy(() => import("@/pages/admin/Programs"));
const CalendlyAdmin = lazy(() => import("@/pages/admin/Calendly"));
const FormsAdmin = lazy(() => import("@/pages/admin/Forms"));
const Payments = lazy(() => import("@/pages/admin/Payments"));
const System = lazy(() => import("@/pages/admin/System"));

const Support = lazy(() => import("@/pages/admin/Support"));
const Community = lazy(() => import("@/pages/admin/Community"));
const Tools = lazy(() => import("@/pages/admin/Tools"));
const TasksBank = lazy(() => import("@/pages/admin/TasksBank"));
const SelfCareTwins = lazy(() => import("@/pages/admin/SelfCareTwins"));
const AppTest = lazy(() => import("@/pages/admin/AppTest"));
const NotificationAnalytics = lazy(() => import("@/pages/admin/NotificationAnalytics"));
const PushNotifications = lazy(() => import("@/pages/admin/PushNotifications"));
const Subscriptions = lazy(() => import("@/pages/admin/Subscriptions"));
const BrandDesign = lazy(() => import("@/pages/admin/BrandDesign"));
const BrandMock = lazy(() => import("@/pages/admin/BrandMock"));
const JasperMock = lazy(() => import("@/pages/admin/JasperMock"));
const MyLearningMock = lazy(() => import("@/pages/admin/MyLearningMock"));
const Onboarding = lazy(() => import("@/pages/admin/Onboarding"));
const Banners = lazy(() => import("@/pages/admin/Banners"));
const AudienceLibrary = lazy(() => import("@/pages/admin/AudienceLibrary"));
const Documents = lazy(() => import("@/pages/admin/Documents"));
const ReadingManager = lazy(() => import("@/pages/admin/ReadingManager"));
const QuizzesAdmin = lazy(() => import("@/pages/admin/Quizzes"));
const AnalyticsAdmin = lazy(() => import("@/pages/admin/Analytics"));
const InstructorsAdmin = lazy(() => import("@/pages/admin/Instructors"));
const MyRiloEngine = lazy(() => import("@/pages/admin/MyRiloEngine"));
const TagSchemaPage = lazy(() => import("@/pages/admin/TagSchema"));
const ContentTaggingPage = lazy(() => import("@/pages/admin/ContentTagging"));
const ApertureAdmin = lazy(() => import("@/pages/admin/Aperture"));
const LeadCenter = lazy(() => import("@/pages/admin/LeadCenter"));
const LearnCoursesAdmin = lazy(() => import("@/pages/admin/LearnCourses"));
const AppRead = lazy(() => import("@/pages/app/AppRead"));
const AppReadDetail = lazy(() => import("@/pages/app/AppReadDetail"));
const AppReadReader = lazy(() => import("@/pages/app/AppReadReader"));
const AppLearn = lazy(() => import("@/pages/app/AppLearn"));
const AppLearnCourse = lazy(() => import("@/pages/app/AppLearnCourse"));
const AppLearnLesson = lazy(() => import("@/pages/app/AppLearnLesson"));
const QuizLibrary = lazy(() => import("@/pages/app/QuizLibrary"));
const QuizDetail = lazy(() => import("@/pages/app/QuizDetail"));
const QuizPlay = lazy(() => import("@/pages/app/QuizPlay"));


// Lazy load marketing/landing pages
const Programs = lazy(() => import("@/pages/Programs"));
const About = lazy(() => import("@/pages/About"));
const AssertLanding = lazy(() => import("@/pages/AssertLanding"));
const Auth = lazy(() => import("@/pages/Auth"));
const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
const PublicDedication = lazy(() => import("@/pages/PublicDedication"));
const Unsubscribe = lazy(() => import("@/pages/Unsubscribe"));
const PublicPlaylistGift = lazy(() => import("@/pages/PublicPlaylistGift"));
const BusinessIdeas = lazy(() => import("@/pages/BusinessIdeas"));
const RathusAssessment = lazy(() => import("@/pages/RathusAssessment"));
const BusinessGrowthAccelerator = lazy(() => import("@/pages/BusinessGrowthAccelerator"));
const BusinessStartupAccelerator = lazy(() => import("@/pages/BusinessStartupAccelerator"));
const CourageousWorkshop = lazy(() => import("@/pages/CourageousWorkshop"));
const CourageousCharacter = lazy(() => import("@/pages/CourageousCharacter"));
const ProgramPage = lazy(() => import("@/pages/ProgramPage"));
const EventIrvine = lazy(() => import("@/pages/EventIrvine"));
const ExpressAssert = lazy(() => import("@/pages/ExpressAssert"));
const FreeLive = lazy(() => import("@/pages/FreeLive"));
const One = lazy(() => import("@/pages/One"));
const Five = lazy(() => import("@/pages/Five"));
const Floew = lazy(() => import("@/pages/Floew"));
const ElcLanding = lazy(() => import("@/pages/ElcLanding"));
const Giveaway = lazy(() => import("@/pages/Giveaway"));
const IQMoneyWorkshop = lazy(() => import("@/pages/IQMoneyWorkshop"));
const LadybossAnnouncements = lazy(() => import("@/pages/LadybossAnnouncements"));
const CCWAnnouncements = lazy(() => import("@/pages/CCWAnnouncements"));
const EmpoweredWomanCoaching = lazy(() => import("@/pages/EmpoweredWomanCoaching"));
const EWCBalance = lazy(() => import("@/pages/EWCBalance"));
const EWPlus = lazy(() => import("@/pages/EWPlus"));
const Landing = lazy(() => import("@/pages/Landing"));
const NotFound = lazy(() => import("@/pages/NotFound"));
const PaymentSuccess = lazy(() => import("@/pages/PaymentSuccess"));
const Privacy = lazy(() => import("@/pages/Privacy"));
const DeleteAccount = lazy(() => import("@/pages/DeleteAccount"));
const Terms = lazy(() => import("@/pages/Terms"));
const ThankFreeLive = lazy(() => import("@/pages/ThankFreeLive"));
const ThankOne = lazy(() => import("@/pages/ThankOne"));
const SixTrapsLanding = lazy(() => import("@/pages/SixTrapsLanding"));
const ThankYouSixTraps = lazy(() => import("@/pages/ThankYouSixTraps"));
const IgAdsLanding = lazy(() => import("@/pages/IgAdsLanding"));
const ThankYouIgAds = lazy(() => import("@/pages/ThankYouIgAds"));
const IgAdsGifts = lazy(() => import("@/pages/IgAdsGifts"));
const IgFreeWebinarGifts = lazy(() => import("@/pages/IgFreeWebinarGifts"));
const StartAdsLanding = lazy(() => import("@/pages/StartAdsLanding"));
const IgAdsProgramLanding = lazy(() => import("@/pages/IgAdsProgramLanding"));
const StartAdsThankYou = lazy(() => import("@/pages/StartAdsThankYou"));
import { POWERFREE_WEBINAR, IGFREE_WEBINAR, IGFREE_ALI_WEBINAR } from "@/lib/dedicatedWebinars";
const IgThreeGate = lazy(() => import("@/pages/IgThreeGate"));
const IgThreeWatch = lazy(() => import("@/pages/IgThreeWatch"));
const IgAdsInGate = lazy(() => import("@/pages/IgAdsInGate"));
const Special = lazy(() => import("@/pages/Special"));
const Audit2027 = lazy(() => import("@/pages/Audit2027"));
const Audit2027ThankYou = lazy(() => import("@/pages/Audit2027ThankYou"));
const HolidaySalesLanding = lazy(() => import("@/pages/HolidaySalesLanding"));
const FarewellPage = lazy(() => import("@/pages/FarewellPage"));
const CustomerWithIgAdsLanding = lazy(() => import("@/pages/CustomerWithIgAdsLanding"));
const SmartInstaLanding = lazy(() => import("@/pages/SmartInstaLanding"));
const ThankYouSmartInsta = lazy(() => import("@/pages/ThankYouSmartInsta"));
const GiftsAliLotfiVip = lazy(() => import("@/pages/GiftsAliLotfiVip"));
const Video = lazy(() => import("@/pages/Video"));
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const DashboardChat = lazy(() => import("@/pages/DashboardChat"));
const ProfileAnalyzeForm = lazy(() => import("@/pages/ProfileAnalyzeForm"));
const OneOnOnePage = lazy(() => import("@/pages/OneOnOnePage"));
const SendTestEmail = lazy(() => import("@/pages/SendTestEmail"));
const AppSupport = lazy(() => import("@/pages/AppSupport"));
const CartPage = lazy(() => import("@/pages/CartPage"));
const Rilo = lazy(() => import("@/pages/Rilo"));
const ApertureRouter = lazy(() => import("@/aperture/router"));

// Eagerly imported (small, always needed)
import CalendarRedirect from "@/components/CalendarRedirect";
import Redirect from "@/components/Redirect";
import adsLostChecklist from "@/assets/ads-lost-checklist.pdf.asset.json";
import { IG_ADS_CHECKLIST_PATH } from "@/lib/igFreeGiftMessage";
import Index from "@/pages/Index";
import Overview from "@/pages/admin/Overview";



class ChunkLoadErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    const message = error?.message || "";
    const isChunkLoadError =
      /Failed to fetch dynamically imported module/i.test(message) ||
      /Loading chunk .* failed/i.test(message) ||
      /Importing a module script failed/i.test(message);

    if (!isChunkLoadError) return;

    // If the device is offline, do NOT auto-reload — the reload will fail and
    // leave the user staring at a white screen. Show the friendly fallback UI
    // instead so they can tap Reload once they're back online.
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return;
    }

    // Avoid infinite reload loops.
    const key = "__chunk_reload_ts__";
    const last = Number(sessionStorage.getItem(key) || "0");
    const now = Date.now();
    if (now - last > 30_000) {
      sessionStorage.setItem(key, String(now));
      window.location.reload();
    }
  }

  render() {
    if (!this.state.error) return this.props.children;

    const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;

    return (
      <div className="flex items-center justify-center min-h-screen bg-background p-6">
        <div className="max-w-md w-full space-y-3 text-center">
          <h1 className="text-xl font-semibold">
            {isOffline ? "You're offline" : "App needs a refresh"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isOffline
              ? "We couldn't load part of the app while offline. Reconnect and tap Reload."
              : "We couldn't load a required file (usually after an update). Please reload."}
          </p>
          <div className="flex justify-center">
            <Button
              onClick={() => {
                this.setState({ error: null });
                window.location.reload();
              }}
            >
              Reload
            </Button>
          </div>
          <p className="text-xs text-muted-foreground break-all">
            {this.state.error.message}
          </p>
        </div>
      </div>
    );
  }
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 3 * 60 * 1000, // 3 minutes - data considered fresh
      // Keep in memory long enough for the persister to write to IndexedDB
      // and for tab/route changes to reuse data instead of refetching.
      gcTime: 7 * 24 * 60 * 60 * 1000, // 7 days
      retry: 1, // Only retry once on failure
      refetchOnWindowFocus: false, // Don't refetch on tab focus
      // Refetch in the background when stale, but show cached data immediately
      // so screens render instantly offline. Was 'always' which caused full
      // spinners every navigation.
      refetchOnMount: true,
      // Don't auto-refetch on reconnect — the offline queue handles writes,
      // and screens already mark themselves stale so they refetch on next mount.
      refetchOnReconnect: 'always',
    },
  },
});

// Offline cache + mutation queue (Phase 1+2 of offline-first architecture).
// Cache lives in IndexedDB via `idbPersister` (allowlist of keys defined in
// src/lib/offline/idbPersister.ts). Mutations queued via offlineMutationQueue
// have their executors registered up-front so the drain loop can run any
// queued writes left over from a previous session as soon as we go online.
registerAllOfflineExecutors();
initOfflineMutationQueue();

// Surface a single toast when a mutation has exhausted retries. Per product
// decision ("Only show when something fails") this is the *only* offline
// signal the user normally sees.
if (typeof window !== 'undefined') {
  onMutationFailure((m) => {
    toast.error("Couldn't sync your last change", {
      description: 'Your other changes are safe.',
      duration: 8000,
      action: {
        label: 'Retry',
        onClick: () => { void retryFailedMutations(); },
      },
    });
    console.warn('[Offline] mutation failed permanently:', m);
  });
}

// Native App Router - Registers deep linking navigation callback and refreshes tokens
const NativeAppRedirect = () => {
  const navigate = useNavigate();
  const location = useLocation();
  
  // Initialize Universal Link handler
  useDeepLinks();
  
  useEffect(() => {
    // Register navigation callback for push notification deep linking
    if (isNativeApp()) {
      console.log('[App] Registering navigation callback for push notifications');
      registerNavigationCallback((url: string) => {
        console.log('[App] Navigation callback triggered, navigating to:', url);
        navigate(url);
      });

      // Initialize push notification handlers once
      initializePushNotificationHandlers();
      
      // Initialize local notification handlers for task reminders
      initializeLocalNotificationHandlers((url: string) => {
        console.log('[App] Local notification deep link:', url);
        navigate(url);
      });
      
      // Initialize native social login (Google/Apple)
      initializeSocialLogin();
      
      // Clear badge on app open
      clearBadge();
      
      // Refresh device token on app startup
      const refreshTokenAndInitRC = async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          console.log('[App] Refreshing push notification token for user:', user.id);
          await refreshDeviceToken(user.id);
          // Initialize RevenueCat with user ID
          await initializeRevenueCat(user.id);
        }
      };
      refreshTokenAndInitRC();
      
      // Check if app was launched with a deep link (cold start)
      const handleInitialDeepLink = async () => {
        const initialPath = await checkInitialDeepLink();
        if (initialPath) {
          console.log('[App] App launched with deep link, navigating to:', initialPath);
          navigate(initialPath);
        }
      };
      handleInitialDeepLink();
    }
  }, [navigate]);
  
  return null;
};

// Redirect component for old /app/rituals/:planId routes (backward compat)
const RitualRedirect = () => {
  const { planId } = useParams();
  return <Navigate to={`/app/routines/${planId}`} replace />;
};

// Redirect component for old /app/inspire/:planId routes (backward compat)
const InspireRedirect = () => {
  const { planId } = useParams();
  return <Navigate to={`/app/routines/${planId}`} replace />;
};

// Redirect component for old /app/course/:slug routes
const CourseRedirect = () => {
  const { slug, roundId } = useParams();
  const location = useLocation();
  return <Navigate to={`/app/myprograms/${slug}${roundId ? `/${roundId}` : ''}`} replace state={location.state} />;
};

// Clear old cache key to prevent crash on app update.
// Also clear v4 — superseded by IndexedDB cache (rilo-query-cache-v1).
try { window.localStorage.removeItem('lb-query-cache-v1'); } catch {}
try { window.localStorage.removeItem('lb-query-cache-v2'); } catch {}
try { window.localStorage.removeItem('lb-query-cache-v3'); } catch {}
try { window.localStorage.removeItem('lb-query-cache-v4'); } catch {}

const App = () => (
  <PersistQueryClientProvider
    client={queryClient}
    persistOptions={{
      persister: idbPersister,
      // Keep cached data usable for 7 days offline. Stale data still shows
      // immediately while a background refetch runs when online.
      maxAge: 7 * 24 * 60 * 60 * 1000,
      dehydrateOptions: {
        shouldDehydrateQuery: shouldDehydrateOfflineQuery,
      },
    }}
  >
    <HelmetProvider>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <BrowserRouter>
            <NativeAppRedirect />
            <MetaPixelTracker />
            <ChunkLoadErrorBoundary>
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/programs" element={<Programs />} />
                  <Route path="/about" element={<About />} />
                  <Route path="/appmarketing" element={<Rilo />} />
                  <Route path="/rilo" element={<Navigate to="/appmarketing" replace />} />
                  <Route path="/landing" element={<Landing />} />
                  <Route path="/asac" element={<AssertLanding />} />
                  <Route path="/auth" element={<Auth />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route path="/cart" element={<CartPage />} />
                  <Route path="/unsubscribe" element={<Unsubscribe />} />
                  <Route path="/d/:token" element={<PublicDedication />} />
                  <Route path="/g/:token" element={<PublicPlaylistGift />} />

                  {/* RiloBiz (internal: Aperture) — standalone product surface, isolated tokens */}
                  <Route path="/aperture/*" element={<ApertureRouter />} />
                  <Route path="/rilobiz" element={<Navigate to="/rilobiz/marketing" replace />} />
                  <Route path="/rilobiz/*" element={<ApertureRouter />} />
                  <Route path="/app/rilobiz" element={<Navigate to="/app/rilobiz/app" replace />} />
                  <Route path="/app/rilobiz/*" element={<ApertureRouter />} />
                  
                  {/* Admin Routes */}
                  {!isNativeApp() && (
                    <Route path="/admin" element={<AdminLayout />}>
                      <Route index element={<ProtectedRoute requiredPage="overview"><Overview /></ProtectedRoute>} />
                      <Route path="users" element={<ProtectedRoute requiredPage="users"><Users /></ProtectedRoute>} />
                      <Route path="enrollment" element={<ProtectedRoute requiredPage="enrollment"><Enrollment /></ProtectedRoute>} />
                      <Route path="instructors" element={<ProtectedRoute requiredPage="users"><InstructorsAdmin /></ProtectedRoute>} />
                      <Route path="audio" element={<ProtectedRoute requiredPage="audio"><Audio /></ProtectedRoute>} />
                      <Route path="video" element={<ProtectedRoute requiredPage="audio"><VideoAdmin /></ProtectedRoute>} />
                      <Route path="channels" element={<ProtectedRoute requiredPage="community"><Community /></ProtectedRoute>} />
                      
                      <Route path="communications" element={<ProtectedRoute requiredPage="communications"><Communications /></ProtectedRoute>} />
                      <Route path="leads" element={<ProtectedRoute requiredPage="communications"><LeadCenter /></ProtectedRoute>} />
                      <Route path="pn" element={<ProtectedRoute requiredPage="communications"><PushNotifications /></ProtectedRoute>} />
                       <Route path="programs" element={<ProtectedRoute requiredPage="programs"><ProgramsAdmin /></ProtectedRoute>} />
                       <Route path="calendly" element={<ProtectedRoute requiredPage="programs"><CalendlyAdmin /></ProtectedRoute>} />
                       <Route path="forms" element={<ProtectedRoute requiredPage="programs"><FormsAdmin /></ProtectedRoute>} />
                       <Route path="learn" element={<ProtectedRoute requiredPage="programs"><LearnCoursesAdmin /></ProtectedRoute>} />
                      <Route path="payments" element={<ProtectedRoute requiredPage="payments"><Payments /></ProtectedRoute>} />
                      <Route path="subscriptions" element={<ProtectedRoute requiredPage="payments"><Subscriptions /></ProtectedRoute>} />
                      <Route path="brand" element={<ProtectedRoute requiredPage="system"><BrandDesign /></ProtectedRoute>} />
                      <Route path="brand/mock" element={<ProtectedRoute requiredPage="system"><BrandMock /></ProtectedRoute>} />
                      <Route path="brand/jasper-mock" element={<ProtectedRoute requiredPage="system"><JasperMock /></ProtectedRoute>} />
                      <Route path="brand/learning-mock" element={<ProtectedRoute requiredPage="system"><MyLearningMock /></ProtectedRoute>} />
                      <Route path="support" element={<ProtectedRoute requiredPage="support"><Support /></ProtectedRoute>} />
                      <Route path="system" element={<ProtectedRoute requiredPage="system"><System /></ProtectedRoute>} />
                      
                      <Route path="tools" element={<ProtectedRoute requiredPage="tools"><Tools /></ProtectedRoute>} />
                      <Route path="tools/tasks" element={<ProtectedRoute requiredPage="tools"><TasksBank /></ProtectedRoute>} />
                      <Route path="tools/self-care-twins" element={<ProtectedRoute requiredPage="tools"><SelfCareTwins /></ProtectedRoute>} />
                      <Route path="tools/notifications" element={<ProtectedRoute requiredPage="tools"><NotificationAnalytics /></ProtectedRoute>} />
                      <Route path="onboarding" element={<ProtectedRoute requiredPage="tools"><Onboarding /></ProtectedRoute>} />
                      
                      <Route path="banners" element={<ProtectedRoute requiredPage="communications"><Banners /></ProtectedRoute>} />
                      <Route path="audiences" element={<ProtectedRoute requiredPage="communications"><AudienceLibrary /></ProtectedRoute>} />
                      <Route path="app" element={<ProtectedRoute requiredPage="system"><AppTest /></ProtectedRoute>} />
                      <Route path="documents" element={<ProtectedRoute requiredPage="system"><Documents /></ProtectedRoute>} />
                      <Route path="read" element={<ProtectedRoute requiredPage="tools"><ReadingManager /></ProtectedRoute>} />
                      <Route path="quizzes" element={<ProtectedRoute requiredPage="tools"><QuizzesAdmin /></ProtectedRoute>} />
                      <Route path="analytics" element={<ProtectedRoute requiredPage="overview"><AnalyticsAdmin /></ProtectedRoute>} />
                      <Route path="my-rilo" element={<ProtectedRoute requiredPage="tools"><MyRiloEngine /></ProtectedRoute>} />
                      <Route path="tags/schema" element={<Navigate to="/admin/tags/content" replace />} />
                      <Route path="tags/content" element={<ProtectedRoute requiredPage="tools"><ContentTaggingPage /></ProtectedRoute>} />
                      <Route path="aperture" element={<ProtectedRoute requiredPage="system"><ApertureAdmin /></ProtectedRoute>} />
                    </Route>
                  )}
                  
                  <Route path="/video" element={<Video />} />
                  <Route path="/expressassert" element={<ExpressAssert />} />
                  <Route path="/business-ideas" element={<BusinessIdeas />} />
                  <Route path="/business-growth-accelerator" element={<BusinessGrowthAccelerator />} />
                  <Route path="/business-startup-accelerator" element={<BusinessStartupAccelerator />} />
                  {!isNativeApp() && <Route path="/event-irvine" element={<EventIrvine />} />}
                  {!isNativeApp() && <Route path="/ccw" element={<CourageousWorkshop />} />}
                  {!isNativeApp() && <Route path="/cc" element={<CourageousCharacter />} />}
                  {!isNativeApp() && <Route path="/payment-success" element={<PaymentSuccess />} />}
                  <Route path="/privacy" element={<Privacy />} />
                  <Route path="/delete-account" element={<DeleteAccount />} />
                  <Route path="/terms" element={<Terms />} />
                  <Route path="/refund-policy" element={<Navigate to="/terms#refunds" replace />} />
                  <Route path="/terms-of-service" element={<Navigate to="/terms" replace />} />
                  <Route path="/sms-terms" element={<Navigate to="/terms#messaging" replace />} />
                  <Route path="/appsupport" element={<AppSupport />} />
                  <Route path="/giveaway" element={<Giveaway />} />
                  {!isNativeApp() && <Route path="/ewc" element={<EmpoweredWomanCoaching />} />}
                  {!isNativeApp() && <Route path="/ewcnow" element={<EmpoweredWomanCoaching />} />}
                  {!isNativeApp() && <Route path="/ewc-balance" element={<EWCBalance />} />}
                  {!isNativeApp() && <Route path="/ewplus" element={<EWPlus />} />}
                  <Route path="/announcements/coaching" element={<LadybossAnnouncements />} />
                  <Route path="/announcements/ccw" element={<CCWAnnouncements />} />
                  {!isNativeApp() && <Route path="/freelive" element={<FreeLive />} />}
                  {!isNativeApp() && <Route path="/one" element={<One />} />}
                  {!isNativeApp() && <Route path="/five" element={<Five />} />}
                  {!isNativeApp() && <Route path="/floew" element={<Floew />} />}
                  {!isNativeApp() && <Route path="/elclanding" element={<ElcLanding />} />}
                  {!isNativeApp() && <Route path="/thankfreelive" element={<ThankFreeLive />} />}
                  {!isNativeApp() && <Route path="/thankone" element={<ThankOne />} />}
                  {!isNativeApp() && <Route path="/sixtraps" element={<SixTrapsLanding />} />}
                  {!isNativeApp() && <Route path="/thankyousixtraps" element={<ThankYouSixTraps />} />}
                  {/* Legacy pre pages redirect to thank-you pages (old emails still link here) */}
                  {!isNativeApp() && <Route path="/presixtraps" element={<Navigate to="/thankyousixtraps" replace />} />}
                  {!isNativeApp() && <Route path="/l/igadsfree" element={<IgAdsLanding />} />}
                  {!isNativeApp() && <Route path="/l/igadsfree/thankyou" element={<ThankYouIgAds />} />}
                  {!isNativeApp() && <Route path="/l/igadsfree/pre" element={<Navigate to="/l/igadsfree/thankyou" replace />} />}
                  {!isNativeApp() && <Route path="/l/aliagads" element={<IgAdsLanding basePath="/l/aliagads" />} />}
                  {!isNativeApp() && <Route path="/l/aliagads/thankyou" element={<ThankYouIgAds />} />}
                  {!isNativeApp() && <Route path="/l/igads/gifts" element={<IgAdsGifts />} />}
                  {!isNativeApp() && <Route path="/l/customerwithigads" element={<CustomerWithIgAdsLanding />} />}
                  {!isNativeApp() && <Route path="/l/igadsprogram" element={<IgAdsProgramLanding />} />}
                  {!isNativeApp() && <Route path="/l/igadsvsl" element={<IgAdsProgramLanding variant="short" />} />}
                  <Route path="/l/igadsvsl/:tierSlug" element={<IgAdsProgramLanding variant="short" />} />
                  <Route path="/l/startads" element={<StartAdsLanding />} />
                  <Route path="/l/startads/thankyou" element={<StartAdsThankYou />} />
                  {!isNativeApp() && <Route path="/l/igfreewebinar" element={<IgAdsLanding basePath="/l/igfreewebinar" campaign={IGFREE_WEBINAR} />} />}
                  {!isNativeApp() && <Route path="/l/igfreewebinar/thankyou" element={<ThankYouIgAds campaign={IGFREE_WEBINAR} />} />}
                  {!isNativeApp() && <Route path="/l/igfreewebinarali" element={<IgAdsLanding basePath="/l/igfreewebinarali" campaign={IGFREE_ALI_WEBINAR} />} />}
                  {!isNativeApp() && <Route path="/l/igfreewebinarali/thankyou" element={<ThankYouIgAds campaign={IGFREE_ALI_WEBINAR} />} />}
                  <Route path="/l/igfreewebinar/gifts" element={<IgFreeWebinarGifts />} />
                  <Route path="/l/igfreewebinarali/gifts" element={<IgFreeWebinarGifts />} />
                  <Route path={IG_ADS_CHECKLIST_PATH} element={<Redirect to={adsLostChecklist.url} />} />
                  <Route path="/r/powerfree" element={<IgAdsLanding basePath="/r/powerfree" campaign={POWERFREE_WEBINAR} />} />
                  <Route path="/r/powerfree/thankyou" element={<ThankYouIgAds campaign={POWERFREE_WEBINAR} />} />
                  {!isNativeApp() && <Route path="/r/powerfree/gifts" element={<IgAdsGifts campaign={POWERFREE_WEBINAR} />} />}
                  {!isNativeApp() && <Route path="/r/powerfree/giftsvip" element={<GiftsAliLotfiVip />} />}
                  <Route path="/l/igthree" element={<IgThreeGate />} />
                  <Route path="/l/igadsin" element={<IgAdsInGate />} />
                  <Route path="/l/special" element={<Special />} />
                  <Route path="/l/audit2027" element={<Audit2027 />} />
                  <Route path="/l/audit2027/thankyou" element={<Audit2027ThankYou />} />
                  <Route path="/l/holidaysales" element={<HolidaySalesLanding />} />
                  <Route path="/l/igthree/watch" element={<IgThreeWatch />} />
                  <Route path="/l/farewell" element={<FarewellPage />} />
                  <Route path="/l/assertive" element={<CustomerWithIgAdsLanding videoId="GcZQl7TGk48" source="assertive_waitlist" metaEvent="AssertiveLead" />} />
                  {!isNativeApp() && <Route path="/smartinstaframework" element={<SmartInstaLanding />} />}
                  {!isNativeApp() && <Route path="/thankyousmartinstaframework" element={<ThankYouSmartInsta />} />}
                  {!isNativeApp() && <Route path="/giftsalilotfivip" element={<GiftsAliLotfiVip />} />}
                  {!isNativeApp() && <Route path="/iqmoney" element={<IQMoneyWorkshop />} />}
                  <Route path="/rathus" element={<RathusAssessment />} />


                  <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                  <Route path="/dashboard/chat" element={<ProtectedRoute><DashboardChat /></ProtectedRoute>} />
                  <Route path="/dashboard/forms/profileanalyze" element={<ProtectedRoute><ProfileAnalyzeForm /></ProtectedRoute>} />
                  <Route path="/dashboard/one-on-one" element={<ProtectedRoute><OneOnOnePage /></ProtectedRoute>} />
                  <Route path="/dashboard/one-on-one/:slug" element={<ProtectedRoute><OneOnOnePage /></ProtectedRoute>} />

                  
                  {/* All /app/* routes wrapped with Audio + Focus player providers */}
                  <Route element={<AppProvidersLayout />}>
                    {/* Full-screen pages - Outside of AppLayout so no tab bar */}
                    <Route path="/app/journal/new" element={<JournalNewRedirect />} />
                    <Route path="/app/journal/:entryId" element={<JournalEntryRedirect />} />
                    <Route path="/app/home/new" element={<ProtectedRoute><AppTaskCreate /></ProtectedRoute>} />
                    <Route path="/app/home/edit/:taskId" element={<ProtectedRoute><AppTaskCreate /></ProtectedRoute>} />
                    <Route path="/app/channels/post/:postId" element={<ProtectedRoute><AppFeedPost /></ProtectedRoute>} />
                    <Route path="/app/breathe" element={<ProtectedRoute><AppBreathe /></ProtectedRoute>} />
                    <Route path="/app/breathe/stats" element={<ProtectedRoute><AppBreatheStats /></ProtectedRoute>} />
                    <Route path="/app/water" element={<ProtectedRoute><AppWater /></ProtectedRoute>} />
                    <Route path="/app/protein" element={<ProtectedRoute><AppProtein /></ProtectedRoute>} />
                    <Route path="/app/period" element={<ProtectedRoute><AppPeriod /></ProtectedRoute>} />
                    <Route path="/app/emotion" element={<ProtectedRoute><AppEmotion /></ProtectedRoute>} />
                    <Route path="/app/emotion/history" element={<ProtectedRoute><AppEmotionHistory /></ProtectedRoute>} />
                    <Route path="/app/mood" element={<ProtectedRoute><AppMood /></ProtectedRoute>} />
                    <Route path="/app/mood/history" element={<ProtectedRoute><AppMoodHistory /></ProtectedRoute>} />
                    <Route path="/app/presence" element={<ProtectedRoute><AppPresence /></ProtectedRoute>} />
                    <Route path="/app/action-stats" element={<ProtectedRoute><AppActionStats /></ProtectedRoute>} />
                    <Route path="/app/balance" element={<ProtectedRoute><AppBalance /></ProtectedRoute>} />
                    <Route path="/app/fasting" element={<ProtectedRoute><AppFasting /></ProtectedRoute>} />
                    <Route path="/app/timer" element={<ProtectedRoute><AppTimer /></ProtectedRoute>} />
                    <Route path="/app/support" element={<ProtectedRoute><AppAdminSupport /></ProtectedRoute>} />
                    <Route path="/app/channels/new" element={<ProtectedRoute><AppChannelPost /></ProtectedRoute>} />
                    <Route path="/app/rate" element={<ProtectedRoute><AppRate /></ProtectedRoute>} />
                    <Route path="/app/settings" element={<ProtectedRoute><AppSettings /></ProtectedRoute>} />
                    <Route path="/app/friends" element={<ProtectedRoute><AppFriends /></ProtectedRoute>} />
                    <Route path="/app/hub" element={<ProtectedRoute><AppHub /></ProtectedRoute>} />
                    <Route path="/app/onboarding/:flowId" element={<AppOnboarding />} />
                    <Route path="/app/reflections/notes/free/:noteId" element={<ProtectedRoute><AppFreeFormNoteDetail /></ProtectedRoute>} />
                    <Route path="/app/reflections/notes/:reflectionId" element={<ProtectedRoute><AppReflectionNoteDetail /></ProtectedRoute>} />
                    <Route path="/app/reflections/free-form" element={<ProtectedRoute><AppFreeFormReflection /></ProtectedRoute>} />
                    <Route path="/app/reflections/:reflectionId" element={<ProtectedRoute><AppReflectionFlow /></ProtectedRoute>} />
                    <Route path="/app/ai" element={<ProtectedRoute><AppAICoach /></ProtectedRoute>} />
                    <Route path="/app/aiplanner" element={<ProtectedRoute><AppAIPlanner /></ProtectedRoute>} />
                    <Route path="/app/read/:id" element={<ProtectedRoute><AppReadDetail /></ProtectedRoute>} />
                    <Route path="/app/read/:id/reader" element={<ProtectedRoute><AppReadReader /></ProtectedRoute>} />
                     <Route path="/app/quiz/:slug" element={<ProtectedRoute><QuizDetail /></ProtectedRoute>} />
                     <Route path="/app/quiz/:slug/play" element={<ProtectedRoute><QuizPlay /></ProtectedRoute>} />
                     {/* Redirect old feed post route */}
                    <Route path="/app/feed/post/:postId" element={<Navigate to="/app/channels/post/:postId" replace />} />
                    
                    {/* App Routes */}
                    <Route path="/app" element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
                      <Route index element={<AppRootRedirect />} />
                      <Route path="home" element={<AppHome />} />
                      <Route path="path" element={<AppMyRiloPath />} />
                      <Route path="my-rilo" element={<Navigate to="/app/path" replace />} />
                      <Route path="myprograms" element={<AppPrograms />} />
                      <Route path="programs" element={<Navigate to="/app/myprograms" replace />} />
                      <Route path="tools" element={<AppStore />} />
                      <Route path="explore" element={<Navigate to="/app/tools" replace />} />
                      <Route path="browse" element={<Navigate to="/app/tools" replace />} />
                      <Route path="academy" element={<AppBrowsePrograms />} />
                      <Route path="browse-programs" element={<Navigate to="/app/academy" replace />} />
                      <Route path="myprograms/:slug" element={<AppCourseDetail />} />
                      <Route path="myprograms/:slug/:roundId" element={<AppCourseDetail />} />
                      {/* Backward compat redirects for old /app/programs/ and /app/course/ URLs */}
                      <Route path="programs/:slug/:roundId" element={<CourseRedirect />} />
                      <Route path="programs/:slug" element={<CourseRedirect />} />
                      {/* Backward compat redirects for old /app/course/ URLs */}
                      <Route path="course/:slug/:roundId" element={<CourseRedirect />} />
                      <Route path="course/:slug" element={<CourseRedirect />} />
                      <Route path="player" element={<AppPlayer />} />
                      <Route path="player/playlist/:playlistId" element={<AppPlaylistDetail />} />
                      <Route path="player/:audioId" element={<AppAudioPlayer />} />
                      <Route path="watch" element={<AppWatch />} />
                      <Route path="watch/playlist/:playlistId" element={<AppVideoPlaylistDetail />} />
                      <Route path="watch/video/:videoId" element={<AppVideoDetail />} />
                      <Route path="chat" element={<AppChat />} />
                      <Route path="coach-chat" element={<AppCoachChat />} />
                      <Route path="channels" element={<AppChannelsList />} />
                      <Route path="channels/:slug" element={<AppChannelDetail />} />
                      {/* Redirect old feed route */}
                      <Route path="feed" element={<Navigate to="/app/channels" replace />} />
                      <Route path="journal" element={<JournalRedirect />} />
                      <Route path="reflections" element={<AppReflections />} />
                      <Route path="reflections/notes" element={<AppReflectionNotes />} />
                      <Route path="routines" element={<AppInspire />} />
                      <Route path="routines/category/:categorySlug" element={<AppRoutineCategory />} />
                      <Route path="routines/:planId" element={<AppInspireDetail />} />
                      <Route path="actions" element={<AppActions />} />
                      <Route path="tasksbank" element={<AppTasksBank />} />
                      <Route path="tasksbank/:categorySlug" element={<AppTasksBankCategory />} />
                      <Route path="projects" element={<AppTaskDrafts />} />
                      <Route path="quizzes" element={<QuizLibrary />} />
                      <Route path="read" element={<AppRead />} />
                      <Route path="learn" element={<AppLearn />} />
                      <Route path="learn/:courseId" element={<AppLearnCourse />} />
                      <Route path="learn/:courseId/:lessonId" element={<AppLearnLesson />} />
                      <Route path="routineplayer" element={<AppRoutinePlayerPage />} />
                      {/* Redirects for backward compatibility with older app versions */}
                      <Route path="rituals" element={<Navigate to="/app/routines" replace />} />
                      <Route path="rituals/:planId" element={<RitualRedirect />} />
                      <Route path="inspire" element={<Navigate to="/app/routines" replace />} />
                      <Route path="inspire/:planId" element={<InspireRedirect />} />
                      <Route path="myprofile" element={<AppProfile />} />
                      <Route path="profile" element={<Navigate to="/app/myprofile" replace />} />
                      {/* Legacy routes - redirect to home */}
                    </Route>
                  </Route>
                  
                  <Route path="/calendar" element={<CalendarRedirect />} />
                  <Route path="/send-test-email" element={<SendTestEmail />} />
                  <Route path="/firststepbonus" element={<Redirect to="https://mnukhzjcvbwpvktxqlej.supabase.co/storage/v1/object/public/documents/RightsnboundariesLadybossgift.pdf" />} />
                  <Route path="/fnpbonus" element={<Redirect to="https://mnukhzjcvbwpvktxqlej.supabase.co/storage/v1/object/public/documents/fnpbonus.pdf" />} />
                  
                  {/* Dynamic program routes - must be before catch-all */}
                  {!isNativeApp() && <Route path="/:slug" element={<ProgramPage />} />}
                  {!isNativeApp() && <Route path="/:slug/:tierSlug" element={<ProgramPage />} />}
                  
                  {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </ChunkLoadErrorBoundary>
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </HelmetProvider>
  </PersistQueryClientProvider>
);

export default App;
