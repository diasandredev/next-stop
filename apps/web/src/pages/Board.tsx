import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useKanban } from '@/contexts/KanbanContext';
import { Button } from '@/components/ui/button';
import { RightSidebar } from '@/components/RightSidebar';
import { MobileQuickAdd } from '@/components/MobileQuickAdd';
import {
  Calendar,
  Plus,
  Settings,
  Users,
  PanelRight,
  FileDown,
  FileText,
  Search,
  EllipsisVertical,
  MoreHorizontal,
  Cloud,
  CloudOff,
  Loader2,
  Clock,
  MapPin,
  Archive,
  ArchiveRestore,
} from 'lucide-react';
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { Card } from '@/types/kanban';
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TripSettingsDialog } from '@/components/TripSettingsDialog';
import { ShareTripDialog } from '@/components/ShareTripDialog';
import { formatInTimeZone } from 'date-fns-tz';
import { format, parseISO } from 'date-fns';
import { DashboardView } from '@/components/DashboardView';
import { NoTripsView } from '@/components/NoTripsView';
import { generateTripPDF } from '@/utils/pdfExport';
import { SEO } from '@/components/SEO';
import { cn } from '@/lib/utils';

type DropTarget = {
  destType: 'day' | 'group' | 'option';
  destDashboardId: string;
  destDate?: string;
  destGroupId?: string;
  destParentId?: string;
  destOptionId?: string;
  overCardId?: string;
};

function resolveDropTarget(
  over: DragOverEvent['over'],
  allCards: Card[],
): DropTarget | null {
  if (!over) return null;
  const overData = over.data.current as
    | {
        type?: string;
        date?: string;
        dashboardId?: string;
        parentId?: string;
        optionId?: string;
        groupId?: string;
      }
    | undefined;
  const overId = String(over.id);
  const overCard = allCards.find((c) => c.id === overId);

  if (overData?.type === 'day' && overData.dashboardId) {
    return {
      destType: 'day',
      destDate: overData.date,
      destDashboardId: overData.dashboardId,
    };
  }
  if (overData?.type === 'group' && overData.dashboardId) {
    return {
      destType: 'group',
      destGroupId: overData.groupId,
      destDashboardId: overData.dashboardId,
    };
  }
  if (overData?.type === 'option' && overData.dashboardId) {
    const parentCard = allCards.find((c) => c.id === overData.parentId);
    return {
      destType: 'option',
      destDashboardId: overData.dashboardId,
      destParentId: overData.parentId,
      destOptionId: overData.optionId,
      destDate: parentCard?.date,
    };
  }
  if (overCard && overCard.dashboardId) {
    if (overCard.groupId) {
      return {
        destType: 'group',
        destGroupId: overCard.groupId,
        destDashboardId: overCard.dashboardId,
        overCardId: overCard.id,
      };
    }
    if (overCard.parentId) {
      return {
        destType: 'option',
        destDashboardId: overCard.dashboardId,
        destParentId: overCard.parentId,
        destOptionId: overCard.optionId,
        destDate: overCard.date,
        overCardId: overCard.id,
      };
    }
    return {
      destType: 'day',
      destDate: overCard.date,
      destDashboardId: overCard.dashboardId,
      overCardId: overCard.id,
    };
  }
  return null;
}

