import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** Spread on the drag handle button (pointer and keyboard: Space to pick up, arrows, Space to drop). */
export type HandleProps = Record<string, unknown>;

function SortableRow(props: {
  id: string;
  className?: string | undefined;
  testId?: string | undefined;
  children: (handle: HandleProps) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: props.id });
  return (
    <li
      ref={setNodeRef}
      className={`${props.className ?? ''}${isDragging ? ' sortable--dragging' : ''}`}
      data-testid={props.testId}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      {props.children({ ref: setActivatorNodeRef, ...attributes, ...listeners })}
    </li>
  );
}

/**
 * A vertical list whose rows can be reordered by dragging a handle, with the mouse or the keyboard.
 * `onMove` receives the moved id and its new index; the caller applies the change (and can undo it).
 */
export function SortableList<T extends { id: string }>(props: {
  items: readonly T[];
  onMove: (id: string, toIndex: number) => void;
  className?: string;
  rowClassName?: (item: T) => string;
  rowTestId?: (item: T) => string;
  children: (item: T, handle: HandleProps, index: number) => ReactNode;
}) {
  const { t } = useTranslation();
  const sensors = useSensors(
    // A small distance so a click on the handle is not a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = props.items.map((i) => i.id);
  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const to = ids.indexOf(String(over.id));
    if (to >= 0) props.onMove(String(active.id), to);
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{ screenReaderInstructions: { draggable: t('dnd.instructions') } }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul className={props.className}>
          {props.items.map((item, index) => (
            <SortableRow
              key={item.id}
              id={item.id}
              className={props.rowClassName?.(item)}
              testId={props.rowTestId?.(item)}
            >
              {(handle) => props.children(item, handle, index)}
            </SortableRow>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

/** The grip a row is dragged by. */
export function DragHandle({ handle, label }: { handle: HandleProps; label: string }) {
  return (
    <button type="button" className="drag-handle" aria-label={label} title={label} {...handle}>
      ⠿
    </button>
  );
}
