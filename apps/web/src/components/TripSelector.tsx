import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plane, Plus, Calendar, ChevronRight, Archive, ChevronDown } from 'lucide-react';
import { Trip } from '@/types/kanban';
import { useKanban } from '@/contexts/KanbanContext';
import { format, parseISO } from 'date-fns';
import { cn } from '@/lib/utils';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';

interface TripSelectorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenNewTrip: () => void;
}

function formatTripDate(dateStr: string) {
  return format(dateStr.length === 10 ? parseISO(dateStr) : new Date(dateStr), 'MMM d');
}

export function TripSelector({ open, onOpenChange, onOpenNewTrip }: TripSelectorProps) {
  const navigate = useNavigate();
  const { trips, currentTripId, setCurrentTripId } = useKanban();
  const [showArchived, setShowArchived] = useState(false);

  const activeTrips = trips.filter((t) => !t.archived);
  const archivedTrips = trips.filter((t) => t.archived);

  const handleSelectTrip = (trip: Trip) => {
    setCurrentTripId(trip.id);
    navigate('/board');
    onOpenChange(false);
  };

  const renderTripRow = (trip: Trip) => (
    <button
      key={trip.id}
      onClick={() => handleSelectTrip(trip)}
      className={cn(
        "w-full flex items-center gap-3 p-3 rounded-xl text-left transition-all touch-manipulation min-h-[64px]",
        currentTripId === trip.id
          ? "bg-primary/10 border border-primary/30"
          : "bg-muted/50 hover:bg-muted border border-transparent hover:border-border",
        trip.archived && "opacity-75"
      )}
    >
      <div className={cn(
        "w-10 h-10 rounded-lg flex items-center justify-center shrink-0",
        trip.archived ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"
      )}>
        {trip.archived ? <Archive className="w-5 h-5" /> : <Plane className="w-5 h-5" />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-medium text-foreground truncate">{trip.name}</p>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {trip.startDate && (
            <>
              <Calendar className="w-3 h-3" />
              <span>
                {formatTripDate(trip.startDate)}
                {trip.endDate && ` - ${formatTripDate(trip.endDate)}`}
              </span>
            </>
          )}
        </div>
      </div>
      <ChevronRight className="w-5 h-5 text-muted-foreground shrink-0" />
    </button>
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full md:max-w-md sm:max-w-full">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Plane className="w-5 h-5" />
            Minhas Viagens
          </SheetTitle>
          <SheetDescription>
            Selecione uma viagem para continuar
          </SheetDescription>
        </SheetHeader>

        <div className="py-4 space-y-3 max-h-[60vh] overflow-y-auto">
          {trips.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Plane className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="text-sm">Nenhuma viagem criada ainda</p>
              <Button
                onClick={() => {
                  onOpenChange(false);
                  onOpenNewTrip();
                }}
                className="mt-4"
              >
                <Plus className="w-4 h-4 mr-2" />
                Criar Primeira Viagem
              </Button>
            </div>
          ) : (
            <>
              {activeTrips.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">
                    Ativas ({activeTrips.length})
                  </p>
                  {activeTrips.map(renderTripRow)}
                </div>
              )}

              {archivedTrips.length > 0 && (
                <div className="pt-2 border-t border-border space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowArchived((prev) => !prev)}
                    className="w-full flex items-center justify-between px-1 py-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <span className="flex items-center gap-1.5">
                      <Archive className="w-3.5 h-3.5" />
                      Arquivadas ({archivedTrips.length})
                    </span>
                    <ChevronDown className={cn("w-4 h-4 transition-transform", !showArchived && "-rotate-90")} />
                  </button>
                  {showArchived && <div className="space-y-2">{archivedTrips.map(renderTripRow)}</div>}
                </div>
              )}
            </>
          )}
        </div>

        <SheetFooter className="flex-row gap-2 sm:flex-col">
          <Button
            onClick={() => {
              onOpenChange(false);
              onOpenNewTrip();
            }}
            className="flex-1"
          >
            <Plus className="w-4 h-4 mr-2" />
            Nova Viagem
          </Button>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="flex-1 md:hidden"
          >
            Cancelar
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
