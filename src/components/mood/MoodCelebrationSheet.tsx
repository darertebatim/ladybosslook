import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { FluentEmoji } from '@/components/ui/FluentEmoji';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import {
  Sheet,
  SheetContent,
} from '@/components/ui/sheet';
import { useRoutinePlayerContext } from '@/components/app/RoutinePlayerProvider';
import { Share2, X } from 'lucide-react';
import { useShareContent } from '@/hooks/useShareContent';
import { triggerSoftReview } from '@/lib/appReview';
import { getMoodReturnTo } from '@/lib/moodNavigation';

import journalImg from '@/assets/mood-card-journal.png';
import breathingImg from '@/assets/mood-card-breathing.png';
import reflectImg from '@/assets/mood-card-reflect.png';
import talkImg from '@/assets/mood-card-talk.png';

interface MoodData {
  value: string;
  emoji: string;
  bgColor: string;
}

const MOOD_CONFIG: Record<string, MoodData> = {
  great: { value: 'great', emoji: '😄', bgColor: 'bg-yellow-100' },
  good: { value: 'good', emoji: '🙂', bgColor: 'bg-green-100' },
  okay: { value: 'okay', emoji: '😐', bgColor: 'bg-blue-100' },
  not_great: { value: 'not_great', emoji: '😔', bgColor: 'bg-purple-100' },
  bad: { value: 'bad', emoji: '😢', bgColor: 'bg-red-100' },
};

const ACTIONS = [
  { labelKey: 'moodPage.celebration.actions.journal', image: journalImg, routeKey: 'journal' as const, route: undefined as string | undefined },
  { labelKey: 'moodPage.celebration.actions.breathe', image: breathingImg, route: '/app/breathe', routeKey: undefined as 'journal' | undefined },
  { labelKey: 'moodPage.celebration.actions.reflect', image: reflectImg, route: '/app/reflections', routeKey: undefined as 'journal' | undefined },
  { labelKey: 'moodPage.celebration.actions.talk', image: talkImg, route: '/app/channels', routeKey: undefined as 'journal' | undefined },
];

interface MoodCelebrationSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mood: string | null;
  onDone: () => void;
  onActionClick?: (route: string) => boolean; // return true to intercept navigation
}

