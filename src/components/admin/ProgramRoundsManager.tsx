import { useState, useRef, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { syncSessionsToGoogleCalendar } from "@/lib/googleCalendarSync";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Calendar, Plus, Trash2, Edit, Video, FolderOpen, CalendarDays, ListChecks, Copy, Pause, FastForward, MessageSquare, Link2, Unlink } from "lucide-react";
import { SessionsManager } from "./SessionsManager";
import { RoundPlaylistsManager } from "./RoundPlaylistsManager";
import { RoundCoursesManager } from "./RoundCoursesManager";
import { format } from "date-fns";
import { toZonedTime, fromZonedTime } from "date-fns-tz";
import { Textarea } from "@/components/ui/textarea";
import { MediaLibraryPicker } from "@/components/admin/MediaLibraryPicker";

interface ProgramRound {
  id: string;
  program_slug: string;
  round_name: string;
  round_number: number;
  start_date: string;
  end_date: string | null;
  status: 'upcoming' | 'active' | 'completed';
  max_students: number | null;
  google_meet_link: string | null;
  google_drive_link: string | null;
  first_session_date: string | null;
  first_session_duration: number | null;
  first_session_is_google_meet: boolean;
  important_message: string | null;
  whatsapp_support_number: string | null;
  audio_playlist_id: string | null;
  video_url: string | null;
  drip_offset_days: number;
  is_self_paced: boolean;
  auto_create_feed_channel?: boolean;
}

interface RoundFormData {
  program_slug: string;
  round_name: string;
  round_number: number;
  start_date: string;
  end_date: string;
  status: 'upcoming' | 'active' | 'completed';
  max_students: string;
  google_meet_link: string;
  google_drive_link: string;
  first_session_date: string;
  first_session_duration: string;
  first_session_timezone: string;
  first_session_is_google_meet: boolean;
  important_message: string;
  support_link_url: string;
  support_link_label: string;
  audio_playlist_id: string;
  video_url: string;
  is_self_paced: boolean;
  auto_create_feed_channel: boolean;
  in_app_support_enabled: boolean;
  desktop_link_enabled: boolean;
}

