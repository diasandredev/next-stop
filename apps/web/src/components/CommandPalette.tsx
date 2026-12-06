import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from 'next-themes';
import { useKanban } from '@/contexts/KanbanContext';
import { Card } from '@/types/kanban';
import { EditCardDialog } from './EditCardDialog';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import {
  LayoutDashboard,
  Map,
  Wallet,
  ListChecks,
  Plane,
  Plus,
  Sun,
  Moon,
  Clock,
  MapPin,
  Check,
} from 'lucide-react';

interface CommandPaletteProps {
  onOpenNewTrip: () => void;
}

export function CommandPalette({ onOpenNewTrip }: CommandPaletteProps) {
  const [open, setOpen] = useState(false);
  const [selectedCard, setSelectedCard] = useState<Card | null>(null);
  const navigate = useNavigate();
  const { resolvedTheme, setTheme } = useTheme();
  const { trips, dashboards, cards, currentTripId, setCurrentTripId } = useKanban();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const onCustomOpen = () => setOpen(true);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('open-command-palette', onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('open-command-palette', onCustomOpen);
    };
  }, []);

  const currentTripDashboardIds = useMemo(
    () => new Set(dashboards.filter((d) => d.tripId === currentTripId).map((d) => d.id)),
    [dashboards, currentTripId],
  );

  const tripCards = useMemo(
    () =>
      cards
        .filter((c) => c.type !== 'options' && c.dashboardId && currentTripDashboardIds.has(c.dashboardId))
        .slice(0, 60),
    [cards, currentTripDashboardIds],
  );

  const runAction = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Search activities, trips, or commands..." />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>

          {tripCards.length > 0 && (
            <CommandGroup heading="Activities in Current Trip">
              {tripCards.map((card) => (
                <CommandItem
                  key={card.id}
                  value={`${card.title} ${card.location?.name ?? ''} ${card.notes ?? ''} ${card.date ?? ''}`}
                  onSelect={() => runAction(() => setSelectedCard(card))}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm shrink-0">{card.icon || '📍'}</span>
                    <span className="truncate font-medium">{card.title}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground shrink-0">
                    {card.time && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {card.time}
                      </span>
                    )}
                    {card.location?.name && (
                      <span className="hidden sm:inline-flex items-center gap-1 max-w-[120px] truncate">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span className="truncate">{card.location.name}</span>
                      </span>
                    )}
                    {card.date && <span className="font-mono text-[10px]">{card.date}</span>}
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          <CommandSeparator />

          <CommandGroup heading="Navigation">
            <CommandItem onSelect={() => runAction(() => navigate('/board'))}>
              <LayoutDashboard className="mr-2 h-4 w-4 text-primary" />
              <span>Board</span>
            </CommandItem>
            <CommandItem onSelect={() => runAction(() => navigate('/map'))}>
              <Map className="mr-2 h-4 w-4 text-primary" />
              <span>Trip Map</span>
            </CommandItem>
            <CommandItem onSelect={() => runAction(() => navigate('/reminders'))}>
              <ListChecks className="mr-2 h-4 w-4 text-primary" />
              <span>Reminders</span>
            </CommandItem>
            <CommandItem onSelect={() => runAction(() => navigate('/expenses'))}>
              <Wallet className="mr-2 h-4 w-4 text-primary" />
              <span>Expenses</span>
            </CommandItem>
          </CommandGroup>

          {trips.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Switch Trip">
                {trips.map((trip) => (
                  <CommandItem
                    key={trip.id}
                    value={`trip ${trip.name}`}
                    onSelect={() =>
                      runAction(() => {
                        setCurrentTripId(trip.id);
                        navigate('/board');
                      })
                    }
                  >
                    <Plane className="mr-2 h-4 w-4 text-muted-foreground" />
                    <span className="flex-1 truncate">{trip.name}</span>
                    {trip.archived && (
                      <span className="mr-2 text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                        Archived
                      </span>
                    )}
                    {trip.id === currentTripId && <Check className="h-4 w-4 text-primary" />}
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          <CommandSeparator />

          <CommandGroup heading="Quick Actions">
            <CommandItem onSelect={() => runAction(onOpenNewTrip)}>
              <Plus className="mr-2 h-4 w-4 text-primary" />
              <span>Create New Trip</span>
            </CommandItem>
            <CommandItem
              onSelect={() =>
                runAction(() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'))
              }
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="mr-2 h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="mr-2 h-4 w-4 text-primary" />
              )}
              <span>Switch to {resolvedTheme === 'dark' ? 'Light' : 'Dark'} Mode</span>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>

      {selectedCard && (
        <EditCardDialog
          open={Boolean(selectedCard)}
          onOpenChange={(isOpen) => {
            if (!isOpen) setSelectedCard(null);
          }}
          card={selectedCard}
        />
      )}
    </>
  );
}