export function MoodCelebrationSheet({
  open,
  onOpenChange,
  mood,
  onDone,
  onActionClick,
}: MoodCelebrationSheetProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = getMoodReturnTo(location.state as { from?: string } | null);
  const moodData = mood ? MOOD_CONFIG[mood] : null;
  const moodLabel = mood ? t(`moodPage.moods.${mood}`, { defaultValue: mood }) : '';
  const celebrationText = mood ? t(`moodPage.celebration.${mood}`, { defaultValue: '' }) : '';

  // Fire only for positive moods (great/good) — avoid prompting after negative check-ins
  useEffect(() => {
    if (!open || !mood) return;
    const positive = ['great', 'good', 'amazing', 'happy'];
    if (positive.includes(mood.toLowerCase())) {
      setTimeout(() => triggerSoftReview('mood_positive'), 1500);
    }
  }, [open, mood]);

  const { handleShare } = useShareContent({
    title: t('moodPage.celebration.shareTitle'),
    text: mood
      ? t('moodPage.celebration.shareText', { mood: moodLabel.toLowerCase() })
      : t('moodPage.celebration.shareTextFallback'),
    source: 'mood_checkin',
    contentId: mood ?? undefined,
  });

  let routinePlayer: { isActive: boolean; isMinimized: boolean; maximize: () => void; completeTask: () => void } | null = null;
  try { routinePlayer = useRoutinePlayerContext(); } catch { /* provider not available */ }
  const hasActivePlayer = routinePlayer?.isActive && routinePlayer?.isMinimized;

  const handleAction = (action: typeof ACTIONS[number]) => {
    haptic.medium();
    const route = action.routeKey === 'journal' 
      ? `/app/reflections/free-form?mood=${mood}` 
      : action.route || returnTo;
    
    // If interceptor returns true, don't navigate yet
    if (onActionClick?.(route)) {
      onOpenChange(false);
      return;
    }
    
    onOpenChange(false);
    navigate(route, { replace: true, state: { from: returnTo } });
  };

  const handleDone = () => {
    haptic.light();
    onOpenChange(false);
    if (hasActivePlayer) {
      navigate(returnTo, { replace: true });
      routinePlayer!.maximize();
      return;
    }
    if (onActionClick?.(returnTo)) {
      return;
    }
    onDone();
  };

  if (!moodData) return null;

  return (
    <Sheet open={open} onOpenChange={(isOpen) => {
        if (!isOpen) {
          handleDone();
          return;
        }
        onOpenChange(isOpen);
      }}>
      <SheetContent 
        side="bottom" 
        hideCloseButton
        onInteractOutside={(e) => { e.preventDefault(); handleDone(); }}
        onEscapeKeyDown={(e) => { e.preventDefault(); handleDone(); }}
        className={cn(
          "app-theme rounded-t-3xl border-0 px-5 pt-8 pb-6",
          moodData.bgColor
        )}
        style={{ paddingBottom: 'calc(24px + env(safe-area-inset-bottom, 0px))' }}
      >
        {/* Custom X — routes through handleDone to honor returnTo */}
        <button
          type="button"
          onClick={handleDone}
          aria-label={t('common.close', { defaultValue: 'Close' })}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/70 text-black shadow-ios backdrop-blur-sm transition-opacity active:opacity-60"
        >
          <X className="h-4 w-4" />
        </button>
        {/* Header: Emoji + Text */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className={cn(
            "w-16 h-16 rounded-full flex items-center justify-center mb-3",
            moodData.bgColor.replace('100', '200')
          )}>
            <FluentEmoji emoji={moodData.emoji} size={40} />
          </div>
          <p className="text-base font-semibold text-black mb-1">
            {celebrationText}
          </p>
          <h2 className="text-xl font-bold text-foreground leading-snug">
            {t('moodPage.celebration.heading')}
          </h2>
        </div>

        {/* Quick actions below the main button */}
        {/* Share (secondary) + Back to Home (main) */}
        <div className="flex items-center gap-2.5 mb-4">
          <Button
            variant="ghost"
            onClick={() => { haptic.light(); handleShare(); }}
            className="h-14 w-14 flex-shrink-0 rounded-full bg-white text-black active:bg-white/90 text-sm font-semibold shadow-ios"
            aria-label={t('moodPage.celebration.shareAria')}
          >
            <Share2 className="w-5 h-5" />
          </Button>
          <Button
            variant="ghost"
            onClick={handleDone}
            className="flex-1 h-16 rounded-full bg-gradient-orange text-white shadow-ios active:scale-[0.98] transition-transform text-lg font-bold flex items-center justify-center gap-2.5"
          >
            <FluentEmoji emoji={hasActivePlayer ? '▶️' : '🏠'} size={22} />
            <span>{hasActivePlayer ? t('moodPage.celebration.continueRoutine') : t('moodPage.celebration.backToHomePlanner')}</span>
          </Button>
        </div>

        {/* 4 cards in one row, equal height */}
        <div className="grid grid-cols-4 gap-2">
          {ACTIONS.map((action) => {
            const label = t(action.labelKey);
            return (
            <button
              key={action.labelKey}
              onClick={() => handleAction(action)}
              className={cn(
                "flex flex-col items-center justify-between h-[96px] rounded-2xl px-1 pt-3 pb-2",
                "bg-background/90 backdrop-blur-sm",
                "active:scale-[0.96] transition-all",
              )}
            >
              <img
                src={action.image}
                alt={label}
                className="w-12 h-12 object-contain"
              />
              <span className="text-[11px] font-semibold text-foreground text-center leading-tight line-clamp-2">
                {label}
              </span>
            </button>
            );
          })}
        </div>
      </SheetContent>
    </Sheet>
  );
}
