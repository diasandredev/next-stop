import { Card } from '@/types/kanban';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { KanbanCard } from './KanbanCard';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Plus, Map, MapPinned, Split, ClockArrowUp } from 'lucide-react';
import { useKanban } from '@/contexts/KanbanContext';
import { useState, useMemo } from 'react';
import { Input } from './ui/input';
import { EmojiPicker } from './EmojiPicker';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import { createGoogleMapsRouteUrl } from '@/utils/googleMapsUtils';
import { CustomRouteDialog } from './CustomRouteDialog';
import { getCurrencySymbol } from '@/utils/currency';
import { toast } from 'sonner';

export interface DayColumnProps {
    dashboardId: string;
    date: Date;
    dayIndex?: number;
    cards: Card[];
    isCurrentDay: boolean;
    minSlots: number;
    isWeekend?: boolean;
    dashboardColor?: string;
    searchQuery?: string;
    accommodation?: {
        name: string;
        lat: number;
        lng: number;
        placeId: string;
    };
}

export const DayColumn = ({
    dashboardId,
    date,
    cards,
    isCurrentDay,
    isWeekend = false,
    dashboardColor = 'hsl(var(--primary))',
    searchQuery = '',
    accommodation
}: DayColumnProps) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    const { setNodeRef, isOver } = useDroppable({
        id: `day-${dashboardId}-${dateStr}`,
        data: {
            type: 'day',
            date: dateStr,
            dashboardId
        }
    });

    const { addCard, updateCard } = useKanban();
    const [isAdding, setIsAdding] = useState(false);
    const [newCardTitle, setNewCardTitle] = useState('');
    const [newCardIcon, setNewCardIcon] = useState<string | undefined>();
    const [showCustomRouteDialog, setShowCustomRouteDialog] = useState(false);

    const handleCreateRoute = () => {
        const locationsInOrder = cards
            .filter(c => !c.parentId && c.location)
            .sort((a, b) => (a.order || 0) - (b.order || 0))
            .map(c => ({
                lat: c.location!.lat,
                lng: c.location!.lng,
                placeId: c.location!.placeId
            }));

        const routeUrl = createGoogleMapsRouteUrl(locationsInOrder);
        if (routeUrl) {
            window.open(routeUrl, '_blank');
        }
    };

    const handleAddCard = (keepOpen = false) => {
        if (newCardTitle.trim()) {
            addCard({
                title: newCardTitle.trim(),
                icon: newCardIcon,
                date: dateStr,
                columnType: 'day',
                order: cards.length,
                dashboardId,
                completed: false,
                type: 'default'
            });
            setNewCardTitle('');
            setNewCardIcon(undefined);
            if (!keepOpen) setIsAdding(false);
        } else if (!keepOpen) {
            setIsAdding(false);
            setNewCardIcon(undefined);
        }
    };

    const handleAddOptionsGroup = () => {
        addCard({
            title: 'Options',
            date: dateStr,
            columnType: 'day',
            type: 'options',
            order: cards.length,
            dashboardId
        });
    };

    const filteredCards = searchQuery
        ? cards.filter(card => {
            const q = searchQuery.toLowerCase();
            return (
                card.title.toLowerCase().includes(q) ||
                card.location?.name?.toLowerCase().includes(q) ||
                card.notes?.toLowerCase().includes(q) ||
                card.checklist?.some(item => item.text.toLowerCase().includes(q))
            );
        })
        : cards;

    const rootCards = filteredCards.filter(c => !c.parentId);
    const sortedRootCards = [...rootCards].sort((a, b) => (a.order || 0) - (b.order || 0));

    const allCards = cards;

    // Daily summary: stop count & total cost per currency
    const dayCosts = useMemo(() => {
        return cards.reduce((acc, c) => {
            if (!c.parentId && c.cost) {
                const cur = c.currency || 'USD';
                acc[cur] = (acc[cur] || 0) + c.cost;
            }
            return acc;
        }, {} as Record<string, number>);
    }, [cards]);

    const timedCardsCount = useMemo(
        () => cards.filter(c => !c.parentId && Boolean(c.time)).length,
        [cards]
    );

    const handleSortByTime = () => {
        const roots = cards.filter(c => !c.parentId);
        const sorted = [...roots].sort((a, b) => {
            if (a.time && b.time) return a.time.localeCompare(b.time);
            if (a.time) return -1;
            if (b.time) return 1;
            return (a.order ?? 0) - (b.order ?? 0);
        });
        sorted.forEach((c, idx) => {
            if (c.order !== idx) {
                updateCard(c.id, { order: idx });
            }
        });
        toast.success('Sorted day by time');
    };

    const borderClass = isCurrentDay
        ? 'border-primary/70 ring-1 ring-primary/30 shadow-[0_0_24px_-8px_hsl(var(--primary)/0.45)]'
        : 'border-border';

    const bgClass = isCurrentDay
        ? 'bg-primary/[0.04]'
        : (isWeekend ? 'bg-muted/40 dark:bg-black/20' : 'bg-card/40 dark:bg-[#09090b]/25');

    const costEntries = Object.entries(dayCosts);

    return (
        <div
            ref={setNodeRef}
            className={cn(
                "h-full flex flex-col rounded-2xl transition-all duration-200 group/column relative overflow-hidden",
                borderClass,
                "border backdrop-blur-sm",
                bgClass,
                isOver && "ring-2 ring-primary/60 bg-primary/[0.06]"
            )}
        >
            {/* Column Header */}
            <div
                className={cn(
                    "relative p-3 border-b border-border/80 flex flex-col gap-1.5 transition-colors",
                    isCurrentDay && "bg-primary/10 border-primary/25"
                )}
            >
                <div className="flex items-center justify-between relative z-10 gap-2">
                    <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1.5">
                            <span className={cn(
                                "text-[11px] font-mono uppercase tracking-widest",
                                isCurrentDay ? "text-primary font-semibold" : "text-muted-foreground"
                            )}>
                                {format(date, 'EEEE')}
                            </span>
                            {isCurrentDay && (
                                <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground leading-none">
                                    Today
                                </span>
                            )}
                        </div>
                        <span className="text-2xl font-display font-bold tracking-tight text-foreground">
                            {format(date, 'MMM d')}
                        </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                        {timedCardsCount >= 2 && (
                            <TooltipProvider delayDuration={0}>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <button
                                            onClick={handleSortByTime}
                                            className="w-8 h-8 md:w-7 md:h-7 flex items-center justify-center rounded-lg transition-all touch-manipulation bg-muted/80 hover:bg-muted text-muted-foreground hover:text-foreground"
                                        >
                                            <ClockArrowUp className="w-4 h-4" />
                                        </button>
                                    </TooltipTrigger>
                                    <TooltipContent>Sort by time</TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        )}

                        <TooltipProvider delayDuration={0}>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <button
                                        onClick={handleCreateRoute}
                                        disabled={!cards.some(c => !c.parentId && c.location)}
                                        className="w-8 h-8 md:w-7 md:h-7 flex items-center justify-center rounded-lg transition-all disabled:opacity-30 touch-manipulation bg-muted/80 hover:bg-muted text-muted-foreground hover:text-foreground"
                                    >
                                        <Map className="w-4 h-4" />
                                    </button>
                                </TooltipTrigger>
                                <TooltipContent>Open Route in Google Maps</TooltipContent>
                            </Tooltip>
                        </TooltipProvider>

                        <TooltipProvider delayDuration={0}>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <button
                                        onClick={() => setShowCustomRouteDialog(true)}
                                        disabled={!cards.some(c => !c.parentId && c.location) && !accommodation}
                                        className="w-8 h-8 md:w-7 md:h-7 flex items-center justify-center rounded-lg transition-all disabled:opacity-30 touch-manipulation bg-muted/80 hover:bg-muted text-muted-foreground hover:text-foreground"
                                    >
                                        <MapPinned className="w-4 h-4" />
                                    </button>
                                </TooltipTrigger>
                                <TooltipContent>Create Custom Route</TooltipContent>
                            </Tooltip>
                        </TooltipProvider>

                        <TooltipProvider delayDuration={0}>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <button
                                        onClick={handleAddOptionsGroup}
                                        className="w-8 h-8 md:w-7 md:h-7 flex items-center justify-center rounded-lg transition-all touch-manipulation bg-muted/80 hover:bg-muted text-muted-foreground hover:text-foreground"
                                    >
                                        <Split className="w-4 h-4" />
                                    </button>
                                </TooltipTrigger>
                                <TooltipContent>Add Itinerary Options</TooltipContent>
                            </Tooltip>
                        </TooltipProvider>

                        <TooltipProvider delayDuration={0}>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <button
                                        onClick={() => setIsAdding(true)}
                                        className="w-8 h-8 md:w-7 md:h-7 flex items-center justify-center rounded-lg transition-all touch-manipulation bg-primary/15 hover:bg-primary/25 text-primary"
                                    >
                                        <Plus className="w-4 h-4" />
                                    </button>
                                </TooltipTrigger>
                                <TooltipContent>Add activity</TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                    </div>
                </div>

                {/* Daily Summary Strip */}
                {(sortedRootCards.length > 0 || costEntries.length > 0) && (
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-0.5">
                        <span>
                            {sortedRootCards.length} {sortedRootCards.length === 1 ? 'stop' : 'stops'}
                        </span>
                        {costEntries.length > 0 && (
                            <span className="font-mono text-foreground/80">
                                {costEntries
                                    .map(([cur, total]) => `${getCurrencySymbol(cur)}${total.toFixed(0)}`)
                                    .join(' + ')}
                            </span>
                        )}
                    </div>
                )}

                {/* Visual Accent Bar */}
                <div
                    className={cn(
                        "absolute bottom-0 left-0 w-full h-[2px] transition-opacity duration-300",
                        isCurrentDay ? "opacity-100 bg-primary" : "opacity-0 group-hover/column:opacity-100"
                    )}
                    style={!isCurrentDay ? { background: `linear-gradient(90deg, transparent, ${dashboardColor}, transparent)` } : undefined}
                />
            </div>

            {/* Content Area - Scrollable */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden p-2 custom-scrollbar">
                <SortableContext
                    items={sortedRootCards.map(c => c.id)}
                    strategy={verticalListSortingStrategy}
                >
                    {sortedRootCards.map((card) => {
                        const children = card.type === 'options'
                            ? allCards.filter(c => c.parentId === card.id)
                            : undefined;

                        return (
                            <KanbanCard
                                key={card.id}
                                card={card}
                                childrenCards={children}
                            />
                        );
                    })}
                </SortableContext>

                {/* Inline Add Card Input */}
                {isAdding && (
                    <div className="bg-muted rounded-xl p-2 animate-fade-in">
                        <div className="flex items-center gap-2">
                            <EmojiPicker
                                value={newCardIcon}
                                onChange={setNewCardIcon}
                                triggerClassName="h-8 w-8 shrink-0 hover:bg-background/50 rounded-lg text-foreground"
                            />
                            <Input
                                value={newCardTitle}
                                onChange={(e) => setNewCardTitle(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleAddCard(true);
                                    if (e.key === 'Escape') {
                                        setIsAdding(false);
                                        setNewCardTitle('');
                                        setNewCardIcon(undefined);
                                    }
                                }}
                                onBlur={() => {
                                    handleAddCard(false);
                                }}
                                placeholder="What's the plan?"
                                autoFocus
                                className="h-8 border-none bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 px-0 text-sm text-foreground placeholder:text-muted-foreground/50 shadow-none"
                            />
                        </div>
                    </div>
                )}

                {/* Empty State / Drop Target Area */}
                {sortedRootCards.length === 0 && !isAdding && (
                    <div
                        onClick={() => setIsAdding(true)}
                        className={cn(
                            "flex flex-col items-center justify-center h-[76px] text-muted-foreground/40 border-2 border-dashed rounded-xl transition-all cursor-pointer group/empty",
                            isOver
                                ? "border-primary/60 bg-primary/10 text-primary"
                                : "border-border/60 hover:border-primary/40 hover:bg-muted/40"
                        )}
                    >
                        <span className="text-xs font-medium uppercase tracking-widest group-hover/empty:text-foreground/70 transition-colors">
                            {isOver ? 'Drop here' : 'Plan this day'}
                        </span>
                    </div>
                )}
            </div>

            <CustomRouteDialog
                open={showCustomRouteDialog}
                onOpenChange={setShowCustomRouteDialog}
                cards={cards}
                dayDate={dateStr}
                accommodation={accommodation}
            />
        </div>
    );
};