export const ProgramRoundsManager = ({ filterSlug, onClearFilter }: { filterSlug?: string | null; onClearFilter?: () => void } = {}) => {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [managingSessionsRound, setManagingSessionsRound] = useState<ProgramRound | null>(null);
  
  const [isFormDialogOpen, setIsFormDialogOpen] = useState(false);
  
  // Notify students dialog state
  const [showNotifyDialog, setShowNotifyDialog] = useState(false);
  const lastSavedRoundRef = useRef<{ id: string; program_slug: string } | null>(null);
  const duplicateSourceRef = useRef<string | null>(null);
  
  // Drip adjustment dialog state
  const [adjustingDripRound, setAdjustingDripRound] = useState<ProgramRound | null>(null);
  const [dripAdjustmentType, setDripAdjustmentType] = useState<'freeze' | 'forward'>('freeze');
  const [dripAdjustmentDays, setDripAdjustmentDays] = useState<string>('7');
  
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'program' | 'round'>('newest');

  // Channel management dialog state
  const [channelRound, setChannelRound] = useState<ProgramRound | null>(null);
  const [selectedChannelId, setSelectedChannelId] = useState<string>("");

  
  const [formData, setFormData] = useState<RoundFormData>({
    program_slug: "",
    round_name: "",
    round_number: 1,
    start_date: "",
    end_date: "",
    status: "upcoming",
    max_students: "",
    google_meet_link: "",
    google_drive_link: "",
    first_session_date: "",
    first_session_duration: "90",
    first_session_timezone: "America/Los_Angeles",
    first_session_is_google_meet: true,
    important_message: "",
    support_link_url: "",
    support_link_label: "",
    audio_playlist_id: "none",
    video_url: "",
    is_self_paced: false,
    auto_create_feed_channel: true,
      in_app_support_enabled: false,
      desktop_link_enabled: false,
  });

  // Fetch programs for dropdown
  const { data: programs } = useQuery({
    queryKey: ["programs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("program_catalog")
        .select("slug, title, delivery_method")
        .eq("is_active", true)
        .eq("delivery_method", "live-online")
        .order("title");
      
      if (error) throw error;
      return data;
    },
  });

  // Fetch audio playlists for dropdown
  const { data: playlists } = useQuery({
    queryKey: ["audio-playlists"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audio_playlists")
        .select("id, name, program_slug")
        .order("name");
      
      if (error) throw error;
      return data;
    },
  });

  // Fetch rounds
  const { data: rounds, isLoading } = useQuery({
    queryKey: ["program-rounds"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("program_rounds")
        .select("*");
      
      if (error) throw error;
      return data as ProgramRound[];
    },
  });

  // Fetch chat channels (to show/link round channels)
  const { data: channels } = useQuery({
    queryKey: ["admin-round-feed-channels"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("feed_channels")
        .select("id, name, slug, type, round_id, program_slug, is_archived")
        .order("name");
      if (error) throw error;
      return data as Array<{
        id: string;
        name: string;
        slug: string;
        type: string;
        round_id: string | null;
        program_slug: string | null;
        is_archived: boolean;
      }>;
    },
  });

  const channelByRoundId = useMemo(() => {
    const map: Record<string, { id: string; name: string; slug: string; is_archived: boolean }> = {};
    (channels || []).forEach((c) => {
      if (c.round_id) map[c.round_id] = { id: c.id, name: c.name, slug: c.slug, is_archived: c.is_archived };
    });
    return map;
  }, [channels]);

  const channelForRound = (r: ProgramRound | null | undefined) => {
    if (!r) return undefined;
    const sharedId = (r as any).community_channel_id as string | null;
    if (sharedId) {
      const c = (channels || []).find((x) => x.id === sharedId);
      if (c) return { id: c.id, name: c.name, slug: c.slug, is_archived: c.is_archived };
    }
    return channelByRoundId[r.id];
  };

  // Create a channel for an existing round
  const createRoundChannelMutation = useMutation({
    mutationFn: async (round: ProgramRound) => {
      const programTitle = programs?.find(p => p.slug === round.program_slug)?.title || round.program_slug;
      const baseSlug = `${round.program_slug}-round-${round.round_number}`.toLowerCase().replace(/\s+/g, '-');
      let slug = baseSlug;
      if ((channels || []).some(c => c.slug === slug)) {
        slug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
      }
      const { error } = await supabase.from("feed_channels").insert({
        name: `${programTitle} - ${round.round_name}`,
        slug,
        type: 'round',
        program_slug: round.program_slug,
        round_id: round.id,
        allow_reactions: true,
        allow_comments: true,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-round-feed-channels"] });
      queryClient.invalidateQueries({ queryKey: ["admin-feed-channels"] });
      queryClient.invalidateQueries({ queryKey: ["feed-channels"] });
      toast.success("Channel created and linked to this round");
      setChannelRound(null);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  // Link / unlink a channel to a round. Existing channels are shared via
  // program_rounds.community_channel_id so one channel can serve many rounds.
  const linkChannelMutation = useMutation({
    mutationFn: async ({ channelId, round, unlinkRound }: { channelId: string; round: ProgramRound | null; unlinkRound?: ProgramRound }) => {
      if (round) {
        const { error } = await (supabase as any).from("program_rounds").update({ community_channel_id: channelId }).eq("id", round.id);
        if (error) throw error;
        return;
      }
      if (unlinkRound && (unlinkRound as any).community_channel_id === channelId) {
        const { error } = await (supabase as any).from("program_rounds").update({ community_channel_id: null }).eq("id", unlinkRound.id);
        if (error) throw error;
        return;
      }
      const { error } = await supabase.from("feed_channels").update({ round_id: null, type: 'general' }).eq("id", channelId);
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ["admin-round-feed-channels"] });
      queryClient.invalidateQueries({ queryKey: ["admin-feed-channels"] });
      queryClient.invalidateQueries({ queryKey: ["feed-channels"] });
      queryClient.invalidateQueries();
      toast.success(vars.round ? "Channel linked to this round" : "Channel unlinked");
      setChannelRound(null);
    },
    onError: (error: Error) => toast.error(error.message),
  });


  const sortedRounds = useMemo(() => {
    if (!rounds) return [];
    const list = filterSlug ? rounds.filter((r) => r.program_slug === filterSlug) : [...rounds];
    list.sort((a, b) => {
      switch (sortBy) {
        case 'newest':
          return new Date(b.start_date).getTime() - new Date(a.start_date).getTime() || b.round_number - a.round_number;
        case 'oldest':
          return new Date(a.start_date).getTime() - new Date(b.start_date).getTime() || a.round_number - b.round_number;
        case 'program':
          return a.program_slug.localeCompare(b.program_slug) || b.round_number - a.round_number;
        case 'round':
          return b.round_number - a.round_number || new Date(b.start_date).getTime() - new Date(a.start_date).getTime();
        default:
          return 0;
      }
    });
    return list;
  }, [rounds, sortBy, filterSlug]);

  // Create/Update mutation
  const saveMutation = useMutation({
    mutationFn: async (data: RoundFormData) => {
      // Convert datetime-local with timezone to UTC ISO string
      let firstSessionISO = null;
      if (data.first_session_date && data.first_session_timezone) {
        // Parse the datetime-local value as being in the selected timezone
        const localDate = new Date(data.first_session_date);
        // Convert from the selected timezone to UTC
        const utcDate = fromZonedTime(localDate, data.first_session_timezone);
        firstSessionISO = utcDate.toISOString();
      }

      const roundData = {
        program_slug: data.program_slug,
        round_name: data.round_name,
        round_number: data.round_number,
        start_date: data.start_date,
        end_date: data.end_date || null,
        status: data.status,
        max_students: data.max_students ? parseInt(data.max_students) : null,
        google_meet_link: data.google_meet_link || null,
        google_drive_link: data.google_drive_link || null,
        first_session_date: firstSessionISO,
        first_session_duration: data.first_session_duration ? parseInt(data.first_session_duration) : 90,
        first_session_is_google_meet: data.first_session_is_google_meet,
        important_message: data.important_message || null,
        support_link_url: data.support_link_url || null,
        support_link_label: data.support_link_label || null,
        audio_playlist_id: data.audio_playlist_id === "none" ? null : data.audio_playlist_id || null,
        video_url: data.video_url || null,
        is_self_paced: data.is_self_paced,
        auto_create_feed_channel: data.auto_create_feed_channel,
        in_app_support_enabled: data.in_app_support_enabled,
        desktop_link_enabled: data.desktop_link_enabled,
      };

      if (editingId) {
        const { error } = await supabase
          .from("program_rounds")
          .update(roundData)
          .eq("id", editingId);
        if (error) throw error;
      } else {
        // Create new round
        const { data: newRound, error } = await supabase
          .from("program_rounds")
          .insert(roundData)
          .select()
          .single();
        if (error) throw error;

        // Auto-create a feed channel for this round (respect per-round opt-out)
        if (newRound && data.auto_create_feed_channel) {
          const programTitle = programs?.find(p => p.slug === data.program_slug)?.title || data.program_slug;
          const channelSlug = `${data.program_slug}-round-${data.round_number}`.toLowerCase().replace(/\s+/g, '-');
          
          await supabase.from("feed_channels").insert({
            name: `${programTitle} - ${data.round_name}`,
            slug: channelSlug,
            type: 'round',
            program_slug: data.program_slug,
            round_id: newRound.id,
            allow_reactions: true,
            allow_comments: true,
          });
        }

        // Copy attached playlists & courses when duplicating
        const sourceId = duplicateSourceRef.current;
        if (newRound && sourceId) {
          const [{ data: pls }, { data: crs }] = await Promise.all([
            supabase.from("program_round_playlists").select("*").eq("round_id", sourceId),
            supabase.from("learn_course_rounds").select("*").eq("round_id", sourceId),
          ]);
          const strip = (r: any) => { const { id, created_at, updated_at, round_id, ...rest } = r; return { ...rest, round_id: newRound.id }; };
          if (pls?.length) {
            const { error: e1 } = await supabase.from("program_round_playlists").insert(pls.map(strip) as any);
            if (e1) toast.error("Playlists not copied: " + e1.message);
          }
          if (crs?.length) {
            const { error: e2 } = await supabase.from("learn_course_rounds").insert(crs.map(strip) as any);
            if (e2) toast.error("Courses not copied: " + e2.message);
          }
          if (pls?.length || crs?.length) toast.success(`Copied ${pls?.length || 0} playlists and ${crs?.length || 0} courses`);
          queryClient.invalidateQueries();
        }
      }
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["program-rounds"] });
      const wasEditing = !!editingId;
      toast.success(wasEditing ? "Round updated" : "Round created");
      void syncSessionsToGoogleCalendar();
      
      // Show notify dialog only when editing an existing round
      if (wasEditing && editingId) {
        const round = rounds?.find(r => r.id === editingId);
        lastSavedRoundRef.current = { id: editingId, program_slug: round?.program_slug || variables.program_slug };
        setShowNotifyDialog(true);
      }
      
      resetForm();
      setIsFormDialogOpen(false);
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("program_rounds")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["program-rounds"] });
      toast.success("Round deleted");
      void syncSessionsToGoogleCalendar();
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Update drip offset mutation
  const updateDripOffsetMutation = useMutation({
    mutationFn: async ({ roundId, offsetChange }: { roundId: string; offsetChange: number }) => {
      // Get current offset
      const { data: round, error: fetchError } = await supabase
        .from('program_rounds')
        .select('drip_offset_days')
        .eq('id', roundId)
        .single();
      
      if (fetchError) throw fetchError;
      
      const currentOffset = round?.drip_offset_days || 0;
      const newOffset = currentOffset + offsetChange;
      
      const { error } = await supabase
        .from('program_rounds')
        .update({ drip_offset_days: newOffset })
        .eq('id', roundId);
      
      if (error) throw error;
      return newOffset;
    },
    onSuccess: (newOffset) => {
      queryClient.invalidateQueries({ queryKey: ['program-rounds'] });
      toast.success(`Drip offset updated to ${newOffset >= 0 ? '+' : ''}${newOffset} days`);
      setAdjustingDripRound(null);
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Notify students mutation
  const notifyStudentsMutation = useMutation({
    mutationFn: async ({ roundId, programSlug }: { roundId: string; programSlug: string }) => {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase
        .from('round_update_notifications')
        .insert({
          round_id: roundId,
          program_slug: programSlug,
          created_by: user?.id,
        });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Students will be notified about changes');
      setShowNotifyDialog(false);
      lastSavedRoundRef.current = null;
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const resetForm = () => {
    duplicateSourceRef.current = null;
    setFormData({
      program_slug: "",
      round_name: "",
      round_number: 1,
      start_date: "",
      end_date: "",
      status: "upcoming",
      max_students: "",
      google_meet_link: "",
      google_drive_link: "",
      first_session_date: "",
      first_session_duration: "90",
      first_session_timezone: "America/Los_Angeles",
      first_session_is_google_meet: true,
      important_message: "",
      support_link_url: "",
      support_link_label: "",
      audio_playlist_id: "none",
      video_url: "",
      is_self_paced: false,
      auto_create_feed_channel: true,
      in_app_support_enabled: false,
      desktop_link_enabled: false,
    });
    setEditingId(null);
  };

  const handleCreateNew = () => {
    resetForm();
    setIsFormDialogOpen(true);
  };

  const handleEdit = (round: ProgramRound) => {
    // Convert UTC ISO string to local datetime for the default timezone
    let localDateTime = "";
    const defaultTimezone = "America/Los_Angeles";
    
    if (round.first_session_date) {
      const utcDate = new Date(round.first_session_date);
      // Convert to the default timezone
      const zonedDate = toZonedTime(utcDate, defaultTimezone);
      // Format to YYYY-MM-DDTHH:mm for datetime-local input
      const year = zonedDate.getFullYear();
      const month = String(zonedDate.getMonth() + 1).padStart(2, '0');
      const day = String(zonedDate.getDate()).padStart(2, '0');
      const hours = String(zonedDate.getHours()).padStart(2, '0');
      const minutes = String(zonedDate.getMinutes()).padStart(2, '0');
      localDateTime = `${year}-${month}-${day}T${hours}:${minutes}`;
    }

    setFormData({
      program_slug: round.program_slug,
      round_name: round.round_name,
      round_number: round.round_number,
      start_date: round.start_date,
      end_date: round.end_date || "",
      status: round.status,
      max_students: round.max_students?.toString() || "",
      google_meet_link: round.google_meet_link || "",
      google_drive_link: round.google_drive_link || "",
      first_session_date: localDateTime,
      first_session_duration: round.first_session_duration?.toString() || "90",
      first_session_timezone: defaultTimezone,
      first_session_is_google_meet: round.first_session_is_google_meet !== false,
      important_message: round.important_message || "",
      support_link_url: (round as any).support_link_url || "",
      support_link_label: (round as any).support_link_label || "",
      audio_playlist_id: round.audio_playlist_id || "none",
      video_url: round.video_url || "",
      is_self_paced: round.is_self_paced || false,
      auto_create_feed_channel: round.auto_create_feed_channel ?? true,
      in_app_support_enabled: (round as any).in_app_support_enabled ?? false,
      desktop_link_enabled: (round as any).desktop_link_enabled ?? false,
    });
    setEditingId(round.id);
    setIsFormDialogOpen(true);
  };

  const handleDuplicate = (round: ProgramRound) => {
    // Find the highest round number for this program
    const programRounds = rounds?.filter(r => r.program_slug === round.program_slug) || [];
    const maxRoundNumber = Math.max(...programRounds.map(r => r.round_number), 0);

    setFormData({
      program_slug: round.program_slug,
      round_name: "", // Clear - user should set new name
      round_number: maxRoundNumber + 1,
      start_date: "", // Clear - user should set new dates
      end_date: "",
      status: "upcoming",
      max_students: round.max_students?.toString() || "",
      google_meet_link: round.google_meet_link || "",
      google_drive_link: round.google_drive_link || "",
      first_session_date: "", // Clear - user should set new date
      first_session_duration: round.first_session_duration?.toString() || "90",
      first_session_timezone: "America/Los_Angeles",
      first_session_is_google_meet: round.first_session_is_google_meet !== false,
      important_message: round.important_message || "",
      support_link_url: (round as any).support_link_url || "",
      support_link_label: (round as any).support_link_label || "",
      audio_playlist_id: round.audio_playlist_id || "none",
      video_url: round.video_url || "",
      is_self_paced: round.is_self_paced || false,
      auto_create_feed_channel: round.auto_create_feed_channel ?? true,
      in_app_support_enabled: (round as any).in_app_support_enabled ?? false,
      desktop_link_enabled: (round as any).desktop_link_enabled ?? false,
    });
    setEditingId(null); // This is a new round, not editing
    duplicateSourceRef.current = round.id;
    setIsFormDialogOpen(true);
    toast.info("Round duplicated - update the name and dates, then save");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveMutation.mutate(formData);
  };

  const getStatusBadgeColor = (status: string) => {
    switch (status) {
      case 'upcoming': return 'bg-blue-100 text-blue-800';
      case 'active': return 'bg-green-100 text-green-800';
      case 'completed': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  // If managing sessions, show the sessions manager
  if (managingSessionsRound) {
    const programTitle = programs?.find(p => p.slug === managingSessionsRound.program_slug)?.title || managingSessionsRound.program_slug;
    return (
      <SessionsManager
        roundId={managingSessionsRound.id}
        roundName={managingSessionsRound.round_name}
        programTitle={programTitle}
        programSlug={managingSessionsRound.program_slug}
        defaultMeetLink={managingSessionsRound.google_meet_link || undefined}
        defaultDuration={managingSessionsRound.first_session_duration || 90}
        firstSessionDate={managingSessionsRound.first_session_date || undefined}
        startDate={managingSessionsRound.start_date}
        endDate={managingSessionsRound.end_date || undefined}
        onClose={() => setManagingSessionsRound(null)}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Main Rounds List Card */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="flex items-center gap-3 flex-wrap">
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Program Rounds
            </CardTitle>
            {filterSlug && (
              <Button type="button" variant="secondary" size="sm" onClick={onClearFilter}>
                {programs?.find((p) => p.slug === filterSlug)?.title || filterSlug} · Show all ✕
              </Button>
            )}
          </div>
          <Button onClick={() => {
            handleCreateNew();
            if (filterSlug) setFormData((f) => ({ ...f, program_slug: filterSlug }));
          }}>
            <Plus className="h-4 w-4 mr-2" />
            Create New Round
          </Button>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p>Loading rounds...</p>
          ) : rounds && rounds.length > 0 ? (
            <div className="space-y-4">
              <div className="flex items-center justify-end gap-2">
                <span className="text-sm text-muted-foreground">Sort by</span>
                <Select
                  value={sortBy}
                  onValueChange={(value) => setSortBy(value as typeof sortBy)}
                >
                  <SelectTrigger className="w-[160px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="newest">Newest first</SelectItem>
                    <SelectItem value="oldest">Oldest first</SelectItem>
                    <SelectItem value="program">Program</SelectItem>
                    <SelectItem value="round">Round #</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Program</TableHead>
                    <TableHead>Round</TableHead>
                    <TableHead>Number</TableHead>
                    <TableHead>Start Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Drip Offset</TableHead>
                    <TableHead>Resources</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedRounds.map((round) => (
                  <TableRow key={round.id}>
                    <TableCell className="font-medium">
                      {programs?.find(p => p.slug === round.program_slug)?.title || round.program_slug}
                    </TableCell>
                    <TableCell>{round.round_name}</TableCell>
                    <TableCell>#{round.round_number}</TableCell>
                    <TableCell>{format(new Date(round.start_date + 'T00:00:00'), 'MMM d, yyyy')}</TableCell>
                    <TableCell>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusBadgeColor(round.status)}`}>
                        {round.status}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-medium ${
                          (round.drip_offset_days || 0) > 0 ? 'text-orange-600' : 
                          (round.drip_offset_days || 0) < 0 ? 'text-green-600' : 
                          'text-muted-foreground'
                        }`}>
                          {(round.drip_offset_days || 0) >= 0 ? '+' : ''}{round.drip_offset_days || 0}d
                        </span>
                        <div className="flex gap-1">
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => {
                              setAdjustingDripRound(round);
                              setDripAdjustmentType('freeze');
                              setDripAdjustmentDays('7');
                            }}
                            title="Freeze drip (delay all tracks)"
                          >
                            <Pause className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => {
                              setAdjustingDripRound(round);
                              setDripAdjustmentType('forward');
                              setDripAdjustmentDays('1');
                            }}
                            title="Forward drip (release earlier)"
                          >
                            <FastForward className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        {round.google_meet_link && (
                          <div title="Meet link added">
                            <Video className="h-4 w-4 text-primary" />
                          </div>
                        )}
                        {round.google_drive_link && (
                          <div title="Drive folder added">
                            <FolderOpen className="h-4 w-4 text-primary" />
                          </div>
                        )}
                        {round.first_session_date && (
                          <div title="First session scheduled">
                            <CalendarDays className="h-4 w-4 text-primary" />
                          </div>
                        )}
                        {channelForRound(round) && (
                          <div title={`Channel: ${channelForRound(round).name}`}>
                            <MessageSquare className="h-4 w-4 text-primary" />
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setChannelRound(round);
                            setSelectedChannelId("");
                          }}
                          title={channelForRound(round) ? "Manage Channel" : "Create / Link Channel"}
                        >
                          <MessageSquare className={`h-4 w-4 ${channelForRound(round) ? 'text-primary' : ''}`} />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setManagingSessionsRound(round)}
                          title="Manage Sessions"
                        >
                          <ListChecks className="h-4 w-4" />
                        </Button>

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDuplicate(round)}
                          title="Duplicate Round"
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleEdit(round)}
                          title="Edit Round"
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => deleteMutation.mutate(round.id)}
                          title="Delete Round"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <p className="text-muted-foreground">No rounds created yet. Click "Create New Round" to get started.</p>
          )}
        </CardContent>
      </Card>

      {/* Round Channel Dialog */}
      <Dialog open={!!channelRound} onOpenChange={(open) => { if (!open) setChannelRound(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5" />
              Round Channel
            </DialogTitle>
            <DialogDescription>
              {channelRound
                ? `${programs?.find(p => p.slug === channelRound.program_slug)?.title || channelRound.program_slug} · ${channelRound.round_name}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {channelRound && channelForRound(channelRound) ? (
            <div className="space-y-4">
              <div className="rounded-lg border p-3">
                <p className="font-medium">{channelForRound(channelRound)!.name}</p>
                <p className="text-sm text-muted-foreground">
                  /{channelForRound(channelRound)!.slug}
                  {channelForRound(channelRound)!.is_archived ? " · archived" : " · active"}
                </p>
              </div>
              <p className="text-sm text-muted-foreground">
                Students in this round see a “Visit Community” button on their round page.
              </p>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() =>
                    linkChannelMutation.mutate({ channelId: channelForRound(channelRound)!.id, round: null, unlinkRound: channelRound })
                  }
                  disabled={linkChannelMutation.isPending}
                >
                  <Unlink className="h-4 w-4 mr-2" />
                  Unlink channel
                </Button>
              </DialogFooter>
            </div>
          ) : channelRound ? (
            <div className="space-y-5">
              <div className="space-y-2">
                <Label>Create a new channel</Label>
                <p className="text-sm text-muted-foreground">
                  Creates “{(programs?.find(p => p.slug === channelRound.program_slug)?.title || channelRound.program_slug)} - {channelRound.round_name}” and links it to this round.
                </p>
                <Button
                  onClick={() => createRoundChannelMutation.mutate(channelRound)}
                  disabled={createRoundChannelMutation.isPending}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Create channel
                </Button>
              </div>

              <div className="border-t pt-4 space-y-2">
                <Label>Or link an existing channel</Label>
                <Select value={selectedChannelId} onValueChange={setSelectedChannelId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a channel" />
                  </SelectTrigger>
                  <SelectContent>
                    {(channels || [])
                      .filter((c) => !c.is_archived)
                      .map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  disabled={!selectedChannelId || linkChannelMutation.isPending}
                  onClick={() => linkChannelMutation.mutate({ channelId: selectedChannelId, round: channelRound })}
                >
                  <Link2 className="h-4 w-4 mr-2" />
                  Link channel
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>


      {/* Create/Edit Round Dialog */}
      <Dialog open={isFormDialogOpen} onOpenChange={setIsFormDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              {editingId ? "Edit Round" : "Create New Round"}
            </DialogTitle>
            <DialogDescription>
              {editingId ? "Update the round details below." : "Fill in the details to create a new program round."}
            </DialogDescription>
          </DialogHeader>
          
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Program (Live Courses Only)</Label>
                <Select
                  value={formData.program_slug}
                  onValueChange={(value) =>
                    setFormData({ ...formData, program_slug: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select program" />
                  </SelectTrigger>
                  <SelectContent>
                    {programs?.map((program) => (
                      <SelectItem key={program.slug} value={program.slug}>
                        {program.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Round Name</Label>
                <Input
                  value={formData.round_name}
                  onChange={(e) =>
                    setFormData({ ...formData, round_name: e.target.value })
                  }
                  placeholder="e.g., Spring 2025"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label>Round Number</Label>
                <Input
                  type="number"
                  min="1"
                  value={formData.round_number}
                  onChange={(e) =>
                    setFormData({ ...formData, round_number: parseInt(e.target.value) })
                  }
                  required
                />
              </div>

              <div className="space-y-2">
                <Label>Status</Label>
                <Select
                  value={formData.status}
                  onValueChange={(value: 'upcoming' | 'active' | 'completed') =>
                    setFormData({ ...formData, status: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="upcoming">Upcoming</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Start Date</Label>
                <Input
                  type="date"
                  value={formData.start_date}
                  onChange={(e) =>
                    setFormData({ ...formData, start_date: e.target.value })
                  }
                  required
                />
              </div>

              <div className="space-y-2">
                <Label>End Date (Optional)</Label>
                <Input
                  type="date"
                  value={formData.end_date}
                  onChange={(e) =>
                    setFormData({ ...formData, end_date: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label>Max Students (Optional)</Label>
                <Input
                  type="number"
                  min="1"
                  value={formData.max_students}
                  onChange={(e) =>
                    setFormData({ ...formData, max_students: e.target.value })
                  }
                  placeholder="Leave empty for unlimited"
                />
              </div>
            </div>

            <div className="space-y-4 mt-6">
              <h3 className="text-lg font-semibold">Course Resources</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Google Meet Link</Label>
                  <Input
                    type="url"
                    value={formData.google_meet_link}
                    onChange={(e) =>
                      setFormData({ ...formData, google_meet_link: e.target.value })
                    }
                    placeholder="https://meet.google.com/..."
                  />
                </div>

                <div className="space-y-2">
                  <Label>Google Drive Folder Link</Label>
                  <Input
                    type="url"
                    value={formData.google_drive_link}
                    onChange={(e) =>
                      setFormData({ ...formData, google_drive_link: e.target.value })
                    }
                    placeholder="https://drive.google.com/..."
                  />
                </div>

                <div className="space-y-2">
                  <Label>First Session Date & Time</Label>
                  <Input
                    type="datetime-local"
                    value={formData.first_session_date}
                    onChange={(e) =>
                      setFormData({ ...formData, first_session_date: e.target.value })
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label>Timezone</Label>
                  <Select
                    value={formData.first_session_timezone}
                    onValueChange={(value) =>
                      setFormData({ ...formData, first_session_timezone: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="America/New_York">Eastern Time (ET)</SelectItem>
                      <SelectItem value="America/Chicago">Central Time (CT)</SelectItem>
                      <SelectItem value="America/Denver">Mountain Time (MT)</SelectItem>
                      <SelectItem value="America/Los_Angeles">Pacific Time (PT)</SelectItem>
                      <SelectItem value="America/Phoenix">Arizona (MST)</SelectItem>
                      <SelectItem value="America/Anchorage">Alaska Time (AKT)</SelectItem>
                      <SelectItem value="Pacific/Honolulu">Hawaii Time (HT)</SelectItem>
                      <SelectItem value="UTC">UTC</SelectItem>
                      <SelectItem value="Europe/London">London (GMT/BST)</SelectItem>
                      <SelectItem value="Europe/Paris">Paris (CET)</SelectItem>
                      <SelectItem value="Asia/Dubai">Dubai (GST)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2 md:col-span-2">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      id="first_session_is_google_meet"
                      checked={formData.first_session_is_google_meet}
                      onChange={(e) =>
                        setFormData({ ...formData, first_session_is_google_meet: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-gray-300"
                    />
                    <Label htmlFor="first_session_is_google_meet" className="cursor-pointer">
                      First session is on Google Meet
                    </Label>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    If unchecked, calendar events will link to the course page instead of Google Meet
                  </p>
                </div>

                <div className="space-y-2 md:col-span-2">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      id="auto_create_feed_channel"
                      checked={formData.auto_create_feed_channel}
                      onChange={(e) =>
                        setFormData({ ...formData, auto_create_feed_channel: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-gray-300"
                    />
                    <Label htmlFor="auto_create_feed_channel" className="cursor-pointer">
                      💬 Auto-create a Chat channel for this round
                    </Label>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    If unchecked, no public Chats channel will be created for this round. Useful for 1:1 or private cohorts.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label>Session Duration (minutes)</Label>
                  <Input
                    type="number"
                    min="15"
                    step="15"
                    value={formData.first_session_duration}
                    onChange={(e) =>
                      setFormData({ ...formData, first_session_duration: e.target.value })
                    }
                    placeholder="90"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2 mt-4">
              <Label htmlFor="video_url">Video URL (Optional)</Label>
              <MediaLibraryPicker
                kind="video"
                triggerLabel="Choose from Media Library"
                onPick={(video) => setFormData((prev) => ({ ...prev, video_url: video.file_url }))}
              />
              <Input
                id="video_url"
                type="url"
                value={formData.video_url}
                onChange={(e) => setFormData({ ...formData, video_url: e.target.value })}
                placeholder="YouTube, Vimeo, or direct video URL"
              />
              <p className="text-xs text-muted-foreground">Add a video to display above the important message</p>
            </div>

            <div className="space-y-2 mt-4">
              <Label htmlFor="important_message">Important Message (Welcome/Instructions)</Label>
              <Textarea
                id="important_message"
                value={formData.important_message}
                onChange={(e) => setFormData({ ...formData, important_message: e.target.value })}
                placeholder="Write a welcome message or important instructions for students in this round..."
                rows={4}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="support_link_url">Support Link URL (Optional)</Label>
              <Input
                id="support_link_url"
                type="url"
                value={formData.support_link_url}
                onChange={(e) => setFormData({ ...formData, support_link_url: e.target.value })}
                placeholder="e.g., https://ladybosslook.com/dashboard/chat"
              />
              <p className="text-xs text-muted-foreground">
                Recommended: https://ladybosslook.com/dashboard/chat
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="support_link_label">Support Button Label (Optional)</Label>
              <Input
                id="support_link_label"
                type="text"
                value={formData.support_link_label}
                onChange={(e) => setFormData({ ...formData, support_link_label: e.target.value })}
                placeholder="e.g., Contact Support"
              />
              <p className="text-xs text-muted-foreground">The text shown on the support button</p>
            </div>

            <div className="flex items-center gap-3 rounded-md border p-3">
              <input
                id="in_app_support_enabled"
                type="checkbox"
                className="h-4 w-4"
                checked={formData.in_app_support_enabled}
                onChange={(e) => setFormData({ ...formData, in_app_support_enabled: e.target.checked })}
              />
              <Label htmlFor="in_app_support_enabled" className="cursor-pointer">
                Enable in-app Support Chat button in Quick Actions
              </Label>
            </div>

            <div className="flex items-center gap-3 rounded-md border p-3">
              <input
                id="desktop_link_enabled"
                type="checkbox"
                className="h-4 w-4"
                checked={formData.desktop_link_enabled}
                onChange={(e) => setFormData({ ...formData, desktop_link_enabled: e.target.checked })}
              />
              <Label htmlFor="desktop_link_enabled" className="cursor-pointer">
                Show "Use on desktop" in Quick Actions (one-time login link by email)
              </Label>
            </div>

            <div className="space-y-2 mt-4">
              <Label htmlFor="audio_playlist">Audio Playlist (Optional)</Label>
              <Select
                value={formData.audio_playlist_id}
                onValueChange={(value) => setFormData({ ...formData, audio_playlist_id: value === "none" ? "" : value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select audio playlist" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {playlists?.map((playlist) => (
                    <SelectItem key={playlist.id} value={playlist.id}>
                      {playlist.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Select the audio playlist for this round's supplementary materials</p>
            </div>

            <div className="space-y-2 mt-4 border-t pt-4">
              <Label className="font-semibold">Round Playlists (Audio &amp; Video)</Label>
              <p className="text-xs text-muted-foreground">
                Attach multiple audio or video playlists to this round. Students see them on the course page.
              </p>
              {editingId ? (
                <RoundPlaylistsManager inline roundId={editingId} />
              ) : (
                <p className="text-xs text-muted-foreground italic">
                  Save the round first, then edit it to attach playlists.
                </p>
              )}
            </div>

            <div className="space-y-2 mt-4 border-t pt-4">
              <Label className="font-semibold">Courses</Label>
              <p className="text-xs text-muted-foreground">
                Attach Learn courses to this round. Lesson drip unlocks use each student's own enrollment date.
              </p>
              {editingId ? (
                <RoundCoursesManager roundId={editingId} />
              ) : (
                <p className="text-xs text-muted-foreground italic">
                  Save the round first, then edit it to attach courses.
                </p>
              )}
            </div>


            <div className="space-y-2 mt-4">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="is_self_paced"
                  checked={formData.is_self_paced}
                  onChange={(e) =>
                    setFormData({ ...formData, is_self_paced: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-gray-300"
                />
                <Label htmlFor="is_self_paced" className="cursor-pointer font-semibold">
                  Self-Paced Round
                </Label>
              </div>
              <p className="text-xs text-muted-foreground">
                When enabled, drip content dates are based on each user's enrollment date instead of the round's first session date. Start Date and First Session Date become relative to enrollment.
              </p>
            </div>

            <DialogFooter className="mt-6">
              <Button type="button" variant="outline" onClick={() => setIsFormDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                <Plus className="h-4 w-4 mr-2" />
                {editingId ? "Update Round" : "Create Round"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Drip Adjustment Dialog */}
      <Dialog open={!!adjustingDripRound} onOpenChange={() => setAdjustingDripRound(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dripAdjustmentType === 'freeze' ? 'Freeze Drip Schedule' : 'Forward Drip Schedule'}
            </DialogTitle>
            <DialogDescription>
              {dripAdjustmentType === 'freeze' 
                ? 'Delay all track unlocks for this round. Use during holidays or breaks.'
                : 'Release tracks earlier than scheduled. Tracks will unlock sooner.'}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="flex items-center gap-3">
              <Label>Days to {dripAdjustmentType === 'freeze' ? 'delay' : 'advance'}:</Label>
              <Input
                type="number"
                min="1"
                max="30"
                value={dripAdjustmentDays}
                onChange={(e) => setDripAdjustmentDays(e.target.value)}
                className="w-20"
              />
            </div>
            
            <p className="text-sm text-muted-foreground">
              Current offset: {(adjustingDripRound?.drip_offset_days || 0) >= 0 ? '+' : ''}
              {adjustingDripRound?.drip_offset_days || 0} days
            </p>
            
            <p className="text-sm text-muted-foreground">
              New offset will be: {(() => {
                const current = adjustingDripRound?.drip_offset_days || 0;
                const days = parseInt(dripAdjustmentDays) || 0;
                const newOffset = dripAdjustmentType === 'freeze' ? current + days : current - days;
                return `${newOffset >= 0 ? '+' : ''}${newOffset} days`;
              })()}
            </p>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdjustingDripRound(null)}>
              Cancel
            </Button>
            <Button 
              onClick={() => {
                const days = parseInt(dripAdjustmentDays) || 0;
                const change = dripAdjustmentType === 'freeze' ? days : -days;
                updateDripOffsetMutation.mutate({ 
                  roundId: adjustingDripRound!.id, 
                  offsetChange: change 
                });
              }}
              disabled={updateDripOffsetMutation.isPending}
            >
              {dripAdjustmentType === 'freeze' ? 'Freeze' : 'Forward'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Notify Students Dialog */}
      <Dialog open={showNotifyDialog} onOpenChange={(open) => {
        if (!open) {
          setShowNotifyDialog(false);
          lastSavedRoundRef.current = null;
        }
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Notify Students?</DialogTitle>
            <DialogDescription>
              Would you like to notify enrolled students about the changes to this round? They'll see a card in their planner today.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2 sm:justify-end">
            <Button
              variant="outline"
              onClick={() => {
                setShowNotifyDialog(false);
                lastSavedRoundRef.current = null;
              }}
            >
              No, skip
            </Button>
            <Button
              onClick={() => {
                if (lastSavedRoundRef.current) {
                  notifyStudentsMutation.mutate({ roundId: lastSavedRoundRef.current.id, programSlug: lastSavedRoundRef.current.program_slug });
                }
              }}
              disabled={notifyStudentsMutation.isPending}
            >
              Yes, notify
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


    </div>
  );
};
