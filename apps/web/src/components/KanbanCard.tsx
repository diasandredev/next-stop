import { Card as CardType } from '@/types/kanban';
import chroma from 'chroma-js';
import { MapPin, CheckSquare, GripVertical, Clock, Check, Copy } from 'lucide-react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useState } from 'react';
import { EditCardDialog } from './EditCardDialog';
import { useKanban } from '@/contexts/KanbanContext';
import { OptionsCard } from './OptionsCard';
import { getCurrencySymbol } from '@/utils/currency';
import { cn } from '@/lib/utils';
import { useTheme } from 'next-themes';

interface KanbanCardProps {
  card: CardType;
  childrenCards?: CardType[];
  isNested?: boolean;
  className?: string;
}

export const KanbanCard = ({ card, childrenCards = [], isNested = false, className = '' }: KanbanCardProps) => {
  const [showEditDialog, setShowEditDialog] = useState(false);
  const { updateCard, duplicateCard } = useKanban();
  const { resolvedTheme } = useTheme();

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: card.id,
    data: {
      type: card.type || 'card',
      card
    }
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: transition || 'transform 220ms cubic-bezier(0.2, 0, 0, 1)',
  };

  if (card.type === 'options') {
    return (
      <div
        ref={setNodeRef}
        style={style}
        {...attributes}
        {...listeners}
        className={cn("touch-none", isDragging && "opacity-40")}
      >
        <OptionsCard card={card} childCards={childrenCards} />
      </div>
    );
  }

  const isLight = resolvedTheme === 'light';
  const hasColor = Boolean(card.color && card.color !== 'transparent');

  const bgColor = hasColor
    ? chroma(card.color!).alpha(isLight ? 0.12 : 0.16).css()
    : (isLight ? 'hsl(var(--card))' : 'rgba(255, 255, 255, 0.035)');

  const borderColor = hasColor
    ? chroma(card.color!).alpha(isLight ? 0.35 : 0.32).css()
    : (isLight ? 'hsl(var(--border))' : 'rgba(255, 255, 255, 0.08)');

  const checklistTotal = card.checklist?.length ?? 0;
  const checklistDone = card.checklist?.filter((i) => i.completed).length ?? 0;
  const checklistPercent = checklistTotal > 0 ? Math.round((checklistDone / checklistTotal) * 100) : 0;

  const handleToggleComplete = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextCompleted = !card.completed;
    updateCard(card.id, {
      completed: nextCompleted,
      completedAt: nextCompleted ? new Date().toISOString() : undefined,
    });
  };

  const handleDuplicate = (e: React.MouseEvent) => {
    e.stopPropagation();
    duplicateCard(card.id);
  };

  // Ghost placeholder shown in the exact target slot while dragging
  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className={cn(
          "w-full mb-2 rounded-xl border-2 border-dashed border-primary/60 bg-primary/10 transition-all",
          isNested ? "p-2 min-h-[3.25rem]" : "p-3 min-h-[4.25rem]",
          className
        )}
      >
        <div className="flex items-center gap-2 opacity-45 pointer-events-none select-none">
          {card.icon && <span className="text-base leading-none">{card.icon}</span>}
          <span className="text-sm font-medium text-primary truncate">{card.title}</span>
        </div>
        {(card.time || card.location) && (
          <div className="mt-1.5 h-3 w-24 rounded bg-primary/15" />
        )}
      </div>
    );
  }

  return (
    <>
      <div
        ref={setNodeRef}
        style={style}
        {...attributes}
        {...listeners}
        onClick={() => setShowEditDialog(true)}
        className={cn(
          "group relative w-full mb-2 touch-none select-none outline-none cursor-pointer",
          className
        )}
      >
        <div
          className={cn(
            "relative w-full rounded-xl border transition-all duration-200 ease-out overflow-hidden flex flex-col gap-1.5",
            isNested ? "p-2 min-h-[3rem]" : "p-3 min-h-[4rem]",
            "hover:shadow-md hover:-translate-y-0.5 hover:border-primary/35",
            card.completed && "opacity-60"
          )}
          style={{
            backgroundColor: bgColor,
            borderColor,
          }}
        >
          {/* Left Accent Stripe */}
          {hasColor && (
            <div
              className="absolute left-0 top-0 bottom-0 w-1 opacity-75"
              style={{ backgroundColor: card.color }}
            />
          )}

          {/* Header: Quick Check + Title + Hover Actions */}
          <div className="flex items-start gap-2.5">
            <button
              type="button"
              onClick={handleToggleComplete}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label={card.completed ? 'Mark as incomplete' : 'Mark as complete'}
              className={cn(
                "mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-all",
                card.completed
                  ? "bg-primary border-primary text-primary-foreground"
                  : "border-muted-foreground/40 hover:border-primary/80 text-transparent hover:bg-primary/10"
              )}
            >
              <Check className="w-2.5 h-2.5 stroke-[3]" />
            </button>

            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <div className="flex items-center gap-1.5">
                {card.icon && (
                  <span className="text-base leading-none shrink-0">{card.icon}</span>
                )}
                <span
                  className={cn(
                    "font-medium text-sm text-foreground/95 leading-snug line-clamp-2",
                    card.completed && "line-through text-muted-foreground"
                  )}
                >
                  {card.title}
                </span>
              </div>

              {/* Metadata Row */}
              {(card.time || card.location || card.cost !== undefined || checklistTotal > 0) && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground mt-0.5">
                  {card.time && (
                    <div className="flex items-center gap-1 bg-muted/80 text-foreground/80 px-1.5 py-0.5 rounded-md font-medium">
                      <Clock className="w-3 h-3 text-primary/80" />
                      <span>{card.time}</span>
                    </div>
                  )}

                  {card.location && (
                    <div className="flex items-center gap-1 max-w-[160px] truncate">
                      <MapPin className="w-3 h-3 shrink-0 text-muted-foreground/80" />
                      <span className="truncate">{card.location.name}</span>
                    </div>
                  )}

                  {card.cost !== undefined && (
                    <div className="flex items-center gap-0.5 font-mono text-foreground/80 bg-muted/60 px-1.5 py-0.5 rounded-md">
                      <span>
                        {getCurrencySymbol(card.currency)}
                        {card.cost.toFixed(0)}
                      </span>
                    </div>
                  )}

                  {checklistTotal > 0 && (
                    <div
                      className={cn(
                        "flex items-center gap-1",
                        checklistDone === checklistTotal && "text-emerald-500 font-medium"
                      )}
                    >
                      <CheckSquare className="w-3 h-3" />
                      <span>
                        {checklistDone}/{checklistTotal}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Hover Actions: Duplicate + Drag Handle */}
            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
              <button
                type="button"
                onClick={handleDuplicate}
                onPointerDown={(e) => e.stopPropagation()}
                title="Duplicate card"
                className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <Copy className="w-3 h-3" />
              </button>
              <div className="cursor-grab active:cursor-grabbing p-1 text-muted-foreground">
                <GripVertical className="w-3 h-3" />
              </div>
            </div>
          </div>

          {/* Checklist Progress Bar */}
          {checklistTotal > 0 && (
            <div className="w-full h-1 bg-muted/70 rounded-full overflow-hidden mt-0.5">
              <div
                className={cn(
                  "h-full transition-all duration-300 rounded-full",
                  checklistDone === checklistTotal ? "bg-emerald-500" : "bg-primary/70"
                )}
                style={{ width: `${checklistPercent}%` }}
              />
            </div>
          )}
        </div>
      </div>

      <EditCardDialog
        open={showEditDialog}
        onOpenChange={setShowEditDialog}
        card={card}
      />
    </>
  );
};