function getContainerCards(allCards: Card[], target: DropTarget, excludeCardId?: string): Card[] {
  return allCards
    .filter((c) => {
      if (excludeCardId && c.id === excludeCardId) return false;
      if (c.dashboardId !== target.destDashboardId) return false;
      if (target.destType === 'day') {
        return c.date === target.destDate && !c.parentId && !c.groupId;
      }
      if (target.destType === 'group') {
        return c.groupId === target.destGroupId && !c.parentId;
      }
      return c.parentId === target.destParentId && c.optionId === target.destOptionId;
    })
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

function formatSafeDateRange(startDate?: string, endDate?: string): string {
  if (!startDate) return '';
  const parse = (s: string) => (s.length === 10 ? parseISO(s) : new Date(s));
  const start = format(parse(startDate), 'MMM d');
  if (!endDate) return start;
  return `${start} - ${format(parse(endDate), 'MMM d')}`;
}

const Board = () => {
  const {
    cards,
    trips,
    dashboards,
    groups,
    currentTripId,
    syncStatus,
    updateCard,
    updateTrip,
    addDashboard,
    addGroup,
    updateGroup,
    deleteGroup,
  } = useKanban();

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 200,
        tolerance: 5,
      },
    })
  );

  const [showTripSettingsDialog, setShowTripSettingsDialog] = useState(false);
  const [showShareTripDialog, setShowShareTripDialog] = useState(false);
  const [showMobileAdd, setShowMobileAdd] = useState(false);

  const [activeCard, setActiveCard] = useState<Card | null>(null);
  const [dragPreviewCards, setDragPreviewCards] = useState<Card[] | null>(null);
  const waitingForCommitRef = useRef(false);
  const [isRightSidebarExpanded, setIsRightSidebarExpanded] = useState(false);

  // Hand off from dragPreviewCards -> canonical cards only after cards actually updates
  // (prevents 1-frame snapback to the old column while dropAnimation calculates target rect)
  useEffect(() => {
    if (!activeCard && waitingForCommitRef.current) {
      waitingForCommitRef.current = false;
      setDragPreviewCards(null);
    }
  }, [cards, activeCard]);
  const [activeDashboardId, setActiveDashboardId] = useState<string | undefined>(undefined);
  const [selectedDashboardFilter, setSelectedDashboardFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Reset city filter when switching trips
  useEffect(() => {
    setSelectedDashboardFilter(null);
  }, [currentTripId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        window.dispatchEvent(new Event('kanban-new-card'));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const handleToggleGroups = () => {
      setIsRightSidebarExpanded(prev => !prev);
    };
    const handleOpenGroups = () => {
      setIsRightSidebarExpanded(true);
    };
    window.addEventListener('toggle-groups-panel', handleToggleGroups);
    window.addEventListener('open-groups-panel', handleOpenGroups);
    return () => {
      window.removeEventListener('toggle-groups-panel', handleToggleGroups);
      window.removeEventListener('open-groups-panel', handleOpenGroups);
    };
  }, []);

  const displayCards = dragPreviewCards ?? cards;

  // Derived state
  const currentTrip = trips.find(t => t.id === currentTripId);
  const tripDashboards = useMemo(
    () =>
      dashboards
        .filter(d => d.tripId === currentTripId)
        .sort((a, b) => {
          const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return timeA - timeB;
        }),
    [dashboards, currentTripId],
  );

  const visibleDashboards = selectedDashboardFilter
    ? tripDashboards.filter(d => d.id === selectedDashboardFilter)
    : tripDashboards;

  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = formatInTimeZone(new Date(), timeZone, 'yyyy-MM-dd');

  const handleDragStart = useCallback((event: DragStartEvent) => {
    const cardId = String(event.active.id);
    const card = cards.find(c => c.id === cardId);
    waitingForCommitRef.current = false;
    setActiveCard(card || null);
    setDragPreviewCards(cards);
  }, [cards]);

  const handleDragOver = useCallback((event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const cardId = String(active.id);
    if (String(over.id) === cardId) return;

    setDragPreviewCards((prev) => {
      const current = prev ?? cards;
      const movingCard = current.find((c) => c.id === cardId);
      if (!movingCard) return prev;

      const target = resolveDropTarget(over, current);
      if (!target) return prev;

      // Prevent dropping an options container into another option
      if (movingCard.type === 'options' && target.destType === 'option') {
        return prev;
      }

      const siblings = getContainerCards(current, target, cardId);
      let insertIndex = siblings.length;
      if (target.overCardId) {
        const idx = siblings.findIndex((c) => c.id === target.overCardId);
        if (idx !== -1) insertIndex = idx;
      }

      // Check if moving card is already in the exact same container & slot
      const sameContainer =
        movingCard.dashboardId === target.destDashboardId &&
        ((target.destType === 'day' &&
          movingCard.date === target.destDate &&
          !movingCard.groupId &&
          !movingCard.parentId) ||
          (target.destType === 'group' &&
            movingCard.groupId === target.destGroupId &&
            !movingCard.parentId) ||
          (target.destType === 'option' &&
            movingCard.parentId === target.destParentId &&
            movingCard.optionId === target.destOptionId));

      if (sameContainer) {
        const currentSorted = getContainerCards(current, target);
        const oldIdx = currentSorted.findIndex((c) => c.id === cardId);
        if (oldIdx === insertIndex) return prev;
      }

      const updatedMoving: Card = {
        ...movingCard,
        dashboardId: target.destDashboardId,
        ...(target.destType === 'day'
          ? {
              columnType: 'day',
              date: target.destDate,
              groupId: undefined,
              parentId: undefined,
              optionId: undefined,
            }
          : target.destType === 'group'
            ? {
                groupId: target.destGroupId,
                date: undefined,
                columnType: undefined,
                parentId: undefined,
                optionId: undefined,
              }
            : {
                date: target.destDate,
                parentId: target.destParentId,
                optionId: target.destOptionId,
                groupId: undefined,
              }),
      };

      const nextList = [...siblings];
      nextList.splice(insertIndex, 0, updatedMoving);
      const orderMap = new Map<string, number>();
      nextList.forEach((c, idx) => orderMap.set(c.id, idx));

      return current.map((c) => {
        if (c.id === cardId) {
          return { ...updatedMoving, order: orderMap.get(cardId) ?? insertIndex };
        }
        // Keep option children synced with parent container
        if (movingCard.type === 'options' && c.parentId === cardId) {
          return {
            ...c,
            dashboardId: updatedMoving.dashboardId,
            ...(updatedMoving.date !== undefined ? { date: updatedMoving.date } : {}),
          };
        }
        if (orderMap.has(c.id)) {
          return { ...c, order: orderMap.get(c.id)! };
        }
        return c;
      });
    });
  }, [cards]);

  const handleDragCancel = useCallback(() => {
    waitingForCommitRef.current = false;
    setActiveCard(null);
    setDragPreviewCards(null);
  }, []);

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { over } = event;
    const preview = dragPreviewCards;

    setActiveCard(null);

    if (!over || !preview) {
      waitingForCommitRef.current = false;
      setDragPreviewCards(null);
      return;
    }

    // Persist only cards that actually changed compared to canonical `cards`
    const originalById = new Map(cards.map((c) => [c.id, c]));
    let anyChanged = false;
    for (const nextCard of preview) {
      const orig = originalById.get(nextCard.id);
      if (!orig) continue;

      const changed =
        orig.dashboardId !== nextCard.dashboardId ||
        orig.date !== nextCard.date ||
        orig.groupId !== nextCard.groupId ||
        orig.parentId !== nextCard.parentId ||
        orig.optionId !== nextCard.optionId ||
        orig.columnType !== nextCard.columnType ||
        orig.order !== nextCard.order;

      if (changed) {
        anyChanged = true;
        updateCard(nextCard.id, {
          dashboardId: nextCard.dashboardId,
          date: nextCard.date,
          groupId: nextCard.groupId,
          parentId: nextCard.parentId,
          optionId: nextCard.optionId,
          columnType: nextCard.columnType,
          order: nextCard.order,
        });
      }
    }

    if (anyChanged) {
      // Keep dragPreviewCards mounted until `cards` updates so the card never flashes back to its old day
      waitingForCommitRef.current = true;
    } else {
      waitingForCommitRef.current = false;
      setDragPreviewCards(null);
    }
  }, [cards, dragPreviewCards, updateCard]);

  const handleExportPDF = () => {
    if (!currentTrip) return;
    const tripCards = cards.filter(c => tripDashboards.some(d => d.id === c.dashboardId));
    const tripGroups = groups.filter(g => tripDashboards.some(d => d.id === g.dashboardId));
    generateTripPDF(currentTrip, tripDashboards, tripCards, tripGroups);
  };

  if (trips.length === 0) {
    return <NoTripsView />;
  }

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      <SEO title="Dashboard" />
      {/* Header */}
      <header className={cn(
        "px-4 md:px-6 pt-[calc(max(env(safe-area-inset-top),1rem)+0.75rem)] md:pt-3.5 flex-shrink-0 sticky top-0 z-10 bg-background/90 backdrop-blur-md border-b border-border/50",
        tripDashboards.length > 1 ? "pb-0" : "pb-3 md:pb-3.5"
      )}>

        {/* ===== MOBILE HEADER — single compact row ===== */}
        <div className="flex md:hidden items-center justify-between gap-2 pb-2">
          {/* Spacer to balance the hamburger on the left */}
          <div className="w-10" />

          {/* Centered Trip Name */}
          <h1 className="text-lg font-bold tracking-tight text-foreground truncate text-center flex-1 min-w-0">
            {currentTrip ? currentTrip.name : 'Select a Trip'}
          </h1>

          {/* Mobile Search (opens Command Palette) */}
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-lg hover:bg-muted flex-shrink-0"
            onClick={() => window.dispatchEvent(new Event('open-command-palette'))}
            aria-label="Search"
          >
            <Search className="w-4 h-4" />
          </Button>

          {/* Overflow Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded-lg hover:bg-muted flex-shrink-0"
              >
                <EllipsisVertical className="w-5 h-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52 bg-popover text-popover-foreground border-border p-1.5 rounded-xl">
              <DropdownMenuItem
                onClick={handleExportPDF}
                className="gap-3 cursor-pointer py-2.5 rounded-lg focus:bg-accent focus:text-accent-foreground"
              >
                <FileDown className="w-4 h-4" />
                <span>Export as PDF</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => currentTrip && setShowShareTripDialog(true)}
                className="gap-3 cursor-pointer py-2.5 rounded-lg focus:bg-accent focus:text-accent-foreground"
              >
                <Users className="w-4 h-4" />
                <span>Share Trip</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator className="my-1 bg-border/50" />
              <DropdownMenuItem
                onClick={() => currentTrip && setShowTripSettingsDialog(true)}
                className="gap-3 cursor-pointer py-2.5 rounded-lg focus:bg-accent focus:text-accent-foreground"
              >
                <Settings className="w-4 h-4" />
                <span>Trip Settings</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* ===== DESKTOP HEADER — clean single row ===== */}
        <div className="hidden md:flex items-center justify-between gap-4">
          {/* Left: Title + subtle metadata */}
          <div className="flex items-baseline gap-3 min-w-0 flex-1">
            <h1 className="text-2xl font-bold tracking-tight text-foreground truncate">
              {currentTrip ? currentTrip.name : 'Select a Trip'}
            </h1>

            {currentTrip?.startDate && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground shrink-0">
                <Calendar className="w-3.5 h-3.5 text-muted-foreground/70" />
                {formatSafeDateRange(currentTrip.startDate, currentTrip.endDate)}
              </span>
            )}

            {/* Quiet Sync Indicator */}
            {syncStatus === 'idle' ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="hidden lg:inline-flex items-center text-emerald-500/70 shrink-0 cursor-default">
                    <Cloud className="w-3.5 h-3.5" />
                  </span>
                </TooltipTrigger>
                <TooltipContent side="bottom">All changes saved</TooltipContent>
              </Tooltip>
            ) : (
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-xs font-medium shrink-0",
                  syncStatus === 'syncing' && "text-primary",
                  syncStatus === 'offline' && "text-amber-500",
                  syncStatus === 'error' && "text-destructive",
                )}
              >
                {syncStatus === 'syncing' ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Syncing...</span>
                  </>
                ) : syncStatus === 'offline' ? (
                  <>
                    <CloudOff className="w-3 h-3" />
                    <span>Offline</span>
                  </>
                ) : (
                  <>
                    <CloudOff className="w-3 h-3" />
                    <span>Sync error</span>
                  </>
                )}
              </span>
            )}
          </div>

          {/* Right: Clean Search + Essential Actions + Overflow */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
              <Input
                id="board-search"
                placeholder="Filter..."
                className="h-8 w-40 focus:w-56 pl-8 pr-11 bg-muted/40 border border-border/60 rounded-lg focus:bg-background transition-all duration-200 placeholder:text-muted-foreground/60 text-xs"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event('open-command-palette'))}
                title="Open Command Palette (⌘K)"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-5 select-none items-center gap-0.5 rounded border border-border/80 bg-background/80 px-1.5 font-mono text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                <span className="text-[11px]">⌘</span>K
              </button>
            </div>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  id="right-sidebar-toggle"
                  variant="ghost"
                  size="icon"
                  className={cn(
                    "h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors",
                    isRightSidebarExpanded && "bg-primary/15 text-primary hover:bg-primary/20 hover:text-primary"
                  )}
                  onClick={() => setIsRightSidebarExpanded(!isRightSidebarExpanded)}
                >
                  <PanelRight className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Groups</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  onClick={() => currentTrip && setShowShareTripDialog(true)}
                >
                  <Users className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Share Trip</TooltipContent>
            </Tooltip>

            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent side="bottom">More options</TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end" className="w-48 bg-popover text-popover-foreground border-border">
                <DropdownMenuItem
                  onClick={() => currentTrip && setShowTripSettingsDialog(true)}
                  className="gap-2 cursor-pointer"
                >
                  <Settings className="w-4 h-4" />
                  <span>Trip Settings</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={handleExportPDF}
                  className="gap-2 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Export as PDF</span>
                </DropdownMenuItem>
                {currentTrip && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => updateTrip(currentTrip.id, { archived: !currentTrip.archived })}
                      className="gap-2 cursor-pointer"
                    >
                      {currentTrip.archived ? (
                        <>
                          <ArchiveRestore className="w-4 h-4" />
                          <span>Restore Trip</span>
                        </>
                      ) : (
                        <>
                          <Archive className="w-4 h-4" />
                          <span>Archive Trip</span>
                        </>
                      )}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Row 2: Clean underline tabs for Cities (when trip has 2+ cities) */}
        {tripDashboards.length > 1 && (
          <nav className="flex items-center gap-5 mt-2.5 overflow-x-auto no-scrollbar -mb-px">
            <button
              type="button"
              onClick={() => setSelectedDashboardFilter(null)}
              className={cn(
                "pb-2.5 text-xs font-medium transition-colors shrink-0 border-b-2",
                selectedDashboardFilter === null
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              All Cities
              <span className="ml-1.5 text-[11px] text-muted-foreground/70">{tripDashboards.length}</span>
            </button>
            {tripDashboards.map((dash) => {
              const isSelected = selectedDashboardFilter === dash.id;
              const dotColor =
                dash.backgroundColor && dash.backgroundColor !== 'transparent'
                  ? dash.backgroundColor
                  : 'hsl(var(--primary))';
              return (
                <button
                  key={dash.id}
                  type="button"
                  onClick={() => setSelectedDashboardFilter(isSelected ? null : dash.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 pb-2.5 text-xs font-medium transition-colors shrink-0 border-b-2",
                    isSelected
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: dotColor }}
                  />
                  <span>{dash.name}</span>
                </button>
              );
            })}
          </nav>
        )}
      </header>

      {/* Subtle Archived Banner */}
      {currentTrip?.archived && (
        <div className="px-4 md:px-6 py-2 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center gap-2 text-xs text-amber-500">
            <Archive className="w-3.5 h-3.5 shrink-0" />
            <span>This trip is archived.</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2.5 text-xs text-amber-500 hover:text-amber-400 hover:bg-amber-500/15 gap-1"
            onClick={() => updateTrip(currentTrip.id, { archived: false })}
          >
            <ArchiveRestore className="w-3 h-3" />
            Restore
          </Button>
        </div>
      )}

      {/* Board Content (Dashboards) */}
      <main className="flex-1 overflow-y-auto bg-background/50 p-3 md:p-6">
        <div className="max-w-[1920px] mx-auto flex flex-col gap-3 md:gap-8 pb-24 md:pb-20">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
          >
            {visibleDashboards.map(dashboard => (
              <DashboardView
                key={dashboard.id}
                dashboard={dashboard}
                trip={currentTrip!}
                cards={displayCards.filter(c => c.dashboardId === dashboard.id)}
                today={today}
                searchQuery={searchQuery}
              />
            ))}

            {/* New Dashboard Button */}
            {currentTrip && (
              <div className="flex justify-center">
                <Button
                  variant="outline"
                  size="lg"
                  className="w-full max-w-md border-dashed border-2 h-16 text-muted-foreground hover:text-foreground hover:border-primary/40 hover:bg-muted/50"
                  onClick={() => {
                    addDashboard(currentTrip.id, `City ${tripDashboards.length + 1}`);
                  }}
                >
                  <Plus className="mr-2 h-5 w-5" />
                  Add City
                </Button>
              </div>
            )}

            {/* Right Sidebar - Inside DndContext */}
            <RightSidebar
              isExpanded={isRightSidebarExpanded}
              onToggle={() => setIsRightSidebarExpanded(!isRightSidebarExpanded)}
              groups={groups}
              cards={displayCards}
              dashboards={tripDashboards}
              activeDashboardId={activeDashboardId}
              onActiveDashboardChange={setActiveDashboardId}
              onAddGroup={(dashboardId, name) => addGroup(dashboardId, name)}
              onUpdateGroup={updateGroup}
              onDeleteGroup={deleteGroup}
            />

            <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)' }}>
              {activeCard ? (
                <div className="bg-card/95 border-2 border-primary/60 rounded-xl px-3.5 py-2.5 shadow-2xl cursor-grabbing backdrop-blur-md min-w-[220px] max-w-[300px] rotate-[1.5deg] scale-[1.02] z-50">
                  <div className="flex items-center gap-2">
                    {activeCard.icon && <span className="text-base leading-none">{activeCard.icon}</span>}
                    <p className="text-sm font-semibold text-foreground truncate">{activeCard.title}</p>
                  </div>
                  {(activeCard.time || activeCard.location) && (
                    <div className="flex items-center gap-2.5 mt-1 text-[11px] text-muted-foreground">
                      {activeCard.time && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-primary" />
                          {activeCard.time}
                        </span>
                      )}
                      {activeCard.location && (
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span className="truncate">{activeCard.location.name}</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </div>
      </main>

      {currentTrip && (
        <>
          <TripSettingsDialog
            open={showTripSettingsDialog}
            onOpenChange={setShowTripSettingsDialog}
            trip={currentTrip}
          />

          <ShareTripDialog
            open={showShareTripDialog}
            onOpenChange={setShowShareTripDialog}
            trip={currentTrip}
            onUpdateTrip={updateTrip}
          />
        </>
      )}

      {/* Mobile FAB */}
      {currentTrip && (
        <Button
          onClick={() => setShowMobileAdd(true)}
          className="fixed bottom-24 right-4 z-40 md:hidden w-14 h-14 rounded-full shadow-lg bg-primary hover:bg-primary/90 touch-manipulation"
          size="icon"
        >
          <Plus className="w-6 h-6" />
        </Button>
      )}

      <MobileQuickAdd
        open={showMobileAdd}
        onOpenChange={setShowMobileAdd}
      />
    </div>
  );
};

export default Board;
